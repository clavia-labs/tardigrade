import { Clock, Effect } from "effect"
import { scheduleWake, type SchedulerTransaction } from "@clavia/tardigrade-core"
import type { ExportWorkerPolicy } from "./policy"

export const exportWakeId = "export"
const exportWakeTarget = { owner: "export" } as const

// recordExportWake schedules or preserves a future export wake with a new generation (packages/platform/quint/exportWake.qnt, noStrandedEvents).
export const recordExportWake = (tx: SchedulerTransaction, policy: ExportWorkerPolicy) => Effect.gen(function* () {
  const now = yield* Clock.currentTimeMillis
  const current = yield* tx.get(exportWakeId)
  const dueAt = current && current.dueAt > now ? current.dueAt : now + policy.batchWindowMs
  yield* scheduleWake(tx, { id: exportWakeId, target: exportWakeTarget, dueAt })
})
