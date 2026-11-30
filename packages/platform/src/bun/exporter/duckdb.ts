import { RuntimeError } from "@clavia/tardigrade-core"
import { createRequire } from "node:module"
import { Effect, Layer } from "effect"
import { EventExporter } from "../../shared/exporter/service"

export function duckdbExporter(filename: string) {
  return Layer.effect(EventExporter, Effect.gen(function* () {
    if (!filename.trim() || filename === ":memory:") {
      return yield* Effect.fail(new RuntimeError("The exporter requires a DuckDB file"))
    }
    const load = createRequire(import.meta.url)
    const { DuckDBInstance, listValue } = yield* Effect.try({
      try: () => load("@duckdb/node-api") as typeof import("@duckdb/node-api"),
      catch: RuntimeError.from,
    })
    const database = yield* Effect.acquireRelease(
      Effect.tryPromise({ try: () => DuckDBInstance.create(filename), catch: RuntimeError.from }),
      instance => Effect.sync(() => instance.closeSync()),
    )
    const connection = yield* Effect.acquireRelease(
      Effect.tryPromise({ try: () => database.connect(), catch: RuntimeError.from }),
      connection => Effect.sync(() => connection.closeSync()),
    )
    yield* Effect.uninterruptible(Effect.tryPromise({
      try: () => connection.run(`
        CREATE TABLE IF NOT EXISTS actor_events (
          actor VARCHAR NOT NULL,
          instance VARCHAR NOT NULL,
          thread VARCHAR NOT NULL,
          position BIGINT NOT NULL CHECK (position >= 0),
          payload JSON NOT NULL,
          PRIMARY KEY (actor, instance, thread, position)
        )
      `),
      catch: RuntimeError.from,
    }))

    const write: typeof EventExporter.Service.write = ({ thread, from, records }) => {
      if (records.length === 0) return Effect.void
      return Effect.uninterruptible(Effect.tryPromise({
        try: async () => {
          const payloads = listValue(records.map(record => JSON.stringify(record)))
          await connection.run(`
            INSERT INTO actor_events (actor, instance, thread, position, payload)
            SELECT ?, ?, ?, ?::BIGINT + ordinal - 1, payload::JSON
            FROM unnest(?::VARCHAR[]) WITH ORDINALITY AS batch(payload, ordinal)
            ON CONFLICT (actor, instance, thread, position) DO NOTHING
          `, [thread.actor, thread.instance, thread.thread, from, payloads])
        },
        catch: RuntimeError.from,
      }))
    }
    return { write }
  }))
}
