import { bunLogQueryEngine } from "./log-sql"
import { RuntimeError, Scheduler, type ActorMethods, createThreadHost, type ThreadCoordinate, type ThreadStorage, type SchedulerPolicy, RemoteBackup } from "@clavia/tardigrade-core"
import { bunAlarm } from "./alarm"
import { bunSupervisorPath, bunThreadPath } from "./observe"
import { SqliteClient } from "@effect/sql-sqlite-bun"
import { Effect, ManagedRuntime, Semaphore, Exit, Layer, Scope } from "effect"
import { mkdirSync } from "node:fs"
import { dirname } from "node:path"
import { DEFAULT_CHECKPOINT_CHUNK_BYTES, validateCheckpointChunkBytes } from "../shared/checkpoint/chunks"
import { sqlJournal, type CheckpointChunkOptions, type JournalRecordOptions } from "../shared/sql-journal"
import { captureHostCheckpoint, type CheckpointPolicy } from "./backup"
import { startBunExporter, type BunExporterOptions } from "./exporter/host"
import { unavailableExporter } from "../shared/exporter"
import { DEFAULT_EXPORT_FROM, type ExportFrom } from "../shared/exporter/policy"
import { EventExporter } from "../shared/exporter/service"

type ThreadServices<Event extends object, Services, State, Contracts extends ActorMethods<Event>> = Parameters<typeof createThreadHost<Event, Services, State, Contracts>>[0]["services"]

// bunJournal opens a SQLite event journal; its caller closes it after closing the actor.
export function bunJournal<Event extends object>(options: SqliteClient.SqliteClientConfig & CheckpointChunkOptions & JournalRecordOptions & { readonly actor: string; readonly exportFrom?: ExportFrom | undefined; readonly scheduler?: Parameters<typeof sqlJournal<Event>>[0]["scheduler"] }) {
  return sqlJournal<Event>({ actor: options.actor, queryEngine: bunLogQueryEngine, logQuery: options.logQuery, checkpointChunkBytes: options.checkpointChunkBytes, eventInlineBytes: options.eventInlineBytes, familyIndexBatchSize: options.familyIndexBatchSize, invocationIndexBatchSize: options.invocationIndexBatchSize, searchIndex: options.searchIndex, layer: SqliteClient.layer(options), scheduler: options.scheduler, exportFrom: options.exportFrom })
}

/**
 * createBunHost keeps an instance supervisor database and separate thread databases beneath storage.
 * @deprecated Use host(actor, { layer }) from tardie/platform/bun.
 */
