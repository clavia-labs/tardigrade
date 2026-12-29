const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join("");
const face = `<circle cx="50" cy="50" r="44" fill="url(#steel)"/><circle cx="50" cy="50" r="40" fill="#181718"/><circle cx="50" cy="50" r="36" fill="#ded9d0"/>
<g stroke="#191816">${repeat(60, (i) => `<path transform="rotate(${i * 6} 50 50)" stroke-width="${i % 5 ? 1 : 2}" d="M50 15v${i % 5 ? 2 : 6}"/>`)}
<path d="M34 34L50 50L73 37" stroke-width="3" fill="none"/>
<path d="M50 57V22" stroke="#e42e26" transform="rotate(145 50 50)"/>
<circle cx="50" cy="50" r="3" fill="#ff4138"/></g>`;
const drawings = {
  EventLog: `<rect x="9" y="6" width="82" height="88" rx="7" fill="url(#steel)"/>
<rect x="13" y="10" width="74" height="80" rx="5" fill="#181716"/>
<circle cx="48" cy="46" r="32" fill="url(#steel)"/>
${repeat(8, (i) => `<circle cx="48" cy="46" r="${14 + i * 2.2}" opacity=".48" stroke-width=".6"/>`)}
<circle cx="48" cy="46" r="12" fill="#ded9d0"/><circle cx="48" cy="46" r="5" fill="#151515"/>
<path d="M65 79L73 54L65 36L79 53L78 79Z" fill="url(#steel)"/>
<circle cx="72" cy="78" r="8" fill="#161616"/><circle cx="72" cy="78" r="4" fill="#ddd6ca"/>
${[18, 82].map((x) => [15, 85].map((y) => `<circle cx="${x}" cy="${y}" r="2"/>`).join("")).join("")}`,
  Clock: `<rect x="90" y="45" width="9" height="10" rx="2" fill="url(#steel)"/>${face}`,
  Sandbox: `<path fill="#161514" d="M50 4 90 26V73L50 96 10 73V26Z"/>
<path stroke-dasharray="3 3" stroke="#858079" d="M50 4V51L10 73M50 51 90 73"/>
<path fill="#e0dacf" d="M50 25 72 37 50 50 28 37Z"/>
<path fill="url(#steel)" d="M28 37 50 50V76L28 63Z"/>
<path fill="#716e68" d="M72 37 50 50V76L72 63Z"/>
<path stroke="#efe9df" stroke-width="2" stroke-linejoin="round" d="M50 4 90 26V73L50 96 10 73V26ZM10 26 50 49 90 26M50 49V96"/>
${[[50, 4], [90, 26], [90, 73], [50, 96], [10, 73], [10, 26], [50, 49]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3" fill="url(#steel)"/>`).join("")}`,
  Host: `${[10, 31, 52]
    .map(
      (x, i) => `<g transform="translate(${x} ${10 + i * 5})">
<rect width="19" height="${80 - i * 5}" rx="3" fill="url(#steel)"/>
<path stroke="#191817" stroke-width="2" d="M1 8H18M1 12H18M1 ${69 - i * 5}H18M1 ${73 - i * 5}H18"/>
<rect x="5" y="19" width="9" height="26" fill="#181716"/></g>`,
    )
    .join("")}
<g transform="rotate(-14 86 88)"><rect x="80" y="24" width="15" height="66" rx="2" fill="url(#steel)"/>
<path stroke="#191817" stroke-width="2" d="M81 31H94M81 35H94M81 78H94M81 82H94"/></g>`,
  Model: `<g stroke="#bcb6ac" stroke-width=".95">${[23, 50, 77].map((y) => [14, 38, 62, 86].map((h) => `<path d="M13 ${y} L50 ${h} L87 ${y}"/>`).join("")).join("")}</g>
${[
  [13, [23, 50, 77]],
  [50, [14, 38, 62, 86]],
  [87, [23, 50, 77]],
]
  .map(([x, rows]) =>
    rows
      .map((y) => `<circle cx="${x}" cy="${y}" r="8" fill="url(#steel)"/>`)
      .join(""),
  )
  .join("")}`,
  "std.tasks.Tasks": `<g stroke-width="3">${repeat(12, (i) => `<path d="M${17 + i * 6} 5v90M5 ${17 + i * 6}h90"/>`)}</g>
<rect x="12" y="12" width="76" height="76" rx="5" fill="url(#steel)"/>
<rect x="17" y="17" width="66" height="66" rx="3" fill="#171616"/>
<rect x="25" y="25" width="50" height="50"/>
${repeat(8, (i) => repeat(8, (j) => `<rect x="${27 + i * 6}" y="${27 + j * 6}" width="4" height="4" fill="${(i * 3 + j * 7 + i * j) % 5 < 2 ? "#d8d2c9" : "#484643"}" stroke="none"/>`))}`,
  Tools: `<g transform="rotate(42 50 50)">
<path fill="url(#steel)" d="M44 8a17 17 0 0 0 0 32L40 83a10 10 0 1 0 20 0L56 40a17 17 0 0 0 0-32v17l-6 4-6-4Z"/>
<circle cx="50" cy="84" r="5" fill="#121212"/><path d="M50 42V73" stroke="#232222" stroke-width="3"/></g>
<g transform="rotate(-42 50 50)"><path d="M47 4H53L55 16L53 19V60H47V19L45 16Z" fill="url(#steel)"/>
<rect x="40" y="49" width="20" height="47" rx="8" fill="url(#steel)"/>
<path d="M45 58v28M50 58v28M55 58v28" stroke="#242222" stroke-width="2"/></g>`,
};
document.querySelector("#service-defs").innerHTML =
  `<defs><linearGradient id="steel" x2="1" y2=".5">
