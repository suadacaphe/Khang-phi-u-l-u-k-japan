// Tháp Thử Thách: endless floors worked out from their number. Rules only: no screen, no storage. Numbers in data/tower.json.

/** The same "random" number for the same floor every time (salt = which choice), from 0 to below `count`. */
function pick(floor, salt, count) {
  let x = (floor * 2654435761 + salt * 40503) >>> 0;
  x = Math.imul(x ^ (x >>> 15), 2246822519) >>> 0;
  return ((x ^ (x >>> 13)) >>> 0) % count;
}

/** rules = data/tower.json; zones = all zones of the story (their monster lists); monsterOf(id) = a monster as adventure.monster gives it. */
export function createTower({ rules, zones, monsterOf, elements }) {
  const state = { best: 0, rest: 1, day: "", today: 0 }; // best = highest floor cleared, rest = the highest floor he may start from
  const zoneOf = (id) => zones.find((z) => z.id === id);
  const bandOf = (floor) => rules.bands[Math.floor((floor - 1) / rules.bandFloors) % rules.bands.length];
  const isBossFloor = (floor) => floor % rules.bandFloors === 0;
  const clearedToday = (day) => (state.day === day ? state.today : 0);

  /** A monster of this floor, stronger on every floor (times `strength` more for a twist). */
  function stronger(id, floor, strength = 1) {
    const own = monsterOf(id), { start, growth } = rules, up = (key) => start[key] * (1 + growth[key] * (floor - 1));
    return { ...own, hp: Math.round(own.hp * strength * up("hp")), attack: Math.round(own.attack * strength * up("attack")), xp: Math.round(own.xp * up("xp")), intro: null, win: null, respawns: false };
  }

  /** Everything about a floor: { number, band, twist, monsters, gold, boss }. */
  function floor(number) {
    const band = bandOf(number), boss = isBossFloor(number);
    const twists = rules.twists.filter((t) => (t.firstFloor ?? 1) <= number).flatMap((t) => Array(t.weight ?? 2).fill(t)); // a twist with more weight comes more often
    const twist = boss ? { id: "boss", ...rules.boss } : twists[pick(number, 1, twists.length)];
    const gold = Math.round((rules.gold.base + rules.gold.perFloor * number) * (twist.reward ?? 1));
    let ids = [];
    if (boss) ids = [band.boss];
    else if (!twist.treasure && !twist.rest) {
      let pool = zoneOf(band.zone).monsters;
      if (twist.element) {
        const element = elements[pick(number, 2, elements.length)];
        const all = [...new Set(rules.bands.flatMap((b) => zoneOf(b.zone).monsters))];
        pool = all.filter((id) => monsterOf(id).element === element);
        if (!pool.length) pool = zoneOf(band.zone).monsters;
      }
      ids = Array.from({ length: twist.count ?? 1 }, (_, k) => pool[pick(number, 3 + k, pool.length)]);
    }
    const monsters = ids.map((id) => ({
      ...stronger(id, number, twist.strength),
      ...(twist.armor ? { wordArmor: true, armorLayers: twist.armor } : {}),
      ...(twist.size ? { scale: twist.size } : {}),
    }));
    return { number, band, twist, monsters, gold, boss };
  }

  /** The room of a floor, as a map file (data/maps/) would give it, without look. Places in rules.room. */
  function room(info) {
    const { columns, rows, places } = rules.room, border = info.band.border;
    const ground = Array.from({ length: rows + 1 }, (_, r) => Array.from({ length: columns + 1 }, (_, c) => {
      if (r <= 1 || r === rows || c === 0 || c === columns) return border; // the top wall is thicker: the stairs lean on it
      return Math.abs(c - columns / 2) <= 1 ? "#" : "."; // a path from where he comes up to the stairs
    }));
    for (let k = 0; k < 3; k++) { // a few patches of path, never the same twice
      const c = 2 + pick(info.number, 20 + k, columns - 4), r = 3 + pick(info.number, 30 + k, rows - 5);
      for (const [dc, dr] of [[0, 0], [1, 0], [0, 1], [1, 1]]) ground[r + dr][c + dc] = "#";
    }
    const objects = { "tower-stairs": [places.up], "tower-down": [places.down], "tower-board": [places.board] };
    if (info.twist.treasure) objects["tower-chest"] = [places.chest];
    const spots = { "hero-start": places.start, up: [places.up[0], places.up[1] + 34], down: places.down, board: [places.board[0], places.board[1] + 34], chest: [places.chest[0], places.chest[1] + 34] };
    const shift = (pick(info.number, 40, 5) - 2) * 40; // monsters stand a little elsewhere on every floor
    const foes = info.monsters.map((m, i) => ({ ...m, x: places.monsters[info.monsters.length - 1][i][0] + shift, y: places.monsters[info.monsters.length - 1][i][1] }));
    return { map: { ground: ground.map((row) => row.join("")), objects, walls: [], bridges: [], gates: {}, monsters: {}, spots }, foes };
  }

  return {
    state, rules, floor, room,
    /** May he go to this floor today? "new" = a floor higher than his best, and today's new floors are used up. */
    canEnter(number, day) {
      if (number > state.best + 1) return "far";
      if (number > state.best && clearedToday(day) >= rules.dailyFloors) return "tired";
      return "yes";
    },
    /** He cleared a floor. Gives { newBest, lantern } (lantern = he may start above this floor next time). */
    cleared(number, day) {
      const newBest = number > state.best;
      if (newBest) {
        if (state.day !== day) Object.assign(state, { day, today: 0 });
        state.best = number;
        state.today++;
      }
      const lantern = isBossFloor(number) && number + 1 > state.rest;
      if (lantern) state.rest = number + 1;
      return { newBest, lantern };
    },
    /** Floors he may start from: 1, then the floor after each boss he beat. */
    starts: () => Array.from({ length: Math.floor((state.rest - 1) / rules.bandFloors) + 1 }, (_, i) => 1 + i * rules.bandFloors),
    newLeftToday: (day) => Math.max(0, rules.dailyFloors - clearedToday(day)),
    toSave: () => ({ ...state }),
    load(saved) { if (saved) Object.assign(state, saved); },
  };
}
