// @ts-expect-error Cloudflare workerd WebAssembly module import
import wasmModule from "./tardigrade_agent.wasm";
import {
	TardigradeDO,
	type StoredMessage,
	type ToolCall,
} from "../../../platform/cloudflare/src/index.ts";

interface Env {
	AGENT: DurableObjectNamespace<AgentDO>;
	OPENAI_API_KEY?: string;
	OPENAI_BASE_URL?: string;
	OPENAI_MODEL?: string;
}

const DEFAULT_MODEL_TIMEOUT_MS = 120_000;

const SYSTEM_PROMPT =
	"You are a concise durable agent running on Tardigrade (Blood Wasm + Cloudflare Durable Objects). Use tools when helpful.";

const TOOL_DEFS = [
	{
		type: "function",
		function: {
			name: "get_time",
			description: "Return the current UTC ISO-8601 timestamp.",
			parameters: { type: "object", properties: {} },
		},
	},
	{
		type: "function",
		function: {
			name: "add_numbers",
			description: "Add two numbers a and b and return their sum.",
			parameters: {
				type: "object",
				properties: { a: { type: "number" }, b: { type: "number" } },
				required: ["a", "b"],
			},
		},
	},
	{
		type: "function",
		function: {
			name: "note_set",
			description: "Persist a key/value note in this agent's Durable Object SQLite database.",
			parameters: {
				type: "object",
				properties: { key: { type: "string" }, value: { type: "string" } },
				required: ["key", "value"],
			},
		},
	},
	{
		type: "function",
		function: {
			name: "note_get",
			description: "Read a previously saved note by key from Durable Object SQLite.",
			parameters: {
				type: "object",
				properties: { key: { type: "string" } },
				required: ["key"],
			},
		},
	},
];

function toOpenAiMessages(messages: StoredMessage[]) {
	const out: Array<Record<string, unknown>> = [{ role: "system", content: SYSTEM_PROMPT }];
	for (const m of messages) {
		if (m.role === "user") {
			out.push({ role: "user", content: m.text });
		} else if (m.role === "assistant") {
			const msg: Record<string, unknown> = {
				role: "assistant",
				content: m.text === "" && m.tool_calls.length > 0 ? null : m.text,
			};
			if (m.tool_calls.length > 0) {
				msg.tool_calls = m.tool_calls.map((tc) => ({
					id: tc.id,
					type: "function",
					function: { name: tc.name, arguments: tc.arg || "{}" },
				}));
			}
			out.push(msg);
		} else {
			out.push({ role: "tool", tool_call_id: m.call_id, content: m.output });
		}
	}
	return out;
}

export class AgentDO extends TardigradeDO<Env> {
	constructor(ctx: DurableObjectState, env: Env) {
		super(ctx, env, wasmModule as WebAssembly.Module);
		this.ctx.storage.sql.exec(`
			CREATE TABLE IF NOT EXISTS notes (
				key TEXT PRIMARY KEY,
				value TEXT NOT NULL
			);
		`);
	}

	private runTool(tc: ToolCall): string {
		let parsed: Record<string, unknown> = {};
		try {
			parsed = JSON.parse(tc.arg || "{}") as Record<string, unknown>;
		} catch {
			parsed = {};
		}
		if (tc.name === "get_time") return new Date().toISOString();
		if (tc.name === "add_numbers") return String(Number(parsed.a ?? 0) + Number(parsed.b ?? 0));
		if (tc.name === "note_set") {
			const key = String(parsed.key ?? "");
			const value = String(parsed.value ?? "");
			this.ctx.storage.sql.exec("INSERT OR REPLACE INTO notes (key, value) VALUES (?, ?)", key, value);
			return `saved note "${key}"`;
		}
		if (tc.name === "note_get") {
			const key = String(parsed.key ?? "");
			const rows = this.ctx.storage.sql
				.exec<{ value: string }>("SELECT value FROM notes WHERE key = ?", key)
				.toArray();
			return rows.length > 0 ? rows[0]!.value : `(no note for "${key}")`;
		}
		return `unknown tool: ${tc.name}`;
	}

