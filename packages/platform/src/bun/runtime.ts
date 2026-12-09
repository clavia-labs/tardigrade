import type { ActorMethods } from "@clavia/tardigrade-core"
import type { SqliteClient } from "@effect/sql-sqlite-bun"
import { createLocalHost, localJournal, type LocalHostOptions, type LocalJournalOptions } from "../shared/local/runtime"
import { bunDriver } from "./driver"

// bunJournal opens a SQLite event journal; its caller closes it after closing the actor.
export function bunJournal<Event extends object>(options: LocalJournalOptions<Event, SqliteClient.SqliteClientConfig>) {
  return localJournal<Event, SqliteClient.SqliteClientConfig>(bunDriver, options)
}

/**
 * createBunHost keeps an instance supervisor database and separate thread databases beneath storage.
 * @deprecated Use host(actor, { layer }) from tardie/platform/bun.
 */
export function createBunHost<Event extends object, Services, State, Contracts extends ActorMethods<Event> = ActorMethods<Event>>(options: LocalHostOptions<Event, Services, State, Contracts, SqliteClient.SqliteClientConfig>) {
  return createLocalHost<Event, Services, State, Contracts, SqliteClient.SqliteClientConfig>(bunDriver, options)
}
