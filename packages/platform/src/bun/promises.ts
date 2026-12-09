import { localPromises, type LocalPromisesHost, type LocalPromisesOptions } from "../shared/local/promises"

// bunPromises resolves promises in actor-scoped fibers and retains settlements while delivery is retried.
export const bunPromises = (host: LocalPromisesHost, options: LocalPromisesOptions) => localPromises("Bun", host, options)
