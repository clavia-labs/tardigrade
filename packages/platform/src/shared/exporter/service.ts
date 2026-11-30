import type { ObservedRecord, ThreadCoordinate } from "@clavia/tardigrade-core"
import { Context, type Effect } from "effect"

export interface EventExportBatch {
  readonly thread: ThreadCoordinate
  readonly from: number
  readonly records: readonly ObservedRecord<object>[]
}

export class EventExporter extends Context.Service<EventExporter, {
  readonly write: (batch: EventExportBatch) => Effect.Effect<void, Error>
}>()("tardie/host/EventExporter") {}
