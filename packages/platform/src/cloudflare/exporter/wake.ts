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

export const recordExportWake = (tx: SchedulerTransaction, policy: ExportWorkerPolicy, head: number, immediate = false) => Effect.gen(function* () {
  const now = yield* Clock.currentTimeMillis
  const current = yield* tx.get(exportWakeId)
  const pending = readExportWake(current?.target)
  if (current && pending) {
    const nextHead = Math.max(pending.head, head)
    const dueAt = pending.firstAt === null || current.dueAt <= now
      ? current.dueAt
      : immediate ? now : Math.min(now + policy.idleMs, pending.firstAt + policy.maxWaitMs)
    if (dueAt === current.dueAt) {
      if (nextHead !== pending.head) yield* tx.put({ ...current, target: { ...pending, head: nextHead } })
      return
    }
    yield* scheduleWake(tx, {
      id: exportWakeId, target: { ...pending, head: nextHead, firstAt: immediate ? null : pending.firstAt }, dueAt,
    })
    return
  }
  yield* scheduleWake(tx, {
    id: exportWakeId, target: { owner: "export", firstAt: immediate ? null : now, head, attempts: 0 },
    dueAt: immediate ? now : now + Math.min(policy.idleMs, policy.maxWaitMs),
  })
})
