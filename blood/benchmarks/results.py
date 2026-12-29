import json
import sys
from pathlib import Path
from statistics import median

rows = [
    json.loads(line)
    for line in Path(sys.argv[1]).read_text().splitlines()
    if line.startswith("{")
]
assert len(rows) == 18
assert len({(r["audit"]["history"], r["audit"]["last"]) for r in rows}) == 1
summary = {}
for name, version in [("blood", "wasm"), ("pi", "1.12.0"), ("tardie", "0.61.0")]:
    group = [r for r in rows if r["name"] == name]
    assert len(group) == 6
    for row in group:
        assert row["version"] == version and row["audit"]["calls"] == 90
        assert len(row["times"]) == 10 and median(row["times"][1:]) == row["warm"]
    summary[name] = {
        k: median(r[k] for r in group) for k in ("cold", "warm", "rss", "bytes")
    }
    print(name, summary[name], summary[name]["bytes"] / 1048576)
data = dict(
    historyTokens=1000000,
    tokenizer="o200k_base",
    format="JSON [role, text, calls] tuples, excluding system and tool definitions",
    historyTurns=200,
    measuredTurns=10,
    toolsPerTurn=8,
    model="scripted",
    compactions=0,
    tsMaxContextMessages=1200,
    tsWatchdogMaxAttempts=1200,
    units=dict(cold="ms", warm="ms", rss="MiB", bytes="bytes"),
    aggregation="Median of six runs. Cold includes wake and first turn. Warm is the median of nine turns per run.",
    summary=summary,
    runs=rows,
)
Path(sys.argv[2]).write_text(json.dumps(data, indent=2) + "\n")
