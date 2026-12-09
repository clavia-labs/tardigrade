import { spawn } from "node:child_process"
import { createReadStream, existsSync } from "node:fs"
import { constants } from "node:os"
import { DatabaseSync } from "node:sqlite"
import { Readable } from "node:stream"
import { SqliteClient } from "@effect/sql-sqlite-node"
import { NodeFileSystem, NodePath } from "@effect/platform-node"
import { Layer } from "effect"
import type { LocalDatabase, LocalDriver, LocalShellProcess } from "../shared/local/driver"

const open = (filename: string, mode: "readonly" | "readwrite"): LocalDatabase => {
  if (mode === "readwrite" && !existsSync(filename)) throw new Error(`SQLite database does not exist: ${filename}`)
  const database = new DatabaseSync(filename, { readOnly: mode === "readonly" })
  return {
    // SAFETY: callers name the row shape their SQL selects; node:sqlite returns plain column records.
    get: <Row>(sql: string, ...params: ReadonlyArray<string | number | bigint | null | Uint8Array>) => database.prepare(sql).get(...params) as Row | undefined,
    // SAFETY: as for get.
    all: <Row>(sql: string, ...params: ReadonlyArray<string | number | bigint | null | Uint8Array>) => database.prepare(sql).all(...params) as Array<Row>,
    run: (sql, ...params) => { database.prepare(sql).run(...params) },
    close: () => database.close(),
  }
}

const shell = (command: string, options: { readonly cwd: string }) => new Promise<LocalShellProcess>((resolve, reject) => {
  const child = spawn("sh", ["-c", command], { cwd: options.cwd, detached: true, stdio: ["ignore", "pipe", "pipe"] })
  const stdout: Array<Buffer> = []
  const stderr: Array<Buffer> = []
  child.stdout.on("data", (chunk: Buffer) => stdout.push(chunk))
  child.stderr.on("data", (chunk: Buffer) => stderr.push(chunk))
  child.once("error", reject)
  child.once("spawn", () => {
    child.off("error", reject)
    const completed = new Promise<{ stdout: string; stderr: string; code: number | null }>((done, fail) => {
      child.once("error", fail)
      child.once("close", (code, signal) => done({
        stdout: Buffer.concat(stdout).toString("utf8"),
        stderr: Buffer.concat(stderr).toString("utf8"),
        code: code ?? (signal === null ? null : 128 + constants.signals[signal]),
      }))
    })
    // SAFETY: Node assigns pid before it emits spawn.
    resolve({ pid: child.pid!, completed })
  })
})

// nodeDriver binds the local host to node:sqlite, node:child_process, and node:fs.
export const nodeDriver: LocalDriver<SqliteClient.SqliteClientConfig> = {
  runtime: "Node",
  sqlite: SqliteClient.layer,
  platform: Layer.mergeAll(NodeFileSystem.layer, NodePath.layer),
  open,
  shell,
  // SAFETY: a byte file stream converts to a web stream of Uint8Array chunks.
  readFile: path => Readable.toWeb(createReadStream(path)) as ReadableStream<Uint8Array>,
}
