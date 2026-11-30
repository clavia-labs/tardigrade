import { Clock, Effect, Schema } from "effect"
import { scheduleWake, type SchedulerTransaction } from "@clavia/tardigrade-core"
import type { ExportWorkerPolicy } from "../../shared/exporter/policy"

export const exportWakeId = "export"

const ExportWakeTarget = Schema.Struct({
  owner: Schema.Literal("export"),
  firstAt: Schema.NullOr(Schema.Finite),
  head: Schema.Int,
  attempts: Schema.Int,
})
export type ExportWakeTarget = typeof ExportWakeTarget.Type
const isExportWake = Schema.is(ExportWakeTarget)
export const readExportWake = (value: unknown): ExportWakeTarget | undefined => isExportWake(value) ? value : undefined

export const recordExportWake = (tx: SchedulerTransaction, policy: ExportWorkerPolicy, head: number) => Effect.gen(function* () {
  const now = yield* Clock.currentTimeMillis
  const current = yield* tx.get(exportWakeId)
  const pending = readExportWake(current?.target)
  if (current && pending) {
    const target = { ...pending, head }
    const dueAt = target.firstAt === null || current.dueAt <= now
      ? current.dueAt
      : Math.min(now + policy.idleMs, target.firstAt + policy.maxWaitMs)
    if (dueAt === current.dueAt) {
      yield* tx.put({ ...current, target })
      return
    }
    yield* scheduleWake(tx, {
      id: exportWakeId, target, dueAt,
    })
    return
  }
  yield* scheduleWake(tx, {
    id: exportWakeId, target: { owner: "export", firstAt: now, head, attempts: 0 },
    dueAt: now + Math.min(policy.idleMs, policy.maxWaitMs),
  })
})
