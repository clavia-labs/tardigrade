import { createFileRoute } from "@tanstack/react-router"

import page from "../blood/index.html?raw"

const handler = ({ request }: { readonly request: Request }): Response => new Response(request.method === "HEAD" ? null : page, {
  headers: { "content-type": "text/html; charset=utf-8" }
})

export const Route = createFileRoute("/blood")({ server: { handlers: { GET: handler, HEAD: handler } } })
