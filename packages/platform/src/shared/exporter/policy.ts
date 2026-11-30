import { RuntimeError } from "@clavia/tardigrade-core"
import { Effect } from "effect"

export interface ExportWorkerPolicy {
  readonly idleMs: number
  readonly maxWaitMs: number
  readonly retryDelayMs: number
  readonly maxRetryDelayMs: number
  readonly maxRetries: number
}

export const DEFAULT_EXPORT_WORKER_POLICY: ExportWorkerPolicy = {
  idleMs: 1_000,
  maxWaitMs: 5_000,
  retryDelayMs: 1_000,
  maxRetryDelayMs: 30_000,
  maxRetries: 3,
}

export const validateExportWorkerPolicy = (policy: ExportWorkerPolicy) => Effect.gen(function* () {
  for (const [name, value] of Object.entries(policy)) {
    const minimum = name === "maxRetries" ? 0 : 1
    if (!Number.isSafeInteger(value) || value < minimum) {
      return yield* Effect.fail(new RuntimeError(`${name} must be a safe integer greater than or equal to ${minimum}`))
    }
  }
})
