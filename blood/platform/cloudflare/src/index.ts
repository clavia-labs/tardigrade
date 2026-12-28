import { DurableObject } from "cloudflare:workers";
export {
	DEFAULT_MAX_MICROTASK_TICKS,
	buildWorkflowModuleSource,
	normalizeCode,
	runWorkflowInDynamicWorker,
	runWorkflowScript,
	type CallOutcome,
	type CallResult,
	type RunScriptRequest,
	type ScriptOutcome,
	type WorkerLoader,
	type WorkflowCall,
} from "./sandbox.ts";

export const DEFAULT_WATCHDOG_LEASE_MS = 60_000;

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
		payload: Uint8Array;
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

	protected async clearState() {
		this.ctx.storage.sql.exec("DELETE FROM events; DELETE FROM checkpoints;");
		this.cp = new Uint8Array(0);
		this.messages = [];
		await this.ctx.storage.deleteAlarm();
	}
}
