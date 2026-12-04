import { expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { Effect } from "effect"
import { EventExporter, EventQuery, type EventView, type ObservedRecord, type ThreadCoordinate } from "@clavia/tardigrade-core"
import { openDuckdbEventStore } from "../../src/bun"

const thread = (name: string): ThreadCoordinate => ({
  actor: "agent",
  instance: "default",
  thread: name,
})

const record = (type: string, value: number): ObservedRecord<object> => ({
  event: { type, value },
})

test("openDuckdbEventStore serves EventExporter writes and EventQuery reads from one instance", async () => {
  const directory = await mkdtemp(join(tmpdir(), "tardie-duckdb-store-"))
  const filename = join(directory, "events.duckdb")
  try {
    await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
      const store = yield* openDuckdbEventStore(filename)
      const writeAndQuery = Effect.gen(function* () {
        const exporter = yield* EventExporter
        const query = yield* EventQuery
        yield* exporter.write({ thread: thread("t1"), from: 0, records: [record("A", 1), record("B", 2)] })
        yield* exporter.write({ thread: thread("t1"), from: 0, records: [record("A", 1), record("B", 2)] })
        yield* exporter.write({ thread: thread("t2"), from: 0, records: [record("C", 3)] })
        return yield* query.query<{ thread: string; position: bigint; event_type: string }>(
          "SELECT thread, position, json_extract_string(payload, '$.event.type') AS event_type FROM actor_events ORDER BY thread, position",
        )
      }).pipe(Effect.provide(store.layer))

      const rows = yield* writeAndQuery
      expect(rows).toEqual([
        { thread: "t1", position: 0n, event_type: "A" },
        { thread: "t1", position: 1n, event_type: "B" },
        { thread: "t2", position: 0n, event_type: "C" },
      ])
    })))
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

test("openDuckdbEventStore rejects invalid filenames, view definitions, and refresh policies", async () => {
  const directory = await mkdtemp(join(tmpdir(), "tardie-duckdb-validate-"))
  const filename = join(directory, "events.duckdb")
  try {
    const run = (file: string, options?: Parameters<typeof openDuckdbEventStore>[1]) =>
      Effect.runPromise(Effect.scoped(openDuckdbEventStore(file, options)))

    await expect(run("")).rejects.toThrow("The event store requires a DuckDB file")
    await expect(run(":memory:")).rejects.toThrow("The event store requires a DuckDB file")
    await expect(run(filename, { views: [{ name: "actor_events", sql: "SELECT 1" }] })).rejects.toThrow("Invalid event view name")
    await expect(run(filename, { views: [{ name: "bad-name", sql: "SELECT 1" }] })).rejects.toThrow("Invalid event view name")
    await expect(run(filename, {
      views: [
        { name: "counts", sql: "SELECT COUNT(*) AS n FROM actor_events" },
        { name: "counts", sql: "SELECT COUNT(*) AS n FROM actor_events" },
      ],
    })).rejects.toThrow("Duplicate event view name")
    await expect(run(filename, { views: [{ name: "empty", sql: "   " }] })).rejects.toThrow("non-empty SQL query")
    await expect(run(filename, { refresh: { everyMs: 0 } })).rejects.toThrow("DuckDB view refresh")
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

test("openDuckdbEventStore maintains OpenIVM views across writes, restarts, and SQL changes", async () => {
  const directory = await mkdtemp(join(tmpdir(), "tardie-duckdb-ivm-"))
  const filename = join(directory, "events.duckdb")
  const v1Views: readonly EventView[] = [
    {
      name: "event_type_counts",
      sql: `
        SELECT actor, json_extract_string(payload, '$.event.type') AS event_type, COUNT(*) AS cnt
        FROM actor_events
        GROUP BY actor, json_extract_string(payload, '$.event.type')
      `,
    },
  ]
  const v2Views: readonly EventView[] = [
    {
      name: "event_type_counts",
      sql: `
        SELECT json_extract_string(payload, '$.event.type') AS event_type, COUNT(*) AS cnt
        FROM actor_events
        GROUP BY json_extract_string(payload, '$.event.type')
      `,
    },
  ]

  try {
    // Session 1: write with default onWrite refresh and duplicate replay
    await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
      const store = yield* openDuckdbEventStore(filename, { views: v1Views })
      yield* store.write({ thread: thread("t1"), from: 0, records: [record("A", 1), record("B", 2)] })
      yield* store.write({ thread: thread("t1"), from: 0, records: [record("A", 1), record("B", 2)] })
      const rows = yield* store.runQuery<{ actor: string; event_type: string; cnt: bigint }>(
        "SELECT actor, event_type, cnt FROM event_type_counts ORDER BY event_type",
      )
      expect(rows).toEqual([
        { actor: "agent", event_type: "A", cnt: 1n },
        { actor: "agent", event_type: "B", cnt: 1n },
      ])
    })))

    // Session 2: reopen with same SQL in manual mode, insert, then refresh explicitly
    await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
      const store = yield* openDuckdbEventStore(filename, { views: v1Views, refresh: "manual" })
      yield* store.write({ thread: thread("t1"), from: 2, records: [record("A", 3), record("C", 4)] })
      const before = yield* store.runQuery<{ event_type: string; cnt: bigint }>(
        "SELECT event_type, cnt FROM event_type_counts ORDER BY event_type",
      )
      expect(before).toEqual([
        { event_type: "A", cnt: 1n },
        { event_type: "B", cnt: 1n },
      ])
      yield* store.refresh("event_type_counts")
      const after = yield* store.runQuery<{ event_type: string; cnt: bigint }>(
        "SELECT event_type, cnt FROM event_type_counts ORDER BY event_type",
      )
      expect(after).toEqual([
        { event_type: "A", cnt: 2n },
        { event_type: "B", cnt: 1n },
        { event_type: "C", cnt: 1n },
      ])
      const unknown = yield* Effect.exit(store.refresh("missing_view"))
      expect(unknown._tag).toBe("Failure")
    })))

    // Session 3: reopen with changed SQL; view drops, recreates, and backfills from actor_events
    await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
      const store = yield* openDuckdbEventStore(filename, { views: v2Views })
      const rows = yield* store.runQuery<{ event_type: string; cnt: bigint }>(
        "SELECT * FROM event_type_counts ORDER BY event_type",
      )
      expect(rows).toEqual([
        { event_type: "A", cnt: 2n },
        { event_type: "B", cnt: 1n },
        { event_type: "C", cnt: 1n },
      ])
    })))
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})
