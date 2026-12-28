// @ts-expect-error Cloudflare workerd WebAssembly module import
import wasmModule from "./tardigrade_agent.wasm";
import {
	TardigradeDO,
	runWorkflowInDynamicWorker,
	type CallResult,
	type StoredMessage,
	type ToolCall,
	type WorkerLoader,
} from "../../../platform/cloudflare/src/index.ts";

interface Env {
	AGENT: DurableObjectNamespace<AgentDO>;
	LOADER: WorkerLoader;
	OPENAI_API_KEY?: string;
	OPENAI_BASE_URL?: string;
	OPENAI_MODEL?: string;
}

const DEFAULT_MODEL_TIMEOUT_MS = 120_000;
const WORKFLOW_LIBRARIES = ["time", "math", "notes"];

type ModelErrorKind =
	| "auth"
	| "rate_limit"
	| "invalid_request"
	| "server"
	| "timeout"
	| "transport";

class ModelCallError extends Error {
	readonly kind: ModelErrorKind;
	readonly upstreamStatus?: number;
	readonly retryable: boolean;

	constructor(kind: ModelErrorKind, message: string, upstreamStatus?: number) {
		super(message);
		this.name = "ModelCallError";
		this.kind = kind;
		this.upstreamStatus = upstreamStatus;
		this.retryable = kind === "rate_limit" || kind === "server" || kind === "timeout" || kind === "transport";
	}
}

function classifyHttpStatus(status: number): ModelErrorKind {
	if (status === 401 || status === 403) return "auth";
	if (status === 429) return "rate_limit";
	if (status >= 500) return "server";
	return "invalid_request";
}

const SYSTEM_PROMPT =
	"You are a concise durable agent running on Tardigrade (Blood Wasm + Cloudflare Durable Objects). Use tools when helpful. When asked to write or run a durable workflow, call workflow_run with a JavaScript async body using the libraries time.get(), math.add({ a, b }), notes.set({ key, value }), notes.get({ key }), Promise.all([...]), await sleep(ms), await receive(name, { timeoutMs }), await now(), and return a JSON-serializable result.";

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
	{
		type: "function",
		function: {
			name: "workflow_run",
			description:
				"Run a durable JavaScript workflow inside an isolated Dynamic Worker sandbox. Available globals: input, time.get(), math.add({a,b}), notes.set({key,value}), notes.get({key}), Promise.all([...]), await sleep(ms), await receive(nameOrNames, {timeoutMs?}), await now(). Return a value to complete.",
			parameters: {
				type: "object",
				properties: {
					script: { type: "string", description: "JavaScript async function body." },
					input: { type: "object", description: "Optional JSON input object." },
				},
				required: ["script"],
			},
		},
	},
	{
		type: "function",
		function: {
			name: "threads_describe",
			description: "Inspect columns, distinct event types, counts, and seq ranges in this thread's EventLog.",
			parameters: {
				type: "object",
				properties: {
					event_type: { type: "string" },
					limit: { type: "integer" },
				},
			},
		},
	},
	{
		type: "function",
		function: {
			name: "threads_search",
			description: "Run an SQLite FTS5 full-text search over this thread's durable EventLog.",
			parameters: {
				type: "object",
				properties: {
					query: { type: "string" },
					event_type: { type: "string" },
					from_seq: { type: "integer" },
					through_seq: { type: "integer" },
					limit: { type: "integer" },
				},
				required: ["query"],
			},
		},
	},
	{
		type: "function",
		function: {
			name: "threads_query",
			description: "Execute a read-only SQL SELECT query over this thread's events table (columns: seq, port, name, payload, settle_seq, settle_atom, settle_port).",
			parameters: {
				type: "object",
				properties: {
					sql: { type: "string" },
					max_rows: { type: "integer" },
					max_bytes: { type: "integer" },
				},
				required: ["sql"],
			},
		},
	},
];

