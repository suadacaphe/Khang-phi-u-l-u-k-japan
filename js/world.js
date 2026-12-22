// Map rules only: no screen. Where the ground is, what blocks the way, how someone moves.
// A map file (data/maps/*.json) gives the ground at tile CORNERS, so neighbouring tiles always join.

// Order of the tile numbers: 0-15 = ground to path, 16-31 = ground to water, 32-47 = ground to cave wall.
const GROUND_KINDS = ["#", "~", "x"];

/** objectTypes = data/objects.json. people = [{ id, x, y }] standing on the map. */
export function createWorld({ map, objectTypes, tileSize, people = [], personBlock = [0, 0] }) {
  const columns = map.ground[0].length - 1, rows = map.ground.length - 1;
  const width = columns * tileSize, height = rows * tileSize;
  const corner = (c, r) => map.ground[r][c];
  const cornerMask = (c, r, kind) =>
    (corner(c, r) === kind ? 1 : 0) + (corner(c + 1, r) === kind ? 2 : 0) + (corner(c, r + 1) === kind ? 4 : 0) + (corner(c + 1, r + 1) === kind ? 8 : 0);

  const tiles = Array.from({ length: rows }, (_, r) => Array.from({ length: columns }, (_, c) => {
    for (const kind of [2, 1]) { const mask = cornerMask(c, r, GROUND_KINDS[kind]); if (mask) return 16 * kind + mask; }
    return cornerMask(c, r, GROUND_KINDS[0]);
  }));

  const objects = Object.entries(map.objects).flatMap(([type, places]) => places.map(([x, y]) => ({ type, x, y })));
  const box = (x, y, [w, h], shift = 0) => ({ left: x + shift - w / 2, right: x + shift + w / 2, top: y - h, bottom: y });
  const blocks = [
    ...objects.filter((o) => objectTypes[o.type].block).map((o) => box(o.x, o.y, objectTypes[o.type].block, objectTypes[o.type].blockShift)),
    ...people.map((p) => box(p.x, p.y, personBlock)),
    ...map.walls.map(([left, top, w, h]) => ({ left, top, right: left + w, bottom: top + h })),
  ];
  const gates = Object.fromEntries(Object.entries(map.gates ?? {}).map(([spot, [left, top, w, h]]) => [spot, { left, top, right: left + w, bottom: top + h }]));
  const bridges = map.bridges.map(([left, top, w, h]) => ({ left, top, right: left + w, bottom: top + h }));
  const inside = (x, y, b) => x >= b.left && x <= b.right && y >= b.top && y <= b.bottom;

  /** A gate is a way that something blocks until the story opens it. */
  function setGate(spot, closed) {
    const at = blocks.indexOf(gates[spot]);
    if (closed && at < 0) blocks.push(gates[spot]);
    if (!closed && at >= 0) blocks.splice(at, 1);
  }

  /** Water or cave wall: nobody can stand there. */
  function isDeep(x, y) {
    const c = Math.min(columns - 1, Math.floor(x / tileSize)), r = Math.min(rows - 1, Math.floor(y / tileSize));
    if (tiles[r][c] < 16) return false;
    const mask = tiles[r][c] % 16;
    const u = x / tileSize - c, v = y / tileSize - r;
    const at = (bit) => (mask & bit ? 1 : 0);
    return (at(1) * (1 - u) + at(2) * u) * (1 - v) + (at(4) * (1 - u) + at(8) * u) * v > 0.45;
  }

  /** Can someone whose feet are at (x, y), with a feet box [w, h], stand here? */
  function isFree(x, y, feet) {
    const b = box(x, y, feet);
    if (b.left < 0 || b.top < 0 || b.right >= width || b.bottom >= height) return false;
    if (blocks.some((o) => b.left < o.right && b.right > o.left && b.top < o.bottom && b.bottom > o.top)) return false;
    return [[b.left, b.top], [b.right, b.top], [b.left, b.bottom], [b.right, b.bottom]]
      .every(([px, py]) => !isDeep(px, py) || bridges.some((bridge) => inside(px, py, bridge)));
  }

  /** One step of `distance` pixels. Blocked by a corner: slide around it, up to `slide` pixels sideways. */
  function move(from, direction, distance, feet, slide = 0) {
    const [dx, dy] = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[direction];
    let { x, y } = from;
    let left = distance;
    while (left > 0) {
      const step = Math.min(1, left);
      if (isFree(x + dx * step, y + dy * step, feet)) { x += dx * step; y += dy * step; }
      else {
        const side = slideSide(x, y, dx, dy, feet, slide);
        if (!side) break;
        x += Math.abs(dy) * side * step; y += Math.abs(dx) * side * step;
      }
      left -= step;
    }
    return { x, y };
  }

  /** The free place nearest to (x, y), looking up to `reach` pixels around; (x, y) itself when none is free. */
  function freeNear(x, y, feet, reach = 192) {
    for (let r = 0; r <= reach; r += 4) for (let a = 0; a < 16; a++) {
      const px = x + Math.round(Math.cos((a * Math.PI) / 8) * r), py = y + Math.round(Math.sin((a * Math.PI) / 8) * r);
      if (isFree(px, py, feet)) return [px, py];
      if (r === 0) break;
    }
    return [x, y];
  }

  function slideSide(x, y, dx, dy, feet, slide) {
    for (let i = 1; i <= slide; i++) for (const side of [1, -1]) {
      const sx = x + Math.abs(dy) * side * i, sy = y + Math.abs(dx) * side * i;
      const next = [x + Math.abs(dy) * side, y + Math.abs(dx) * side];
      if (isFree(sx + dx, sy + dy, feet) && isFree(sx, sy, feet) && isFree(...next, feet)) return side;
    }
    return 0;
  }

  return { width, height, columns, rows, tiles, objects, blocks, gates, bridges, setGate, isFree, freeNear, move, groundKinds: GROUND_KINDS };
}
