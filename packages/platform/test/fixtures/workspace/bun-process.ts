import { join } from "node:path"
import { SqliteClient } from "@effect/sql-sqlite-bun"
import { localWorkspace } from "../../../src/bun/workspace"
import { serveWorkspaceLifecycle } from "./lifecycle-process"

const directory = process.argv[2]!
await serveWorkspaceLifecycle(filename => SqliteClient.layer({ filename }), directory, (contentStore, store) => localWorkspace({ directory: join(directory, "files"), contentStore, idempotency: { workspaceId: "lifecycle", store } }))
