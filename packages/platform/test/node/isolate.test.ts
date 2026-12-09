import { describe, expect, test } from "bun:test"
import { nodeCommand } from "../fixtures/runtime"

interface CaseOutcome {
  readonly outcome: { readonly result?: unknown; readonly error?: string; readonly logs?: readonly string[] }
  readonly seen?: readonly number[]
}

// outcomes runs every guest case in a Node host process, since nodeSandboxSpawner forks over Node IPC that Bun's child_process does not provide.
const outcomes = async (): Promise<Record<string, CaseOutcome>> => {
  const child = Bun.spawn([...nodeCommand(new URL("../fixtures/isolate/node-process.ts", import.meta.url))], { stdout: "pipe", stderr: "pipe" })
  const [stdout, stderr, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited])
  if (code !== 0) throw new Error(`Node isolate fixture exited with ${code}: ${stderr}`)
  return Object.fromEntries(stdout.trim().split("\n").map(line => {
    const { name, ...rest } = JSON.parse(line) as CaseOutcome & { readonly name: string }
    return [name, rest]
  }))
}

describe("the Node process sandbox", () => {
  test("runs guest code on Node and contains exits, signals, and runaway loops", async () => {
    const results = await outcomes()

    expect(results["runtime"]!.outcome).toMatchObject({ logs: ["inside"], result: { now: 1_786_900_000_000, bun: "undefined" } })
    expect(results["ordinals"]).toMatchObject({ outcome: { result: ["a", "b"] }, seen: [0, 1] })
    expect(results["exit"]!.outcome.error).toContain("sandbox process exited with code 23")
    expect(results["signal"]!.outcome.error).toContain("sandbox process exited with code 137")
    expect(results["loop"]!.outcome.error).toContain("250 ms execution-segment limit")
    expect(results["alive"]!.outcome.result).toBe("host alive")
  }, 30_000)
})
