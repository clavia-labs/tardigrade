import type { DurableObjectStorage } from "@cloudflare/workers-types"
import { journalCall, RuntimeError, scheduleWake, type ScheduledWake, type SchedulerTransaction, type ThreadCoordinate } from "@clavia/tardigrade-core"
import type { CloudflareAlarmOptions } from "@clavia/tardigrade-cloudflare/retry"
import { Cause, Clock, Effect, Exit } from "effect"
import { DEFAULT_EXPORT_BATCH_SIZE, exportPaused, flushEventBatch, type EventExportBatch, type EventExportSource } from "../../shared/exporter"
import { DEFAULT_EXPORT_FROM, DEFAULT_EXPORT_WORKER_POLICY, exportRetryDelay, validateExportBatchSize, validateExportFrom, validateExportWorkerPolicy, type ExportFrom, type ExportWorkerPolicy } from "../../shared/exporter/policy"
import { cloudflareSchedulerStorage } from "../scheduler"
import { exportWakeId, readExportWake, recordExportWake } from "./wake"

export interface CloudflareExporterOptions<Env> extends Partial<ExportWorkerPolicy> {
  readonly batchSize?: number
  readonly from?: ExportFrom
  readonly write: (env: Env, batch: EventExportBatch) => Effect.Effect<void, Error>
}

export const cloudflareExporterPolicy = <Env>(options: CloudflareExporterOptions<Env>) => {
  const { write, batchSize = DEFAULT_EXPORT_BATCH_SIZE, from = DEFAULT_EXPORT_FROM, ...settings } = options
  const policy = { ...DEFAULT_EXPORT_WORKER_POLICY, ...settings }
  Effect.runSync(validateExportWorkerPolicy(policy))
  Effect.runSync(validateExportBatchSize(batchSize))
  Effect.runSync(validateExportFrom(from))
  return { policy, batchSize, from, write }
}

export function cloudflareExporter<Env>(
  options: ReturnType<typeof cloudflareExporterPolicy<Env>>,
  env: Env,
  storage: DurableObjectStorage,
  alarms: CloudflareAlarmOptions | undefined,
  journal: () => EventExportSource,
  address: () => ThreadCoordinate,
) {
  const { batchSize, policy, write } = options
  const scheduler = cloudflareSchedulerStorage(storage, alarms)
  let paused = false
  const record = (tx: SchedulerTransaction, head: number) =>
    paused ? Effect.void : recordExportWake(tx, policy, head)

  const requestFlush = Effect.gen(function* () {
    if (paused) return yield* exportPaused
    const source = yield* journalCall(journal)
    yield* source.exportCursor.read
    const head = yield* journalCall(() => source.readPosition())
    yield* scheduler.transaction(tx => Effect.suspend(() =>
      paused ? exportPaused : recordExportWake(tx, policy, head, true),
    ))
  })

  const deliver = (wake: ScheduledWake) => Effect.gen(function* () {
    const target = yield* scheduler.transaction(tx => Effect.gen(function* () {
      const current = yield* tx.get(exportWakeId)
      const pending = readExportWake(current?.target)
      if (!current || current.generation !== wake.generation || !pending) return undefined
      if (pending.attempts > policy.maxRetries) return { exhausted: true, attempts: pending.attempts }
      const target = { ...pending, firstAt: null, attempts: pending.attempts + 1 }
      yield* tx.put({ ...current, target })
      return { exhausted: false, attempts: target.attempts }
    }))
    if (!target) return

    const thread = address()
    const result = target.exhausted
      ? Exit.fail(new RuntimeError("Export attempt was interrupted"))
      : yield* Effect.exit(journalCall(journal).pipe(
        Effect.flatMap(source => flushEventBatch(source, batch => write(env, batch), thread, batchSize)),
      ))

    const pause = Exit.isFailure(result) && target.attempts > policy.maxRetries
    if (pause) paused = true
    yield* scheduler.transaction(tx => Effect.gen(function* () {
      const current = yield* tx.get(exportWakeId)
      const pending = readExportWake(current?.target)
      if (!current || current.generation !== wake.generation || !pending) return
      const now = yield* Clock.currentTimeMillis
      if (Exit.isSuccess(result)) {
        if (!result.value.hasMore && pending.head <= result.value.nextPosition) yield* tx.delete(exportWakeId)
        else yield* scheduleWake(tx, {
          id: exportWakeId, dueAt: now, target: { ...pending, firstAt: null, attempts: 0 },
        })
        return
      }
      if (pause) {
        yield* tx.delete(exportWakeId)
        return
      }
      const delay = exportRetryDelay(policy, target.attempts - 1)
      yield* scheduleWake(tx, { id: exportWakeId, dueAt: now + delay, target: pending })
    }))

    if (pause && Exit.isFailure(result)) {
      yield* Effect.logError("Event export paused after exhausting retries", { thread, error: Cause.pretty(result.cause) })
    }
  })

  return { record, deliver, requestFlush }
}
