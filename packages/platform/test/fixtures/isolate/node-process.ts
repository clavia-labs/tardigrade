import { Effect } from "effect"
import { sandboxServiceFor } from "@clavia/tardigrade-bun/sandbox"
import { sandboxReturned } from "@clavia/tardigrade-code/sandbox/service"
import { nodeSandboxSpawner } from "../../../src/node/isolate"

if ("Bun" in globalThis) throw new Error("Node fixture started on Bun")

// NODE_ISOLATE_CASES are the guest bodies the Node isolate test runs; the host prints each outcome as one JSON line keyed by case name.
const NODE_ISOLATE_CASES = {
  runtime: 'console.log("inside"); return { now: Date.now(), bun: await (async function () {}).constructor("return typeof Bun")() }',
  ordinals: "return Promise.all([tools.echo('a'), tools.echo('b')])",
  exit: 'return await (async function () {}).constructor("process.exit(23)")()',
  signal: 'return await (async function () {}).constructor("process.kill(process.pid, \\"SIGKILL\\")")()',
  loop: "while (true) {}",
  alive: 'return "host alive"'
} as const

const seen: number[] = []
const service = sandboxServiceFor(nodeSandboxSpawner(), { segmentTimeoutMs: 250 })
const bindings = { tools: { echo: async (value: unknown, ordinal: number) => { seen.push(ordinal); return sandboxReturned(value) } } }
for (const [name, code] of Object.entries(NODE_ISOLATE_CASES)) {
  const outcome = await Effect.runPromise(service.run(code, bindings, { at: 1_786_900_000_000, seed: "e1" }))
  process.stdout.write(`${JSON.stringify({ name, outcome, ...(name === "ordinals" ? { seen } : {}) })}\n`)
}
