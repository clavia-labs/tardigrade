import { env } from "cloudflare:workers"
import { SELF, runInDurableObject } from "cloudflare:test"
import { expect, test } from "vitest"
import { observeRecord } from "@clavia/tardigrade-core"
import { cloudflareThreadName } from "../../src/cloudflare"
import { CHECKPOINT_E2E_ACTOR } from "../fixtures/atoms/checkpoint-actor"
import { methodClient } from "../fixtures/method-client"
import { exportMaxRetries, type ExportSinkDO, type ExportThreadDO } from "../fixtures/workerd/exporter.worker"

const bindings = env as unknown as {
  EXPORT_THREADS: DurableObjectNamespace<ExportThreadDO>
  EXPORT_SINKS: DurableObjectNamespace<ExportSinkDO>
}

const fixture = (instance: string) => {
  const thread = "main"
  const address = { actor: CHECKPOINT_E2E_ACTOR, instance, thread }
  const key = cloudflareThreadName(address)
  const runtime = bindings.EXPORT_THREADS.getByName(key)
  const sink = bindings.EXPORT_SINKS.getByName(key)
  const client = methodClient(request => SELF.fetch(request), instance, { url: "https://exporter.test" })
  return {
    address, runtime, sink,
    create: () => client.request("", { name: thread }),
    change: () => client.call(thread, "change", { id: "counter", amount: 42 }, "change"),
    cursor: () => runInDurableObject(runtime, (_object, state) =>
      state.storage.sql.exec<{ position: number }>("SELECT position FROM export_cursor").one().position),
    wake: () => runInDurableObject(runtime, (_object, state) => state.storage.get("tardie:scheduler:export")),
  }
}

test("a thread can commit while export awaits the sink and then drain in order", async () => {
  const thread = fixture("exporter-live")
  await thread.sink.hold()
  try {
    expect((await thread.create()).status).toBe(200)
    await expect.poll(() => thread.sink.attempts()).toEqual([0])
    expect(await thread.cursor()).toBe(0)
    expect(await thread.change()).toBeNull()
    expect(await thread.cursor()).toBe(0)
    expect(await thread.sink.batches()).toEqual([])
  } finally {
    await thread.sink.release()
  }

  const records = (await thread.runtime.records()).map(observeRecord)
  expect(records).toHaveLength(2)
  await expect.poll(() => thread.cursor()).toBe(records.length)
  await expect.poll(() => thread.wake()).toBeUndefined()
  expect(await thread.sink.attempts()).toEqual([0, 1])
  expect(await thread.sink.batches()).toEqual(records.map((record, from) => ({
    thread: thread.address, from, records: [record],
  })))
})

test("export retries from its saved cursor and pauses at the limit", async () => {
  const thread = fixture("exporter-pause")
  await thread.sink.failWrites()
  expect((await thread.create()).status).toBe(200)

  const attempts = Array.from({ length: 1 + exportMaxRetries }, () => 0)
  await expect.poll(() => thread.sink.attempts()).toEqual(attempts)
  await expect.poll(() => thread.wake()).toBeUndefined()
  expect(await thread.cursor()).toBe(0)
  expect(await thread.sink.batches()).toEqual([])

  expect(await thread.change()).toBeNull()
  expect(await thread.runtime.records()).toHaveLength(2)
  expect(await thread.wake()).toBeUndefined()
  expect(await thread.cursor()).toBe(0)
  expect(await thread.sink.attempts()).toEqual(attempts)
})
