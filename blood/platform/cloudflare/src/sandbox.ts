import * as acorn from "acorn";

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

function stripCodeFences(code: string): string {
	const match = /^```(?:js|javascript|ts|typescript)?\s*\n([\s\S]*?)```\s*$/.exec(code.trim());
	return match ? match[1]!.trim() : code.trim();
}

/**
 * normalizeCode parses LLM-authored JS with acorn and normalizes it into a callable
 * async function expression (`async (input) => { ... }`) without syntax regexes.
 */
export function normalizeCode(code: string): string {
	const source = stripCodeFences(code);
	if (!source) return "async () => {}";

	try {
		const ast = acorn.parse(source, { ecmaVersion: "latest", sourceType: "module" });
		if (ast.body.length === 1) {
			const node = ast.body[0]!;
			if (node.type === "ExpressionStatement") {
				const expr = (node as unknown as { expression: { type: string; start: number; end: number } }).expression;
				if (expr.type === "ArrowFunctionExpression" || expr.type === "FunctionExpression") {
					return source.slice(expr.start, expr.end);
				}
			}
			if (node.type === "ExportDefaultDeclaration") {
				const decl = (node as unknown as { declaration: { type: string; id?: { name?: string } | null; start: number; end: number } }).declaration;
				const inner = source.slice(decl.start, decl.end);
				if (decl.type === "FunctionDeclaration" && !decl.id) {
					return `async (input) => { return await (${inner})(input); }`;
				}
				return normalizeCode(inner);
			}
			if (node.type === "FunctionDeclaration") {
				const name = (node as unknown as { id?: { name?: string } | null }).id?.name;
				if (name) {
					return `async (input) => {\n${source}\nreturn await ${name}(input);\n}`;
				}
			}
		}
	} catch {
		// Fall through to statement wrapper so runtime reports the syntax error cleanly.
	}

	return `async (input) => {\n${source}\n}`;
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
		const normalized = normalizeCode(req.script);
		const fn = new AsyncFunction(...envNames, `return await (${normalized})(input);`);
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

export interface WorkerLoader {
	load(config: {
		compatibilityDate: string;
		mainModule: string;
		modules: Record<string, string>;
		globalOutbound?: null;
	}): {
		getEntrypoint(): {
			fetch(request: Request): Promise<Response>;
		};
	};
}

/**
 * buildWorkflowModuleSource generates a self-contained ES module for Cloudflare Dynamic Workers.
 * The module runs inside a `globalOutbound: null` isolate with zero network/FS access and
 * replays settled CallResults deterministically through library proxies, receive, sleep, and now.
 */
export function buildWorkflowModuleSource(
	script: string,
	libraries: string[],
	maxMicrotaskTicks = DEFAULT_MAX_MICROTASK_TICKS,
): string {
	const libNamesJson = JSON.stringify(libraries);
	return `
const LIB_NAMES = ${libNamesJson};
const MAX_TICKS = ${Math.max(1, Math.floor(maxMicrotaskTicks))};

function decodeValue(raw) {
  if (raw === "") return undefined;
  try { return JSON.parse(raw); } catch { return raw; }
}

function encodeValue(value) {
  if (value === undefined) return "";
  return JSON.stringify(value);
}

async function drainMicrotasks(ticks) {
  for (let i = 0; i < ticks; i++) await Promise.resolve();
}

export default {
  async fetch(request) {
    const body = await request.json();
    const settled = new Map();
    for (const r of body.results || []) settled.set(r.id, r);

    let nextId = 0;
    const pendingCalls = [];
    let pendingWait = null;
    const never = () => new Promise(() => {});

    const callMethod = (qualified, arg) => {
      const id = nextId++;
      const hit = settled.get(id);
      if (hit !== undefined) {
        if (hit.method !== "" && hit.method !== qualified) {
          return Promise.reject(new Error(\`replay mismatch at call \${id}: expected "\${hit.method}", got "\${qualified}"\`));
        }
        if ("Ok" in hit.outcome) return Promise.resolve(decodeValue(hit.outcome.Ok.output));
        return Promise.reject(new Error(hit.outcome.Err.error));
      }
      pendingCalls.push({ id, method: qualified, arg: arg === undefined ? "{}" : JSON.stringify(arg) });
      return never();
    };

    const receive = (signals, opts) => {
      const id = nextId++;
      const hit = settled.get(id);
      if (hit !== undefined) {
        if (hit.method !== "" && hit.method !== "__wait") {
          return Promise.reject(new Error(\`replay mismatch at call \${id}: expected "\${hit.method}", got "__wait"\`));
        }
        if ("Ok" in hit.outcome) return Promise.resolve(decodeValue(hit.outcome.Ok.output));
        return Promise.reject(new Error(hit.outcome.Err.error));
      }
      if (pendingWait === null) {
        const list = Array.isArray(signals) ? [...signals] : [signals];
        const timeout_ms = opts?.timeoutMs !== undefined ? Math.max(0, Math.floor(opts.timeoutMs)) : null;
        pendingWait = { id, signals: list, timeout_ms };
      }
      return never();
    };

    const sleep = async (durationMs) => { await receive([], { timeoutMs: durationMs }); };
    const now = async () => Number(await callMethod("clock.now", {}));

    const input = decodeValue(body.input || "");
    const libs = {};
    for (const libName of LIB_NAMES) {
      libs[libName] = new Proxy({}, {
        get(_t, prop) {
          if (typeof prop !== "string") return undefined;
          return (arg) => callMethod(\`\${libName}.\${prop}\`, arg);
        },
      });
    }
    const { ${libraries.join(", ")} } = libs;

    let finished = false;
    let completedValue = undefined;
    let failedError = null;

    const userRun = (${normalizeCode(script)});

    try {
      const p = Promise.resolve().then(() => userRun(input)).then(
        (v) => { finished = true; completedValue = v; },
        (e) => { finished = true; failedError = e instanceof Error ? e.message : String(e); },
      );
      await drainMicrotasks(MAX_TICKS);
      void p;
    } catch (e) {
      return Response.json({ kind: "Failed", error: e instanceof Error ? e.message : String(e) });
    }

    if (finished) {
      if (failedError !== null) return Response.json({ kind: "Failed", error: failedError });
      return Response.json({ kind: "Completed", output: encodeValue(completedValue) });
    }
    if (pendingCalls.length > 0) return Response.json({ kind: "Calls", calls: pendingCalls });
    if (pendingWait !== null) return Response.json({ kind: "Wait", ...pendingWait });
    return Response.json({ kind: "Failed", error: "workflow script suspended without calling a library method, receive, or sleep" });
  },
};
`;
}

/**
 * runWorkflowInDynamicWorker executes a workflow JS script inside an isolated Cloudflare Dynamic Worker
 * with `globalOutbound: null` (no network/FS access, no `eval`).
 */
export async function runWorkflowInDynamicWorker(
	loader: WorkerLoader,
	req: RunScriptRequest,
	compatibilityDate = "2026-10-19",
): Promise<ScriptOutcome> {
	const moduleCode = buildWorkflowModuleSource(
		req.script,
		req.libraries,
		req.maxMicrotaskTicks ?? DEFAULT_MAX_MICROTASK_TICKS,
	);
	const worker = loader.load({
		compatibilityDate,
		mainModule: "workflow.js",
		modules: { "workflow.js": moduleCode },
		globalOutbound: null,
	});
	const resp = await worker.getEntrypoint().fetch(
		new Request("http://sandbox/run", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ input: req.input, results: req.results }),
		}),
	);
	if (!resp.ok) {
		return { kind: "Failed", error: `sandbox worker error ${resp.status}: ${await resp.text()}` };
	}
	return (await resp.json()) as ScriptOutcome;
}
