import { DurableObject } from "cloudflare:workers";
// @ts-expect-error Cloudflare workerd WebAssembly module import
import wasmModule from "./tardigrade_agent.wasm";

interface Env {
	AGENT: DurableObjectNamespace<AgentDO>;
	OPENAI_API_KEY?: string;
	OPENAI_BASE_URL?: string;
	OPENAI_MODEL?: string;
}

interface BloodExports {
	memory: WebAssembly.Memory;
	blood_alloc(size: number, align: number): number;
	blood_free(ptr: number, size: number): void;
	tdg_step(
		cpPtr: number,
		cpLen: number,
		stepPtr: number,
		stepLen: number,
		outPtr: number,
		outLen: number,
		neededPtr: number,
	): number;
}

interface ToolCall {
	id: string;
	name: string;
	arg: string;
}

type StoredMessage =
	| { role: "user"; text: string }
	| { role: "assistant"; text: string; tool_calls: ToolCall[] }
	| { role: "tool"; call_id: string; output: string };

interface PendingEff {
	seq: number;
	atom: string;
	port: string;
	tag: string;
}

interface StepWire {
	cp: Uint8Array;
	rec: {
		port: string;
		name: string;
		payload: Uint8Array;
		settleSeq: number | null;
		settleAtom: string | null;
		settlePort: string | null;
	};
	pending: PendingEff[];
	nextAlarmMs: number | null;
}

const DEFAULT_WATCHDOG_LEASE_MS = 60_000;
const DEFAULT_MODEL_TIMEOUT_MS = 120_000;

const enc = new TextEncoder();
const dec = new TextDecoder();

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
				properties: {
					a: { type: "number" },
					b: { type: "number" },
				},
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
				properties: {
					key: { type: "string" },
					value: { type: "string" },
				},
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
				properties: {
					key: { type: "string" },
				},
				required: ["key"],
			},
		},
	},
];

function decodeStepWire(buf: Uint8Array): StepWire {
	const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
	let at = 0;
	const readU32 = () => {
		const v = dv.getUint32(at, true);
		at += 4;
		return v;
	};
	const readU64 = () => {
		const v = Number(dv.getBigUint64(at, true));
		at += 8;
		return v;
	};
	const readBytes = () => {
		const n = readU32();
		const s = buf.slice(at, at + n);
		at += n;
		return s;
	};
	const readStr = () => {
		const n = readU32();
		const s = dec.decode(buf.subarray(at, at + n));
		at += n;
		return s;
	};

	const cp = readBytes();
	const port = readStr();
	const name = readStr();
	const evPayload = readBytes();
	const hasSettle = buf[at++] === 1;
	let settleSeq: number | null = null;
	let settleAtom: string | null = null;
	let settlePort: string | null = null;
	if (hasSettle) {
		settleSeq = readU64();
		settleAtom = readStr();
		settlePort = readStr();
	}
	const pCount = readU32();
	const pending: PendingEff[] = [];
	for (let i = 0; i < pCount; i++) {
		pending.push({
			seq: readU64(),
			atom: readStr(),
			port: readStr(),
			tag: readStr(),
		});
	}
	let nextAlarmMs: number | null = null;
	if (at < buf.length && buf[at++] === 1) {
		nextAlarmMs = readU64();
	}
	return {
		cp,
		rec: { port, name, payload: evPayload, settleSeq, settleAtom, settlePort },
		pending,
		nextAlarmMs,
	};
}

function toOpenAiMessages(messages: StoredMessage[]) {
	const out: Array<Record<string, unknown>> = [
		{ role: "system", content: SYSTEM_PROMPT },
	];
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
					function: {
						name: tc.name,
						arguments: tc.arg || "{}",
					},
				}));
			}
			out.push(msg);
		} else {
			out.push({
				role: "tool",
				tool_call_id: m.call_id,
				content: m.output,
			});
		}
	}
	return out;
}

export class AgentDO extends DurableObject<Env> {
	private ex: BloodExports;
	private cp: Uint8Array = new Uint8Array(0);
	private messages: StoredMessage[] = [];
	private hydrated = false;
	private inFlight = false;
	private outCap = 131072;
	private outPtr = 0;
	private neededPtr = 0;

	constructor(ctx: DurableObjectState, env: Env) {
		super(ctx, env);
		const inst = new WebAssembly.Instance(wasmModule as WebAssembly.Module, {});
		this.ex = inst.exports as unknown as BloodExports;
		this.outPtr = this.ex.blood_alloc(this.outCap, 16);
		this.neededPtr = this.ex.blood_alloc(8, 8);
		this.ctx.storage.sql.exec(`
			CREATE TABLE IF NOT EXISTS events (
				seq INTEGER PRIMARY KEY AUTOINCREMENT,
				port TEXT NOT NULL,
				name TEXT NOT NULL,
				payload BLOB NOT NULL,
				msg_json TEXT,
				settle_seq INTEGER,
				settle_atom TEXT,
				settle_port TEXT
			);
			CREATE UNIQUE INDEX IF NOT EXISTS uniq_settle
				ON events (settle_seq, settle_atom, settle_port)
				WHERE settle_seq IS NOT NULL;
			CREATE TABLE IF NOT EXISTS checkpoints (
				id INTEGER PRIMARY KEY CHECK (id = 1),
				payload BLOB NOT NULL
			);
			CREATE TABLE IF NOT EXISTS notes (
				key TEXT PRIMARY KEY,
				value TEXT NOT NULL
			);
		`);
	}

