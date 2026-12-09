import type { SqliteClient } from "@effect/sql-sqlite-node"
import { localJournal, type LocalJournalOptions } from "../shared/local/runtime"
import { nodeDriver } from "./driver"

// nodeJournal opens a SQLite event journal through node:sqlite; its caller closes it after closing the actor.
export function nodeJournal<Event extends object>(options: LocalJournalOptions<Event, SqliteClient.SqliteClientConfig>) {
  return localJournal<Event, SqliteClient.SqliteClientConfig>(nodeDriver, options)
}
