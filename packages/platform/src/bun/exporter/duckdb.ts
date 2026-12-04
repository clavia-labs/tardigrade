import { EventExporter, EventQuery, RuntimeError, type EventView } from "@clavia/tardigrade-core"
import type { DuckDBConnection, DuckDBValue } from "@duckdb/node-api"
import { createRequire } from "node:module"
import { Cause, Effect, Layer, Scope, Semaphore } from "effect"

export type DuckdbViewRefresh = "onWrite" | "manual" | { readonly everyMs: number }

export const DEFAULT_DUCKDB_VIEW_REFRESH: DuckdbViewRefresh = "onWrite"

export interface DuckdbEventStoreOptions {
  readonly views?: readonly EventView[]
  readonly refresh?: DuckdbViewRefresh
}

export interface DuckdbEventStore {
  readonly exporter: Layer.Layer<EventExporter>
  readonly query: Layer.Layer<EventQuery>
  readonly layer: Layer.Layer<EventExporter | EventQuery>
  readonly write: typeof EventExporter.Service.write
  readonly runQuery: typeof EventQuery.Service.query
  readonly refresh: (name?: string) => Effect.Effect<void, Error>
}

const VIEW_IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/
const RESERVED_TABLES = new Set(["actor_events", "_event_views"])

const normalizeSql = (sql: string) => sql.trim().replace(/;+$/, "")

const validateViews = (views: readonly EventView[]) => Effect.gen(function* () {
  const seen = new Set<string>()
  const normalized: EventView[] = []
  for (const view of views) {
    if (!VIEW_IDENTIFIER.test(view.name) || RESERVED_TABLES.has(view.name.toLowerCase())) {
      return yield* Effect.fail(new RuntimeError(`Invalid event view name: ${view.name}`))
    }
    if (seen.has(view.name)) {
      return yield* Effect.fail(new RuntimeError(`Duplicate event view name: ${view.name}`))
    }
    const sql = normalizeSql(view.sql)
    if (!sql) {
      return yield* Effect.fail(new RuntimeError(`Event view ${view.name} requires a non-empty SQL query`))
    }
    seen.add(view.name)
    normalized.push({ name: view.name, sql })
  }
  return normalized
})

const validateRefresh = (refresh: DuckdbViewRefresh) => {
  if (refresh === "onWrite" || refresh === "manual") return Effect.void
  if (typeof refresh === "object" && refresh !== null && Number.isSafeInteger(refresh.everyMs) && refresh.everyMs > 0) {
    return Effect.void
  }
  return Effect.fail(new RuntimeError('DuckDB view refresh must be "onWrite", "manual", or { everyMs } with a positive safe integer'))
}

const loadOpenIvm = (connection: DuckDBConnection) =>
  Effect.tryPromise({
    try: () => connection.run("LOAD openivm"),
    catch: RuntimeError.from,
  }).pipe(
    Effect.catch(() => Effect.tryPromise({
      try: async () => {
        await connection.run("INSTALL openivm FROM community")
        await connection.run("LOAD openivm")
      },
      catch: RuntimeError.from,
    })),
  )

const syncViews = (connection: DuckDBConnection, views: readonly EventView[]) => Effect.gen(function* () {
  if (views.length === 0) return
  yield* loadOpenIvm(connection)
  yield* Effect.uninterruptible(Effect.tryPromise({
    try: () => connection.run(`
      CREATE TABLE IF NOT EXISTS _event_views (
        name VARCHAR PRIMARY KEY,
        sql VARCHAR NOT NULL
      )
    `),
    catch: RuntimeError.from,
  }))

  for (const view of views) {
    yield* Effect.uninterruptible(Effect.tryPromise({
      try: async () => {
        const reader = await connection.runAndReadAll(
          "SELECT sql FROM _event_views WHERE name = ?",
          [view.name],
        )
        const stored = reader.getRowObjects()[0]?.sql
        if (stored === view.sql) return
        if (stored !== undefined) {
          await connection.run(`DROP MATERIALIZED VIEW IF EXISTS ${view.name}`)
        }
        await connection.run(`CREATE MATERIALIZED VIEW ${view.name} AS ${view.sql}`)
        await connection.run(`PRAGMA refresh('${view.name}')`)
        await connection.run(
          "INSERT INTO _event_views (name, sql) VALUES (?, ?) ON CONFLICT (name) DO UPDATE SET sql = EXCLUDED.sql",
          [view.name, view.sql],
        )
      },
      catch: RuntimeError.from,
    }))
  }
})