	private ensureHydrated() {
		if (this.hydrated) return;
		const cpRows = this.ctx.storage.sql
			.exec<{ payload: ArrayBuffer }>("SELECT payload FROM checkpoints WHERE id = 1")
			.toArray();
		if (cpRows.length > 0 && cpRows[0]?.payload) {
			this.cp = new Uint8Array(cpRows[0].payload);
		}
		const msgRows = this.ctx.storage.sql
			.exec<{ msg_json: string }>(
				"SELECT msg_json FROM events WHERE msg_json IS NOT NULL ORDER BY seq ASC",
			)
			.toArray();
		this.messages = msgRows.map((r) => JSON.parse(r.msg_json) as StoredMessage);
		this.hydrated = true;
	}

	private ensureOut(size: number) {
		if (size <= this.outCap) return;
		this.ex.blood_free(this.outPtr, this.outCap);
		this.outCap = Math.max(size, this.outCap * 2);
		this.outPtr = this.ex.blood_alloc(this.outCap, 16);
	}

	private wasmStep(stepObj: Record<string, unknown>): StepWire {
		const stepBytes = enc.encode(JSON.stringify(stepObj));
		const cpPtr = this.cp.length > 0 ? this.ex.blood_alloc(this.cp.length, 16) : 0;
		const stepPtr = this.ex.blood_alloc(Math.max(1, stepBytes.length), 16);
		try {
			if (this.cp.length > 0) {
				new Uint8Array(this.ex.memory.buffer, cpPtr, this.cp.length).set(this.cp);
			}
			new Uint8Array(this.ex.memory.buffer, stepPtr, stepBytes.length).set(stepBytes);

			let rc = this.ex.tdg_step(
				cpPtr,
				this.cp.length,
				stepPtr,
				stepBytes.length,
				this.outPtr,
				this.outCap,
				this.neededPtr,
			);
			const dv = new DataView(this.ex.memory.buffer);
			let needed = Number(dv.getBigUint64(this.neededPtr, true));
			if (rc === -1) {
				this.ensureOut(needed);
				rc = this.ex.tdg_step(
					cpPtr,
					this.cp.length,
					stepPtr,
					stepBytes.length,
					this.outPtr,
					this.outCap,
					this.neededPtr,
				);
				const dv2 = new DataView(this.ex.memory.buffer);
				needed = Number(dv2.getBigUint64(this.neededPtr, true));
			}
			if (rc !== 0) throw new Error(`tdg_step failed with code ${rc}`);
			const wire = new Uint8Array(this.ex.memory.buffer, this.outPtr, needed).slice();
			return decodeStepWire(wire);
		} finally {
			if (cpPtr !== 0) this.ex.blood_free(cpPtr, this.cp.length);
			this.ex.blood_free(stepPtr, Math.max(1, stepBytes.length));
		}
	}

	private persist(rec: StepWire["rec"], msg: StoredMessage) {
		this.ctx.storage.sql.exec(
			`INSERT INTO events (port, name, payload, msg_json, settle_seq, settle_atom, settle_port)
			 VALUES (?, ?, ?, ?, ?, ?, ?)`,
			rec.port,
			rec.name,
			rec.payload,
			JSON.stringify(msg),
			rec.settleSeq,
			rec.settleAtom,
			rec.settlePort,
		);
		this.ctx.storage.sql.exec(
			"INSERT OR REPLACE INTO checkpoints (id, payload) VALUES (1, ?)",
			this.cp,
		);
	}

	private async syncAlarm(hasPending: boolean, domainAlarmMs: number | null) {
		const watchdogMs = hasPending ? Date.now() + DEFAULT_WATCHDOG_LEASE_MS : null;
		let target: number | null = null;
		if (watchdogMs !== null && domainAlarmMs !== null) {
			target = Math.min(watchdogMs, domainAlarmMs);
		} else {
			target = watchdogMs ?? domainAlarmMs;
		}
		if (target !== null) {
			await this.ctx.storage.setAlarm(target);
		} else {
			await this.ctx.storage.deleteAlarm();
		}
	}

