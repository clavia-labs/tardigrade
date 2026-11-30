import { RuntimeError } from "@clavia/tardigrade-core"
import { Effect } from "effect"
import type { SqlClient } from "effect/sql"

export const createExportCursorTable = (sql: SqlClient.SqlClient) => sql`CREATE TABLE IF NOT EXISTS export_cursor (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  position INTEGER NOT NULL CHECK (position >= 0)
)`.pipe(Effect.asVoid)

export const seedExportCursor = (sql: SqlClient.SqlClient, position: number) =>
  sql`INSERT INTO export_cursor (id, position) VALUES (1, ${position}) ON CONFLICT (id) DO NOTHING`.pipe(Effect.asVoid)

export const readExportCursor = (sql: SqlClient.SqlClient) =>
  sql<{ position: number }>`SELECT position FROM export_cursor WHERE id = 1`.pipe(Effect.map(rows => rows[0]?.position))

export const advanceExportCursor = (sql: SqlClient.SqlClient, expected: number, next: number) => Effect.gen(function* () {
  if (!Number.isSafeInteger(expected) || !Number.isSafeInteger(next) || expected < 0 || next <= expected) {
    return yield* Effect.fail(new RuntimeError("Export cursor must advance to a greater safe integer"))
  }
  const rows = yield* sql<{ position: number }>`
    UPDATE export_cursor
    SET position = ${next}
    WHERE id = 1 AND position = ${expected}
    RETURNING position
  `
  if (rows.length === 0) return yield* Effect.fail(new RuntimeError("Export cursor changed before it could advance"))
})