	private async callOpenAi(
		modelOverride?: string,
		baseUrlOverride?: string,
	): Promise<{ text: string; tool_calls: ToolCall[] }> {
		const apiKey = this.env.OPENAI_API_KEY;
		if (!apiKey) throw new Error("OPENAI_API_KEY secret is not configured on this Worker");
		const baseUrl = (baseUrlOverride || this.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");
		const model = modelOverride || this.env.OPENAI_MODEL || "gpt-4o-mini";

		const resp = await fetch(`${baseUrl}/chat/completions`, {
			method: "POST",
			signal: AbortSignal.timeout(DEFAULT_MODEL_TIMEOUT_MS),
			headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
			body: JSON.stringify({ model, messages: toOpenAiMessages(this.messages), tools: TOOL_DEFS }),
		});
		if (!resp.ok) throw new Error(`OpenAI API ${resp.status}: ${(await resp.text()).slice(0, 500)}`);

		const data = (await resp.json()) as {
			id?: string;
			choices?: Array<{
				message?: {
					content?: string | null;
					tool_calls?: Array<{ id?: string; function?: { name?: string; arguments?: string } }>;
				};
			}>;
		};
		const msg = data.choices?.[0]?.message;
		const respId = data.id || "resp";
		return {
			text: msg?.content ?? "",
			tool_calls: (msg?.tool_calls ?? []).map((tc, i) => ({
				id: tc.id || `${respId}_tool_${i}`,
				name: tc.function?.name || "unknown_tool",
				arg: tc.function?.arguments ?? "{}",
			})),
		};
	}

	override async alarm(): Promise<void> {
		this.ensureHydrated();
		if (this.inFlight) {
			await this.ctx.storage.setAlarm(Date.now() + this.watchdogLeaseMs);
			return;
		}
		const last = this.messages[this.messages.length - 1];
		if (last && (last.role === "user" || last.role === "tool")) {
			this.inFlight = true;
			try {
				await this.ctx.storage.setAlarm(Date.now() + this.watchdogLeaseMs);
				const reply = await this.callOpenAi();
				const asstMsg: StoredMessage = { role: "assistant", text: reply.text, tool_calls: reply.tool_calls };
				this.messages.push(asstMsg);
				const step = this.wasmStep({ kind: "model", text: reply.text, tool_calls: reply.tool_calls });
				this.cp = step.cp;
				this.persist(step.rec, asstMsg);
				await this.syncAlarm(step.pending.length > 0, step.nextAlarmMs);
			} finally {
				this.inFlight = false;
			}
			return;
		}
		await this.ctx.storage.deleteAlarm();
	}

	override async fetch(request: Request): Promise<Response> {
		this.ensureHydrated();
		const url = new URL(request.url);

		if (request.method === "GET" && url.pathname.endsWith("/history")) {
			return Response.json({
				events: this.eventCount(),
				checkpointBytes: this.cp.byteLength,
				wasmMemoryBytes: this.ex.memory.buffer.byteLength,
				messages: this.messages,
			});
		}

		if (request.method === "DELETE") {
			this.ctx.storage.sql.exec("DELETE FROM notes;");
			await this.clearState();
			return Response.json({ ok: true, cleared: true });
		}

		if (request.method === "POST" && url.pathname.endsWith("/message")) {
			const t0 = performance.now();
			const body = (await request.json()) as { text?: string; model?: string; base_url?: string };
			const text = body.text ?? "";
			if (!text) return Response.json({ error: "missing text" }, { status: 400 });

			const userMsg: StoredMessage = { role: "user", text };
			this.messages.push(userMsg);
			let step = this.wasmStep({ kind: "user", text });
			this.cp = step.cp;
			this.persist(step.rec, userMsg);
			await this.syncAlarm(step.pending.length > 0, step.nextAlarmMs);

			let rounds = 0;
			const executedTools: Array<{ name: string; arg: string; output: string }> = [];
			let lastToolCalls: ToolCall[] = [];

			this.inFlight = true;
			try {
				for (let r = 0; r < 16 && step.pending.length > 0; r++) {
					rounds++;
					const pending = step.pending;
					if (pending[0]?.tag === "model") {
						const eff = pending[0];
						const reply = await this.callOpenAi(body.model, body.base_url);
						lastToolCalls = reply.tool_calls;
						const asstMsg: StoredMessage = { role: "assistant", text: reply.text, tool_calls: reply.tool_calls };
						this.messages.push(asstMsg);
						step = this.wasmStep({
							kind: "model",
							text: reply.text,
							tool_calls: reply.tool_calls,
							has_settle: true,
							settle_seq: eff.seq,
							settle_atom: eff.atom,
							settle_port: eff.port,
						});
						this.cp = step.cp;
						this.persist(step.rec, asstMsg);
						await this.syncAlarm(step.pending.length > 0, step.nextAlarmMs);
					} else {
						for (const eff of pending) {
							if (eff.tag !== "tool") continue;
							const tc = lastToolCalls.find((c) => c.id === eff.port) ?? { id: eff.port, name: "unknown_tool", arg: "{}" };
							const output = this.runTool(tc);
							executedTools.push({ name: tc.name, arg: tc.arg, output });
							const toolMsg: StoredMessage = { role: "tool", call_id: tc.id, output };
							this.messages.push(toolMsg);
							step = this.wasmStep({
								kind: "tool",
								call_id: tc.id,
								text: output,
								has_settle: true,
								settle_seq: eff.seq,
								settle_atom: eff.atom,
								settle_port: eff.port,
							});
							this.cp = step.cp;
							this.persist(step.rec, toolMsg);
							await this.syncAlarm(step.pending.length > 0, step.nextAlarmMs);
						}
					}
				}
			} finally {
				this.inFlight = false;
			}

			const lastMsg = this.messages[this.messages.length - 1];
			return Response.json({
				reply: lastMsg?.role === "assistant" ? lastMsg.text : "",
				rounds,
				events: this.eventCount(),
				checkpointBytes: this.cp.byteLength,
				wasmMemoryBytes: this.ex.memory.buffer.byteLength,
				toolCalls: executedTools,
				elapsedMs: Math.round(performance.now() - t0),
			});
		}

		return Response.json({ error: "not found" }, { status: 404 });
	}
}

export default {
	async fetch(request: Request, env: Env): Promise<Response> {
		const url = new URL(request.url);
		if (url.pathname === "/health" || url.pathname === "/") {
			return Response.json({
				ok: true,
				runtime: "tardigrade-blood-wasm-do",
				endpoints: ["POST /agent/:id/message", "GET /agent/:id/history", "DELETE /agent/:id"],
			});
		}
		const match = url.pathname.match(/^\/agent\/([^/]+)(\/.*)?$/);
		if (match) return env.AGENT.getByName(match[1]!).fetch(request);
		return Response.json({ error: "not found" }, { status: 404 });
	},
};
