import { existsSync, statSync } from "node:fs"
import { join } from "node:path"
import { Effect, type Schema } from "effect"
import { RuntimeError, type Recorded } from "@clavia/tardigrade-core"
import { createJournalStore, createSupervisorStore, createThreadStore, SupervisorEvent, type ThreadCoordinate } from "@clavia/tardigrade-core"

import { decodeSqlJournalRecord } from "../sql-journal"
import type { CheckpointChunk } from "../checkpoint/chunks"
import type { LocalDriver } from "./driver"

type LocalOpener = Pick<LocalDriver<never>, "open">

const encoded = (value: string) => Buffer.from(value).toString("base64url")
// localSupervisorPath and localThreadPath lay out storage identically on every runtime, so Bun and Node hosts open each other's directories.
export const localSupervisorPath = (storage: string, actor: string, instance: string) => join(storage, `${encoded(JSON.stringify([actor, instance]))}.sqlite`)
export const localThreadPath = (storage: string, coordinate: ThreadCoordinate) => join(`${localSupervisorPath(storage, coordinate.actor, coordinate.instance)}.threads`, `${encoded(coordinate.thread)}.sqlite`)

function reader<Event extends object>(driver: LocalOpener, filename: string, actor: string) {
  return (after: number): Effect.Effect<readonly Recorded<Event>[], Error> => Effect.try({ try: () => {
    if (!existsSync(filename)) return []
    const database = driver.open(filename, "readonly")
    try {
      if (!database.get("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'experimental_events'")) return []
      return database.all<{ seq: number; event: string }>("SELECT seq, event FROM experimental_events WHERE actor = ? AND seq > ? ORDER BY seq", actor, after).map((row, index) => {
        if (row.seq !== after + index + 1) throw new RuntimeError("Invalid journal sequence")
        return decodeSqlJournalRecord<Event>(row.event, () => database.all<CheckpointChunk>("SELECT ordinal, payload FROM experimental_event_chunks WHERE actor = ? AND seq = ? ORDER BY ordinal", actor, row.seq))
      })
    } finally { database.close() }
  }, catch: RuntimeError.from })
}

// observeLocalThread reads committed events and projections without starting the actor.
export function observeLocalThread<Event extends object>(driver: LocalOpener, options: { readonly storage: string; readonly coordinate: ThreadCoordinate; readonly schema: Schema.Schema<Event> }) {
  const journal = createJournalStore({ schema: options.schema, read: reader<Event>(driver, localThreadPath(options.storage, options.coordinate), "events") })
  return { ...createThreadStore(options.coordinate, journal), events: journal.events, records: journal.records, refresh: journal.refresh, close: journal.close }
}

// observeLocalSupervisor reads the thread directory without provisioning threads.
export function observeLocalSupervisor(driver: LocalOpener, options: { readonly storage: string; readonly actor: string; readonly instance: string }) {
  const journal = createJournalStore({ schema: SupervisorEvent, read: reader<SupervisorEvent>(driver, localSupervisorPath(options.storage, options.actor, options.instance), "supervisor") })
  return { ...createSupervisorStore(journal), refresh: journal.refresh, close: journal.close }
}

// localThreadActivity returns SQLite file activity time, or undefined when the thread has no database.
export function localThreadActivity(storage: string, coordinate: ThreadCoordinate): number | undefined {
  const filename = localThreadPath(storage, coordinate)
  const times = [filename, `${filename}-wal`].map(path => statSync(path, { throwIfNoEntry: false })?.mtimeMs).filter((time): time is number => time !== undefined)
  return times.length ? Math.max(...times) : undefined
}
