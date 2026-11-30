import { RuntimeError } from "@clavia/tardigrade-core"
import { Effect } from "effect"

export type ExportFrom = "earliest" | "latest"

export const DEFAULT_EXPORT_FROM: ExportFrom = "earliest"

export const validateExportFrom = (from: ExportFrom) => from === "earliest" || from === "latest"
  ? Effect.void
  : Effect.fail(new RuntimeError('Export from must be "earliest" or "latest"'))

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

export const validateExportBatchSize = (size: number) => Number.isSafeInteger(size) && size > 0
  ? Effect.void
  : Effect.fail(new RuntimeError("Export batch size must be a positive safe integer"))

export const exportRetryDelay = (policy: ExportWorkerPolicy, retries: number) =>
  Math.min(policy.retryDelayMs * 2 ** retries, policy.maxRetryDelayMs)
