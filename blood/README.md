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

### Define events

Events are typed values appended to the actor's `EventLog`.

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
```

### Derive durable state using reducers

Reducers derive durable state using existing state and an incoming event. This counter starts at zero and handles increment and decrement events.

```rust
pub struct Count {}

impl tardigrade.Reduce<i64, CounterEvent> for Count {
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

```rust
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
```

A Blood service and layer execute proposed commands when the actor drains pending effects.

### Define methods

Methods are plain Blood functions that send events to the actor and read its state.

```rust
pub fn increment(mut counter: tardigrade.Actor<CounterAtoms>) -> i64
    needs { tardigrade.services.EventLog }
    fails { tardigrade.services.EventLogError, atoms.ReadError }
{
    counter.send(counter.atoms.count, CounterEvent.Incremented)?
    counter.read(counter.atoms.count)?
}

pub fn decrement(mut counter: tardigrade.Actor<CounterAtoms>) -> i64
    needs { tardigrade.services.EventLog }
    fails { tardigrade.services.EventLogError, atoms.ReadError }
{
    counter.send(counter.atoms.count, CounterEvent.Decremented)?
    counter.read(counter.atoms.count)?
}
```

### Compose atoms into an actor

Implement `tardigrade.Program` to wire reducers and effects onto a `tardigrade.Graph`, then wake it with `Actor.wake`.

```rust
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

let counter = tardigrade.Actor.wake(Counter {})?
let n = increment(mut counter)?
```

```text
event log -> count -> notify -> counter
```

See [examples/counter/main.blood](examples/counter/main.blood) for the complete counter actor.

### Agent actor

The `tardigrade.agent.Program` composes the agent atoms with defaults you can override.

```rust
let meeseeks = tardigrade.agent.Program {
    system: "You are Meeseeks. Your purpose is to help the user complete their task.",
    compaction: tardigrade.agent.Compaction {
        compact_at_percent: 80,
        compact_to_percent: 50,
    },
}
```

Provide the event log, model, and tool layers to wake the agent and run a turn:

```rust
provide {
    std.tasks.PoolTasks,
    tardigrade.platform.native.SqliteEventLog("./meeseeks.db"),
    ModelLive,
    ToolsLive,
} {
    let agent = tardigrade.Actor.wake(meeseeks)?
    let reply = tardigrade.agent.message(mut agent, "Help me take two strokes off my golf game.")?
    agent.checkpoint()?
}
```

See [examples/agent/main.blood](examples/agent/main.blood) for the full agent example.

## Primitives

| Primitive | Trait | Graph / Actor API | Purpose |
| --- | --- | --- | --- |
| Event | `tardigrade.Event` | `g.send(in, ev)` | Named event appended to `EventLog` |
| Reduce | `tardigrade.Reduce<S, E>` | `g.reduce(port, init, r)` | Folds events into persisted state |
| Derive | `atoms.Derive<In, Out>` | `g.derive(deps, d)` | Pure memoized computation over upstream atoms |
| Effect | `tardigrade.Effect<In, V>` | `g.effect(name, deps, e)` | Derives a view and proposes side effects |
| Method | `tardigrade.Method<A, In, Out, Err>` | `actor.call(m, in)` | Two-phase async or cancellable actor interaction |
| Program | `tardigrade.Program<A>` | `Actor.wake(program)` | Wires atoms onto `Graph` and returns them |

## Hosting

### Compile to WebAssembly

Compile the agent actor to a freestanding Wasm module:

```sh
cd platform/wasm-agent
blood build --emit cdylib --target wasm32-unknown-unknown --release --opt z \
  -o ../../examples/cf-worker/src/tardigrade_agent.wasm
```

### Cloudflare Workers

Host any compiled Blood actor Wasm module in a Durable Object using `host`:

```ts
import wasmModule from "./tardigrade_agent.wasm";
import { host } from "../../../platform/cloudflare/src/index.ts";

const worker = host(wasmModule as WebAssembly.Module, { binding: "AGENT", prefix: "/agent" });
export const AgentDO = worker.ActorObject;
export default worker;
```

`TardigradeDO` stores events and checkpoints in Durable Object SQLite, drives the Wasm HostIo state machine (SQL, buffers, HTTP fetch, streaming, and alarms), and keeps all actor logic inside Wasm.

Run locally or deploy:

```sh
cd examples/cf-worker
cf dev
cf deploy
```

See [examples/cf-worker/src/index.ts](examples/cf-worker/src/index.ts) for the Worker setup, [examples/custom-agent-wasm/main.blood](examples/custom-agent-wasm/main.blood) for a custom library Wasm agent, and [examples/agent/main.blood](examples/agent/main.blood) for a native Blood process.

## Contributing

See [CONTRIBUTING.md](../CONTRIBUTING.md).
