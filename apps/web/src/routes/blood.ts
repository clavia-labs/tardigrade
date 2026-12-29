import { createFileRoute } from "@tanstack/react-router"

import template from "../blood/index.html?raw"
import mascot from "../site/mascot.html?raw"

const page = template.replace("<!-- mascot -->", mascot)

const handler = ({ request }: { readonly request: Request }): Response => new Response(request.method === "HEAD" ? null : page, {
  headers: { "content-type": "text/html; charset=utf-8" }
})

export const Route = createFileRoute("/blood")({ server: { handlers: { GET: handler, HEAD: handler } } })
