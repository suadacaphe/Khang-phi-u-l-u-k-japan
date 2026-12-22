// Development tool only (the game never runs it). Needs ffmpeg.
//   node tools/art.mjs sheet <original.png> <out.png> <cell> <frames> [extra colours] [fill] [feet|portrait|icon]
//     Cuts a drawing on a magenta background into a row of frames: same scale, feet on one line,
//     hard edges, colours from assets/palette.json plus up to [extra colours] new ones.
//     fill = how much of the cell the creature takes (1 = as big as fits, 0.75 = smaller).
//     feet = centre every frame on the feet, so a character does not slide when the pose changes.
//     portrait = the same, and the drawing touches the bottom of the cell.
//     icon = in the middle of the cell, both ways.
//   node tools/art.mjs place <original.png> <pieces> <out.png> <cell> <piece:x,y,width,height>...
//     Clothes laid over a character: the original has <pieces> drawings in a row; each named piece (0 = first)
//     is made to fit its box in a cell of its own. The cell lies exactly over the cell of the character.
//   node tools/art.mjs picture <original.png> <out.png> <width> <height> [extra colours]
//     Fills the whole output with the drawing (backgrounds, frames); a magenta border is cut off first.
//   node tools/art.mjs terrain <texture-original.png> <out.png> <edge colour> <inner colour> [base-original.png]
//     Makes a 4x4 sheet of 64px tiles joining a base ground (assets/tilesets/grass.png if none is given) to another ground.
//     Tile number = corners that are the other ground: top-left 1, top-right 2, bottom-left 4, bottom-right 8.
//   node tools/art.mjs check <cell> <file.png>...
//     Size, hard transparency, number of colours, colours outside the palette, feet line.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const footMargin = (cell) => (cell >= 128 ? 8 : 6); // empty pixels under the feet: battle 8 (ART-CONTRACT.md E, F), map 6 as in hero.png
const SIDE_MARGIN = 4;

// PALETTE=<file> tries a palette that is not approved yet; "sheet" then adds its new colours to that file.
const trialPalette = process.env.PALETTE;
const palette = JSON.parse(readFileSync(trialPalette ?? new URL("../assets/palette.json", import.meta.url)))
  .map((hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)));

function load(file) {
  const [width, height] = execFileSync("ffprobe", ["-v", "error", "-show_entries", "stream=width,height", "-of", "csv=p=0", file])
    .toString().trim().split(",").map(Number);
  const data = execFileSync("ffmpeg", ["-v", "error", "-i", file, "-f", "rawvideo", "-pix_fmt", "rgba", "-"], { maxBuffer: 1 << 28 });
  return { width, height, data };
}

