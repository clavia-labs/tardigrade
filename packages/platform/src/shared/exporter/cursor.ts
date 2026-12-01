import { RuntimeError } from "@clavia/tardigrade-core"
import { Effect } from "effect"
import type { SqlClient } from "effect/sql"

export interface ExportCursorState {
  readonly position: number
  readonly attempts: number
}

export const createExportCursorTable = (sql: SqlClient.SqlClient) => sql`CREATE TABLE IF NOT EXISTS export_cursor (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  position INTEGER NOT NULL CHECK (position >= 0),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0)
)`.pipe(Effect.asVoid)

export const seedExportCursor = (sql: SqlClient.SqlClient, position: number) =>
  sql`INSERT INTO export_cursor (id, position, attempts) VALUES (1, ${position}, 0) ON CONFLICT (id) DO NOTHING`.pipe(Effect.asVoid)

export const readExportCursor = (sql: SqlClient.SqlClient) =>
  sql<ExportCursorState>`SELECT position, attempts FROM export_cursor WHERE id = 1`.pipe(Effect.map(rows => rows[0]))

export const recordExportAttempt = (sql: SqlClient.SqlClient) => Effect.gen(function* () {
  const rows = yield* sql<{ attempts: number }>`
    UPDATE export_cursor
    SET attempts = attempts + 1
    WHERE id = 1
    RETURNING attempts
  `
  const attempts = rows[0]?.attempts
  if (attempts === undefined) return yield* Effect.fail(new RuntimeError("Export cursor is missing"))
  return attempts
})

export const advanceExportCursor = (sql: SqlClient.SqlClient, expected: number, next: number) => Effect.gen(function* () {
  if (!Number.isSafeInteger(expected) || !Number.isSafeInteger(next) || expected < 0 || next <= expected) {
    return yield* Effect.fail(new RuntimeError("Export cursor must advance to a greater safe integer"))
  }
  const rows = yield* sql<{ position: number }>`
    UPDATE export_cursor
    SET position = ${next}, attempts = 0
    WHERE id = 1 AND position = ${expected}
    RETURNING position
  `
  if (rows.length === 0) return yield* Effect.fail(new RuntimeError("Export cursor changed before it could advance"))
})
