const { summary } = await fetch("/blood/million.json").then((response) =>
  response.json(),
);
const { summary: isolate, limitMiB } = await fetch("/blood/isolate.json").then(
  (response) => response.json(),
);
const { worker, nativeAgentMacArm64 } = await fetch("/blood/size.json").then(
  (response) => response.json(),
);
document.querySelector("#native-size").textContent =
  (nativeAgentMacArm64 / 1024 ** 2).toFixed(2) + " MiB";
const comparisonTabs = document.querySelector("#bench-tabs").content;
const targets = [
  "blood",
  ...Array.from(comparisonTabs.querySelectorAll("button"), (button) => button.dataset.target),
];
const metrics = [
  ["Cold latency", "ms", "cold"],
  ["Warm latency", "ms", "warm"],
].map(([label, unit, key]) => [
  label,
  unit,
  ...targets.map((name) => summary[name][key]),
]);
const bundles = ["Raw", "Gzip"].map((label, column) => [
  label,
  "KiB",
  ...targets.map(
    (name) =>
      Object.values(worker[name]).reduce((sum, file) => sum + file[column], 0) /
      1024,
  ),
]);
function table(section, values) {
  const rows = values.map(([name, unit, blood]) => {
    const row = document.createElement("div");
    row.className = "comparison";
    const digits = unit === "ms" ? 2 : 1;
    row.innerHTML = `<span>${name}</span><div class="meter" aria-hidden="true"><div></div></div><span class="advantage"></span><span>${blood.toFixed(digits)} ${unit}</span><span></span>`;
    section.querySelector(".metric-rows").append(row);
    return row;
  });
  return (index, name) => {
    section
      .querySelectorAll("[data-other]")
      .forEach((label) => (label.textContent = name));
    values.forEach(([, unit, blood, ...others], i) => {
      const baseline = others[index];

      const row = rows[i];
      const peak = Math.max(blood, baseline);
      const meter = row.querySelector(".meter");
      meter.style.setProperty("--baseline", (baseline / peak) * 100 + "%");
      meter.firstElementChild.style.width = (blood / peak) * 100 + "%";
      row.querySelector(".advantage").textContent =
        unit === "ms"
          ? (baseline / blood).toFixed(2) + "× faster"
          : Math.round(100 * (1 - blood / baseline)) + "% smaller";
      row.lastElementChild.textContent =
        baseline.toFixed(unit === "ms" ? 2 : 1) + " " + unit;
    });
  };
}
const turn = document.querySelector("#turn");
const x = (n) => 50 + (640 * n) / turn.max;

function plot(index, label) {
  const series = isolate[targets[index + 1]];
  const ceiling =
    Math.ceil(
      Math.max(
        ...Object.values(isolate).flatMap((row) => row.curve),
        limitMiB,
      ) / 50,
    ) * 50;
  const y = (value) => 210 - (value * 200) / ceiling;
  const grid = document.querySelector("#grid");
  grid.replaceChildren();
  for (let i = 0; i <= ceiling; i += 50)
    grid.innerHTML += `<text x="0" y="${y(i) + 5}">${i}</text><line x1="50" x2="690" y1="${y(i)}" y2="${y(i)}"/>`;
  grid.innerHTML += `<line id="limit-line" x1="50" x2="690" y1="${y(limitMiB)}" y2="${y(limitMiB)}"/><text id="limit-label" x="0" y="${y(limitMiB) + 5}">${limitMiB}</text>`;
  const path = (curve) =>
    curve.map((v, i) => (i ? "L" : "M") + x(i) + "," + y(v)).join(" ");
  document
    .querySelector("#blood-curve")
    .setAttribute("d", path(isolate.blood.curve));
  document.querySelector("#other-curve").setAttribute("d", path(series.curve));
  const first = series.curve.findIndex((value) => value >= limitMiB);
  const marker = document.querySelector("#limit-icon");
  const jump = document.querySelector("#cross-turn");
  marker.setAttribute("transform", `translate(62 ${y(limitMiB)})`);
  jump.hidden = first < 0;
  if (first >= 0) {
    jump.textContent = `Turn ${first}`;
    jump.onclick = () => {
      turn.value = first;
      turn.oninput();
      turn.focus({ preventScroll: true });
    };
  }
  const less = Math.round(100 * (1 - isolate.blood.end / series.end));
  document.querySelector("#memory-takeaway").innerHTML =
    `Tardigrade Blood uses <mark>${less}% less</mark> isolate memory than ${label} after ${turn.max} agent turns.`;
  const peak = Math.max(...series.usedCurve).toFixed(1);
  document.querySelector("#peak-note").textContent =
    first < 0
      ? `${label} stayed below ${limitMiB} MiB. Peak used memory was ${peak} MiB.`
      : ` · ${label} crossed ${limitMiB} MiB allocated. Peak used memory was ${peak} MiB.`;
  turn.oninput = () => {
    const n = Number(turn.value);
    document.querySelector("#turn-number").textContent = "Turn " + n;
    document.querySelector("#blood-memory").textContent =
      "Blood " + isolate.blood.curve[n].toFixed(1) + " MiB";
    document.querySelector("#other-memory").textContent =
      label + " " + series.curve[n].toFixed(1) + " MiB";
    for (const attr of ["x1", "x2"])
      document.querySelector("#probe").setAttribute(attr, x(n));
  };
  turn.oninput();
}
function bindComparison(section, render) {
  const controls = comparisonTabs.firstElementChild.cloneNode(true);
  section.lastElementChild.prepend(controls);
  const buttons = [...controls.querySelectorAll("button")];
  function select(index) {
    buttons.forEach((button, i) =>
      button.setAttribute("aria-pressed", i === index),
    );
    render(index, buttons[index].textContent);
  }
  buttons.forEach((button, index) => {
    button.setAttribute("aria-controls", section.id);
    button.onclick = () => select(index);
  });
  select(0);
}

const latency = document.querySelector("#latency");
const size = document.querySelector("#size");
const showLatency = table(latency, metrics);
const showSize = table(size, bundles);
bindComparison(latency, (index, name) => {
  showLatency(index, name);
  const warm = metrics[1];
  const ratio = (warm[3 + index] / warm[2]).toFixed(2);
  latency.querySelector(".takeaway").innerHTML =
    `Tardigrade Blood is <mark>${ratio}×</mark> faster than ${name} on median warm agent turns.`;
});
bindComparison(document.querySelector("#memory"), plot);
bindComparison(size, (index, name) => {
  showSize(index, name);
  size.querySelector("#ts-loc").hidden = targets[index + 1] !== "tardie";
  const gzip = bundles[1];
  const savings = Math.round(100 * (1 - gzip[2] / gzip[3 + index]));
  size.querySelector(".takeaway").innerHTML =
    `Tardigrade Blood is <mark>${savings}% smaller</mark> than ${name} after gzip.`;
});
