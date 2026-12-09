import { localLogQueryEngine } from "./log-sql"
import { RuntimeError, Scheduler, type ActorMethods, createThreadHost, type ThreadCoordinate, type ThreadStorage, type SchedulerPolicy, RemoteBackup } from "@clavia/tardigrade-core"
import { localAlarm } from "./alarm"
import { localSupervisorPath, localThreadPath } from "./observe"
import { Effect, ManagedRuntime, Semaphore, Exit, Layer, Scope } from "effect"
import { mkdirSync } from "node:fs"
import { dirname } from "node:path"
import { DEFAULT_CHECKPOINT_CHUNK_BYTES, validateCheckpointChunkBytes } from "../checkpoint/chunks"
import { sqlJournal, type CheckpointChunkOptions, type JournalRecordOptions } from "../sql-journal"
import { captureHostCheckpoint, type CheckpointPolicy } from "./backup"
import { startLocalExporter, type LocalExporterOptions } from "./exporter"
import type { LocalDriver } from "./driver"
import { resolveExportOptions, type ResolvedExportPolicy } from "../exporter/policy"
import { exportWakeId } from "../exporter/wake"

export type LocalJournalOptions<Event extends object, SqliteConfig> = SqliteConfig & CheckpointChunkOptions & JournalRecordOptions & { readonly actor: string; readonly exportPolicy?: ResolvedExportPolicy | undefined; readonly scheduler?: Parameters<typeof sqlJournal<Event>>[0]["scheduler"] }

// localJournal opens a SQLite event journal through driver; its caller closes it after closing the actor.
export function localJournal<Event extends object, SqliteConfig extends { readonly filename: string }>(driver: LocalDriver<SqliteConfig>, options: LocalJournalOptions<Event, SqliteConfig>) {
  return sqlJournal<Event>({ actor: options.actor, queryEngine: localLogQueryEngine, logQuery: options.logQuery, checkpointChunkBytes: options.checkpointChunkBytes, eventInlineBytes: options.eventInlineBytes, familyIndexBatchSize: options.familyIndexBatchSize, invocationIndexBatchSize: options.invocationIndexBatchSize, searchIndex: options.searchIndex, layer: driver.sqlite(options), scheduler: options.scheduler, exportPolicy: options.exportPolicy })
}

export type LocalHostOptions<Event extends object, Services, State, Contracts extends ActorMethods<Event>, SqliteConfig> = Omit<Parameters<typeof createThreadHost<Event, Services, State, Contracts>>[0], "storage" | "services"> & CheckpointChunkOptions & JournalRecordOptions & {
  /**
   * services constructs implementations for a thread runtime.
   * @deprecated Supply the application layer through host(actor, { layer }).
   */
  readonly services: Parameters<typeof createThreadHost<Event, Services, State, Contracts>>[0]["services"]
  readonly storage: string
  readonly scheduler?: Partial<SchedulerPolicy>
  readonly sqlite?: Omit<SqliteConfig, "filename">
  readonly backup?: Layer.Layer<RemoteBackup, Error>
  readonly checkpoint?: Partial<CheckpointPolicy>
  readonly exporter?: LocalExporterOptions
}

// createLocalHost keeps an instance supervisor database and separate thread databases beneath storage, opened through driver.
export function createLocalHost<Event extends object, Services, State, Contracts extends ActorMethods<Event>, SqliteConfig extends { readonly filename: string }>(driver: LocalDriver<SqliteConfig>, options: LocalHostOptions<Event, Services, State, Contracts, SqliteConfig>) {
  return Effect.gen(function* () {
    yield* Effect.try({ try: () => validateCheckpointChunkBytes(options.checkpointChunkBytes ?? DEFAULT_CHECKPOINT_CHUNK_BYTES), catch: RuntimeError.from })
    const exportPolicy = options.exporter ? yield* resolveExportOptions(options.exporter.options) : undefined
    const schedulers = new Map<string, typeof Scheduler.Service>()
    const threadJournals = new Map<string, ReturnType<typeof localJournal<Event, SqliteConfig>>>()
    const connections = new Set<Effect.Effect<void, Error>>()
    const journal = <Entry extends object>(filename: string, actor: string, target?: { actor: string; instance: string; thread: string }) => {
      mkdirSync(dirname(filename), { recursive: true })
      const alarm: ReturnType<typeof localAlarm> | undefined = target ? localAlarm(Effect.suspend(() => opened.scheduler!.alarm), { retryIntervalMs: options.scheduler?.deliveryRetryMs }) : undefined
      // SAFETY: SqliteConfig is the driver's config with filename required; spreading the caller's options without filename and adding it restores that shape.
      const sqlite = { ...options.sqlite, filename } as SqliteConfig
      const opened: ReturnType<typeof localJournal<Entry, SqliteConfig>> = localJournal<Entry, SqliteConfig>(driver, { ...sqlite, actor, logQuery: options.logQuery, checkpointChunkBytes: options.checkpointChunkBytes, eventInlineBytes: options.eventInlineBytes, familyIndexBatchSize: options.familyIndexBatchSize, invocationIndexBatchSize: options.invocationIndexBatchSize, searchIndex: options.searchIndex, exportPolicy: target ? exportPolicy : undefined, ...(alarm ? { scheduler: {
        alarm: alarm.alarm, policy: options.scheduler,
        deliver: wake => Effect.suspend(() => wake.id === exportWakeId
          ? (closed || !exporter ? Effect.void : exporter.deliver(target!))
          : host.getThread(target!).pipe(Effect.flatMap(thread => thread ? thread.resume : Effect.fail(new RuntimeError("Scheduled thread was not found"))))),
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
        opened = journal<Event>(localThreadPath(options.storage, coordinate), "events", coordinate)
        threadJournals.set(key, opened)
      }
      return opened
    }
    const storage: ThreadStorage<Event> = {
      supervisor: (actor, instance) => journal(localSupervisorPath(options.storage, actor, instance), "supervisor"),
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
    let exporter: Effect.Success<ReturnType<typeof startLocalExporter>> | undefined
    const host = createThreadHost({ ...options, storage, services: (coordinate, runtime) => {
      const scheduler = schedulers.get(JSON.stringify([coordinate.actor, coordinate.instance, coordinate.thread]))
      const services = options.services(coordinate, runtime)
      return scheduler ? services.pipe(Layer.provideMerge(Layer.succeed(Scheduler, scheduler))) : services
    } })
    const exportScope = options.exporter ? yield* Scope.make() : undefined
    if (options.exporter && exportScope && exportPolicy) {
      exporter = yield* startLocalExporter(options.exporter.layer, exportPolicy, {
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
          closed ? Effect.fail(new RuntimeError(`${driver.runtime} host is closed`)) : active.flush({ ...target, actor: host.actor }),
        ),
      },
      backup: lock.withPermit(Effect.gen(function* () {
        if (closed) return yield* Effect.fail(new RuntimeError(`${driver.runtime} host is closed`))
        if (!runtime) return yield* Effect.fail(new RuntimeError("No backup layer was supplied"))
        const context = yield* runtime.contextEffect
        return yield* Effect.gen(function* () {
          const backup = yield* RemoteBackup
          const checkpoint = yield* captureHostCheckpoint(driver, { actor: host.actor, storage: options.storage, policy: options.checkpoint ?? {} }).pipe(Effect.provide(driver.platform))
          yield* backup.save(checkpoint)
          return { id: checkpoint.id, createdAt: checkpoint.createdAt, digest: checkpoint.digest }
        }).pipe(Effect.provide(context))
      })),
      close: closing,
    }
  })
}
