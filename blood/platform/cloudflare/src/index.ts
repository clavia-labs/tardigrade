import { DurableObject } from "cloudflare:workers";
export {
	DEFAULT_MAX_MICROTASK_TICKS,
	buildWorkflowModuleSource,
	normalizeCode,
	runWorkflowInDynamicWorker,
	type CallOutcome,
	type CallResult,
	type RunScriptRequest,
	type ScriptOutcome,
	type WorkerLoader,
	type WorkflowCall,
} from "./sandbox.ts";

export const DEFAULT_MODEL_TIMEOUT_MS = 120_000;
export const DEFAULT_CONTEXT_WINDOW_TOKENS = 128_000;
export const DEFAULT_COMPACT_AT_PERCENT = 80;
export const DEFAULT_COMPACT_TO_PERCENT = 50;
export const DEFAULT_CHARS_PER_TOKEN = 4;
export const DEFAULT_TOOL_OUTPUT_TOKEN_LIMIT = 10_000;
export const DEFAULT_USER_MESSAGE_TOKEN_LIMIT = 262_144;
export const DEFAULT_READ_LIMIT = 8_192;

export interface BloodExports {
	memory: WebAssembly.Memory;
	blood_alloc(size: number, align: number): number;
	blood_free(ptr: number, size: number): void;
	tdg_drive(
		sessPtr: number,
		sessLen: number,
		inPtr: number,
		inLen: number,
		outPtr: number,
		outLen: number,
		neededPtr: number,
	): number;
}

export interface TardigradeEnv {
	OPENAI_API_KEY?: string;
	OPENAI_BASE_URL?: string;
	OPENAI_MODEL?: string;
	OPENAI_CONTEXT_WINDOW?: string;
}

type HostIo =
	| { op: "sql"; sql: string; params: unknown[]; fts?: boolean }
	| { op: "fetch"; url: string; body: string }
	| {
			op: "fetch_chat";
			url: string;
			model: string;
			system: string;
			summary: string;
			compacted_up_to: number;
			tool_output_token_limit?: number;
			user_message_token_limit?: number;
			tools: unknown[];
	  }
	| { op: "tool"; id: string; name: string; arg: string }
	| { op: "alarm"; at_ms: number | null }
	| { op: "respond"; status: number; body: string };

const enc = new TextEncoder();
const dec = new TextDecoder();
const COMMA_BYTES = enc.encode(",");

function utf8Floor(bytes: Uint8Array, pos: number): number {
	let p = Math.min(pos, bytes.length);
	while (p > 0 && p < bytes.length && (bytes[p]! & 0xc0) === 0x80) p--;
	return p;
}

function utf8Ceil(bytes: Uint8Array, pos: number): number {
	let p = Math.min(pos, bytes.length);
	while (p < bytes.length && (bytes[p]! & 0xc0) === 0x80) p++;
	return p;
}

function clipHeadTail(text: string, tokenLimit: number, seq: number): string {
	if (tokenLimit <= 0) return text;
	const maxBytes = tokenLimit * DEFAULT_CHARS_PER_TOKEN;
	const bytes = enc.encode(text);
	if (bytes.length <= maxBytes) return text;
	const half = Math.floor(maxBytes / 2);
	const headEnd = utf8Floor(bytes, half);
	const tailStart = utf8Ceil(bytes, bytes.length - (maxBytes - half));
	const omittedBytes = Math.max(0, tailStart - headEnd);
	const omittedTokens = Math.ceil(omittedBytes / DEFAULT_CHARS_PER_TOKEN);
	const head = dec.decode(bytes.subarray(0, headEnd));
	const tail = dec.decode(bytes.subarray(tailStart));
	return `${head}\n\n[... ${omittedTokens} tokens omitted ...]\n\n${tail}\n\n[truncated: omitted ${omittedTokens} tokens (bytes ${headEnd}..${tailStart} of ${bytes.length}) at events.seq=${seq} (limit ${tokenLimit} tokens). Read middle: threads_read(seq=${seq}, offset=${headEnd}, limit=${DEFAULT_READ_LIMIT}) or search: threads_search(query="...", from_seq=${seq}, through_seq=${seq})]`;
}

