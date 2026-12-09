import { RuntimeError } from "../../runtime/effects"
import type { ObservedRecord } from "../journal"

export interface ThreadReadPolicy { readonly maxRecords: number; readonly maxBytes: number }
// DEFAULT_THREAD_READ_POLICY bounds cold thread history reads to match log query read caps.
export const DEFAULT_THREAD_READ_POLICY: ThreadReadPolicy = { maxRecords: 100_000, maxBytes: 16_000_000 }
export interface ThreadReadOptions extends Partial<ThreadReadPolicy> { readonly from?: number | undefined; readonly to?: number | undefined }
export interface PositionedRecord<Event> { readonly position: number; readonly record: ObservedRecord<Event> }
export interface ThreadReadResult<Event> {
  readonly position: number; readonly from: number; readonly to: number
  readonly records: readonly PositionedRecord<Event>[]
  readonly readRecords: number; readonly readBytes: number; readonly policy: ThreadReadPolicy
}

// threadReadPolicy validates caller limits against positive safe integers before reading.
export function threadReadPolicy(options: Partial<ThreadReadPolicy> = {}): ThreadReadPolicy {
  const policy: ThreadReadPolicy = { maxRecords: options.maxRecords ?? DEFAULT_THREAD_READ_POLICY.maxRecords, maxBytes: options.maxBytes ?? DEFAULT_THREAD_READ_POLICY.maxBytes }
  for (const [name, value] of Object.entries(policy)) if (!Number.isSafeInteger(value) || value < 1) throw new RuntimeError(`Thread read policy ${name} must be a positive safe integer`)
  return policy
}

// validateThreadReadRange checks that [from, to) lies within the committed prefix.
export function validateThreadReadRange(from: number, to: number, position: number): void {
  if (!Number.isSafeInteger(from) || !Number.isSafeInteger(to) || from < 0 || from > to || to > position) throw new RuntimeError("Thread read range is outside the committed prefix")
}