export function createBunHost<Event extends object, Services, State, Contracts extends ActorMethods<Event> = ActorMethods<Event>>(options: Omit<Parameters<typeof createThreadHost<Event, Services, State, Contracts>>[0], "storage" | "services"> & CheckpointChunkOptions & JournalRecordOptions & {
  /**
   * services constructs implementations for a thread runtime.
   * @deprecated Supply the application layer through host(actor, { layer }).
   */
  readonly services: (...args: Parameters<ThreadServices<Event, Services, State, Contracts>>) => Layer.Layer<
    Layer.Success<ReturnType<ThreadServices<Event, Services, State, Contracts>>>,
    Error, Layer.Services<ReturnType<ThreadServices<Event, Services, State, Contracts>>> | EventExporter
  >
  readonly storage: string
  readonly scheduler?: Partial<SchedulerPolicy>
  readonly sqlite?: Omit<SqliteClient.SqliteClientConfig, "filename">
  readonly backup?: Layer.Layer<RemoteBackup, Error>
  readonly checkpoint?: Partial<CheckpointPolicy>
  readonly exporter?: BunExporterOptions
}) {
  return Effect.gen(function* () {
    yield* Effect.try({ try: () => validateCheckpointChunkBytes(options.checkpointChunkBytes ?? DEFAULT_CHECKPOINT_CHUNK_BYTES), catch: RuntimeError.from })
    const exportFrom = options.exporter && (options.exporter.from ?? DEFAULT_EXPORT_FROM)
    const schedulers = new Map<string, typeof Scheduler.Service>()
    const threadJournals = new Map<string, ReturnType<typeof bunJournal<Event>>>()
    const connections = new Set<Effect.Effect<void, Error>>()
    const journal = <Entry extends object>(filename: string, actor: string, target?: { actor: string; instance: string; thread: string }) => {
      mkdirSync(dirname(filename), { recursive: true })
      const alarm: ReturnType<typeof bunAlarm> | undefined = target ? bunAlarm(Effect.suspend(() => opened.scheduler!.alarm), { retryIntervalMs: options.scheduler?.deliveryRetryMs }) : undefined
      const opened: ReturnType<typeof bunJournal<Entry>> = bunJournal<Entry>({ ...options.sqlite, filename, actor, logQuery: options.logQuery, checkpointChunkBytes: options.checkpointChunkBytes, eventInlineBytes: options.eventInlineBytes, familyIndexBatchSize: options.familyIndexBatchSize, invocationIndexBatchSize: options.invocationIndexBatchSize, searchIndex: options.searchIndex, exportFrom: target ? exportFrom : undefined, ...(alarm ? { scheduler: {
        alarm: alarm.alarm, policy: options.scheduler,
        deliver: () => Effect.suspend(() => host.getThread(target!).pipe(Effect.flatMap(thread => thread ? thread.resume : Effect.fail(new RuntimeError("Scheduled thread was not found"))))),
      } } : {}) })
      if (target && opened.scheduler) schedulers.set(JSON.stringify([target.actor, target.instance, target.thread]), opened.scheduler)
      if (alarm) connections.add(alarm.close)
      connections.add(opened.close)
      return opened
    }
    const threadJournal = (coordinate: ThreadCoordinate) => {
      const key = JSON.stringify([coordinate.actor, coordinate.instance, coordinate.thread])
      let opened = threadJournals.get(key)
      if (!opened) {
        opened = journal<Event>(bunThreadPath(options.storage, coordinate), "events", coordinate)
        threadJournals.set(key, opened)
      }
      return opened
    }
    const storage: ThreadStorage<Event> = {
      supervisor: (actor, instance) => journal(bunSupervisorPath(options.storage, actor, instance), "supervisor"),
      thread: threadJournal,
      close: Effect.gen(function* () {
        threadJournals.clear()
        const results = yield* Effect.forEach(connections, close => Effect.exit(close))
        connections.clear()
        const failure = results.find(Exit.isFailure)
        if (failure && Exit.isFailure(failure)) return yield* Effect.failCause(failure.cause)
      }),
    }
    const lock = yield* Semaphore.make(1)
    let closed = false
    let exporter: Effect.Success<ReturnType<typeof startBunExporter>> | undefined
    const host = createThreadHost({ ...options, storage, services: (coordinate, runtime) => {
      const scheduler = schedulers.get(JSON.stringify([coordinate.actor, coordinate.instance, coordinate.thread]))
      const active = exporter
      const exportService = Layer.succeed(EventExporter, active && scheduler ? {
        requestFlush: Effect.suspend(() => closed
          ? Effect.fail(new RuntimeError("Bun host is closed"))
          : active.requestFlush(coordinate)),
      } : unavailableExporter)
      const application = options.services(coordinate, runtime).pipe(Layer.provideMerge(exportService))
      const services = scheduler ? application.pipe(Layer.provideMerge(Layer.succeed(Scheduler, scheduler))) : application
      return active
        ? services.pipe(Layer.provideMerge(Layer.effectDiscard(runtime.onCommit(Effect.suspend(() =>
          closed ? Effect.void : active.notify(coordinate),
        )))))
        : services
    } })
    const exportScope = options.exporter ? yield* Scope.make() : undefined
    if (options.exporter && exportScope) {
      exporter = yield* startBunExporter(options.exporter, {
        directory: options.storage,
        journal: threadJournal,
      }).pipe(
        Scope.provide(exportScope),
        Effect.onExit(exit => Exit.isFailure(exit)
          ? Scope.close(exportScope, exit).pipe(Effect.onExit(() => host.close))
          : Effect.void),
      )
    }
    const runtime = options.backup ? ManagedRuntime.make(options.backup) : undefined
    const closeExporter = exportScope ? Scope.close(exportScope, Exit.succeed(undefined)) : Effect.void
    const closing = yield* Effect.cached(Effect.gen(function* () {
      closed = true
      yield* lock.withPermit(closeExporter.pipe(Effect.onExit(() => host.close))).pipe(Effect.ensuring(runtime?.disposeEffect ?? Effect.void))
    }).pipe(Effect.uninterruptible))
    const active = exporter
    return {
      ...host,
      exporter: active && {
        policy: active.policy,
        flush: (target: Pick<ThreadCoordinate, "instance" | "thread">) => Effect.suspend(() =>
          closed ? Effect.fail(new RuntimeError("Bun host is closed")) : active.flush({ ...target, actor: host.actor }),
        ),
      },
      backup: lock.withPermit(Effect.gen(function* () {
        if (closed) return yield* Effect.fail(new RuntimeError("Bun host is closed"))
        if (!runtime) return yield* Effect.fail(new RuntimeError("No backup layer was supplied"))
        const context = yield* runtime.contextEffect
        return yield* Effect.gen(function* () {
          const backup = yield* RemoteBackup
          const checkpoint = yield* Effect.try(() => captureHostCheckpoint({ actor: host.actor, storage: options.storage, policy: options.checkpoint ?? {} }))
          yield* backup.save(checkpoint)
          return { id: checkpoint.id, createdAt: checkpoint.createdAt, digest: checkpoint.digest }
        }).pipe(Effect.provide(context))
      })),
      close: closing,
    }
  })
}
