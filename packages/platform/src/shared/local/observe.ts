import { existsSync, statSync } from "node:fs"
import { join } from "node:path"
import { Effect, type Schema } from "effect"
import { observeRecord, RuntimeError, threadReadPolicy, validateThreadReadRange, type Recorded, type ThreadReadOptions, type ThreadReadResult } from "@clavia/tardigrade-core"
import { createJournalStore, createSupervisorStore, createThreadStore, SupervisorEvent, type ThreadCoordinate } from "@clavia/tardigrade-core"

import { decodeSqlJournalRecord, sumBoundedRecordBytes } from "../sql-journal"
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

// readLocalThread reads a bounded observed range from a thread's SQLite journal read-only without starting the actor.
export function readLocalThread<Event extends object>(driver: LocalOpener, options: { readonly storage: string; readonly coordinate: ThreadCoordinate } & ThreadReadOptions): Effect.Effect<ThreadReadResult<Event>, Error> {
  return Effect.try({
    try: () => {
      const policy = threadReadPolicy(options), filename = localThreadPath(options.storage, options.coordinate)
      if (!existsSync(filename)) {
        const from = options.from ?? 0, to = options.to ?? 0
        validateThreadReadRange(from, to, 0)
        return { position: 0, from, to, records: [], readRecords: 0, readBytes: 0, policy }
      }
      const database = driver.open(filename, "readonly")
      try {
        const hasEvents = database.get("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'experimental_events'")
        const head = hasEvents ? database.get<{ seq: number }>("SELECT seq FROM experimental_events WHERE actor = 'events' ORDER BY seq DESC LIMIT 1") : undefined
        const position = head === undefined ? 0 : head.seq + 1
        if (!Number.isSafeInteger(position) || position < 0) throw new RuntimeError("Invalid journal position")
        const from = options.from ?? 0, to = options.to ?? position
        validateThreadReadRange(from, to, position)
        const count = to - from
        if (count > policy.maxRecords) throw new RuntimeError(`Thread read exceeds maxRecords ${policy.maxRecords}`)
        if (count === 0) return { position, from, to, records: [], readRecords: 0, readBytes: 0, policy }
        const sizes = database.all<{ seq: number; byte_length: number }>("SELECT seq, CASE WHEN json_extract(event, '$.chunkCount') IS NOT NULL THEN json_extract(event, '$.byteLength') ELSE length(CAST(event AS BLOB)) END AS byte_length FROM experimental_events WHERE actor = 'events' AND seq >= ? AND seq < ? ORDER BY seq", from, to)
        const readBytes = sumBoundedRecordBytes(sizes, from, count, policy.maxBytes)
        const rows = database.all<{ seq: number; event: string }>("SELECT seq, event FROM experimental_events WHERE actor = 'events' AND seq >= ? AND seq < ? ORDER BY seq", from, to)
        if (rows.length !== count) throw new RuntimeError("Thread read range is unavailable")
        const records = rows.map((row, index) => {
          if (row.seq !== from + index || typeof row.event !== "string") throw new RuntimeError("Invalid journal sequence")
          const stored = decodeSqlJournalRecord<Event>(row.event, () => database.all<CheckpointChunk>("SELECT ordinal, payload FROM experimental_event_chunks WHERE actor = 'events' AND seq = ? ORDER BY ordinal", row.seq))
          return { position: row.seq, record: observeRecord(stored) }
        })
        return { position, from, to, records, readRecords: count, readBytes, policy }
      } finally { database.close() }
    },
    catch: RuntimeError.from,
  })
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
