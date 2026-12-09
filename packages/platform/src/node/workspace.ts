import { localWorkspace as localDirectoryWorkspace, type LocalWorkspaceOptions } from "../shared/local/workspace"
import { nodeDriver } from "./driver"

export type { LocalWorkspaceOptions } from "../shared/local/workspace"

// localWorkspace uses a local directory; shell commands execute with the host user's permissions.
export const localWorkspace = (options: LocalWorkspaceOptions) => localDirectoryWorkspace(nodeDriver, options)
