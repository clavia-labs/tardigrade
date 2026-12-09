import { Effect } from "effect"
import { directoryBackup, restoreHostCheckpoint as restoreLocalCheckpoint } from "../shared/local/backup"
import { nodeDriver } from "./driver"

// nodeBackup stores checkpoints in a filesystem directory; callers must choose a destination outside host storage.
export const nodeBackup = (options: { readonly directory: string; readonly namespace: string }) => directoryBackup(options, nodeDriver.platform)

// restoreHostCheckpoint verifies a complete checkpoint before moving it into an absent storage directory, through Node's file system.
export const restoreHostCheckpoint = (options: Parameters<typeof restoreLocalCheckpoint>[0]) => restoreLocalCheckpoint(options).pipe(Effect.provide(nodeDriver.platform))
