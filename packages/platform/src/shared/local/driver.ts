import type { FileSystem, Layer, Path } from "effect"
import type { SqlClient } from "effect/sql"

type LocalSqliteValue = string | number | bigint | null | Uint8Array

// LocalDatabase is the synchronous SQLite surface a local host uses outside Effect SQL, for thread observation and checkpoint capture.
export interface LocalDatabase {
  readonly get: <Row>(sql: string, ...params: ReadonlyArray<LocalSqliteValue>) => Row | undefined
  readonly all: <Row>(sql: string, ...params: ReadonlyArray<LocalSqliteValue>) => Array<Row>
  readonly run: (sql: string, ...params: ReadonlyArray<LocalSqliteValue>) => void
  readonly close: () => void
}

// LocalShellProcess is a shell command started in its own process group, so pid addresses the group; code is 128 plus the signal number when a signal ended the shell.
export interface LocalShellProcess {
  readonly pid: number
  readonly completed: Promise<{ readonly stdout: string; readonly stderr: string; readonly code: number | null }>
}

// LocalDriver binds the local host to one JavaScript runtime's SQLite, process, and file APIs; platform provides Effect's FileSystem and Path for that runtime.
export interface LocalDriver<SqliteConfig extends { readonly filename: string }> {
  readonly runtime: string
  readonly sqlite: (config: SqliteConfig) => Layer.Layer<SqlClient.SqlClient, Error>
  readonly platform: Layer.Layer<FileSystem.FileSystem | Path.Path>
  readonly open: (filename: string, mode: "readonly" | "readwrite") => LocalDatabase
  readonly shell: (command: string, options: { readonly cwd: string; readonly signal: AbortSignal }) => Promise<LocalShellProcess>
  readonly readFile: (path: string) => ReadableStream<Uint8Array>
}
