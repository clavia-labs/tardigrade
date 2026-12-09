import { eventLogService } from "@clavia/tardigrade-core"
import { atomReplay } from "../../../core/src/runtime/atom-replay"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { expect, test } from "bun:test"
import { Context, Effect, Layer, Stream } from "effect"
import { Response } from "effect/ai"
import * as fc from "fast-check"
import { RUNTIME_PROPERTY_OPTIONS, RUNTIME_PROPERTY_TEST_TIMEOUT_MS } from "../properties/runtime/config"
import { Actor, actorMethod, atom, createStore, createEventLog, EventLog, RuntimeError, type EffectCheckpoint, type Recorded } from "@clavia/tardigrade-core"
import { Agent, createActor } from "@clavia/tardigrade-agent"
import { compact, DEFAULT_COMPACTION_POLICY, type CompactionOptions } from "@clavia/tardigrade-agent/atoms/compact"
import { agentLog, contentModelServices, contentServices, selection, turn } from "../fixtures/agent"
import { compactState, type CompactionState } from "@clavia/tardigrade-agent/atoms/durable/compaction"
import { ModelInfo } from "@clavia/tardigrade-agent/actor/context"
import { CompactionRatios, CompactionUpdated, Event, type Conversation } from "@clavia/tardigrade-agent/contracts/events"
import { host } from "../../src/bun"

import { messages as trajectoryMessages } from "@clavia/tardigrade-agent/atoms/durable/trajectory"

const file = (mediaType: string) => ({ type: "file" as const, mediaType, object: { algorithm: "sha256" as const, digest: "a".repeat(64) } })

test("unconfigured agent setup retains summary without trajectory state", async () => {
  const setup = await Effect.runPromise(createActor.setup.pipe(Effect.provide(contentServices(() => { throw new RuntimeError("Schema discovery cannot call the model") }))))
  const names = new Set(setup.inspection.durableAtoms.map(atom => atom.name))
  expect(names.has("agent.trajectory")).toBe(false)
  expect(names.has("agent.compaction.state")).toBe(true)
})


function project(messages: typeof Conversation.Type, options: CompactionOptions = {}) {
  const events = [{ type: "ModelConfigured", ...selection }]
  const store = createStore(Context.make(EventLog, eventLogService({ events: atom<readonly unknown[]>(events), replay: atom(atomReplay(events.map(event => ({ event })))) }, node => store.get(node))))
  try {
    const node = Effect.runSync(compact(atom(messages), options).pipe(Effect.provideService(ModelInfo, selection)))
    const output = store.get(node)
    if (output.view.position === "configuring") throw new Error("Expected configured model")
    return { ...output, view: output.view }
  } finally { store.dispose() }
}

for (const role of ["user", "tool"] as const) test(`compaction counts images in ${role} content and exposes the configured estimate`, () => {
  const content = [file("image/png"), file("image/jpeg")]
  const message = role === "user" ? { role, content } : { role, content, text: "", name: "screenshot", callId: "call", providerId: "call", error: false }
  const messages: typeof Conversation.Type = [message, { role: "user", text: "Continue" }]
  const textOnly = project(messages, { imageTokenEstimate: 0 })
  const withImages = project(messages)
  expect(textOnly.view.position).toBe("ready")
  expect(withImages.view.position).toBe("compacting")
  expect(withImages.view.estimatedTokens - textOnly.view.estimatedTokens).toBe(2 * DEFAULT_COMPACTION_POLICY.imageTokenEstimate)
  expect(withImages.view.policy.imageTokenEstimate).toBe(1_200)
  expect(project(messages, { imageTokenEstimate: 100 }).view.position).toBe("ready")
  expect(project(messages, { imageTokenEstimate: 100 }).view.policy.imageTokenEstimate).toBe(100)
  const proposal = withImages.acts.compact
  expect(proposal?.onRequested?.({ seq: 0, atom: "context", act: "compact" })[0]).toMatchObject({ type: "ModelCalled", purpose: "compaction", through: 1 })
})

