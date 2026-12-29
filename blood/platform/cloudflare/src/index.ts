import { DurableObject } from "cloudflare:workers";

export const DEFAULT_FETCH_TIMEOUT_MS = 120_000;
export const DEFAULT_MAX_IO_STEPS = 256;
export const DEFAULT_MAX_STREAM_CHUNKS = 100_000;
export const DEFAULT_ACTOR_BINDING = "ACTORS";
export const DEFAULT_LOADER_BINDING = "LOADER";
export const DEFAULT_ACTOR_PREFIX = "/v1/actors";

export type SandboxRunner = (
	loader: unknown,
	req: {
		script: string;
		input: string;
		results: unknown[];
		libraries: string[];
	},
) => Promise<unknown>;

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

export type FetchBodyPart =
	| { text: string }
	| { buf: string; item_prefix?: string; item_sep?: string };

export type HostIo =
	| { op: "sql"; sql: string; params?: unknown[]; fts?: boolean }
	| { op: "buf_info"; key: string }
	| { op: "buf_reset"; key: string; tag: string }
	| { op: "buf_append"; key: string; chunks: string[] }
	| {
			op: "fetch";
			method?: string;
			url: string;
			headers?: Record<string, string>;
			bearer_env?: string;
			header_env?: Record<string, string>;
			body?: string | FetchBodyPart[] | null;
			stream?: boolean;
	  }
	| { op: "fetch_read" }
	| { op: "stream_open"; status: number; headers?: Record<string, string> }
	| { op: "stream_write"; chunk: string }
	| { op: "stream_close" }
	| {
			op: "sandbox";
			script: string;
			input?: string;
			results?: unknown[];
			libraries: string[];
			loader_env?: string;
	  }
	| { op: "abort" }
	| { op: "sleep"; ms: number }
	| { op: "alarm"; at_ms: number | null }
	| { op: "respond"; status: number; headers?: Record<string, string>; body: string };

function parseRetryAfterMs(header: string | null): number | undefined {
	if (!header) return undefined;
	const secs = Number(header.trim());
	if (Number.isFinite(secs) && secs >= 0) return Math.ceil(secs * 1000);
	const ts = Date.parse(header);
	if (Number.isFinite(ts)) return Math.max(0, ts - Date.now());
	return undefined;
}

const enc = new TextEncoder();
const dec = new TextDecoder();
const SECRET_KEY_RE = /(?:_KEY|_SECRET|_TOKEN|_PASSWORD)$/;

