import { BunServices } from "@effect/platform-bun"
import { directoryBackup } from "../shared/local/backup"

export { restoreHostCheckpoint, DEFAULT_CHECKPOINT_POLICY, type CheckpointPolicy } from "../shared/local/backup"

// bunBackup stores checkpoints in a filesystem directory; callers must choose a destination outside host storage.
export const bunBackup = (options: { readonly directory: string; readonly namespace: string }) => directoryBackup(options, BunServices.layer)
