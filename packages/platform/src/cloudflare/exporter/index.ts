import type { DurableObjectStorage } from "@cloudflare/workers-types"
import { EventExporter, journalCall, type SchedulerTransaction, type ThreadCoordinate } from "@clavia/tardigrade-core"
import { Effect, Layer } from "effect"
import { deliverExportWake, type EventExportSource } from "../../shared/exporter"
import { resolveExportOptions, type ExportOptions } from "../../shared/exporter/policy"
import { recordExportWake } from "../../shared/exporter/wake"

export interface CloudflareExporterOptions<Env> {
  readonly options?: ExportOptions
  readonly layer: (env: Env) => Layer.Layer<EventExporter, Error>
}

export const cloudflareExporterPolicy = <Env>(options: CloudflareExporterOptions<Env>) => ({
  layer: options.layer,
  policy: Effect.runSync(resolveExportOptions(options.options)),
})

export function cloudflareExporter<Env>(
  options: ReturnType<typeof cloudflareExporterPolicy<Env>>,
  env: Env,
  storage: DurableObjectStorage,
  journal: () => EventExportSource,
  address: () => ThreadCoordinate,
) {
  const { policy } = options
  const isPaused = () => {
    const rows = storage.sql.exec<{ attempts: number }>("SELECT attempts FROM export_cursor WHERE id = 1").toArray()
    return (rows[0]?.attempts ?? 0) > policy.maxRetries
  }
  const record = (tx: SchedulerTransaction) =>
    isPaused() ? Effect.void : recordExportWake(tx, policy)

  const write: typeof EventExporter.Service.write = batch => Effect.gen(function* () {
    const sink = yield* EventExporter
    yield* sink.write(batch)
  }).pipe(Effect.provide(options.layer(env)))

  const deliver = () => journalCall(journal).pipe(
    Effect.flatMap(source => deliverExportWake(source, write, address(), policy)),
  )

  return { record, deliver }
}
