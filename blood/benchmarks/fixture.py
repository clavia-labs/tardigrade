"""Build a local code-reading history measured as the benchmark's normalized JSON."""

import json
import subprocess
import sys
from pathlib import Path

import tiktoken

root = Path(__file__).resolve().parents[3]
enc = tiktoken.get_encoding("o200k_base")
out = Path(sys.argv[1])
target = 1_000_000
count = 200
files = subprocess.check_output(
    ["git", "ls-files", "*.ts", "*.tsx"], cwd=root, text=True
).splitlines()
source = "".join(
    f"\n// {f}\n" + (root / f).read_text()
    for f in files
    if (root / f).is_file() and (root / f).stat().st_size < 100000
)
tokens = enc.encode_ordinary(source)
print(len(tokens))
assert len(tokens) >= target
history, records, prompts = [], [], []
cursor = 0
for i in range(count):
    text = f"Read source chunk {i + 1} and identify the exported declarations. tools=1"
    prompts.append(text)
    history.extend(
        [
            ["user", text, []],
            ["assistant", "", [i + 1]],
            ["tool", "", []],
            ["assistant", "done after 1 lookups", []],
        ]
    )
    if i < count - 1:
        records.append(enc.decode(tokens[cursor : cursor + 4470]))
        cursor += 4470
        history[-2][1] = records[-1]


def size():
    return len(
        enc.encode_ordinary(
            json.dumps(history, ensure_ascii=False, separators=(",", ":"))
        )
    )


remaining = target - size()
print(remaining)
assert remaining > 0
length = remaining
for _ in range(8):
    history[-2][1] = enc.decode(tokens[cursor : cursor + length])
    delta = target - size()
    if 0 <= delta <= 8:
        history[-2][1] += " x" * delta
        break
    length += delta
assert size() == target, size()
records.append(history[-2][1])
(out / "fixture.json").write_text(json.dumps(dict(prompts=prompts, records=records)))
print(size(), len(history), len(records[-1]))
