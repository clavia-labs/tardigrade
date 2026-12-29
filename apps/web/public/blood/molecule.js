const canvas = document.querySelector("#atom");
const ctx = canvas.getContext("2d");
const size = canvas.width;
const image = ctx.createImageData(size, size);
const depth = new Float32Array(size * size).fill(-Infinity);
const nodes = [
  [-80, 0, 3, 19],
  [-30, -21, 23, 25],
  [23, 12, 0, 28],
  [80, 0, -15, 19],
  [0, -62, -15, 15],
  [49, -57, 26, 19],
  [-37, 49, -25, 16],
  [5, 64, 31, 21],
  [-61, -65, -28, 11],
  [66, 48, 13, 13],
  [-10, 18, -50, 12],
];
const bonds = [
  [0, 1],
  [1, 2],
  [2, 3],
  [1, 4],
  [4, 5],
  [2, 5],
  [1, 6],
  [6, 7],
  [7, 2],
  [1, 8],
  [2, 9],
  [0, 10],
  [10, 3],
];
function solid(a, b, r) {
  const [x, y, z] = a,
    dx = b[0] - x,
    dy = b[1] - y,
    dz = b[2] - z;
  const length = dx * dx + dy * dy;
  for (let row = 0; row < size; row++)
    for (let col = 0; col < size; col++) {
      const u = (col / size - 0.5) * 200 - x,
        v = (row / size - 0.5) * 200 - y;
      const t = length
        ? Math.max(0, Math.min(1, (u * dx + v * dy) / length))
        : 0;
      const d = r * r - (u - t * dx) ** 2 - (v - t * dy) ** 2;
      if (d < 0) continue;
      const i = row * size + col;
      depth[i] = Math.max(depth[i], z + t * dz + Math.sqrt(d));
    }
}
for (const [a, b] of bonds) solid(nodes[a], nodes[b], 2.35);
for (const node of nodes) solid(node, node, node[3] * 0.8);
let seed = 42;
for (let i = 0; i < depth.length; i++) {
  const z = depth[i];
  if (!Number.isFinite(z)) continue;
  const dx = depth[i - 1] - depth[i + 1],
    dy = depth[i - size] - depth[i + size];
  const norm = Math.hypot(dx, dy, 1);
  const light = (-0.48 * dx - 0.72 * dy + 0.5) / norm;
  const specular = Math.max(0, (-0.28 * dx - 0.42 * dy + 0.86) / norm) ** 20;
  let shade = 0;
  for (const step of [2, 5, 10, 18, 28])
    if (depth[i - step * (1 + size)] > z + step * 0.55) shade += 0.14;
  seed = (seed * 16807) % 2147483647;
  const grain =
    (seed / 2147483647 - 0.5) * 0.4 +
    Math.sin((i % size) * 1.9) * Math.sin(Math.floor(i / size) * 1.9) * 0.23;
  const brightness =
    0.14 +
    0.8 * Math.max(0, light) +
    0.35 * specular +
    0.28 * (1 - 1 / norm) ** 3;
  const ink = Number.isFinite(norm)
    ? Math.max(
        0.015,
        Math.min(
          1,
          (brightness * (1 - shade) + z * 0.002 + grain - 0.19) * 1.52,
        ),
      )
    : 0.65;
  image.data.set([12 + ink * 239, 11 + ink * 234, 11 + ink * 224, 255], i * 4);
}
ctx.putImageData(image, 0, 0);