interface WorkflowEventRow {
	seq: number;
	name: string;
	data: Record<string, unknown>;
}

interface WorkflowSnapshot {
	status: "Idle" | "Running" | "Waiting" | "Completed" | "Failed";
	script: string;
	input: string;
	results: CallResult[];
	pendingWait: { id: number; signals: string[]; fire_at_ms: number | null } | null;
	bufferedSignals: Array<{ name: string; payload: unknown }>;
	output: string;
	error: string;
	events: WorkflowEventRow[];
}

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
			CREATE TABLE IF NOT EXISTS workflow_events (
				seq INTEGER PRIMARY KEY AUTOINCREMENT,
				name TEXT NOT NULL,
				data_json TEXT NOT NULL
			);
		`);
	}

	private appendWorkflowEvent(name: string, data: Record<string, unknown>) {
		this.ctx.storage.sql.exec(
			"INSERT INTO workflow_events (name, data_json) VALUES (?, ?)",
			name,
			JSON.stringify(data),
		);
	}

	private reduceWorkflow(): WorkflowSnapshot {
		const rows = this.ctx.storage.sql
			.exec<{ seq: number; name: string; data_json: string }>(
				"SELECT seq, name, data_json FROM workflow_events ORDER BY seq ASC",
			)
			.toArray();

		const events: WorkflowEventRow[] = rows.map((r) => ({
			seq: r.seq,
			name: r.name,
			data: JSON.parse(r.data_json) as Record<string, unknown>,
		}));

		const state: WorkflowSnapshot = {
			status: "Idle",
			script: "",
			input: "{}",
			results: [],
			pendingWait: null,
			bufferedSignals: [],
			output: "",
			error: "",
			events,
		};

		const pendingMethods = new Map<number, string>();

		for (const ev of events) {
			const d = ev.data;
			if (ev.name === "WorkflowStarted") {
				state.status = "Running";
				state.script = String(d.script ?? "");
				state.input = String(d.input ?? "{}");
				state.results = [];
				state.pendingWait = null;
				state.output = "";
				state.error = "";
				pendingMethods.clear();
			} else if (ev.name === "MethodCalled") {
				const calls = (d.calls as Array<{ id: number; method: string }>) ?? [];
				for (const c of calls) pendingMethods.set(c.id, c.method);
			} else if (ev.name === "MethodReturned") {
				const id = Number(d.id);
				const method = pendingMethods.get(id) ?? "";
				pendingMethods.delete(id);
				state.results.push({ id, method, outcome: { Ok: { output: String(d.output ?? "") } } });
			} else if (ev.name === "MethodFailed") {
				const id = Number(d.id);
				const method = pendingMethods.get(id) ?? "";
				pendingMethods.delete(id);
				state.results.push({ id, method, outcome: { Err: { error: String(d.error ?? "") } } });
			} else if (ev.name === "WaitStarted") {
				const id = Number(d.id);
				const signals = (d.signals as string[]) ?? [];
				const fire_at_ms = d.fire_at_ms === null || d.fire_at_ms === undefined ? null : Number(d.fire_at_ms);
				const matchIdx = state.bufferedSignals.findIndex((s) => signals.includes(s.name));
				if (matchIdx >= 0) {
					const hit = state.bufferedSignals.splice(matchIdx, 1)[0]!;
					state.results.push({
						id,
						method: "__wait",
						outcome: {
							Ok: { output: JSON.stringify({ kind: "signal", name: hit.name, payload: hit.payload }) },
						},
					});
				} else {
					state.status = "Waiting";
					state.pendingWait = { id, signals, fire_at_ms };
				}
			} else if (ev.name === "TimerFired") {
				const id = Number(d.id);
				if (state.pendingWait && state.pendingWait.id === id) {
					state.pendingWait = null;
					state.results.push({
						id,
						method: "__wait",
						outcome: { Ok: { output: JSON.stringify({ kind: "timeout" }) } },
					});
					state.status = "Running";
				}
			} else if (ev.name === "SignalReceived") {
				const name = String(d.name ?? "");
				const payload = d.payload ?? null;
				if (state.pendingWait && state.pendingWait.signals.includes(name)) {
					const id = state.pendingWait.id;
					state.pendingWait = null;
					state.results.push({
						id,
						method: "__wait",
						outcome: { Ok: { output: JSON.stringify({ kind: "signal", name, payload }) } },
					});
					state.status = "Running";
				} else {
					state.bufferedSignals.push({ name, payload });
				}
			} else if (ev.name === "WorkflowCompleted") {
				state.status = "Completed";
				state.pendingWait = null;
				state.output = String(d.output ?? "");
			} else if (ev.name === "WorkflowFailed") {
				state.status = "Failed";
				state.pendingWait = null;
				state.error = String(d.error ?? "");
			}
		}

		return state;
	}

	private invokeLibraryMethod(qualified: string, argJson: string): { ok: true; output: string } | { ok: false; error: string } {
		let parsed: Record<string, unknown> = {};
		try {
			parsed = JSON.parse(argJson || "{}") as Record<string, unknown>;
		} catch {
			parsed = {};
		}
		if (qualified === "clock.now") return { ok: true, output: String(Date.now()) };
		if (qualified === "time.get") return { ok: true, output: JSON.stringify(new Date().toISOString()) };
		if (qualified === "math.add") {
			return { ok: true, output: JSON.stringify(Number(parsed.a ?? 0) + Number(parsed.b ?? 0)) };
		}
		if (qualified === "notes.set") {
			const key = String(parsed.key ?? "");
			const value = typeof parsed.value === "string" ? parsed.value : JSON.stringify(parsed.value ?? "");
			this.ctx.storage.sql.exec("INSERT OR REPLACE INTO notes (key, value) VALUES (?, ?)", key, value);
			return { ok: true, output: JSON.stringify({ saved: key }) };
		}
		if (qualified === "notes.get") {
			const key = String(parsed.key ?? "");
			const rows = this.ctx.storage.sql
				.exec<{ value: string }>("SELECT value FROM notes WHERE key = ?", key)
				.toArray();
			return { ok: true, output: JSON.stringify(rows.length > 0 ? rows[0]!.value : null) };
		}
		return { ok: false, error: `unknown library method: ${qualified}` };
	}

	private async driveWorkflow(maxRounds = 16): Promise<WorkflowSnapshot> {
		for (let round = 0; round < maxRounds; round++) {
			const wf = this.reduceWorkflow();
			if (wf.status !== "Running") {
				if (wf.pendingWait?.fire_at_ms !== null && wf.pendingWait?.fire_at_ms !== undefined) {
					await this.ctx.storage.setAlarm(wf.pendingWait.fire_at_ms);
				}
				return wf;
			}
			const outcome = await runWorkflowInDynamicWorker(this.env.LOADER, {
				script: wf.script,
				input: wf.input,
				results: wf.results,
				libraries: WORKFLOW_LIBRARIES,
			});
			if (outcome.kind === "Completed") {
				this.appendWorkflowEvent("WorkflowCompleted", { output: outcome.output });
				return this.reduceWorkflow();
			}
			if (outcome.kind === "Failed") {
				this.appendWorkflowEvent("WorkflowFailed", { error: outcome.error });
				return this.reduceWorkflow();
			}
			if (outcome.kind === "Wait") {
				const fire_at_ms = outcome.timeout_ms !== null ? Date.now() + outcome.timeout_ms : null;
				this.appendWorkflowEvent("WaitStarted", {
					id: outcome.id,
					signals: outcome.signals,
					fire_at_ms,
				});
				const after = this.reduceWorkflow();
				if (after.pendingWait?.fire_at_ms !== null && after.pendingWait?.fire_at_ms !== undefined) {
					await this.ctx.storage.setAlarm(after.pendingWait.fire_at_ms);
				}
				if (after.status !== "Running") return after;
				continue;
			}
			if (outcome.kind === "Calls") {
				this.appendWorkflowEvent("MethodCalled", { calls: outcome.calls });
				for (const c of outcome.calls) {
					const res = this.invokeLibraryMethod(c.method, c.arg);
					if (res.ok) {
						this.appendWorkflowEvent("MethodReturned", { id: c.id, output: res.output });
					} else {
						this.appendWorkflowEvent("MethodFailed", { id: c.id, error: res.error });
					}
				}
			}
		}
		return this.reduceWorkflow();
	}

	private async runTool(tc: ToolCall): Promise<string> {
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
		if (tc.name === "workflow_run") {
			const script = String(parsed.script ?? "");
			const input = JSON.stringify(parsed.input ?? {});
			this.appendWorkflowEvent("WorkflowStarted", { script, input });
			const wf = await this.driveWorkflow();
			return JSON.stringify({
				status: wf.status,
				output: wf.output || undefined,
				error: wf.error || undefined,
				pendingWait: wf.pendingWait,
				eventCount: wf.events.length,
			});
		}
		if (tc.name === "threads_describe") {
			return JSON.stringify(
				this.describeThread(
					typeof parsed.event_type === "string" ? parsed.event_type : undefined,
					typeof parsed.limit === "number" ? parsed.limit : undefined,
				),
			);
		}
		if (tc.name === "threads_search") {
			try {
				return JSON.stringify(
					this.searchThread({
						query: String(parsed.query ?? ""),
						event_type: typeof parsed.event_type === "string" ? parsed.event_type : undefined,
						from_seq: typeof parsed.from_seq === "number" ? parsed.from_seq : undefined,
						through_seq: typeof parsed.through_seq === "number" ? parsed.through_seq : undefined,
						limit: typeof parsed.limit === "number" ? parsed.limit : undefined,
					}),
				);
			} catch (err) {
				return JSON.stringify({ error: err instanceof Error ? err.message : String(err) });
			}
		}
		if (tc.name === "threads_query") {
			try {
				return JSON.stringify(
					this.queryThread({
						sql: String(parsed.sql ?? ""),
						max_rows: typeof parsed.max_rows === "number" ? parsed.max_rows : undefined,
						max_bytes: typeof parsed.max_bytes === "number" ? parsed.max_bytes : undefined,
					}),
				);
			} catch (err) {
				return JSON.stringify({ error: err instanceof Error ? err.message : String(err) });
			}
		}
		return `unknown tool: ${tc.name}`;
	}

	private async callOpenAi(
		modelOverride?: string,
		baseUrlOverride?: string,
	): Promise<{ text: string; tool_calls: ToolCall[] }> {
		const apiKey = this.env.OPENAI_API_KEY;
		if (!apiKey) {
			throw new ModelCallError("auth", "OPENAI_API_KEY secret is not configured on this Worker");
		}
		const baseUrl = (baseUrlOverride || this.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");
		const model = modelOverride || this.env.OPENAI_MODEL || "gpt-4o-mini";

		let resp: Response;
		try {
			resp = await fetch(`${baseUrl}/chat/completions`, {
				method: "POST",
				signal: AbortSignal.timeout(DEFAULT_MODEL_TIMEOUT_MS),
				headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
				body: JSON.stringify({ model, messages: toOpenAiMessages(this.messages), tools: TOOL_DEFS }),
			});
		} catch (err) {
			const isTimeout = err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
			const msg = err instanceof Error ? err.message : String(err);
			throw new ModelCallError(isTimeout ? "timeout" : "transport", `OpenAI request failed: ${msg}`);
		}
		if (!resp.ok) {
			const body = (await resp.text()).slice(0, 500);
			throw new ModelCallError(classifyHttpStatus(resp.status), `OpenAI API ${resp.status}: ${body}`, resp.status);
		}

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
		const wf = this.reduceWorkflow();
		if (wf.pendingWait?.fire_at_ms !== null && wf.pendingWait?.fire_at_ms !== undefined && Date.now() >= wf.pendingWait.fire_at_ms) {
			this.appendWorkflowEvent("TimerFired", { id: wf.pendingWait.id });
			await this.driveWorkflow();
		}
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
			} catch (err) {
				if (err instanceof ModelCallError && !err.retryable) {
					await this.ctx.storage.deleteAlarm();
				}
				console.error("AgentDO alarm failed:", err);
			} finally {
				this.inFlight = false;
			}
			return;
		}
		await this.ctx.storage.deleteAlarm();
	}

	override async fetch(request: Request): Promise<Response> {
		try {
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

			if (request.method === "GET" && url.pathname.endsWith("/workflow")) {
				return Response.json(this.reduceWorkflow());
			}

			if (request.method === "POST" && url.pathname.endsWith("/workflow/signal")) {
				const body = (await request.json()) as { name?: string; payload?: unknown };
				const name = body.name ?? "";
				if (!name) return Response.json({ error: "missing signal name" }, { status: 400 });
				this.appendWorkflowEvent("SignalReceived", { name, payload: body.payload ?? null });
				const wf = await this.driveWorkflow();
				return Response.json(wf);
			}

			if (request.method === "DELETE") {
				this.ctx.storage.sql.exec("DELETE FROM notes; DELETE FROM workflow_events;");
				await this.clearState();
				return Response.json({ ok: true, cleared: true });
			}

			if (request.method === "POST" && url.pathname.endsWith("/message")) {
				const t0 = performance.now();
				let body: { text?: string; model?: string; base_url?: string };
				try {
					body = (await request.json()) as { text?: string; model?: string; base_url?: string };
				} catch {
					return Response.json({ error: "invalid JSON body", kind: "invalid_request" }, { status: 400 });
				}
				const text = body.text ?? "";
				if (!text) return Response.json({ error: "missing text", kind: "invalid_request" }, { status: 400 });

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
								const output = await this.runTool(tc);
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
				} catch (err) {
					if (err instanceof ModelCallError) {
						if (!err.retryable) await this.ctx.storage.deleteAlarm();
						const status = err.kind === "timeout" ? 504 : err.kind === "invalid_request" ? 400 : 502;
						return Response.json(
							{
								error: err.message,
								kind: err.kind,
								upstreamStatus: err.upstreamStatus ?? null,
								retryable: err.retryable,
								rounds,
								events: this.eventCount(),
								elapsedMs: Math.round(performance.now() - t0),
							},
							{ status },
						);
					}
					throw err;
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
		} catch (err) {
			const msg = err instanceof Error ? err.message : String(err);
			return Response.json({ error: msg, kind: "internal" }, { status: 500 });
		}
	}
}

export default {
	async fetch(request: Request, env: Env): Promise<Response> {
		try {
			const url = new URL(request.url);
			if (url.pathname === "/health" || url.pathname === "/") {
				return Response.json({
					ok: true,
					runtime: "tardigrade-blood-wasm-do",
					endpoints: [
						"POST /agent/:id/message",
						"GET /agent/:id/history",
						"GET /agent/:id/workflow",
						"POST /agent/:id/workflow/signal",
						"DELETE /agent/:id",
					],
				});
			}
			const match = url.pathname.match(/^\/agent\/([^/]+)(\/.*)?$/);
			if (match) return await env.AGENT.getByName(match[1]!).fetch(request);
			return Response.json({ error: "not found" }, { status: 404 });
		} catch (err) {
			const msg = err instanceof Error ? err.message : String(err);
			return Response.json({ error: msg, kind: "internal" }, { status: 500 });
		}
	},
};
