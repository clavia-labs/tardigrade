import type { ThreadCoordinate } from "@clavia/tardigrade-core"
import { Clock, Duration, Effect, Queue } from "effect"
import { exportPaused, type EventExportResult } from "../../shared/exporter"
import { DEFAULT_EXPORT_WORKER_POLICY, exportRetryDelay, validateExportWorkerPolicy, type ExportWorkerPolicy } from "../../shared/exporter/policy"

interface PendingThread {
  readonly thread: ThreadCoordinate
  readonly dueAt: bigint
  readonly maxAt: bigint | null
  readonly retries: number
}

const threadKey = (thread: ThreadCoordinate) => JSON.stringify([thread.actor, thread.instance, thread.thread])

export function startExportWorker(
  flush: (thread: ThreadCoordinate) => Effect.Effect<EventExportResult, Error>,
  options: Partial<ExportWorkerPolicy> = {},
) {
  const policy = { ...DEFAULT_EXPORT_WORKER_POLICY, ...options }
  return Effect.gen(function* () {
    yield* validateExportWorkerPolicy(policy)
    const wake = yield* Effect.acquireRelease(Queue.sliding<void>(1), Queue.shutdown)
    const pending = new Map<string, PendingThread>()
    const paused = new Set<string>()
    const idle = BigInt(policy.idleMs) * 1_000_000n
    const maxWait = BigInt(policy.maxWaitMs) * 1_000_000n

    const reschedule = (key: string, thread: ThreadCoordinate, delay: bigint, retries: number) =>
      Clock.monotonicTimeNanos.pipe(Effect.map(now => {
        pending.set(key, { thread, dueAt: now + delay, maxAt: null, retries })
      }))

    const notify = (thread: ThreadCoordinate, immediate: boolean) => Effect.gen(function* () {
      const now = yield* Clock.monotonicTimeNanos
      const key = threadKey(thread)
      if (paused.has(key)) return false
      const current = pending.get(key)
      if (current && (current.maxAt === null || current.dueAt <= now)) return true
      const maxAt = immediate ? null : current?.maxAt ?? now + maxWait
      const idleAt = now + idle
      const dueAt = maxAt === null ? now : idleAt < maxAt ? idleAt : maxAt
      pending.set(key, { thread, dueAt, maxAt, retries: 0 })
      yield* Queue.offer(wake, undefined)
      return true
    })

    yield* Effect.forkScoped(Effect.gen(function* () {
      while (true) {
        let next: [string, PendingThread] | undefined
        for (const entry of pending) {
          if (!next || entry[1].dueAt < next[1].dueAt) next = entry
        }
        if (!next) {
          yield* Queue.take(wake)
          continue
        }

        const [key, entry] = next
        const now = yield* Clock.monotonicTimeNanos
        if (pending.get(key) !== entry) continue
        if (entry.dueAt > now) {
          yield* Queue.take(wake).pipe(Effect.timeoutOption(Duration.nanos(entry.dueAt - now)))
          continue
        }

        pending.delete(key)
        yield* flush(entry.thread).pipe(Effect.matchEffect({
          onSuccess: result => result.hasMore ? reschedule(key, entry.thread, 0n, 0) : Effect.void,
          onFailure: error => {
            if (entry.retries < policy.maxRetries) {
              const delayMs = exportRetryDelay(policy, entry.retries)
              return reschedule(key, entry.thread, BigInt(delayMs) * 1_000_000n, entry.retries + 1)
            }
            return Effect.sync(() => {
              pending.delete(key)
              paused.add(key)
            }).pipe(Effect.andThen(Effect.logError("Event export paused after exhausting retries", {
              thread: entry.thread,
              retries: entry.retries,
              error: error.message,
            })))
          },
        }))
      }
    }))

    return {
      policy,
      notify: (thread: ThreadCoordinate) => notify(thread, false).pipe(Effect.asVoid),
      requestFlush: (thread: ThreadCoordinate) => notify(thread, true).pipe(
        Effect.flatMap(accepted => accepted ? Effect.void : exportPaused),
      ),
    }
  })
}
