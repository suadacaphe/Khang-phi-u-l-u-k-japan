// One battle on the screen. The rules are in battle.js, the buttons in battle-panel.js, the look of the moves in spell-show.js.
import { createBattle } from "./battle.js";
import { battleHeight, drawOutfit, loadOutfit, paintOutfit } from "./outfit.js";
import { createSpellShow } from "./spell-show.js";
import { strings } from "./strings.js";
import { clipOf } from "./word-view.js";

const GROUND = 540; // where the feet are
const HERO_X = 330, MONSTER_X = 752;
// Khang's party stands staggered, as in a classic side-view battle: each friend [x, feet above (−) or below (+) his ground line].
const FRIEND_SPOTS = [[228, -50], [150, 10], [70, -54]];
const POSE = { stance: 0, cast: 1, hurt: 2, victory: 3 };
const FOOT = 7; // empty rows under the feet in a battle picture (ART-CONTRACT.md section E)

const wait = (seconds) => new Promise((done) => setTimeout(done, seconds * 1000));
const toColor = (hex) => parseInt(hex.slice(1), 16);

export class BattleScene extends Phaser.Scene {
  constructor() { super("battle"); }

  /** data = { monster, friends: [{ id, sprite, element, attackLine }], echoCharge (a tower floor may change it), background (the zone's, or the monster's own), adventure, config, gearData, tradeData, bag, panel, spellCanvas, sound, heroName, onEnd } */
  init(data) { this.setup = data; }

  preload() {
    loadOutfit(this, "battle", this.setup.adventure.gear);
    // A story battle may bring a monster or a place the map did not load (a whale met at sea).
    const { monster, background } = this.setup;
    if (!this.textures.exists(`battle-${monster.sprite}`)) this.load.spritesheet(`battle-${monster.sprite}`, `assets/monsters/battle/${monster.sprite}.png`, { frameWidth: monster.battleSize, frameHeight: monster.battleSize });
    if (!this.textures.exists(`background-${background}`)) this.load.image(`background-${background}`, `assets/backgrounds/${background}.png`);
  }

  create() {
    const { monster, adventure, config, panel, heroName } = this.setup;
    // The battle keeps its places (1024 wide) in the middle; on a wider screen the place goes on, mirrored, on both sides.
    for (const side of [-1, 0, 1]) this.add.image(512 + side * 1024, 384, `background-${this.setup.background}`).setFlipX(side !== 0);
    const center = () => { this.cameras.main.scrollX = -Math.round((this.scale.width - 1024) / 2); };
    center();
    this.scale.on("resize", center);
    this.events.once("shutdown", () => this.scale.off("resize", center));
    if (!this.textures.exists("spark")) {
      const pen = this.make.graphics({ add: false });
      pen.fillStyle(0xffffff).fillRect(0, 0, 6, 6).generateTexture("spark", 6, 6).destroy();
    }
    for (const [x, width] of [[HERO_X, 70], [MONSTER_X, monster.battleSize * 0.7]]) this.add.ellipse(x, GROUND - 2, width, 18, 0x181615, 0.3);
    const size = monster.battleSize;
    this.hero = this.add.sprite(HERO_X, GROUND, paintOutfit(this, "battle", adventure.gear, this.setup.gearData.outfit), POSE.stance).setOrigin(0.5, (battleHeight - FOOT) / battleHeight).setDepth(2); // in front of his friends
    this.foe = this.add.sprite(MONSTER_X, GROUND, `battle-${monster.sprite}`, 0).setOrigin(0.5, (size - FOOT) / size).setFlipX(true).setScale(monster.scale ?? 1).setDepth(2);
    this.friends = this.setup.friends.map((friend, i) => {
      const [x, shift] = FRIEND_SPOTS[i % FRIEND_SPOTS.length], ground = GROUND + shift;
      const depth = 2 + shift / 100; // the lower on screen, the nearer: in front
      this.add.ellipse(x, ground - 2, 80, 16, 0x181615, 0.3).setDepth(depth - 0.01);
      const body = this.add.sprite(x, ground, `battle-${friend.sprite}`, 0).setOrigin(0.5, (128 - FOOT) / 128).setDepth(depth);
      return { ...friend, x, ground, body };
    });
    this.foeMiddle = GROUND - size * 0.42 * (monster.scale ?? 1);
    this.sway = this.tweens.add({ targets: this.foe, y: GROUND - 3, duration: 700, yoyo: true, repeat: -1, ease: "Stepped", easeParams: [2] });

    const words = adventure.battleWords();
    this.setup.sound.prepareWords(words.flatMap((w) => [...new Set([w.id, clipOf(w)])]));
    const armor = monster.wordArmor ? { ...config.wordArmor, layers: monster.armorLayers ?? config.wordArmor.layers } : undefined;
    this.echoes = { ...config.echoes, charge: this.setup.echoCharge ?? config.echoes.charge };
    this.battle = createBattle({
      words,
      hero: adventure.fighter(), moves: config.moves, perRight: config.mana.perRight, armorRules: this.setup.gearData.armor,
      monster, matchups: config.matchups, wordArmor: armor, friendShare: config.friends.damageShare, echoes: this.echoes,
      ask: (word) => adventure.memory.question(word, this.setup.sound.isListening()),
    });
    this.show = createSpellShow({ canvas: this.setup.spellCanvas, hero: HERO_X, foe: MONSTER_X, ground: GROUND });
    this.events.once("shutdown", () => this.show.stop());
    this.shield = null; // what protects him now, see protect()
    panel.open({ heroName, monster });
    this.showHp();
    this.play().catch((problem) => { this.setup.onProblem(problem); });
  }

