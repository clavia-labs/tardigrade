import { join } from "node:path"
import { SqliteClient } from "@effect/sql-sqlite-node"
import { localWorkspace } from "../../../src/node/workspace"
import { serveWorkspaceLifecycle } from "./lifecycle-process"

if ("Bun" in globalThis) throw new Error("Node fixture started on Bun")
const directory = process.argv[2]!
await serveWorkspaceLifecycle(filename => SqliteClient.layer({ filename }), directory, (contentStore, store) => localWorkspace({ directory: join(directory, "files"), contentStore, idempotency: { workspaceId: "lifecycle", store } }))