test("compaction chooses a retained tail using image cost", () => {
  const messages: typeof Conversation.Type = [
    { role: "user", content: [file("image/png")] },
    { role: "user", content: [file("image/png")] },
    { role: "user", text: "Continue" },
  ]
  const output = project(messages)
  const event = output.acts.compact?.onRequested?.({ seq: 0, atom: "context", act: "compact" })[0]
  expect(event).toMatchObject({ type: "ModelCalled", through: 2 })
})

test("compaction leaves non-image file accounting unchanged", () => {
  const messages: typeof Conversation.Type = [{ role: "user", content: [file("application/pdf")] }]
  expect(project(messages).view.estimatedTokens).toBe(project(messages, { imageTokenEstimate: 0 }).view.estimatedTokens)
})

test("compaction rejects invalid image estimates", () => {
  for (const imageTokenEstimate of [-1, 0.5, Number.NaN, Number.POSITIVE_INFINITY]) {
    expect(() => compact(atom<typeof Conversation.Type>([]), { imageTokenEstimate })).toThrow("imageTokenEstimate")
  }
})

test("tool content text uses the tool clipping policy and retains file refs", () => {
  const text = "x".repeat(100_000)
  const image = file("image/png")
  const output = project([{ role: "tool", name: "capture", callId: "call", providerId: "call", error: false, text, content: [{ type: "text", text }, image] }], { toolOutputTokenLimit: 10, imageTokenEstimate: 0 })
  if (output.view.position !== "ready") throw new Error("Expected ready context")
  const message = output.view.messages[0]
  if (message?.role !== "tool") throw new Error("Expected tool result")
  expect(message.text.length).toBe(40)
  expect(message.text).toContain("[truncated]")
  expect(message.content).toEqual([{ type: "text", text: message.text }, image])
})

test("compaction follows logged model configuration", () => fc.assert(fc.property(
  fc.array(fc.record({
    window: fc.integer({ min: 1_000, max: 8_000 }),
    turns: fc.integer({ min: 3, max: 4 }),
    messageRatio: fc.integer({ min: 35, max: 65 }),
    character: fc.constantFrom("x", "a", " "),
  }), { minLength: 1, maxLength: 3 }),
  fc.integer({ min: 1_000, max: 32_000 }),
  (phases, hostWindow) => {
    const original = agentLog(phases[0]!.window)
    const restored = agentLog(hostWindow)
    try {
      let snapshot = original.initial
      let checkpoint: EffectCheckpoint | undefined
      for (const [phase, { window, turns, messageRatio, character }] of phases.entries()) {
        if (phase > 0) snapshot = original.append(snapshot, { type: "ModelUpdated", ...selection, contextWindowTokens: window })
        for (let index = 0; index < turns; index++) {
          snapshot = turn(original, snapshot, `${phase}:${index}`, character.repeat(Math.floor(window * messageRatio / 100) * 4))
          checkpoint ??= snapshot.checkpoint()
        }
      }
      const history = snapshot.records.slice()
      let window: number | undefined
      let compactions = 0
      for (const { event } of history) {
        if (event.type === "ModelConfigured" || event.type === "ModelUpdated") window = event.contextWindowTokens
        if (event.type === "ModelCalled") {
          if (window === undefined) throw new Error("Model call requires logged configuration")
          expect(event.contextWindowTokens).toBe(window)
          if (event.purpose === "compaction") compactions++
        }
      }
      expect(compactions).toBeGreaterThan(0)
      const loaded = restored.replay(history)
      expect(loaded.view()).toEqual(snapshot.view())
      const pending = history.findIndex(({ event }) => event.type === "ModelCalled" && event.purpose === "compaction")
      expect(restored.replay(history.slice(0, pending + 1)).pending()[0]?.request.act).toBe("agent.model.summarize")
      const suffix = agentLog(hostWindow, checkpoint, undefined, history)
      try {
        expect(suffix.replay(history.slice(checkpoint!.position)).view()).toEqual(snapshot.view())
      } finally { suffix.dispose() }
      expect(turn(restored, loaded, "next", "Continue").records.slice()).toEqual(turn(original, snapshot, "next", "Continue").records.slice())
    } finally { original.dispose(); restored.dispose() }
  },
), RUNTIME_PROPERTY_OPTIONS), RUNTIME_PROPERTY_TEST_TIMEOUT_MS)

