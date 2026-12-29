import { expect, test } from "bun:test"
import { Response } from "effect/ai"
import { responseEvidence, type ResponseEvidence } from "./index"

test("responseEvidence snapshots interleaved parts and keeps opaque reasoning separate from readable deltas", () => {
  const metadata: Record<string, { encryptedContent: string, extra: number[] }> = { provider: { encryptedContent: "opaque", extra: [1, 2] } }
  const end = Response.makePart("reasoning-end", { id: "r", metadata })
  const parts = [
    Response.makePart("text-delta", { id: "t", delta: "hello" }),
    Response.makePart("reasoning-delta", { id: "r", delta: "step" }),
    Response.makePart("text-delta", { id: "t", delta: " world" }),
    Response.makePart("reasoning-delta", { id: "r", delta: " one" }),
    end
  ]
  const original = parts.slice()
  const evidence: ResponseEvidence = responseEvidence(parts)
  expect(evidence.text).toBe("hello world")
  expect(evidence.reasoning).toBe("step one")
  expect(parts).toEqual(original)
  parts.length = 0
  expect(evidence.parts).toHaveLength(original.length)
  original.forEach((part, index) => expect(evidence.parts[index]).toBe(part))
  expect(end.metadata).toEqual({ provider: { encryptedContent: "opaque", extra: [1, 2] } })
})

test("responseEvidence merges response fields and replaces colliding provider records as a whole", () => {
  const first: Record<"provider" | "other", Record<string, boolean>> = { provider: { old: true }, other: { retained: true } }
  const last: Record<"provider", Record<string, boolean>> = { provider: { current: true } }
  const evidence = responseEvidence([
    Response.makePart("response-metadata", { id: "first", modelId: "model", metadata: first }),
    Response.makePart("response-metadata", { id: "last", metadata: last })
  ])
  expect(evidence.response).toEqual({ id: "last", modelId: "model", metadata: { provider: last.provider, other: first.other } })
})

test("responseEvidence takes the last finish and its reported tokens independently of readable reasoning", () => {
  const usage = Response.Usage.make({
    inputTokens: { total: 8, cacheRead: 8, cacheWrite: 0 },
    outputTokens: { total: 17, reasoning: 17, text: 0 }
  })
  const evidence = responseEvidence([
    Response.makePart("finish", { reason: "length", usage: Response.Usage.make({ inputTokens: {}, outputTokens: {} }) }),
    Response.makePart("finish", { reason: "stop", usage })
  ])
  expect(evidence.finish?.reason).toBe("stop")
  expect(evidence.usage).toBe(usage)
  expect(evidence.usage?.inputTokens).toMatchObject({ cacheRead: 8, cacheWrite: 0 })
  expect(evidence.usage?.outputTokens).toMatchObject({ reasoning: 17, text: 0 })
  expect(evidence).not.toHaveProperty("reasoning")
})

test("responseEvidence omits missing evidence and empty deltas on incomplete responses", () => {
  expect(responseEvidence([])).toStrictEqual({ parts: [] })
  const parts = [
    Response.makePart("text-delta", { id: "t", delta: "" }),
    Response.makePart("reasoning-delta", { id: "r", delta: "" })
  ]
  expect(responseEvidence(parts)).toStrictEqual({ parts })
  parts.push(Response.makePart("reasoning-delta", { id: "r", delta: "partial" }))
  expect(responseEvidence(parts)).toStrictEqual({ parts, reasoning: "partial" })
})
