import { type EventExporter, type ObservedRecord, type ThreadCoordinate, type WakeOutcome } from "@clavia/tardigrade-core"
import { Cause, Clock, Effect, Exit } from "effect"
import { exportRetryDelay, type ResolvedExportPolicy } from "./policy"

export type ClaimedExportBatch =
  | { readonly _tag: "Paused"; readonly position: number; readonly attempts: number }
  | { readonly _tag: "Empty"; readonly position: number }
  | { readonly _tag: "Batch"; readonly from: number; readonly nextPosition: number; readonly attempts: number; readonly records: readonly ObservedRecord<object>[] }

export interface EventExportSource {
  readonly exportCursor: {
    readonly claimBatch: (batchSize: number, maxRetries: number) => Effect.Effect<ClaimedExportBatch, Error>
    readonly commitBatch: (expected: number, next: number) => Effect.Effect<{ readonly nextPosition: number; readonly hasMore: boolean }, Error>
  }
}

export interface EventExportResult {
  readonly exported: number
  readonly nextPosition: number
  readonly hasMore: boolean
  readonly batchSize: number
}

// flushEventBatch exports a single batch for explicit caller-driven flushes and resets attempts on success.
export const flushEventBatch = (
  source: EventExportSource,
  write: typeof EventExporter.Service.write,
  thread: ThreadCoordinate,
  policy: Pick<ResolvedExportPolicy, "batchSize" | "writeTimeoutMs">,
): Effect.Effect<EventExportResult, Error> => Effect.gen(function* () {
  const claimed = yield* source.exportCursor.claimBatch(policy.batchSize, Number.MAX_SAFE_INTEGER)
  if (claimed._tag !== "Batch") {
    return { exported: 0, nextPosition: claimed.position, hasMore: false, batchSize: policy.batchSize }
  }
  yield* write({ thread, from: claimed.from, records: claimed.records }).pipe(Effect.timeout(policy.writeTimeoutMs))
  const committed = yield* source.exportCursor.commitBatch(claimed.from, claimed.nextPosition)
  return {
    exported: claimed.records.length,
    nextPosition: committed.nextPosition,
    hasMore: committed.hasMore,
    batchSize: policy.batchSize,
  }
})

// deliverExportWake executes one 2-transaction export cycle and returns a WakeOutcome (packages/platform/quint/exportWake.qnt).
export const deliverExportWake = (
  source: EventExportSource,
  write: typeof EventExporter.Service.write,
  thread: ThreadCoordinate,
  policy: ResolvedExportPolicy,
): Effect.Effect<WakeOutcome, Error> => Effect.gen(function* () {
  const claimed = yield* source.exportCursor.claimBatch(policy.batchSize, policy.maxRetries)
  if (claimed._tag !== "Batch") return { _tag: "Done" }

  const result = yield* Effect.exit(
    write({ thread, from: claimed.from, records: claimed.records }).pipe(Effect.timeout(policy.writeTimeoutMs)),
  )
  const now = yield* Clock.currentTimeMillis
  if (Exit.isSuccess(result)) {
    const committed = yield* source.exportCursor.commitBatch(claimed.from, claimed.nextPosition)
    return committed.hasMore
      ? { _tag: "Reschedule", dueAt: now }
      : { _tag: "Done" }
  }

  if (claimed.attempts > policy.maxRetries) {
    yield* Effect.logError("Event export paused after exhausting retries", { thread, error: Cause.pretty(result.cause) })
    return { _tag: "Done" }
  }

  const delay = exportRetryDelay(policy, claimed.attempts - 1)
  return { _tag: "Reschedule", dueAt: now + delay }
})
