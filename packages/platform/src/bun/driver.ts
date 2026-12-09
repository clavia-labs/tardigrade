import { Database, type SQLQueryBindings } from "bun:sqlite"
import { SqliteClient } from "@effect/sql-sqlite-bun"
import { BunFileSystem, BunPath } from "@effect/platform-bun"
import { Layer } from "effect"
import type { LocalDatabase, LocalDriver } from "../shared/local/driver"

const open = (filename: string, mode: "readonly" | "readwrite"): LocalDatabase => {
  const database = new Database(filename, mode === "readonly" ? { readonly: true } : { readwrite: true, create: false })
  const query = <Row>(sql: string) => database.query<Row, SQLQueryBindings[]>(sql)
  return {
    get: (sql, ...params) => query<never>(sql).get(...params) ?? undefined,
    all: (sql, ...params) => query<never>(sql).all(...params),
    run: (sql, ...params) => { query(sql).run(...params) },
    close: () => database.close(),
  }
}

// bunDriver binds the local host to bun:sqlite, Bun.spawn, and Bun.file.
export const bunDriver: LocalDriver<SqliteClient.SqliteClientConfig> = {
  runtime: "Bun",
  sqlite: SqliteClient.layer,
  platform: Layer.mergeAll(BunFileSystem.layer, BunPath.layer),
  open,
  shell: async (command, options) => {
    const child = Bun.spawn(["sh", "-c", command], { cwd: options.cwd, detached: true, signal: options.signal, stdout: "pipe", stderr: "pipe" })
    return {
      pid: child.pid,
      completed: Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]).then(([stdout, stderr, code]) => ({ stdout, stderr, code })),
    }
  },
  readFile: path => Bun.file(path).stream(),
}
