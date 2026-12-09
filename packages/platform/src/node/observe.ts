import type { Schema } from "effect"
import type { ThreadCoordinate, ThreadReadOptions } from "@clavia/tardigrade-core"
import { localThreadActivity, observeLocalSupervisor, observeLocalThread, readLocalThread } from "../shared/local/observe"
import { nodeDriver } from "./driver"

// readThread reads a bounded observed range from a thread's SQLite journal read-only without starting the actor.
export const readThread = <Event extends object>(options: { readonly storage: string; readonly coordinate: ThreadCoordinate } & ThreadReadOptions) => readLocalThread<Event>(nodeDriver, options)

/**
 * observeNodeThread reads committed events and projections without starting the actor.
 * @deprecated Use readThread from `@clavia/tardigrade-platform/node`.
 */
export const observeNodeThread = <Event extends object>(options: { readonly storage: string; readonly coordinate: ThreadCoordinate; readonly schema: Schema.Schema<Event> }) => observeLocalThread(nodeDriver, options)

// observeNodeSupervisor reads the thread directory without provisioning threads.
export const observeNodeSupervisor = (options: { readonly storage: string; readonly actor: string; readonly instance: string }) => observeLocalSupervisor(nodeDriver, options)

// nodeThreadActivity returns SQLite file activity time, or undefined when the thread has no database.
export const nodeThreadActivity = localThreadActivity
