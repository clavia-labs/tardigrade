import { createServer } from "node:http"
import { RuntimeError } from "@clavia/tardigrade-core"
import { Context, Effect, Layer, ManagedRuntime, Result } from "effect"
import { HttpEffect, HttpRouter, HttpServer } from "effect/http"
import { NetAddress } from "effect/net"
import { NodeHttpServer } from "@effect/platform-node"
import { hostRoutes, type ErrorLogPolicy, type HttpHost } from "../shared/http"

export const DEFAULT_SERVE_OPTIONS = { hostname: "127.0.0.1", port: 4242, idleTimeoutSeconds: 0 } as const
export interface ServeOptions {
  readonly hostname?: string
  readonly port?: number
  // idleTimeoutSeconds closes a socket after that many seconds without traffic; 0 keeps streams such as SSE open.
  readonly idleTimeoutSeconds?: number
  readonly errorLog?: Partial<ErrorLogPolicy>
}

const listen = <E>(app: Layer.Layer<never, E, HttpServer.HttpServer>, options: Omit<ServeOptions, "errorLog">) => Effect.gen(function* () {
  const context = yield* Effect.context<never>()
  const idleTimeoutMs = (options.idleTimeoutSeconds ?? DEFAULT_SERVE_OPTIONS.idleTimeoutSeconds) * 1000
  const runtime = ManagedRuntime.make(app.pipe(
    Layer.provideMerge(Layer.succeedContext(context)),
    Layer.provideMerge(NodeHttpServer.layer(() => createServer().setTimeout(idleTimeoutMs), {
      host: options.hostname ?? DEFAULT_SERVE_OPTIONS.hostname,
      port: options.port ?? DEFAULT_SERVE_OPTIONS.port,
    })),
  ))
  return yield* Effect.gen(function* () {
    const serverContext = yield* runtime.contextEffect
    const { address } = Context.get(serverContext, HttpServer.HttpServer)
    if (NetAddress.isUnixPathAddress(address)) return yield* Effect.fail(new RuntimeError("Expected a TCP server"))
    const url = yield* Effect.try({ try: () => Result.getOrThrow(NetAddress.toUrl(address)), catch: RuntimeError.from })
    return { port: address.port, url, close: runtime.disposeEffect }
  }).pipe(Effect.onError(() => runtime.disposeEffect))
})

// serve binds the host to Effect HTTP on node:http; closing the server leaves host ownership with the caller.
export function serve(host: HttpHost, options: ServeOptions = {}) {
  return listen(HttpRouter.serve(hostRoutes(host, options.errorLog), { disableLogger: true, disableListenLog: true }), options)
}

// serveFetch binds a web fetch handler, such as methodHttp, to node:http; closing the server leaves host ownership with the caller.
export function serveFetch(handler: (request: Request) => Promise<Response>, options: Omit<ServeOptions, "errorLog"> = {}) {
  return listen(HttpServer.serve(HttpEffect.fromWebHandler(handler)), options)
}
