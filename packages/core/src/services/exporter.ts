import type { ThreadCoordinate } from "../actor/thread"
import type { ObservedRecord } from "./journal"
import { Context, type Effect } from "effect"

export interface EventExportBatch {
  readonly thread: ThreadCoordinate
  readonly from: number
  readonly records: readonly ObservedRecord<object>[]
}

export interface EventView {
  readonly name: string
  readonly sql: string
}

export class EventExporter extends Context.Service<EventExporter, {
  readonly write: (batch: EventExportBatch) => Effect.Effect<void, Error>
}>()("tardigrade/EventExporter") {}

export class EventQuery extends Context.Service<EventQuery, {
  readonly query: <Row extends Record<string, unknown> = Record<string, unknown>>(
    sql: string,
    params?: readonly unknown[],
  ) => Effect.Effect<readonly Row[], Error>
}>()("tardigrade/EventQuery") {}
