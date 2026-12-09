import { fork } from "node:child_process"
import { constants } from "node:os"
import { sandboxServiceFor, type BunSandboxPolicy, type SandboxProcessSpawner } from "@clavia/tardigrade-bun/sandbox"
import { sandboxIsolate } from "../shared/isolate"

export { DEFAULT_BUN_SANDBOX_POLICY as DEFAULT_ISOLATE_POLICY } from "@clavia/tardigrade-bun/sandbox"
export type IsolatePolicy = BunSandboxPolicy

export interface NodeSandboxProcessOptions {
  // execPath is the Node executable that runs the guest.
  readonly execPath?: string
  // execArgv is the guest's Node flags; it must load TypeScript when the guest entry sits under node_modules.
  readonly execArgv?: readonly string[]
}

// inheritedExecArgv keeps the parent's loader flags, such as --import tsx, and drops inspector flags so guests never open a debugger port.
const inheritedExecArgv = () => process.execArgv.filter(flag => !flag.startsWith("--inspect") && !flag.startsWith("--debug"))

// nodeSandboxSpawner forks the sandbox guest with an empty environment and passes each structured-clone IPC message to the host.
export const nodeSandboxSpawner = (options: NodeSandboxProcessOptions = {}): SandboxProcessSpawner => (entry, receive) => {
  const child = fork(entry, [], { env: {}, execPath: options.execPath ?? process.execPath, execArgv: [...(options.execArgv ?? inheritedExecArgv())], serialization: "advanced", stdio: ["ignore", "ignore", "ignore", "ipc"] })
  child.on("message", receive)
  const exited = new Promise<number | null>(resolve => {
    // A signal death reports 128 plus the signal number, the shell convention Bun's exited also follows.
    child.once("exit", (code, signal) => resolve(code ?? (signal === null ? null : 128 + constants.signals[signal])))
    // A spawn failure or a closed IPC channel ends the guest; the host reports it through exited.
    child.on("error", () => resolve(null))
  })
  // send reports a closed channel through the error event above, so a message racing the guest's exit cannot crash the host.
  return { send: message => { child.send(message, error => { if (error) child.kill() }) }, kill: () => { child.kill() }, exited }
}

// nodeIsolate runs each code body in a Node subprocess and routes package calls through its scoped RPC handler.
export function nodeIsolate(policy: Partial<IsolatePolicy> = {}, process: NodeSandboxProcessOptions = {}) {
  return sandboxIsolate(sandboxServiceFor(nodeSandboxSpawner(process), policy))
}
