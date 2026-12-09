import { test } from "bun:test"
import { bunDriver } from "../../src/bun/driver"
import { assertHostBackupOutcomes, hostBackupOutcomes } from "../scenarios/host-backup"

test("Bun host: checkpoints round-trip through Effect's file system and reject oversized, racing, linked, damaged, and occupied cases", async () => {
  assertHostBackupOutcomes(await hostBackupOutcomes(bunDriver))
})