  showHp() {
    const { panel, adventure, monster } = this.setup, { state } = this.battle;
    panel.setHero(state.heroHp, adventure.fullHp(), adventure.hero.level, { now: state.mana, most: adventure.mostMana() });
    panel.setMonster(state.monsterHp, monster.hp, state.armorWords.length);
  }

  async play() {
    const { monster, panel, config } = this.setup;
    if (monster.intro) { panel.say(monster.intro); await panel.pause(0.5, 3); }
    let outcome = null;
    while (!outcome) outcome = (await this.heroTurn()) ?? (await this.monsterTurn());
    panel.clearChoices();
    const { hero } = this.setup.adventure;
    hero.hp = this.battle.state.heroHp;
    hero.mana = this.battle.state.mana;
    await (outcome === "win" ? this.won(config) : this.lost());
    panel.close();
    this.setup.onEnd(outcome);
  }

  async heroTurn() {
    const { panel, adventure, config, monster, sound } = this.setup, { battle } = this;
    const echoState = battle.knownEchoes().length ? { now: battle.state.echo, need: this.echoes.charge } : null;
    const move = await panel.chooseMove(battle.knownMoves().map((id) => ({ id, ...config.moves[id], usable: battle.canUse(id) })), echoState);
    if (move === "gear") return (await this.openBag()) ? null : this.heroTurn();
    let echo = null;
    if (move === "echo") {
      echo = await panel.chooseEcho(this.echoChoices());
      if (echo === "back") return this.heroTurn();
    }

    const question = echo ? battle.castEcho(echo) : battle.castMove(move), { word } = question;
    const heard = await Promise.race([sound.canSay(clipOf(word)), wait(config.readSeconds.voice).then(() => false)]);
    if (question.fresh) {
      sound.speak(clipOf(word));
      panel.teach(word);
      await panel.pause(config.readSeconds.tapAfter, config.readSeconds.teach);
    }
    const hear = () => sound.speak(clipOf(word));
    if (question.prompt === "listen" && heard) hear();
    const chosen = await panel.ask(question, { heard, hear });
    const result = battle.answer(chosen), { guard } = echo ? {} : config.moves[move], spell = result.element;
    const learned = adventure.remember(result.word, result.correct, result.stage);
    panel.reveal(result.word, chosen);

    const times = config.readSeconds;
    const reading = panel.pause(times.tapAfter, result.correct ? times.right : times.missed);
    this.hero.setFrame(POSE.cast);
    this.spellLook = this.sparksOf(spell);
    if (!result.correct) sound.speak(result.word.id); // he hears the right one too
    if (result.correct) {
      await Promise.race([sound.speak(result.word.id), wait(times.voice)]); // Khang calls the word, then the spell flies
      await (echo ? this.castEcho(echo, result) : this.castMove(move, result));
      if (guard) this.protect(spell);
    } else await this.throwSpell(spell, { hits: false });
    this.hero.setFrame(POSE.stance);
    this.showHp();
    await reading;

    const names = [config.elements[spell].name, config.elements[monster.element].name];
    const effect = result.multiplier > 1 ? strings.strong(...names) : result.multiplier < 1 ? strings.weak(...names) : strings.hit;
    panel.clearChoices();
    panel.say(!result.correct ? strings.missed : result.armorBroken ? strings.armorBroken : effect);
    await panel.pause(0.3, 1.3);
    if (learned.mastered) await this.celebrate(result.word, learned);
    return result.outcome ?? (result.correct ? this.friendsTurn() : null);
  }