test("compaction rejects invalid paging limits", () => {
  for (const limit of [0, -1, 0.5, Infinity, Number.NaN]) {
    expect(() => compact(atom<typeof Conversation.Type>([]), { pageSize: limit })).toThrow("pageSize")
    expect(() => compact(atom<typeof Conversation.Type>([]), { maxContextMessages: limit })).toThrow("maxContextMessages")
  }
})

function usageLog(paged: boolean, checkpoint?: EffectCheckpoint, history?: readonly Recorded<Event>[], options: CompactionOptions = {}) {
  const source = paged ? trajectoryMessages : atom(get => get(trajectoryMessages.range({ limit: 1_000 })).rows.map(row => row.value))
  const context = Effect.runSync(compact(source, options).pipe(Effect.provideService(ModelInfo, selection)))
  return createEventLog({ schema: Event, atoms: { context }, ...(checkpoint ? { checkpoint } : {}), ...(history ? { readBefore: (position: number) => history.slice(0, position) } : {}) })
}

function tokensOf(snapshot: ReturnType<ReturnType<typeof usageLog>["replay"]>) {
  const view = snapshot.view().context.view
  if (view.position === "configuring") throw new Error("Expected configured model")
  return view.estimatedTokens
}

const usageHistory = (input: number | undefined = 30_000): Recorded<Event>[] => [
  { event: { type: "ModelConfigured", ...selection, contextWindowTokens: 48_000 } },
  { event: { type: "TurnRequested", turnId: "first", text: "Page", content: [file("image/png")] } },
  { event: { type: "ModelCalled", purpose: "inference", turnId: "first", callId: "first", ...selection, contextWindowTokens: 48_000 } },
  { event: { type: "ModelReturned", purpose: "inference", callId: "first", text: "Answer", toolCalls: [], ...(input === undefined ? {} : { usage: { input, output: 100, cacheRead: input, cacheWrite: input, usd: null } }) } },
]

