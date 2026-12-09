import { test } from "bun:test"
import { nodeCommand } from "../fixtures/runtime"
import { assertHostBackupOutcomes, type HostBackupOutcomes } from "../scenarios/host-backup"

test("Node host: checkpoints round-trip through Effect's file system and reject oversized, racing, linked, damaged, and occupied cases", async () => {
  const child = Bun.spawn([...nodeCommand(new URL("../fixtures/backup/node-process.ts", import.meta.url))], { stdout: "pipe", stderr: "pipe" })
  const [stdout, stderr, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited])
  if (code !== 0) throw new Error(`Node backup fixture exited with ${code}: ${stderr}`)
  // SAFETY: the fixture prints hostBackupOutcomes as one JSON line.
  assertHostBackupOutcomes(JSON.parse(stdout) as HostBackupOutcomes)
}, 30_000)
