import { journalCall, RuntimeError, type ThreadCoordinate } from "@clavia/tardigrade-core"
import { Effect, Fiber, Layer, Scope, Semaphore } from "effect"
import { existsSync } from "node:fs"
import { bunThreadPath } from "../observe"
import { DEFAULT_EXPORT_BATCH_SIZE, flushEventBatch, type EventExportSource } from "../../shared/exporter"
import { startExportWorker } from "./worker"
import { DEFAULT_EXPORT_FROM, validateExportBatchSize, validateExportFrom, type ExportFrom, type ExportWorkerPolicy } from "../../shared/exporter/policy"
import { EventExporter } from "../../shared/exporter/service"

export interface BunExporterOptions extends Partial<ExportWorkerPolicy> {
  readonly layer: Layer.Layer<EventExporter, Error>
  readonly batchSize?: number
  readonly from?: ExportFrom
}

export function startBunExporter(options: BunExporterOptions, storage: {
  readonly directory: string
  readonly journal: (thread: ThreadCoordinate) => EventExportSource
}) {
  return Effect.gen(function* () {
    const { layer, batchSize = DEFAULT_EXPORT_BATCH_SIZE, from = DEFAULT_EXPORT_FROM, ...workerOptions } = options
    yield* validateExportBatchSize(batchSize)
    yield* validateExportFrom(from)
    const scope = yield* Scope.Scope
    const source = (thread: ThreadCoordinate) => Effect.suspend(() => {
      if (!existsSync(bunThreadPath(storage.directory, thread))) return Effect.fail(new RuntimeError(`Unknown thread: ${thread.thread}`))
      return journalCall(() => storage.journal(thread))
    })

    const context = yield* Layer.buildWithScope(layer, scope)
    const sink = yield* EventExporter.pipe(Effect.provideContext(context))
    const writer = yield* Semaphore.make(1)
    const flush = (thread: ThreadCoordinate) => writer.withPermit(source(thread).pipe(
      Effect.flatMap(opened => flushEventBatch(opened, batch => sink.write(batch), thread, batchSize)),
    ))
    const activity = yield* Scope.fork(scope)
    const worker = yield* startExportWorker(flush, workerOptions).pipe(Scope.provide(activity))
    return {
      policy: { ...worker.policy, batchSize, from },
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