for (const paged of [false, true]) {
  test(`compaction anchors usage and estimates appended messages (paged=${paged})`, () => {
    const log = usageLog(paged)
    try {
      let snapshot = log.replay(usageHistory())
      expect(tokensOf(snapshot)).toBe(30_100)
      snapshot = log.append(snapshot, { type: "TurnRequested", turnId: "next", text: "Page", content: [file("image/png")] })
      const imageSize = JSON.stringify({ role: "user", content: [file("image/png")] }).length / 4 + 1_200
      expect(tokensOf(snapshot)).toBe(Math.ceil(30_100 + imageSize))
      snapshot = log.append(snapshot, { type: "ModelCalled", purpose: "inference", turnId: "next", callId: "next", ...selection })
      snapshot = log.append(snapshot, { type: "ModelReturned", purpose: "inference", callId: "next", text: "Next", toolCalls: [], usage: { input: 39_000, output: 100, usd: null } })
      expect(snapshot.view().context.view.position).toBe("compacting")
      expect(tokensOf(snapshot)).toBe(39_100)
      const proposal = snapshot.view().context.acts.compact!
      const ref = { seq: snapshot.position, atom: "context", act: "compact" }
      const called = proposal.onRequested!(ref)[0] as Event
      expect(called).toMatchObject({ type: "ModelCalled", purpose: "compaction", through: 2 })
      snapshot = log.append(snapshot, called)
      snapshot = log.append(snapshot, { type: "ModelReturned", purpose: "compaction", callId: "compact:2:0", text: "Summary", usage: { input: 40_000, output: 100, usd: null } })
      expect(snapshot.view().context.view.position).toBe("ready")
      expect(tokensOf(snapshot)).toBeLessThan(2_000)
    } finally { log.dispose() }
  })

  test(`compaction ignores previous models and keeps its estimate floor (paged=${paged})`, () => {
    const log = usageLog(paged)
    try {
      const original = log.replay(usageHistory())
      for (const model of [{ provider: "other", model_id: "test" }, { provider: "test", model_id: "other" }]) {
        const changed = log.append(original, { type: "ModelUpdated", model, contextWindowTokens: 48_000 })
        expect(tokensOf(changed)).toBeLessThan(2_000)
        const restored = log.append(changed, { type: "ModelUpdated", ...selection, contextWindowTokens: 48_000 })
        expect(tokensOf(restored)).toBeLessThan(2_000)
      }
      expect(tokensOf(log.replay(usageHistory(1)))).toBeGreaterThan(1_200)
    } finally { log.dispose() }
  })

  test(`compaction retains usage across missing and failed calls (paged=${paged})`, () => {
    const log = usageLog(paged)
    try {
      let snapshot = log.replay(usageHistory())
      snapshot = log.append(snapshot, { type: "TurnRequested", turnId: "next", text: "Continue" })
      snapshot = log.append(snapshot, { type: "ModelCalled", purpose: "inference", turnId: "next", callId: "next", ...selection })
      const before = tokensOf(snapshot)
      const failed = log.append(snapshot, { type: "ModelFailed", callId: "next", reason: "failed" })
      expect(tokensOf(failed)).toBe(before)
      const refused = log.append(snapshot, { type: "OutputRejected", turnId: "next", callId: "next", contract: "answer", text: "invalid", errors: ["invalid"], attempt: 1, maxCorrections: 2 })
      expect(tokensOf(refused)).toBe(before)
      for (const usage of [undefined, { output: 20, usd: null }]) {
        const returned = log.append(snapshot, { type: "ModelReturned", purpose: "inference", callId: "next", text: "Reply", toolCalls: [], ...(usage ? { usage } : {}) })
        expect(tokensOf(returned)).toBeGreaterThan(before)
        expect(tokensOf(returned)).toBeLessThan(before + 100)
      }
    } finally { log.dispose() }
  })

  test(`compaction estimates tool images after the anchor (paged=${paged})`, () => {
    const log = usageLog(paged)
    try {
      const history = usageHistory()
      const reply = history[3]!.event
      if (reply.type !== "ModelReturned" || reply.purpose !== "inference") throw new Error("Expected inference reply")
      history[3] = { event: { ...reply, toolCalls: [{ callId: "capture", providerId: "capture", name: "capture", input: {} }] } }
      let snapshot = log.replay(history)
      snapshot = log.append(snapshot, { type: "ToolReturned", version: 1, callId: "capture", content: [file("image/png")], error: null })
      expect(tokensOf(snapshot)).toBeGreaterThan(31_300)
      expect(tokensOf(snapshot)).toBeLessThan(31_500)
    } finally { log.dispose() }
  })

  test(`compaction bounds image-heavy usage overshoot (paged=${paged})`, () => {
    const log = usageLog(paged)
    try {
      let snapshot = log.replay([{ event: { type: "ModelConfigured", ...selection, contextWindowTokens: 48_000 } }])
      let latestInput = 0
      for (let image = 1; image <= 26; image++) {
        snapshot = log.append(snapshot, { type: "TurnRequested", turnId: `${image}`, text: "Page", content: [file("image/png")] })
        if (snapshot.view().context.view.position === "compacting") break
        snapshot = log.append(snapshot, { type: "ModelCalled", purpose: "inference", turnId: `${image}`, callId: `${image}`, ...selection, contextWindowTokens: 48_000 })
        latestInput = image * 2_548
        snapshot = log.append(snapshot, { type: "ModelReturned", purpose: "inference", callId: `${image}`, text: "Answer", toolCalls: [], usage: { input: latestInput, output: 100, usd: null } })
        if (snapshot.view().context.view.position === "compacting") break
      }
      expect(snapshot.view().context.view.position).toBe("compacting")
      expect(latestInput).toBeLessThanOrEqual(38_400 + 1_300)
    } finally { log.dispose() }
  })

  test(`compaction without reported input keeps native accounting (paged=${paged})`, () => {
    const log = usageLog(paged)
    try {
      const history = usageHistory().map(record => {
        const event = record.event
        if (event.type !== "ModelReturned") return record
        const { usage: _usage, ...withoutUsage } = event
        return { event: withoutUsage }
      })
      const snapshot = log.replay(history)
      const native = project([{ role: "user", content: [file("image/png")] }, { role: "assistant", text: "Answer", toolCalls: [] }])
      expect(tokensOf(snapshot)).toBe(native.view.estimatedTokens)
    } finally { log.dispose() }
  })

  for (const checkpointPosition of [3, 4]) test(`compaction usage survives checkpoint at ${checkpointPosition} plus suffix (paged=${paged})`, () => {
    const log = usageLog(paged)
    try {
      let snapshot = log.replay(usageHistory().slice(0, checkpointPosition))
      const checkpoint = snapshot.checkpoint()!
      const history = usageHistory()
      for (let index = 0; index < 8; index++) history.push({ event: { type: "TurnRequested", turnId: `next:${index}`, text: "Page", content: [file("image/png")] } })
      snapshot = log.replay(history)
      const restored = usageLog(paged, checkpoint, history)
      try {
        const loaded = restored.replay(history.slice(checkpoint.position))
        expect(loaded.view().context.view).toEqual(snapshot.view().context.view)
        const ref = { seq: snapshot.position, atom: "context", act: "compact" }
        expect(loaded.view().context.acts.compact?.onRequested?.(ref)).toEqual(snapshot.view().context.acts.compact?.onRequested?.(ref))
        expect(loaded.checkpoint()!.durable.find(entry => entry.name === "agent.compaction.state")?.state).toEqual(snapshot.checkpoint()!.durable.find(entry => entry.name === "agent.compaction.state")?.state)
      } finally { restored.dispose() }
    } finally { log.dispose() }
  })
}

