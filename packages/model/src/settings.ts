import type { CacheSettings } from "./prompt-cache"
import { Context, Effect, type SchemaRepresentation } from "effect"
import type { Response } from "effect/ai"
import type { ModelRef } from "./reference"
import type { ModelPricing } from "./pricing"
import type { InferenceObserver } from "./stream/observer"
import type { OutputCapability } from "./output"
import { requestPolicyOf } from "./stream/request"
import type { RequestPolicy } from "./stream/policy"

export interface BindingOptions {
  readonly promptCache?: CacheSettings
  readonly provider: string
  readonly protocol: string
  readonly model: string
  readonly endpoint: string
  readonly outputTokenLimitEnforcement?: "unsupported"
  readonly policy: RequestPolicy
  readonly output?: OutputCapability
  readonly pricing?: ModelPricing
  readonly observer?: InferenceObserver
  readonly schemaImport?: SchemaRepresentation.FromJsonSchemaOptions
  readonly reportedCostUsd?: (part: Response.FinishPart) => number | undefined
}

// ModelCallRef locates the durable effect record that owns a model call.
export interface ModelCallRef {
  readonly seq: number
  readonly atom: string
  readonly act: string
}

// ModelCallIdentity identifies a durable model invocation and its current retry attempt. The callId and ref remain stable across retries and replays; attempt is zero-based, stays constant on crash recovery prior to a committed RetryScheduled record, and increments by one for each committed RetryScheduled record.
export interface ModelCallIdentity {
  readonly threadNamespace?: string
  readonly callId: string
  readonly attempt: number
  readonly purpose: "inference" | "compaction"
  readonly model: ModelRef
  readonly ref: ModelCallRef
  readonly turnId?: string
}

export const BindingSettings = Context.Reference<BindingOptions>("tardie/BindingSettings", {
  defaultValue: () => ({ provider: "custom", protocol: "effect", model: "custom", endpoint: "", policy: requestPolicyOf({}) })
})
export const CurrentModel = Context.Reference<ModelRef | undefined>("tardie/CurrentModel", { defaultValue: () => undefined })
// ModelCallContext supplies the durable identity of the active model call, or undefined outside a durable call. Hosted threads supply threadNamespace from their actor, instance, and thread address. Within a deployment, providers can key attempts with JSON.stringify([threadNamespace, callId, attempt]). Standalone stores must supply their own durable namespace when sharing a provider (packages/platform/test/bun/model-call-context.test.ts).
export const ModelCallContext = Context.Reference<ModelCallIdentity | undefined>("tardie/model/ModelCallContext", { defaultValue: () => undefined })
export const ProviderRequestKey = Context.Reference<string | undefined>("tardie/model/ProviderRequestKey", { defaultValue: () => undefined })
// ModelSelection supplies execution settings for the selected model.
export const ModelSelection = Context.Reference<{
  readonly settings?: (model?: ModelRef) => Effect.Effect<BindingOptions>
}>("tardie/ModelSelection", { defaultValue: () => ({}) })

// modelSettingsFor loads selected provider settings or the supplied custom settings (agent/integration/compact.test.ts, agent/integration/model-host.test.ts).
export const modelSettingsFor = (model?: ModelRef) => Effect.flatMap(ModelSelection, selection => selection.settings?.(model) ?? BindingSettings)
