import { Clock, Data, Effect, FileSystem, Layer, Option, Path, type PlatformError, Result } from "effect"
import { Digest, SecureRandom } from "effect/crypto"
import { Base64 } from "effect/encoding"
import { KeyValueStore } from "effect/persistence"
import { RemoteBackup, RemoteBackupError, remoteBackupFromKeyValueStore, type HostCheckpoint } from "@clavia/tardigrade-core"
import type { LocalDatabase, LocalDriver } from "./driver"

// LocalPlatform is the file system and path services local checkpoints read and write through; each driver supplies its runtime's layer.
export type LocalPlatform = FileSystem.FileSystem | Path.Path

// directoryBackup stores checkpoints in a filesystem directory reached through platform; callers must choose a destination outside host storage.
export const directoryBackup = (options: { readonly directory: string; readonly namespace: string }, platform: Layer.Layer<LocalPlatform>) =>
  remoteBackupFromKeyValueStore(options.namespace).pipe(
    Layer.provide(KeyValueStore.layerFileSystem(options.directory)),
    Layer.provide(platform),
  )

const crypto = Layer.mergeAll(Digest.layerWebCrypto, SecureRandom.layerWebCrypto)
const sha256 = (bytes: Uint8Array) => Effect.gen(function* () {
  const digest = yield* Digest.Digest
  return yield* digest.digestHex(Digest.sha256, bytes)
})
const backupError = (message: string, cause: unknown): RemoteBackupError => new RemoteBackupError({ message, cause })

// CheckpointError reports a checkpoint that cannot be captured or restored; cause holds the SQLite or parse failure behind it.
class CheckpointError extends Data.TaggedError("CheckpointError")<{
  readonly message: string
  readonly cause?: unknown
}> {}

const failure = (message: string) => Effect.fail(new CheckpointError({ message }))
const attempt = <A>(evaluate: () => A) => Effect.try({ try: evaluate, catch: cause => new CheckpointError({ message: cause instanceof Error ? cause.message : String(cause), cause }) })

export interface CheckpointPolicy {
  readonly maxBytes: number
}

export const DEFAULT_CHECKPOINT_POLICY: CheckpointPolicy = { maxBytes: 256 * 1024 * 1024 }

interface CheckpointFile {
  readonly path: string
  readonly digest: string
  readonly data: string
}

interface CheckpointPayload {
  readonly version: 1
  readonly files: ReadonlyArray<CheckpointFile>
}

const filesIn = (directory: string, root: string): Effect.Effect<ReadonlyArray<string>, CheckpointError | PlatformError.PlatformError, LocalPlatform> => Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  if (!(yield* fs.exists(directory))) return []
  const entries = [...yield* fs.readDirectoryEntries(directory)].sort((a, b) => a.name.localeCompare(b.name))
  const names = new Set(entries.map(entry => entry.name))
  const found: Array<string> = []
  for (const entry of entries) {
    const database = entry.name.replace(/\.sqlite(?:-wal|-shm|-journal)$/, ".sqlite")
    if (database !== entry.name && names.has(database)) continue
    const file = path.join(directory, entry.name)
    if (entry.type === "SymbolicLink") return yield* failure(`backup storage contains a symbolic link: ${path.relative(root, file)}`)
    if (entry.type === "Directory") found.push(...yield* filesIn(file, root))
    else if (entry.type === "File") found.push(file)
    else return yield* failure(`backup storage contains an unsupported entry: ${path.relative(root, file)}`)
  }
  return found
})

// fileStamp identifies a file version at the millisecond mtime FileSystem reports; SQLite databases are also compared by PRAGMA data_version.
const fileStamp = (file: string) => Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem
  const info = yield* fs.stat(file)
  return `${info.dev}:${Option.getOrUndefined(info.ino)}:${info.size}:${Option.getOrUndefined(Option.map(info.mtime, mtime => mtime.getTime()))}`
})

const dataVersion = (database: LocalDatabase) => attempt(() => database.get<{ data_version: number }>("PRAGMA data_version")!.data_version)