for (const paged of [false, true]) test(`measured tails prevent repeated image compaction (paged=${paged})`, () => fc.assert(fc.property(
  fc.record({
    steps: fc.array(fc.record({ imageTokens: fc.integer({ min: 1_800, max: 6_000 }), outputTokens: fc.integer({ min: 10, max: 800 }) }), { minLength: 26, maxLength: 30 }),
    imageTokenEstimate: fc.integer({ min: 0, max: 6_000 }),
    skipUsage: fc.boolean(),
    pendingPage: fc.boolean(),
  }),
  ({ steps, imageTokenEstimate, skipUsage, pendingPage }) => {
    const log = usageLog(paged, undefined, undefined, { imageTokenEstimate })
    try {
      const costs: number[] = []
      let measured = 0
      let estimated = 0
      const user = { role: "user" as const, content: [file("image/png")] }
      const assistant = { role: "assistant" as const, text: "Answer", toolCalls: [] }
      for (const step of steps) {
        costs.push(step.imageTokens + step.outputTokens)
        measured += costs[costs.length - 1]!
        estimated += (JSON.stringify(user).length + JSON.stringify(assistant).length) / 4 + imageTokenEstimate
        if (Math.max(measured, estimated) >= 38_400) break
      }
      const count = costs.length
      const history: Recorded<Event>[] = [{ event: { type: "ModelConfigured", ...selection, contextWindowTokens: 48_000 } }]
      let input = 0
      for (let index = 0; index < count; index++) {
        input += costs[index]!
        history.push(
        { event: { type: "TurnRequested", turnId: `${index}`, text: "Page", content: [file("image/png")] } },
        { event: { type: "ModelCalled", purpose: "inference", turnId: `${index}`, callId: `${index}`, ...selection, contextWindowTokens: 48_000 } },
        { event: { type: "ModelReturned", purpose: "inference", callId: `${index}`, text: "Answer", toolCalls: [], ...(!skipUsage || index % 2 === 0 || index === count - 1 ? { usage: { input: input - steps[index]!.outputTokens, output: steps[index]!.outputTokens, usd: null } } : {}) } },
        )
      }
      if (pendingPage) history.push({ event: { type: "TurnRequested", turnId: "pending", text: "Page", content: [file("image/png")] } })
      const checkpoint = log.replay(history.slice(0, 7)).checkpoint()!
      let snapshot = log.replay(history)
      const before = snapshot.view().context
      expect(before.view.position).toBe("compacting")
      const ref = { seq: snapshot.position, atom: "context", act: "compact" }
      const called = before.acts.compact!.onRequested!(ref)[0] as Event
      if (called.type !== "ModelCalled" || called.purpose !== "compaction") throw new Error("Expected compaction call")
      const retainedTokens = costs.slice(called.through / 2).reduce((sum, cost) => sum + cost, 0)
      expect(retainedTokens + (pendingPage ? JSON.stringify(user).length / 4 + imageTokenEstimate : 0)).toBeLessThanOrEqual(24_000)
      const restored = usageLog(paged, checkpoint, history, { imageTokenEstimate })
      try {
        const loaded = restored.replay(history.slice(checkpoint.position))
        expect(loaded.view().context.acts.compact!.onRequested!(ref)).toEqual([called])
        expect(loaded.checkpoint()!.durable.find(entry => entry.name === "agent.compaction.state")?.state).toEqual(snapshot.checkpoint()!.durable.find(entry => entry.name === "agent.compaction.state")?.state)
      } finally { restored.dispose() }
      const reset = log.append(snapshot, { type: "ModelUpdated", ...selection, contextWindowTokens: 48_000 })
      const nativeHistory = history.map(({ event }) => {
        if (event.type !== "ModelReturned") return { event }
        const { usage: _usage, ...withoutUsage } = event
        return { event: withoutUsage }
      })
      const native = log.replay(nativeHistory)
      expect(reset.view().context.view.position).toBe(native.view().context.view.position)
      expect(tokensOf(reset)).toBe(tokensOf(native))
      expect(reset.view().context.acts.compact?.onRequested?.(ref)).toEqual(native.view().context.acts.compact?.onRequested?.(ref))
      snapshot = log.append(snapshot, called)
      snapshot = log.append(snapshot, { type: "ModelReturned", purpose: "compaction", callId: called.callId, text: "Summary" })
      expect(snapshot.view().context.view.position).toBe("ready")
      if (!pendingPage) snapshot = log.append(snapshot, { type: "TurnRequested", turnId: "next", text: "Page", content: [file("image/png")] })
      expect(snapshot.view().context.view.position).toBe("ready")
      snapshot = log.append(snapshot, { type: "ModelCalled", purpose: "inference", turnId: pendingPage ? "pending" : "next", callId: "next", ...selection, contextWindowTokens: 48_000 })
      snapshot = log.append(snapshot, { type: "ModelReturned", purpose: "inference", callId: "next", text: "Answer", toolCalls: [], usage: { input: 1_000 + retainedTokens + steps[0]!.imageTokens, output: steps[0]!.outputTokens, usd: null } })
      expect(snapshot.view().context.view.position).toBe("ready")
    } finally { log.dispose() }
  },
), { ...RUNTIME_PROPERTY_OPTIONS, numRuns: paged ? RUNTIME_PROPERTY_OPTIONS.numRuns : RUNTIME_PROPERTY_OPTIONS.numRuns / 4, examples: [[{ steps: Array.from({ length: 26 }, () => ({ imageTokens: 2_548, outputTokens: 100 })), imageTokenEstimate: 1_200, skipUsage: false, pendingPage: false }]] }), RUNTIME_PROPERTY_TEST_TIMEOUT_MS)

