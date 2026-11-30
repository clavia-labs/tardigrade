import { journalCall, observeRecord, RuntimeError, type Journal, type ThreadCoordinate } from "@clavia/tardigrade-core"
import { Effect } from "effect"
import type { EventExporter } from "./service"

export const DEFAULT_EXPORT_BATCH_SIZE = 100

export interface EventExportSource extends Pick<Journal<object>, "readPosition" | "readRange"> {
  readonly exportCursor: {
    readonly read: Effect.Effect<number, Error>
    readonly advance: (expected: number, next: number) => Effect.Effect<void, Error>
  }
}

export interface EventExportResult {
  readonly exported: number
  readonly nextPosition: number
  readonly hasMore: boolean
  readonly batchSize: number
}

export const flushEventBatch = (source: EventExportSource, write: typeof EventExporter.Service.write, thread: ThreadCoordinate, batchSize: number) => Effect.gen(function* () {
  const from = yield* source.exportCursor.read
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
    yield* source.exportCursor.advance(from, nextPosition)
  }

  return { exported, nextPosition, hasMore: nextPosition < head, batchSize }
})
