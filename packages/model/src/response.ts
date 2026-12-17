import type { Response } from "effect/ai"

/**
 * ResponseEvidence retains a shallow snapshot of normalized parts in encounter order, including opaque metadata, encrypted reasoning and unrecognized evidence.
 * Parts retain their identity and may contain sensitive provider data. Callers control serialization, redaction and persistence.
 */
export interface ResponseEvidence {
  readonly parts: ReadonlyArray<Response.AnyPart>
  readonly text?: string
  readonly reasoning?: string
  readonly response?: Pick<Response.ResponseMetadataPart, "id" | "modelId" | "timestamp" | "metadata">
  readonly finish?: Pick<Response.FinishPart, "reason" | "response" | "metadata">
  readonly usage?: Response.FinishPart["usage"]
}

/**
 * responseEvidence concatenates text and readable reasoning deltas separately, omitting empty strings (response.test.ts).
 * Later response fields and top-level provider metadata keys replace earlier values. Omitted fields survive.
 * The last finish supplies finish evidence and the full reported token breakdown, including reasoning tokens and explicit zeros.
 * Partial responses retain available evidence without a finish or usage estimate.
 */
export const responseEvidence = (parts: ReadonlyArray<Response.AnyPart>): ResponseEvidence => {
  let text = ""
  let reasoning = ""
  let response: ResponseEvidence["response"]
  let finish: Response.FinishPart | undefined
  for (const part of parts) {
    if (part.type === "text-delta") text += part.delta
    if (part.type === "reasoning-delta") reasoning += part.delta
    if (part.type === "response-metadata") {
      response = {
        ...response,
        ...(part.id === undefined ? {} : { id: part.id }),
        ...(part.modelId === undefined ? {} : { modelId: part.modelId }),
        ...(part.timestamp === undefined ? {} : { timestamp: part.timestamp }),
        metadata: { ...response?.metadata, ...part.metadata }
      }
    }
    if (part.type === "finish") finish = part
  }
  return {
    parts: parts.slice(),
    ...(text === "" ? {} : { text }),
    ...(reasoning === "" ? {} : { reasoning }),
    ...(response === undefined ? {} : { response }),
    ...(finish === undefined ? {} : {
      finish: {
        reason: finish.reason,
        ...(finish.response === undefined ? {} : { response: finish.response }),
        metadata: finish.metadata
      },
      usage: finish.usage
    })
  }
}
