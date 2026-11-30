import { journalCall, RuntimeError, type ThreadCoordinate } from "@clavia/tardigrade-core"
import { Effect, Fiber, Layer, Scope, Semaphore } from "effect"
import { existsSync } from "node:fs"
import { bunThreadPath } from "../observe"
import { flushEventBatch, type EventExportSource } from "../../shared/exporter"
import { startExportWorker } from "./worker"
import type { ExportOptions, resolveExportOptions } from "../../shared/exporter/policy"
import { EventExporter } from "../../shared/exporter/service"

export interface BunExporterOptions {
  readonly layer: Layer.Layer<EventExporter, Error>
  readonly options?: ExportOptions
}

export function startBunExporter(
  layer: BunExporterOptions["layer"],
  policy: Effect.Success<ReturnType<typeof resolveExportOptions>>,
  storage: {
    readonly directory: string
    readonly journal: (thread: ThreadCoordinate) => EventExportSource
  },
) {
  return Effect.gen(function* () {
    const scope = yield* Scope.Scope
    const source = (thread: ThreadCoordinate) => Effect.suspend(() => {
      if (!existsSync(bunThreadPath(storage.directory, thread))) return Effect.fail(new RuntimeError(`Unknown thread: ${thread.thread}`))
      return journalCall(() => storage.journal(thread))
    })

    const context = yield* Layer.buildWithScope(layer, scope)
    const sink = yield* EventExporter.pipe(Effect.provideContext(context))
    const writer = yield* Semaphore.make(1)
    const flush = (thread: ThreadCoordinate) => writer.withPermit(source(thread).pipe(
      Effect.flatMap(opened => flushEventBatch(opened, batch => sink.write(batch), thread, policy.batchSize)),
    ))
    const activity = yield* Scope.fork(scope)
    const worker = yield* startExportWorker(flush, policy).pipe(Scope.provide(activity))
    return {
      policy,
      notify: worker.notify,
      flush: (thread: ThreadCoordinate) =>
        Effect.acquireUseRelease(
          flush(thread).pipe(Effect.forkIn(activity)),
          Fiber.join,
          Fiber.interrupt,
        ),
    }
  })
}
