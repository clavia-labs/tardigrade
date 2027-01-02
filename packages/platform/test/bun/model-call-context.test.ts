import { expect, setSystemTime, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { Context, Deferred, Duration, Effect, Layer, Schema, Stream } from "effect"
import { AiError, LanguageModel, Response } from "effect/ai"
import { Agent } from "@clavia/tardigrade-agent"
import { ModelInfo } from "@clavia/tardigrade-agent/actor/context"
import { Generate, ResolveContext } from "@clavia/tardigrade-agent/contracts/acts"
import { ModelReply } from "@clavia/tardigrade-agent/contracts/events"
import { generate, liveModelServices, Model, modelActs, modelInfo } from "@clavia/tardigrade-agent/services/model"
import { libraryServices } from "@clavia/tardigrade-agent/services/tools"
import { Actor, createActorStore, durablePromise, effectAtom, effectKey, Promises, RuntimeError } from "@clavia/tardigrade-core"
import { ModelLock, modelLockOf, modelLockService } from "@clavia/tardigrade-model/lock"
import { type ProviderLayer } from "@clavia/tardigrade-model/providers/layer"
import { ModelCallContext, type ModelCallIdentity } from "@clavia/tardigrade-model/settings"
import { host } from "../../src/bun"
import { completionState } from "../fixtures/completion-state"

const providerKey = (call: ModelCallIdentity) => JSON.stringify([call.threadNamespace, call.callId, call.attempt])

const resolvedModel = { provider: "fixture", model_id: "resolved" } as const

const lockLayer = (contextWindowTokens = 4096) => Layer.succeed(
  ModelLock,
  modelLockService(modelLockOf({
    schema: 2,
    providers: { fixture: { protocol: "openai-chat-completions", baseUrl: "https://fixture.invalid", env: ["KEY"] } },
    models: [{ ...resolvedModel, contextWindowTokens }],
  }), { allow: "*", default: resolvedModel }),
)

const assistant = Actor.make("model-call-context-agent", Effect.gen(function* () {
  const tools = yield* Agent.tools([])
  const context = yield* Agent.compact(Agent.messages)
  return yield* Agent.make({ system: "Answer concisely.", tools, context })
}))

const okStream = (text = "ok", usage = Response.Usage.make({ inputTokens: {}, outputTokens: {} })) => Stream.make(
  Response.makePart("text-start", { id: "reply" }),
  Response.makePart("text-delta", { id: "reply", delta: text }),
  Response.makePart("text-end", { id: "reply" }),
  Response.makePart("finish", { reason: "stop", usage }),
)

const servicesFor = (
  providerLayer: ProviderLayer,
  options: { readonly contextWindowTokens?: number; readonly retryBackoffMs?: readonly number[] } = {},
) => {
  const lock = lockLayer(options.contextWindowTokens)
  const backoffMs = options.retryBackoffMs
  const models = liveModelServices({
    credentials: { KEY: "fixture" },
    providerLayer,
    ...(backoffMs === undefined ? {} : { configure: () => ({ retry: { backoffMs, retryAfterJitterMs: 0 } }) }),
  }).pipe(Layer.provideMerge(lock))
  return Layer.mergeAll(
    modelInfo.pipe(Layer.provide(lock)),
    modelActs.pipe(Layer.provide(models)),
  )
}

test("inference exposes ModelCallContext matching ModelCalled and EffectRequested", async () => {
  const storage = await mkdtemp(join(tmpdir(), "tardie-call-ctx-infer-"))
  const observed: Array<ModelCallIdentity | undefined> = []
  const providerLayer: ProviderLayer = () => Layer.effect(LanguageModel.LanguageModel, LanguageModel.make({
    generateText: () => Effect.die("unexpected generateText"),
    streamText: () => Stream.unwrap(Effect.map(ModelCallContext, context => {
      observed.push(context)
      return okStream("hello")
    })),
  }))
  const runtime = await Effect.runPromise(host(assistant, { storage, layer: servicesFor(providerLayer) }))
  try {
    const thread = await Effect.runPromise(runtime.allocateRootThread({ instance: "main", name: "t1" }))
    await Effect.runPromise(thread.invoke("message", { text: "Hello" }, { id: "turn-1" }))
    expect(await Effect.runPromise(thread.result("message", "turn-1"))).toEqual({ status: "completed", output: { text: "hello" } })
    const records = await Effect.runPromise(thread.records())
    const requested = records.find(record => record.event.type === "EffectRequested" && record.event.ref.act === "agent.model.generate")
    const called = records.find(record => record.event.type === "ModelCalled" && record.event.purpose === "inference")
    expect(requested?.event.type).toBe("EffectRequested")
    expect(called?.event.type).toBe("ModelCalled")
    expect(observed).toHaveLength(1)
    const call = observed[0]!
    expect(Object.isFrozen(call)).toBe(true)
    if (requested?.event.type !== "EffectRequested" || called?.event.type !== "ModelCalled" || called.event.purpose !== "inference") {
      throw new Error("Expected EffectRequested and inference ModelCalled records")
    }
    expect(call).toEqual({
      threadNamespace: JSON.stringify([assistant.actorName, "main", "t1"]),
      callId: called.event.callId,
      turnId: called.event.turnId,
      purpose: "inference",
      attempt: 0,
      model: resolvedModel,
      ref: requested.event.ref,
    })
    const other = await Effect.runPromise(runtime.allocateRootThread({ instance: "main", name: "t2" }))
    await Effect.runPromise(other.invoke("message", { text: "Hello" }, { id: "turn-1" }))
    await Effect.runPromise(other.result("message", "turn-1"))
    expect(observed[1]).toMatchObject({
      callId: call.callId,
      attempt: call.attempt,
      threadNamespace: JSON.stringify([assistant.actorName, "main", "t2"]),
    })
    expect(providerKey(observed[1]!)).not.toBe(providerKey(call))
  } finally {
    await Effect.runPromise(runtime.close)
    await rm(storage, { recursive: true, force: true })
  }
})

test("crash replay before scheduled retry preserves callId, turnId, ref, and attempt 0", async () => {
  const storage = await mkdtemp(join(tmpdir(), "tardie-call-ctx-replay-"))
  const observed: Array<ModelCallIdentity | undefined> = []
  const started = Deferred.makeUnsafe<void>()
  const makeLayer = () => servicesFor(() => Layer.effect(LanguageModel.LanguageModel, LanguageModel.make({
    generateText: () => Effect.die("unexpected generateText"),
    streamText: () => Stream.unwrap(Effect.gen(function* () {
      const context = yield* ModelCallContext
      observed.push(context)
      if (observed.length === 1) {
        yield* Deferred.succeed(started, undefined)
        return Stream.never
      }
      return okStream("replayed")
    })),
  })))
  try {
    const first = await Effect.runPromise(host(assistant, { storage, layer: makeLayer() }))
    const thread = await Effect.runPromise(first.allocateRootThread({ instance: "main", name: "t1" }))
    const pending = Effect.runPromise(thread.invoke("message", { text: "Hello" }, { id: "turn-1" })).catch(() => undefined)
    await Effect.runPromise(Deferred.await(started))
    await Effect.runPromise(first.close)
    await pending

    const second = await Effect.runPromise(host(assistant, { storage, layer: makeLayer() }))
    try {
      const reopened = await Effect.runPromise(second.getThread({ instance: "main", thread: "t1" }))
      expect(reopened).toBeDefined()
      await Effect.runPromise(reopened!.resume)
      expect(await Effect.runPromise(reopened!.result("message", "turn-1"))).toEqual({ status: "completed", output: { text: "replayed" } })
      expect(observed).toHaveLength(2)
      const [initial, replayed] = observed
      expect(initial).toBeDefined()
      expect(replayed).toEqual(initial)
      expect(initial!.attempt).toBe(0)
      expect(replayed!.attempt).toBe(0)
      expect(providerKey(replayed!)).toBe(providerKey(initial!))
    } finally {
      await Effect.runPromise(second.close)
    }
  } finally {
    await rm(storage, { recursive: true, force: true })
  }
})

test("scheduled durable retry across restart preserves callId and ref while incrementing attempt", async () => {
  const storage = await mkdtemp(join(tmpdir(), "tardie-call-ctx-retry-"))
  const before: Array<ModelCallIdentity | undefined> = []
  const after: Array<ModelCallIdentity | undefined> = []
  const now = Date.now()
  const rateLimit = AiError.make({
    module: "Fixture",
    method: "streamText",
    reason: AiError.RateLimitError.make({ retryAfter: Duration.millis(150) }),
  })
  const makeLayer = (observed: typeof before) => servicesFor(() => Layer.effect(LanguageModel.LanguageModel, LanguageModel.make({
    generateText: () => Effect.die("unexpected generateText"),
    streamText: () => Stream.unwrap(Effect.map(ModelCallContext, context => {
      observed.push(context)
      return observed === before ? Stream.fail(rateLimit) : okStream("retried")
    })),
  })), { retryBackoffMs: [150] })
  setSystemTime(now)
  try {
    const first = await Effect.runPromise(host(assistant, { storage, layer: makeLayer(before) }))
    try {
      const thread = await Effect.runPromise(first.allocateRootThread({ instance: "main", name: "t1" }))
      await Effect.runPromise(thread.invoke("message", { text: "Hello" }, { id: "turn-1" }))
      await Effect.runPromise(Effect.gen(function* () {
        while (!(yield* thread.records()).some(record => record.event.type === "RetryScheduled")) yield* Effect.sleep(5)
      }).pipe(Effect.timeout(2_000)))
    } finally {
      await Effect.runPromise(first.close)
    }

    setSystemTime(now + 150)
    const second = await Effect.runPromise(host(assistant, { storage, layer: makeLayer(after) }))
    try {
      const reopened = await Effect.runPromise(second.getThread({ instance: "main", thread: "t1" }))
      expect(reopened).toBeDefined()
      await Effect.runPromise(reopened!.resume)
      expect(await Effect.runPromise(reopened!.result("message", "turn-1"))).toEqual({ status: "completed", output: { text: "retried" } })
      expect(before).toHaveLength(1)
      expect(after).toHaveLength(1)
      const [firstAttempt] = before
      const [secondAttempt] = after
      expect(firstAttempt).toBeDefined()
      expect(secondAttempt).toBeDefined()
      expect(firstAttempt!.attempt).toBe(0)
      expect(secondAttempt!.attempt).toBe(1)
      expect(secondAttempt!.callId).toBe(firstAttempt!.callId)
      expect(secondAttempt!.turnId).toBe(firstAttempt!.turnId)
      expect(secondAttempt!.ref).toEqual(firstAttempt!.ref)
      expect(secondAttempt!.threadNamespace).toBe(firstAttempt!.threadNamespace)
      expect(providerKey(secondAttempt!)).not.toBe(providerKey(firstAttempt!))
    } finally {
      await Effect.runPromise(second.close)
    }
  } finally {
    setSystemTime()
    await rm(storage, { recursive: true, force: true })
  }
})

test("compaction exposes ModelCallContext with purpose compaction and no turnId", async () => {
  const storage = await mkdtemp(join(tmpdir(), "tardie-call-ctx-compact-"))
  const observed: Array<ModelCallIdentity | undefined> = []
  const providerLayer: ProviderLayer = () => Layer.effect(LanguageModel.LanguageModel, LanguageModel.make({
    generateText: () => Effect.die("unexpected generateText"),
    streamText: () => Stream.unwrap(Effect.map(ModelCallContext, context => {
      observed.push(context)
      return okStream("summary-or-reply", Response.Usage.make({ inputTokens: { total: 2_200 }, outputTokens: { total: 100 } }))
    })),
  }))
  const runtime = await Effect.runPromise(host(assistant, { storage, layer: servicesFor(providerLayer) }))
  try {
    const thread = await Effect.runPromise(runtime.allocateRootThread({ instance: "main", name: "t1" }))
    await Effect.runPromise(thread.invoke("message", { text: "First turn" }, { id: "turn-1" }))
    expect(await Effect.runPromise(thread.result("message", "turn-1"))).toEqual({ status: "completed", output: { text: "summary-or-reply" } })

    await Effect.runPromise(thread.invoke("setCompaction", { triggerRatio: 0.45, retainRatio: 0.22 }, { id: "policy-1" }))
    expect(await Effect.runPromise(thread.result("setCompaction", "policy-1"))).toEqual({ status: "completed", output: { triggerRatio: 0.45, retainRatio: 0.22 } })

    await Effect.runPromise(thread.invoke("message", { text: "Second turn" }, { id: "turn-2" }))
    expect(await Effect.runPromise(thread.result("message", "turn-2"))).toEqual({ status: "completed", output: { text: "summary-or-reply" } })

    const records = await Effect.runPromise(thread.records())
    const requested = records.find(record => record.event.type === "EffectRequested" && record.event.ref.act === "agent.model.summarize")
    const called = records.find(record => record.event.type === "ModelCalled" && record.event.purpose === "compaction")
    const compactionCall = observed.find(call => call?.purpose === "compaction")
    expect(requested?.event.type).toBe("EffectRequested")
    expect(called?.event.type).toBe("ModelCalled")
    expect(compactionCall).toBeDefined()
    if (requested?.event.type !== "EffectRequested" || called?.event.type !== "ModelCalled" || called.event.purpose !== "compaction") {
      throw new Error("Expected EffectRequested and compaction ModelCalled records")
    }
    expect(compactionCall).toEqual({
      threadNamespace: JSON.stringify([assistant.actorName, "main", "t1"]),
      callId: called.event.callId,
      purpose: "compaction",
      attempt: 0,
      model: resolvedModel,
      ref: requested.event.ref,
    })
    expect(compactionCall!.turnId).toBeUndefined()
  } finally {
    await Effect.runPromise(runtime.close)
    await rm(storage, { recursive: true, force: true })
  }
})

test("Model.submit observes ModelCallContext across retry and direct Generate.request falls back to effectKey", async () => {
  const submitObserved: Array<ModelCallIdentity | undefined> = []
  const submitStore = await Effect.runPromise(createActorStore({
    actor: assistant,
    actorContext: Context.pick(ModelInfo),
    events: [{ type: "TurnRequested", turnId: "submit-turn", text: "Hello" }],
    services: runtime => {
      const lock = lockLayer()
      const model: typeof Model.Service = {
        call: () => Effect.die("unexpected Model.call"),
        retry: () => Effect.succeed({
          decide: (_, attempt) => Effect.succeed(attempt === 0 ? { delayMs: 0, reason: "retry-submit" } : undefined),
        }),
        submit: () => Effect.flatMap(ModelCallContext, context => {
          submitObserved.push(context)
          if (submitObserved.length === 1) return Effect.fail(new RuntimeError("transient submit error"))
          return Effect.succeed({ executor: "remote", id: `${context!.callId}:${context!.attempt}` })
        }),
      }
      const promises = Layer.succeed(Promises, {
        watch: request => runtime.fork(`deliver:${request.handle.id}`, runtime.deliver(request.ref, [
          durablePromise(request.ref, { success: ModelReply, error: Schema.String }).succeed({ text: "submitted", toolCalls: [] }),
        ])),
        cancel: () => Effect.void,
      })
      return Layer.mergeAll(
        modelInfo.pipe(Layer.provide(lock)),
        modelActs.pipe(Layer.provide(Layer.succeed(Model, model))),
        libraryServices([]),
        ResolveContext.layer(() => Effect.die("unexpected ResolveContext")),
        promises,
      )
    },
  }))
  try {
    await Effect.runPromise(submitStore.wait.pipe(Effect.timeout(2_000)))
    const records = submitStore.snapshot().records
    const requested = records.find(record => record.event.type === "EffectRequested" && record.event.ref.act === "agent.model.generate")
    const called = records.find(record => record.event.type === "ModelCalled" && record.event.purpose === "inference")
    expect(submitObserved).toHaveLength(2)
    if (requested?.event.type !== "EffectRequested" || called?.event.type !== "ModelCalled" || called.event.purpose !== "inference") {
      throw new Error("Expected EffectRequested and inference ModelCalled records")
    }
    expect(submitObserved).toEqual([
      { callId: called.event.callId, turnId: called.event.turnId, purpose: "inference", attempt: 0, model: resolvedModel, ref: requested.event.ref },
      { callId: called.event.callId, turnId: called.event.turnId, purpose: "inference", attempt: 1, model: resolvedModel, ref: requested.event.ref },
    ])
  } finally {
    await Effect.runPromise(submitStore.close)
  }

  const directObserved: Array<ModelCallIdentity | undefined> = []
  const completion = completionState("direct-generate", ModelReply)
  const directActor = Actor.make("direct-generate", Effect.sync(() => {
    const request = Generate.request({
      onSettled: completion.onSettled,
      input: { model: resolvedModel, system: "Direct", tools: [], context: [{ role: "user", text: "Hi" }] },
    })
    return {
      schema: completion.event,
      atom: effectAtom(get => ({ view: get(completion.state), events: {}, acts: get(completion.state).status === "pending" ? { generate: request } : {} })),
    }
  }))
  const directStore = await Effect.runPromise(createActorStore({
    actor: directActor,
    actorContext: Context.pick(),
    services: () => generate.pipe(Layer.provideMerge(Layer.succeed(Model, {
      call: () => Effect.map(ModelCallContext, context => {
        directObserved.push(context)
        return { text: "direct-ok", toolCalls: [] }
      }),
    }))),
  }))
  try {
    await Effect.runPromise(directStore.wait.pipe(Effect.timeout(2_000)))
    expect(directStore.getState().view).toEqual({ status: "fulfilled", value: { text: "direct-ok", toolCalls: [] } })
    const requested = directStore.snapshot().records.find(record => record.event.type === "EffectRequested")
    expect(directObserved).toHaveLength(1)
    if (requested?.event.type !== "EffectRequested") throw new Error("Expected EffectRequested record")
    expect(directObserved[0]).toEqual({
      callId: effectKey(requested.event.ref),
      purpose: "inference",
      attempt: 0,
      model: resolvedModel,
      ref: requested.event.ref,
    })
    expect(directObserved[0]!.turnId).toBeUndefined()
  } finally {
    await Effect.runPromise(directStore.close)
  }
})
