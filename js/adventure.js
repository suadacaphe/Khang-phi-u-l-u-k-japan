// Khang's progress: HP, mana, XP, level, the moves he learned, and which words he knows. Rules only: no screen, no storage.
import { createWordMemory } from "./word-memory.js";

export function createAdventure({ config, monsters, words, lookAlike, knownByParent, gear, trade }) {
  const { heroStats, levels, healing, monsterTiers, learning, moves, mana } = config;
  const hero = { level: 1, xp: 0, hp: heroStats.hp, mana: mana.most }; // xp = since the last level up
  const memory = createWordMemory({ words, rules: config.words, groups: lookAlike, knownByParent });
  const movesOf = (element) => Object.keys(moves).filter((id) => moves[id].element === element); // in the order he learns them
  const ranks = Object.fromEntries(Object.keys(moves).map((id) => [id, 0])); // 0 = not learned, 1 = learned, more = made stronger
  for (const element in config.elements) ranks[movesOf(element)[0]] = 1;
  const echoes = []; // Tiếng Vọng he learned (config.echoes)
  let walked = 0;

  const fullHp = () => heroStats.hp + levels.hp * (hero.level - 1) + gear.bonus("body");
  const mostMana = () => mana.most + gear.bonus("hat");
  const damage = () => heroStats.damage + levels.damage * (hero.level - 1);
  const power = (id) => (1 + learning.damage * (Math.max(1, ranks[id]) - 1)) * (1 + gear.power(moves[id].element)); // a move that is not learned yet counts as just learned
  const place = (id) => movesOf(moves[id].element).indexOf(id);
  const isLearned = (id) => ranks[id] > 0;
  /** Points he put into a move so far. */
  const spent = (id) => (isLearned(id) ? learning.learn[place(id)] + learning.raise * (ranks[id] - 1) : 0);
  const points = () => learning.pointsPerLevel * (hero.level - 1) + memory.state.points - Object.keys(ranks).reduce((sum, id) => sum + spent(id), 0);
  /** Points for the next step of a move, or null: as strong as it gets, or the move before it is not learned yet. */
  function costOf(id) {
    if (isLearned(id)) return ranks[id] <= learning.mostRaises ? learning.raise : null;
    return isLearned(movesOf(moves[id].element)[place(id) - 1]) ? learning.learn[place(id)] : null;
  }
  const canImprove = (id) => costOf(id) !== null && costOf(id) <= points();
  const xpNeeded = () => levels.firstLevelXp + levels.extraXpPerLevel * (hero.level - 1);
  const heal = (amount) => { hero.hp = Math.min(fullHp(), hero.hp + amount); };

  /** Khang as a battle needs him (see battle.js). */
  function fighter() {
    return {
      hp: fullHp(), currentHp: hero.hp, mana: hero.mana, mostMana: mostMana(), damage: damage(), element: gear.wearing("staff").element, armor: gear.armor(),
      power: Object.fromEntries(Object.keys(ranks).filter(isLearned).map((id) => [id, power(id)])),
      echoes: Object.fromEntries(echoes.filter((id) => config.echoes.list[id].elements.includes(gear.wearing("staff").element)).map((id) => [id, 1 + gear.power(gear.wearing("staff").element)])),
    };
  }

  /** Other things on: other full HP and mana, and he never has more than that. */
  function changeGear(change) {
    change();
    hero.hp = Math.min(hero.hp, fullHp());
    hero.mana = Math.min(hero.mana, mostMana());
  }

  /** Everything about a monster: its tier, then what the story changes. */
  function monster(id) {
    const own = monsters[id];
    return { ...monsterTiers[own.tier], ...own, id, sprite: own.sprite ?? id };
  }

  /** The monster as he meets it in a battle: more HP the higher his level, so a battle stays long enough to learn words and charge Tiếng Vọng. */
  const toughen = (foe) => ({ ...foe, hp: Math.round(foe.hp * (1 + config.monsterGrowth.hpPerLevel * (hero.level - 1))) });

  /** How a friend looks (its overworld picture): sizes of the monster drawn the same way, or of a normal monster. */
  function looksLike(sprite) {
    const id = Object.keys(monsters).find((one) => (monsters[one].sprite ?? one) === sprite);
    const { mapSize, battleSize } = id ? monster(id) : monsterTiers.normal;
    return { sprite, mapSize, battleSize };
  }

  /** Words for one battle (word armor takes the first ones); counts the battle. */
  const battleWords = () => memory.battleWords();

  /** After an answer: { mastered } when the word is learned for good just now. */
  const remember = (word, correct, stage) => memory.answer(word, correct, stage);

  function rest() { hero.hp = fullHp(); hero.mana = mostMana(); }

  /** After a won battle. Returns how many levels he went up. */
  function win(xp) {
    const before = hero.level;
    hero.xp += xp;
    while (hero.xp >= xpNeeded()) { hero.xp -= xpNeeded(); hero.level++; }
    if (hero.level > before) rest();
    else { heal(Math.round(fullHp() * healing.afterWin)); hero.mana = Math.min(mostMana(), hero.mana + mana.afterWin); }
    return hero.level - before;
  }

  function walk(pixels) {
    walked += pixels / config.world.tileSize;
    const gained = Math.floor(walked / healing.tilesPerHp);
    walked -= gained * healing.tilesPerHp;
    heal(gained);
  }

  return {
    toSave: () => ({ ...hero, words: memory.toSave(), ranks, echoes, gear: gear.toSave(), trade: trade.toSave() }),
    load({ level, xp, hp, mana: left, words: known, ranks: raised, echoes: echoed = [], gear: things, trade: deals }) {
      Object.assign(hero, { level, xp });
      gear.load(things);
      trade.load(deals);
      for (const id in ranks) ranks[id] = raised[id] ?? ranks[id];
      hero.mana = Math.min(mostMana(), left);
      hero.hp = Math.min(fullHp(), Math.max(1, hp));
      memory.load(known);
      echoes.splice(0, echoes.length, ...echoed.filter((id) => config.echoes.list[id]));
    },
    hero, memory, ranks, gear, trade, fullHp, damage, power, points, movesOf, isLearned, costOf, canImprove, fighter, changeGear, mostMana, xpNeeded, toughen,
    /** Learns a move, or makes a known one stronger. */
    improve: (id) => { if (canImprove(id)) ranks[id]++; },
    canImproveAny: () => Object.keys(ranks).some(canImprove),
    echoes,
    /** Badges a Tiếng Vọng costs now: the first one is free. */
    echoCost: () => (echoes.length ? config.echoes.cost : 0),
    /** Learns a Tiếng Vọng with word badges. Gives true when he had enough. */
    learnEcho(id) {
      const cost = echoes.length ? config.echoes.cost : 0;
      if (echoes.includes(id) || memory.state.badges < cost) return false;
      memory.state.badges -= cost;
      echoes.push(id);
      return true;
    },
    /** A friend's damage as a share of his: more when it holds a staff of its own element (gear.lend). */
    friendShare(friend, element) {
      const staff = gear.friendStaff(friend), { damageShare, staffBoost } = config.friends;
      return damageShare * (staff?.element === element ? 1 + staffBoost[staff.grade] : 1);
    },
    monster, looksLike, battleWords, remember, win, walk,
    rest,
    /** A potion on the map (in battle: drink in battle.js). */
    drink(id) {
      const { heal: share = 0, mana: more = 0 } = trade.usePotion(id);
      heal(Math.round(fullHp() * share));
      hero.mana = Math.min(mostMana(), hero.mana + more);
    },
    isTired: () => hero.hp < fullHp() * healing.tiredBelow,
  };
}
