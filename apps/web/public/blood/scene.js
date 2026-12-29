const scene = document.querySelector("#scene");
const canvas = document.querySelector("#signal");
const ctx = canvas.getContext("2d");

const paths = [];
let active = -1;

function wire(start, curves, label, x, y) {
  const path = new Path2D();
  path.moveTo(...start);
  for (const curve of curves) path.bezierCurveTo(...curve);
  paths.push(path);
  ctx.strokeStyle = "#0c0b0b";
  ctx.lineWidth = 7;
  ctx.stroke(path);
  ctx.strokeStyle = paths.length - 1 === active ? "#ff4138" : "#ff413840";
  ctx.lineWidth = 1.6;
  ctx.stroke(path);
  const [, , cx, cy, endX, endY] = curves.at(-1);
  ctx.save();
  ctx.translate(endX, endY);
  ctx.rotate(Math.atan2(endY - cy, endX - cx));
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(-9, -6);
  ctx.lineTo(0, 0);
  ctx.lineTo(-9, 6);
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = "#a6a19e";
  ctx.font =
    label === "effect" && scene.clientWidth < 500
      ? "10px Paper, monospace"
      : "12px Paper, monospace";
  ctx.textAlign = "center";
  ctx.fillText(label, x, y);
}
function layout() {
  paths.length = 0;
  const bounds = canvas.getBoundingClientRect();
  const scale = Math.min(devicePixelRatio, 2);
  canvas.width = bounds.width * scale;
  canvas.height = bounds.height * scale;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  function point(id) {
    const r = document.getElementById(id).getBoundingClientRect();
    return {
      x: r.left - bounds.left + r.width / 2,
      y: r.top - bounds.top + r.height / 2,
      r: r.width / 2,
    };
  }
  const atom = point("atom"),
    world = point("globe"),
    call = point("call"),
    result = point("result");
  const x = call.x + call.r + 9,
    rx = result.x + result.r + 9;
  const right = atom.x + atom.r * 0.99,
    left = atom.x - atom.r * 0.99;
  const edge = world.x - world.r * 0.94;
  if (call.y < atom.y - 120) {
    const bend = bounds.width * 0.68;
    wire(
      [x, call.y],
      [
        [bend + 60, call.y, bend, call.y + 94, atom.x + 20, call.y + 124],
        [
          atom.x,
          call.y + 144,
          atom.x,
          atom.y - atom.r - 15,
          atom.x,
          atom.y - atom.r * 0.8,
        ],
      ],
      "event",
      atom.x - 30,
      atom.y - atom.r - 6,
    );
    const outer = bounds.width - 5;
    wire(
      [world.x + world.r * 0.67, world.y - world.r * 0.66],
      [
        [outer, world.y - world.r, outer, result.y, outer - 54, result.y],
        [outer - 92, result.y, rx + 40, result.y, rx, result.y],
      ],
      "event",
      outer - 57,
      result.y - 10,
    );
  } else {
    const mid = (x + left) / 2;
    wire(
      [x, call.y],
      [[mid, call.y, mid, atom.y, left, atom.y]],
      "event",
      mid,
      (call.y + atom.y) / 2 - 15,
    );
    const bottom = bounds.height - 24;
    const origin = world.x + world.r * 0.48;
    wire(
      [origin, world.y + world.r * 0.81],
      [
        [origin + 24, bottom, origin + 18, bottom, world.x - 12, bottom],
        [world.x - 95, bottom, atom.x, bottom, atom.x - 37, bottom],
        [atom.x - 135, bottom, rx + 125, result.y, rx, result.y],
      ],
      "event",
      atom.x + 40,
      bottom - 12,
    );
  }
  wire(
    [right, atom.y],
    [[right + 25, atom.y, edge - 25, world.y, edge, world.y]],
    "effect",
    (right + edge) / 2,
    world.y - 12,
  );
}
function selectWire(index) {
  if (index === active) return;
  active = index;
  layout();
}
scene.addEventListener("pointermove", (event) => {
  const bounds = canvas.getBoundingClientRect();
  const x = ((event.clientX - bounds.left) * canvas.width) / bounds.width;
  const y = ((event.clientY - bounds.top) * canvas.height) / bounds.height;
  ctx.lineWidth = 18;
  selectWire(paths.findIndex((path) => ctx.isPointInStroke(path, x, y)));
});
scene.addEventListener("pointerleave", () => selectWire(-1));
new ResizeObserver(layout).observe(scene);
document.fonts.ready.then(layout);