	override async alarm(): Promise<void> {
		this.ensureHydrated();
		if (this.inFlight) {
			// Healthy long-running turn: renew watchdog lease without interrupting in-flight work.
			await this.ctx.storage.setAlarm(Date.now() + DEFAULT_WATCHDOG_LEASE_MS);
			return;
		}
		// Recovered after eviction/crash: if last persisted turn is waiting on model, resume it.
		const last = this.messages[this.messages.length - 1];
		if (last && (last.role === "user" || last.role === "tool")) {
			this.inFlight = true;
			try {
				await this.ctx.storage.setAlarm(Date.now() + DEFAULT_WATCHDOG_LEASE_MS);
				const reply = await this.callOpenAi();
				const asstMsg: StoredMessage = {
					role: "assistant",
					text: reply.text,
					tool_calls: reply.tool_calls,
				};
				this.messages.push(asstMsg);
				const step = this.wasmStep({
					kind: "model",
					text: reply.text,
					tool_calls: reply.tool_calls,
				});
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

	private runTool(tc: ToolCall): string {
		let parsed: Record<string, unknown> = {};
		try {
			parsed = JSON.parse(tc.arg || "{}") as Record<string, unknown>;
		} catch {
			parsed = {};
		}
		if (tc.name === "get_time") {
			return new Date().toISOString();
		}
		if (tc.name === "add_numbers") {
			const a = Number(parsed.a ?? 0);
			const b = Number(parsed.b ?? 0);
			return String(a + b);
		}
		if (tc.name === "note_set") {
			const key = String(parsed.key ?? "");
			const value = String(parsed.value ?? "");
			this.ctx.storage.sql.exec(
				"INSERT OR REPLACE INTO notes (key, value) VALUES (?, ?)",
				key,
				value,
			);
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
		if (!apiKey) {
			throw new Error("OPENAI_API_KEY secret is not configured on this Worker");
		}
		const baseUrl = (baseUrlOverride || this.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(
			/\/+$/,
			"",
		);
		const model = modelOverride || this.env.OPENAI_MODEL || "gpt-4o-mini";

		const resp = await fetch(`${baseUrl}/chat/completions`, {
			method: "POST",
			signal: AbortSignal.timeout(DEFAULT_MODEL_TIMEOUT_MS),
			headers: {
				"content-type": "application/json",
				authorization: `Bearer ${apiKey}`,
			},
			body: JSON.stringify({
				model,
				messages: toOpenAiMessages(this.messages),
				tools: TOOL_DEFS,
			}),
		});

		if (!resp.ok) {
			const body = await resp.text();
			throw new Error(`OpenAI API ${resp.status}: ${body.slice(0, 500)}`);
		}

		const data = (await resp.json()) as {
			id?: string;
			choices?: Array<{
				message?: {
					content?: string | null;
					tool_calls?: Array<{
						id?: string;
						function?: { name?: string; arguments?: string };
					}>;
				};
			}>;
		};

		const msg = data.choices?.[0]?.message;
		const respId = data.id || "resp";
		const text = msg?.content ?? "";
		const tool_calls: ToolCall[] = (msg?.tool_calls ?? []).map((tc, i) => ({
			id: tc.id || `${respId}_tool_${i}`,
			name: tc.function?.name || "unknown_tool",
			arg: tc.function?.arguments ?? "{}",
		}));
		return { text, tool_calls };
	}

	async fetch(request: Request): Promise<Response> {
		this.ensureHydrated();
		const url = new URL(request.url);

		if (request.method === "GET" && url.pathname.endsWith("/history")) {
			const countRow = this.ctx.storage.sql
				.exec<{ c: number }>("SELECT COUNT(*) AS c FROM events")
				.one();
			return Response.json({
				events: countRow.c,
				checkpointBytes: this.cp.byteLength,
				wasmMemoryBytes: this.ex.memory.buffer.byteLength,
				messages: this.messages,
			});
		}

		if (request.method === "DELETE") {
			this.ctx.storage.sql.exec("DELETE FROM events; DELETE FROM checkpoints; DELETE FROM notes;");
			this.cp = new Uint8Array(0);
			this.messages = [];
			await this.ctx.storage.deleteAlarm();
			return Response.json({ ok: true, cleared: true });
		}

		if (request.method === "POST" && url.pathname.endsWith("/message")) {
			const t0 = performance.now();
			const body = (await request.json()) as {
				text?: string;
				model?: string;
				base_url?: string;
			};
			const text = body.text ?? "";
			if (!text) {
				return Response.json({ error: "missing text" }, { status: 400 });
			}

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
						const asstMsg: StoredMessage = {
							role: "assistant",
							text: reply.text,
							tool_calls: reply.tool_calls,
						};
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
							const tc =
								lastToolCalls.find((c) => c.id === eff.port) ?? {
									id: eff.port,
									name: "unknown_tool",
									arg: "{}",
								};
							const output = this.runTool(tc);
							executedTools.push({ name: tc.name, arg: tc.arg, output });
							const toolMsg: StoredMessage = {
								role: "tool",
								call_id: tc.id,
								output,
							};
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
			const replyText = lastMsg?.role === "assistant" ? lastMsg.text : "";
			const countRow = this.ctx.storage.sql
				.exec<{ c: number }>("SELECT COUNT(*) AS c FROM events")
				.one();

			return Response.json({
				reply: replyText,
				rounds,
				events: countRow.c,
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
				endpoints: [
					"POST /agent/:id/message",
					"GET /agent/:id/history",
					"DELETE /agent/:id",
				],
			});
		}

		const match = url.pathname.match(/^\/agent\/([^/]+)(\/.*)?$/);
		if (match) {
			const agentId = match[1]!;
			const stub = env.AGENT.getByName(agentId);
			return stub.fetch(request);
		}

		return Response.json({ error: "not found" }, { status: 404 });
	},
};
