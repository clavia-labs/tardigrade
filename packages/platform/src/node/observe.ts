import type { Schema } from "effect"
import type { ThreadCoordinate } from "@clavia/tardigrade-core"
import { localThreadActivity, observeLocalSupervisor, observeLocalThread } from "../shared/local/observe"
import { nodeDriver } from "./driver"

// observeNodeThread reads committed events and projections without starting the actor.
export const observeNodeThread = <Event extends object>(options: { readonly storage: string; readonly coordinate: ThreadCoordinate; readonly schema: Schema.Schema<Event> }) => observeLocalThread(nodeDriver, options)

// observeNodeSupervisor reads the thread directory without provisioning threads.
export const observeNodeSupervisor = (options: { readonly storage: string; readonly actor: string; readonly instance: string }) => observeLocalSupervisor(nodeDriver, options)

// nodeThreadActivity returns SQLite file activity time, or undefined when the thread has no database.
export const nodeThreadActivity = localThreadActivity
