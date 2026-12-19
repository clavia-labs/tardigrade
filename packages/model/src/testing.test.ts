import { expect, test } from "bun:test"
import { Effect, Result, Schema } from "effect"
import { AiError, LanguageModel, Response, Tool, Toolkit } from "effect/ai"
import { ModelLock } from "./lock"
import { modelSettingsFor } from "./settings"
import { collectResponse } from "./stream/collect"
import { withModelRequest } from "./stream/invocation"
import { testModelLayer } from "./testing"

const usage = Response.Usage.make({ inputTokens: { total: 13 }, outputTokens: { total: 5 } })

test("scripted completions preserve text and usage", async () => {
  const layer = testModelLayer({ react: () => Effect.succeed({ kind: "text", text: "Answer", usage } as const) })
  const { parts } = await Effect.runPromise(collectResponse("Question", Toolkit.empty).pipe(Effect.provide(layer)))
  expect(parts.filter(part => part.type === "text-delta").map(part => part.delta).join("")).toBe("Answer")
  expect(parts.at(-1)).toMatchObject({ type: "finish", reason: "stop", usage })
})

test("scripted tool calls retain their identity and arguments", async () => {
  const toolkit = Toolkit.make(Tool.dynamic("read", { parameters: Schema.Struct({ path: Schema.String }) }))
  const call = { id: "call-1", name: "read", params: { path: "file.txt" } }
  const layer = testModelLayer({ react: () => Effect.succeed({ kind: "calls", calls: [call] } as const) })
  const { parts } = await Effect.runPromise(collectResponse("Read", toolkit).pipe(Effect.provide(layer)))
  expect(parts.find(part => part.type === "tool-call")).toMatchObject(call)
  expect(parts.at(-1)).toMatchObject({ type: "finish", reason: "tool-calls" })
})

for (const [reason, retryable] of [
  [AiError.RateLimitError.make({}), true],
  [AiError.InvalidRequestError.make({ description: "invalid input" }), false]
] as const) {
  test(`scripted ${reason._tag} reports usage before failing`, async () => {
    const layer = testModelLayer({ react: () => Effect.succeed({ kind: "fail", reason, usage } as const) })
    const finishes: Response.FinishPart[] = []
    const result = await Effect.runPromise(collectResponse("Question", Toolkit.empty, part => {
      if (part.type === "finish") finishes.push(part)
    }).pipe(Effect.provide(layer), Effect.result))
    expect(finishes).toHaveLength(1)
    expect(finishes[0]).toMatchObject({ reason: "error", usage })
    if (!Result.isFailure(result) || !AiError.isAiError(result.failure)) throw new Error("Expected a native model failure")
    expect(result.failure.reason._tag).toBe(reason._tag)
    expect(result.failure.isRetryable).toBe(retryable)
  })
}

test("concurrent requests share lock resolution with settings and the script", async () => {
  const identity = { actor: "test", instance: "main", thread: "root", turn: "turn" }
  const references = [{ provider: "a", model_id: "small" }, { provider: "b", model_id: "large" }]
  const layer = testModelLayer({
    resolve: (reference = references[0]!) => ({ model: { ...reference, model_id: `${reference.model_id}-resolved` }, contextWindowTokens: 4096 }),
    react: (request, model, key) => Effect.sync(() => {
      expect(request.prompt.content.at(-1)).toMatchObject({ role: "user", content: [{ type: "text", text: key }] })
      return { kind: "text", text: `${model.provider}/${model.model_id}/${key}` } as const
    })
  })
  await Effect.runPromise(Effect.forEach(references, model => Effect.gen(function* () {
    const selected = (yield* ModelLock).resolve(model)
    expect(selected.model).toEqual({ ...model, model_id: `${model.model_id}-resolved` })
    expect(yield* modelSettingsFor(model)).toMatchObject({ provider: selected.model.provider, model: selected.model.model_id })
    const key = `request-${model.model_id}`
    const { parts } = yield* withModelRequest({ identity, model, key }, onPart => collectResponse(key, Toolkit.empty, onPart))
    expect(parts.find(part => part.type === "text-delta")).toMatchObject({ delta: `${selected.model.provider}/${selected.model.model_id}/${key}` })
  }), { concurrency: 2 }).pipe(Effect.provide(layer)))
})

test("independent layers generate the same answer without provider configuration", async () => {
  const run = () => Effect.runPromise(LanguageModel.generateText({ prompt: "Hello" }).pipe(Effect.provide(testModelLayer({
    react: (_, model) => Effect.succeed({ kind: "text", text: `${model.provider}/${model.model_id}` } as const)
  }))))
  const answers = await Promise.all([run(), run()])
  expect(answers.map(answer => answer.text)).toEqual(["test/fixture", "test/fixture"])
})
