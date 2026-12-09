import { test } from "bun:test"
import { nodeWorkspaceLifecycle } from "../../fixtures/workspace/process-driver"
import { workspaceScenarios } from "../../scenarios/workspace/lifecycle"
import { WORKSPACE_SCENARIO_TIMEOUT_MS } from "../../fixtures/workspace/shared"

test.each([...workspaceScenarios])("Node local workspace: $name", async scenario => {
  const driver = await nodeWorkspaceLifecycle()
  try { await scenario.run(driver) } finally { await driver.close() }
}, WORKSPACE_SCENARIO_TIMEOUT_MS)
