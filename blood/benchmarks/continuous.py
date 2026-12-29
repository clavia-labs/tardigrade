"""Aggregate paired turn-by-turn workerd samples from the continuous benchmark."""

import json
import sys
from pathlib import Path
from statistics import median

output = Path(sys.argv[2])
reference = json.loads(output.with_name("million.json").read_text())
rows = [json.loads(line) for line in Path(sys.argv[1]).read_text().splitlines()]
history = reference["historyTurns"]
turns = history + reference["measuredTurns"]
expected = reference["runs"][0]["audit"]
assert len(rows) == len(reference["runs"])
assert len(set(r["pid"] for r in rows)) == len(rows)
summary = {}
for name in reference["summary"]:
    group = [r for r in rows if r["name"] == name]
    previous = [r for r in reference["runs"] if r["name"] == name]
    assert len(group) == len(previous) == 6
    for r in group:
        assert r["version"] == previous[0]["version"]
        assert r["audit"] == {**expected, "calls": expected["calls"] + 2 * history}
        assert len(r["samples"]) == turns + 1 and min(r["samples"]) > 0
    curve = [median(points) for points in zip(*(r["samples"] for r in group))]
    summary[name] = dict(
        curve=curve,
        start=curve[0],
        atMillion=curve[history],
        end=curve[-1],
        growth=median(r["samples"][-1] - r["samples"][0] for r in group),
        sampledPeak=median(max(r["samples"]) for r in group),
        resumed=reference["summary"][name]["rss"],
    )
    print(name, {k: round(v, 2) for k, v in summary[name].items() if k != "curve"})
output.write_text(
    json.dumps(
        dict(
            historyTurns=history,
            historyTokens=reference["historyTokens"],
            measuredTurns=reference["measuredTurns"],
            unit="MiB",
            sampling="One local workerd PID per run. RSS after wake and every completed turn, no forced GC. Medians across six runs. Growth and sampled peak computed separately within each run before aggregation.",
            workload="200 scripted code-reading turns with one tool each, followed by 10 turns with eight tools each. No compaction.",
            restartResults="million.json",
            summary=summary,
            runs=rows,
        ),
        indent=2,
    )
    + "\n"
)
