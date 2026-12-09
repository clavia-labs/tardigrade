import { bunDriver } from "../../../src/bun/driver"
import { serveLogLifecycle } from "./lifecycle-process"

await serveLogLifecycle(bunDriver, process.argv[2]!)