// openDuckdbEventStore opens one scoped DuckDBInstance that backs both EventExporter writes and EventQuery reads.
export function openDuckdbEventStore(
  filename: string,
  options: DuckdbEventStoreOptions = {},
): Effect.Effect<DuckdbEventStore, Error, Scope.Scope> {
  return Effect.gen(function* () {
    if (!filename.trim() || filename === ":memory:") {
      return yield* Effect.fail(new RuntimeError("The event store requires a DuckDB file"))
    }
    const views = yield* validateViews(options.views ?? [])
    const refreshPolicy = options.refresh ?? DEFAULT_DUCKDB_VIEW_REFRESH
    yield* validateRefresh(refreshPolicy)

    const load = createRequire(import.meta.url)
    const { DuckDBInstance, listValue } = yield* Effect.try({
      try: () => load("@duckdb/node-api") as typeof import("@duckdb/node-api"),
      catch: RuntimeError.from,
    })
    const database = yield* Effect.acquireRelease(
      Effect.tryPromise({ try: () => DuckDBInstance.create(filename), catch: RuntimeError.from }),
      instance => Effect.sync(() => instance.closeSync()),
    )
    const writerConnection = yield* Effect.acquireRelease(
      Effect.tryPromise({ try: () => database.connect(), catch: RuntimeError.from }),
      connection => Effect.sync(() => connection.closeSync()),
    )

    yield* Effect.uninterruptible(Effect.tryPromise({
      try: () => writerConnection.run(`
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
    yield* syncViews(writerConnection, views)

    const viewNames = new Set(views.map(view => view.name))
    const writerLock = yield* Semaphore.make(1)

    const refreshUnlocked = (name?: string) => Effect.gen(function* () {
      if (views.length === 0) return
      const targets = name === undefined ? views.map(view => view.name) : [name]
      for (const target of targets) {
        if (!viewNames.has(target)) {
          return yield* Effect.fail(new RuntimeError(`Unknown event view: ${target}`))
        }
      }
      yield* Effect.uninterruptible(Effect.tryPromise({
        try: async () => {
          for (const target of targets) {
            await writerConnection.run(`PRAGMA refresh('${target}')`)
          }
        },
        catch: RuntimeError.from,
      }))
    })

    const refresh = (name?: string) => writerLock.withPermit(refreshUnlocked(name))

    const write: typeof EventExporter.Service.write = ({ thread, from, records }) => {
      if (records.length === 0) return Effect.void
      return writerLock.withPermit(Effect.gen(function* () {
        yield* Effect.uninterruptible(Effect.tryPromise({
          try: async () => {
            const payloads = listValue(records.map(record => JSON.stringify(record)))
            await writerConnection.run(`
              INSERT INTO actor_events (actor, instance, thread, position, payload)
              SELECT ?, ?, ?, ?::BIGINT + ordinal - 1, payload::JSON
              FROM unnest(?::VARCHAR[]) WITH ORDINALITY AS batch(payload, ordinal)
              ON CONFLICT (actor, instance, thread, position) DO NOTHING
            `, [thread.actor, thread.instance, thread.thread, from, payloads])
          },
          catch: RuntimeError.from,
        }))
        if (refreshPolicy === "onWrite" && views.length > 0) {
          yield* refreshUnlocked()
        }
      }))
    }

    const runQuery: typeof EventQuery.Service.query = <Row extends Record<string, unknown> = Record<string, unknown>>(
      sql: string,
      params?: readonly unknown[],
    ) => Effect.acquireUseRelease(
      Effect.tryPromise({ try: () => database.connect(), catch: RuntimeError.from }),
      connection => Effect.tryPromise({
        try: async () => {
          const values = params ? [...params] as DuckDBValue[] : undefined
          const reader = await connection.runAndReadAll(sql, values)
          return reader.getRowObjects() as unknown as readonly Row[]
        },
        catch: RuntimeError.from,
      }),
      connection => Effect.sync(() => connection.closeSync()),
    )

    if (typeof refreshPolicy === "object" && views.length > 0) {
      const scope = yield* Scope.Scope
      yield* Effect.forever(
        Effect.sleep(refreshPolicy.everyMs).pipe(
          Effect.andThen(refresh().pipe(
            Effect.catchCause(cause => Effect.logError("Periodic DuckDB view refresh failed", { error: Cause.pretty(cause) })),
          )),
        ),
      ).pipe(Effect.forkIn(scope))
    }

    const exporter = Layer.succeed(EventExporter, { write })
    const query = Layer.succeed(EventQuery, { query: runQuery })
    const layer = Layer.mergeAll(exporter, query)

    return { exporter, query, layer, write, runQuery, refresh }
  })
}