test("usage checkpoints stay bounded and reset across context generations", () => fc.assert(fc.property(
  fc.integer({ min: 1, max: 20 }), fc.integer({ min: 3, max: 30 }),
  (maxContextMessages, count) => {
    let state: typeof CompactionState.Type = { origin: null, through: 0, attempts: 0, summary: "", pending: null, failure: null }
    let position = 0
    const append = (event: Event) => {
      state = compactState(state, event, undefined, position++, maxContextMessages)
      expect(state.usageAnchors?.length ?? 0).toBeLessThanOrEqual(maxContextMessages)
      for (const anchor of state.usageAnchors ?? []) expect(anchor.after).toBeLessThan(maxContextMessages)
    }
    for (let index = 0; index < count; index++) {
      append({ type: "TurnRequested", turnId: `${index}`, text: "Page" })
      append({ type: "ModelCalled", purpose: "inference", turnId: `${index}`, callId: `${index}`, ...selection })
      append({ type: "ModelReturned", purpose: "inference", callId: `${index}`, text: "Answer", toolCalls: [], usage: { input: (index + 1) * 100, output: 10, usd: null } })
    }
    expect(state.usageAnchors!.length).toBeGreaterThan(0)
    append({ type: "ModelUpdated", ...selection })
    expect(state.usageAnchors).toEqual([])
    append({ type: "ModelCalled", purpose: "inference", turnId: "late", callId: "late", ...selection })
    append({ type: "ModelCalled", purpose: "compaction", callId: "summary", through: 2, ...selection })
    append({ type: "ModelReturned", purpose: "compaction", callId: "summary", text: "Summary" })
    append({ type: "ModelReturned", purpose: "inference", callId: "late", text: "Answer", toolCalls: [], usage: { input: 40_000, output: 100, usd: null } })
    expect(state.usageAnchors).toEqual([])
    expect(state.usageAnchor).toBeNull()
  },
), RUNTIME_PROPERTY_OPTIONS))

