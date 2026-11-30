import { RuntimeError } from "@clavia/tardigrade-core"
import { Effect } from "effect"
import { SqlClient } from "effect/sql"
import type { EventExportSource } from "./index"

export const sqliteExportCursor = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient
  yield* sql`CREATE TABLE IF NOT EXISTS export_cursor (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    position INTEGER NOT NULL CHECK (position >= 0)
  )`
  yield* sql`INSERT INTO export_cursor (id, position) VALUES (1, 0) ON CONFLICT (id) DO NOTHING`

  return {
    readCursor: Effect.gen(function* () {
      const [row] = yield* sql<{ position: number }>`SELECT position FROM export_cursor WHERE id = 1`
      if (!row) return yield* Effect.fail(new RuntimeError("Export cursor is missing"))
      return row.position
    }),
    advanceCursor: (expected, next) => Effect.gen(function* () {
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
    }),
  } satisfies Pick<EventExportSource, "readCursor" | "advanceCursor">
})
