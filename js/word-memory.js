// Which letters and words Khang knows: spaced repetition counted in battles, not days. Rules only: no screen, no storage.
// Both are "words" here (data/words.json): kind "kana" = a letter, kind "word" = a real word.
// New ones come level by level, in the order of the file; a word also waits until he can read each of its letters.
// At most packSize new or shaky ones are learned at a time (the pack). One that reaches box packLeave gives its place to the next,
// and is still asked until it is learned for good.
// Each climbs boxes 0..last (letters faster than words: rules.kinds). Box -> stage of the question (1 read it -> pick sound or meaning,
// 2 sound or meaning -> pick it, 3 hear it -> pick it, 4 like 2 or 3 but with look-alikes) and how many battles until it is due again.
// Right when due: one box up. Wrong: one box down and due next battle. A box moves at most once per battle.
// Right in the last box: learned for good ("mastered"): a word badge (a word: at once; letters: one for every kanaPerBadge),
// and from then on only a surprise check now and then (missed: learned again, beside the pack). Khang is not told about the pack.
// Those Bố marks as known (Bố's notebook) are never asked again and never join the pack; he can take the mark back.
import { shuffle } from "./battle.js";

/** What a word means, or how a letter sounds. */
export const meaningOf = (word) => word.vi ?? word.romaji;

/** The letters he must know to read a word: きゃ counts as き when it is no letter of its own; っ ー and small letters need nothing. */
function lettersOf(text, letters) {
  const found = [];
  for (let i = 0; i < text.length; i++) {
    const one = letters[text.slice(i, i + 2)] ?? letters[text[i]];
    if (one) found.push(one.id);
    if (one?.ja.length === 2) i++;
  }
  return found;
}

/** words = [{ id, kind, level, ja, romaji, vi }]; rules = config.words; groups = lists of look-alike word ids (data/words.json);
 *  knownByParent = ids Bố listed as known (data/words.json): each joins the known list once, so his notebook can take it back. */
