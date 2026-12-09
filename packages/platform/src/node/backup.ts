import { NodeServices } from "@effect/platform-node"
import { directoryBackup } from "../shared/local/backup"

// nodeBackup stores checkpoints in a filesystem directory; callers must choose a destination outside host storage.
export const nodeBackup = (options: { readonly directory: string; readonly namespace: string }) => directoryBackup(options, NodeServices.layer)
