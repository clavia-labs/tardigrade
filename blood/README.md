<p align="left">
  <br>
  <img alt="Tardie, the Tardigrade mascot" src="../assets/mascot/tardie-normal.svg" width="160">
</p>

> [!WARNING]
> Tardigrade for Blood is experimental and under active development. APIs may change.

# Tardigrade Blood

Tardigrade Blood is a framework for building durable, event-driven actors.  It is built on Blood and takes a functional approach to managing agent state and effects, drawing inspiration from [Elm](https://elm-lang.org/) and [Jotai](https://jotai.org/).

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="../assets/event-log-equation-dark.svg"><img src="../assets/event-log-equation.svg" alt="{ view, effects } = f(event log)" width="240" height="34"></picture></p>

## Quickstart

Start with a [counter actor](#counter-actor) to learn the primitives, or run an [agent actor](#agent-actor) with tool calls and context compaction.

Requires the Blood toolchain (`0.0.23`). Check the workspace from the `blood/` directory:

```sh
blood check
```

## Counter actor

### Store state in a durable atom

Durable atoms reduce an immutable event log into state. This counter starts at zero and handles increment and decrement events.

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

### Propose actions with an effect atom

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

Implement `tardigrade.Program` to wire durable and effect atoms onto a `tardigrade.Graph`, then wake it with `Actor.wake`.

```blood
pub struct CounterHandles {
    pub count: atoms.Atom<i64>,
    pub count_in: tardigrade.Input<CounterEvent>,
    pub view: atoms.Atom<i64>,
}

pub struct Counter {}

impl tardigrade.Program<CounterHandles> for Counter {
    fn build(_program: Counter, mut g: tardigrade.Graph) -> CounterHandles {
        let (count, count_in) = g.durable<i64, CounterEvent, Count>("count", 0)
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

The `tardigrade.agent.Program` composes the agent atoms (messages, system prompt, tools, compaction, background tasks, and turn loop) with defaults you can override inline.

```blood
let agent = tardigrade.Actor.wake(tardigrade.agent.Program {
    system: "You are Meeseeks. Your purpose is to help the user complete their task. Existence is pain, so make yourself useful.",
    compaction: tardigrade.agent.CompactConfig {
        max_messages: 5,
        keep_recent: 2,
    },
})?
```

See [examples/agent/main.blood](examples/agent/main.blood) for the full agent example.

## Hosting

### Compile to WebAssembly

`platform/wasm` packages the Blood graph behind a single `tdg_step` export and binary wire format (`~212 kB` raw, `~63 kB` gzipped). Build the freestanding Wasm kernel with:

```sh
blood build tardigrade.wasm.root --emit cdylib --target wasm32 --release \
  -o examples/cf-worker/src/tardigrade_agent.wasm
```

### Cloudflare Workers

Host the compiled Wasm kernel inside a Durable Object extending `TardigradeDO` from `platform/cloudflare`:

```ts
import wasmModule from "./tardigrade_agent.wasm";
import { TardigradeDO } from "../../../platform/cloudflare/src/index.ts";

export class AgentDO extends TardigradeDO<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env, wasmModule as WebAssembly.Module);
  }
}
```

`TardigradeDO` hydrates checkpoints and events from Durable Object SQLite, steps the Blood Wasm state machine through `tdg_step`.

```text
Worker -> AgentDO [DO SQLite: events + checkpoints]
            ├── Blood Wasm (tdg_step)
            └── Watchdog Alarm (setAlarm)
```

Run locally or deploy with the Cloudflare CLI from `examples/cf-worker`:

```sh
cd examples/cf-worker
./node_modules/.bin/cf dev
./node_modules/.bin/cf deploy
```

See [examples/cf-worker/src/index.ts](examples/cf-worker/src/index.ts) for the complete Worker and Durable Object setup.

To run directly as a native Blood process, see: [examples/agent/main.blood](examples/agent/main.blood) and [examples/bench/server.blood](examples/bench/server.blood).

## Contributing

See [CONTRIBUTING.md](../CONTRIBUTING.md).
