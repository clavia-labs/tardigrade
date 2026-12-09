import type { ActorDefinition, ActorMethods } from "@clavia/tardigrade-core"
import type { SqliteClient } from "@effect/sql-sqlite-node"
import { localHost, type LocalActorHostOptions } from "../shared/local/host"
import { nodeDriver } from "./driver"

// host constructs an actor's services within each runtime's lifetime, on node:sqlite storage.
export function host<Event extends object, Services, State, Contracts extends ActorMethods<Event>, Provided = never, Required = never, SetupProvided = never>(
  actor: ActorDefinition<Event, State, Services, Contracts, Provided, Required, SetupProvided>,
  options: LocalActorHostOptions<Event, Services, State, Contracts, Provided, Required, SetupProvided, SqliteClient.SqliteClientConfig>,
) {
  return localHost(nodeDriver, actor, options)
}