function encodeEventAsOpenAiBytes(
	seq: number,
	name: string,
	payload: string,
	toolTokenLimit: number,
	userTokenLimit: number,
): Uint8Array | null {
	try {
		const obj = JSON.parse(payload) as Record<string, Record<string, unknown>>;
		if (name === "MessageReceived" && obj.MessageReceived) {
			const raw = String(obj.MessageReceived.text ?? "");
			return enc.encode(JSON.stringify({ role: "user", content: clipHeadTail(raw, userTokenLimit, seq) }));
		}
		if (name === "ModelReturned" && obj.ModelReturned) {
			const rawCalls = Array.isArray(obj.ModelReturned.tool_calls) ? obj.ModelReturned.tool_calls : [];
			const text = String(obj.ModelReturned.text ?? "");
			const msg: Record<string, unknown> = {
				role: "assistant",
				content: text === "" && rawCalls.length > 0 ? null : text,
			};
			if (rawCalls.length > 0) {
				msg.tool_calls = rawCalls.map((tc) => {
					const t = tc as Record<string, unknown>;
					return {
						id: String(t.id ?? ""),
						type: "function",
						function: { name: String(t.name ?? ""), arguments: String(t.arg ?? "{}") },
					};
				});
			}
			return enc.encode(JSON.stringify(msg));
		}
		if (name === "ToolReturned" && obj.ToolReturned) {
			const raw = String(obj.ToolReturned.output ?? "");
			return enc.encode(
				JSON.stringify({
					role: "tool",
					tool_call_id: String(obj.ToolReturned.call_id ?? ""),
					content: clipHeadTail(raw, toolTokenLimit, seq),
				}),
			);
		}
	} catch {
		return null;
	}
	return null;
}

function decodeDriveWire(buf: Uint8Array): { session: Uint8Array; io: HostIo } {
	const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
	let at = 0;
	const sessLen = dv.getUint32(at, true);
	at += 4;
	const session = buf.slice(at, at + sessLen);
	at += sessLen;
	const opLen = dv.getUint32(at, true);
	at += 4;
	const io = JSON.parse(dec.decode(buf.subarray(at, at + opLen))) as HostIo;
	return { session, io };
}

/**
 * TardigradeDO is the thin Cloudflare Durable Object transport shell over Blood Wasm (`tdg_drive`).
 * Blood Wasm owns the actor graph, OpenAI codec, compaction, and threads SQL;
 * this class only executes `sql`, `fetch`, `fetch_chat`, `alarm`, and `respond` HostIo commands.
 */
export abstract class TardigradeDO<E extends TardigradeEnv = TardigradeEnv> extends DurableObject<E> {
	static wasm: WebAssembly.Module;
	protected ex: BloodExports;
	protected modelTimeoutMs = DEFAULT_MODEL_TIMEOUT_MS;
	private ftsReady = false;
	private encodedMsgs: Uint8Array[] = [];
	private encodedFrom = -1;
	private encodedPolicyKey = "";
	private outCap = 131072;
	private outPtr = 0;
	private neededPtr = 0;

	constructor(ctx: DurableObjectState, env: E, wasmModule?: WebAssembly.Module) {
		super(ctx, env);
		const mod = wasmModule ?? (new.target as typeof TardigradeDO).wasm;
		if (!mod) throw new Error(`${new.target.name}.wasm WebAssembly.Module is not set`);
		const inst = new WebAssembly.Instance(mod, {});
		this.ex = inst.exports as unknown as BloodExports;
		this.outPtr = this.ex.blood_alloc(this.outCap, 16);
		this.neededPtr = this.ex.blood_alloc(8, 8);
		this.ctx.storage.sql.exec(`
			CREATE TABLE IF NOT EXISTS events (
				seq INTEGER PRIMARY KEY AUTOINCREMENT,
				port TEXT NOT NULL,
				name TEXT NOT NULL,
				payload TEXT NOT NULL,
				settle_seq INTEGER,
				settle_atom TEXT,
				settle_port TEXT
			);
			CREATE UNIQUE INDEX IF NOT EXISTS uniq_settle
				ON events (settle_seq, settle_atom, settle_port)
				WHERE settle_seq IS NOT NULL;
			CREATE INDEX IF NOT EXISTS idx_events_port_seq ON events (port, seq);
			CREATE TABLE IF NOT EXISTS checkpoints (
				id INTEGER PRIMARY KEY CHECK (id = 1),
				payload TEXT NOT NULL
			);
		`);
	}

