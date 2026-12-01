import { RuntimeError } from "@clavia/tardigrade-core"
import { Effect } from "effect"

export type ExportFrom = "earliest" | "latest"

export const DEFAULT_EXPORT_FROM: ExportFrom = "latest"
export const DEFAULT_EXPORT_BATCH_SIZE = 100

const validateExportFrom = (from: ExportFrom) => from === "earliest" || from === "latest"
  ? Effect.void
  : Effect.fail(new RuntimeError('Export from must be "earliest" or "latest"'))

export interface ExportWorkerPolicy {
  readonly batchWindowMs: number
  readonly writeTimeoutMs: number
  readonly retryDelayMs: number
  readonly maxRetryDelayMs: number
  readonly maxRetries: number
}

export interface ExportOptions extends Partial<ExportWorkerPolicy> {
  readonly from?: ExportFrom
  readonly batchSize?: number
}

export const DEFAULT_EXPORT_WORKER_POLICY: ExportWorkerPolicy = {
  batchWindowMs: 1_000,
  writeTimeoutMs: 30_000,
  retryDelayMs: 1_000,
  maxRetryDelayMs: 30_000,
  maxRetries: 3,
}

const validateExportWorkerPolicy = (policy: ExportWorkerPolicy) => Effect.gen(function* () {
  for (const [name, value] of Object.entries(policy)) {
    const minimum = name === "maxRetries" ? 0 : 1
    if (!Number.isSafeInteger(value) || value < minimum) {
      return yield* Effect.fail(new RuntimeError(`${name} must be a safe integer greater than or equal to ${minimum}`))
    }
  }
})

const validateExportBatchSize = (size: number) => Number.isSafeInteger(size) && size > 0
  ? Effect.void
  : Effect.fail(new RuntimeError("Export batch size must be a positive safe integer"))

export const resolveExportOptions = (options: ExportOptions = {}) => Effect.gen(function* () {
  const { from = DEFAULT_EXPORT_FROM, batchSize = DEFAULT_EXPORT_BATCH_SIZE, ...overrides } = options
  const worker = { ...DEFAULT_EXPORT_WORKER_POLICY, ...overrides }
  yield* validateExportFrom(from)
  yield* validateExportBatchSize(batchSize)
  yield* validateExportWorkerPolicy(worker)
  return { ...worker, from, batchSize }
})

export type ResolvedExportPolicy = Effect.Success<ReturnType<typeof resolveExportOptions>>

export const exportRetryDelay = (policy: ExportWorkerPolicy, retries: number) =>
  Math.min(policy.retryDelayMs * 2 ** retries, policy.maxRetryDelayMs)
