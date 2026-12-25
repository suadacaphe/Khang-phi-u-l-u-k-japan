// How a letter or a word looks on the screen: as a question, as an answer, and when it is new.
import { button, element } from "./element.js";
import { meaningOf } from "./word-memory.js";
import { strings } from "./strings.js";

/** Japanese text: marked, so the browser takes Japanese letter shapes. */
export function japanese(tag, className, text) {
  const node = element(tag, className, text);
  node.lang = "ja";
  return node;
}

/** The recording to listen to: a letter alone is hard to hear, so its clip says か … かさ … か (tools/voice.py). */
export const clipOf = (word) => (word.kind === "kana" ? `${word.id}-listen` : word.id);

/** What an answer button says: the meaning (or sound) when he reads Japanese, else the Japanese. */
export const optionText = (option, prompt) => (prompt === "ja" ? element("span", "", meaningOf(option)) : japanese("span", option.ja.length > 5 ? "long" : "", option.ja));

/** The question. Without sound, or when listening is turned off meanwhile (.unheard in style.css), a "listen" question shows how it sounds in Latin letters. */
export function drawPrompt(word, prompt, heard, hear) {
  const title = element("p", "small", strings.callBy[prompt][word.kind]);
  if (prompt === "ja") return [title, japanese("p", word.ja.length > 6 ? "big ja long" : "big ja", word.ja)];
  if (prompt === "meaning") return [title, element("p", "big", meaningOf(word))];
  return heard ? [title, button("hear", [strings.hearAgain], hear), element("p", "big unheard", word.romaji)] : [title, element("p", "big", word.romaji)];
}

/** The answer: あ = a, or ねこ (neko) = con mèo, and an example. withNote adds the tip for a new one. */
export function drawWord(word, withNote = false) {
  const pair = element("p", "pair");
  pair.append(japanese("b", "", word.ja), word.kind === "kana" ? ` = ${word.romaji}` : ` (${word.romaji}) = ${word.vi}`);
  return [pair, ...(word.example ? [element("p", "example", word.example)] : []), ...(withNote && word.note ? [element("p", "example tip", word.note)] : [])];
}