function save({ width, height, data }, file) {
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${width}x${height}`, "-i", "-", "-frames:v", "1", file], { input: data });
}

const distance = (a, b) => 2 * (a[0] - b[0]) ** 2 + 4 * (a[1] - b[1]) ** 2 + 3 * (a[2] - b[2]) ** 2;
const nearest = (colour, list) => list.reduce((best, c) => (distance(c, colour) < distance(best, colour) ? c : best));
const isMagenta = (r, g, b) => Math.min(r, b) - g > 60 && Math.abs(r - b) < 90;
const hex = (c) => "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");

/** Box around everything solid between columns x0 and x1. */
function bounds(solid, width, height, x0, x1) {
  const box = { left: x1, right: -1, top: height, bottom: -1 };
  for (let y = 0; y < height; y++) for (let x = x0; x < x1; x++) if (solid[y * width + x]) {
    box.left = Math.min(box.left, x); box.right = Math.max(box.right, x);
    box.top = Math.min(box.top, y); box.bottom = Math.max(box.bottom, y);
  }
  return box;
}

/** The colours the palette misses most, found by k-means on badly matched pixels. */
function findExtraColours(pixels, count) {
  const far = pixels.filter((p) => distance(p, nearest(p, palette)) > 2500);
  if (!count || far.length < 30) return [];
  let centres = [far[0]];
  while (centres.length < count) {
    centres.push(far.reduce((best, p) => {
      const d = distance(p, nearest(p, centres));
      return d > best.d ? { d, p } : best;
    }, { d: -1 }).p);
  }
  for (let round = 0; round < 12; round++) {
    const sums = centres.map(() => [0, 0, 0, 0]);
    for (const p of far) {
      const s = sums[centres.indexOf(nearest(p, centres))];
      s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++;
    }
    centres = centres.map((c, i) => (sums[i][3] ? sums[i].slice(0, 3).map((v) => Math.round(v / sums[i][3])) : c));
  }
  return centres;
}

function makeSheet(input, output, cell, frames, extraCount, fill, align) {
  const { width, height, data } = load(input);
  const solid = new Uint8Array(width * height);
  for (let i = 0; i < solid.length; i++) {
    solid[i] = data[i * 4 + 3] > 127 && !isMagenta(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]) ? 1 : 0;
  }
  const part = width / frames;
  const boxes = Array.from({ length: frames }, (_, i) => bounds(solid, width, height, Math.floor(i * part), Math.floor((i + 1) * part)));
  const icon = align === "icon";
  let foot = align === "portrait" ? 0 : icon ? SIDE_MARGIN : footMargin(cell);
  const centres = boxes.map((b, i) => {
    const sole = Math.round((b.bottom - b.top) * 0.05);
    const base = align && !icon ? bounds(solid.subarray((b.bottom - sole) * width), width, sole, Math.floor(i * part), Math.floor((i + 1) * part)) : b;
    return (base.left + base.right + 1) / 2;
  });
  const widest = 2 * Math.max(...boxes.map((b, i) => Math.max(b.right + 1 - centres[i], centres[i] - b.left)));
  const ground = Math.max(...boxes.map((b) => b.bottom));
  const tallest = ground - Math.min(...boxes.map((b) => b.top)) + 1;
  const scale = Math.max(widest / (cell - 2 * SIDE_MARGIN), tallest / (cell - foot - SIDE_MARGIN)) / fill;
  if (icon) foot = Math.round((cell - tallest / scale) / 2);

  const out = { width: cell * frames, height: cell, data: Buffer.alloc(cell * frames * cell * 4) };
  const pixels = [];
  boxes.forEach((box, f) => {
    const centre = centres[f];
    for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) {
      const x0 = centre + (x - cell / 2) * scale, y0 = ground + 1 + (y - (cell - foot + 1)) * scale;
      let all = 0, n = 0; const sum = [0, 0, 0];
      for (let sy = Math.floor(y0); sy < y0 + scale; sy++) for (let sx = Math.floor(x0); sx < x0 + scale; sx++) {
        all++;
        if (sx < f * part || sx >= (f + 1) * part || sy < 0 || sy >= height || !solid[sy * width + sx]) continue;
        const i = (sy * width + sx) * 4;
        n++; sum[0] += data[i]; sum[1] += data[i + 1]; sum[2] += data[i + 2];
      }
      if (n * 2 >= all && n) pixels.push({ at: (y * out.width + f * cell + x) * 4, colour: sum.map((v) => v / n) });
    }
  });
  const extra = findExtraColours(pixels.map((p) => p.colour), extraCount);
  const colours = [...palette, ...extra];
  for (const { at, colour } of pixels) out.data.set([...nearest(colour, colours), 255], at);
  save(out, output);
  if (trialPalette) writeFileSync(trialPalette, JSON.stringify(colours.map(hex).sort(), null, 2) + "\n");
  console.log(output, `${out.width}x${out.height}`, "new colours:", extra.map(hex).join(" ") || "none");
}

function makePicture(input, output, width, height, extraCount) {
  const source = load(input), data = source.data;
  const solid = new Uint8Array(source.width * source.height);
  for (let i = 0; i < solid.length; i++) solid[i] = data[i * 4 + 3] > 127 && !isMagenta(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]) ? 1 : 0;
  const box = bounds(solid, source.width, source.height, 0, source.width);
  const stepX = (box.right + 1 - box.left) / width, stepY = (box.bottom + 1 - box.top) / height;
  const pixels = [];
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const x0 = box.left + x * stepX, y0 = box.top + y * stepY;
    let all = 0, n = 0; const sum = [0, 0, 0];
    for (let sy = Math.floor(y0); sy < y0 + stepY && sy < source.height; sy++) for (let sx = Math.floor(x0); sx < x0 + stepX && sx < source.width; sx++) {
      all++;
      if (!solid[sy * source.width + sx]) continue;
      n++; for (let k = 0; k < 3; k++) sum[k] += data[(sy * source.width + sx) * 4 + k];
    }
    if (n * 2 >= all && n) pixels.push({ at: (y * width + x) * 4, colour: sum.map((v) => v / n) });
  }
  const sample = pixels.filter((_, i) => i % Math.ceil(pixels.length / 40000) === 0).map((p) => p.colour);
  const extra = findExtraColours(sample, extraCount);
  const colours = [...palette, ...extra];
  const out = { width, height, data: Buffer.alloc(width * height * 4) };
  for (const { at, colour } of pixels) out.data.set([...nearest(colour, colours), 255], at);
  save(out, output);
  if (trialPalette) writeFileSync(trialPalette, JSON.stringify(colours.map(hex).sort(), null, 2) + "\n");
  console.log(output, `${width}x${height}`, "new colours:", extra.map(hex).join(" ") || "none");
}

function placePieces(input, pieces, output, cell, places) {
  const { width, height, data } = load(input), part = width / pieces;
  const solid = new Uint8Array(width * height);
  for (let i = 0; i < solid.length; i++) solid[i] = data[i * 4 + 3] > 127 && !isMagenta(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]) ? 1 : 0;
  // A thin dark line across an opening (where the face goes) is not part of the clothes.
  const thin = Math.round(width * 0.006), open = (i) => !solid[i], lines = [];
  const near = (i, step) => { for (let k = 1; k <= thin; k++) if (open(i + k * step)) return k; return Infinity; };
  for (let y = thin; y < height - thin; y++) for (let x = thin; x < width - thin; x++) {
    const i = y * width + x;
    if (solid[i] && Math.max(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]) < 110 && [1, width].some((step) => near(i, step) + near(i, -step) <= thin + 1)) lines.push(i);
  }
  for (const i of lines) solid[i] = 0;
  const out = { width: cell * places.length, height: cell, data: Buffer.alloc(places.length * cell * cell * 4) };
  places.forEach((place, f) => {
    const [piece, left, top, wide, tall] = place.split(/[:,]/).map(Number);
    const box = bounds(solid, width, height, Math.floor(piece * part), Math.floor((piece + 1) * part));
    const stepX = (box.right + 1 - box.left) / wide, stepY = (box.bottom + 1 - box.top) / tall;
    for (let y = 0; y < tall; y++) for (let x = 0; x < wide; x++) {
      if (left + x < 0 || left + x >= cell || top + y < 0 || top + y >= cell) continue;
      let all = 0, n = 0; const sum = [0, 0, 0];
      for (let sy = Math.floor(box.top + y * stepY); sy < box.top + (y + 1) * stepY; sy++) for (let sx = Math.floor(box.left + x * stepX); sx < box.left + (x + 1) * stepX; sx++) {
        all++;
        if (sx >= width || sy >= height || !solid[sy * width + sx]) continue;
        n++; for (let k = 0; k < 3; k++) sum[k] += data[(sy * width + sx) * 4 + k];
      }
      if (n * 2 >= all && n) out.data.set([...nearest(sum.map((v) => v / n), palette), 255], ((top + y) * out.width + f * cell + left + x) * 4);
    }
  });
  save(out, output);
  console.log(output, `${out.width}x${out.height}`);
}

/** A 64px tile that repeats without a seam: the last pixels fade, in a dither, into what lies before the first ones. */
function seamlessTile(file, size = 64, shrunk = 160, fade = 14) {
  const { width, data } = load(file);
  const scale = width / shrunk, start = fade + 4;
  const at = (x, y) => {
    const sum = [0, 0, 0]; let n = 0;
    for (let sy = Math.floor(y * scale); sy < (y + 1) * scale; sy++) for (let sx = Math.floor(x * scale); sx < (x + 1) * scale; sx++) {
      const i = (Math.min(sy, width - 1) * width + Math.min(sx, width - 1)) * 4;
      n++; for (let k = 0; k < 3; k++) sum[k] += data[i + k];
    }
    return sum.map((v) => v / n);
  };
  const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const wrap = (v, other) => (v >= size - fade && (v - size + fade + 0.5) / fade > (bayer[(v % 4) * 4 + (other % 4)] + 0.5) / 16 ? v - size : v);
  return (x, y) => nearest(at(start + wrap(x, y), start + wrap(y, x)), palette);
}

function makeTerrain(input, output, edgeHex, innerHex, baseInput) {
  const size = 64, grass = load(new URL("../assets/tilesets/grass.png", import.meta.url).pathname);
  const texture = seamlessTile(input), other = baseInput && seamlessTile(baseInput);
  const base = other ?? ((x, y) => [...grass.data.subarray((y * size + x) * 4, (y * size + x) * 4 + 3)]);
  const parse = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const edge = parse(edgeHex), inner = parse(innerHex);
  const wave = (x, y) => { // repeats every tile, so neighbouring tiles always meet
    const a = (2 * Math.PI * x) / size, b = (2 * Math.PI * y) / size;
    return 0.035 * Math.sin(a + 2 * b) + 0.03 * Math.sin(3 * a - b + 1) + 0.02 * Math.cos(3 * b + a);
  };
  const out = { width: size * 4, height: size * 4, data: Buffer.alloc(size * size * 64) };
  for (let tile = 0; tile < 16; tile++) for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const [tl, tr, bl, br] = [1, 2, 4, 8].map((bit) => (tile & bit ? 1 : 0));
    const height = (px, py) => {
      const u = (px + 0.5) / size, v = (py + 0.5) / size;
      return (tl * (1 - u) + tr * u) * (1 - v) + (bl * (1 - u) + br * u) * v + wave(px, py) - 0.5;
    };
    const slope = Math.hypot(height(x + 1, y) - height(x - 1, y), height(x, y + 1) - height(x, y - 1)) / 2;
    const depth = height(x, y) / Math.max(slope, 0.008); // about how many pixels inside the edge
    const colour = tile === 0 || (tile !== 15 && depth < 0) ? base(x, y)
      : tile !== 15 && depth < 2 ? edge : tile !== 15 && depth < 4 ? inner : texture(x, y);
    out.data.set([...colour, 255], (((tile >> 2) * size + y) * out.width + (tile % 4) * size + x) * 4);
  }
  save(out, output);
  console.log(output, "16 tiles");
}

function check(cell, files) {
  const known = new Set(palette.map(hex));
  for (const file of files) {
    const { width, height, data } = load(file);
    const colours = new Set(); let soft = 0;
    const solid = new Uint8Array(width * height);
    for (let i = 0; i < solid.length; i++) {
      const a = data[i * 4 + 3];
      if (a && a < 255) soft++;
      if (a) { solid[i] = 1; colours.add(hex([...data.subarray(i * 4, i * 4 + 3)])); }
    }
    const feet = Array.from({ length: width / cell }, (_, i) => bounds(solid, width, height, i * cell, (i + 1) * cell).bottom);
    console.log(`${file}: ${width}x${height}${width % cell || height % cell ? " BAD SIZE" : ""}, ${colours.size} colours, ${[...colours].filter((c) => !known.has(c)).length} outside palette, ${soft} soft pixels, feet at ${feet}`);
  }
}

const [command, ...args] = process.argv.slice(2);
if (command === "sheet") makeSheet(args[0], args[1], Number(args[2]), Number(args[3]), Number(args[4] ?? 0), Number(args[5] ?? 1), args[6]);
else if (command === "place") placePieces(args[0], Number(args[1]), args[2], Number(args[3]), args.slice(4));
else if (command === "picture") makePicture(args[0], args[1], Number(args[2]), Number(args[3]), Number(args[4] ?? 0));
else if (command === "terrain") makeTerrain(...args);
else if (command === "check") check(Number(args[0]), args.slice(1));
else console.log("node tools/art.mjs sheet|place|picture|terrain|check ... (see the top of this file)");
