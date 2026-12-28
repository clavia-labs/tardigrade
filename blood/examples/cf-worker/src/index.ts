// @ts-expect-error Cloudflare workerd WebAssembly module import
import wasmModule from "./tardigrade_agent.wasm";
import { host } from "../../../platform/cloudflare/src/index.ts";

const worker = host(wasmModule as WebAssembly.Module, { binding: "AGENT", prefix: "/agent" });
export const AgentDO = worker.ActorObject;
export default worker;
