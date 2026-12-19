import { Effect, Layer, type Schema, Stream } from "effect"
import { AiError, LanguageModel, Response } from "effect/ai"
import { emptyModelLock, ModelLock, modelLockService } from "./lock"
import type { ModelRef, ModelResolution } from "./reference"
import { BindingSettings, CurrentModel, ModelSelection, ProviderRequestKey } from "./settings"

export type TestModelCall = Pick<Response.ToolCallPart<string, Schema.Json>, "id" | "name" | "params">

export type TestModelOutcome = { readonly usage?: Response.FinishPart["usage"] } & (
  | { readonly kind: "text"; readonly text: string }
  | { readonly kind: "calls"; readonly calls: readonly TestModelCall[]; readonly text?: string }
  | { readonly kind: "fail"; readonly reason: AiError.AiError["reason"] }
)

export interface TestModelScript {
  readonly resolve?: (reference?: ModelRef) => ModelResolution
  readonly react: (request: LanguageModel.ProviderOptions, model: ModelRef, key: string | undefined) => Effect.Effect<TestModelOutcome>
}

const finish = (outcome: TestModelOutcome) => Response.makePart("finish", {
  reason: outcome.kind === "fail" ? "error" : outcome.kind === "calls" ? "tool-calls" : "stop",
  usage: outcome.usage ?? Response.Usage.make({ inputTokens: {}, outputTokens: {} })
})

const calls = (outcome: TestModelOutcome) => outcome.kind === "calls"
  ? outcome.calls.map(call => Response.makePart("tool-call", { ...call, providerExecuted: false }))
  : []

// testModelLayer runs a script with the resolved model and key of each native request (testing.test.ts).
export const testModelLayer = (script: TestModelScript) => {
  const resolve = script.resolve ?? ((model = { provider: "test", model_id: "fixture" }) => ({ model, contextWindowTokens: 128_000 }))
  const lock = Layer.succeed(ModelLock, { ...modelLockService(emptyModelLock(), { allow: "*" }), resolve })
  const selection = Layer.succeed(ModelSelection, {
    settings: reference => Effect.map(BindingSettings, settings => {
      const { model } = resolve(reference)
      return { ...settings, provider: model.provider, model: model.model_id }
    })
  })
  const invoke = (request: LanguageModel.ProviderOptions) => Effect.gen(function* () {
    const reference = yield* CurrentModel
    const key = yield* ProviderRequestKey
    return yield* script.react(request, resolve(reference).model, key)
  })
  const provider = Layer.effect(LanguageModel.LanguageModel, LanguageModel.make({
    generateText: request => Effect.gen(function* () {
      const outcome = yield* invoke(request)
      if (outcome.kind === "fail") return yield* Effect.fail(AiError.make({ module: "TestModel", method: "generateText", reason: outcome.reason }))
      const text = outcome.text === undefined ? [] : [Response.makePart("text", { text: outcome.text })]
      return [...text, ...calls(outcome), finish(outcome)]
    }),
    streamText: request => Stream.unwrap(Effect.map(invoke(request), (outcome): Stream.Stream<Response.StreamPartEncoded, AiError.AiError> => {
      if (outcome.kind === "fail") {
        const error = AiError.make({ module: "TestModel", method: "streamText", reason: outcome.reason })
        return Stream.concat(Stream.make(finish(outcome)), Stream.fail(error))
      }
      const text = outcome.text === undefined ? [] : [
        Response.makePart("text-start", { id: "text" }),
        Response.makePart("text-delta", { id: "text", delta: outcome.text }),
        Response.makePart("text-end", { id: "text" })
      ]
      return Stream.fromIterable([...text, ...calls(outcome), finish(outcome)])
    }))
  }))
  return Layer.mergeAll(provider, lock, selection)
}
