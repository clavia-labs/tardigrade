import { Layer } from "effect"
import { expect, test } from "vitest"
import { host, DEFAULT_METHOD_HTTP_INSTANCE, type CloudflareObjectBindings } from "../../src/cloudflare"
import { resolveCloudflareBindings } from "../../src/cloudflare/objects"
import { checkpointActor } from "../fixtures/atoms/checkpoint-actor"

const fakeStub = (label: string) => ({
  allocate: () => Promise.reject(new Error("unused")),
  lookup: () => Promise.reject(new Error("unused")),
  provision: () => Promise.reject(new Error("unused")),
  receive: () => Promise.reject(new Error("unused")),
  fetch: (request: Request) => Promise.resolve(Response.json({ label, url: request.url })),
})

const fakeBindings = (tag: string, calls: string[]): CloudflareObjectBindings => ({
  ACTORS: {
    getByName: name => {
      calls.push(`${tag}:ACTORS:${name}`)
      return fakeStub(`${tag}:${name}`)
    },
  },
  THREADS: {
    getByName: name => {
      calls.push(`${tag}:THREADS:${name}`)
      return fakeStub(`${tag}:${name}`)
    },
  },
})

test("resolveCloudflareBindings uses default env bindings and rejects missing namespaces", () => {
  const calls: string[] = []
  const env = fakeBindings("default", calls)
  expect(resolveCloudflareBindings(undefined, env, "main")).toBe(env)
  expect(() => resolveCloudflareBindings(undefined, {}, "main")).toThrow("Cloudflare host requires ACTORS and THREADS bindings or a bindings resolver")
})

test("host routes fetch through custom per-instance bindings resolver", async () => {
  const calls: string[] = []
  interface Env {
    readonly CUSTOM_ACTORS: CloudflareObjectBindings["ACTORS"] & { readonly jurisdiction: (name: string) => CloudflareObjectBindings["ACTORS"] }
    readonly CUSTOM_THREADS: CloudflareObjectBindings["THREADS"] & { readonly jurisdiction: (name: string) => CloudflareObjectBindings["THREADS"] }
    readonly DO_JURISDICTION?: string
  }
  const base = fakeBindings("default", calls)
  const eu = fakeBindings("eu", calls)
  const makeEnv = (jurisdiction?: string): Env => ({
    CUSTOM_ACTORS: { ...base.ACTORS, jurisdiction: name => (name === "eu" ? eu.ACTORS : base.ACTORS) },
    CUSTOM_THREADS: { ...base.THREADS, jurisdiction: name => (name === "eu" ? eu.THREADS : base.THREADS) },
    ...(jurisdiction === undefined ? {} : { DO_JURISDICTION: jurisdiction }),
  })
  const worker = host(checkpointActor("regular"), {
    layer: Layer.empty,
    bindings: (env: Env, instance: string) => {
      const region = env.DO_JURISDICTION ?? (instance.startsWith("eu-") ? "eu" : undefined)
      return region === undefined
        ? { ACTORS: env.CUSTOM_ACTORS, THREADS: env.CUSTOM_THREADS }
        : { ACTORS: env.CUSTOM_ACTORS.jurisdiction(region), THREADS: env.CUSTOM_THREADS.jurisdiction(region) }
    },
  })

  const euResponse = await worker.fetch(new Request("https://example.test/v1/actors/eu-tenant%201/threads"), makeEnv())
  expect(await euResponse.json()).toEqual({ label: "eu:eu-tenant 1", url: "https://example.test/v1/actors/eu-tenant%201/threads" })

  const defaultResponse = await worker.fetch(new Request("https://example.test/healthz"), makeEnv())
  expect(await defaultResponse.json()).toEqual({ label: `default:${DEFAULT_METHOD_HTTP_INSTANCE}`, url: "https://example.test/healthz" })

  const envPinnedResponse = await worker.fetch(new Request("https://example.test/v1/actors/us-tenant/threads"), makeEnv("eu"))
  expect(await envPinnedResponse.json()).toEqual({ label: "eu:us-tenant", url: "https://example.test/v1/actors/us-tenant/threads" })

  expect(calls).toEqual([
    "eu:ACTORS:eu-tenant 1",
    `default:ACTORS:${DEFAULT_METHOD_HTTP_INSTANCE}`,
    "eu:ACTORS:us-tenant",
  ])
})
