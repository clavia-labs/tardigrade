import { bindings, defineConfig, exports } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
	worker: {
		name: "tardigrade-blood-agent",
		compatibilityDate: "2026-10-19",
		entrypoint,
		exports: {
			AgentDO: exports.durableObject({ storage: "sqlite" }),
		},
		env: {
			AGENT: bindings.durableObject({
				worker: "tardigrade-blood-agent",
				exportName: "AgentDO",
			}),
			LOADER: bindings.workerLoader(),
			OPENAI_BASE_URL: bindings.text("https://api.openai.com/v1"),
			OPENAI_MODEL: bindings.text("gpt-4o-mini"),
		},
	},
});