function publicEnvOf(env: unknown): Record<string, string> {
	const out: Record<string, string> = {};
	if (typeof env !== "object" || env === null) return out;
	for (const [k, v] of Object.entries(env as Record<string, unknown>)) {
		if (typeof v === "string" && !SECRET_KEY_RE.test(k)) {
			out[k] = v;
		}
	}
	return out;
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
 * TardigradeDO is a dumb Cloudflare Durable Object IO host over any Blood Wasm module
 * exporting `tdg_drive`. It executes only `sql`, `buf_*`, `fetch`, `alarm`, and `respond` HostIo commands.
 */
export abstract class TardigradeDO<E extends Record<string, unknown> = Record<string, unknown>> extends DurableObject<E> {
	static wasm: WebAssembly.Module;
	static sandboxRunner?: SandboxRunner;
	protected ex: BloodExports;
	protected fetchTimeoutMs = DEFAULT_FETCH_TIMEOUT_MS;
	protected maxIoSteps = DEFAULT_MAX_IO_STEPS;
	protected maxStreamChunks = DEFAULT_MAX_STREAM_CHUNKS;
	private ftsReady = false;
	private inflight = new Set<AbortController>();
	private bufs = new Map<string, { tag: string; chunks: Uint8Array[] }>();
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
			CREATE TABLE IF NOT EXISTS effect_attempts (
				seq INTEGER NOT NULL,
				atom TEXT NOT NULL,
				port TEXT NOT NULL,
				attempts INTEGER NOT NULL,
				next_at_ms INTEGER,
				last_error TEXT NOT NULL,
				PRIMARY KEY (seq, atom, port)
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

	private execBuf(io: Extract<HostIo, { op: "buf_info" | "buf_reset" | "buf_append" }>): string {
		if (io.op === "buf_info") {
			const entry = this.bufs.get(io.key);
			return JSON.stringify({ kind: "buf", tag: entry?.tag ?? "", count: entry?.chunks.length ?? 0 });
		}
		if (io.op === "buf_reset") {
			this.bufs.set(io.key, { tag: io.tag, chunks: [] });
			return JSON.stringify({ kind: "buf", tag: io.tag, count: 0 });
		}
		let entry = this.bufs.get(io.key);
		if (!entry) {
			entry = { tag: "", chunks: [] };
			this.bufs.set(io.key, entry);
		}
		for (const c of io.chunks) entry.chunks.push(enc.encode(c));
		return JSON.stringify({ kind: "buf", tag: entry.tag, count: entry.chunks.length });
	}

	private buildFetchBody(body: string | FetchBodyPart[] | null | undefined): string | ReadableStream<Uint8Array> | undefined {
		if (Array.isArray(body)) {
			const bufs = this.bufs;
			const parts = body;
			return new ReadableStream<Uint8Array>({
				start(controller) {
					for (const part of parts) {
						if ("text" in part) {
							if (part.text.length > 0) controller.enqueue(enc.encode(part.text));
						} else {
							const chunks = bufs.get(part.buf)?.chunks ?? [];
							const prefix = part.item_prefix ? enc.encode(part.item_prefix) : null;
							const sep = part.item_sep ? enc.encode(part.item_sep) : null;
							for (let i = 0; i < chunks.length; i++) {
								if (prefix) controller.enqueue(prefix);
								if (sep && i > 0) controller.enqueue(sep);
								controller.enqueue(chunks[i]!);
							}
						}
					}
					controller.close();
				},
			});
		}
		return body ?? undefined;
	}

	private async runFetch(
		io: Extract<HostIo, { op: "fetch" }>,
		signal: AbortSignal,
	): Promise<{ reply: string; reader?: ReadableStreamDefaultReader<Uint8Array> }> {
		const headers: Record<string, string> = { ...io.headers };
		if (io.bearer_env) {
			const isLocal = io.url.startsWith("http://127.0.0.1") || io.url.startsWith("http://localhost");
			const raw = this.env[io.bearer_env];
			const token = typeof raw === "string" && raw.length > 0 ? raw : isLocal ? "local" : "";
			if (!token) {
				return {
					reply: JSON.stringify({
						kind: "http",
						status: 401,
						body: `${io.bearer_env} secret is not configured on this Worker`,
					}),
				};
			}
			headers.authorization = `Bearer ${token}`;
		}
		if (io.header_env) {
			const isLocal = io.url.startsWith("http://127.0.0.1") || io.url.startsWith("http://localhost");
			for (const [headerName, envKey] of Object.entries(io.header_env)) {
				const raw = this.env[envKey];
				const val = typeof raw === "string" && raw.length > 0 ? raw : isLocal ? "local" : "";
				if (!val) {
					return {
						reply: JSON.stringify({
							kind: "http",
							status: 401,
							body: `${envKey} secret is not configured on this Worker`,
						}),
					};
				}
				headers[headerName] = val;
			}
		}
		const body = this.buildFetchBody(io.body);
		const method = io.method ?? (body !== undefined ? "POST" : "GET");
		if (body !== undefined && !headers["content-type"] && !headers["Content-Type"]) {
			headers["content-type"] = "application/json";
		}
		try {
			const resp = await fetch(io.url, {
				method,
				signal: AbortSignal.any([AbortSignal.timeout(this.fetchTimeoutMs), signal]),
				headers,
				...(body !== undefined ? { body } : {}),
			});
			if (signal.aborted) {
				return { reply: JSON.stringify({ kind: "aborted" }) };
			}
			if (io.stream && resp.ok && resp.body) {
				return {
					reply: JSON.stringify({ kind: "http_open", status: resp.status }),
					reader: resp.body.getReader(),
				};
			}
			const retryAfterMs = resp.ok ? undefined : parseRetryAfterMs(resp.headers.get("retry-after"));
			return {
				reply: JSON.stringify({
					kind: "http",
					status: resp.status,
					body: await resp.text(),
					...(retryAfterMs !== undefined ? { retry_after_ms: retryAfterMs } : {}),
				}),
			};
		} catch (err) {
			if (signal.aborted) {
				return { reply: JSON.stringify({ kind: "aborted" }) };
			}
			const isTimeout = err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
			return {
				reply: JSON.stringify({
					kind: "http",
					status: isTimeout ? 504 : 0,
					body: err instanceof Error ? err.message : String(err),
				}),
			};
		}
	}

	private async driveStep(
		io: HostIo,
		state: {
			controller: AbortController;
			reader: ReadableStreamDefaultReader<Uint8Array> | null;
			streamDec: TextDecoder | null;
			writer: WritableStreamDefaultWriter<Uint8Array> | null;
		},
	): Promise<string> {
		if (io.op === "abort") {
			for (const ac of this.inflight) {
				if (ac !== state.controller) ac.abort();
			}
			return JSON.stringify({ kind: "ok" });
		}
		if (io.op === "stream_write") {
			if (state.writer && io.chunk.length > 0) {
				await state.writer.write(enc.encode(io.chunk));
			}
			return JSON.stringify({ kind: "ok" });
		}
		if (state.controller.signal.aborted) {
			return JSON.stringify({ kind: "aborted" });
		}
		if (io.op === "sql") {
			try {
				const rows = this.execSql(io.sql, io.params ?? [], io.fts);
				return JSON.stringify({ kind: "sql", rows_json: JSON.stringify(rows) });
			} catch (err) {
				return JSON.stringify({
					kind: "sql_err",
					error: err instanceof Error ? err.message : String(err),
				});
			}
		}
		if (io.op === "buf_info" || io.op === "buf_reset" || io.op === "buf_append") {
			return this.execBuf(io);
		}
		if (io.op === "fetch") {
			if (state.reader) {
				try {
					await state.reader.cancel();
				} catch {
					// ignore cancel errors
				}
				state.reader = null;
				state.streamDec = null;
			}
			const res = await this.runFetch(io, state.controller.signal);
			if (res.reader) {
				state.reader = res.reader;
				state.streamDec = new TextDecoder();
				state.controller.signal.addEventListener(
					"abort",
					() => {
						res.reader?.cancel().catch(() => {});
					},
					{ once: true },
				);
			}
			return res.reply;
		}
		if (io.op === "fetch_read") {
			if (state.controller.signal.aborted) {
				return JSON.stringify({ kind: "aborted" });
			}
			if (!state.reader || !state.streamDec) {
				return JSON.stringify({ kind: "http_chunk", body: "", done: true });
			}
			try {
				const { value, done } = await state.reader.read();
				if (state.controller.signal.aborted) {
					state.reader = null;
					state.streamDec = null;
					return JSON.stringify({ kind: "aborted" });
				}
				if (done) {
					const tail = state.streamDec.decode();
					state.reader = null;
					state.streamDec = null;
					return JSON.stringify({ kind: "http_chunk", body: tail, done: true });
				}
				const text = value ? state.streamDec.decode(value, { stream: true }) : "";
				return JSON.stringify({ kind: "http_chunk", body: text, done: false });
			} catch (err) {
				state.reader = null;
				state.streamDec = null;
				if (state.controller.signal.aborted) {
					return JSON.stringify({ kind: "aborted" });
				}
				return JSON.stringify({
					kind: "http_chunk",
					body: "",
					done: true,
					error: err instanceof Error ? err.message : String(err),
				});
			}
		}
		if (io.op === "sandbox") {
			const runner = (this.constructor as typeof TardigradeDO).sandboxRunner;
			if (!runner) {
				return JSON.stringify({
					kind: "sandbox",
					body: JSON.stringify({ kind: "Failed", error: "sandbox runner is not configured on this Worker" }),
				});
			}
			const loaderKey = io.loader_env || DEFAULT_LOADER_BINDING;
			const loader = this.env[loaderKey];
			if (!loader) {
				return JSON.stringify({
					kind: "sandbox",
					body: JSON.stringify({ kind: "Failed", error: `missing worker loader binding: ${loaderKey}` }),
				});
			}
			try {
				const outcome = await runner(loader, {
					script: io.script,
					input: io.input ?? "",
					results: io.results ?? [],
					libraries: io.libraries,
				});
				return JSON.stringify({ kind: "sandbox", body: JSON.stringify(outcome) });
			} catch (err) {
				const msg = err instanceof Error ? err.message : String(err);
				return JSON.stringify({ kind: "sandbox", body: JSON.stringify({ kind: "Failed", error: msg }) });
			}
		}
		if (io.op === "sleep") {
			if (io.ms > 0) {
				await new Promise<void>((resolve) => {
					const onAbort = () => {
						clearTimeout(timer);
						resolve();
					};
					const timer = setTimeout(() => {
						state.controller.signal.removeEventListener("abort", onAbort);
						resolve();
					}, io.ms);
					state.controller.signal.addEventListener("abort", onAbort, { once: true });
				});
			}
			return JSON.stringify({ kind: state.controller.signal.aborted ? "aborted" : "ok" });
		}
		if (io.op === "alarm") {
			if (io.at_ms !== null) {
				await this.ctx.storage.setAlarm(io.at_ms);
			} else {
				await this.ctx.storage.deleteAlarm();
			}
			return JSON.stringify({ kind: "ok" });
		}
		return JSON.stringify({ kind: "ok" });
	}

	protected async drive(initialReq: Record<string, unknown>): Promise<Response> {
		let session: Uint8Array = new Uint8Array(0);
		let input = JSON.stringify({
			now_ms: Date.now(),
			now_iso: new Date().toISOString(),
			env: publicEnvOf(this.env),
			...initialReq,
		});
		const controller = new AbortController();
		this.inflight.add(controller);
		let handedOff = false;
		const state: {
			controller: AbortController;
			reader: ReadableStreamDefaultReader<Uint8Array> | null;
			streamDec: TextDecoder | null;
			writer: WritableStreamDefaultWriter<Uint8Array> | null;
		} = { controller, reader: null, streamDec: null, writer: null };

		try {
			for (let step = 0; step < this.maxIoSteps; step++) {
				const next = this.wasmDrive(session, input);
				session = next.session;
				const io = next.io;

				if (io.op === "respond") {
					return new Response(io.body, {
						status: io.status,
						headers: {
							"content-type": "application/json",
							"x-wasm-memory-bytes": String(this.ex.memory.buffer.byteLength),
							...io.headers,
						},
					});
				}
				if (io.op === "stream_open") {
					const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
					state.writer = writable.getWriter();
					const response = new Response(readable, {
						status: io.status,
						headers: {
							"x-wasm-memory-bytes": String(this.ex.memory.buffer.byteLength),
							...io.headers,
						},
					});
					handedOff = true;
					const pump = async () => {
						let curSession = session;
						let curInput = JSON.stringify({ kind: "ok" });
						let ioSteps = step + 1;
						let streamChunks = 0;
						try {
							while (ioSteps < this.maxIoSteps && streamChunks < this.maxStreamChunks) {
								const n = this.wasmDrive(curSession, curInput);
								curSession = n.session;
								const op = n.io;
								if (op.op === "stream_close") break;
								if (op.op === "respond") {
									if (state.writer && op.body.length > 0) {
										await state.writer.write(enc.encode(op.body));
									}
									break;
								}
								if (op.op === "fetch_read" || op.op === "stream_write") {
									streamChunks += 1;
								} else {
									ioSteps += 1;
								}
								curInput = await this.driveStep(op, state);
							}
						} finally {
							this.inflight.delete(controller);
							if (state.reader) {
								try {
									await state.reader.cancel();
								} catch {
									// ignore cancel errors
								}
							}
							if (state.writer) {
								try {
									await state.writer.close();
								} catch {
									// ignore close errors
								}
							}
						}
					};
					this.ctx.waitUntil(pump());
					return response;
				}
				input = await this.driveStep(io, state);
			}
			return Response.json({ error: "host io limit exceeded", kind: "internal" }, { status: 500 });
		} finally {
			if (!handedOff) {
				this.inflight.delete(controller);
			}
		}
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
			const action = url.pathname.replace(/^\/+|\/+$/g, "");
			if (request.method === "GET") {
				const query: Record<string, string> = {};
				const extra: Record<string, unknown> = {};
				for (const [k, v] of url.searchParams.entries()) {
					query[k] = v;
					const n = Number(v);
					extra[k] = v !== "" && Number.isFinite(n) ? n : v;
				}
				return await this.drive({ kind: action || "get", query, ...extra });
			}
			if (request.method === "DELETE") {
				return await this.drive({ kind: action || "delete" });
			}
			if (request.method === "POST") {
				const text = await request.text();
				let body: Record<string, unknown> = {};
				if (text.trim().length > 0) {
					try {
						body = JSON.parse(text) as Record<string, unknown>;
					} catch {
						return Response.json({ error: "invalid JSON body", kind: "invalid_request" }, { status: 400 });
					}
				}
				return await this.drive({ kind: action || "post", ...body });
			}
			return Response.json({ error: "not found" }, { status: 404 });
		} catch (err) {
			const msg = err instanceof Error ? err.message : String(err);
			return Response.json({ error: msg, kind: "internal" }, { status: 500 });
		}
	}
}

export interface HostOptions {
	binding?: string;
	prefix?: string;
	sandbox?: SandboxRunner;
}

/**
 * host wraps any compiled Blood actor WebAssembly module as a Cloudflare Worker
 * exporting a SQLite-backed Durable Object class (`ActorObject`) and a `fetch` handler.
 */
export function host(wasmModule: WebAssembly.Module, options: HostOptions = {}) {
	const binding = options.binding ?? DEFAULT_ACTOR_BINDING;
	const cleanPrefix = (options.prefix ?? DEFAULT_ACTOR_PREFIX).replace(/\/+$/, "");
	const re = new RegExp(`^${cleanPrefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/([^/]+)(?:/(.*))?$`);

	class ActorObject<E extends Record<string, unknown> = Record<string, unknown>> extends TardigradeDO<E> {
		static override wasm = wasmModule;
		static override sandboxRunner = options.sandbox;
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
					const forwardedUrl = new URL(request.url);
					forwardedUrl.pathname = `/${match[2] ?? ""}`;
					const forwarded = new Request(forwardedUrl.toString(), request);
					return await ns.getByName(match[1]!).fetch(forwarded);
				}
				return Response.json({ error: "not found" }, { status: 404 });
			} catch (err) {
				const msg = err instanceof Error ? err.message : String(err);
				return Response.json({ error: msg, kind: "internal" }, { status: 500 });
			}
		},
	};
}
