import { createRequire } from "node:module"
import { join } from "node:path"
import { Effect } from "effect"

const require = createRequire(join(process.cwd(), "package.json"))
const load = (path: string): Promise<Record<string, unknown>> => import(require.resolve(path))
const core = await load("tardie/core")
const agent = await load("tardie/agent")
const services = await load("tardie/agent/services")
const libraries = await load("tardie/libraries")
const legacy = await load("tardie/deprecated")
const cloudflareRetry = await load("tardie/platform/cloudflare/retry")
for (const name of ["retryCloudflareOperation", "makeRetryingRpc", "classifyDurableObjectRpcError", "DurableObjectRpcError"]) {
  if (typeof cloudflareRetry[name] !== "function") throw new Error(`Missing public Cloudflare retry API ${name}`)
}
const boxd = await load("tardie/platform/boxd")
for (const name of ["boxdWorkspace", "boxdWorkspaceName"]) {
  if (typeof boxd[name] !== "function") throw new Error(`Missing public boxd API ${name}`)
}
for (const [scope, name] of [[core, "defineActor"], [core, "createEventLog"], [core, "initialiseState"], [libraries, "defineLibrary"], [legacy, "actor"]] as const) {
  if (typeof scope[name] !== "function") throw new Error(`Missing public API ${name}`)
}
const Actor = core.Actor
if (typeof Actor !== "object" || Actor === null || !("make" in Actor) || typeof Actor.make !== "function") throw new Error("Missing public Actor.make API")
if (core.defineActor !== Actor.make) throw new Error("Actor constructor alias differs from Actor.make")
if (!("messages" in agent) || "conversation" in agent) throw new Error("Agent message projection exports failed")
if (typeof agent.createActor !== "object") throw new Error("Missing agent actor definition")
if (Object.keys(services).length === 0) throw new Error("Agent services entrypoint is empty")
const bun = await load("tardie/platform/bun")
const journal = (bun.bunJournal as typeof import("../packages/platform/src/bun").bunJournal)({ filename: ":memory:", actor: "packed-recall" })
try {
  journal.append(0, [{ event: { type: "PackedRecall" } }])
  if (!journal.query) throw new Error("Missing packed log query engine")
  const result = await Effect.runPromise(journal.query({ sql: "SELECT type FROM events WHERE position=0", from: 0, to: 1, limit: 1 }))
  if (JSON.stringify(result.rows) !== '[["PackedRecall"]]') throw new Error("Packed SQLite WASM assets failed")
} finally { await Effect.runPromise(journal.close) }
await load("tardie/deprecated/bun")
await load("tardie/deprecated/client")
await load("tardie/model")
const modelTesting = await load("tardie/model/testing")
if (typeof modelTesting.testModelLayer !== "function") throw new Error("Missing public testModelLayer API")
await load("tardie/code")
await load("tardie/experimental")
for (const path of ["tardie", "tardie/core/atoms/atom", "tardie/agent/atoms", "tardie/deprecated/core/component/runtime", "tardie/deprecated/core/component/composition/parent"]) {
  let blocked = false
  try { require.resolve(path) } catch { blocked = true }
  if (!blocked) throw new Error(`${path} is publicly importable`)
}
console.log("Public package imports and private boundaries passed")
