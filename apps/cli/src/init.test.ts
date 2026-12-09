import { afterEach, describe, expect, test } from "bun:test"
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { join } from "node:path"

import { buildActor } from "./build"
import { CELLD_PROJECT_CONFIG_PATH } from "./celld"
import { CLOUDFLARE_MODEL_CATALOG_MIGRATION } from "@clavia/tardigrade-cloudflare/catalog-migration"
import { DEFAULT_ACTOR_ENTRY, DEFAULT_INIT_ACTOR_NAME, DEFAULT_MODEL_LOCK, DEFAULT_PACKAGE_MANIFEST, DEFAULT_SERVER_ENTRY, DEFAULT_WORKER_ENTRY, defaultInitDirectory, initActor, NODE_TYPESCRIPT_LOADER, initSummary, terminalColorsEnabled } from "./init"

let root = ""
afterEach(async () => {
  if (root.length > 0) await rm(root, { recursive: true, force: true })
})

const temporaryRoot = async (): Promise<string> => {
  const fixtures = new URL("../../../.cache/cli-tests/", import.meta.url).pathname
  await mkdir(fixtures, { recursive: true })
  root = await mkdtemp(join(fixtures, "init-"))
  return root
}

describe("initActor", () => {
  test("uses a visible quickstart name", () => {
    expect(DEFAULT_INIT_ACTOR_NAME).toBe("my-agent")
  })

  test("creates a buildable named quickstart", async () => {
    const cwd = await temporaryRoot()
    const initialized = await initActor("reviewer", { cwd, now: new Date("2026-08-24T00:00:00Z"), packageVersion: "0.7.1-test", modelProvider: "openrouter" })
    const source = await readFile(initialized.entry, "utf8")
    const manifestSource = await readFile(initialized.manifest, "utf8")
    const manifest = JSON.parse(manifestSource) as Record<string, unknown>
    const celldManifest = JSON.parse(await readFile(initialized.celldManifest, "utf8")) as Record<string, unknown>
    const packageManifest = JSON.parse(await readFile(initialized.packageManifest, "utf8")) as Record<string, unknown>
    const modelLock = JSON.parse(await readFile(initialized.modelLock, "utf8")) as Record<string, unknown>
    await symlink(new URL("../../../node_modules", import.meta.url).pathname, join(initialized.directory, "node_modules"), "dir")
    const built = await buildActor(initialized.entry, { cwd: initialized.directory, out: "output" })

    expect(defaultInitDirectory("reviewer")).toBe("reviewer")
    expect(initialized.entry).toBe(join(cwd, "reviewer", DEFAULT_ACTOR_ENTRY))
    expect(initialized.server).toBe(join(cwd, "reviewer", DEFAULT_SERVER_ENTRY))
    expect(initialized.worker).toBe(join(cwd, "reviewer", DEFAULT_WORKER_ENTRY))
    expect(initialized.celldManifest).toBe(join(cwd, "reviewer", CELLD_PROJECT_CONFIG_PATH))
    expect(initialized.packageManifest).toBe(join(cwd, "reviewer", DEFAULT_PACKAGE_MANIFEST))
    expect(initialized.modelLock).toBe(join(cwd, "reviewer", DEFAULT_MODEL_LOCK))
    expect(initialized.catalogMigration).toBeUndefined()
    expect(source).toContain('const actorName = "reviewer"')
    expect(source).toContain("Actor.make(actorName, Effect.sync")
    expect(await readFile(join(initialized.directory, "SKILL.md"), "utf8")).toContain("tdg call increment null")
    await expect(readFile(join(initialized.directory, "services.ts"), "utf8")).rejects.toThrow()
    expect(manifest).toMatchObject({
      name: "reviewer",
      main: "worker.ts",
      compatibility_date: "2026-08-24",
      durable_objects: { bindings: [
        { name: "ACTORS", class_name: "ActorDO" },
        { name: "THREADS", class_name: "ThreadDO" }
      ] },
      migrations: [{ tag: "v1", new_sqlite_classes: ["ActorDO", "ThreadDO"] }]
    })
    expect(manifest["d1_databases"]).toBeUndefined()
    expect(Object.keys(celldManifest).sort()).toEqual([
      "$schema",
      "compatibility_date",
      "compatibility_flags",
      "durable_objects",
      "main",
      "migrations",
      "name",
      "vars"
    ])
    expect((celldManifest["vars"] as Record<string, string>)["TARDIGRADE_CONFIG"]).toBe("{}")
    expect((celldManifest["vars"] as Record<string, string>)["TARDIGRADE_SANDBOX_TRANSPORT"]).toBe("replay")
    expect((celldManifest["vars"] as Record<string, string>)["TARDIGRADE_BACKGROUND_TASK_OWNER"]).toBe("request")
    expect(packageManifest).toMatchObject({
      private: true,
      type: "module",
      scripts: {
        dev: "bun --watch server.ts",
        "dev:cloudflare": "bunx wrangler dev",
        "deploy:cloudflare": "bunx wrangler deploy",
        "deploy:celld": "celld deploy --config celld.jsonc"
      },
      dependencies: {
        "@effect/platform-bun": expect.any(String),
        effect: expect.any(String),
        tardie: "0.7.1-test"
      },
      overrides: {
        "@effect/platform-node-shared": expect.any(String),
        effect: expect.any(String)
      }
    })
    expect(modelLock).toMatchObject({ schema: 2, providers: {}, models: [] })
    expect(built.manifest.name).toBe("reviewer")
  })

  test("requires ownership of a new target", async () => {
    const cwd = await temporaryRoot()
    const directory = join(cwd, "reviewer")
    const held = join(directory, "wrangler.jsonc")
    await mkdir(directory)
    await writeFile(held, "keep me", "utf8")

    await expect(initActor("reviewer", { cwd })).rejects.toThrow("target already exists")
    expect(await readFile(held, "utf8")).toBe("keep me")
  })

  test("writes into a stated directory", async () => {
    const cwd = await temporaryRoot()
    const initialized = await initActor("reviewer", { cwd, directory: "actors/custom" })

    expect(initialized.entry).toBe(join(cwd, "actors", "custom", DEFAULT_ACTOR_ENTRY))
  })

  test("writes the stated actor template", async () => {
    const cwd = await temporaryRoot()
    const initialized = await initActor("reviewer", { cwd, template: "rlm" })

    expect(await readFile(initialized.entry, "utf8")).toContain("codeMode([")
    expect(await readFile(initialized.catalogMigration!, "utf8")).toBe(CLOUDFLARE_MODEL_CATALOG_MIGRATION)
  })

  test("creates a Node quickstart that serves the counter on Node", async () => {
    const cwd = await temporaryRoot()
    const initialized = await initActor("reviewer", { cwd, runtime: "node", packageVersion: "0.7.1-test" })
    const packageManifest = JSON.parse(await readFile(initialized.packageManifest, "utf8")) as { scripts: Record<string, string>; dependencies: Record<string, string>; devDependencies: Record<string, string> }
    expect(initialized.runtime).toBe("node")
    expect(await readFile(initialized.server, "utf8")).toContain('from "tardie/platform/node"')
    expect(packageManifest.scripts["dev"]).toBe("node --import tsx --watch server.ts")
    expect(packageManifest.dependencies["@effect/platform-bun"]).toBeUndefined()
    expect(packageManifest.devDependencies).toEqual({ tsx: NODE_TYPESCRIPT_LOADER.version })

    await symlink(new URL("../../../node_modules", import.meta.url).pathname, join(initialized.directory, "node_modules"), "dir")
    const probe = Bun.serve({ port: 0, fetch: () => new Response() })
    const port = probe.port
    await probe.stop(true)
    const server = Bun.spawn([process.env.TARDIGRADE_NODE ?? "node", "--import", NODE_TYPESCRIPT_LOADER.name, "server.ts"], {
      cwd: initialized.directory, env: { ...process.env, PORT: String(port), TARDIGRADE_ACTOR_DATA: join(initialized.directory, ".tardigrade") }, stdout: "pipe", stderr: "pipe",
    })
    try {
      const reader = server.stdout.getReader()
      let output = ""
      while (!output.includes("Listening")) {
        const chunk = await reader.read()
        if (chunk.done) throw new Error(`Node quickstart exited: ${await new Response(server.stderr).text()}`)
        output += new TextDecoder().decode(chunk.value)
      }
      const base = `http://127.0.0.1:${port}/v1/actors/demo/threads`
      expect((await fetch(base, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "main" }) })).status).toBe(200)
      expect((await fetch(`${base}/main/methods/increment`, { method: "POST", headers: { "content-type": "application/json", "idempotency-key": "one" }, body: "null" })).status).toBe(202)
      let state: { status?: string; output?: number } = {}
      for (let attempt = 0; attempt < 50 && state.status !== "completed"; attempt++) {
        state = await (await fetch(`${base}/main/methods/increment/calls/one`)).json() as typeof state
        if (state.status !== "completed") await Bun.sleep(100)
      }
      expect(state).toMatchObject({ status: "completed", output: 1 })
    } finally {
      server.kill("SIGTERM")
      expect(await server.exited).toBe(0)
    }
  }, 30_000)

  test("refuses a Node runtime for templates that use Bun APIs", async () => {
    const cwd = await temporaryRoot()
    await expect(initActor("reviewer", { cwd, template: "agent", runtime: "node" })).rejects.toThrow("The agent template runs on Bun")
    await expect(readFile(join(cwd, "reviewer", "actor.ts"), "utf8")).rejects.toThrow()
  })

  test("pins the Node TypeScript loader to the platform test loader", async () => {
    const platform = JSON.parse(await readFile(new URL("../../../packages/platform/package.json", import.meta.url), "utf8")) as { devDependencies: Record<string, string> }
    expect(platform.devDependencies[NODE_TYPESCRIPT_LOADER.name]).toBe(NODE_TYPESCRIPT_LOADER.version)
  })

})