${["#363432", "#f3efe6", "#aaa59d", "#444240", "#ede9df", "#343332"].map((color, i) => `<stop offset="${i / 5}" stop-color="${color}"/>`).join("")}
</linearGradient><pattern id="grain" width="2" height="2" patternUnits="userSpaceOnUse" patternTransform="rotate(32)"><circle cx="1" cy="1" r=".65" fill="#0c0b0b"/></pattern></defs>`;
function wireServices(graph) {
  const tokens = graph.querySelectorAll(".service");
  const rail = graph.querySelector(".services");
  const wires = graph.querySelector(".connections");
  const links = Array.from(tokens, (token) => {
    const name = token.textContent.replace(/,$/, "").replace(/^tardigrade\.\w+\./, "");
    const label =
      {
        "std.tasks.Tasks": "Task pool",
        EventLog: "SQLite",
        Host: "Libraries",
      }[name] ?? name;
    const art = document.createElement("div");
    art.className = "service-art";
    art.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true"><mask id="mask-${graph.parentElement.id}-${name}"><g fill="white" stroke="white" style="filter:brightness(100)">${drawings[name]}</g></mask><g stroke="#c8c3b9" stroke-width="1.2" fill="none">${drawings[name]}</g><rect width="100" height="100" fill="url(#grain)" mask="url(#mask-${graph.parentElement.id}-${name})"/></svg><span>${label}</span>`;
    rail.append(art);
    const link = document.createElementNS(wires.namespaceURI, "g");
    link.innerHTML =
      '<path/><circle r="2.3"/><circle r="3.5" stroke="#0c0b0b" stroke-width="1.5"/><path class="hit"/>';
    wires.append(link);
    return { token, art, link };
  });
  function highlight(selected) {
    for (const entry of links)
      for (const node of [entry.token, entry.art, entry.link])
        node.classList.toggle("active", entry === selected);
  }
  for (const entry of links) {
    for (const node of [entry.token, entry.art, entry.link]) {
      node.addEventListener("pointerenter", () => highlight(entry));
      node.addEventListener("pointerleave", () => highlight(null));
    }
  }
  function layout() {
    const bounds = graph.getBoundingClientRect();
    const below = getComputedStyle(rail).flexDirection === "row-reverse";
    for (const [index, { token, art, link }] of links.entries()) {
      const a = token.getBoundingClientRect(),
        b = art.firstChild.getBoundingClientRect();
      const x = a.right - bounds.left + 9,
        y = a.top - bounds.top + a.height / 2;
      const u = b.left - bounds.left + b.width * (below ? 0.5 : 0.08),
        v = b.top - bounds.top + (below ? -6 : b.height / 2);
      let d;
      if (below) {
        const lane = bounds.width - 4 - index * 8;
        const turn = v - 14 - index * 8;
        const r = Math.min(10, (lane - x) / 2, (lane - u) / 2);
        d = `M${x} ${y} H${lane-r} Q${lane} ${y} ${lane} ${y+r} V${turn-r} Q${lane} ${turn} ${lane-r} ${turn} H${u+r} Q${u} ${turn} ${u} ${turn+r} V${v}`;
      } else {
        const bend = u - 0.095 * bounds.width;
        d = `M${x} ${y} H${Math.max(x, bounds.width * 0.36)} C${bend} ${y} ${bend} ${v} ${u} ${v}`;
      }
      link.firstChild.setAttribute("d", d);
      link.lastChild.setAttribute("d", d);
      link.children[1].setAttribute("transform", `translate(${x} ${y})`);
      link.children[2].setAttribute("transform", `translate(${u} ${v})`);
    }
  }
  new ResizeObserver(layout).observe(graph);
  document.fonts.ready.then(layout);
}
for (const graph of document.querySelectorAll(".agent-graph"))
  wireServices(graph);

const tabs = [...document.querySelectorAll(".actor-controls [role=tab]")];
function showActor(selected) {
  for (const tab of tabs) {
    const active = tab === selected;
    tab.setAttribute("aria-selected", active);
    tab.tabIndex = active ? 0 : -1;
    document.getElementById(tab.getAttribute("aria-controls")).hidden = !active;
  }
}
function openLinkedActor() {
  const tab = tabs.find(
    (tab) => "#" + tab.getAttribute("aria-controls") === location.hash,
  );
  if (!tab) return;
  showActor(tab);
  document
    .getElementById(location.hash.slice(1))
    .scrollIntoView({ behavior: "instant" });
}
for (const [index, tab] of tabs.entries()) {
  tab.addEventListener("click", () => {
    showActor(tab);
    history.replaceState(
      history.state,
      "",
      "#" + tab.getAttribute("aria-controls"),
    );
  });
  tab.addEventListener("keydown", (event) => {
    const next = {
      ArrowLeft: (index + tabs.length - 1) % tabs.length,
      ArrowRight: (index + 1) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    tabs[next].focus();
    tabs[next].click();
  });
}
window.addEventListener("hashchange", openLinkedActor);
openLinkedActor();