	private ensureFts() {
		if (this.ftsReady) return;
		this.ctx.storage.sql.exec(`
			CREATE VIRTUAL TABLE IF NOT EXISTS events_fts
				USING fts5(name, payload, content='events', content_rowid='seq');
			CREATE TRIGGER IF NOT EXISTS events_ai AFTER INSERT ON events BEGIN
				INSERT INTO events_fts(rowid, name, payload) VALUES (new.seq, new.name, new.payload);
			END;
			INSERT INTO events_fts(events_fts) VALUES('rebuild');
		`);
		this.ftsReady = true;
	}

	private ensureOut(size: number) {
		if (size <= this.outCap) return;
		this.ex.blood_free(this.outPtr, this.outCap);
		this.outCap = Math.max(size, this.outCap * 2);
		this.outPtr = this.ex.blood_alloc(this.outCap, 16);
	}

	private wasmDrive(session: Uint8Array, inputJson: string): { session: Uint8Array; io: HostIo } {
		const inBytes = enc.encode(inputJson);
		const sessPtr = session.length > 0 ? this.ex.blood_alloc(session.length, 16) : 0;
		const inPtr = this.ex.blood_alloc(Math.max(1, inBytes.length), 16);
		try {
			if (session.length > 0) {
				new Uint8Array(this.ex.memory.buffer, sessPtr, session.length).set(session);
			}
			new Uint8Array(this.ex.memory.buffer, inPtr, inBytes.length).set(inBytes);

			let rc = this.ex.tdg_drive(
				sessPtr,
				session.length,
				inPtr,
				inBytes.length,
				this.outPtr,
				this.outCap,
				this.neededPtr,
			);
			const dv = new DataView(this.ex.memory.buffer);
			let needed = Number(dv.getBigUint64(this.neededPtr, true));
			if (rc === -1) {
				this.ensureOut(needed);
				rc = this.ex.tdg_drive(
					sessPtr,
					session.length,
					inPtr,
					inBytes.length,
					this.outPtr,
					this.outCap,
					this.neededPtr,
				);
				needed = Number(new DataView(this.ex.memory.buffer).getBigUint64(this.neededPtr, true));
			}
			if (rc !== 0) throw new Error(`tdg_drive failed with code ${rc}`);
			return decodeDriveWire(new Uint8Array(this.ex.memory.buffer, this.outPtr, needed).slice());
		} finally {
			if (sessPtr !== 0) this.ex.blood_free(sessPtr, session.length);
			this.ex.blood_free(inPtr, Math.max(1, inBytes.length));
		}
	}

	private execSql(sql: string, params: unknown[], fts?: boolean): unknown[] {
		if (fts) this.ensureFts();
		if (params.length === 0) {
			return this.ctx.storage.sql.exec(sql).toArray();
		}
		if (sql.includes("; ")) {
			let rows: unknown[] = [];
			this.ctx.storage.transactionSync(() => {
				let offset = 0;
				for (const stmt of sql.split("; ")) {
					const trimmed = stmt.trim();
					if (!trimmed) continue;
					const count = (trimmed.match(/\?/g) ?? []).length;
					const slice = params.slice(offset, offset + count);
					offset += count;
					rows = this.ctx.storage.sql.exec(trimmed, ...slice).toArray();
				}
			});
			return rows;
		}
		return this.ctx.storage.sql.exec(sql, ...params).toArray();
	}

	private syncEncodedMessages(
		compactedUpTo: number,
		toolTokenLimit: number,
		userTokenLimit: number,
	): Uint8Array[] {
		const policyKey = `${toolTokenLimit}:${userTokenLimit}`;
		if (this.encodedFrom !== compactedUpTo || this.encodedPolicyKey !== policyKey) {
			this.encodedMsgs = [];
			this.encodedFrom = compactedUpTo;
			this.encodedPolicyKey = policyKey;
		}
		const offset = this.encodedFrom + this.encodedMsgs.length;
		const rows = this.ctx.storage.sql
			.exec<{ seq: number; name: string; payload: string }>(
				"SELECT seq, name, payload FROM events WHERE port = 'messages' ORDER BY seq ASC LIMIT -1 OFFSET ?",
				offset,
			)
			.toArray();
		for (const r of rows) {
			const b = encodeEventAsOpenAiBytes(r.seq, r.name, r.payload, toolTokenLimit, userTokenLimit);
			if (b) this.encodedMsgs.push(b);
		}
		return this.encodedMsgs;
	}

