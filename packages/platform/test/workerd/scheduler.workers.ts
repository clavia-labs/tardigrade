import { test, expect } from "vitest"
import { env } from "cloudflare:workers"
import { evictDurableObject, runInDurableObject } from "cloudflare:test"
import { Clock, Deferred, Effect, Fiber } from "effect"
import { TestClock } from "effect/testing"
import * as fc from "fast-check"
import { createWatchdog, createScheduler, type ScheduledWake } from "@clavia/tardigrade-core"
import { cloudflareSchedulerStorage } from "../../src/cloudflare/scheduler"
import { cloudflareWatchdogStorage } from "../../src/cloudflare/watchdog"
import { schedulerProperties, schedulerAcknowledgments } from "../properties/scheduler/wakes"
import type { TestPromiseResolver } from "../fixtures/workerd/fixture.worker"

const namespace = (env as unknown as { PROMISE_RESOLVER: DurableObjectNamespace<TestPromiseResolver> }).PROMISE_RESOLVER
for (const property of [schedulerProperties, schedulerAcknowledgments]) test(`workerd ${property.name}`, async () => {
  await runInDurableObject(namespace.getByName(property.name), async (_instance, state) => {
    await property({ open: options => createScheduler({ ...options, storage: cloudflareSchedulerStorage(state.storage) }), alarmAt: () => state.storage.getAlarm() })
  })
})

test("watchdog completion preserves an effect wake in the same DO", async () => {
  await runInDurableObject(namespace.getByName("scheduler-watchdog"), async (_instance, state) => {
    const storage = cloudflareWatchdogStorage(state.storage)
    const watchdog = createWatchdog({ storage, recover: () => Effect.succeed({ status: "settled", progressCursor: 1 }), invalidate: () => Effect.void })
    const scheduler = createScheduler({ storage: cloudflareSchedulerStorage(state.storage), deliver: () => watchdog.alarm })
    const dueAt = Date.now() + 60_000
    await Effect.runPromise(scheduler.schedule({ id: "effect", target: "effect", dueAt }))
    await Effect.runPromise(storage.transaction(tx => watchdog.admit(tx, { actor: "test", instance: "main" })))
    await Effect.runPromise(scheduler.alarm)
    expect(await state.storage.getAlarm()).toBe(dueAt)
    expect((await Effect.runPromise(watchdog.status)).size).toBe(0)
  })
})

const withSchedulerClock = <Value, Failure>(startAt: number, scenario: (clock: TestClock.TestClock) => Effect.Effect<Value, Failure>) =>
  Effect.gen(function* () {
    const clock = yield* TestClock.make()
    yield* clock.setTime(startAt)
    return yield* scenario(clock).pipe(Effect.provideService(Clock.Clock, clock))
  }).pipe(Effect.scoped, Effect.timeout(5_000))

let concurrencyCases = 0

test("a due wake completes while another wake is in flight", async () => {
  await fc.assert(fc.asyncProperty(fc.integer({ min: 1, max: 100 }), fc.boolean(), (deliveryRetryMs, scheduleYTogether) =>
    runInDurableObject(namespace.getByName(`scheduler-concurrency-${concurrencyCases++}`), (_instance, state) => {
      const now = Date.now() + 60_000
      return Effect.runPromise(withSchedulerClock(now, clock => Effect.gen(function* () {
        const enteredX = yield* Deferred.make<void>()
        const releaseX = yield* Deferred.make<void>()
        const completedY = yield* Deferred.make<void>()
        const deliveries: string[] = []
        const scheduler = createScheduler({
          storage: cloudflareSchedulerStorage(state.storage),
          policy: { deliveryRetryMs },
          deliver: wake => Effect.gen(function* () {
            deliveries.push(wake.id)
            if (wake.id === "X") {
              yield* Deferred.succeed(enteredX, undefined)
              yield* Deferred.await(releaseX)
            } else yield* Deferred.succeed(completedY, undefined)
          }),
        })
        yield* scheduler.schedule({ id: "X", target: null, dueAt: now })
        if (scheduleYTogether) yield* scheduler.schedule({ id: "Y", target: null, dueAt: now })

        const firstAlarm = yield* Effect.forkChild(scheduler.alarm)
        yield* Deferred.await(enteredX)
        if (scheduleYTogether) yield* Deferred.await(completedY)

        const retryAt = now + deliveryRetryMs
        yield* clock.setTime(retryAt)
        if (!scheduleYTogether) yield* scheduler.schedule({ id: "Y", target: null, dueAt: retryAt })
        yield* scheduler.alarm

        expect(deliveries.toSorted()).toEqual(["X", "Y"])
        expect(yield* Effect.promise(() => state.storage.getAlarm())).toBe(retryAt + deliveryRetryMs)
        yield* Deferred.succeed(releaseX, undefined)
        yield* Fiber.join(firstAlarm)
        expect(yield* Effect.promise(() => state.storage.getAlarm())).toBeNull()
      })))
    })), { examples: [[1, true], [1, false]], numRuns: 12 })
})

