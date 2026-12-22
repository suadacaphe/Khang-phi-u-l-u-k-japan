// Khang with the coat, hat, charm and staff he wears now, on the map and in battle. The pictures are laid over each
// other on one canvas, so any thing goes with any other. Where the pieces go: "outfit" in data/gear.json.
const BASE = "assets/characters/hero";
const MAP_VIEWS = [{ view: 0 }, { view: 1, mirrored: true }, { view: 1 }, { view: 2 }]; // rows down, left, right, up; pieces are drawn from the front, the right, the back
const KINDS = {
  map: {
    width: 64, height: 64, rows: 4,
    pictures: ({ body, hat, charm, staff }) => [`${BASE}/overworld/hero.png`, body && `${BASE}/overworld/body-${body}.png`, hat && `${BASE}/overworld/hat-${hat}.png`, charm && `${BASE}/overworld/charm-${charm}.png`, staff && `${BASE}/overworld/staff-${staff}.png`],
  },
  battle: { // above the 128 x 128 picture there is room for high hats
    width: 128, height: 144, rows: 1,
    pictures: ({ body, hat, charm, staff }) => [`${BASE}/battle/hero${body ? `-${body}` : ""}.png`, null, hat && `${BASE}/battle/hat-${hat}.png`, charm && `${BASE}/battle/charm-${charm}.png`, staff && `${BASE}/battle/staff-${staff}.png`],
  },
};
const FRAMES = 4;

const worn = (gear, slot) => { const item = gear.wearing(slot); return item && gear.look(item); };
const picturesOf = (kind, gear) => KINDS[kind].pictures(Object.fromEntries(["body", "hat", "charm", "staff"].map((slot) => [slot, worn(gear, slot)])));

/** Something he wears: the game goes on without its picture. */
export const isClothes = (key) => key.startsWith(BASE) && /\/(body|hat|charm|staff)-/.test(key);

export const battleHeight = KINDS.battle.height;

/** Wipes out the hair that would stick out around a hat: all that is above it or behind it, down to the eyebrows.
 *  (x, y) = the hat picture on the canvas; box = [left, top, right, bottom] of the hair in that picture. */
function tuckHair(ink, hat, view, size, x, y, [left, top, right, bottom], sides) {
  const copy = document.createElement("canvas");
  copy.width = copy.height = size;
  const pen = copy.getContext("2d", { willReadFrequently: true });
  pen.drawImage(hat, view * size, 0, size, size, 0, 0, size, size);
  const { data } = pen.getImageData(0, 0, size, size), isHat = (px, py) => data[(py * size + px) * 4 + 3] > 0;
  const above = new Set(); // columns where the hat has begun
  for (let py = 0; py < bottom; py++) {
    let first = size, last = -1;
    for (let px = 0; px < size; px++) if (isHat(px, py)) { above.add(px); first = Math.min(first, px); last = px; }
    if (py < top) continue;
    for (let px = left; px < right; px++) if (!above.has(px) || px < first || (sides && px > last)) ink.clearRect(x + px, y + py, 1, 1);
  }
}

/** Puts the pictures he needs on the loading list of a scene; true if there are any. */
export function loadOutfit(scene, kind, gear) {
  const missing = picturesOf(kind, gear).filter((file) => file && !scene.textures.exists(file));
  for (const file of missing) scene.load.image(file, file);
  return missing.length > 0;
}

/** The texture `hero-<kind>` with its frames; the same one is drawn again when he changes. */
function canvasOf(scene, kind) {
  const key = `hero-${kind}`, { width, height, rows } = KINDS[kind];
  if (scene.textures.exists(key)) return scene.textures.get(key);
  const texture = scene.textures.createCanvas(key, width * FRAMES, height * rows);
  for (let i = 0; i < FRAMES * rows; i++) texture.add(i, 0, (i % FRAMES) * width, Math.floor(i / FRAMES) * height, width, height);
  return texture;
}

/** Draws him in what he wears now and gives the key of the texture. Loads what is missing first. */
export async function drawOutfit(scene, kind, gear, outfit) {
  if (loadOutfit(scene, kind, gear)) await new Promise((done) => scene.load.once("complete", done).start());
  return paintOutfit(scene, kind, gear, outfit);
}

/** The same, when everything is loaded. */
export function paintOutfit(scene, kind, gear, outfit) {
  const texture = canvasOf(scene, kind), files = picturesOf(kind, gear), look = files.join();
  if (texture.look === look) return texture.key;
  texture.look = look;
  const [hero, body, hat, charm, staff] = files.map((file) => file && scene.textures.exists(file) && scene.textures.get(file).getSourceImage()); // a missing piece is left off
  const { width, height, rows } = KINDS[kind], ink = texture.getContext();
  ink.clearRect(0, 0, width * FRAMES, height * rows);
  ink.imageSmoothingEnabled = false;
  for (let row = 0; row < rows; row++) for (let frame = 0; frame < FRAMES; frame++) {
    const left = frame * width, top = row * height;
    ink.save();
    ink.beginPath(); ink.rect(left, top, width, height); ink.clip();
    if (kind === "battle") {
      const size = width, floor = top + height - size;
      ink.drawImage(hero, left, 0, size, size, left, floor, size, size);
      if (charm) {
        const [dx, dy, seen] = outfit.battleCharm[frame];
        ink.save(); // what hangs behind his arm and the staff is cut off along a line
        if (seen) { ink.beginPath(); for (const [px, py] of seen) ink.lineTo(left + px, floor + py); ink.clip(); }
        ink.drawImage(charm, left + dx, floor + dy);
        ink.restore();
      }
      if (hat) {
        const [dx, dy, hairRight] = outfit.battleHat[frame], [hairLeft, hairTop, hairBottom] = outfit.battleHair, x = left + dx, y = floor + dy;
        tuckHair(ink, hat, 0, hat.height, x, y, [hairLeft, hairTop, hairRight, hairBottom]);
        ink.drawImage(hat, x, y);
      }
      if (staff) { // the head of the staff, on the tip of the wooden stick he holds in every picture
        const [tipX, tipY] = outfit.battleStaff[frame];
        ink.drawImage(staff, left + tipX - staff.width / 2, floor + tipY - staff.height);
      }
    } else {
      ink.drawImage(hero, left, top, width, height, left, top, width, height);
      const { view, mirrored } = MAP_VIEWS[row];
      ink.translate(left + (mirrored ? width : 0), top);
      if (mirrored) ink.scale(-1, 1);
      const lay = (piece) => ink.drawImage(piece, view * width, 0, width, height, 0, 0, width, height);
      if (body) lay(body);
      if (charm) lay(charm);
      if (hat) { tuckHair(ink, hat, view, width, 0, 0, outfit.mapHair, view !== 1); lay(hat); }
      if (staff) ink.drawImage(staff, ...outfit.mapStaff[view]);
    }
    ink.restore();
  }
  texture.refresh();
  return texture.key;
}
