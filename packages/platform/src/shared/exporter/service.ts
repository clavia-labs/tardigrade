import { Context, type Effect } from "effect"

export class EventExporter extends Context.Service<EventExporter, {
  readonly requestFlush: Effect.Effect<void, Error>
}>()("tardie/host/EventExporter") {}
