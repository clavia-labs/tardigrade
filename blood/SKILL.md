---
name: tardigrade-blood
description: Build, test, and deploy durable Blood actors, agents, and workflows with Tardigrade on native binaries and Cloudflare Workers WebAssembly.
---

# Tardigrade for Blood

Tardigrade is a durable, event-driven actor framework written in [Blood](https://github.com/anomalyco/blood). Every actor obeys one rule: `{ view, effects } = f(event log)`.

All domain packages (`atoms`, `core`, `libraries`, `agent`, `model`, `workflow`) declare `caps: []` with zero ambient IO. Every external side effect lives behind Blood services (`needs { ... }`) and platform adapters (`platform/native`, `platform/wasm`, `platform/wasm-agent`, `platform/cloudflare`).

## Workspace map

```text
blood/
  atoms/                      # Glitch-free reactive DAG (caps: [])
  core/                       # Graph, Actor, Event, Reduce, Effect, Program, RetryPolicy (caps: [])
  libraries/                  # Actor-agnostic Catalog, Contract, MethodSpec, Schema, threads() (caps: [])
  agent/                      # Agent Program, Compaction, tools(catalog), code_mode(catalog) (caps: [])
  model/                      # Pure OpenAI Chat, OpenAI Responses, Anthropic codecs + SseParser (caps: [])
  workflow/                   # Durable replayable workflow Program, signals, timers (caps: [])
  platform/native/            # SqliteEventLog, SystemClock, FsObjectBacking, HTTP model layers
  platform/wasm/              # Actor-agnostic HostIo SDK for caps: [] Wasm actors
  platform/wasm-agent/        # Wasm agent driver (SSE streaming, compaction, retry, cancel, Code Mode)
  platform/cloudflare/        # Dumb TardigradeDO IO host + optional Dynamic Worker sandbox
  examples/counter/           # Native counter actor
  examples/agent/             # Native agent actor
  examples/counter-wasm/      # Minimal Cloudflare Wasm counter actor
  examples/cloudflare/agent/  # 3-command Cloudflare Workers agent starter
```

## Core concepts and primitives

| Primitive | Trait / Type | Graph / Actor API | Role |
| --- | --- | --- | --- |
| Event | `tardigrade.Event` | `g.send(state, ev)` | Named fact appended to `EventLog` |
| Reduce | `tardigrade.Reduce<S, E>` | `g.reduce(port, init, r)` | Folds events into persisted state |
| Derive | `atoms.Derive<In, Out>` | `g.derive(deps, d)` | Pure memoized computation over upstream atoms |
| Effect | `tardigrade.Effect<In, V>` | `g.effect(name, deps, e)` | Derives a view and proposes typed commands |
| Program | `tardigrade.Program<A>` | `tardigrade.Actor.wake(p)` | Wires atoms onto `Graph` and returns handles |
| Catalog | `tardigrade.libraries.Catalog` | `tardigrade.agent.tools(c)` | Typed capability contracts shared by any actor |
| RetryPolicy | `tardigrade.RetryPolicy` | `tardigrade.retry_decision(...)` | Effect-level retry budget, inline sleep cap, alarm deferral |

Install Blood (`0.0.23+`):

```sh
curl -fsSLO https://github.com/anomalyco/blood/raw/HEAD/tools/install/install.sh && sh install.sh
export PATH="$HOME/.blood/bin:$PATH"
```

## 1. Counter actor example

A minimal durable actor has five pieces: events, a reducer, an optional effect, methods, and a `Program`. See `examples/counter/main.blood` for the complete runnable file.

```rust
@derive(Copy, Eq, Show, bind.Pack)
pub enum CounterEvent {
    Incremented,
    Decremented,
}

impl tardigrade.Event for CounterEvent {
    fn name(ev: CounterEvent) -> str {
        match ev {
            .Incremented => "Incremented",
            .Decremented => "Decremented",
        }
    }
}

pub struct Count {}

impl tardigrade.Reduce<i64, CounterEvent> for Count {
    fn reduce(count: i64, ev: CounterEvent) -> i64 {
        match ev {
            .Incremented => count + 1,
            .Decremented => count - 1,
        }
    }
}

@derive(Copy, Eq, Show, bind.Pack)
pub struct NotifyCmd {
    pub count: i64,
}

impl tardigrade.Command for NotifyCmd {
    fn name() -> str { "notify" }
}

pub struct EvenNotify {}

impl tardigrade.Effect<i64, i64> for EvenNotify {
    fn compute(count: i64) -> tardigrade.Output<i64> {
        if count > 0 && count % 2 == 0 {
            tardigrade.Output.command(move count, "notify", NotifyCmd { count })
        } else {
            tardigrade.Output.view(move count)
        }
    }
}

pub struct CounterAtoms {
    pub count: tardigrade.State<i64, CounterEvent>,
}

pub struct Counter {}

impl tardigrade.Program<CounterAtoms> for Counter {
    fn build(_program: Counter, mut g: tardigrade.Graph) -> CounterAtoms {
        let count = g.reduce("count", 0, Count {})
        let _ = g.effect("notify", count, EvenNotify {})
        CounterAtoms { count }
    }
}

pub fn increment(mut counter: tardigrade.Actor<CounterAtoms>) -> i64
    needs { tardigrade.services.EventLog }
    fails { tardigrade.services.EventLogError, atoms.ReadError }
{
    counter.send(counter.atoms.count, CounterEvent.Incremented)?
    counter.read(counter.atoms.count)?
}
```

Wake and run with any `EventLog` layer (`MemoryEventLog` for deterministic tests, `SqliteEventLog` for native persistence):

```rust
provide { tardigrade.services.MemoryEventLog } {
    let counter = tardigrade.Actor.wake(Counter {})?
    let n = increment(mut counter)?
    counter.checkpoint()?
}
```

## 2. Using the built-in agent (`tardigrade.agent`)

Define typed capabilities as actor-agnostic libraries in `tardigrade.libraries` (`Schema.object()` supports `req_str`, `opt_str`, `req_int`, `opt_int`, `req_num`, `opt_bool`, `req_raw`, `opt_raw`, and `finish()`), or include built-in contracts like `tardigrade.libraries.workspace()` and `tardigrade.libraries.threads()`. Then adapt the `Catalog` into agent tools with `tardigrade.agent.tools(catalog)` or into a single sandboxed `execute` tool with `tardigrade.agent.code_mode(catalog)`.

```rust
@derive(std.Json)
priv struct CalcReq {
    pub a: i64,
    pub b: i64,
}

@derive(std.Json)
priv struct CalcResp {
    pub result: i64,
}

fn build_catalog() -> tardigrade.libraries.Catalog {
    let params = tardigrade.libraries.Schema.object()
        .req_int("a", "First integer")
        .req_int("b", "Second integer")
        .finish()

    tardigrade.libraries.Catalog.new([
        tardigrade.libraries.Contract {
            name: "calc",
            description: "Exact integer arithmetic.",
            methods: [
                tardigrade.libraries.MethodSpec {
                    name: "mul",
                    description: "Multiply a * b.",
                    parameters_json: move params,
                },
            ],
        },
    ])
}
```

### Run natively

Provide `SqliteEventLog`, a model layer from `tardigrade.platform.native` (`OpenAiModel`, `OpenAiResponsesModel`, `AnthropicModel`, or their streaming variants), and `tardigrade.agent.LibraryTools(catalog)`:

```rust
fn ask(text: str, catalog: tardigrade.libraries.Catalog) -> tardigrade.agent.MessageReply
    needs { std.tasks.Tasks, tardigrade.services.EventLog, tardigrade.agent.Model, tardigrade.agent.Tools }
    fails { tardigrade.services.EventLogError, atoms.ReadError, tardigrade.agent.ModelError }
{
    let program = tardigrade.agent.Program {
        system: "You are a helpful assistant.",
        tools: tardigrade.agent.tools(catalog),
        compaction: tardigrade.agent.Compaction {
            compact_at_percent: 80,
            compact_to_percent: 50,
        },
    }
    let agent = tardigrade.Actor.wake(program)?
    let reply = tardigrade.agent.message(mut agent, text)?
    agent.checkpoint()?
    reply
}
```

### Deploy to Cloudflare Workers

Start from `examples/cloudflare/agent`:

```sh
cd blood/examples/cloudflare/agent
bun install
bun run dev     # compiles actor/main.blood -> src/agent.wasm and starts local DO
bun run deploy  # compiles and deploys live to Cloudflare Workers
```

Inside `actor/package.blood`, depend on `tardigrade`, `tardigrade.agent`, `tardigrade.libraries`, `tardigrade.wasm`, and `tardigrade.wasm.agent` (all `caps: []`), and declare `ffi: Ffi { symbols: ["tdg_*"] }`.

Inside `actor/main.blood` (starting with `namespace <pkg_name>`), implement `tardigrade.wasm.IoHandler` as a Blood `layer` (dispatched by `"<contract>.<method>"` name) and provide it around `tardigrade.wasm.agent.drive_agent_io`:

```rust
// IoStep variants:
//   IoStep.Done  { output: str }
//   IoStep.Sql   { sql: str, params_json: str = "[]", fts: bool = false }
//   IoStep.Fetch { method: str = "GET", url: str, headers_json: str = "{}", bearer_env: str = "", body: Option<str> = Option.None }
//
// IoReply variants (passed to resume):
//   IoReply.Sql      { rows_json: str }
//   IoReply.SqlError { error: str }
//   IoReply.Http     { status: u16, body: str }

priv layer CustomIoHandler: tardigrade.wasm.IoHandler {
    fn start(method: str, arg: str) -> tardigrade.wasm.IoStep {
        if method == "calc.mul" {
            let out: str = try {
                tardigrade.libraries.handle<CalcReq, CalcResp>("calc", "mul", arg, |r: CalcReq| CalcResp { result: r.a * r.b })?
            } catch {
                err => "{\"error\":${std.json.encode("$err")}}"
            }
            return tardigrade.wasm.IoStep.Done { output: move out }
        }
        tardigrade.wasm.IoStep.Done { output: "{\"error\":\"unknown tool $method\"}" }
    }

    fn resume(method: str, _arg: str, reply: tardigrade.wasm.IoReply) -> str {
        match reply {
            .Sql { rows_json } => rows_json.clone(),
            .SqlError { error } => "{\"error\":${std.json.encode(error)}}",
            .Http { status, body } => "{\"status\":$status,\"body\":${std.json.encode(body)}}",
        }
    }
}

@export("tdg_drive")
pub fn drive(sess_in: [u8], input_json: [u8], mut out: [u8], mut needed: u64) -> i32 {
    let catalog = build_catalog()
    let program = tardigrade.agent.Program {
        system: "You are a helpful assistant.",
        tools: tardigrade.agent.tools(catalog),
    }
    provide { CustomIoHandler } {
        tardigrade.wasm.agent.drive_agent_io(program, sess_in, input_json, mut out, mut needed)
    }
}

@export("tdg_root")
pub fn root(flag: u32) -> u32 {
    if flag == 0x5444_4731 {
        let empty: [u8; 1] = [0u8]
        let out: [u8; 1] = [0u8]
        let needed: u64 = 0
        let _ = drive(empty, empty, mut out, mut needed)
    }
    0x5444_4731
}
```

Wrap the compiled Wasm module in a 5-line Worker (`src/index.ts`):

```ts
import wasmModule from "./agent.wasm";
import { host } from "@tardigrade/blood-cloudflare";
import { runWorkflowInDynamicWorker } from "@tardigrade/blood-cloudflare/sandbox";

const worker = host(wasmModule as WebAssembly.Module, {
  binding: "AGENT",
  prefix: "/agent",
  sandbox: runWorkflowInDynamicWorker, // optional: omit for 5.1 kB gzipped host without Code Mode
});
export const AgentDO = worker.ActorObject;
export default worker;
```

Supported HTTP endpoints on `/agent/:id/...`:
- `POST /agent/:id/message`: run a turn. Accepts `text`, `provider` (`"openai"` | `"openai_responses"` | `"anthropic"`), `model`, `reasoning_effort`, `thinking_budget_tokens`, `stream: true` (SSE deltas), `code_mode: true` (Dynamic Worker `execute` tool), and `retry` (`backoff_ms`, `max_inline_sleep_ms`, `max_retry_after_ms`).
- `POST /agent/:id/cancel`: abort an in-flight turn, persist `Event.TurnCancelled`, and clear any pending alarm.
- `GET /agent/:id/history`: return durable messages and event count.
- `DELETE /agent/:id`: clear events, checkpoints, buffers, and alarms.

## 3. Using the built-in workflow (`tardigrade.workflow`)

`tardigrade.workflow` runs deterministic, replayable JS workflows that survive crashes, wait on external signals, and sleep across timers while delegating every external call through `tardigrade.libraries.Host`.

```rust
fn run_workflow(script: str, input: str) -> tardigrade.DrainReport
    needs {
        std.tasks.Tasks,
        tardigrade.services.EventLog,
        tardigrade.services.Clock,
        tardigrade.workflow.Sandbox,
        tardigrade.libraries.Host,
    }
    fails { tardigrade.services.EventLogError }
{
    let actor = tardigrade.Actor.wake(tardigrade.workflow.Program {})?
    tardigrade.workflow.start(mut actor, script, input)?
    tardigrade.workflow.run(mut actor)?
}

fn send_signal(name: str, payload: str) -> tardigrade.DrainReport
    needs {
        std.tasks.Tasks,
        tardigrade.services.EventLog,
        tardigrade.services.Clock,
        tardigrade.workflow.Sandbox,
        tardigrade.libraries.Host,
    }
    fails { tardigrade.services.EventLogError }
{
    let actor = tardigrade.Actor.wake(tardigrade.workflow.Program {})?
    tardigrade.workflow.signal(mut actor, name, payload)?
    tardigrade.workflow.run(mut actor)?
}
```

Use `tardigrade.workflow.cancel(mut actor)` to cancel an active workflow cleanly.

## 4. Creating your own actor from scratch

### Step 1: Create a pure `caps: []` package

Keep your actor package in its own directory (never inside the same directory as `node_modules/`, because Blood's package loader rejects symlinks). Create `package.blood` and `main.blood` (starting with `namespace my_actor`), and register the directory in `blood/workspace.blood`.

```rust
// package.blood
Package {
    name: "my_actor"
    entry: "my_actor.root"
    deps: [
        Dep { name: "atoms", source: .Path { path: "../../atoms" }, caps: [] }
        Dep { name: "tardigrade", source: .Path { path: "../../core" }, caps: [] }
        Dep { name: "tardigrade.wasm", source: .Path { path: "../../platform/wasm" }, caps: [] }
        // For Wasm agents, also add:
        // Dep { name: "tardigrade.agent", source: .Path { path: "../../agent" }, caps: [] }
        // Dep { name: "tardigrade.libraries", source: .Path { path: "../../libraries" }, caps: [] }
        // Dep { name: "tardigrade.wasm.agent", source: .Path { path: "../../platform/wasm-agent" }, caps: [] }
    ]
    caps: []
    ffi: Ffi { symbols: ["tdg_*"] }
}
```

### Step 2: Define events, reducers, effects, and a `Program`

1. Define `@derive(Eq, Show, std.Json, bind.Pack)` event types implementing `tardigrade.Event`.
2. Implement `tardigrade.Reduce<State, Event>` for each durable state atom.
3. Implement `tardigrade.Effect<In, View>` to emit typed `tardigrade.Command` values whenever state requires external work.
4. Wire them in `impl tardigrade.Program<MyAtoms> for MyProgram`.
5. Test deterministically by providing `tardigrade.services.MemoryEventLog`, `FixedClock`, and `MemoryAlarm`.

### Step 3: Host on Cloudflare Workers Wasm (`tardigrade.wasm`)

Export `@export("tdg_drive")` using `tardigrade.wasm` helpers (`unpack_session`, `load_checkpoint`, `decode_checkpoint_rows`, `decode_checkpoint_bytes`, `pack_checkpoint`, `persist_event`, `sql`, `fetch_io`, `sleep`, `alarm`, `abort`, `respond`, `pack_wire`). See `examples/counter-wasm/main.blood` for a complete 85-line reference.

Compile to Wasm and verify with `blood check`:

```sh
blood check
blood build --emit cdylib --target wasm32-unknown-unknown --release --opt z -o ../src/actor.wasm
```

Pass the compiled `.wasm` module to `host(wasmModule, { binding: "ACTORS", prefix: "/v1/actors" })` in `src/index.ts`. No JS host changes are required for custom actors.

## Blood implementation rules and gotchas

- Never combine `@std.Json(default: true)` and `= default_val` on the same struct field; `@derive(std.Json)` already uses declared `= default_val` initializers.
- Parameters are read-borrowed (`view`) by default. Pass `move` only when the callee declares `move`, and call `.clone()` when moving a field out of a borrowed parameter.
- `std.sync.Shared` values are linear and must be released on every exit path with `defer std.sync.Shared.release_mutex(move s)`.
- Blood `layer` parameters do not support default values (only `fn` and `trait` declarations do).
- Keep policy constants exported (`DEFAULT_*`) and overridable at the call site or config struct.
