import { build } from "esbuild";
import { Miniflare } from "miniflare";
import {
  readFileSync,
  copyFileSync,
  writeFileSync,
  cpSync,
  mkdtempSync,
  appendFileSync,
} from "node:fs";
import { builtinModules } from "node:module";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { call, TARGETS } from "./bench/targets.ts";
import { turn, payload, fingerprint } from "./src/plan.ts";

function workerPid() {
  const children = execFileSync("ps", ["-A", "-o", "ppid=,pid=,comm="], {
    encoding: "utf8",
  })
    .trim()
    .split("\n")
    .map((line) => line.trim().split(/\s+/));
  const workers = children.filter(
    ([pid, , ...name]) =>
      Number(pid) === process.pid && name.join(" ").endsWith("workerd"),
  );
  assert.equal(workers.length, 1, "expected one workerd process");
  return workers[0][1];
}

function rss(pid = workerPid()) {
  const kb = Number(
    execFileSync("ps", ["-p", pid, "-o", "rss="], { encoding: "utf8" }),
  );
  assert(kb > 0);
  return kb / 1024;
}

const { prompts, records } = JSON.parse(readFileSync("fixture.json"));
const measured = Array.from({ length: 10 }, (_, i) => turn("m" + i, 8));
const expected = [];
function add(text, values) {
  expected.push({ role: "user", text });
  for (const [n, value] of values) {
    expected.push(
      { role: "assistant", text: "", calls: [n] },
      { role: "tool", text: value },
    );
  }
  expected.push({
    role: "assistant",
    text: "done after " + values.length + " lookups",
  });
}
prompts.forEach((p, i) => add(p, [[i + 1, records[i]]]));
const history = await fingerprint(expected);
measured.forEach(({ text }, i) =>
  add(
    text,
    Array.from({ length: 8 }, (_, j) => {
      const n = records.length + 8 * i + j + 1;
      return [n, payload(n)];
    }),
  ),
);
writeFileSync(
  "final.json",
  JSON.stringify(expected.map((m) => [m.role, m.text, m.calls ?? []])),
);
const last = await fingerprint(expected.slice(0, -1));
const targets = {
  ...TARGETS,
  blood: {
    entry: "src/blood_do.ts",
    objects: { BLOOD: "BloodDO" },
    version: "wasm",
  },
};
async function start(name, dir, seed) {
  const { entry, objects } = targets[name];
  const path = "dist/" + name + (seed ? "-seed" : "") + ".mjs";
  const modules = [{ type: "ESModule", path }];
  if (name === "blood")
    modules.push({ type: "CompiledWasm", path: "dist/tardigrade_agent.wasm" });
  await build({
    entryPoints: [entry],
    outfile: path,
    bundle: true,
    format: "esm",
    platform: "neutral",
    target: "es2024",
    conditions: ["workerd", "worker", "browser", "import"],
    mainFields: ["module", "main"],
    external: [
      "cloudflare:*",
      "node:*",
      "./tardigrade_agent.wasm",
      ...builtinModules,
    ],
    logLevel: "error",
    plugins: [
      {
        name: "fixture",
        setup(b) {
          b.onResolve({ filter: /\.wasm$/ }, ({ path, resolveDir }) => {
            if (name !== "tardie") return;
            const file = path.split("/").pop();
            copyFileSync(resolveDir + "/" + path, "dist/" + file);
            modules.push({ type: "CompiledWasm", path: "dist/" + file });
            return { path: "./" + file, external: true };
          });
          b.onLoad(
            { filter: /\/src\/(plan|pi|tardie|blood_do)\.ts$/ },
            ({ path }) => {
              let contents = readFileSync(path, "utf8");
              contents = contents
                .replace(
                  "createActorWorker({ actor,",
                  "createActorWorker({ watchdog: { policy: { maxAttempts: 1200 } }, actor,",
                )
                .replace("effect/unstable/rpc", "effect/rpc")
                .replace(
                  "compact(messages)",
                  "compact(messages, {maxContextMessages: 1200})",
                );
              if (path.endsWith("/plan.ts")) {
                const fixture = seed ? "seedRecords[n-1]" : "currentRecord";
                contents = contents.replace(
                  "const head =",
                  "if(n <= " +
                    records.length +
                    ") return " +
                    fixture +
                    "; const head =",
                );
                contents = contents.replace(
                  "const last =",
                  "latest=context; latestLength=context.length; calls++; const last =",
                );
                contents += `
                  let latest,latestLength,calls=0,currentRecord
                  export function provideRecord(value){currentRecord=value}
                  export async function audit(){
                    return {calls,history:await fingerprint(latest.slice(0,${prompts.length * 4})),last:await fingerprint(latest.slice(0,latestLength))}
                  }
                `;
                if (seed)
                  contents +=
                    "\nconst seedRecords=" + JSON.stringify(records) + ";";
              } else {
                contents =
                  'import {audit,provideRecord} from "./plan.ts";\n' + contents;
                if (path.endsWith("blood_do.ts")) {
                  contents = contents
                    .replace(
                      "const { text } = await request.json()",
                      "const { text, record } = await request.json()",
                    )
                    .replace(
                      "this.runFullTurn(text, true)",
                      "provideRecord(record); this.runFullTurn(text, true)",
                    );
                } else {
                  contents = contents.replace(
                    "async turn({ id, text }: Turn) {",
                    "async turn({ id, text, record }: Turn) { provideRecord(record);",
                  );
                }
                if (path.endsWith("pi.ts"))
                  contents = contents.replace(
                    '=> ({ content: [{ type: "text", text: payload(n)',
                    '=> ({ output: [{ type: "text", text: payload(n)',
                  );
                if (path.endsWith("blood_do.ts")) {
                  contents = contents.replace(
                    /const prompt = i % 3[^\n]*/,
                    "const prompt = " + JSON.stringify(prompts) + "[i]",
                  );
                  contents = contents.replace(
                    "bytes: this.ctx.storage.sql.databaseSize,",
                    "audit: await audit(), bytes: this.ctx.storage.sql.databaseSize,",
                  );
                } else {
                  contents = contents.replace(
                    "return { bytes: sql.databaseSize",
                    "return { audit: await audit(), bytes: sql.databaseSize",
                  );
                }
              }
              return { contents, loader: "ts" };
            },
          );
        },
      },
    ],
  });
  const mf = new Miniflare({
    modules,
    compatibilityDate: "2026-07-30",
    compatibilityFlags: ["nodejs_compat"],
    durableObjects: Object.fromEntries(
      Object.entries(objects).map(([k, className]) => [
        k,
        { className, useSQLite: true },
      ]),
    ),
    durableObjectsPersist: dir,
  });
  await mf.ready;
  return mf;
}
const [mode, ...names] = process.argv.slice(2);
for (const name of names) {
  console.log(mode, name);
  const root = "fixtures-" + name;
  if (mode === "continuous") {
    const dir = mkdtempSync("continuous-" + name + "-");
    const mf = await start(name, dir, false);
    try {
      if (name !== "blood") await call(mf, "/setup");
      await call(mf, "/wake");
      const pid = workerPid();
      const samples = [rss(pid)];
      const turns = prompts
        .map((text, i) => ({ text, id: "h" + i, record: records[i] }))
        .concat(measured);
      for (const m of turns) {
        await call(mf, "/turn", m);
        samples.push(rss(pid));
      }
      assert.equal(pid, workerPid());
      const stats = await call(mf, "/stats");
      assert.deepEqual(stats.audit, {
        calls: prompts.length * 2 + 90,
        history,
        last,
      });
      console.log(
        name,
        pid,
        samples[0],
        samples[prompts.length],
        samples.at(-1),
        Math.max(...samples),
      );
      appendFileSync(
        "continuous.jsonl",
        JSON.stringify({
          name,
          version: targets[name].version,
          pid,
          samples,
          ...stats,
        }) + "\n",
      );
    } finally {
      await mf.dispose();
    }
    continue;
  }
  assert(["run", "seed"].includes(mode));
  if (mode === "seed") {
    const dir = mkdtempSync(root + "-");
    const mf = await start(name, dir, true);
    try {
      if (name === "blood") await call(mf, "/seed", { turns: prompts.length });
      else {
        await call(mf, "/setup");
        for (let i = 0; i < prompts.length; i += 10) {
          console.log(i);
          await call(
            mf,
            "/seed",
            prompts
              .slice(i, i + 10)
              .map((text, j) => ({ id: "h" + (i + j), text })),
          );
        }
      }
    } finally {
      await mf.dispose();
    }
    writeFileSync(root + ".path", dir);
    continue;
  }
  const dir = mkdtempSync("trial-" + name + "-");
  cpSync(readFileSync(root + ".path", "utf8"), dir, { recursive: true });
  const mf = await start(name, dir, false);
  try {
    const begin = performance.now();
    await call(mf, "/wake");
    const open = performance.now() - begin;
    const times = [];
    for (const m of measured) {
      const at = performance.now();
      await call(mf, "/turn", m);
      times.push(performance.now() - at);
    }
    const memory = rss();
    const stats = await call(mf, "/stats");
    assert.deepEqual(stats.audit, { calls: 90, history, last });
    const row = {
      name,
      version: targets[name].version,
      open,
      times,
      cold: open + times[0],
      warm: times.slice(1).sort((a, b) => a - b)[4],
      rss: memory,
      ...stats,
    };
    console.log(JSON.stringify(row));
    appendFileSync("samples.jsonl", JSON.stringify(row) + "\n");
  } finally {
    await mf.dispose();
  }
}
