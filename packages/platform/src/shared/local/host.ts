import { Layer, type Scope } from "effect"
import type { ActorDefinition, ActorMethods, EventLog, Invocation, Supervisor } from "@clavia/tardigrade-core"
import { createLocalHost, type LocalHostOptions } from "./runtime"
import type { LocalDriver } from "./driver"

type HostServices<Event extends object, Services, State, Contracts extends ActorMethods<Event>, SqliteConfig> = Layer.Success<ReturnType<LocalHostOptions<Event, Services, State, Contracts, SqliteConfig>["services"]>>

export type LocalActorHostOptions<Event extends object, Services, State, Contracts extends ActorMethods<Event>, Provided, Required, SetupProvided, SqliteConfig> = Omit<LocalHostOptions<Event, Services, State, Contracts, SqliteConfig>, "actor" | "services" | "actorContext"> & {
  readonly layer: Layer.Layer<Exclude<HostServices<Event, Services, State, Contracts, SqliteConfig>, NoInfer<Provided | SetupProvided>> | NoInfer<Required> | Exclude<NoInfer<Services>, Scope.Scope>, Error, Supervisor | Invocation | EventLog>
}

// localHost constructs an actor's services within each runtime's lifetime, on storage opened through driver.
export function localHost<Event extends object, Services, State, Contracts extends ActorMethods<Event>, Provided, Required, SetupProvided, SqliteConfig extends { readonly filename: string }>(
  driver: LocalDriver<SqliteConfig>,
  actor: ActorDefinition<Event, State, Services, Contracts, Provided, Required, SetupProvided>,
  options: LocalActorHostOptions<Event, Services, State, Contracts, Provided, Required, SetupProvided, SqliteConfig>,
) {
  const { layer, ...settings } = options
  const { layer: actorLayer, actorContext, ...definition } = actor
  const services = actorLayer ? actorLayer.pipe(Layer.provideMerge(layer)) : layer
  return createLocalHost<Event, Services, State, Contracts, SqliteConfig>(driver, {
    ...settings,
    actor: definition,
    actorContext: actorContext ?? (context => context),
    services: () => services as Layer.Layer<HostServices<Event, Services, State, Contracts, SqliteConfig>, Error, Supervisor | Invocation | EventLog>,
  })
}
