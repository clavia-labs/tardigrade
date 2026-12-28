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
```

### Derive durable state using reducers

Reducers derive durable state using existing state and an incoming event. This counter starts at zero and handles increment and decrement events.

```blood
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

impl tardigrade.Command for NotifyPayload {
    fn name() -> str { "notify" }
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

Methods are plain Blood functions that send events to the actor and read its state.

```blood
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

```blood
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
| Reducer | `tardigrade.Reducer<S, E>` | `g.reduce(port, init, r)` | Folds events into persisted state |
| Derived atom | `atoms.Derive<In, Out>` | `g.derive(deps, d)` | Pure memoized computation over upstream atoms |
| Effect atom | `tardigrade.Effect<In, V>` | `g.effect(name, deps, e)` | Derives a view and proposes side effects |
| Method | `tardigrade.Method<A, In, Out, Err>` | `actor.call(m, in)` | Two-phase async or cancellable actor interaction |
| Program | `tardigrade.Program<A>` | `Actor.wake(program)` | Wires atoms onto `Graph` and returns them |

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
