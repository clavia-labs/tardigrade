import { ModelCallContext, ModelSelection, type ModelCallIdentity } from "./settings"
import { Effect, Layer, Stream } from "effect"
import { LanguageModel, Response } from "effect/ai"
import { ModelLock, modelLockOf, modelLockService } from "./lock"
import { expect, test } from "bun:test"
import { modelConfigOf } from "./config"
import { modelLayerWith, type SelectedModel } from "./selection"

const config = (settings = {}) => modelConfigOf({ default: { provider: "test", model_id: "model" }, allow: "*", providers: { test: { baseUrl: "https://fixture.invalid", protocol: "openai-responses", env: ["KEY"], models: { model: settings } } } })
test("configuration retains ordered fallbacks and rejects missing providers", () => {
  const source = config()
  const fallback = [{ provider: "test", model_id: "backup" }]
  expect(modelConfigOf({ ...source, fallback }).fallback).toEqual(fallback)
  expect(() => modelConfigOf({ ...source, fallback: [{ provider: "absent", model_id: "backup" }] })).toThrow("unconfigured provider")
  expect(() => modelConfigOf({ ...source, fallback: {} })).toThrow("fallback must be an array")
})

const binding = () => modelLayerWith({}, () => { throw new Error("provider execution was not requested") })

test("model binding requires a supplied lock before initialization", async () => {
  const build = Effect.scoped(Layer.build(binding()))
  // ModelLock is deliberately absent to check the runtime boundary as well as its type.
  // @ts-expect-error ModelLock must be supplied by the host.
  // @effect-diagnostics-next-line missingEffectContext:off
  await expect(Effect.runPromise(build)).rejects.toThrow("tardigrade/model/ModelLock")
})

test("model binding forwards supplied definitions and lookup without reconstruction", async () => {
  const definitions = modelLockOf({ schema: 2,
    providers: { custom: { protocol: "openai-chat-completions", baseUrl: "https://custom.test", env: ["KEY"] } },
    models: [{ provider: "custom", model_id: "small", contextWindowTokens: 32000, options: { temperature: 0.2 }, source: "https://fixture.test/catalog" }]
  })
  const supplied = modelLockService(definitions, { allow: "*", default: { provider: "custom", model_id: "small" } })
  const resolved = await Effect.runPromise(ModelLock.pipe(Effect.provide(binding().pipe(
    Layer.provide(Layer.succeed(ModelLock, supplied))
  ))))
  expect(resolved).toBe(supplied)
  expect(resolved.definitions).toEqual(definitions)
  expect(resolved.resolve().contextWindowTokens).toBe(32000)
})

test("provider selection gets connections, metadata and options exclusively from the supplied lock", async () => {
  const definitions = modelLockOf({ schema: 2,
    providers: { custom: { protocol: "openai-chat-completions", baseUrl: "https://locked.test", env: ["KEY"] } },
    models: [{ provider: "custom", model_id: "small", contextWindowTokens: 32000, maxOutputTokens: 2048,
      pricing: { promptUsdPerToken: 0.000001, completionUsdPerToken: 0.000002 }, options: { temperature: 0.2 } }]
  })
  const supplied = modelLockService(definitions, { allow: "*", default: { provider: "custom", model_id: "small" } })
  let selected: SelectedModel | undefined
  const layer = modelLayerWith({ KEY: "fixture" }, value => {
    selected = value
    throw new Error("selection observed")
  }).pipe(Layer.provide(Layer.succeed(ModelLock, supplied)))
  await expect(Effect.runPromise(Effect.flatMap(ModelSelection, selection => selection.settings!()).pipe(Effect.provide(layer))))
    .rejects.toThrow("selection observed")
  expect(selected).toMatchObject({ ...definitions.models[0], baseUrl: "https://locked.test", protocol: "openai-chat-completions", apiKey: "fixture" })
})

test("ModelCallContext defaults to undefined and propagates through modelLayerWith", async () => {
  expect(await Effect.runPromise(ModelCallContext)).toBeUndefined()
  const definitions = modelLockOf({
    schema: 2,
    providers: { custom: { protocol: "openai-chat-completions", baseUrl: "https://locked.test", env: ["KEY"] } },
    models: [{ provider: "custom", model_id: "small", contextWindowTokens: 32000 }],
  })
  const supplied = modelLockService(definitions, { allow: "*", default: { provider: "custom", model_id: "small" } })
  const observed: Array<{ readonly method: "generateText" | "streamText"; readonly context: ModelCallIdentity | undefined }> = []
  const layer = modelLayerWith({ KEY: "fixture" }, () => Layer.effect(LanguageModel.LanguageModel, LanguageModel.make({
    generateText: () => Effect.map(ModelCallContext, context => {
      observed.push({ method: "generateText", context })
      return [Response.makePart("text", { text: "ok" })]
    }),
    streamText: () => Stream.unwrap(Effect.map(ModelCallContext, context => {
      observed.push({ method: "streamText", context })
      return Stream.make(
        Response.makePart("text-start", { id: "reply" }),
        Response.makePart("text-delta", { id: "reply", delta: "ok" }),
        Response.makePart("text-end", { id: "reply" }),
        Response.makePart("finish", { reason: "stop", usage: Response.Usage.make({ inputTokens: {}, outputTokens: {} }) }),
      )
    })),
  }))).pipe(Layer.provide(Layer.succeed(ModelLock, supplied)))
  const identity: ModelCallIdentity = Object.freeze({
    callId: "call-1",
    attempt: 0,
    purpose: "inference",
    model: { provider: "custom", model_id: "small" },
    ref: Object.freeze({ seq: 3, atom: "agent", act: "agent.model.generate" }),
    turnId: "turn-1",
  })
  const after = await Effect.runPromise(Effect.gen(function* () {
    const lm = yield* LanguageModel.LanguageModel
    yield* lm.generateText({ prompt: "hi" }).pipe(Effect.provideService(ModelCallContext, identity))
    yield* lm.streamText({ prompt: "hi" }).pipe(Stream.runCollect, Effect.provideService(ModelCallContext, identity))
    return yield* ModelCallContext
  }).pipe(Effect.provide(layer)))
  expect(observed).toEqual([
    { method: "generateText", context: identity },
    { method: "streamText", context: identity },
  ])
  expect(after).toBeUndefined()
})
