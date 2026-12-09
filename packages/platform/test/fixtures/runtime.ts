import { fileURLToPath } from "node:url"

// SubprocessCommand turns a fixture entry script into the argv that runs it.
export type SubprocessCommand = (entry: URL) => readonly string[]

// bunCommand runs entry on the Bun executable running the tests.
export const bunCommand: SubprocessCommand = entry => [process.execPath, fileURLToPath(entry)]

// NODE_EXECUTABLE names the Node binary for Node fixtures; TARDIGRADE_NODE overrides the node found on PATH.
const NODE_EXECUTABLE = process.env.TARDIGRADE_NODE ?? "node"

// nodeCommand runs entry on Node with the tsx loader, which compiles workspace TypeScript that Node's type stripping skips inside node_modules.
export const nodeCommand: SubprocessCommand = entry => [NODE_EXECUTABLE, "--import", import.meta.resolve("tsx"), fileURLToPath(entry)]
