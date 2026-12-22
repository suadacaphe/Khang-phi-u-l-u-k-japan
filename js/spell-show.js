// How the moves look: drawn on a canvas of their own, over the 1024 x 768 where the battle is (and SIDE more left and right for a wide screen), in blocks of 4 pixels.
// Only pictures here: what a move does is in data/config.json ("moves") and battle.js.

const BLOCK = 4;
const SIDE = 340;
const OUTLINE = "#262426";
const MOST_SPARKS = 260;
// From dark to light, all from assets/palette.json.
const COLORS = {
  water: ["#19547d", "#2e8ec3", "#4ebacc", "#8fe4de", "#fbf7e0"],
  fire: ["#5a0807", "#d7160e", "#f87d1c", "#fcbf1c", "#fddea2"],
  ice: ["#2282bd", "#5babb4", "#8fe4de", "#e2f6e4", "#fbf7e0"],
  wind: ["#506578", "#62b297", "#a8e1bb", "#e2f6e4", "#fbf7e0"],
  earth: ["#4b3523", "#633e23", "#8e695b", "#c8a78e", "#637f39"],
};
const STONE = [...COLORS.earth.slice(0, 4), "#e0c5ac"], MOSS = "#637f39";
const CLOUD = ["#506578", "#8b9ba2", "#a8e1bb", "#e2f6e4", "#fbf7e0"];

const snap = (v) => Math.round(v / BLOCK) * BLOCK;
const between = (a, b) => a + Math.random() * (b - a);
const any = (list) => list[Math.floor(Math.random() * list.length)];
const limit = (v, least = 0, most = 1) => Math.max(least, Math.min(most, v));

