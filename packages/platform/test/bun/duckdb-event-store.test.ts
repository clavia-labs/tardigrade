import { expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { Effect, Schema } from "effect"
import { Actor, actorMethod, effectAtom, event, EventQuery, type EventView } from "@clavia/tardigrade-core"
import { duckdbStore, host } from "../../src/bun"

const Changed = event({ type: "Changed", amount: Schema.Int })

const counterActor = Actor.make("duckdb-e2e", Effect.succeed({
  schema: Changed,
  atom: effectAtom(() => ({ view: null, events: {}, acts: {} })),
  methods: {
    change: actorMethod({
      inputSchema: Schema.Struct({ amount: Schema.Int }),
      outputSchema: Schema.Null,
      onReceive: Changed.from((input: { readonly amount: number }) => input),
      result: () => ({ status: "completed", output: null }),
    }),
  },
}))

const waitFor = <Value>(check: () => Effect.Effect<Value, Error>, predicate: (value: Value) => boolean) =>
  Effect.gen(function* () {
    for (let attempt = 0; attempt < 40; attempt++) {
      const value = yield* check()
      if (predicate(value)) return value
      yield* Effect.sleep(25)
    }
    return yield* check()
  })

test("Bun host exports thread events to duckdbStore for direct queries, OpenIVM views, restarts, and SQL evolution", async () => {
  const directory = await mkdtemp(join(tmpdir(), "tardie-duckdb-e2e-"))
  const storage = join(directory, "threads")
  const filename = join(directory, "events.duckdb")

  const v1Views: readonly EventView[] = [{
    name: "thread_totals",
    sql: `
      SELECT thread, SUM(CAST(json_extract(payload, '$.event.body.amount') AS BIGINT)) AS total
      FROM actor_events
      WHERE json_extract_string(payload, '$.event.body.type') = 'Changed'
      GROUP BY thread
    `,
  }]
  const v2Views: readonly EventView[] = [{
    name: "thread_totals",
    sql: `
      SELECT thread, COUNT(*) AS changes, SUM(CAST(json_extract(payload, '$.event.body.amount') AS BIGINT)) AS total
      FROM actor_events
      WHERE json_extract_string(payload, '$.event.body.type') = 'Changed'
      GROUP BY thread
    `,
  }]

  const queryTotals = <Row extends Record<string, unknown>>() =>
    Effect.flatMap(EventQuery, events => events.query<Row>("SELECT * FROM thread_totals ORDER BY thread"))

  try {
    // Session 1: real host commits -> alarm flush -> direct actor_events query + onWrite OpenIVM view
    await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
      const store = yield* duckdbStore(filename, { views: v1Views })
      const runtime = yield* Effect.acquireRelease(
        host(counterActor, {
          storage,
          layer: store.query,
          exporter: { layer: store.exporter, options: { from: "earliest", batchWindowMs: 25 } },
        }),
        runtime => Effect.orDie(runtime.close),
      )

      const t1 = yield* runtime.allocateRootThread({ instance: "main", name: "t1" })
      const t2 = yield* runtime.allocateRootThread({ instance: "main", name: "t2" })
      yield* t1.invoke("change", { amount: 10 }, { id: "c1" })
      yield* t1.invoke("change", { amount: 5 }, { id: "c2" })
      yield* t2.invoke("change", { amount: 7 }, { id: "c3" })

      const raw = yield* waitFor(
        () => Effect.flatMap(EventQuery, events => events.query<{ thread: string; amount: bigint }>(
          "SELECT thread, CAST(json_extract(payload, '$.event.body.amount') AS BIGINT) AS amount FROM actor_events WHERE json_extract_string(payload, '$.event.body.type') = 'Changed' ORDER BY thread, position",
        )).pipe(Effect.provide(store.query)),
        rows => rows.length === 3,
      )
      expect(raw).toEqual([
        { thread: "t1", amount: 10n },
        { thread: "t1", amount: 5n },
        { thread: "t2", amount: 7n },
      ])

      const totals = yield* waitFor(
        () => queryTotals<{ thread: string; total: bigint }>().pipe(Effect.provide(store.query)),
        rows => rows.length === 2,
      )
      expect(totals).toEqual([
        { thread: "t1", total: 15n },
        { thread: "t2", total: 7n },
      ])
    })))

    // Session 2: reopen with manual refresh -> new host commit exports to actor_events, view updates on refresh()
    await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
      const store = yield* duckdbStore(filename, { views: v1Views, refresh: "manual" })
      const runtime = yield* Effect.acquireRelease(
        host(counterActor, {
          storage,
          layer: store.query,
          exporter: { layer: store.exporter, options: { from: "earliest", batchWindowMs: 25 } },
        }),
        runtime => Effect.orDie(runtime.close),
      )

      const t1 = yield* runtime.getThread({ instance: "main", thread: "t1" })
      expect(t1).toBeDefined()
      yield* t1!.invoke("change", { amount: 4 }, { id: "c4" })

      yield* waitFor(
        () => store.runQuery<{ n: bigint }>(
          "SELECT COUNT(*) AS n FROM actor_events WHERE json_extract_string(payload, '$.event.body.type') = 'Changed'",
        ),
        rows => rows[0]?.n === 4n,
      )

      const stale = yield* queryTotals<{ thread: string; total: bigint }>().pipe(Effect.provide(store.query))
      expect(stale).toEqual([
        { thread: "t1", total: 15n },
        { thread: "t2", total: 7n },
      ])

      yield* store.refresh("thread_totals")
      const fresh = yield* queryTotals<{ thread: string; total: bigint }>().pipe(Effect.provide(store.query))
      expect(fresh).toEqual([
        { thread: "t1", total: 19n },
        { thread: "t2", total: 7n },
      ])
      expect((yield* Effect.exit(store.refresh("missing_view")))._tag).toBe("Failure")
    })))

    // Session 3: reopen with evolved view SQL -> drops, recreates, and backfills from actor_events
    await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
      const store = yield* duckdbStore(filename, { views: v2Views })
      const evolved = yield* queryTotals<{ thread: string; changes: bigint; total: bigint }>().pipe(Effect.provide(store.query))
      expect(evolved).toEqual([
        { thread: "t1", changes: 3n, total: 19n },
        { thread: "t2", changes: 1n, total: 7n },
      ])
    })))
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

test("duckdbStore rejects invalid filenames, view definitions, and refresh policies", async () => {
  const directory = await mkdtemp(join(tmpdir(), "tardie-duckdb-validate-"))
  const filename = join(directory, "events.duckdb")
  try {
    const run = (file: string, options?: Parameters<typeof duckdbStore>[1]) =>
      Effect.runPromise(Effect.scoped(duckdbStore(file, options)))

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