  /** A letter or word learned for good: it goes into the spell book. learned = what js/word-memory.js answer() gave. */
  async celebrate(word, learned) {
    const { panel, sound } = this.setup;
    sound.play("item");
    this.hero.setFrame(POSE.victory);
    this.burst(HERO_X, GROUND - 110, [0xfcdb6f, 0xfbf7e0, 0xfcbf1c], 70, -160, 280);
    panel.say(strings.mastered(word, learned));
    await panel.pause(0.6, 2.5);
    this.hero.setFrame(POSE.stance);
  }

  /** The four Tiếng Vọng with the element of his staff, in the order of the elements. */
  echoChoices() {
    const { config, adventure } = this.setup, staff = adventure.gear.wearing("staff").element, known = this.battle.knownEchoes();
    return Object.keys(config.elements).filter((e) => e !== staff).map((other) => {
      const [id, echo] = Object.entries(config.echoes.list).find(([, { elements: pair }]) => pair.includes(staff) && pair.includes(other));
      return { id, ...echo, known: known.includes(id) };
    });
  }

  /** Tiếng Vọng: two elements at once, each pair with its own show (js/spell-show.js). */
  async castEcho(id, result) {
    const { config, sound, panel } = this.setup, pair = config.echoes.list[id].elements;
    panel.say(strings.echoCalled(config.echoes.list[id].name));
    for (const element of pair) sound.play(`cast-${element}`);
    let last;
    await this.show.echo(id, () => { last = this.hitFoe(result); });
    await last;
  }

  /** The move as it looks; its damage is shared between its hits. */
  async castMove(id, result) {
    const { hits = 1, element } = this.setup.config.moves[id];
    this.setup.sound.play(`cast-${element}`);
    if (result.healed) this.number(HERO_X, GROUND - 130, `+${result.healed}`, "#b7e08a");
    let left = result.damage, last;
    await this.show.play(id, (i) => {
      const damage = Math.ceil(left / (hits - i));
      left -= damage;
      last = this.hitFoe({ ...result, damage, armorBroken: result.armorBroken && i === 0 });
    });
    await last;
  }

  /** Until the monster has struck: a light around Khang, or cold air around the monster. */
  protect(element) {
    this.unprotect();
    const color = toColor(this.setup.config.elements[element].color), size = this.setup.monster.battleSize;
    const [x, width] = element === "ice" ? [MONSTER_X, size * 1.1] : [HERO_X, 136];
    this.shield = this.add.ellipse(x, GROUND + 12 - width / 2, width, width, color, 0.25).setStrokeStyle(4, color, 0.9).setDepth(4);
  }

  unprotect() {
    this.shield?.destroy();
    this.shield = null;
  }

  /** Opens the bag. Other gear or a potion takes his turn; gives false if he did nothing. */
  async openBag() {
    const { adventure, sound, panel, bag, tradeData } = this.setup;
    panel.clearChoices();
    const { changed, potion } = await bag.open({ battle: this.battle.state });
    if (!changed && !potion) return false;
    if (changed) { this.battle.changeGear(adventure.fighter()); await this.dress(); }
    if (potion) {
      const healed = this.battle.drink(adventure.trade.usePotion(potion));
      if (healed) this.number(HERO_X, GROUND - 130, `+${healed}`, "#b7e08a");
    }
    panel.say(potion ? strings.drank(tradeData.potions[potion].name) : strings.gearChanged);
    sound.play(potion ? "rest" : "move");
    this.showHp();
    this.hero.setFrame(POSE.victory);
    this.burst(HERO_X, GROUND - 90, this.sparksOf(adventure.gear.wearing("staff").element).colors, 50, -120, 220);
    await panel.pause(0.4, 1.2);
    this.hero.setFrame(POSE.stance);
    return true;
  }

  /** Khang in the coat and hat he wears now. */
  dress() {
    return drawOutfit(this, "battle", this.setup.adventure.gear, this.setup.gearData.outfit);
  }

  sparksOf(element) {
    const { colors, gravity, spread } = this.setup.config.elements[element];
    return { colors: colors.map(toColor), gravity, spread };
  }

