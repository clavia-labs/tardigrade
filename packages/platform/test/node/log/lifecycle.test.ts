import { test } from "bun:test"
import { nodeLogLifecycle } from "../../fixtures/log/process-driver"
import { LOG_SCENARIO_TIMEOUT_MS } from "../../fixtures/log/shared"
import { logLifecycle } from "../../scenarios/log/lifecycle"

test("Node host: schema discovery and read-only recall survive a lost reply and checkpointed process death", async () => {
  const driver = await nodeLogLifecycle()
  try { await logLifecycle(driver) } finally { await driver.close() }
}, LOG_SCENARIO_TIMEOUT_MS)
