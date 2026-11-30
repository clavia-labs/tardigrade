import { journalCall, observeRecord, RuntimeError, type Journal, type ObservedRecord, type ThreadCoordinate } from "@clavia/tardigrade-core"
import { Context, Effect, Layer, Semaphore } from "effect"

export const DEFAULT_EXPORT_BATCH_SIZE = 100

export interface EventExportSource extends Pick<Journal<object>, "readPosition" | "readRange"> {
  readonly readCursor: Effect.Effect<number, Error>
  readonly advanceCursor: (expected: number, next: number) => Effect.Effect<void, Error>
}

export interface EventExportBatch {
  readonly thread: ThreadCoordinate
  readonly from: number
  readonly records: readonly ObservedRecord<object>[]
}

export interface EventExportResult {
  readonly exported: number
  readonly nextPosition: number
  readonly hasMore: boolean
  readonly batchSize: number
}

export class EventExporter extends Context.Service<EventExporter, {
  readonly flush: (thread: ThreadCoordinate) => Effect.Effect<EventExportResult, Error>
}>()("tardie/host/EventExporter") {}

export interface EventExporterOptions {
  readonly source: (thread: ThreadCoordinate) => Effect.Effect<EventExportSource, Error>
  readonly write: (batch: EventExportBatch) => Effect.Effect<void, Error>
  readonly batchSize?: number
}

export function eventExporter(options: EventExporterOptions) {
  const batchSize = options.batchSize ?? DEFAULT_EXPORT_BATCH_SIZE
  return Layer.effect(EventExporter, Effect.gen(function* () {
    if (!Number.isSafeInteger(batchSize) || batchSize < 1) {
      return yield* Effect.fail(new RuntimeError("Export batch size must be a positive safe integer"))
    }
    const writer = yield* Semaphore.make(1)
    return EventExporter.of({
      flush: thread => writer.withPermit(Effect.gen(function* () {
        const source = yield* options.source(thread)
        return yield* flushEventBatch(source, options.write, thread, batchSize)
      })),
    })
  }))
}

export const flushEventBatch = (source: EventExportSource, write: EventExporterOptions["write"], thread: ThreadCoordinate, batchSize: number) => Effect.gen(function* () {
  const from = yield* source.readCursor
  const head = yield* journalCall(() => source.readPosition())
  if (!Number.isSafeInteger(from) || !Number.isSafeInteger(head) || from < 0 || from > head) {
    return yield* Effect.fail(new RuntimeError("Export cursor is outside the journal"))
  }

  const exported = Math.min(head - from, batchSize)
  const nextPosition = from + exported
  if (exported > 0) {
    const records = yield* journalCall(() => source.readRange(from, nextPosition).map(observeRecord))
    if (records.length !== exported) {
      return yield* Effect.fail(new RuntimeError("Journal returned an incomplete export batch"))
    }
    yield* write({ thread, from, records })
    yield* source.advanceCursor(from, nextPosition)
  }

  return { exported, nextPosition, hasMore: nextPosition < head, batchSize }
})
