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

export const DEFAULT_WATCHDOG_LEASE_MS = 60_000;
export const DEFAULT_DESCRIBE_LIMIT = 50;
export const DEFAULT_SEARCH_LIMIT = 20;
export const DEFAULT_QUERY_MAX_ROWS = 100;
export const DEFAULT_QUERY_MAX_BYTES = 16_384;

export interface BloodExports {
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

export interface ToolCall {
	id: string;
	name: string;
	arg: string;
}

export type StoredMessage =
	| { role: "user"; text: string }
	| { role: "assistant"; text: string; tool_calls: ToolCall[] }
	| { role: "tool"; call_id: string; output: string };

export interface PendingEff {
	seq: number;
	atom: string;
	port: string;
	tag: string;
}

export interface StepWire {
	cp: Uint8Array;
	rec: {
		port: string;
		name: string;
		payload: string;
		settleSeq: number | null;
		settleAtom: string | null;
		settlePort: string | null;
	};
	pending: PendingEff[];
	nextAlarmMs: number | null;
}

const enc = new TextEncoder();
const dec = new TextDecoder();

export function decodeStepWire(buf: Uint8Array): StepWire {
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
	const evPayload = readStr();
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

/**
 * TardigradeDO is the reusable Cloudflare Durable Object base class backed by
 * Blood Wasm (`tdg_step`), DO SQLite (`events` + `checkpoints`), and a single-slot
 * multiplexed watchdog alarm (`setAlarm` / `deleteAlarm`).
 */
export abstract class TardigradeDO<E = unknown> extends DurableObject<E> {
	protected ex: BloodExports;
	protected cp: Uint8Array = new Uint8Array(0);
	protected messages: StoredMessage[] = [];
	protected hydrated = false;
	protected inFlight = false;
	protected watchdogLeaseMs = DEFAULT_WATCHDOG_LEASE_MS;
	private outCap = 131072;
	private outPtr = 0;
	private neededPtr = 0;

	constructor(ctx: DurableObjectState, env: E, wasmModule: WebAssembly.Module) {
		super(ctx, env);
		const inst = new WebAssembly.Instance(wasmModule, {});
		this.ex = inst.exports as unknown as BloodExports;
		this.outPtr = this.ex.blood_alloc(this.outCap, 16);
		this.neededPtr = this.ex.blood_alloc(8, 8);
		this.ctx.storage.sql.exec(`
			CREATE TABLE IF NOT EXISTS events (
				seq INTEGER PRIMARY KEY AUTOINCREMENT,
				port TEXT NOT NULL,
				name TEXT NOT NULL,
				payload TEXT NOT NULL,
				msg_json TEXT,
				settle_seq INTEGER,
				settle_atom TEXT,
				settle_port TEXT
			);
			CREATE UNIQUE INDEX IF NOT EXISTS uniq_settle
				ON events (settle_seq, settle_atom, settle_port)
				WHERE settle_seq IS NOT NULL;
			CREATE VIRTUAL TABLE IF NOT EXISTS events_fts
				USING fts5(name, payload, content='events', content_rowid='seq');
			CREATE TRIGGER IF NOT EXISTS events_ai AFTER INSERT ON events BEGIN
				INSERT INTO events_fts(rowid, name, payload) VALUES (new.seq, new.name, new.payload);
			END;
			CREATE TABLE IF NOT EXISTS checkpoints (
				id INTEGER PRIMARY KEY CHECK (id = 1),
				payload BLOB NOT NULL
			);
		`);
	}

	protected ensureHydrated() {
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

	protected wasmStep(stepObj: Record<string, unknown>): StepWire {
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

	protected persist(rec: StepWire["rec"], msg: StoredMessage) {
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

	protected async syncAlarm(hasPending: boolean, domainAlarmMs: number | null) {
		const watchdogMs = hasPending ? Date.now() + this.watchdogLeaseMs : null;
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

	protected eventCount(): number {
		return this.ctx.storage.sql
			.exec<{ c: number }>("SELECT COUNT(*) AS c FROM events")
			.one().c;
	}

	protected describeThread(eventType?: string, limit = DEFAULT_DESCRIBE_LIMIT) {
		const rows = eventType
			? this.ctx.storage.sql
					.exec(
						"SELECT port, name, COUNT(*) AS count, MIN(seq) AS first_seq, MAX(seq) AS last_seq FROM events WHERE name = ? GROUP BY port, name ORDER BY count DESC LIMIT ?",
						eventType,
						limit,
					)
					.toArray()
			: this.ctx.storage.sql
					.exec(
						"SELECT port, name, COUNT(*) AS count, MIN(seq) AS first_seq, MAX(seq) AS last_seq FROM events GROUP BY port, name ORDER BY count DESC LIMIT ?",
						limit,
					)
					.toArray();
		return {
			columns: ["seq", "port", "name", "payload", "settle_seq", "settle_atom", "settle_port"],
			event_types: rows,
		};
	}

	protected searchThread(opts: {
		query: string;
		event_type?: string;
		from_seq?: number;
		through_seq?: number;
		limit?: number;
	}) {
		const from = opts.from_seq ?? 0;
		const through = opts.through_seq ?? Number.MAX_SAFE_INTEGER;
		const limit = opts.limit ?? DEFAULT_SEARCH_LIMIT;
		const rows = opts.event_type
			? this.ctx.storage.sql
					.exec(
						"SELECT e.seq, e.port, e.name, e.payload, bm25(events_fts) AS rank FROM events_fts JOIN events e ON e.seq = events_fts.rowid WHERE events_fts MATCH ? AND e.seq >= ? AND e.seq <= ? AND e.name = ? ORDER BY rank ASC LIMIT ?",
						opts.query,
						from,
						through,
						opts.event_type,
						limit,
					)
					.toArray()
			: this.ctx.storage.sql
					.exec(
						"SELECT e.seq, e.port, e.name, e.payload, bm25(events_fts) AS rank FROM events_fts JOIN events e ON e.seq = events_fts.rowid WHERE events_fts MATCH ? AND e.seq >= ? AND e.seq <= ? ORDER BY rank ASC LIMIT ?",
						opts.query,
						from,
						through,
						limit,
					)
					.toArray();
		return { matches: rows };
	}

	protected queryThread(opts: { sql: string; max_rows?: number; max_bytes?: number }) {
		const trimmed = opts.sql.trim();
		if (!/^(?:SELECT|WITH)\b/i.test(trimmed)) {
			throw new Error("threads.query only permits read-only SELECT / WITH statements");
		}
		const maxRows = opts.max_rows ?? DEFAULT_QUERY_MAX_ROWS;
		const maxBytes = opts.max_bytes ?? DEFAULT_QUERY_MAX_BYTES;
		const all = this.ctx.storage.sql.exec(trimmed).toArray();
		const rows: unknown[] = [];
		let bytes = 2;
		let truncated = false;
		for (const row of all) {
			if (rows.length >= maxRows) {
				truncated = true;
				break;
			}
			const encoded = JSON.stringify(row);
			if (bytes + encoded.length + 1 > maxBytes && rows.length > 0) {
				truncated = true;
				break;
			}
			rows.push(row);
			bytes += encoded.length + 1;
		}
		return { rows, row_count: rows.length, total_rows: all.length, truncated };
	}

	protected async clearState() {
		this.ctx.storage.sql.exec("DELETE FROM events; DELETE FROM checkpoints; INSERT INTO events_fts(events_fts) VALUES('rebuild');");
		this.cp = new Uint8Array(0);
		this.messages = [];
		await this.ctx.storage.deleteAlarm();
	}
}
