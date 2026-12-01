import { Clock, Context, Effect, Exit, HashSet, Ref, Schema } from "effect"
import type { Alarm } from "./alarm"
import { RuntimeError } from "../runtime/effects"

export const DEFAULT_SCHEDULER_POLICY = { deliveryRetryMs: 1_000 } as const
export interface SchedulerPolicy { readonly deliveryRetryMs: number }

export const ScheduledWake = Schema.Struct({
  id: Schema.NonEmptyString,
  target: Schema.Json,
  dueAt: Schema.Finite,
  generation: Schema.Int.check(Schema.isGreaterThan(0), Schema.isLessThanOrEqualTo(Number.MAX_SAFE_INTEGER)),
})
export type ScheduledWake = typeof ScheduledWake.Type
export type WakeRequest = Pick<ScheduledWake, "id" | "target" | "dueAt">
export type WakeOutcome =
  | { readonly _tag: "Done" }
  | { readonly _tag: "Reschedule"; readonly dueAt: number; readonly target?: Schema.Json }

export interface SchedulerTransaction {
  readonly alarm: typeof Alarm.Service
  readonly allocateGeneration: Effect.Effect<number, Error>
  readonly get: (id: string) => Effect.Effect<ScheduledWake | undefined, Error>
  readonly put: (entry: ScheduledWake) => Effect.Effect<void, Error>
  readonly delete: (id: string) => Effect.Effect<void, Error>
  readonly list: Effect.Effect<ReadonlyMap<string, ScheduledWake>, Error>
}
export interface SchedulerStorage {
  // transaction synchronizes the physical alarm once after successful wake mutations.
  readonly transaction: <Value>(work: (tx: SchedulerTransaction) => Effect.Effect<Value, Error>) => Effect.Effect<Value, Error>
}

// Scheduler owns durable wake registration; hosts dispatch its wakes through their existing runtime.
export class Scheduler extends Context.Service<Scheduler, {
  readonly schedule: (request: WakeRequest) => Effect.Effect<void, Error>
  readonly cancel: (id: string) => Effect.Effect<void, Error>
  readonly restore: Effect.Effect<void, Error>
}>()("tardigrade/Scheduler") {}

// schedulerAlarm selects the earliest persisted wake within the caller's transaction.
export const schedulerAlarm = (tx: SchedulerTransaction) => Effect.gen(function* () {
  const entries = yield* tx.list
  let earliest: number | undefined
  for (const entry of entries.values()) earliest = earliest === undefined ? entry.dueAt : Math.min(earliest, entry.dueAt)
  yield* earliest === undefined ? tx.alarm.clear : tx.alarm.set(earliest)
})

// scheduleWake replaces a wake; its transaction boundary synchronizes the physical alarm.
export const scheduleWake = (tx: SchedulerTransaction, request: WakeRequest) => Effect.gen(function* () {
  const generation = yield* tx.allocateGeneration
  const entry = yield* Schema.decodeEffect(ScheduledWake)({ ...request, generation }).pipe(Effect.mapError(RuntimeError.from))
  yield* tx.put(entry)
})

// cancelWake removes a wake; its transaction boundary preserves other owners' alarms.
export const cancelWake = (tx: SchedulerTransaction, id: string) => tx.delete(id)

// createScheduler retains unacknowledged wakes and protects replacements from stale acknowledgments (packages/platform/test/properties/scheduler/wakes.ts).
export function createScheduler(options: {
  readonly storage: SchedulerStorage
  readonly deliver: (wake: ScheduledWake) => Effect.Effect<WakeOutcome | void, Error>
  readonly policy?: Partial<SchedulerPolicy> | undefined
}) {
  const policy = { ...DEFAULT_SCHEDULER_POLICY, ...options.policy }
  for (const [key, value] of Object.entries(policy)) if (!Number.isSafeInteger(value) || value < 1) throw new RuntimeError(`Scheduler ${key} must be a positive safe integer`)
  const inFlight = Ref.makeUnsafe(HashSet.empty<string>())
  const dispatch = (entry: ScheduledWake) => Effect.acquireUseRelease(
    Ref.modify(inFlight, ids => HashSet.has(ids, entry.id)
      ? [false, ids]
      : [true, HashSet.add(ids, entry.id)]),
    acquired => Effect.gen(function* () {
      const claimed = yield* options.storage.transaction(tx => Effect.gen(function* () {
        const current = yield* tx.get(entry.id)
        const now = yield* Clock.currentTimeMillis
        if (!current || current.generation !== entry.generation || current.dueAt > now) return undefined
        yield* tx.put({ ...current, dueAt: now + policy.deliveryRetryMs })
        return acquired ? current : undefined
      }))
      if (!claimed) return
      const result = yield* Effect.exit(options.deliver(claimed))
      yield* options.storage.transaction(tx => Effect.gen(function* () {
        const current = yield* tx.get(claimed.id)
        if (current?.generation !== claimed.generation) return
        if (Exit.isFailure(result)) {
          const now = yield* Clock.currentTimeMillis
          yield* tx.put({ ...current, dueAt: now + policy.deliveryRetryMs })
        } else if (result.value?._tag === "Reschedule") {
          yield* scheduleWake(tx, {
            id: claimed.id,
            dueAt: result.value.dueAt,
            target: result.value.target ?? claimed.target,
          })
        } else {
          yield* tx.delete(claimed.id)
        }
      }))
    }),
    acquired => acquired ? Ref.update(inFlight, HashSet.remove(entry.id)) : Effect.void,
  )
  return {
    policy,
    schedule: (request: WakeRequest) => options.storage.transaction(tx => scheduleWake(tx, request)),
    cancel: (id: string) => options.storage.transaction(tx => cancelWake(tx, id)),
    restore: options.storage.transaction(() => Effect.void),
    alarm: Effect.gen(function* () {
      const entries = yield* options.storage.transaction(tx => tx.list)
      const now = yield* Clock.currentTimeMillis
      const due = [...entries.values()].filter(entry => entry.dueAt <= now)
      yield* Effect.forEach(due, dispatch, { concurrency: "unbounded", discard: true })
    }),
  }
}
