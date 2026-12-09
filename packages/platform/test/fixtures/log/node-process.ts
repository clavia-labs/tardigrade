import { nodeDriver } from "../../../src/node/driver"
import { serveLogLifecycle } from "./lifecycle-process"

if ("Bun" in globalThis) throw new Error("Node fixture started on Bun")
await serveLogLifecycle(nodeDriver, process.argv[2]!)
