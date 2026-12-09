import { expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { Deferred, Effect, Layer, Schema } from "effect"
import { Prompt } from "effect/ai"
import { Rpc } from "effect/rpc"
import { Agent } from "@clavia/tardigrade-agent"
import { act, Actor, actorMethod, durableAtom, effectAtom, effectKey, event } from "@clavia/tardigrade-core"
import { Library, MethodExecution } from "@clavia/tardigrade-libraries"
import { host } from "../../src/bun"
import { contentModelServices } from "../fixtures/agent"
import { completionState } from "../fixtures/completion-state"

const withTempStorage = async (work: (storage: string) => Promise<void>) => {
  const storage = await mkdtemp(join(tmpdir(), "tardie-recovery-e2e-"))
  try { await work(storage) } finally { await rm(storage, { recursive: true, force: true }) }
}

const waitForResult = async <Result extends { readonly status: string }>(read: () => Promise<Result>): Promise<Result> => {
  const deadline = Date.now() + 5_000
  while (Date.now() < deadline) {
    const result = await read()
    if (result.status !== "pending") return result
    await Bun.sleep(10)
  }
  return read()
}

test("Library.make recover settles an interrupted foreground tool call end-to-end without re-running it", async () => {
  await withTempStorage(async storage => {
    const billing = Library.make(
      "billing",
      Rpc.make("charge", { payload: Schema.Struct({ orderId: Schema.String }), success: Schema.String, error: Schema.String }),
    )
    const calls: string[] = []
    const toolResults: Prompt.ToolResultPart[] = []
    let modelCalls = 0
    const started = Deferred.makeUnsafe<void>()
    const gate = Deferred.makeUnsafe<void>()

    const billingLayer = Layer.succeed(billing, {
      charge: billing.recover("charge", {
        run: ({ orderId }) => Effect.gen(function* () {
          calls.push(`run:${orderId}`)
          yield* Deferred.succeed(started, undefined)
          yield* Deferred.await(gate)
          return `charged:${orderId}`
        }),
        recover: ({ orderId }) => Effect.gen(function* () {
          calls.push(`recover:${orderId}`)
          return yield* Effect.fail(`Charge for ${orderId} was interrupted; verify status before retrying.`)
        }),
      }),
    })

    const model = contentModelServices(() => {}, {
      toolCalls: prompt => {
        modelCalls++
        const results = prompt.content.flatMap(message => message.role === "tool" ? message.content.filter(part => part.type === "tool-result") : [])
        if (!results.length) return [{ id: "call-1", name: "billing__charge", params: { orderId: "order-1" } }]
        toolResults.push(results.at(-1)!)
        return []
      },
    })

    const assistant = Actor.make("billing-agent-fg", Effect.gen(function* () {
      const tools = yield* Agent.tools([billing])
      const context = yield* Agent.compact(Agent.messages)
      return yield* Agent.make({ system: "Charge orders.", tools, context })
    }))

    const first = await Effect.runPromise(host(assistant, { storage, layer: Layer.merge(model, billingLayer) }))
    const thread = await Effect.runPromise(first.allocateRootThread({ instance: "main", name: "t1" }))
    const pendingInvoke = Effect.runPromise(thread.invoke("message", { text: "Charge order-1" }, { id: "req-1" })).catch(() => undefined)
    await Effect.runPromise(Deferred.await(started))
    await Effect.runPromise(first.close)
    await pendingInvoke

    const second = await Effect.runPromise(host(assistant, { storage, layer: Layer.merge(model, billingLayer) }))
    try {
      const reopened = await Effect.runPromise(second.getThread({ instance: "main", thread: "t1" }))
      expect(reopened).toBeDefined()
      const reply = await waitForResult(() => Effect.runPromise(reopened!.result("message", "req-1")))
      expect(reply).toEqual({ status: "completed", output: { text: "ok" } })
      expect(calls).toEqual(["run:order-1", "recover:order-1"])
      expect(modelCalls).toBe(2)
      expect(toolResults).toHaveLength(1)
      expect(toolResults[0]!.isFailure).toBe(true)
      expect(String(toolResults[0]!.result)).toContain("Charge for order-1 was interrupted")
    } finally { await Effect.runPromise(second.close) }
  })
})

test("Library.make recover can verify external state and complete a background tool call end-to-end", async () => {
  await withTempStorage(async storage => {
    const billing = Library.make(
      "billing",
      Rpc.make("charge", { payload: Schema.Struct({ orderId: Schema.String }), success: Schema.String, error: Schema.String })
        .annotate(MethodExecution, "background"),
    )
    const calls: string[] = []
    const toolResults: Prompt.ToolResultPart[] = []
    const started = Deferred.makeUnsafe<void>()
    const gate = Deferred.makeUnsafe<void>()

    const billingLayer = Layer.succeed(billing, {
      charge: billing.recover("charge", {
        run: ({ orderId }) => Effect.gen(function* () {
          calls.push(`run:${orderId}`)
          yield* Deferred.succeed(started, undefined)
          yield* Deferred.await(gate)
          return `charged:${orderId}`
        }),
        recover: ({ orderId }) => Effect.sync(() => {
          calls.push(`recover:${orderId}`)
          return `verified:${orderId}`
        }),
      }),
    })

    const model = contentModelServices(() => {}, {
      toolCalls: prompt => {
        const results = prompt.content.flatMap(message => message.role === "tool" ? message.content.filter(part => part.type === "tool-result") : [])
        if (!results.length) return [{ id: "call-1", name: "billing__charge", params: { orderId: "order-2" } }]
        toolResults.push(results.at(-1)!)
        return []
      },
    })

    const assistant = Actor.make("billing-agent-bg", Effect.gen(function* () {
      const tools = yield* Agent.tools([billing])
      const context = yield* Agent.compact(Agent.messages)
      return yield* Agent.make({ system: "Charge orders.", tools, context })
    }))

    const first = await Effect.runPromise(host(assistant, { storage, layer: Layer.merge(model, billingLayer) }))
    const thread = await Effect.runPromise(first.allocateRootThread({ instance: "main", name: "t1" }))
    const pendingInvoke = Effect.runPromise(thread.invoke("message", { text: "Charge order-2" }, { id: "req-1" })).catch(() => undefined)
    await Effect.runPromise(Deferred.await(started))
    await Effect.runPromise(first.close)
    await pendingInvoke

    const second = await Effect.runPromise(host(assistant, { storage, layer: Layer.merge(model, billingLayer) }))
    try {
      const reopened = await Effect.runPromise(second.getThread({ instance: "main", thread: "t1" }))
      expect(reopened).toBeDefined()
      const reply = await waitForResult(() => Effect.runPromise(reopened!.result("message", "req-1")))
      expect(reply).toEqual({ status: "completed", output: { text: "ok" } })
      const deadline = Date.now() + 5_000
      let records = await Effect.runPromise(reopened!.records())
      const isToolSettled = (record: (typeof records)[number]) => record.event.type === "PromiseSettled" && record.event.ref.act === "agent.tool.execute"
      while (!records.some(isToolSettled) && Date.now() < deadline) {
        await Bun.sleep(10)
        records = await Effect.runPromise(reopened!.records())
      }
      expect(calls).toEqual(["run:order-2", "recover:order-2"])
      expect(toolResults).toHaveLength(1)
      const settled = records.find(isToolSettled)
      expect(JSON.stringify(settled)).toContain("verified:order-2")
    } finally { await Effect.runPromise(second.close) }
  })
})

test("act.layer recover hook runs with the original EffectRef on Bun host crash recovery", async () => {
  await withTempStorage(async storage => {
    const Charge = act({ name: "billing.charge", input: Schema.String, success: Schema.String, failure: Schema.String })
    const completion = completionState("billing.charge", Schema.String)
    const ChargeRequested = event({ type: "ChargeRequested", orderId: Schema.String })
    const Event = Schema.Union([ChargeRequested, completion.event])

    const actor = Actor.make("billing-act", Effect.sync(() => {
      const orderState = durableAtom({
        name: "billing.order",
        input: ChargeRequested,
        schema: Schema.NullOr(Schema.String),
        initial: null,
        reduce: (_, item) => item.orderId,
      })
      return {
        schema: Event,
        methods: {
          charge: actorMethod({
            inputSchema: Schema.Struct({ orderId: Schema.String }),
            outputSchema: Schema.String,
            onReceive: ChargeRequested.from((input: { readonly orderId: string }) => input),
            result: (input, get) => {
              const outcome = get(completion.state)
              return outcome.status === "fulfilled" && get(orderState) === input.orderId
                ? { status: "completed", output: outcome.value }
                : undefined
            },
          }),
        },
        atom: effectAtom(get => {
          const orderId = get(orderState)
          const outcome = get(completion.state)
          return {
            view: outcome,
            events: {},
            acts: orderId && outcome.status === "pending"
              ? { charge: Charge.request({ input: orderId, onSettled: completion.onSettled }) }
              : {},
          }
        }),
      }
    }))

    const calls: string[] = []
    const started = Deferred.makeUnsafe<void>()
    const gate = Deferred.makeUnsafe<void>()

    const makeLayer = () => Charge.layer(
      (input, { ref }) => Effect.gen(function* () {
        calls.push(`implement:${input}:${effectKey(ref)}`)
        yield* Deferred.succeed(started, undefined)
        yield* Deferred.await(gate)
        return `charged:${input}`
      }),
      {
        recover: (input, { ref }) => Effect.sync(() => {
          calls.push(`recover:${input}:${effectKey(ref)}`)
          return `verified:${input}`
        }),
      },
    )

    const first = await Effect.runPromise(host(actor, { storage, layer: makeLayer() }))
    const thread = await Effect.runPromise(first.allocateRootThread({ instance: "main", name: "t1" }))
    const pendingInvoke = Effect.runPromise(thread.invoke("charge", { orderId: "order-3" }, { id: "req-1" })).catch(() => undefined)
    await Effect.runPromise(Deferred.await(started))
    await Effect.runPromise(first.close)
    await pendingInvoke

    const second = await Effect.runPromise(host(actor, { storage, layer: makeLayer() }))
    try {
      const reopened = await Effect.runPromise(second.getThread({ instance: "main", thread: "t1" }))
      expect(reopened).toBeDefined()
      const result = await waitForResult(() => Effect.runPromise(reopened!.result("charge", "req-1")))
      expect(result).toEqual({ status: "completed", output: "verified:order-3" })
      expect(calls).toHaveLength(2)
      expect(calls[0]!.startsWith("implement:order-3:")).toBe(true)
      expect(calls[1]!.startsWith("recover:order-3:")).toBe(true)
      expect(calls[0]!.slice("implement:order-3:".length)).toBe(calls[1]!.slice("recover:order-3:".length))
    } finally { await Effect.runPromise(second.close) }
  })
})
