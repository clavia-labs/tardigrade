export const DEFAULT_MAX_MICROTASK_TICKS = 64;

export interface WorkflowCall {
	id: number;
	method: string;
	arg: string;
}

export type CallOutcome =
	| { Ok: { output: string } }
	| { Err: { error: string } };

export interface CallResult {
	id: number;
	method: string;
	outcome: CallOutcome;
}

export interface RunScriptRequest {
	script: string;
	input: string;
	results: CallResult[];
	libraries: string[];
	maxMicrotaskTicks?: number;
}

export type ScriptOutcome =
	| { kind: "Completed"; output: string }
	| { kind: "Failed"; error: string }
	| { kind: "Calls"; calls: WorkflowCall[] }
	| { kind: "Wait"; id: number; signals: string[]; timeout_ms: number | null };

function decodeValue(raw: string): unknown {
	if (raw === "") return undefined;
	try {
		return JSON.parse(raw);
	} catch {
		return raw;
	}
}

function encodeValue(value: unknown): string {
	if (value === undefined) return "";
	return JSON.stringify(value);
}

async function drainMicrotasks(ticks: number): Promise<void> {
	for (let i = 0; i < ticks; i++) {
		await Promise.resolve();
	}
}

/**
 * runWorkflowScript advances a workflow JS script against settled CallResults.
 * Every library method call, receive, sleep, and clock.now is deterministically keyed by call order.
 * Cache hits resolve from `req.results`; cache misses suspend so Promise.all collects parallel batches.
 */
export async function runWorkflowScript(req: RunScriptRequest): Promise<ScriptOutcome> {
	const settled = new Map<number, CallResult>();
	for (const r of req.results) {
		settled.set(r.id, r);
	}

	let nextId = 0;
	const pendingCalls: WorkflowCall[] = [];
	let pendingWait: { id: number; signals: string[]; timeout_ms: number | null } | null = null;

	const never = <T>(): Promise<T> => new Promise<T>(() => {});

	const callMethod = (qualified: string, arg: unknown): Promise<unknown> => {
		const id = nextId++;
		const hit = settled.get(id);
		if (hit !== undefined) {
			if (hit.method !== "" && hit.method !== qualified) {
				return Promise.reject(
					new Error(
						`replay mismatch at call ${id}: expected "${hit.method}", got "${qualified}"`,
					),
				);
			}
			if ("Ok" in hit.outcome) {
				return Promise.resolve(decodeValue(hit.outcome.Ok.output));
			}
			return Promise.reject(new Error(hit.outcome.Err.error));
		}
		pendingCalls.push({
			id,
			method: qualified,
			arg: arg === undefined ? "{}" : JSON.stringify(arg),
		});
		return never();
	};

	const receive = (
		signals: string | string[],
		opts?: { timeoutMs?: number },
	): Promise<{ kind: "signal"; name: string; payload: unknown } | { kind: "timeout" }> => {
		const id = nextId++;
		const hit = settled.get(id);
		if (hit !== undefined) {
			if (hit.method !== "" && hit.method !== "__wait") {
				return Promise.reject(
					new Error(`replay mismatch at call ${id}: expected "${hit.method}", got "__wait"`),
				);
			}
			if ("Ok" in hit.outcome) {
				return Promise.resolve(
					decodeValue(hit.outcome.Ok.output) as
						| { kind: "signal"; name: string; payload: unknown }
						| { kind: "timeout" },
				);
			}
			return Promise.reject(new Error(hit.outcome.Err.error));
		}
		if (pendingWait === null) {
			const list = Array.isArray(signals) ? [...signals] : [signals];
			const timeout_ms =
				opts?.timeoutMs !== undefined ? Math.max(0, Math.floor(opts.timeoutMs)) : null;
			pendingWait = { id, signals: list, timeout_ms };
		}
		return never();
	};

	const sleep = async (durationMs: number): Promise<void> => {
		await receive([], { timeoutMs: durationMs });
	};

	const now = async (): Promise<number> => {
		const raw = await callMethod("clock.now", {});
		return Number(raw);
	};

	const envNames: string[] = ["input", "receive", "sleep", "now"];
	const envValues: unknown[] = [decodeValue(req.input), receive, sleep, now];

	for (const libName of req.libraries) {
		const proxy = new Proxy<Record<string, (arg?: unknown) => Promise<unknown>>>(
			{},
			{
				get(_target, prop) {
					if (typeof prop !== "string") return undefined;
					return (arg?: unknown) => callMethod(`${libName}.${prop}`, arg);
				},
			},
		);
		envNames.push(libName);
		envValues.push(proxy);
	}

	let finished = false;
	let completedValue: unknown = undefined;
	let failedError: string | null = null;

	try {
		const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor as new (
			...args: string[]
		) => (...values: unknown[]) => Promise<unknown>;
		const fn = new AsyncFunction(...envNames, req.script);
		const runPromise = fn(...envValues).then(
			(val) => {
				finished = true;
				completedValue = val;
			},
			(err: unknown) => {
				finished = true;
				failedError = err instanceof Error ? err.message : String(err);
			},
		);

		const ticks = req.maxMicrotaskTicks ?? DEFAULT_MAX_MICROTASK_TICKS;
		await drainMicrotasks(ticks);
		void runPromise;
	} catch (err: unknown) {
		return {
			kind: "Failed",
			error: err instanceof Error ? err.message : String(err),
		};
	}

	if (finished) {
		if (failedError !== null) {
			return { kind: "Failed", error: failedError };
		}
		return { kind: "Completed", output: encodeValue(completedValue) };
	}

	if (pendingCalls.length > 0) {
		return { kind: "Calls", calls: pendingCalls };
	}
	if (pendingWait !== null) {
		return {
			kind: "Wait",
			id: pendingWait.id,
			signals: pendingWait.signals,
			timeout_ms: pendingWait.timeout_ms,
		};
	}

	return {
		kind: "Failed",
		error: "workflow script suspended without calling a library method, receive, or sleep",
	};
}