export function createWordMemory({ words, rules, groups = [], knownByParent = [] }) {
  const { packSize, packLeave, canReadFrom, freshPerBattle, perBattle, fewestPerBattle, backTo, kanaPerBadge, badgesPerPoint } = rules;
  const byId = Object.fromEntries(words.map((w) => [w.id, w]));
  const ruleOf = (id) => rules.kinds[byId[id].kind], lastOf = (id) => ruleOf(id).gaps.length - 1;
  const letters = Object.fromEntries(words.filter((w) => w.kind === "kana").map((w) => [w.ja, w]));
  const needs = Object.fromEntries(words.map((w) => [w.id, w.kind === "word" ? lettersOf(w.ja, letters) : []]));
  const lookAlike = Object.fromEntries(words.map((w) => [w.id, [...new Set(groups.filter((g) => g.includes(w.id)).flat())].filter((id) => id !== w.id && byId[id])]));
  // points = skill points bought with badges; pack = ids of the words learned now, kana = letters learned since the last badge
  const state = { battle: 0, badges: 0, points: 0, items: {}, days: {}, pack: [], kana: 0, known: [], listed: [] }; // listed = ids of knownByParent already added
  const isKnown = (id) => state.known.includes(id);
  const asked = () => words.filter((w) => !isKnown(w.id)); // the words a battle may ask
  const item = (id) => (state.items[id] ??= { box: 0, due: 0, moved: -1, right: [0, 0, 0, 0], wrong: [0, 0, 0, 0] });
  const isSeen = (id) => Boolean(state.items[id]);
  const isMastered = (id) => Boolean(state.items[id]?.mastered);
  const isLearning = (id) => isSeen(id) && !isMastered(id) && !isKnown(id);
  const box = (id) => state.items[id]?.box ?? 0;
  /** Not asked even once yet: it is shown to him before the first question. */
  const isFresh = (id) => !state.items[id] || [...state.items[id].right, ...state.items[id].wrong].every((n) => !n);
  const canRead = (id) => isKnown(id) || isMastered(id) || box(id) >= canReadFrom;
  /** New ones he may meet now: of the lowest level that has any, and only words whose letters he can read. */
  function newOnes() {
    const unseen = asked().filter((w) => !isSeen(w.id)), level = Math.min(...unseen.map((w) => w.level));
    return unseen.filter((w) => w.level === level && needs[w.id].every(canRead));
  }
  const inPack = (id) => state.pack.includes(id);
  /** Asked in battles now: the pack, those that left it, and learned ones he missed at a surprise check. Others wait for a place. */
  const isActive = (id) => isLearning(id) && (inPack(id) || box(id) >= packLeave || state.items[id].badged);
  const stageOf = (id) => (isMastered(id) ? 4 : ruleOf(id).stages[Math.min(box(id), lastOf(id))]);
  const between = ([low, high]) => low + Math.floor(Math.random() * (high - low + 1));
  /** Empty places go to those met before and waiting (furthest along first), then to new ones. */
  function fillPack() {
    state.pack = state.pack.filter((id) => byId[id] && !isMastered(id) && !isKnown(id) && box(id) < packLeave);
    while (state.pack.length < packSize) {
      const waiting = words.filter((w) => isLearning(w.id) && !isActive(w.id)).sort((a, b) => box(b.id) - box(a.id));
      const next = waiting[0] ?? newOnes()[0];
      if (!next) return;
      state.pack.push(next.id);
      item(next.id).due = Math.min(item(next.id).due, state.battle + 1);
    }
  }

  /** A new battle starts: the words to ask, in order (word armor takes the first ones); at most freshPerBattle he never met. */
  function battleWords() {
    state.battle++;
    fillPack();
    const now = state.battle, chosen = [];
    const add = (list, most = perBattle) => {
      for (const w of list) {
        if (chosen.length >= most) return;
        if (!chosen.includes(w) && (!isFresh(w.id) || chosen.filter((one) => isFresh(one.id)).length < freshPerBattle)) chosen.push(w);
      }
    };
    const active = words.filter((w) => isActive(w.id));
    // Waited longest first, so none is left out battle after battle; then the one closest to learned.
    add(active.filter((w) => item(w.id).due <= now).sort((a, b) => item(a.id).due - item(b.id).due || box(b.id) - box(a.id)));
    add(shuffle(asked().filter((w) => isMastered(w.id) && item(w.id).checkAt <= now)).slice(0, 1));
    const fewest = Math.min(fewestPerBattle, perBattle);
    add(active.sort((a, b) => item(a.id).due - item(b.id).due), fewest);
    add(shuffle(asked().filter((w) => isMastered(w.id))), fewest);
    return chosen.length ? chosen : shuffle(words).slice(0, fewest); // Bố marked them all as known
  }

  /** One word outside a battle (the forge): the most urgent one, without starting a battle. */
  function oneWord() {
    const active = words.filter((w) => isActive(w.id)).sort((a, b) => item(a.id).due - item(b.id).due);
    return active[0] ?? shuffle(asked().filter((w) => isMastered(w.id)))[0] ?? shuffle(asked())[0] ?? shuffle(words)[0];
  }

  /** A question for this word at its stage: { word, stage, prompt: "ja" | "meaning" | "listen", options, fresh }.
   *  listening = false: no question that must be heard; the sound or meaning is shown instead (counted as stage 2).
   *  Options show the meaning when prompt is "ja", else the Japanese. No two options look, sound or mean the same. */
  function question(word, listening = true) {
    const own = stageOf(word.id), stage = own === 3 && !listening ? 2 : own, options = [word];
    const add = (list) => {
      for (const w of list) {
        if (options.length < 4 && !options.some((o) => o.ja === w.ja || o.romaji === w.romaji || meaningOf(o) === meaningOf(w))) options.push(w);
      }
    };
    const prompt = stage === 1 ? "ja" : stage === 2 ? "meaning" : stage === 3 ? "listen" : !listening || Math.random() < 0.5 ? "meaning" : "listen";
    const peers = words.filter((w) => w.kind === word.kind && w.level === word.level);
    if (prompt === "listen" && word.kind === "kana") { // か and が, or ma and na, are too close to hear: each choice has its own vowel
      const vowel = (w) => w.romaji.at(-1);
      for (const w of [...shuffle(peers.filter((one) => isSeen(one.id))), ...peers]) if (!options.some((o) => vowel(o) === vowel(w))) add([w]);
    } else if (stage === 4) {
      add(shuffle(lookAlike[word.id].map((id) => byId[id])));
      if (word.kind === "word") add(shuffle(peers.filter((w) => w.topic === word.topic)));
    }
    add(shuffle(peers.filter((w) => isSeen(w.id))));
    add(peers); // too few met yet: the next ones in order
    return { word, stage, prompt, options: shuffle(options), fresh: isFresh(word.id) };
  }

  /** After an answer at this stage. Returns { mastered: true, badge, kanaLeft } when it is learned for good just now (kanaLeft = letters until the next badge). */
  function answer(word, correct, stage = stageOf(word.id), day = new Date()) {
    const now = state.battle, own = item(word.id), { gaps, checkEvery } = ruleOf(word.id), last = gaps.length - 1, today = dayOf(day);
    own[correct ? "right" : "wrong"][stage - 1]++;
    const log = (state.days[today] ??= { asked: 0, right: 0 });
    log.asked++;
    if (correct) log.right++;
    if (own.moved === now) return {};
    if (own.mastered) {
      own.moved = now;
      if (correct) { own.checkAt = now + between(checkEvery); return {}; }
      Object.assign(own, { mastered: false, box: Math.min(backTo, last), due: now + 1 });
      return {};
    }
    if (!correct) { Object.assign(own, { box: Math.max(0, own.box - 1), due: now + 1, moved: now }); return {}; }
    if (own.due > now) return {}; // right, but it was not due yet: too soon to count
    own.moved = now;
    if (own.box < last) { own.box++; own.due = now + gaps[own.box]; return {}; }
    Object.assign(own, { mastered: true, checkAt: now + between(checkEvery) });
    let badge = false;
    if (!own.badged) {
      own.badged = true;
      badge = word.kind === "word" || ++state.kana >= kanaPerBadge;
      if (badge) { state.badges++; if (word.kind === "kana") state.kana = 0; }
    }
    return { mastered: true, badge, kanaLeft: kanaPerBadge - state.kana };
  }

  /** Badges for a skill point. Gives true when he had enough. */
  function buyPoint() {
    if (state.badges < badgesPerPoint) return false;
    state.badges -= badgesPerPoint;
    state.points++;
    return true;
  }

  /** For Bố: every word with its box and answers, the pack, and the days. */
  function report() {
    const list = words.map((w) => {
      const own = state.items[w.id];
      return { word: w, level: w.level, seen: Boolean(own), mastered: Boolean(own?.mastered), known: isKnown(w.id), inPack: inPack(w.id), stage: stageOf(w.id), box: own?.box ?? 0, right: own?.right ?? [0, 0, 0, 0], wrong: own?.wrong ?? [0, 0, 0, 0] };
    });
    const pack = { size: state.pack.length };
    return { battle: state.battle, badges: state.badges, pack, words: list, days: state.days };
  }

  /** Bố's mark: yes = Khang knows this word, never ask it; no = take the mark back. */
  function setKnown(id, yes) {
    state.known = state.known.filter((one) => one !== id);
    if (yes && byId[id]) state.known.push(id);
    fillPack();
  }

  /** Bố's list in data/words.json: ids not added yet become known. */
  function takeList() {
    for (const id of knownByParent) if (byId[id] && !state.listed.includes(id)) {
      state.listed.push(id);
      if (!state.known.includes(id)) state.known.push(id);
    }
  }
  takeList(); // a new game too

  function load(saved) {
    if (!saved) return;
    Object.assign(state, saved);
    for (const id of Object.keys(state.items)) { // the list or the rules may have changed since
      if (byId[id]) state.items[id].box = Math.min(state.items[id].box, lastOf(id));
      else delete state.items[id];
    }
    takeList();
    fillPack();
  }

  return {
    state, battleWords, oneWord, question, answer, buyPoint, report, stageOf, isMastered, setKnown, load,
    mastered: () => words.filter((w) => isMastered(w.id)),
    toSave: () => state,
  };
}

const dayOf = (day) => `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