	private async runFetch(url: string, body: string | ReadableStream<Uint8Array>): Promise<string> {
		const isLocal = url.startsWith("http://127.0.0.1") || url.startsWith("http://localhost");
		const apiKey = this.env.OPENAI_API_KEY || (isLocal ? "local" : "");
		if (!apiKey) {
			return JSON.stringify({ kind: "http", status: 401, body: "OPENAI_API_KEY secret is not configured on this Worker" });
		}
		try {
			const resp = await fetch(url, {
				method: "POST",
				signal: AbortSignal.timeout(this.modelTimeoutMs),
				headers: {
					"content-type": "application/json",
					authorization: `Bearer ${apiKey}`,
				},
				body,
			});
			return JSON.stringify({ kind: "http", status: resp.status, body: await resp.text() });
		} catch (err) {
			const isTimeout = err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
			return JSON.stringify({
				kind: "http",
				status: isTimeout ? 504 : 0,
				body: err instanceof Error ? err.message : String(err),
			});
		}
	}

	protected async drive(initialReq: Record<string, unknown>): Promise<Response> {
		if (initialReq.kind === "delete") {
			this.encodedMsgs = [];
			this.encodedFrom = -1;
		}
		const envWindow = Number(this.env.OPENAI_CONTEXT_WINDOW);
		let session: Uint8Array = new Uint8Array(0);
		let input = JSON.stringify({
			now_ms: Date.now(),
			now_iso: new Date().toISOString(),
			model: this.env.OPENAI_MODEL || "gpt-4o-mini",
			base_url: this.env.OPENAI_BASE_URL || "https://api.openai.com/v1",
			...(Number.isSafeInteger(envWindow) && envWindow > 0 ? { context_window_tokens: envWindow } : {}),
			...initialReq,
		});

		for (let step = 0; step < 256; step++) {
			const next = this.wasmDrive(session, input);
			session = next.session;
			const io = next.io;

			if (io.op === "respond") {
				return new Response(io.body, {
					status: io.status,
					headers: {
						"content-type": "application/json",
						"x-wasm-memory-bytes": String(this.ex.memory.buffer.byteLength),
					},
				});
			}
			if (io.op === "sql") {
				try {
					const rows = this.execSql(io.sql, io.params ?? [], io.fts);
					input = JSON.stringify({ kind: "sql", rows_json: JSON.stringify(rows) });
				} catch (err) {
					input = JSON.stringify({
						kind: "sql_err",
						error: err instanceof Error ? err.message : String(err),
					});
				}
			} else if (io.op === "fetch") {
				input = await this.runFetch(io.url, io.body);
			} else if (io.op === "fetch_chat") {
				const msgs = this.syncEncodedMessages(
					io.compacted_up_to,
					io.tool_output_token_limit ?? DEFAULT_TOOL_OUTPUT_TOKEN_LIMIT,
					io.user_message_token_limit ?? DEFAULT_USER_MESSAGE_TOKEN_LIMIT,
				);
				const head = enc.encode(
					`{"model":${JSON.stringify(io.model)},"messages":[${JSON.stringify({ role: "system", content: io.system })}`,
				);
				const sumBytes = io.summary
					? enc.encode(JSON.stringify({ role: "system", content: `Conversation summary: ${io.summary}` }))
					: null;
				const tail = enc.encode(`],"tools":${JSON.stringify(io.tools)}}`);
				const count = msgs.length;
				const body = new ReadableStream<Uint8Array>({
					start(controller) {
						controller.enqueue(head);
						if (sumBytes) {
							controller.enqueue(COMMA_BYTES);
							controller.enqueue(sumBytes);
						}
						for (let i = 0; i < count; i++) {
							controller.enqueue(COMMA_BYTES);
							controller.enqueue(msgs[i]!);
						}
						controller.enqueue(tail);
						controller.close();
					},
				});
				input = await this.runFetch(io.url, body);
			} else if (io.op === "tool") {
				const output = await this.handleTool(io.name, io.arg);
				input = JSON.stringify({ kind: "tool", body: output });
			} else if (io.op === "alarm") {
				if (io.at_ms !== null) {
					await this.ctx.storage.setAlarm(io.at_ms);
				} else {
					await this.ctx.storage.deleteAlarm();
				}
				input = JSON.stringify({ kind: "ok" });
			}
		}
		return Response.json({ error: "host io limit exceeded", kind: "internal" }, { status: 500 });
	}

