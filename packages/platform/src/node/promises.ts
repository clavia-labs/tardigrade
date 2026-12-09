import { localPromises, type LocalPromisesHost, type LocalPromisesOptions } from "../shared/local/promises"

// nodePromises resolves promises in actor-scoped fibers and retains settlements while delivery is retried.
export const nodePromises = (host: LocalPromisesHost, options: LocalPromisesOptions) => localPromises("Node", host, options)
