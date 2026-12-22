// The monsters that stroll around on the map. Touching one starts a battle.
const DIRECTIONS = ["left", "right", "up", "down"];

/** A monster (or Bọt) standing on the map, hopping on the spot, with its shadow. */
export function addMonster(scene, { sprite: name, mapSize: cell }, x, y) {
  const key = `map-${name}`;
  if (!scene.anims.exists(key)) {
    scene.anims.create({ key, frameRate: 2.5, repeat: -1, frames: scene.anims.generateFrameNumbers(key, { start: 0, end: 1 }) });
  }
  const shadow = scene.addShadow(x, y, cell * 0.6);
  const sprite = scene.add.sprite(x, y, key).setOrigin(0.5, (cell - 5) / cell).setDepth(y).play({ key, startFrame: Math.round(Math.random()) });
  return {
    shadow, sprite,
    place(px, py) { sprite.setPosition(Math.round(px), Math.round(py)).setDepth(Math.round(py)); shadow.setPosition(Math.round(px), Math.round(py) - 2); },
    setVisible(on) { sprite.setVisible(on); shadow.setVisible(on); },
  };
}

export class Roamers {
  /** homes = [{ id, sprite, x, y }] */
  constructor(scene, { homes, world, config }) {
    this.scene = scene; this.world = world; this.config = config;
    this.safe = 0;
    this.all = homes.map((home) => ({ home, body: addMonster(scene, home, home.x, home.y), at: { x: home.x, y: home.y }, direction: null, until: 0, goneFor: null }));
  }

  /** Returns the monster Khang has bumped into, or null. */
  update(seconds, hero) {
    const { touch } = this.config.roaming;
    this.safe = Math.max(0, this.safe - seconds);
    let met = null;
    for (const monster of this.all) {
      if (monster.goneFor !== null) { this.waitToReturn(monster, seconds, hero); continue; }
      this.stroll(monster, seconds);
      const near = Math.hypot(monster.at.x - hero.x, (monster.at.y - hero.y) * 1.3) < touch;
      if (near && !this.safe && !met) met = monster;
    }
    return met;
  }

  stroll(monster, seconds) {
    const { speed, radius } = this.config.roaming;
    monster.until -= seconds;
    if (monster.until <= 0) {
      monster.direction = Math.random() < 0.45 ? null : DIRECTIONS[Math.floor(Math.random() * 4)];
      monster.until = 0.8 + Math.random() * 1.6;
    }
    if (monster.direction) {
      const next = this.world.move(monster.at, monster.direction, speed * seconds, this.config.walking.personFeet);
      const stuck = next.x === monster.at.x && next.y === monster.at.y;
      if (stuck || Math.hypot(next.x - monster.home.x, next.y - monster.home.y) > radius) monster.until = 0;
      else monster.at = next;
      if (monster.direction === "left" || monster.direction === "right") monster.body.sprite.setFlipX(monster.direction === "left");
    }
    monster.body.place(monster.at.x, monster.at.y);
  }

  waitToReturn(monster, seconds, hero) {
    const { respawn, world } = this.config;
    monster.goneFor += seconds;
    const far = Math.hypot(monster.home.x - hero.x, monster.home.y - hero.y) > respawn.heroTilesAway * world.tileSize;
    if (monster.home.respawns && monster.goneFor >= respawn.seconds && far) this.show(monster, true);
  }

  show(monster, visible) {
    monster.goneFor = visible ? null : 0;
    monster.at = { x: monster.home.x, y: monster.home.y };
    monster.body.setVisible(visible);
  }

  beaten(monster) { this.show(monster, false); }

  /** Every monster here is beaten and none will come back (a tower floor). */
  allBeaten() { return this.all.every((monster) => monster.goneFor !== null); }

  /** Leave Khang alone for a moment after a battle. */
  calm() { this.safe = this.config.roaming.safeSeconds; }
}
