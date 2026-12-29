const coastline = new URL("./land.svg", import.meta.url);

const globe = document.querySelector("#globe");
const canvas = globe.querySelector("canvas");
const ctx = canvas.getContext("2d");
const size = canvas.width;
const frame = ctx.createImageData(size, size);
const map = new Image();
map.src = coastline;
await map.decode();
const width = 2048,
  height = width / 2;
const surface = document.createElement("canvas");
surface.width = width;
surface.height = height;
const pen = surface.getContext("2d");
pen.drawImage(map, 0, 0, width, height);
const land = pen.getImageData(0, 0, width, height).data;
const tone = new Float32Array(width * height);
let seed = 135;
function random() {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
}
const field = Float32Array.from({ length: 256 * 256 }, random);
function noise(x, y) {
  const u = Math.floor(x),
    v = Math.floor(y);
  const a = x - u,
    b = y - v;
  const row = (j) =>
    field[(j & 255) * 256 + (u & 255)] * (1 - a) +
    field[(j & 255) * 256 + ((u + 1) & 255)] * a;
  return row(v) * (1 - b) + row(v + 1) * b;
}
for (let i = 0; i < tone.length; i++) {
  const x = i % width,
    y = Math.floor(i / width);
  const rock = land[i * 4 + 3] / 255;
  const relief =
    noise(x / 32, y / 32) * 0.32 +
    noise(x / 8, y / 8) * 0.38 +
    noise(x / 2, y / 2) * 0.3;
  tone[i] =
    0.105 + relief * 0.17 + rock * (0.31 + relief * 0.72) + random() * 0.065;
}
const longitude = new Float32Array(size * size);
const latitude = new Int32Array(size * size);
const light = new Float32Array(size * size);
const grain = new Float32Array(size * size);
const rim = new Float32Array(size * size);
const radius = size * 0.47;
const dots = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
for (let i = 0; i < longitude.length; i++) {
  const col = i % size,
    row = Math.floor(i / size);
  const x = (col - size / 2) / radius,
    y = (size / 2 - row) / radius;
  const z2 = 1 - x * x - y * y;
  if (z2 < 0) continue;
  const z = Math.sqrt(z2);
  const north = 0.22 * x + 0.94 * y + 0.26 * z;
  longitude[i] =
    width *
    (0.5 +
      Math.atan2(
        0.974 * x - 0.228 * y,
        0.966 * z - 0.26 * (0.227 * x + 0.974 * y),
      ) /
        (2 * Math.PI));
  latitude[i] =
    Math.min(
      height - 1,
      Math.floor(height * (0.5 - Math.asin(north) / Math.PI)),
    ) * width;
  const sun = Math.max(0, 0.47 * z + 0.46 * y - 0.75 * x);
  light[i] = 0.036 + Math.pow(sun, 0.72);
  rim[i] = Math.pow(1 - z, 6) * (0.12 + sun * 0.88);
  grain[i] =
    (dots[(row % 4) * 4 + (col % 4)] / 16 - 0.45) * 0.36 +
    (random() - 0.5) * 0.41;
}
const angle = 18;
function draw() {
  const offset = (angle * width) / 360;
  for (let i = 0; i < light.length; i++) {
    if (!light[i]) continue;
    const u = longitude[i] + offset;
    const column = Math.floor(u);
    const start = latitude[i] + (column & (width - 1));
    const next = latitude[i] + ((column + 1) & (width - 1));
    const value = tone[start] + (tone[next] - tone[start]) * (u - column);
    const gray = value * light[i] + rim[i];
    const ink = Math.max(
      0,
      Math.min(1, gray + grain[i] * Math.min(1, gray * 4)),
    );
    frame.data[i * 4] = 246;
    frame.data[i * 4 + 1] = 241;
    frame.data[i * 4 + 2] = 232;
    frame.data[i * 4 + 3] = ink * 255;
  }
  ctx.putImageData(frame, 0, 0);
}
draw();
