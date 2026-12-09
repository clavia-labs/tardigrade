import { Context, Effect } from "effect"
import { RuntimeError } from "@clavia/tardigrade-core"
import { createActorWorker, type CloudflareObjectBindings } from "../../../src/cloudflare"
import { slowActor, slowServices, type SlowActOptions } from "../slow-act"

const SLOW_ACT_WATCHDOG_POLICY = { attemptTimeoutMs: 1_000, keepAliveIntervalMs: 50, retryIntervalMs: 50, maxRetryIntervalMs: 100, maxNoProgressAttempts: 3 } as const

interface SlowBindings {
  readonly SLOW_ACTORS: CloudflareObjectBindings["ACTORS"]
  readonly SLOW_THREADS: CloudflareObjectBindings["THREADS"]
}
const bindings = (env: SlowBindings): CloudflareObjectBindings => ({ ACTORS: env.SLOW_ACTORS, THREADS: env.SLOW_THREADS })
const fixtures = new Map<string, ReturnType<typeof slowServices>>()
export const configureSlowAct = (instance: string, options: SlowActOptions) => { fixtures.set(instance, slowServices(options)) }
export const forgetSlowAct = (instance: string) => { fixtures.delete(instance) }
const fixtureOf = (instance: string) => {
  const fixture = fixtures.get(instance)
  if (!fixture) throw new RuntimeError("Slow act fixture was not configured")
  return fixture
}
export const logSlowAct = (instance: string) => fixtureOf(instance).log()
const worker = createActorWorker({ actor: slowActor, actorContext: Context.pick(), bindings, watchdog: { policy: SLOW_ACT_WATCHDOG_POLICY }, services: (_env, coordinate) => fixtureOf(coordinate.instance).services })
export class SlowActorDO extends worker.ActorObject {}
export class SlowThreadDO extends worker.ThreadObject {
  log(instance: string) { return fixtureOf(instance).log() }
  release(instance: string) { return Effect.runPromise(fixtureOf(instance).release) }
  async restart() { await this.dispose(); this.ctx.abort("watchdog cold restart fixture") }
}
export const slowFetch = (request: Request, env: SlowBindings) => worker.fetch(request, env)
