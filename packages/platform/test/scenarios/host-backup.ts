import { strict as assert } from "node:assert"
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { existsSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { Effect, Layer } from "effect"
import { SqlClient } from "effect/sql"
import { RemoteBackup, type HostCheckpoint } from "@clavia/tardigrade-core"
import { captureHostCheckpoint, restoreHostCheckpoint } from "../../src/shared/local/backup"
import type { LocalDriver } from "../../src/shared/local/driver"

// HostBackupOutcomes maps each backup case to its restored contents or the error message it failed with.
export type HostBackupOutcomes = Record<string, unknown>

const held = (checkpoint: HostCheckpoint) => Layer.succeed(RemoteBackup, RemoteBackup.of({ save: () => Effect.void, latest: Effect.succeed(checkpoint.id), load: () => Effect.succeed(checkpoint) }))
const message = (exit: Promise<unknown>) => exit.then(() => "succeeded", (error: unknown) => String(error instanceof Error && error.cause instanceof Error ? `${error.message}: ${error.cause.message}` : error))

// hostBackupOutcomes captures and restores host storage through driver's SQLite and file system, recording every case's result.
export async function hostBackupOutcomes<SqliteConfig extends { readonly filename: string }>(driver: LocalDriver<SqliteConfig>): Promise<HostBackupOutcomes> {
  const parent = await mkdtemp(join(tmpdir(), "tardigrade-host-backup-"))
  const storage = join(parent, "storage")
  const capture = (options: { readonly storage: string; readonly maxBytes?: number }, open = driver.open) =>
    Effect.runPromise(captureHostCheckpoint({ open }, { actor: "backup", storage: options.storage, ...(options.maxBytes === undefined ? {} : { policy: { maxBytes: options.maxBytes } }) }).pipe(Effect.provide(driver.platform)))
  // racing opens databases whose snapshot runs mutate first, as a concurrent writer would.
  const racing = (mutate: () => void): LocalDriver<SqliteConfig>["open"] => (filename, mode) => {
    const opened = driver.open(filename, mode)
    return { ...opened, run: (sql, ...params) => { if (sql === "VACUUM INTO ?") mutate(); opened.run(sql, ...params) } }
  }
  const restore = (destination: string, backup: Layer.Layer<RemoteBackup>) =>
    Effect.runPromise(restoreHostCheckpoint({ actor: "backup", storage: destination, backup }).pipe(Effect.provide(driver.platform)))
  try {
    await mkdir(join(storage, "threads"), { recursive: true })
    // SAFETY: both drivers' SQLite configs accept a bare filename.
    await Effect.runPromise(Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      yield* sql`PRAGMA journal_mode = WAL`
      yield* sql`CREATE TABLE state (value TEXT)`
      yield* sql`INSERT INTO state VALUES ('kept')`
    }).pipe(Effect.provide(driver.sqlite({ filename: join(storage, "state.sqlite") } as SqliteConfig))))
    await writeFile(join(storage, "threads", "notes.txt"), "host notes")
    const checkpoint = await capture({ storage })
    const restored = join(parent, "restored")
    const id = await restore(restored, held(checkpoint))
    const database = driver.open(join(restored, "state.sqlite"), "readonly")
    const rows = (() => { try { return database.all<{ value: string }>("SELECT value FROM state") } finally { database.close() } })()
    const outcomes: HostBackupOutcomes = {
      roundTrip: { sameId: id === checkpoint.id, rows, notes: await readFile(join(restored, "threads", "notes.txt"), "utf8") },
      oversized: await message(capture({ storage, maxBytes: 1 })),
      occupied: await message(restore(restored, held(checkpoint))),
      damaged: await message(restore(join(parent, "damaged"), held({ ...checkpoint, digest: "damaged" }))).then(error => ({ error, created: existsSync(join(parent, "damaged")) })),
      committed: await message(capture({ storage }, racing(() => {
        const writer = driver.open(join(storage, "state.sqlite"), "readwrite")
        try { writer.run("INSERT INTO state VALUES ('raced')") } finally { writer.close() }
      }))),
      written: await message(capture({ storage }, racing(() => writeFileSync(join(storage, "threads", "notes.txt"), "rewritten host notes")))),
    }
    const linked = join(parent, "linked")
    await mkdir(linked)
    await symlink(join(storage, "threads"), join(linked, "threads"))
    outcomes["symlink"] = await message(capture({ storage: linked }))
    return outcomes
  } finally {
    await rm(parent, { recursive: true, force: true })
  }
}

// assertHostBackupOutcomes checks the outcomes hostBackupOutcomes records on any runtime.
export function assertHostBackupOutcomes(outcomes: HostBackupOutcomes): void {
  assert.deepEqual(outcomes["roundTrip"], { sameId: true, rows: [{ value: "kept" }], notes: "host notes" })
  assert.match(String(outcomes["oversized"]), /checkpoint exceeds maxBytes 1/)
  assert.match(String(outcomes["occupied"]), /restore destination already exists/)
  assert.match(String((outcomes["damaged"] as { error: string }).error), /checkpoint digest mismatch/)
  assert.equal((outcomes["damaged"] as { created: boolean }).created, false)
  assert.match(String(outcomes["committed"]), /storage changed during checkpoint capture/)
  assert.match(String(outcomes["written"]), /storage changed during checkpoint capture/)
  assert.match(String(outcomes["symlink"]), /backup storage contains a symbolic link: threads/)
}
