// @ts-expect-error Cloudflare workerd WebAssembly module import
import wasmModule from "./agent.wasm";
import { host } from "@tardigrade/blood-cloudflare";
import { runWorkflowInDynamicWorker } from "@tardigrade/blood-cloudflare/sandbox";

const worker = host(wasmModule as WebAssembly.Module, {
	binding: "AGENT",
	prefix: "/agent",
	sandbox: runWorkflowInDynamicWorker,
});
export const AgentDO = worker.ActorObject;
export default worker;
