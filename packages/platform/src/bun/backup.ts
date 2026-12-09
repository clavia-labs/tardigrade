import { Effect } from "effect"
import { directoryBackup, restoreHostCheckpoint as restoreLocalCheckpoint } from "../shared/local/backup"
import { bunDriver } from "./driver"

export { DEFAULT_CHECKPOINT_POLICY, type CheckpointPolicy } from "../shared/local/backup"

// bunBackup stores checkpoints in a filesystem directory; callers must choose a destination outside host storage.
export const bunBackup = (options: { readonly directory: string; readonly namespace: string }) => directoryBackup(options, bunDriver.platform)

// restoreHostCheckpoint verifies a complete checkpoint before moving it into an absent storage directory, through Bun's file system.
export const restoreHostCheckpoint = (options: Parameters<typeof restoreLocalCheckpoint>[0]) => restoreLocalCheckpoint(options).pipe(Effect.provide(bunDriver.platform))
