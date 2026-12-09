import { Boxd } from "@boxd-sh/sdk"
import { SqliteClient } from "@effect/sql-sqlite-bun"
import { boxdWorkspace } from "../../../src/boxd/workspace"
import { serveWorkspaceLifecycle } from "./lifecycle-process"

const org = process.env.BOXD_ORG
const client = new Boxd()
try {
  await serveWorkspaceLifecycle(filename => SqliteClient.layer({ filename }), process.argv[2]!, (contentStore, idempotency) => boxdWorkspace({ client, name: process.argv[3]!, ...(org ? { org } : {}), release: "unmount", contentStore, idempotency }))
} finally { client.close() }