const resolveMaxBytes = (policy: Partial<CheckpointPolicy> | undefined) => {
  const maxBytes = policy?.maxBytes ?? DEFAULT_CHECKPOINT_POLICY.maxBytes
  return Number.isSafeInteger(maxBytes) && maxBytes > 0 ? Effect.succeed(maxBytes) : failure("checkpoint maxBytes must be a positive integer")
}

// captureHostCheckpoint snapshots SQLite databases and rejects detected storage changes during capture.
export const captureHostCheckpoint = (driver: Pick<LocalDriver<never>, "open">, options: {
  readonly actor: string
  readonly storage: string
  readonly policy?: Partial<CheckpointPolicy>
}): Effect.Effect<HostCheckpoint, CheckpointError | PlatformError.PlatformError, LocalPlatform> => Effect.gen(function* () {
  if (options.storage === ":memory:") return yield* failure("memory storage cannot be backed up")
  const maxBytes = yield* resolveMaxBytes(options.policy)
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const root = path.resolve(options.storage)
  const paths = yield* filesIn(root, root)
  const temporary = yield* fs.makeTempDirectoryScoped({ prefix: "tardigrade-checkpoint-" })
  const databases = new Map<string, LocalDatabase>()
  for (const file of paths) {
    if (file.endsWith(".sqlite")) databases.set(file, yield* Effect.acquireRelease(attempt(() => driver.open(file, "readwrite")), database => Effect.sync(() => database.close())))
  }
  const versions = new Map(yield* Effect.forEach(databases, ([file, database]) => Effect.map(dataVersion(database), version => [file, version] as const)))
  const stamps = yield* Effect.forEach(paths, fileStamp)
  const oversized = () => failure(`checkpoint exceeds maxBytes ${maxBytes}`)
  let bytes = 0
  const files: Array<CheckpointFile> = []
  for (const [index, file] of paths.entries()) {
    const database = databases.get(file)
    const source = database === undefined ? file : path.join(temporary, `${index}.sqlite`)
    if (database !== undefined) yield* attempt(() => database.run("VACUUM INTO ?", source))
    if (Number((yield* fs.stat(source)).size) > maxBytes - bytes) return yield* oversized()
    const contents = yield* fs.readFile(source)
    bytes += contents.byteLength
    if (bytes > maxBytes) return yield* oversized()
    files.push({ path: path.relative(root, file), digest: yield* sha256(contents), data: Base64.encode(contents) })
  }
  const after = yield* filesIn(root, root)
  const changed = after.length !== paths.length || after.some((file, index) => file !== paths[index]) ||
    (yield* Effect.forEach(after, fileStamp)).some((stamp, index) => stamp !== stamps[index]) ||
    (yield* Effect.forEach(databases, ([file, database]) => Effect.map(dataVersion(database), version => version !== versions.get(file)))).some(Boolean)
  if (changed) return yield* failure("storage changed during checkpoint capture; retry required")
  const payload = new TextEncoder().encode(JSON.stringify({ version: 1, files } satisfies CheckpointPayload))
  if (payload.byteLength > maxBytes) return yield* failure(`checkpoint archive exceeds maxBytes ${maxBytes}`)
  const random = yield* SecureRandom.SecureRandom
  return { id: yield* random.uuidV4(), actor: options.actor, createdAt: yield* Clock.currentTimeMillis, digest: yield* sha256(payload), payload }
}).pipe(Effect.scoped, Effect.provide(crypto))

