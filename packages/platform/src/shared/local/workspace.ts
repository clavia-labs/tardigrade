import { mkdir, readFile, realpath, stat, writeFile } from "node:fs/promises"
import { workspaceNetworkPolicy, type WorkspaceNetworkPolicy } from "../workspace/network"
import { Workspace } from "@clavia/tardigrade-libraries/workspace/index"
import { workspaceService } from "../workspace/library"
import type { LocalDriver } from "./driver"
import { dirname, isAbsolute, relative, resolve, sep } from "node:path"
import { Effect, Layer, Semaphore, Stream } from "effect"
import { WorkspaceBackend, WorkspaceError, workspaceIdempotency, type WorkspaceIdempotencyOptions, readWorkspaceContent, type WorkspaceReadOptions, editWorkspaceText, workspacePolicy, workspaceText, type WorkspacePolicy } from "@clavia/tardigrade-libraries/workspace/index"

export interface LocalWorkspaceOptions extends WorkspaceReadOptions {
  readonly network?: WorkspaceNetworkPolicy
  readonly idempotency?: WorkspaceIdempotencyOptions
  readonly directory: string
  readonly policy?: Partial<WorkspacePolicy>
}

// LOCAL_WORKSPACE_BACKEND keys idempotency records for local directory workspaces on every runtime, so a store and directory move between Bun and Node hosts with their records intact.
const LOCAL_WORKSPACE_BACKEND = "bun"

// localWorkspace uses a local directory through driver; shell commands execute with the host user's permissions.
export function localWorkspace(driver: Pick<LocalDriver<never>, "runtime" | "shell" | "readFile">, options: LocalWorkspaceOptions): Layer.Layer<Workspace | WorkspaceBackend, WorkspaceError> {
  return workspaceService.pipe(Layer.provideMerge(Layer.effect(WorkspaceBackend, Effect.gen(function* () {
    const policy = yield* Effect.try({ try: () => {
      if (options.network !== undefined && workspaceNetworkPolicy(options.network).mode !== "all") throw new WorkspaceError(`Local ${driver.runtime} workspaces cannot enforce network restrictions; use an isolated platform adapter`)
      return workspacePolicy(options.policy)
    }, catch: WorkspaceError.from })
    const root = yield* Effect.tryPromise({ try: async () => { await mkdir(options.directory, { recursive: true }); return realpath(options.directory) }, catch: WorkspaceError.from })
    const lock = yield* Semaphore.make(1)
    const contained = (path: string) => {
      const tail = relative(root, path)
      if (tail === ".." || tail.startsWith(`..${sep}`) || isAbsolute(tail)) throw new WorkspaceError("Path is outside the workspace directory")
    }
    const pathOf = async (path: string) => {
      if (!path || path.includes("\0")) throw new WorkspaceError("Path must be nonempty and contain no NUL")
      const resolved = resolve(root, path)
      contained(resolved)
      let ancestor = resolved
      while (true) {
        try { contained(await realpath(ancestor)); break } catch (error) {
          if (!(error instanceof Error) || !("code" in error) || error.code !== "ENOENT") throw error
          const parent = dirname(ancestor)
          if (parent === ancestor) throw error
          ancestor = parent
        }
      }
      return resolved
    }
    const operation = <A>(run: (signal: AbortSignal) => Promise<A>) => lock.withPermit(Effect.tryPromise({ try: run, catch: WorkspaceError.from }))
    const write = async (path: string, content: string) => {
      const resolved = await pathOf(path)
      await mkdir(dirname(resolved), { recursive: true })
      await writeFile(resolved, content, "utf8")
    }
    return workspaceIdempotency({
      bash: command => operation(async signal => {
        const timeout = AbortSignal.timeout(policy.commandTimeoutMs)
        const abort = AbortSignal.any([signal, timeout])
        const child = await driver.shell(command, { cwd: root, signal: abort })
        let killFailure: unknown
        const kill = () => {
          try { process.kill(-child.pid, "SIGKILL") } catch (error) {
            if (!(error instanceof Error) || !("code" in error) || error.code !== "ESRCH") killFailure = error
          }
        }
        abort.addEventListener("abort", kill, { once: true })
        try {
          const { stdout, stderr, code } = await child.completed
          timeout.throwIfAborted()
          return workspaceText(`${stdout}${stderr}${code === 0 ? "" : `\nexit code ${code}`}`, policy.maxOutputChars)
        } catch (cause) {
          if (timeout.aborted) throw new WorkspaceError(`Command timed out after ${policy.commandTimeoutMs}ms`, { cause: killFailure ?? cause })
          throw cause
        } finally { abort.removeEventListener("abort", kill) }
      }),
      read: (path, range) => lock.withPermit(Effect.gen(function* () {
        const target = yield* Effect.tryPromise({ try: () => pathOf(path), catch: WorkspaceError.from })
        const source = Stream.fromReadableStream({ evaluate: () => driver.readFile(target), onError: WorkspaceError.from })
        return yield* readWorkspaceContent(path, source, policy.maxReadChars, options, range)
      })),
      write: (path, content) => operation(() => write(path, content)),
      edit: (path, oldText, newText) => operation(async () => {
        const resolved = await pathOf(path)
        if (!(await stat(resolved)).isFile()) throw new WorkspaceError("Edit requires a file")
        await write(resolved, editWorkspaceText(await readFile(resolved, "utf8"), oldText, newText))
      }),
    }, options.idempotency, [LOCAL_WORKSPACE_BACKEND, root, policy], (method, args) => {
      if (method !== "bash") {
        const path = args[0]!
        if (!path || path.includes("\0")) throw new WorkspaceError("Path must be nonempty and contain no NUL")
        contained(resolve(root, path))
      }
    })
  }))))
}