for (const paged of [false, true]) test(`measured boundaries preserve image tool exchanges (paged=${paged})`, () => {
  const log = usageLog(paged)
  try {
    const history: Recorded<Event>[] = [
      { event: { type: "ModelConfigured", ...selection, contextWindowTokens: 48_000 } },
      { event: { type: "TurnRequested", turnId: "first", text: "Read pages" } },
    ]
    const conversation: Array<typeof Conversation.Type[number]> = [{ role: "user", text: "Read pages" }]
    for (let index = 0; index < 16; index++) {
      const call = { callId: `page:${index}`, providerId: `page:${index}`, name: "page", input: {} }
      const assistant = { role: "assistant" as const, text: "Page", toolCalls: [call] }
      const tool = { role: "tool" as const, callId: call.callId, providerId: call.providerId, name: call.name, text: "", content: [file("image/png")], error: false }
      conversation.push(assistant, tool)
      history.push(
        { event: { type: "ModelCalled", purpose: "inference", turnId: "first", callId: `${index}`, ...selection, contextWindowTokens: 48_000 } },
        { event: { type: "ModelReturned", purpose: "inference", callId: `${index}`, text: "Page", toolCalls: [call], usage: { input: 1_000 + index * 2_648, output: 100, usd: null } } },
        { event: { type: "ToolReturned", version: 1, turnId: "first", callId: call.callId, tool: { name: call.name, providerId: call.providerId }, content: tool.content, error: null } },
      )
    }
    const snapshot = log.replay(history)
    const proposal = snapshot.view().context.acts.compact!
    const ref = { seq: snapshot.position, atom: "context", act: "compact" }
    const called = proposal.onRequested!(ref)[0] as Event
    if (called.type !== "ModelCalled" || called.purpose !== "compaction") throw new Error("Expected compaction")
    const retained = conversation.slice(called.through)
    const measured = retained.slice(0, -1).reduce((sum, message) => sum + (message.role === "tool" ? 2_548 : 100), 0)
    expect(measured + JSON.stringify(retained.at(-1)).length / 4 + 1_200).toBeLessThanOrEqual(24_000)
    expect(retained[0]?.role).toBe("assistant")
    for (let index = 0; index < retained.length; index += 2) {
      const assistant = retained[index]
      const tool = retained[index + 1]
      if (assistant?.role !== "assistant" || tool?.role !== "tool") throw new Error("Split tool exchange")
      expect(assistant.toolCalls[0]?.callId).toBe(tool.callId)
    }
  } finally { log.dispose() }
})

