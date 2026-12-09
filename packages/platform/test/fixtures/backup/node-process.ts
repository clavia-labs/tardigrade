import { nodeDriver } from "../../../src/node/driver"
import { hostBackupOutcomes } from "../../scenarios/host-backup"

if ("Bun" in globalThis) throw new Error("Node fixture started on Bun")

process.stdout.write(`${JSON.stringify(await hostBackupOutcomes(nodeDriver))}\n`)