  /** Khang said the right word: his friends join in. */
  async friendsTurn() {
    for (const friend of this.friends) {
      this.setup.panel.say(friend.attackLine);
      await this.hop(friend, 24);
      this.spellLook = this.sparksOf(friend.element);
      await this.throwSpell(friend.element, { from: friend.x + 56, height: 40 + GROUND - friend.ground, size: 0.6 });
      const result = this.battle.friendAttack(friend);
      await this.hitFoe(result);
      if (result.outcome) return result.outcome;
    }
    return null;
  }

  hop({ body, ground = GROUND }, height, repeat = 0) {
    return this.tween({ targets: body, y: ground - height, duration: 130, yoyo: true, repeat, ease: "Quad.easeOut" });
  }

  async monsterTurn() {
    const { panel, monster } = this.setup;
    const fire = this.battle.burn();
    if (fire) {
      this.spellLook = this.sparksOf("fire");
      this.show.burn();
      await this.hitFoe({ damage: fire.damage, multiplier: 1, armorBroken: false });
      if (fire.outcome) return fire.outcome;
    }
    panel.say(strings.monsterTurn(monster.name));
    await wait(0.35);
    const { damage, guarded, outcome } = this.battle.monsterAttack();
    await this.tween({ targets: this.foe, x: HERO_X + 100, duration: 230, ease: "Quad.easeIn" });
    this.hero.setFrame(POSE.hurt);
    this.setup.sound.play(guarded ? "guard" : "hurt");
    if (guarded) this.burst(HERO_X + 50, GROUND - 60, [0xfcdb6f, 0xfbf7e0], 40, 300, 260);
    if (!this.battle.state.guard.hits) this.unprotect();
    this.cameras.main.shake(160, 0.006);
    this.burst(HERO_X + 10, GROUND - 60, [0xfbf7e0, 0xd7160e], 10, 0, 160);
    this.number(HERO_X, GROUND - 130, `-${damage}`, "#ff9a8a");
    this.showHp();
    await Promise.all([
      this.tween({ targets: this.foe, x: MONSTER_X, duration: 320, ease: "Quad.easeOut" }),
      this.tween({ targets: this.hero, x: HERO_X - 14, duration: 110, yoyo: true }),
    ]);
    await wait(0.35);
    if (!outcome) this.hero.setFrame(POSE.stance);
    return outcome;
  }

  /** A cloud of sparks flies to the monster, or over its head when the word was wrong. */
  async throwSpell(element, { hits = true, from = HERO_X + 74, height = 84, size = 1 }) {
    const { colors, gravity, spread } = this.setup.config.elements[element];
    const spell = this.add.image(from, GROUND - height, `spell-${element}`).setScale(size / 2).setDepth(6);
    const trail = this.add.particles(0, 0, "spark", {
      speed: { min: 20, max: spread * 0.6 }, lifespan: { min: 250, max: 600 }, scale: { start: 2.5, end: 0.5 },
      gravityY: gravity * 0.4, tint: colors.map(toColor), frequency: 12, quantity: 3, maxAliveParticles: 100,
    }).setDepth(5);
    trail.startFollow(spell);
    this.setup.sound.play(`cast-${element}`);
    await this.tween({ targets: spell, scale: size, duration: 260 });
    await this.tween({ targets: spell, x: hits ? MONSTER_X - 20 : MONSTER_X + 360, y: GROUND - 84, duration: hits ? 360 : 560, ease: "Quad.easeIn" });
    trail.stop();
    if (!hits) this.setup.sound.play("miss");
    spell.setVisible(false);
    setTimeout(() => trail.scene && trail.destroy(), 700);
  }

  async hitFoe({ damage, multiplier, armorBroken }) {
    const { colors, gravity, spread } = this.spellLook;
    this.foe.setFrame(1);
    this.setup.sound.play(armorBroken ? "armor-break" : multiplier > 1 ? "strong-hit" : "hit");
    this.burst(MONSTER_X, this.foeMiddle, colors, multiplier > 1 ? 60 : 28, gravity, spread * (multiplier > 1 ? 1.5 : 1));
    if (armorBroken) this.burst(MONSTER_X, this.foeMiddle, [0xfbf7e0, 0xfcdb6f], 40, 700, 320);
    if (multiplier > 1) this.cameras.main.shake(180, 0.008);
    this.number(MONSTER_X, GROUND - this.setup.monster.battleSize, `-${damage}`, multiplier > 1 ? "#fcdb6f" : "#fbf7e0", multiplier > 1);
    this.showHp();
    await this.tween({ targets: this.foe, x: MONSTER_X + 18, duration: 90, yoyo: true, repeat: 1 });
    await wait(0.25);
    this.foe.setFrame(0);
  }

