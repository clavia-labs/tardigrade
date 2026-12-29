# Tardigrade Blood Benchmarks

Reproducible 1M-token `workerd` Durable Object benchmarks comparing Tardigrade Blood, Tardigrade TS, and `pi-durable`.

## Methodology

- **History**: 1,000,000 tokens across 200 turns counted with `o200k_base` on normalized `[role, text, calls]` tuples, excluding system prompt and tool definitions, with zero compaction.
- **Turns**: Each `workerd` Durable Object runs 10 measured turns with a scripted model and 8 tool calls per turn. Cold latency includes opening the actor and its first turn; warm latency is the median of the next 9 turns across 6 runs.
- **Isolate memory**: V8 heap plus Wasm linear memory sampled via `workerd`'s inspector after every turn (`results/isolate.json`, 210 turns).
- **Bundle size**: Unminified Worker JS plus imported Wasm modules, gzipped at level 9 (`results/size.json`).

## Files

- `million.mjs`: 1M-token cold and warm latency harness on `workerd`.
- `continuous.py`: 210-turn per-isolate memory growth sampler.
- `fixture.py`: 1M-token `o200k_base` conversation fixture generator.
- `results.py`: Aggregation and summary helper.
- `results/million.json`: Raw latency and RSS results.
- `results/isolate.json`: Per-turn V8 heap and Wasm memory curves.
- `results/size.json`: Worker JS, Wasm, and native macOS arm64 binary sizes.
