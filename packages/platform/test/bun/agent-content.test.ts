import { expect, test } from "bun:test"
import { mkdir, mkdtemp, rm, readFile, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { Deferred, Effect, Layer, Schema } from "effect"
import { Prompt } from "effect/ai"
import { Rpc } from "effect/rpc"
import { contextProvider, type ContextRequest, type WireBlock } from "../fixtures/context-provider"
import { Agent, AskPermission, permissions } from "@clavia/tardigrade-agent"
import { pendingTools } from "@clavia/tardigrade-agent/atoms/durable/tools"
import { Actor } from "@clavia/tardigrade-core"
import { DEFAULT_WORKSPACE_SYSTEM, Library, log, MethodExecution, workspace } from "@clavia/tardigrade-libraries"
import { host, journal, localWorkspace } from "../../src/bun"
import { contentModelServices } from "../fixtures/agent"
import { contentScenarios } from "../properties/content/hydration"
import { bunContentFixture } from "../fixtures/bun/content-fixture"

for (const scenario of contentScenarios) test(scenario.name, async () => {
  const fixture = await bunContentFixture()
  try {
    await scenario.run(fixture)
    if (scenario === contentScenarios[0]) {
      await fixture.reopen()
      expect(await fixture.message([{ type: "text", text: "Again" }], "again")).toEqual({ status: "completed", output: { text: "ok" } })
      const users = fixture.prompt()?.content.filter(message => message.role === "user")
      expect(users?.map(message => message.content.flatMap(part => part.type === "text" ? [part.text] : []))).toEqual([["Before", "After"], ["Again"]])
      const file = users?.[0]?.content.find(part => part.type === "file")
      expect(file?.type === "file" && file.data).toEqual(new TextEncoder().encode("photo"))
    }
  } finally { await fixture.close() }
})

test("an agent corrects invalid tool arguments after receiving a tool failure", async () => {
  const storage = await mkdtemp(join(tmpdir(), "tardie-tool-recovery-"))
  const feedback: Prompt.ToolResultPart[] = []
  const handled: unknown[] = []
  const observedJournal = Layer.effect(log, Effect.map(log, implementation => {
    const handlers: typeof log.Service = {
      ...implementation,
      search: (input, request) => Effect.sync(() => { handled.push(input) }).pipe(
        Effect.andThen(implementation.search(input, request)),
      ),
    }
    return handlers
  })).pipe(Layer.provide(journal()))
  const model = contentModelServices(() => {}, { request: { retry: { backoffMs: [] } }, toolCalls: prompt => {
    const results = prompt.content.flatMap(message => message.role === "tool" ? message.content.filter(part => part.type === "tool-result") : [])
    if (!results.length) return [{ id: "invalid", name: "log__search", params: { query: "orchid", type: "" } }]
    feedback.push(results.at(-1)!)
    return results.length === 1 ? [{ id: "corrected", name: "log__search", params: { query: "orchid", type: "TurnRequested" } }] : []
  } })
  const assistant = Actor.make("tool-recovery", Effect.gen(function* () {
    const tools = yield* Agent.tools([log])
    const context = yield* Agent.compact(Agent.messages)
    return yield* Agent.make({ system: "Search event history.", tools, context })
  }))
  const runtime = await Effect.runPromise(host(assistant, {
    storage, layer: Layer.merge(model, observedJournal),
  }))
  try {
    const thread = await Effect.runPromise(runtime.allocateRootThread({ instance: "main", name: "thread" }))
    await Effect.runPromise(thread.invoke("message", { text: "Find orchid in my history" }, { id: "search" }))
    expect(await Effect.runPromise(thread.result("message", "search"))).toEqual({ status: "completed", output: { text: "ok" } })
    const records = await Effect.runPromise(thread.records())
    const returned = records.flatMap(record => record.event.type === "ToolReturned" ? [record.event] : [])
    expect(returned).toHaveLength(2)
    const calls = records.flatMap(record => record.event.type === "ModelReturned" && record.event.purpose === "inference" ? record.event.toolCalls : [])
    expect(calls.map(call => call.providerId)).toEqual(["invalid", "corrected"])
    expect(returned.map(result => result.callId)).toEqual(calls.map(call => call.callId))
    expect(returned.map(result => ({ turnId: result.turnId, providerId: result.tool?.providerId }))).toEqual([
      { turnId: "search", providerId: "invalid" },
      { turnId: "search", providerId: "corrected" },
    ])
    expect(returned[0]!.error).not.toBeNull()
    expect(returned[1]!.error).toBeNull()
    expect(returned[1]!.content).toEqual([expect.objectContaining({ type: "text", text: expect.stringContaining("Find orchid in my history") })])
    expect(feedback.map(result => ({ id: result.id, name: result.name, isFailure: result.isFailure }))).toEqual([
      { id: "invalid", name: "log__search", isFailure: true },
      { id: "corrected", name: "log__search", isFailure: false },
    ])
    expect(feedback[0]!.result).toBe(returned[0]!.error)
    expect(handled).toEqual([{ query: "orchid", type: "TurnRequested" }])
  } finally {
    await Effect.runPromise(runtime.close)
    await rm(storage, { recursive: true, force: true })
  }
})


for (const provider of ["anthropic", "openai", "openrouter"] as const) {
for (const caching of ["automatic", "bounded", "manual", "disabled"] as const) {
test(`${provider}: workspace context and cache boundaries survive mutation and recovery (${caching})`, async () => {
  const root = await mkdtemp(join(tmpdir(), "tardie-workspace-context-"))
  const directory = join(root, "workspace")
  await mkdir(directory)
  await writeFile(join(directory, "a.txt"), "A")
  await writeFile(join(directory, "PROJECT.md"), "Keep changes small.")
  const written = Deferred.makeUnsafe<void>()
  const releaseWrite = Deferred.makeUnsafe<void>()
  const paused = Deferred.makeUnsafe<ContextRequest>()
  const operations: string[] = []
  const listings: string[] = []
  const requests: ContextRequest[] = []
  let pause = true
  let instructionRuns = 0
  let projectRuns = 0
  const project = Library.make("project", Rpc.make("read", { payload: Schema.Struct({ path: Schema.String }), success: Schema.String, error: Schema.String }))
  const projectLayer = Layer.succeed(project, {
    read: ({ path }) => Effect.tryPromise({ try: () => { projectRuns++; return readFile(join(directory, path), "utf8") }, catch: String }),
  })
  const projectContext = project.pipe(Library.context({
    system: Effect.flatMap(project, service => service.read({ path: "PROJECT.md" })).pipe(Effect.map(text => [
      Prompt.makePart("text", { text: "Project instructions:" }),
      Prompt.makePart("text", { text, options: { fixture: { source: "project" } } }),
    ])),
  }))
  const observedWorkspace = Layer.effect(workspace, Effect.map(workspace, implementation => ({
    ...implementation,
    bash: (input, request) => Effect.sync(() => { operations.push("list") }).pipe(
      Effect.andThen(implementation.bash(input, request)),
      Effect.tap(output => Effect.sync(() => { listings.push(output) })),
    ),
    write: (input, request) => implementation.write(input, request).pipe(Effect.tap(() => input.path === "b.txt" ? Effect.gen(function* () {
      yield* Deferred.succeed(written, undefined)
      yield* Deferred.await(releaseWrite)
      operations.push("write-finished")
    }) : Effect.void)),
  } satisfies typeof workspace.Service))).pipe(Layer.provide(localWorkspace({ directory })))
  const model = contextProvider(provider, {
    ...(caching === "disabled" ? { promptCache: false as const } : caching === "bounded" ? { promptCache: { maxCheckpoints: 2 } } : {}),
    calls: [
      { id: "write-b", name: "workspace__write", input: { path: "b.txt", content: "B" } },
      { id: "update-project", name: "workspace__write", input: { path: "PROJECT.md", content: "Use explicit names." } },
    ],
    observe: request => {
      requests.push(request)
      if (pause && requests.length === 3) {
        Effect.runSync(Deferred.succeed(paused, request))
        return true
      }
      return false
    },
  })
  const manual = caching === "manual" ? provider === "openai"
    ? { openai: { promptCacheBreakpoint: { mode: "explicit" as const } } }
    : provider === "anthropic" ? { anthropic: { cacheControl: { type: "ephemeral" as const, ttl: "1h" as const } } }
    : { openrouter: { cacheControl: { type: "ephemeral" as const, ttl: "1h" as const } } } : {}
  const assistant = Actor.make("workspace-context", Effect.gen(function* () {
    const tools = yield* Agent.tools([projectContext, workspace])
    const context = yield* Agent.compact(Agent.messages, { pageSize: 1 })
    return yield* Agent.make({
      system: Effect.sync(() => {
        instructionRuns++
        return [Prompt.makePart("text", { text: "Maintain the workspace." }), Prompt.makePart("text", { text: "Follow project instructions.", options: manual })]
      }),
      tools,
      context,
    })
  }))
  const open = () => host(assistant, {
    storage: join(root, "host"), layer: Layer.mergeAll(model, observedWorkspace, projectLayer),
    checkpointPolicy: { mode: "threshold", options: { everyEvents: 1 } },
  })
  const systemBlocks = (request: ContextRequest): readonly WireBlock[] => request.system ?? (request.input ?? request.messages ?? [])
    .filter(message => message.role === "system" || message.role === "developer").flatMap(message => typeof message.content === "string" ? [{ type: "text", text: message.content }] : message.content ?? [])
  const userText = (request: ContextRequest) => (request.input ?? request.messages ?? [])
    .filter(message => message.role === "user").flatMap(message => typeof message.content === "string" ? [message.content] : (message.content ?? []).flatMap(part => part.text ?? [])).join("\n")
  const controlled = (block: WireBlock) => block.cache_control != null || block.prompt_cache_breakpoint != null
  let runtime = await Effect.runPromise(open())
  try {
    let thread = await Effect.runPromise(runtime.allocateRootThread({ instance: "main", name: "thread" }))
    await Effect.runPromise(thread.invoke("message", { text: "Create b.txt, then update project instructions" }, { id: "create" }))
    await Effect.runPromise(Deferred.await(written))
    expect(listings).toHaveLength(1)
    expect(instructionRuns).toBe(1)
    expect(projectRuns).toBe(1)
    expect(listings[0]).toContain("./a.txt")
    expect(listings[0]).not.toContain("./b.txt")
    expect(operations).toEqual(["list"])
    await Effect.runPromise(Deferred.succeed(releaseWrite, undefined))
    const third = await Effect.runPromise(Deferred.await(paused))
    expect(operations).toEqual(["list", "write-finished", "list", "list"])
    expect(listings).toHaveLength(3)
    expect(instructionRuns).toBe(3)
    expect(projectRuns).toBe(3)
    const firstSystem = systemBlocks(requests[0]!)
    const secondSystem = systemBlocks(requests[1]!)
    const thirdSystem = systemBlocks(third)
    expect(firstSystem).toHaveLength(5)
    expect(firstSystem.slice(0, 2).map(block => block.text)).toEqual(["Maintain the workspace.", "Follow project instructions."])
    expect(firstSystem[2]?.text).toContain("Project instructions:")
    expect(firstSystem[3]?.text).toContain("Keep changes small.")
    expect(firstSystem[4]?.text).toContain(DEFAULT_WORKSPACE_SYSTEM)
    expect(JSON.stringify(secondSystem)).toBe(JSON.stringify(firstSystem))
    expect(JSON.stringify(thirdSystem.slice(0, 2))).toBe(JSON.stringify(firstSystem.slice(0, 2)))
    expect(thirdSystem[3]?.text).toContain("Use explicit names.")
    expect(thirdSystem[4]).toEqual(firstSystem[4])
    expect(userText(requests[0]!)).not.toContain("./b.txt")
    expect(userText(requests[1]!)).toContain("./b.txt")
    expect(userText(third)).not.toContain("./c.txt")
    const before = await Effect.runPromise(thread.records())
    const snapshots = before.flatMap(record => record.event.type === "ContextResolved" ? [record.event] : [])
    const calls = before.flatMap(record => record.event.type === "ModelCalled" && record.event.purpose === "inference" ? [record.event] : [])
    expect(snapshots.map(event => ({ turnId: event.turnId, callId: event.callId }))).toEqual(calls.map(event => ({ turnId: event.turnId, callId: event.callId })))
    expect(snapshots).toHaveLength(3)
    const projectSnapshot = snapshots[2]!.system.libraries.find(library => library.library === "project")?.content
    expect(projectSnapshot).toEqual([
      expect.objectContaining({ text: "Project instructions:" }),
      expect.objectContaining({ text: "Use explicit names.", options: { fixture: { source: "project" } } }),
    ])
    expect(before.findIndex(record => record.event.type === "ContextResolved" && record.event.callId === calls[2]!.callId))
      .toBeGreaterThan(before.findLastIndex(record => record.event.type === "ToolReturned"))
    const coordinate = thread.coordinate
    await Effect.runPromise(runtime.close)
    await writeFile(join(directory, "c.txt"), "C")
    await writeFile(join(directory, "PROJECT.md"), "Changes made while offline.")
    pause = false
    runtime = await Effect.runPromise(open())
    const restored = await Effect.runPromise(runtime.getThread(coordinate))
    expect(restored).toBeDefined()
    thread = restored!
    expect(await Effect.runPromise(thread.result("message", "create"))).toEqual({ status: "completed", output: { text: "ok" } })
    expect(requests).toHaveLength(4)
    expect(JSON.stringify(requests[3])).toBe(JSON.stringify(third))
    expect(listings).toHaveLength(3)
    expect(instructionRuns).toBe(3)
    expect(projectRuns).toBe(3)
    await Effect.runPromise(thread.invoke("message", { text: "Inspect again" }, { id: "inspect" }))
    expect(await Effect.runPromise(thread.result("message", "inspect"))).toEqual({ status: "completed", output: { text: "ok" } })
    expect(listings).toHaveLength(4)
    expect(instructionRuns).toBe(4)
    expect(projectRuns).toBe(4)
    expect(requests).toHaveLength(5)
    expect(userText(requests[4]!)).toContain("./c.txt")
    expect(systemBlocks(requests[4]!)[3]?.text).toContain("Changes made while offline.")
    expect(systemBlocks(requests[4]!).slice(0, 2)).toEqual(firstSystem.slice(0, 2))
    const expectedSystemCheckpoints = caching === "disabled" ? [] : caching === "manual" || caching === "bounded" ? [1] : [1, 3, 4]
    for (const request of requests) {
      expect(systemBlocks(request).flatMap((block, index) => controlled(block) ? [index] : [])).toEqual(expectedSystemCheckpoints)
      const conversationBlocks = (request.input ?? request.messages ?? []).filter(message => message.role !== "system" && message.role !== "developer")
        .flatMap(message => typeof message.content === "string" ? [] : message.content ?? [])
      const hasTailCheckpoint = provider !== "openai" && (caching === "automatic" || caching === "bounded")
      expect(conversationBlocks.flatMap((block, index) => controlled(block) ? [index] : []))
        .toEqual(hasTailCheckpoint ? [conversationBlocks.length - 1] : [])
      if (hasTailCheckpoint) expect(conversationBlocks.at(-1)?.text).toContain(request === requests[4] ? "./c.txt" : request === requests[0] ? "./a.txt" : "./b.txt")
      if (caching === "manual" && provider !== "openai") expect(systemBlocks(request)[1]?.cache_control?.ttl).toBe("1h")
    }
    const after = await Effect.runPromise(thread.records())
    expect(after.filter(record => record.event.type === "ContextResolved")).toHaveLength(4)
  } finally {
    await Effect.runPromise(Deferred.succeed(releaseWrite, undefined))
    await Effect.runPromise(runtime.close)
    await rm(root, { recursive: true, force: true })
  }
})
}
}

test("disabling workspace user context skips file listings and preserves system instructions", async () => {
  const root = await mkdtemp(join(tmpdir(), "tardie-workspace-context-disabled-"))
  let listings = 0
  let prompt: Prompt.Prompt | undefined
  const observedWorkspace = Layer.effect(workspace, Effect.map(workspace, implementation => ({
    ...implementation,
    bash: (input, request) => Effect.sync(() => { listings++ }).pipe(Effect.andThen(implementation.bash(input, request))),
  } satisfies typeof workspace.Service))).pipe(Layer.provide(localWorkspace({ directory: join(root, "workspace") })))
  const assistant = Actor.make("workspace-context-disabled", Effect.gen(function* () {
    const tools = yield* Agent.tools([workspace.pipe(Library.context({ user: null }))])
    const context = yield* Agent.compact(Agent.messages)
    return yield* Agent.make({ system: "Maintain the workspace.", tools, context })
  }))
  const runtime = await Effect.runPromise(host(assistant, { storage: join(root, "host"), layer: Layer.merge(contentModelServices(value => { prompt = value }), observedWorkspace) }))
  try {
    const thread = await Effect.runPromise(runtime.allocateRootThread({ instance: "main", name: "thread" }))
    await Effect.runPromise(thread.invoke("message", { text: "Hello" }, { id: "hello" }))
    expect(await Effect.runPromise(thread.result("message", "hello"))).toEqual({ status: "completed", output: { text: "ok" } })
    expect(listings).toBe(0)
    expect(prompt?.content.some(message => message.role === "system" && message.content.includes(DEFAULT_WORKSPACE_SYSTEM))).toBe(true)
    const user = prompt?.content.find(message => message.role === "user")
    expect(user?.role === "user" && user.content.flatMap(part => part.type === "text" ? [part.text] : [])).toEqual(["Hello"])
    const records = await Effect.runPromise(thread.records())
    expect(records.some(record => record.event.type === "ContextResolved")).toBe(false)
  } finally {
    await Effect.runPromise(runtime.close)
    await rm(root, { recursive: true, force: true })
  }
})

test("Library.make recover settles an interrupted foreground tool call end-to-end without re-running it", async () => {
  const storage = await mkdtemp(join(tmpdir(), "tardie-lib-recover-fg-"))
  const billing = Library.make(
    "billing",
    Rpc.make("charge", { payload: Schema.Struct({ orderId: Schema.String }), success: Schema.String, error: Schema.String }),
  )
  const calls: string[] = []
  const toolResults: Prompt.ToolResultPart[] = []
  let modelCalls = 0
  const started = Deferred.makeUnsafe<void>()
  const gate = Deferred.makeUnsafe<void>()
  const billingLayer = Layer.succeed(billing, {
    charge: billing.recover("charge", {
      run: ({ orderId }) => Effect.gen(function* () {
        calls.push(`run:${orderId}`)
        yield* Deferred.succeed(started, undefined)
        yield* Deferred.await(gate)
        return `charged:${orderId}`
      }),
      recover: ({ orderId }) => Effect.gen(function* () {
        calls.push(`recover:${orderId}`)
        return yield* Effect.fail(`Charge for ${orderId} was interrupted; verify status before retrying.`)
      }),
    }),
  })
  const model = contentModelServices(() => {}, {
    toolCalls: prompt => {
      modelCalls++
      const results = prompt.content.flatMap(message => message.role === "tool" ? message.content.filter(part => part.type === "tool-result") : [])
      if (!results.length) return [{ id: "call-1", name: "billing__charge", params: { orderId: "order-1" } }]
      toolResults.push(results.at(-1)!)
      return []
    },
  })
  const assistant = Actor.make("billing-agent-fg", Effect.gen(function* () {
    const tools = yield* Agent.tools([billing])
    const context = yield* Agent.compact(Agent.messages)
    return yield* Agent.make({ system: "Charge orders.", tools, context })
  }))
  try {
    const first = await Effect.runPromise(host(assistant, { storage, layer: Layer.merge(model, billingLayer) }))
    const thread = await Effect.runPromise(first.allocateRootThread({ instance: "main", name: "t1" }))
    const pendingInvoke = Effect.runPromise(thread.invoke("message", { text: "Charge order-1" }, { id: "req-1" })).catch(() => undefined)
    await Effect.runPromise(Deferred.await(started))
    await Effect.runPromise(first.close)
    await pendingInvoke

    const second = await Effect.runPromise(host(assistant, { storage, layer: Layer.merge(model, billingLayer) }))
    try {
      const reopened = await Effect.runPromise(second.getThread({ instance: "main", thread: "t1" }))
      expect(reopened).toBeDefined()
      expect(await Effect.runPromise(reopened!.result("message", "req-1"))).toEqual({ status: "completed", output: { text: "ok" } })
      expect(calls).toEqual(["run:order-1", "recover:order-1"])
      expect(modelCalls).toBe(2)
      expect(toolResults).toHaveLength(1)
      expect(toolResults[0]!.isFailure).toBe(true)
      expect(String(toolResults[0]!.result)).toContain("Charge for order-1 was interrupted")
    } finally { await Effect.runPromise(second.close) }
  } finally { await rm(storage, { recursive: true, force: true }) }
})

test("Library.make recover can verify external state and complete a background tool call end-to-end", async () => {
  const storage = await mkdtemp(join(tmpdir(), "tardie-lib-recover-bg-"))
  const billing = Library.make(
    "billing",
    Rpc.make("charge", { payload: Schema.Struct({ orderId: Schema.String }), success: Schema.String, error: Schema.String })
      .annotate(MethodExecution, "background"),
  )
  const calls: string[] = []
  const toolResults: Prompt.ToolResultPart[] = []
  const started = Deferred.makeUnsafe<void>()
  const gate = Deferred.makeUnsafe<void>()
  const billingLayer = Layer.succeed(billing, {
    charge: billing.recover("charge", {
      run: ({ orderId }) => Effect.gen(function* () {
        calls.push(`run:${orderId}`)
        yield* Deferred.succeed(started, undefined)
        yield* Deferred.await(gate)
        return `charged:${orderId}`
      }),
      recover: ({ orderId }) => Effect.sync(() => {
        calls.push(`recover:${orderId}`)
        return `verified:${orderId}`
      }),
    }),
  })
  const model = contentModelServices(() => {}, {
    toolCalls: prompt => {
      const results = prompt.content.flatMap(message => message.role === "tool" ? message.content.filter(part => part.type === "tool-result") : [])
      if (!results.length) return [{ id: "call-1", name: "billing__charge", params: { orderId: "order-2" } }]
      toolResults.push(results.at(-1)!)
      return []
    },
  })
  const assistant = Actor.make("billing-agent-bg", Effect.gen(function* () {
    const tools = yield* Agent.tools([billing])
    const context = yield* Agent.compact(Agent.messages)
    return yield* Agent.make({ system: "Charge orders.", tools, context })
  }))
  try {
    const first = await Effect.runPromise(host(assistant, { storage, layer: Layer.merge(model, billingLayer) }))
    const thread = await Effect.runPromise(first.allocateRootThread({ instance: "main", name: "t1" }))
    const pendingInvoke = Effect.runPromise(thread.invoke("message", { text: "Charge order-2" }, { id: "req-1" })).catch(() => undefined)
    await Effect.runPromise(Deferred.await(started))
    await Effect.runPromise(first.close)
    await pendingInvoke

    const second = await Effect.runPromise(host(assistant, { storage, layer: Layer.merge(model, billingLayer) }))
    try {
      const reopened = await Effect.runPromise(second.getThread({ instance: "main", thread: "t1" }))
      expect(reopened).toBeDefined()
      expect(await Effect.runPromise(reopened!.result("message", "req-1"))).toEqual({ status: "completed", output: { text: "ok" } })
      const deadline = Date.now() + 5_000
      let records = await Effect.runPromise(reopened!.records())
      const isToolSettled = (record: (typeof records)[number]) => record.event.type === "PromiseSettled" && record.event.ref.act === "agent.tool.execute"
      while (!records.some(isToolSettled) && Date.now() < deadline) {
        await Bun.sleep(10)
        records = await Effect.runPromise(reopened!.records())
      }
      expect(calls).toEqual(["run:order-2", "recover:order-2"])
      expect(toolResults).toHaveLength(1)
      const settled = records.find(isToolSettled)
      expect(JSON.stringify(settled)).toContain("verified:order-2")
    } finally { await Effect.runPromise(second.close) }
  } finally { await rm(storage, { recursive: true, force: true }) }
})

test("setModel and setPermissions update active policy mid-thread without breaking replay", async () => {
  const storage = await mkdtemp(join(tmpdir(), "tardie-policy-methods-"))
  const ops = Library.make(
    "ops",
    Rpc.make("ping", { payload: Schema.Struct({ tag: Schema.String }), success: Schema.String, error: Schema.String }),
  )
  const executed: string[] = []
  const opsLayer = Layer.succeed(ops, {
    ping: ({ tag }) => Effect.sync(() => { executed.push(tag); return `pong:${tag}` }),
  })
  let modelCalls = 0
  let turnNumber = 0
  const model = contentModelServices(() => { modelCalls++ }, {
    toolCalls: prompt => {
      const results = prompt.content.flatMap(message => message.role === "tool" ? message.content.filter(part => part.type === "tool-result") : [])
      if (results.length < turnNumber) return [{ id: `call-${turnNumber}`, name: "ops__ping", params: { tag: `t${turnNumber}` } }]
      return []
    },
  })
  const assistant = Actor.make("policy-methods-e2e", Effect.gen(function* () {
    const rawTools = yield* Agent.tools([ops])
    const permission = permissions(pendingTools, { policy: { default: "deny", actions: {} }, tools: rawTools })
    const tools = Agent.withPermissions(rawTools, permission)
    const context = yield* Agent.compact(Agent.messages)
    return yield* Agent.make({ system: "Ping ops.", tools, context })
  }))
  const layer = Layer.mergeAll(
    model,
    opsLayer,
    AskPermission.layer(() => Effect.die("AskPermission should not be called for deny/allow policies")),
  )
  try {
    const first = await Effect.runPromise(host(assistant, { storage, layer }))
    try {
      const thread = await Effect.runPromise(first.allocateRootThread({ instance: "main", name: "t1" }))
      turnNumber = 1
      await Effect.runPromise(thread.invoke("message", { text: "First ping" }, { id: "turn-1" }))
      expect(await Effect.runPromise(thread.result("message", "turn-1"))).toEqual({ status: "completed", output: { text: "ok" } })
      expect(executed).toEqual([])

      await Effect.runPromise(thread.invoke("setPermissions", { default: "allow", actions: {} }, { id: "perm-1" }))
      expect(await Effect.runPromise(thread.result("setPermissions", "perm-1"))).toEqual({ status: "completed", output: { default: "allow", actions: {} } })

      await Effect.runPromise(thread.invoke("setModel", { model: { provider: "fixture", model_id: "test" }, contextWindowTokens: 8_192 }, { id: "model-1" }))
      expect(await Effect.runPromise(thread.result("setModel", "model-1"))).toEqual({ status: "completed", output: { model: { provider: "fixture", model_id: "test" }, contextWindowTokens: 8_192 } })

      turnNumber = 2
      await Effect.runPromise(thread.invoke("message", { text: "Second ping" }, { id: "turn-2" }))
      expect(await Effect.runPromise(thread.result("message", "turn-2"))).toEqual({ status: "completed", output: { text: "ok" } })
      expect(executed).toEqual(["t2"])

      const records = await Effect.runPromise(thread.records())
      const calledWindows = records.flatMap(record => record.event.type === "ModelCalled" && record.event.purpose === "inference" ? [record.event.contextWindowTokens] : [])
      expect(calledWindows.at(0)).toBe(4_096)
      expect(calledWindows.at(-1)).toBe(8_192)
    } finally { await Effect.runPromise(first.close) }

    const callsBeforeReopen = modelCalls
    const second = await Effect.runPromise(host(assistant, { storage, layer }))
    try {
      const reopened = await Effect.runPromise(second.getThread({ instance: "main", thread: "t1" }))
      expect(reopened).toBeDefined()
      expect(await Effect.runPromise(reopened!.result("message", "turn-1"))).toEqual({ status: "completed", output: { text: "ok" } })
      expect(await Effect.runPromise(reopened!.result("message", "turn-2"))).toEqual({ status: "completed", output: { text: "ok" } })
      expect(modelCalls).toBe(callsBeforeReopen)
      expect(executed).toEqual(["t2"])
    } finally { await Effect.runPromise(second.close) }
  } finally { await rm(storage, { recursive: true, force: true }) }
})
