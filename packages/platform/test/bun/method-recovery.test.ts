import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { expect, test } from "bun:test"
import { Context, Deferred, Effect, Layer, Schema } from "effect"
import { Rpc } from "effect/rpc"
import { act, Actor, effectAtom, effectKey } from "@clavia/tardigrade-core"
import { defineLibrary, Library, MethodExecution, tool } from "@clavia/tardigrade-libraries"
import { ToolReturned } from "@clavia/tardigrade-agent/contracts/events"
import { tools } from "@clavia/tardigrade-agent/atoms/tools"
import { ToolCatalog } from "@clavia/tardigrade-agent/actor/context"
import { toolActs } from "@clavia/tardigrade-agent/services/tools"
import { bunJournal } from "../../src/bun/index"
import { bunPromises } from "../../src/bun/promises"
import { completionState } from "../fixtures/completion-state"
import { createTestStore } from "../properties/runtime/store"

const withTempDb = async (work: (path: string) => Promise<void>) => {
  const dir = mkdtempSync(join(tmpdir(), "tardie-recovery-"))
  try { await work(join(dir, "journal.sqlite")) } finally { rmSync(dir, { recursive: true, force: true }) }
}

test("act.layer runs custom recover hook instead of implement on crash recovery", async () => {
  await withTempDb(async db => {
    const Charge = act({ name: "billing.charge", input: Schema.String, success: Schema.String, failure: Schema.String })
    const completion = completionState("billing.charge", Schema.String)
    const actor = Actor.make("billing", Effect.sync(() => {
      const request = Charge.request({ input: "order-1", onSettled: completion.onSettled })
      return { schema: completion.event, atom: effectAtom(get => {
        const view = get(completion.state)
        return { view, events: {}, acts: view.status === "pending" ? { charge: request } : {} }
      }) }
    }))

    const calls: string[] = []
    const started = Deferred.makeUnsafe<void>()
    const gate = Deferred.makeUnsafe<void>()

    const first = await Effect.runPromise(createTestStore({
      actor,
      journal: bunJournal({ filename: db, actor: "billing" }),
      actorContext: Context.pick(),
      services: () => Charge.layer(
        (input, { ref }) => Effect.gen(function* () {
          calls.push(`implement:${input}:${effectKey(ref)}`)
          yield* Deferred.succeed(started, undefined)
          yield* Deferred.await(gate)
          return "charged"
        }),
        { recover: (input, { ref }) => Effect.sync(() => { calls.push(`recover:${input}:${effectKey(ref)}`); return `verified:${input}` }) },
      ),
    }))
    await Effect.runPromise(Deferred.await(started))
    await Effect.runPromise(first.close)

    const second = await Effect.runPromise(createTestStore({
      actor,
      journal: bunJournal({ filename: db, actor: "billing" }),
      actorContext: Context.pick(),
      services: () => Charge.layer(
        (input, { ref }) => Effect.sync(() => { calls.push(`implement2:${input}:${effectKey(ref)}`); return "charged-again" }),
        { recover: (input, { ref }) => Effect.sync(() => { calls.push(`recover:${input}:${effectKey(ref)}`); return `verified:${input}` }) },
      ),
    }))
    try {
      await Effect.runPromise(second.wait)
      expect(second.getState().view).toEqual({ status: "fulfilled", value: "verified:order-1" })
      expect(calls).toHaveLength(2)
      expect(calls[0]!.startsWith("implement:order-1:")).toBe(true)
      expect(calls[1]!.startsWith("recover:order-1:")).toBe(true)
      expect(calls[0]!.slice("implement:order-1:".length)).toBe(calls[1]!.slice("recover:order-1:".length))
    } finally { await Effect.runPromise(second.close) }
  })
})

test("tool runs custom recover handler on crash recovery", async () => {
  await withTempDb(async db => {
    const calls: string[] = []
    const started = Deferred.makeUnsafe<void>()
    const gate = Deferred.makeUnsafe<void>()
    const charge = tool({
      name: "billing__charge",
      description: "Charge card",
      input: Schema.Struct({ orderId: Schema.String }),
      run: ({ orderId }) => Effect.gen(function* () {
        calls.push(`run:${orderId}`)
        yield* Deferred.succeed(started, undefined)
        yield* Deferred.await(gate)
        return { content: [{ type: "text", text: "charged" }] }
      }),
      recover: ({ orderId }) => Effect.sync(() => {
        calls.push(`recover:${orderId}`)
        return { content: [{ type: "text", text: `verified:${orderId}` }] }
      }),
    })
    const method = { ...charge, contentResult: true, invoke: (input: unknown, call: Parameters<typeof charge.execute>[1]) => charge.execute(input, call).pipe(Effect.map(result => result.type === "value" ? result.value : null)) }
    const implementation = { library: { name: "billing", description: "", specs: [{ ...charge.spec, method: "charge" }] }, methods: [method] }
    const actor = Actor.make("tool-recover", Effect.map(tools(), atom => ({ atom })))
    const open = () => createTestStore({
      actor,
      journal: bunJournal({ filename: db, actor: "tool-recover" }),
      actorContext: Context.pick(ToolCatalog),
      services: () => toolActs([implementation]),
    })

    const first = await Effect.runPromise(open())
    await Effect.runPromise(first.send([{ type: "ModelReturned", purpose: "inference", callId: "m1", text: "", toolCalls: [{ callId: "c1", providerId: "p1", name: "billing__charge", input: { orderId: "ord-9" } }] }]))
    await Effect.runPromise(Deferred.await(started))
    await Effect.runPromise(first.close)

    const second = await Effect.runPromise(open())
    try {
      await Effect.runPromise(Effect.gen(function* () {
        while (!second.snapshot().events.some(Schema.is(ToolReturned))) yield* Effect.sleep(5)
        yield* second.wait
      }).pipe(Effect.timeout(2_000)))
      expect(calls).toEqual(["run:ord-9", "recover:ord-9"])
      const returned = second.snapshot().events.find(Schema.is(ToolReturned))
      expect(returned?.error).toBeNull()
      expect(JSON.stringify(returned)).toContain("verified:ord-9")
    } finally { await Effect.runPromise(second.close) }
  })
})

