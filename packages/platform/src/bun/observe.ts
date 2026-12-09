import type { Schema } from "effect"
import type { ThreadCoordinate, ThreadReadOptions } from "@clavia/tardigrade-core"
import { localThreadActivity, observeLocalSupervisor, observeLocalThread, readLocalThread } from "../shared/local/observe"
import { bunDriver } from "./driver"

// readThread reads a bounded observed range from a thread's SQLite journal read-only without starting the actor.
export const readThread = <Event extends object>(options: { readonly storage: string; readonly coordinate: ThreadCoordinate } & ThreadReadOptions) => readLocalThread<Event>(bunDriver, options)

/**
 * observeBunThread reads committed events and projections without starting the actor.
 * @deprecated Use readThread from `@clavia/tardigrade-platform/bun`.
 */
export const observeBunThread = <Event extends object>(options: { readonly storage: string; readonly coordinate: ThreadCoordinate; readonly schema: Schema.Schema<Event> }) => observeLocalThread(bunDriver, options)

// observeBunSupervisor reads the thread directory without provisioning threads.
export const observeBunSupervisor = (options: { readonly storage: string; readonly actor: string; readonly instance: string }) => observeLocalSupervisor(bunDriver, options)

// bunThreadActivity returns SQLite file activity time, or undefined when the thread has no database.
export const bunThreadActivity = localThreadActivity
