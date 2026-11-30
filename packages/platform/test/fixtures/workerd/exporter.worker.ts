import { DurableObject } from "cloudflare:workers"
import { Deferred, Effect, Layer } from "effect"
import { RuntimeError } from "@clavia/tardigrade-core"
import { cloudflareThreadName, host, type CloudflareObjectBindings, type EventExportBatch } from "../../../src/cloudflare"
import { EventExporter } from "@clavia/tardigrade-platform/exporter"
import { checkpointActor } from "../atoms/checkpoint-actor"

interface ExportSinkBinding {
  readonly EXPORT_SINKS: DurableObjectNamespace<ExportSinkDO>
}

interface ExportBindings extends ExportSinkBinding {
  readonly EXPORT_ACTORS: CloudflareObjectBindings["ACTORS"]
  readonly EXPORT_THREADS: CloudflareObjectBindings["THREADS"]
}

const bindingsFor = (env: ExportBindings) => ({ ...env, ACTORS: env.EXPORT_ACTORS, THREADS: env.EXPORT_THREADS })

export const exportMaxRetries = 1

const worker = host(checkpointActor("regular"), {
  layer: Layer.empty,
  exporter: {
    options: {
      batchSize: 1,
      idleMs: 50,
      maxWaitMs: 100,
      retryDelayMs: 25,
      maxRetries: exportMaxRetries,
    },
    layer: (env: ExportSinkBinding) => Layer.succeed(EventExporter, {
      write: batch => Effect.tryPromise({
        try: () => env.EXPORT_SINKS.getByName(cloudflareThreadName(batch.thread)).write(batch),
        catch: RuntimeError.from,
      }),
    }),
  },
})

export class ExportActorDO extends worker.ActorObject {
  constructor(ctx: ConstructorParameters<typeof worker.ActorObject>[0], env: ExportBindings) {
    super(ctx, bindingsFor(env))
  }
}

export class ExportThreadDO extends worker.ThreadObject {
  constructor(ctx: ConstructorParameters<typeof worker.ThreadObject>[0], env: ExportBindings) {
    super(ctx, bindingsFor(env))
  }
}

export function exporterFetch(request: Request, env: ExportBindings) {
  return worker.fetch(request, bindingsFor(env))
}

export class ExportSinkDO extends DurableObject {
  private blocked: Deferred.Deferred<void> | undefined
  private failing = false

  hold() { this.blocked = Deferred.makeUnsafe<void>() }
  failWrites() { this.failing = true }
  async release() {
    const blocked = this.blocked
    this.blocked = undefined
    if (blocked) await Effect.runPromise(Deferred.succeed(blocked, undefined))
  }

  async write(batch: EventExportBatch) {
    const attempts = await this.attempts()
    await this.ctx.storage.put("attempts", [...attempts, batch.from])
    if (this.failing) throw new RuntimeError("Injected export sink failure")
    if (this.blocked) await Effect.runPromise(Deferred.await(this.blocked))
    await this.ctx.storage.put(`batch:${batch.from}`, batch)
  }

  async attempts() { return await this.ctx.storage.get<readonly number[]>("attempts") ?? [] }
  async batches() {
    return [...(await this.ctx.storage.list<EventExportBatch>({ prefix: "batch:" })).values()].sort((a, b) => a.from - b.from)
  }
}
