// Battle rules only: no screen, no storage.
// One round = the hero's turn:    castMove(id) or castEcho(id) -> answer(wordId), or changeGear(hero) or drink(potion) instead
//         then, if he was right, his friends: friendAttack(friend)
//         then the monster's turn: burn(), monsterAttack(), unless the hero just won.

export function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * words = the ones that get asked, the first time in this order.
 * ask(word) = the question about a word: { word, stage, prompt, options, fresh } (js/word-memory.js).
 * wordArmor = { layers, damageShare }: the first words guard the monster until each is answered right.
 * friendShare = a friend's damage as a share of the hero's.
 * moves = { id: { element, mana, power, hits, heal, guard, guardHits, burn, burnTurns, boost } } (data/config.json). They work only with a right answer.
 * perRight = mana back after a right answer with a free move.
 * armorRules = { strong, plain, weak }: share of a hit each thing in hero.armor stops (data/gear.json).
 * hero = { hp, currentHp, mana, mostMana, damage, element, armor: [elements], power: { move id: times }, echoes: { echo id: times } }: HP and mana are kept between battles; only moves in power are known.
 * echoes = { charge, power, list: { id: { elements: [two] } } } (data/config.json): Tiếng Vọng, ready after `charge` right answers; only those in hero.echoes are known.
 */
export function createBattle({ words, hero, monster, matchups, wordArmor = { layers: 0, damageShare: 1 }, friendShare = 0, moves, perRight, armorRules, echoes = null, ask }) {
  const state = {
    heroHp: Math.min(hero.hp, hero.currentHp ?? hero.hp), monsterHp: monster.hp, mana: Math.min(hero.mostMana, hero.mana ?? hero.mostMana),
    guard: { share: 0, hits: 0 }, burn: { damage: 0, turns: 0 }, boost: 0, echo: 0,
    question: null, missed: [], caught: [], armorWords: words.slice(0, wordArmor.layers),
  };
  const power = (element) => matchups[element][monster.element];
  const hurt = (damage) => { state.monsterHp = Math.max(0, state.monsterHp - damage); return state.monsterHp === 0 ? "win" : null; };
  const armorShare = () => (state.armorWords.length ? wordArmor.damageShare : 1);
  let deck = words.slice(state.armorWords.length).reverse(); // the armor words are asked first anyway

  // Every word comes up once before any repeats: first in the order given, then shuffled.
  function pickWord() {
    if (!deck.length) {
      deck = shuffle(words);
      if (deck.length > 1 && deck.at(-1) === state.question?.word) deck.reverse();
    }
    return deck.pop();
  }

  const knownMoves = () => Object.keys(moves).filter((id) => moves[id].element === hero.element && hero.power[id]);
  const canUse = (id) => state.mana >= moves[id].mana;

  const knownEchoes = () => Object.keys(hero.echoes ?? {}).filter((id) => echoes?.list[id]);
  const echoReady = () => Boolean(echoes) && state.echo >= echoes.charge;
  /** Of its two elements, the one that hits this monster harder. */
  const echoElement = (id) => echoes.list[id].elements.reduce((best, element) => (power(element) > power(best) ? element : best));

  function castEcho(id) {
    const word = state.armorWords[0] || pickWord();
    state.question = { ...ask(word), echo: id };
    return state.question;
  }

  function castMove(id) {
    const word = state.armorWords[0] || pickWord(); // a missed armor word is asked again
    state.question = { ...ask(word), move: id };
    return state.question;
  }

  /** A right answer: the move does all it can and is paid for. A wrong one misses and costs nothing. */
  function answer(wordId) {
    const { word, move: id, echo } = state.question, move = echo ? { element: echoElement(echo), power: echoes.power, mana: 0 } : moves[id];
    const correct = wordId === word.id, multiplier = power(move.element), list = correct ? state.caught : state.missed;
    if (!list.includes(word)) list.push(word);
    const result = { correct, word, stage: state.question.stage, multiplier, element: move.element, damage: 0, healed: 0, armorBroken: false, outcome: null };
    if (!correct) return result;

    const normal = hero.damage * (echo ? hero.echoes[echo] : hero.power[id]) * multiplier * armorShare();
    result.damage = Math.round(normal * move.power * (1 + state.boost));
    result.armorBroken = state.armorWords.length > 0;
    state.armorWords.shift();
    if (echo) state.echo = 0;
    else {
      state.mana = move.mana ? state.mana - move.mana : Math.min(hero.mostMana, state.mana + perRight);
      if (echoes) state.echo = Math.min(echoes.charge, state.echo + 1);
    }
    state.boost = move.boost ?? 0;
    if (move.heal) result.healed = Math.min(hero.hp - state.heroHp, Math.round(hero.hp * move.heal));
    state.heroHp += result.healed;
    if (move.guard) state.guard = { share: move.guard, hits: move.guardHits };
    if (move.burn) state.burn = { damage: Math.max(1, Math.round(normal * move.burn)), turns: move.burnTurns };
    result.outcome = hurt(result.damage);
    return result;
  }

  /** A friend ({ element }) helps after a right answer. It never breaks armor: only words do. */
  function friendAttack({ element, share = friendShare }) {
    const multiplier = power(element);
    const damage = Math.max(1, Math.round(hero.damage * share * multiplier * armorShare()));
    return { damage, multiplier, outcome: hurt(damage) };
  }

  /** The fire still on the monster, before it attacks; null when there is none. */
  function burn() {
    if (!state.burn.turns) return null;
    state.burn.turns--;
    return { damage: state.burn.damage, outcome: hurt(state.burn.damage) };
  }

  /** What his hat, coat and charm do to the monster's hits. */
  const armorShareOf = (element) => {
    if (matchups[element][monster.element] > 1) return armorRules.strong;
    if (matchups[monster.element][element] > 1) return armorRules.weak;
    return armorRules.plain;
  };
  /** Each thing stops its share of what is left after the one before (never makes a hit bigger). */
  const armorTimes = () => hero.armor.reduce((times, element) => times * (1 - armorShareOf(element)), 1);

  function monsterAttack() {
    const guarded = state.guard.hits > 0;
    const damage = Math.max(1, Math.round(monster.attack * armorTimes() * (guarded ? 1 - state.guard.share : 1)));
    if (guarded) state.guard.hits--;
    state.heroHp = Math.max(0, state.heroHp - damage);
    return { damage, guarded, outcome: state.heroHp === 0 ? "lose" : null };
  }

  /** Other gear (a new hero, as above). It takes his whole turn. */
  function changeGear(changed) {
    hero = changed;
    state.heroHp = Math.min(state.heroHp, hero.hp);
    state.mana = Math.min(state.mana, hero.mostMana);
  }

  /** potion = { heal: share of full HP, mana: points }. It takes his whole turn. Gives what he got back. */
  function drink({ heal = 0, mana = 0 }) {
    const healed = Math.min(hero.hp - state.heroHp, Math.round(hero.hp * heal));
    state.heroHp += healed;
    state.mana = Math.min(hero.mostMana, state.mana + mana);
    return healed;
  }

  return { state, knownMoves, canUse, castMove, knownEchoes, echoReady, echoElement, castEcho, answer, friendAttack, burn, monsterAttack, armorTimes, changeGear, drink };
}