test("CompactionUpdated tightens native usage ratios mid-thread without breaking replay or checkpoints", async () => {
  const storage = await mkdtemp(join(tmpdir(), "tardie-compaction-updated-"))
  let modelCalls = 0
  let summaryCalls = 0
  const model = contentModelServices(prompt => {
    modelCalls++
    const system = prompt.content.find(message => message.role === "system")
    if (system?.role === "system" && system.content.includes("Summarize this conversation briefly")) summaryCalls++
  }, {
    stream: () => Stream.make(
      Response.makePart("text-start", { id: "reply" }),
      Response.makePart("text-delta", { id: "reply", delta: "ok" }),
      Response.makePart("text-end", { id: "reply" }),
      Response.makePart("finish", { reason: "stop", usage: Response.Usage.make({ inputTokens: { total: 2_200 }, outputTokens: { total: 100 } }) }),
    ),
  })
  const assistant = Actor.make("compaction-policy-e2e", Effect.gen(function* () {
    const tools = yield* Agent.tools([])
    const context = yield* Agent.compact(Agent.messages)
    return yield* Agent.make({
      system: "Answer concisely.",
      tools,
      context,
      methods: {
        setCompaction: actorMethod({
          inputSchema: CompactionRatios,
          outputSchema: CompactionRatios,
          onReceive: CompactionUpdated.from(ratios => ratios),
          result: input => ({ status: "completed", output: input }),
        }),
      },
    })
  }))
  const open = () => host(assistant, {
    storage,
    checkpointPolicy: { mode: "threshold", options: { everyEvents: 2 } },
    layer: Layer.merge(Layer.empty, model),
  })
  try {
    const first = await Effect.runPromise(open())
    try {
      const thread = await Effect.runPromise(first.allocateRootThread({ instance: "main", name: "t1" }))
      await Effect.runPromise(thread.invoke("message", { text: "First turn" }, { id: "turn-1" }))
      expect(await Effect.runPromise(thread.result("message", "turn-1"))).toEqual({ status: "completed", output: { text: "ok" } })
      expect(summaryCalls).toBe(0)

      await Effect.runPromise(thread.invoke("setCompaction", { triggerRatio: 0.45, retainRatio: 0.22 }, { id: "policy-1" }))
      expect(await Effect.runPromise(thread.result("setCompaction", "policy-1"))).toEqual({ status: "completed", output: { triggerRatio: 0.45, retainRatio: 0.22 } })

      await Effect.runPromise(thread.invoke("message", { text: "Second turn" }, { id: "turn-2" }))
      expect(await Effect.runPromise(thread.result("message", "turn-2"))).toEqual({ status: "completed", output: { text: "ok" } })
      expect(summaryCalls).toBe(1)
    } finally { await Effect.runPromise(first.close) }

    const callsBeforeReopen = modelCalls
    const second = await Effect.runPromise(open())
    try {
      const reopened = await Effect.runPromise(second.getThread({ instance: "main", thread: "t1" }))
      expect(reopened).toBeDefined()
      expect(await Effect.runPromise(reopened!.result("message", "turn-1"))).toEqual({ status: "completed", output: { text: "ok" } })
      expect(await Effect.runPromise(reopened!.result("message", "turn-2"))).toEqual({ status: "completed", output: { text: "ok" } })
      expect(modelCalls).toBe(callsBeforeReopen)

      await Effect.runPromise(reopened!.invoke("message", { text: "Third turn" }, { id: "turn-3" }))
      expect(await Effect.runPromise(reopened!.result("message", "turn-3"))).toEqual({ status: "completed", output: { text: "ok" } })
      expect(summaryCalls).toBe(2)
    } finally { await Effect.runPromise(second.close) }
  } finally { await rm(storage, { recursive: true, force: true }) }
})