  burst(x, y, colors, count, gravity, speed) {
    const sparks = this.add.particles(x, y, "spark", {
      speed: { min: speed * 0.15, max: speed }, lifespan: { min: 350, max: 800 }, scale: { start: 3.5, end: 0.7 },
      gravityY: gravity, tint: colors, emitting: false,
    }).setDepth(6);
    sparks.explode(count);
    setTimeout(() => sparks.scene && sparks.destroy(), 900);
  }

  label(x, y, text) { this.number(x, y, text, "#fcdb6f"); }

  number(x, y, what, color, big = false) {
    const text = this.add.text(x, y, what, { fontFamily: "Avenir Next, system-ui, sans-serif", fontStyle: "bold", fontSize: big ? 52 : 36, color, stroke: "#262426", strokeThickness: 8 }).setOrigin(0.5).setDepth(8);
    this.tweens.add({ targets: text, y: y - 44, alpha: { from: 1, to: 0, delay: 500 }, duration: 900, onComplete: () => text.destroy() });
  }

  async won(config) {
    const { panel, monster, adventure, sound } = this.setup;
    sound.music(null);
    sound.play("win");
    this.sway.stop();
    this.foe.setFrame(0);
    this.hero.setFrame(POSE.victory);
    for (const friend of this.friends) this.hop(friend, 30, 2);
    // The fog leaves the animal: it is itself again and walks off.
    this.burst(MONSTER_X, this.foeMiddle, [0x8fa3a8, 0xc9d6d8, 0xe2f6e4], 70, -260, 150);
    if (monster.win) { panel.say(monster.win); await panel.pause(0.8, 3); }
    this.foe.setFlipX(false);
    this.tween({ targets: this.foe, x: 512 + this.scale.width / 2 + monster.battleSize, duration: 900, ease: "Quad.easeIn" });
    const levels = adventure.win(monster.xp);
    const found = adventure.gear.drop(monster);
    const lines = [{ text: strings.xp(monster.xp, adventure.trade.win(monster)) }];
    if (levels) {
      sound.play("level-up");
      this.burst(HERO_X, GROUND - 60, [0xfcdb6f, 0xfbf7e0, 0xfcbf1c], 60, -200, 260);
      panel.setHero(adventure.fullHp(), adventure.fullHp(), adventure.hero.level, { now: adventure.mostMana(), most: adventure.mostMana() });
      lines.push({ text: strings.levelUp(adventure.hero.level), className: "level-up" }, { text: strings.levelUpGain(config.levels.hp * levels, config.levels.damage * levels) });
      lines.push({ text: strings.pointsGained(levels * config.learning.pointsPerLevel), className: "learned" });
    }
    const buttons = [{ text: strings.goOn }];
    let find;
    if (found) {
      const { grades } = this.setup.gearData, { gear } = adventure, grade = grades[found.grade];
      find = { icon: gear.icon(found), color: grade.color };
      if (!levels) sound.play("item");
      lines.unshift({ text: strings.foundNew(gear.name(found, config.elements[found.element].name)), className: "learned" }, { text: `${grade.name} · ${strings.effect[found.slot](gear.effect(found))}`, className: "small" });
      if (!gear.isWorn(found)) buttons.push({ text: strings.wearNow, value: "wear" });
      else lines.splice(2, 0, { text: strings.nowWorn, className: "small" });
    }
    const answer = await panel.finish({ title: strings.won, lines, buttons, find });
    if (answer === "wear") adventure.changeGear(() => adventure.gear.wear(found.id));
  }

  async lost() {
    this.setup.sound.music(null);
    this.setup.sound.play("lose");
    this.tweens.add({ targets: this.hero, alpha: 0.5, duration: 500 });
    await wait(0.6);
    this.setup.adventure.rest();
    await this.setup.panel.finish({ title: strings.lost, lines: [{ text: strings.lostText }], buttons: [{ text: strings.wakeUp }] });
  }

  /** A tween as a promise. The timer is a safety net, so a battle can never get stuck. */
  tween(options) {
    const repeats = (options.repeat ?? 0) + 1, total = options.duration * (options.yoyo ? 2 : 1) * repeats;
    return Promise.race([new Promise((done) => this.tweens.add({ ...options, onComplete: done })), wait((total / 1000) * 3 + 0.3)]);
  }
}
