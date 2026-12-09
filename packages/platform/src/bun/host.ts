import type { ActorDefinition, ActorMethods } from "@clavia/tardigrade-core"
import type { SqliteClient } from "@effect/sql-sqlite-bun"
import { localHost, type LocalActorHostOptions } from "../shared/local/host"
import { bunDriver } from "./driver"

// host constructs an actor's services within each runtime's lifetime.
export function host<Event extends object, Services, State, Contracts extends ActorMethods<Event>, Provided = never, Required = never, SetupProvided = never>(
  actor: ActorDefinition<Event, State, Services, Contracts, Provided, Required, SetupProvided>,
  options: LocalActorHostOptions<Event, Services, State, Contracts, Provided, Required, SetupProvided, SqliteClient.SqliteClientConfig>,
) {
  return localHost(bunDriver, actor, options)
}
