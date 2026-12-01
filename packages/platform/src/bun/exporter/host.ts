import { EventExporter, journalCall, RuntimeError, type ThreadCoordinate } from "@clavia/tardigrade-core"
import { Effect, Fiber, Layer, Scope, Semaphore } from "effect"
import { existsSync } from "node:fs"
import { bunThreadPath } from "../observe"
import { deliverExportWake, flushEventBatch, type EventExportSource } from "../../shared/exporter"
import type { ExportOptions, ResolvedExportPolicy } from "../../shared/exporter/policy"

export interface BunExporterOptions {
  readonly layer: Layer.Layer<EventExporter, Error>
  readonly options?: ExportOptions
}

export function startBunExporter(
  layer: BunExporterOptions["layer"],
  policy: ResolvedExportPolicy,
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
    const activity = yield* Scope.fork(scope)
    const run = <Value>(work: Effect.Effect<Value, Error>) =>
      Effect.acquireUseRelease(
        writer.withPermit(work).pipe(Effect.forkIn(activity)),
        Fiber.join,
        Fiber.interrupt,
      )

    return {
      policy,
      deliver: (thread: ThreadCoordinate) => run(source(thread).pipe(
        Effect.flatMap(opened => deliverExportWake(opened, sink.write, thread, policy)),
      )),
      flush: (thread: ThreadCoordinate) => run(source(thread).pipe(
        Effect.flatMap(opened => flushEventBatch(opened, sink.write, thread, policy)),
      )),
    }
  })
}