	protected async handleTool(name: string, _arg: string): Promise<string> {
		return `unknown tool: ${name}`;
	}

	async call<T = unknown>(kind: string, payload: Record<string, unknown> = {}): Promise<T> {
		const resp = await this.drive({ kind, ...payload });
		const data = (await resp.json()) as T;
		if (!resp.ok) {
			const msg =
				typeof data === "object" && data !== null && "error" in data
					? String((data as { error: unknown }).error)
					: `actor call "${kind}" failed with status ${resp.status}`;
			throw new Error(msg);
		}
		return data;
	}

	override async alarm(): Promise<void> {
		await this.drive({ kind: "alarm" });
	}

	override async fetch(request: Request): Promise<Response> {
		try {
			const url = new URL(request.url);
			if (request.method === "GET" && url.pathname.endsWith("/history")) {
				const limit = Number(url.searchParams.get("limit")) || 0;
				return await this.drive({ kind: "history", limit });
			}
			if (request.method === "DELETE") {
				return await this.drive({ kind: "delete" });
			}
			if (request.method === "POST") {
				let body: Record<string, unknown>;
				try {
					body = (await request.json()) as Record<string, unknown>;
				} catch {
					return Response.json({ error: "invalid JSON body", kind: "invalid_request" }, { status: 400 });
				}
				const action = url.pathname.split("/").filter(Boolean).pop() ?? "message";
				return await this.drive({ kind: action, ...body });
			}
			return Response.json({ error: "not found" }, { status: 404 });
		} catch (err) {
			const msg = err instanceof Error ? err.message : String(err);
			return Response.json({ error: msg, kind: "internal" }, { status: 500 });
		}
	}
}

export const DEFAULT_ACTOR_BINDING = "ACTORS";
export const DEFAULT_ACTOR_PREFIX = "/v1/actors";

export interface HostOptions {
	binding?: string;
	prefix?: string;
}

/**
 * host wraps a compiled Blood actor WebAssembly module as a Cloudflare Worker
 * exporting a SQLite-backed Durable Object class (`ActorObject`) and a `fetch` handler.
 * Use `export default worker` for standalone HTTP hosting, or export only `ActorObject`
 * and invoke it via native Cloudflare DO RPC (`stub.call(kind, payload)`).
 */
export function host(wasmModule: WebAssembly.Module, options: HostOptions = {}) {
	const binding = options.binding ?? DEFAULT_ACTOR_BINDING;
	const cleanPrefix = (options.prefix ?? DEFAULT_ACTOR_PREFIX).replace(/\/+$/, "");
	const re = new RegExp(`^${cleanPrefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/([^/]+)(/.*)?$`);

	class ActorObject<E extends TardigradeEnv = TardigradeEnv> extends TardigradeDO<E> {
		static override wasm = wasmModule;
	}

	return {
		ActorObject,
		async fetch(request: Request, env: Record<string, unknown>): Promise<Response> {
			try {
				const url = new URL(request.url);
				if (url.pathname === "/health" || url.pathname === "/") {
					return Response.json({ ok: true, runtime: "tardigrade-blood-wasm-do", prefix: cleanPrefix });
				}
				const match = url.pathname.match(re);
				if (match) {
					const ns = env[binding] as DurableObjectNamespace | undefined;
					if (!ns) return Response.json({ error: `missing binding: ${binding}` }, { status: 500 });
					return await ns.getByName(match[1]!).fetch(request);
				}
				return Response.json({ error: "not found" }, { status: 404 });
			} catch (err) {
				const msg = err instanceof Error ? err.message : String(err);
				return Response.json({ error: msg, kind: "internal" }, { status: 500 });
			}
		},
	};
}
