import { journalCall, RuntimeError, type ThreadCoordinate } from "@clavia/tardigrade-core"
import { SqliteClient } from "@effect/sql-sqlite-bun"
import { Effect, Exit, Fiber, Layer, Scope } from "effect"
import { existsSync } from "node:fs"
import { bunThreadPath } from "../observe"
import { sqliteExportCursor } from "../../shared/exporter/cursor"
import { DEFAULT_EXPORT_BATCH_SIZE, eventExporter, EventExporter, type EventExportSource } from "../../shared/exporter"
import { startExportWorker } from "./worker"
import type { ExportWorkerPolicy } from "../../shared/exporter/policy"

export interface BunExporterOptions extends Partial<ExportWorkerPolicy> {
  readonly filename: string
  readonly batchSize?: number
}

export function startBunExporter(options: BunExporterOptions, storage: {
  readonly directory: string
  readonly sqlite?: Omit<SqliteClient.SqliteClientConfig, "filename">
  readonly journal: (thread: ThreadCoordinate) => Pick<EventExportSource, "readPosition" | "readRange">
}) {
  return Effect.gen(function* () {
    const { filename, batchSize = DEFAULT_EXPORT_BATCH_SIZE, ...workerOptions } = options
    if (!filename.trim() || filename === ":memory:") {
      return yield* Effect.fail(new RuntimeError("The exporter requires a DuckDB file"))
    }
    const scope = yield* Scope.Scope
    const sourcesScope = yield* Scope.fork(scope)
    const sources = new Map<string, EventExportSource>()
    const source = (thread: ThreadCoordinate) => Effect.gen(function* () {
      const path = bunThreadPath(storage.directory, thread)
      const cached = sources.get(path)
      if (cached) return cached
      if (!existsSync(path)) return yield* Effect.fail(new RuntimeError(`Unknown thread: ${thread.thread}`))
      const journal = yield* journalCall(() => storage.journal(thread))
      const cursorScope = yield* Scope.fork(sourcesScope)
      const cursor = yield* Effect.gen(function* () {
        const context = yield* Layer.buildWithScope(SqliteClient.layer({ ...storage.sqlite, filename: path }), cursorScope)
        return yield* sqliteExportCursor.pipe(Effect.provideContext(context))
      }).pipe(Effect.onExit(exit => Exit.isFailure(exit) ? Scope.close(cursorScope, exit) : Effect.void))
      const opened = { ...cursor, readPosition: journal.readPosition, readRange: journal.readRange }
      sources.set(path, opened)
      return opened
    })

    const { duckdbExportWriter } = yield* Effect.tryPromise({
      try: () => import("./duckdb"),
      catch: RuntimeError.from,
    })
    const write = yield* duckdbExportWriter(filename)
    const context = yield* Layer.buildWithScope(eventExporter({ source, write, batchSize }), scope)
    const exporter = yield* EventExporter.pipe(Effect.provideContext(context))
    const activity = yield* Scope.fork(scope)
    const worker = yield* startExportWorker(workerOptions).pipe(
      Effect.provideService(EventExporter, exporter),
      Scope.provide(activity),
    )
    return {
      policy: { ...worker.policy, batchSize },
      notify: worker.notify,
      flush: (thread: ThreadCoordinate) =>
        Effect.acquireUseRelease(
          exporter.flush(thread).pipe(Effect.forkIn(activity)),
          Fiber.join,
          Fiber.interrupt,
        ),
    }
  })
}
