// @ts-expect-error Cloudflare workerd WebAssembly module import
import wasmModule from "./agent.wasm";
import { host } from "@tardigrade/blood-cloudflare";

const worker = host(wasmModule as WebAssembly.Module, { binding: "AGENT", prefix: "/agent" });
export const AgentDO = worker.ActorObject;
export default worker;
