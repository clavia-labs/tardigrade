import { createFileRoute } from "@tanstack/react-router"

import { limitMiB, summary as isolate } from "../../public/blood/isolate.json"
import { summary } from "../../public/blood/million.json"
import { nativeAgentMacArm64, worker } from "../../public/blood/size.json"
import benchmarks from "../blood/bench.js?raw"
import template from "../blood/index.html?raw"
import mascot from "../site/mascot.html?raw"

const data = JSON.stringify({ summary, isolate, limitMiB, worker, nativeAgentMacArm64 }).replaceAll("<", "\\u003c")
const page = template
  .replace("<!-- mascot -->", mascot)
  .replace("<!-- benchmark script -->", () => `<script>(() => {
    const { summary, isolate, limitMiB, worker, nativeAgentMacArm64 } = ${data}
    ${benchmarks}
  })()</script>`)

const handler = ({ request }: { readonly request: Request }): Response => new Response(request.method === "HEAD" ? null : page, {
  headers: { "content-type": "text/html; charset=utf-8" }
})

export const Route = createFileRoute("/blood")({ server: { handlers: { GET: handler, HEAD: handler } } })