for (const execution of ["foreground", "background"] as const) {
  test(`Library.make recover handler prevents re-execution on ${execution} crash recovery`, async () => {
    await withTempDb(async db => {
      const markers = Library.make(
        "markers",
        Rpc.make("write_marker", { payload: Schema.Struct({ line: Schema.String }), success: Schema.String, error: Schema.String })
          .annotate(MethodExecution, execution),
      )
      let executions = 0
      const started = Deferred.makeUnsafe<void>()
      const gate = Deferred.makeUnsafe<void>()
      const markersLayer = Layer.succeed(markers, {
        write_marker: markers.recover("write_marker", {
          run: () => Effect.gen(function* () {
            executions++
            yield* Deferred.succeed(started, undefined)
            yield* Deferred.await(gate)
            return "written"
          }),
          recover: ({ line }) => Effect.fail(`Interrupted while writing ${line}; verify state before retrying.`),
        }),
      })
      const actor = Actor.make(`markers-${execution}`, Effect.map(tools(), atom => ({ atom })))
      const open = () => createTestStore({
        actor,
        journal: bunJournal({ filename: db, actor: `markers-${execution}` }),
        actorContext: Context.pick(ToolCatalog),
        services: runtime => Layer.merge(toolActs([markers]).pipe(Layer.provide(markersLayer)), bunPromises(runtime, {
          poll: () => Effect.succeed({ status: "pending" as const }),
          deliver: settlement => runtime.send([settlement]),
        })),
      })

      const first = await Effect.runPromise(open())
      await Effect.runPromise(first.send([{ type: "ModelReturned", purpose: "inference", callId: "m1", text: "", toolCalls: [{ callId: "c1", providerId: "p1", name: "markers__write_marker", input: { line: "x" } }] }]))
      await Effect.runPromise(Deferred.await(started))
      await Effect.runPromise(first.close)

      const second = await Effect.runPromise(open())
      try {
        await Effect.runPromise(Effect.gen(function* () {
          while (execution === "background"
            ? !second.snapshot().events.some(event => "type" in event && event.type === "PromiseSettled")
            : !second.snapshot().events.some(Schema.is(ToolReturned))) {
            yield* Effect.sleep(5)
          }
          yield* second.wait
        }).pipe(Effect.timeout(2_000)))
        expect(executions).toBe(1)
        if (execution === "background") {
          const settled = second.snapshot().events.find(event => "type" in event && event.type === "PromiseSettled")
          expect(JSON.stringify(settled)).toContain("Interrupted while writing x")
        } else {
          const returned = second.snapshot().events.find(Schema.is(ToolReturned))
          expect(returned?.error).toContain("Interrupted while writing x")
        }
      } finally { await Effect.runPromise(second.close) }
    })
  })
}

test("defineLibrary.implement runs custom recover handler on crash recovery", async () => {
  await withTempDb(async db => {
    const rpc = Rpc.make("write_marker", { payload: Schema.Struct({ line: Schema.String }), success: Schema.String, error: Schema.String })
    let executions = 0
    const started = Deferred.makeUnsafe<void>()
    const gate = Deferred.makeUnsafe<void>()
    const library = defineLibrary({ name: "markers", description: "", methods: [rpc] }).implement(
      {
        write_marker: () => Effect.gen(function* () {
          executions++
          yield* Deferred.succeed(started, undefined)
          yield* Deferred.await(gate)
          return "written"
        }),
      },
      { recover: { write_marker: ({ line }) => Effect.fail(`Interrupted while writing ${line}`) } },
    )
    const actor = Actor.make("markers-legacy", Effect.map(tools(), atom => ({ atom })))
    const open = () => createTestStore({
      actor,
      journal: bunJournal({ filename: db, actor: "markers-legacy" }),
      actorContext: Context.pick(ToolCatalog),
      services: () => toolActs([library]),
    })

    const first = await Effect.runPromise(open())
    await Effect.runPromise(first.send([{ type: "ModelReturned", purpose: "inference", callId: "m1", text: "", toolCalls: [{ callId: "c1", providerId: "p1", name: "markers__write_marker", input: { line: "z" } }] }]))
    await Effect.runPromise(Deferred.await(started))
    await Effect.runPromise(first.close)

    const second = await Effect.runPromise(open())
    try {
      await Effect.runPromise(Effect.gen(function* () {
        while (!second.snapshot().events.some(Schema.is(ToolReturned))) yield* Effect.sleep(5)
        yield* second.wait
      }).pipe(Effect.timeout(2_000)))
      expect(executions).toBe(1)
      const returned = second.snapshot().events.find(Schema.is(ToolReturned))
      expect(returned?.error).toContain("Interrupted while writing z")
    } finally { await Effect.runPromise(second.close) }
  })
})
