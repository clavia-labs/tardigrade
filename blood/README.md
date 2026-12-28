<p align="left">
  <br>
  <img alt="Tardie, the Tardigrade mascot" src="../assets/mascot/tardie-normal.svg" width="160">
</p>

> [!WARNING]
> Tardigrade for Blood is experimental and under active development. APIs may change.

# Tardigrade [blood]

Tardigrade is a framework for building durable, event-driven actors.  It is built on Blood and takes a functional approach to managing agent state and effects, drawing inspiration from [Elm](https://elm-lang.org/) and [Jotai](https://jotai.org/).

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="../assets/event-log-equation-dark.svg"><img src="../assets/event-log-equation.svg" alt="{ view, effects } = f(event log)" width="240" height="34"></picture></p>

## Quickstart

Start with a [counter actor](#counter-actor) to learn the primitives, or run an [agent actor](#agent-actor) with tool calls and context compaction.

Install [Blood](https://github.com/anomalyco/blood):

```sh
curl -fsSLO https://github.com/anomalyco/blood/raw/HEAD/tools/install/install.sh && sh install.sh
export PATH="$HOME/.blood/bin:$PATH"
```

## Counter actor

### Derive durable state using reducers

Reducers derive durable state using existing state and an incoming event. This counter starts at zero and handles increment and decrement events.

```blood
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

impl tardigrade.Reducer<i64, CounterEvent> for Count {
    fn reduce(count: i64, ev: CounterEvent) -> i64 {
        match ev {
            .Incremented => count + 1,
            .Decremented => count - 1,
        }
    }
}
```

### Propose actions using effect atoms

Effect atoms derive a view and propose effects from current state. The counter proposes a notification on port `"notify"` when its count is positive and even.

```blood
@derive(Copy, Eq, Show, bind.Pack)
pub struct NotifyPayload {
    pub count: i64,
}

impl tardigrade.EffectKind for NotifyPayload {
    fn tag() -> str { "notify" }
}

pub service Notify {
    fn send(count: i64) -> ()
}

pub layer NotifyLive: Notify needs { std.sys.Stdio } {
    fn send(count: i64) -> () {
        let _ = try { std.sys.Stdio.write_out("$count is even!\n")? } catch { _ => () }
    }
}

pub struct EvenNotify {}

impl tardigrade.Effect<i64, i64> for EvenNotify {
    fn compute(count: i64) -> tardigrade.EffectOut<i64> {
        if count > 0 && count % 2 == 0 {
            let spec = tardigrade.EffectSpec.of("notify", NotifyPayload { count })
            tardigrade.EffectOut.with_effect(move count, move spec)
        } else {
            tardigrade.EffectOut.view(move count)
        }
    }
}
```

Supply `NotifyLive` in a `provide` block to execute proposed notification effects.

### Define methods

Methods give callers typed inputs and outputs. Each method appends events to the log and reads the resulting state from the graph.

```blood
pub struct Increment {}

impl tardigrade.Method<CounterHandles, (), i64, ()> for Increment {
    fn on_receive(handles: CounterHandles, mut g: tardigrade.Graph, _input: ()) -> Vec<tardigrade.EventRecord> {
        [g.send(handles.count_in, CounterEvent.Incremented)]
    }

    fn result(handles: CounterHandles, g: tardigrade.Graph, _input: ()) -> tardigrade.MethodStatus<i64, ()> fails { atoms.ReadError } {
        let count = g.read(handles.count)?
        tardigrade.MethodStatus.Completed { output: count }
    }
}
```

### Compose atoms into an actor

Implement `tardigrade.Program` to wire reducers and effects onto a `tardigrade.Graph`, then wake it with `Actor.wake`.

```blood
pub struct CounterHandles {
    pub count: atoms.Atom<i64>,
    pub count_in: tardigrade.Input<CounterEvent>,
    pub view: atoms.Atom<i64>,
}

pub struct Counter {}

impl tardigrade.Program<CounterHandles> for Counter {
    fn build(_program: Counter, mut g: tardigrade.Graph) -> CounterHandles {
        let (count, count_in) = g.reduce<i64, CounterEvent, Count>("count", 0)
        let view = g.effect<atoms.Atom<i64>, i64, i64, EvenNotify>("notify", count)
        CounterHandles { count, count_in, view }
    }
}

let counter = tardigrade.Actor.wake(Counter {})?
```

```text
event log -> count -> notify -> counter
```

See [examples/counter/main.blood](examples/counter/main.blood) for the complete counter actor.

### Agent actor

The `tardigrade.agent.Program` composes the agent atoms with defaults you can override.

```blood
let agent = tardigrade.Actor.wake(tardigrade.agent.Program {
    system: "You are Meeseeks. Your purpose is to help the user complete their task.",
    compaction: tardigrade.agent.CompactConfig {
        max_messages: 5,
        keep_recent: 2,
    },
})?
```

See [examples/agent/main.blood](examples/agent/main.blood) for the full agent example.

## Primitives

| Primitive | Trait | Graph / Actor API | Purpose |
| --- | --- | --- | --- |
| Event | `tardigrade.Event` | `g.send(in, ev)` | Named event appended to `EventLog` |
| Reducer | `tardigrade.Reducer<S, E>` | `g.reduce(port, init)` | Folds events into persisted state |
| Derived atom | `atoms.Derive<In, Out>` | `g.derive(deps)` | Pure memoized computation over upstream atoms |
| Effect atom | `tardigrade.Effect<In, V>` | `g.effect(name, deps)` | Derives a view and proposes side effects |
| Method | `tardigrade.Method<H, In, Out, Err>` | `actor.call(...)` | External typed command or query |
| Program | `tardigrade.Program<H>` | `Actor.wake(program)` | Wires atoms onto `Graph` and returns handles |

## Hosting

### Compile to WebAssembly

Compile the actor to a freestanding Wasm module (~63 kB gzipped):

```sh
blood build tardigrade.wasm.root --emit cdylib --target wasm32 --release \
  -o examples/cf-worker/src/tardigrade_agent.wasm
```

### Cloudflare Workers

Host the Wasm module in a Durable Object using `TardigradeDO`:

```ts
import wasmModule from "./tardigrade_agent.wasm";
import { TardigradeDO } from "../../../platform/cloudflare/src/index.ts";

export class AgentDO extends TardigradeDO<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env, wasmModule as WebAssembly.Module);
  }
}
```

`TardigradeDO` stores events and checkpoints in Durable Object SQLite, runs the Wasm state machine, and uses alarms to recover active turns.

```text
Worker -> AgentDO [DO SQLite]
            ├── Blood Wasm
            └── Watchdog Alarm
```

Run locally or deploy:

```sh
cd examples/cf-worker
cf dev
cf deploy
```

See [examples/cf-worker/src/index.ts](examples/cf-worker/src/index.ts) for the full Worker setup. To run as a native Blood process, see [examples/agent/main.blood](examples/agent/main.blood) and [bench/server.blood](bench/server.blood).

## Contributing

See [CONTRIBUTING.md](../CONTRIBUTING.md).