test("an in-flight wake cannot acknowledge its replacement", async () => {
  await runInDurableObject(namespace.getByName("scheduler-replacement"), (_instance, state) => {
    const now = Date.now() + 60_000
    const deliveryRetryMs = 10
    return Effect.runPromise(withSchedulerClock(now, clock => Effect.gen(function* () {
      const entered = yield* Deferred.make<void>()
      const release = yield* Deferred.make<void>()
      const deliveries: ScheduledWake[] = []
      const scheduler = createScheduler({
        storage: cloudflareSchedulerStorage(state.storage),
        policy: { deliveryRetryMs },
        deliver: wake => Effect.gen(function* () {
          deliveries.push(wake)
          if (wake.target !== "old") return
          yield* Deferred.succeed(entered, undefined)
          yield* Deferred.await(release)
        }),
      })

      yield* scheduler.schedule({ id: "X", target: "old", dueAt: now })
      const firstAlarm = yield* Effect.forkChild(scheduler.alarm)
      yield* Deferred.await(entered)
      yield* scheduler.schedule({ id: "X", target: "replacement", dueAt: now })
      yield* scheduler.alarm
      expect(deliveries.map(wake => wake.target)).toEqual(["old"])

      yield* Deferred.succeed(release, undefined)
      yield* Fiber.join(firstAlarm)
      expect(yield* Effect.promise(() => state.storage.getAlarm())).toBe(now + deliveryRetryMs)
      yield* clock.setTime(now + deliveryRetryMs)
      yield* scheduler.alarm
      expect(deliveries.map(wake => wake.target)).toEqual(["old", "replacement"])
      expect(deliveries[1]!.generation).toBeGreaterThan(deliveries[0]!.generation)
      expect(yield* Effect.promise(() => state.storage.getAlarm())).toBeNull()
    })))
  })
})

test("a claimed wake survives eviction until its retry deadline", async () => {
  const stub = namespace.getByName("scheduler-restart")
  const now = Date.now() + 60_000
  const deliveryRetryMs = 10
  const retryAt = now + deliveryRetryMs

  const generation = await runInDurableObject(stub, (_instance, state) =>
    Effect.runPromise(withSchedulerClock(now, () => Effect.gen(function* () {
      const entered = yield* Deferred.make<number>()
      const scheduler = createScheduler({
        storage: cloudflareSchedulerStorage(state.storage),
        policy: { deliveryRetryMs },
        deliver: wake => Deferred.succeed(entered, wake.generation).pipe(Effect.andThen(Effect.never)),
      })
      yield* scheduler.schedule({ id: "X", target: null, dueAt: now })
      const alarm = yield* Effect.forkChild(scheduler.alarm)
      const generation = yield* Deferred.await(entered)
      yield* Fiber.interrupt(alarm)
      expect(yield* Effect.promise(() => state.storage.getAlarm())).toBe(retryAt)
      return generation
    }))))

  await evictDurableObject(stub)
  await runInDurableObject(stub, (_instance, state) =>
    Effect.runPromise(withSchedulerClock(now, clock => Effect.gen(function* () {
      const delivered: number[] = []
      const scheduler = createScheduler({
        storage: cloudflareSchedulerStorage(state.storage),
        deliver: wake => Effect.sync(() => { delivered.push(wake.generation) }),
      })
      yield* scheduler.restore
      expect(yield* Effect.promise(() => state.storage.getAlarm())).toBe(retryAt)
      yield* clock.setTime(retryAt - 1)
      yield* scheduler.alarm
      expect(delivered).toEqual([])
      yield* clock.setTime(retryAt)
      yield* scheduler.alarm
      expect(delivered).toEqual([generation])
      expect(yield* Effect.promise(() => state.storage.getAlarm())).toBeNull()
    }))))
})