/** hero, foe = where they stand (x); ground = where their feet are (y). */
export function createSpellShow({ canvas, hero, foe, ground }) {
  const pen = canvas.getContext("2d");
  pen.imageSmoothingEnabled = false;
  const middle = ground - 50; // height at which spells fly
  const pictures = Object.fromEntries(["great-wave", "fire-dragon", "frost-mist", "ice-age", "tornado", "landslide"].map((id) => {
    const picture = new Image();
    picture.src = `assets/icons/moves/${id}.png`;
    return [id, picture];
  }));
  let t = 0, sparks = [], shaking = 0, frame = 0; // t = seconds since this move began

  // --- drawing tools ---
  function block(x, y, color, width = BLOCK, height = width) { pen.fillStyle = color; pen.fillRect(snap(x), snap(y), width, height); }

  function spark(x, y, count, colors, speed = 120, gravity = 0, life = 0.6, angle = null) {
    for (let i = 0; i < count && sparks.length < MOST_SPARKS; i++) {
      const way = angle ?? between(0, 2 * Math.PI), fast = between(speed * 0.2, speed);
      sparks.push({ x, y, vx: Math.cos(way) * fast, vy: Math.sin(way) * fast, gravity, life: between(life * 0.4, life), color: any(colors), size: Math.random() < 0.3 ? 8 : 4 });
    }
  }

  function ball(x, y, radius, colors) {
    for (let j = -radius; j <= radius; j += BLOCK) for (let i = -radius; i <= radius; i += BLOCK) {
      const edge = Math.hypot(i, j) / radius, light = Math.hypot(i + radius * 0.3, j + radius * 0.35) / radius;
      if (edge <= 1) block(x + i, y + j, edge > 0.86 ? OUTLINE : light < 0.3 ? colors[4] : light < 0.6 ? colors[3] : light < 0.95 ? colors[2] : colors[1]);
    }
  }

  function shape(points, color, outline = OUTLINE) {
    pen.beginPath();
    for (const [x, y] of points) pen.lineTo(snap(x), snap(y));
    pen.closePath();
    pen.fillStyle = color; pen.fill();
    if (outline) { pen.lineWidth = 4; pen.strokeStyle = outline; pen.stroke(); }
  }

  function crystal(x, y, width, height, lean) {
    const left = x - width / 2, right = x + width / 2, c = COLORS.ice, shoulder = y - height * 0.7;
    shape([[left, y], [left + lean * 0.7, shoulder], [x + lean, y - height], [right + lean * 0.7, shoulder], [right, y]], c[2]);
    shape([[x, y], [x + lean, y - height], [right + lean * 0.7, shoulder], [right, y]], c[1], null);
    block(x - width / 4 + lean * 0.5, y - height * 0.6, c[4], BLOCK, height * 0.25);
  }

  function blade(x, y, radius, tall = 1) {
    for (let a = -1.25; a < 1.25; a += 0.06) for (let w = 0; w < 5 * Math.cos(a); w++) {
      block(x + Math.cos(a) * (radius - w * BLOCK), y + Math.sin(a) * radius * tall, COLORS.wind[Math.max(1, 4 - w)]);
    }
  }

  function picture(id, x, y, width, height = width, alpha = 1) {
    pen.globalAlpha = alpha;
    pen.drawImage(pictures[id], snap(x - width / 2), snap(y - height), width, Math.max(1, height));
    pen.globalAlpha = 1;
  }

  // --- time and place ---
  const during = (from, to) => t >= from && t < to;
  const part = (from, to, ease = 2) => limit((t - from) / (to - from)) ** ease; // 0 -> 1
  const path = (share) => hero + 50 + (foe - hero - 70) * share; // from the staff to the monster

  /** A ball that grows at the staff, then flies: hits at `to`. */
  function throwBall(element, from, to, radius, height = () => 0) {
    if (!during(from - 0.25, to)) return;
    const share = part(from, to), x = path(share), y = middle + height(share), c = COLORS[element];
    ball(x, y, Math.max(8, radius * limit((t - from + 0.25) / 0.25)), c);
    spark(x, y, 2, c, 60, element === "fire" ? -200 : 100, 0.5, Math.PI + between(-0.6, 0.6));
  }

  // Every move: time = seconds, hits = when the monster is hit, draw = one picture at time t.
  const shows = {
    "water-ball": { time: 1, hits: [0.7], draw: () => throwBall("water", 0.3, 0.7, 22) },
    "healing-rain": { time: 1.7, hits: [1.5], draw() {
      if (during(0, 1.1)) {
        for (const [x, radius] of [[-32, 18], [0, 26], [32, 18]]) ball(hero + x, ground - 160, radius, CLOUD);
        for (let i = 0; i < 3; i++) sparks.push({ x: hero + between(-44, 44), y: ground - 140, vx: 0, vy: 260, gravity: 0, life: 0.5, color: any(COLORS.water.slice(2)), size: 4 });
      }
      throwBall("water", 1.1, 1.5, 22);
    } },
    "bubble-shield": { time: 1.2, hits: [1], draw: () => throwBall("water", 0.6, 1, 22) },
    "great-wave": { time: 1.8, hits: [1.15], draw() {
      if (!during(0.05, 1.7)) return;
      const x = hero - 220 + limit((t - 0.05) / 1.3) * 760, fade = limit((1.7 - t) * 4), c = COLORS.water;
      for (let i = hero - 294; i < x - 40; i += BLOCK) {
        const top = ground - 18 + Math.sin(i * 0.05 + t * 9) * 8;
        pen.globalAlpha = fade; block(i, top, c[4]);
        pen.globalAlpha = 0.7 * fade; block(i, top + 4, c[2], BLOCK, 34);
      }
      picture("great-wave", x, ground + 58, 256, 256, fade);
      spark(x + 70, ground - 130, 4, c, 180, 500, 0.7);
      shaking = 4;
    } },

    "fireball": { time: 1, hits: [0.7], draw: () => throwBall("fire", 0.3, 0.7, 22) },
    "embers": { time: 1.7, hits: [0.8], draw() {
      for (let i = 0; i < 3 && t < 0.8; i++) {
        const share = part(0.35 + i * 0.07, 0.8), turn = t * 6 + i * 2.1, wide = 34 * (1 - share);
        ball(path(share) + Math.cos(turn) * wide, middle + Math.sin(turn) * wide, 12, COLORS.fire);
      }
      if (t > 0.8) flames();
    } },
    "twin-fire": { time: 1.4, hits: [0.8, 1.2], draw() {
      throwBall("fire", 0.4, 0.8, 24, (share) => Math.sin(share * 2 * Math.PI) * 60);
      throwBall("fire", 0.8, 1.2, 24, (share) => -Math.sin(share * 2 * Math.PI) * 60);
    } },
    "fire-dragon": { time: 2, hits: [1.3], draw() {
      const way = foe - hero - 60, high = (u) => Math.sin(Math.max(0, u) * Math.PI) * 70;
      if (during(0, 1.5)) {
        const u = limit((t - 0.2) / 1.1), size = 64 * (1 + 2 * limit(t / 0.4));
        for (let i = 0; i < 10; i++) {
          const behind = Math.max(0, u * u - i * 0.024);
          if (sparks.length < MOST_SPARKS) sparks.push({ x: hero + 20 + way * behind + between(-16, 16), y: middle - 20 - high(u - i * 0.04) + between(-24, 24), vx: between(-60, 20), vy: between(-120, -20), gravity: -60, life: between(0.1, 0.35), color: any(COLORS.fire.slice(1)), size: any([4, 8, 12]) });
        }
        picture("fire-dragon", hero + 20 + way * u * u, middle - 30 - high(u) + size / 2, size);
        shaking = 2;
      }
      if (t > 1.3) flames();
    } },

    "ice-spike": { time: 1, hits: [0.7], draw() {
      if (!during(0.05, 0.7)) return;
      const x = path(part(0.3, 0.7)), y = middle, c = COLORS.ice;
      shape([[x - 34, y - 12], [x + 10, y - 14], [x + 42, y], [x + 10, y + 14], [x - 34, y + 12], [x - 20, y]], c[2]);
      shape([[x - 20, y], [x + 42, y], [x + 10, y + 14], [x - 34, y + 12]], c[1], null);
      block(x - 16, y - 8, c[4], 24, 4);
      spark(x - 30, y, 1, c, 40, 60, 0.5);
    } },
    "frost-mist": { time: 1.9, hits: [1.1], draw() {
      const x = path(part(0.2, 1, 1)), sway = Math.sin(t * 4) * 10, fade = 0.8 * limit((1.9 - t) * 4);
      picture("frost-mist", x - 40 + sway, middle + 54, 128, 128, fade);
      picture("frost-mist", x + 36 - sway, middle + 88, 128, 128, fade);
      spark(x + between(-60, 60), middle - 60, 1, COLORS.ice, 20, 90, 1);
    } },
    "ice-cage": { time: 2, hits: [0.6], draw() {
      const c = COLORS.ice, top = ground - limit((t - 0.3) / 0.3) * 150;
      if (during(0.3, 1.8)) {
        pen.globalAlpha = 0.55;
        shape([[foe - 72, ground + 8], [foe - 72, top + 20], [foe - 40, top], [foe + 74, top], [foe + 74, ground + 8]], c[2]);
        pen.globalAlpha = 1;
        shape([[foe - 72, top + 20], [foe - 40, top], [foe + 74, top], [foe + 46, top + 20]], c[4]);
        block(foe - 56, top + 36, c[4], 8, (ground - top) * 0.35);
        if (t < 0.7) spark(foe, ground, 6, c, 220, 300, 0.6);
      } else if (t >= 1.8 && t < 1.85) spark(foe, middle, 20, c, 260, 500, 0.7);
    } },
    "ice-age": { time: 2.2, hits: [1.1], draw() {
      const step = (foe - hero - 60) / 8, fade = limit((2.2 - t) * 4);
      for (let i = 0; i < 9; i++) {
        const start = 0.1 + i * 0.1, grown = limit((t - start) / 0.18) * fade, x = hero + 80 + i * step;
        if (!grown) continue;
        crystal(x, ground + 12, i > 6 ? 56 : 34, (60 + i * 13 + (i % 2) * 18) * grown, ((i % 3) - 1) * 16);
        if (t - start < 0.1) spark(x, ground, 5, COLORS.ice, 200, 400, 0.6);
      }
      if (t > 1) picture("ice-age", foe, ground + 36, 224, 224 * limit((t - 1) / 0.15), fade);
      if (during(0.2, 1.2)) shaking = 4;
      if (Math.random() < 0.6) spark(between(0, 1024), 200, 1, [COLORS.ice[4]], 40, 160, 1.6);
    } },

    "wind-blade": { time: 1, hits: [0.65], draw() {
      if (!during(0.1, 0.65)) return;
      const x = path(part(0.25, 0.65)) - 20;
      blade(x, middle, 44);
      spark(x, middle, 1, COLORS.wind, 60, 0, 0.4, Math.PI);
    } },
    "whirl": { time: 1.2, hits: [0.9], draw() {
      if (!during(0.1, 1)) return;
      const head = part(0.15, 0.9, 1.4), c = COLORS.wind;
      for (let line = 0; line < 3; line++) for (let k = 0; k < 26; k++) {
        const share = head - k * 0.012;
        if (share > 0) block(path(share), middle + Math.sin(share * 16 + line * 2.1) * (34 - k * 0.5), c[k < 6 ? 4 : k < 14 ? 3 : 2], k < 8 ? 8 : 4);
      }
    } },
    "three-blades": { time: 1.4, hits: [0.6, 0.85, 1.15], draw() {
      for (const [hit, height, radius] of [[0.6, -34, 36], [0.85, 26, 36], [1.15, -4, 50]]) {
        if (during(hit - 0.4, hit)) blade(path(part(hit - 0.4, hit)) - 20, middle + height, radius, radius > 40 ? 1.1 : 0.8);
      }
    } },
    "tornado": { time: 2.1, hits: [1.1, 1.4, 1.7], draw() {
      const fade = limit(t * 3) * limit((2.1 - t) * 4), x = path(limit((t - 0.1) / 1)) + Math.sin(t * 8) * 10, c = COLORS.wind;
      pen.save();
      pen.translate(snap(x), ground + 8);
      pen.scale(Math.floor(t * 10) % 2 ? 1 : -1, 1);
      pen.globalAlpha = fade;
      pen.drawImage(pictures.tornado, -112, -232, 224, 240);
      pen.restore();
      for (let j = 0; j < 14; j++) {
        const wide = (24 + j * 8) * Math.cos(t * 13 + j * 1.3);
        block(x + wide, ground - j * 15, c[4], 16, 4);
        block(x - wide, ground - j * 15 - 6, c[2], 12, 4);
      }
      spark(x + between(-60, 60), ground - between(0, 160), 2, [MOSS, c[2], c[4]], 200, -100, 0.6);
      shaking = 3;
    } },

    "rock-throw": { time: 1, hits: [0.7], draw() {
      if (!during(0.05, 0.7)) return;
      const share = part(0.3, 0.7, 1.3), x = path(share), y = middle - Math.sin(share * Math.PI) * 50;
      ball(x, y, 24, STONE);
      block(x - 12, y - 20, MOSS, 20, 8);
    } },
    "stone-shell": { time: 1.7, hits: [1.3], draw() {
      const open = 120 * (1 - limit((t - 0.1) / 0.5));
      for (let i = 0; i < 9; i++) {
        const turn = Math.PI + (i * Math.PI) / 8, x = hero + Math.cos(turn) * (76 + open), y = ground - 6 + Math.sin(turn) * (76 + open) * 1.25;
        ball(x, y, 20, STONE);
        if (i % 3 === 1) block(x - 10, y - 18, MOSS, 20, 8);
      }
      if (during(0.95, 1.3)) ball(path(part(0.95, 1.3)), middle, 18, STONE);
    } },
    "quake": { time: 1.7, hits: [0.9], draw() {
      const share = limit((t - 0.2) / 0.6), long = (foe + 60 - hero) * share;
      for (let x = 0; x < long; x += BLOCK) block(hero + 30 + x, ground + 14 + Math.sin(x * 0.09) * 8 + Math.sin(x * 0.31) * 5, OUTLINE, BLOCK, 12);
      for (let i = 0; i < 8; i++) {
        const jump = limit((t - 0.25 - i * 0.07) / 0.6);
        if (jump > 0 && jump < 1) ball(hero + 90 + i * 52, ground - Math.sin(jump * Math.PI) * (50 + i * 9), 12 + (i % 3) * 4, STONE);
      }
      if (during(0.2, 1.3)) { shaking = 7; spark(hero + 60 + between(0, (foe - hero) * share), ground + 8, 2, COLORS.earth, 160, 500, 0.6); }
    } },
    "landslide": { time: 2.2, hits: [1, 1.25, 1.5], draw() {
      picture("landslide", foe + 44, ground + 44, 256, 256 * limit((t - 0.1) / 0.4) * limit((2.2 - t) * 4));
      for (let i = 0; i < 7; i++) {
        const lands = 0.8 + i * 0.12, fall = limit((t - lands + 0.5) / 0.5), x = foe - 60 + i * 20;
        if (fall > 0 && fall < 1) ball(x, 180 + fall * fall * (ground - 200), 20 + (i % 3) * 8, STONE);
        else if (fall === 1 && t - lands < 0.05) spark(x, ground, 8, COLORS.earth, 220, 600, 0.6);
      }
      if (during(0.3, 1.6)) shaking = 6;
    } },
  };

  // --- Tiếng Vọng: two elements at once (data/config.json "echoes"). time = seconds, hit = when the monster is hit. ---
  const top = ground - 150; // about the monster's head
  /** A soft round puff (smoke, steam, dust, cloud): like ball, but no outline. colors from dark to light. */
  function puff(x, y, radius, colors, alpha = 1) {
    pen.globalAlpha = alpha;
    for (let j = -radius; j <= radius; j += BLOCK) for (let i = -radius; i <= radius; i += BLOCK) {
      const edge = Math.hypot(i, j) / radius, light = Math.hypot(i + radius * 0.3, j + radius * 0.4) / radius;
      if (edge <= 1) block(x + i, y + j, light < 0.45 ? colors[4] : light < 0.85 ? colors[3] : edge > 0.8 ? colors[1] : colors[2]);
    }
    pen.globalAlpha = 1;
  }
  const STORM = ["#262426", "#3b4652", "#506578", "#8b9ba2", "#c9d4d6"];
  /** A dark cloud over the monster, growing in. */
  function stormCloud(grow) {
    for (const [x, y, r] of [[-110, 14, 34], [-60, -6, 46], [0, -20, 54], [60, -4, 48], [112, 12, 36], [-20, 22, 40], [40, 24, 40]]) puff(foe + x, top - 110 + y, Math.max(8, r * grow), STORM);
  }
  /** A spinning column at x: a spiral of balls in these colours, wider at the top. */
  function whirlColumn(x, colors, high = 14, fade = 1) {
    pen.globalAlpha = fade;
    for (let j = 0; j < high; j++) {
      const y = ground - j * 18, wide = 18 + j * 7, turn = t * 12 + j * 0.55;
      ball(x - Math.cos(turn) * wide, y - 6, 9 + j * 0.5, colors);
      ball(x + Math.cos(turn) * wide, y, 11 + j * 0.6, colors);
    }
    pen.globalAlpha = 1;
  }
  const ICE_ROCK = [COLORS.earth[0], "#5babb4", "#8fe4de", "#e2f6e4", "#fbf7e0"];
  const MUD = ["#2a1c12", "#4b3523", "#633e23", "#8e695b", "#c8a78e"];
  const BLUE_FIRE = ["#19547d", "#2282bd", "#4ebacc", "#8fe4de", "#fbf7e0"];
  const SAND = ["#8e695b", "#c8a78e", "#e0c5ac", "#fddea2", "#fbf7e0"];
  const DUST = ["#633e23", "#8e695b", "#4b3523", "#fbf7e0"];

  const echoes = {
    // Hơi Nước Sôi: a water ball and a fire ball meet in the air and burst into hot steam that rolls onto the monster.
    steam: { time: 2.2, hit: 1.4, draw() {
      const meet = hero + 170;
      if (during(0.1, 0.75)) {
        const u = part(0.1, 0.75, 1);
        ball(hero + 40 + (meet - hero - 40) * u, middle - 70 * (1 - u), 20, COLORS.water);
        ball(hero + 40 + (meet - hero - 40) * u, middle + 40 * (1 - u), 20, COLORS.fire);
      }
      if (during(0.75, 0.8)) spark(meet, middle, 40, [...COLORS.water.slice(2), ...COLORS.fire.slice(2)], 260, 0, 0.5);
      if (during(0.75, 2)) {
        const u = part(0.75, 1.4, 1), x = meet + (foe - meet) * u, grow = limit((t - 0.75) / 0.4), fade = limit((2 - t) * 3);
        for (const [dx, dy, r] of [[-56, 14, 40], [0, -22, 58], [56, 6, 46], [12, 34, 40], [-20, -50, 34]]) puff(x + dx + Math.sin(t * 5 + dy) * 6, middle - 20 + dy, Math.max(8, r * grow), CLOUD);
        spark(x + between(-60, 60), middle + between(-30, 30), 2, ["#fbf7e0", "#e2f6e4", COLORS.fire[3]], 80, -160, 0.8);
      }
      if (during(1.4, 1.8)) shaking = 5;
    } },
    // Mưa Đá: a grey cloud gathers over the monster, then hailstones fall on it.
    hail: { time: 2.3, hit: 1.2, draw() {
      const grow = limit(t / 0.5) * limit((2.3 - t) * 3);
      stormCloud(grow);
      if (during(0.5, 1.9)) for (let i = 0; i < 5; i++) if (sparks.length < MOST_SPARKS) sparks.push({ x: foe + between(-120, 120), y: top - 80, vx: between(-40, 0), vy: between(380, 520), gravity: 700, life: 0.5, color: any(COLORS.ice.slice(2)), size: any([12, 12, 16]) });
      if (during(0.9, 1.9)) { spark(foe + between(-80, 80), ground - between(0, 20), 2, COLORS.ice, 160, 500, 0.4); shaking = 3; }
    } },
    // Bão Biển: the wind lifts the sea into a spinning water spout that crashes on the monster.
    "sea-storm": { time: 2.3, hit: 1.4, draw() {
      const x = path(part(0.2, 1.3, 1)), fade = limit(t * 4) * limit((2.3 - t) * 3);
      whirlColumn(x, COLORS.water, 15, fade);
      for (let j = 0; j < 3; j++) blade(x - 30 + Math.cos(t * 9 + j * 2) * 50, ground - 60 - j * 50, 30, 0.6);
      spark(x + between(-40, 40), ground - between(0, 200), 3, [...COLORS.water.slice(1), COLORS.wind[3]], 220, 300, 0.6);
      if (during(1.3, 1.45)) spark(foe, middle - 40, 50, COLORS.water, 360, 500, 0.9);
      if (during(0.3, 1.8)) shaking = 3;
    } },
    // Bùn Lầy: water soaks the ground; a mud pool opens under the monster and it sinks, mud splashing.
    mud: { time: 2.2, hit: 1.1, draw() {
      if (during(0.1, 0.7)) for (let i = 0; i < 3; i++) if (sparks.length < MOST_SPARKS) sparks.push({ x: foe + between(-100, 100), y: top - 60, vx: 0, vy: 420, gravity: 0, life: 0.45, color: any(COLORS.water.slice(1, 4)), size: 4 });
      const pool = limit((t - 0.5) / 0.4) * limit((2.2 - t) * 3);
      if (pool > 0) {
        for (let j = -14; j <= 14; j += BLOCK) for (let i = -130; i <= 130; i += BLOCK) {
          const edge = Math.hypot(i / 130, j / 14);
          if (edge <= pool) block(foe + i, ground + 6 + j, edge > pool - 0.12 ? MUD[0] : Math.floor((i + t * 30) / 24) % 2 ? MUD[2] : MUD[1]);
        }
        const rise = 40 * limit((t - 0.9) / 0.5) * limit((2.2 - t) * 3);
        for (let i = -100; i < 100; i += 8) block(foe + i, ground + 4 - rise * (0.6 + 0.4 * Math.sin(i * 0.2 + t * 6)), MUD[2], 8, rise * (0.6 + 0.4 * Math.sin(i * 0.2 + t * 6)) + 4);
        if (Math.random() < 0.5) spark(foe + between(-100, 100), ground, 3, MUD, 200, 600, 0.6);
      }
      if (during(1.1, 1.5)) shaking = 4;
    } },
    // Băng Hỏa: a blue flame that leaves frost behind, then blue fire and ice burst up around the monster.
    frostfire: { time: 2.1, hit: 1.1, draw() {
      if (during(0.2, 1.1)) {
        const u = part(0.2, 1.1, 1.2), x = path(u), y = middle - Math.sin(u * Math.PI) * 40;
        ball(x, y, 36, COLORS.fire);
        spark(x, y, 8, COLORS.fire.slice(1), 160, -260, 0.6, Math.PI + between(-0.7, 0.7));
        if (Math.random() < 0.5) crystal(x - 50, ground + 12, 18, 30 + Math.random() * 20, 0);
      }
      if (during(1.1, 1.9)) {
        const fade = limit((1.9 - t) * 4);
        for (let i = 0; i < 6; i++) crystal(foe - 110 + i * 44, ground + 12, 36, (80 + (i % 2) * 60) * limit((t - 1.1) / 0.2) * fade, (i - 2) * 6);
        spark(foe + between(-70, 70), ground - between(0, 120), 5, BLUE_FIRE, 120, -320, 0.7);
        shaking = 3;
      }
    } },
    // Lốc Lửa: wind spins a fire into a burning tornado that rolls onto the monster.
    "fire-whirl": { time: 2.3, hit: 1.4, draw() {
      const x = path(part(0.15, 1.3, 1)) + Math.sin(t * 8) * 8, fade = limit(t * 4) * limit((2.3 - t) * 3);
      whirlColumn(x, COLORS.fire, 16, fade);
      spark(x + between(-50, 50), ground - between(0, 220), 4, COLORS.fire.slice(1), 120, -360, 0.6);
      if (t > 1.4) flames();
      if (during(0.3, 1.9)) shaking = 3;
    } },
    // Núi Lửa: the ground cracks to the monster, then lava bursts out under it and rains down.
    volcano: { time: 2.4, hit: 1.2, draw() {
      const crack = limit((t - 0.1) / 0.6) * (foe - hero);
      for (let x = 0; x < crack; x += BLOCK) block(hero + 30 + x, ground + 12 + Math.sin(x * 0.09) * 8, t > 0.7 ? COLORS.fire[Math.floor(x / 8 + t * 10) % 2 ? 2 : 3] : OUTLINE, BLOCK, 8);
      if (during(0.8, 2)) {
        const high = 300 * limit((t - 0.8) / 0.25) * limit((2 - t) * 2);
        for (let j = 0; j < high; j += 20) ball(foe + Math.sin(j * 0.05 + t * 14) * 12, ground - j, 34 - j * 0.06, COLORS.fire);
        for (let i = 0; i < 4 && sparks.length < MOST_SPARKS; i++) sparks.push({ x: foe, y: ground - high, vx: between(-300, 300), vy: between(-420, -160), gravity: 900, life: 1, color: any(COLORS.fire.slice(1)), size: any([12, 16]) });
        spark(foe + between(-60, 60), ground, 2, STONE, 200, 600, 0.6);
        shaking = 7;
      }
    } },
    // Bão Tuyết: wind drives a white-out of snow across the whole field onto the monster.
    blizzard: { time: 2.4, hit: 1.3, draw() {
      const fade = limit((t - 0.2) * 2) * limit((2.4 - t) * 2.5);
      pen.globalAlpha = 0.35 * fade; pen.fillStyle = "#e2f6e4"; pen.fillRect(-SIDE, 0, canvas.width, 768); pen.globalAlpha = 1;
      for (let i = 0; i < 12; i++) if (sparks.length < MOST_SPARKS) sparks.push({ x: between(-80, 500), y: between(120, ground + 20), vx: between(800, 1100), vy: between(40, 160), gravity: 0, life: 1, color: any(["#fbf7e0", "#e2f6e4", COLORS.ice[2]]), size: any([8, 8, 12]) });
      if (fade > 0.3) for (let i = 0; i < 24; i++) block(((i * 173 + t * 1400) % 1200) - 100, 140 + ((i * 97) % 420), "#fbf7e0", 32, 4);
      if (during(0.4, 1.8)) for (let k = 0; k < 2; k++) blade(path(part(0.4 + k * 0.3, 1.3 + k * 0.3, 1)), middle - 60 + k * 70, 40, 0.9);
      if (during(1.3, 2)) { spark(foe + between(-60, 60), ground - between(0, 140), 3, COLORS.ice.slice(2), 80, 60, 0.7); shaking = 2; }
    } },
    // Băng Sơn: a mountain of ice and stone drops from the sky onto the monster.
    glacier: { time: 2.3, hit: 1.0, draw() {
      if (during(0.1, 1.0)) {
        const u = part(0.1, 1.0, 2.2), y = -60 + (ground - 20 + 60) * u, c = COLORS.ice;
        shape([[foe - 110, y], [foe - 70, y - 150], [foe - 20, y - 190], [foe + 40, y - 160], [foe + 110, y - 40], [foe + 90, y]], c[2]);
        shape([[foe - 20, y - 190], [foe + 40, y - 160], [foe + 110, y - 40], [foe + 90, y], [foe + 10, y]], c[1], null);
        block(foe - 60, y - 120, c[4], 12, 60); block(foe - 40, y - 150, c[4], 8, 30);
        for (const [dx, r] of [[-90, 16], [70, 20]]) ball(foe + dx, y - 6, r, STONE);
        spark(foe + between(-100, 100), y - 160, 2, [c[4]], 40, 100, 0.5);
      }
      if (during(1.0, 1.05)) { spark(foe, ground - 40, 60, [...COLORS.ice, ...STONE], 380, 600, 0.9); }
      if (during(1.0, 2.0)) {
        const fade = limit((2 - t) * 2);
        for (let i = 0; i < 6; i++) crystal(foe - 100 + i * 40, ground + 12, 34, (70 + (i % 3) * 30) * fade, (i - 2.5) * 8);
        if (t < 1.5) shaking = 8;
      }
    } },
    // Bão Cát: wind sweeps a wall of sand and stones across the field onto the monster.
    sandstorm: { time: 2.4, hit: 1.3, draw() {
      const front = -200 + limit((t - 0.1) / 1.2) * 1250, fade = limit((2.4 - t) * 2.5);
      pen.globalAlpha = fade;
      for (let i = 0; i < 110; i++) { const x = front - ((i * 131) % 760), y = ground + 20 - ((i * 47) % 320); if (x > -80 && x < 1090) block(x + Math.sin(t * 8 + i) * 14, y, DUST[i % 4], 32 + (i % 4) * 16, i % 3 ? 4 : 8); }
      pen.globalAlpha = 1;
      for (let i = 0; i < 10; i++) if (sparks.length < MOST_SPARKS) sparks.push({ x: front - between(0, 500), y: between(160, ground + 20), vx: between(600, 900), vy: between(-40, 40), gravity: 0, life: 0.5, color: any(SAND), size: any([4, 4, 8]) });
      for (let i = 0; i < 4; i++) { const x = front - 120 - i * 140; if (x > 0 && x < 1024) ball(x, ground - 30 - Math.abs(Math.sin(t * 9 + i)) * 60, 12 + (i % 2) * 6, STONE); }
      if (during(1.0, 1.9)) shaking = 4;
    } },
  };

  function flames() { spark(foe + between(-44, 44), ground - between(0, 90), 4, COLORS.fire, 90, -300, 0.7); }

  function drawSparks(seconds) {
    sparks = sparks.filter((s) => (s.life -= seconds) > 0);
    for (const s of sparks) {
      s.vy += s.gravity * seconds; s.x += s.vx * seconds; s.y += s.vy * seconds;
      block(s.x, s.y, s.color, s.size);
    }
  }

  /** Calls draw(seconds since the last picture) every picture until `time` has passed and the last spark is gone. */
  function run(time, draw) {
    return new Promise((done) => {
      let last = performance.now();
      t = 0; sparks = []; canvas.hidden = false;
      const next = () => {
        const now = performance.now(), seconds = Math.min(0.05, (now - last) / 1000);
        last = now; t += seconds;
        pen.setTransform(1, 0, 0, 1, SIDE, 0);
        pen.clearRect(-SIDE, 0, canvas.width, canvas.height);
        if (shaking) pen.translate(between(-shaking, shaking), between(-shaking, shaking));
        shaking = 0;
        if (t < time) draw(); else done();
        drawSparks(seconds);
        if (t < time || sparks.length) frame = requestAnimationFrame(next); else canvas.hidden = true;
      };
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(next);
    });
  }

  return {
    /** Plays a move; onHit(i) is called at every hit. Done when the move is over (the last sparks may still fall). */
    play(id, onHit) {
      const { time, hits, draw } = shows[id];
      let next = 0;
      return run(time, () => { draw(); while (next < hits.length && t >= hits[next]) onHit(next++); })
        .then(() => { while (next < hits.length) onHit(next++); });
    },
    /** Tiếng Vọng: each pair of elements has its own show (echoes below), as its words in data/config.json say. onHit() once. */
    echo(id, onHit) {
      const { time, hit, draw } = echoes[id];
      let done = false;
      return run(time, () => { draw(); if (t >= hit && !done) { done = true; onHit(); } }).then(() => { if (!done) onHit(); });
    },
    /** Fire still burning on the monster. */
    burn: () => run(0.5, flames),
    stop() { cancelAnimationFrame(frame); canvas.hidden = true; },
  };
}