const unpack = (checkpoint: HostCheckpoint, id: string, actor: string, maxBytes: number) => Effect.gen(function* () {
  if (checkpoint.id !== id) return yield* failure(`checkpoint ID ${checkpoint.id} does not match ${id}`)
  if (checkpoint.actor !== actor) return yield* failure(`checkpoint actor ${checkpoint.actor} does not match ${actor}`)
  if (checkpoint.payload.byteLength > maxBytes) return yield* failure(`checkpoint archive exceeds maxBytes ${maxBytes}`)
  if ((yield* sha256(checkpoint.payload)) !== checkpoint.digest) return yield* failure("checkpoint digest mismatch")
  const value: unknown = yield* attempt(() => JSON.parse(new TextDecoder().decode(checkpoint.payload)))
  if (typeof value !== "object" || value === null || !Array.isArray((value as { files?: unknown }).files) ||
    (value as { version?: unknown }).version !== 1) return yield* failure("invalid checkpoint archive")
  // SAFETY: the checks above establish the version and files array; restore validates each file entry before writing it.
  return value as CheckpointPayload
})

// restoreHostCheckpoint verifies a complete checkpoint before moving it into an absent storage directory.
export const restoreHostCheckpoint = (options: {
  readonly actor: string
  readonly storage: string
  readonly backup: Layer.Layer<RemoteBackup, Error>
  readonly id?: string
  readonly policy?: Partial<CheckpointPolicy>
}): Effect.Effect<string, RemoteBackupError, LocalPlatform> => Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const { storage, maxBytes } = yield* Effect.gen(function* () {
    if (options.storage === ":memory:") return yield* failure("memory storage cannot be restored")
    const maxBytes = yield* resolveMaxBytes(options.policy)
    const storage = path.resolve(options.storage)
    if (yield* fs.exists(storage)) return yield* failure(`restore destination already exists: ${storage}`)
    return { storage, maxBytes }
  }).pipe(Effect.mapError(cause => backupError("invalid restore destination", cause)))
  const read = Effect.gen(function* () {
    const backup = yield* RemoteBackup
    const id = options.id ?? (yield* backup.latest)
    if (id === undefined) return yield* backupError("no complete backup is available", undefined)
    const checkpoint = yield* backup.load(id)
    if (checkpoint === undefined) return yield* backupError(`backup checkpoint ${id} is missing`, undefined)
    return { checkpoint, id }
  })
  const { checkpoint, id } = yield* Effect.provide(read, options.backup.pipe(Layer.catch((cause) => Layer.effect(RemoteBackup, Effect.fail(backupError("backup layer failed", cause))))))
  return yield* Effect.gen(function* () {
    const archive = yield* unpack(checkpoint, id, options.actor, maxBytes)
    yield* fs.makeDirectory(path.dirname(storage), { recursive: true })
    const staging = yield* fs.makeTempDirectory({ directory: path.dirname(storage), prefix: ".tardigrade-restore-" })
    const discard = fs.exists(staging).pipe(Effect.flatMap(exists => exists ? fs.remove(staging, { recursive: true, force: true }) : Effect.void), Effect.orDie)
    return yield* Effect.gen(function* () {
      const seen = new Set<string>()
      let total = 0
      for (const file of archive.files) {
        if (typeof file.path !== "string" || file.path === "" || path.isAbsolute(file.path) || file.path.split(/[\\/]/).includes("..") || seen.has(file.path) ||
          typeof file.digest !== "string" || typeof file.data !== "string") return yield* failure("invalid checkpoint file")
        seen.add(file.path)
        const target = path.resolve(staging, file.path)
        if (!target.startsWith(staging + path.sep)) return yield* failure("checkpoint file escapes restore directory")
        const decoded = Base64.decode(file.data)
        if (Result.isFailure(decoded)) return yield* failure("checkpoint file failed integrity check")
        total += decoded.success.byteLength
        if (total > maxBytes || (yield* sha256(decoded.success)) !== file.digest) return yield* failure("checkpoint file failed integrity check")
        yield* fs.makeDirectory(path.dirname(target), { recursive: true })
        yield* fs.writeFile(target, decoded.success, { flag: "wx" })
      }
      if (yield* fs.exists(storage)) return yield* failure(`restore destination already exists: ${storage}`)
      yield* fs.rename(staging, storage)
      return checkpoint.id
    }).pipe(Effect.ensuring(discard))
  }).pipe(Effect.provide(crypto), Effect.mapError(cause => backupError("checkpoint restore failed", cause)))
})