describe("initSummary", () => {
  test("prints the complete local path", async () => {
    const cwd = await temporaryRoot()
    const initialized = await initActor("reviewer", { cwd, template: "agent" })
    const summary = initSummary(initialized, {
      configPath: initialized.manifest,
      celldConfigPath: initialized.celldManifest,
      secretsPath: join(initialized.directory, ".dev.vars")
    }, {
      provider: "openrouter",
      baseUrl: "https://openrouter.ai/api/v1",
      credential: "held",
      protocol: "openai-chat-completions",
      env: ["OPENROUTER_API_KEY"],
      model_id: "google/gemini-flash-latest"
    }, { cwd })

    expect(summary).toBe(`
  ✓ actor "reviewer" created in ./reviewer
    files       actor.ts
                server.ts
                services.ts
                generated/providers.ts
                worker.ts
                container/Dockerfile
                wrangler.jsonc
                celld.jsonc
                package.json
                models.lock.json
    credential  OPENROUTER_API_KEY (.dev.vars)

  → next
    cd reviewer
    bun run dev

  → call from another terminal
    tdg thread create --name main
    tdg call message '{"text":"List the files here and summarize the README."}' --thread main

  ↗ deploy
    Cloudflare  bunx wrangler deploy
    Celld       celld deploy --config celld.jsonc

  ? help
    https://discord.gg/Z74jwRxz4k
`)
  })

  test("uses color only for an interactive terminal", () => {
    expect(terminalColorsEnabled({}, true)).toBe(true)
    expect(terminalColorsEnabled({ NO_COLOR: "1" }, true)).toBe(false)
    expect(terminalColorsEnabled({}, false)).toBe(false)
  })
})
