// Development tool only: checks data/words.json, then plays many made-up battles to see how fast Khang would learn.
//   node tools/check-words.mjs        (right answers: 80 of 100)
import { existsSync, readFileSync } from "node:fs";
import { createWordMemory, meaningOf } from "../js/word-memory.js";

const read = (path) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url)));
const { words, lookAlike, knownByParent } = read("data/words.json"), rules = read("data/config.json").words;
const problems = [], ids = new Set(), letters = new Map();
const check = (good, text) => { if (!good) problems.push(text); };
for (const w of words) {
  check(!ids.has(w.id), `${w.id}: twice`);
  ids.add(w.id);
  check(existsSync(new URL(`../assets/audio/words/${w.id}.m4a`, import.meta.url)), `${w.id}: no sound`);
  if (w.kind === "kana") check(existsSync(new URL(`../assets/audio/words/${w.id}-listen.m4a`, import.meta.url)), `${w.id}: no listening clip`);
  if (w.kind === "kana") letters.set(w.ja, w.level);
}
/** Letters of a text that come after this level (っ ッ ー and small letters after another one are explained by a note). */
const tooEarly = (text, level) => [...text].filter((c) => /[ぁ-んァ-ヶ]/.test(c) && !/[ゃゅょっャュョッー]/.test(c) && !(letters.get(c) <= level));
for (const w of words.filter((one) => one.kind === "word")) {
  check(!tooEarly(w.ja, w.level).length, `${w.id}: letters not learned yet: ${tooEarly(w.ja, w.level)}`);
  check(!tooEarly(w.example.split("=")[0], w.level).length, `${w.id}: example has letters not learned yet: ${tooEarly(w.example.split("=")[0], w.level)}`);
  if (/[ゃゅょ]/.test(w.ja)) check(w.level > 5, `${w.id}: joined letters before level 5`);
}
for (const id of lookAlike.flat()) check(ids.has(id), `lookAlike: no ${id}`);

const memory = createWordMemory({ words, rules, groups: lookAlike, knownByParent }), seenAt = {}, turns = 6;
const levels = [...new Set(words.map((w) => w.level))];
let battle = 0, most = 0;
while (Object.values(memory.state.items).filter((one) => one.badged).length < words.length && battle < 3000) {
  battle++;
  const list = memory.battleWords();
  most = Math.max(most, list.filter((w) => memory.question(w).fresh).length);
  for (let i = 0; i < turns; i++) {
    const word = list[i % list.length], { options, stage } = memory.question(word);
    if (options.length !== 4 || !options.includes(word) || new Set(options.map(meaningOf)).size !== 4 || new Set(options.map((o) => o.ja)).size !== 4) problems.push(`${word.id}: bad choices`);
    const quiet = memory.question(word, false); // listening turned off in the settings
    if (quiet.prompt === "listen" || quiet.stage === 3 || quiet.options.length !== 4) problems.push(`${word.id}: asks to listen when that is turned off`);
    seenAt[word.level] ??= battle;
    memory.answer(word, Math.random() < 0.8, stage);
  }
}
console.log(`${words.length} words and letters; at most ${most} new in one battle`);
for (const level of levels) console.log(`level ${level}: starts in battle ${seenAt[level]}`);
console.log(`every one learned for good once by battle ${battle}`);
console.log(problems.length ? [...new Set(problems)].join("\n") : "no problems");
process.exitCode = problems.length ? 1 : 0;
