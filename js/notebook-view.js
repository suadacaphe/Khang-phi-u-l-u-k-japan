// Bố's notebook: how many words Khang learned, each day's answers, and every word he met.
// Drawn in the game (settings.js) and on its own page (notebook.html).
import { strings } from "./strings.js";
import { meaningOf } from "./word-memory.js";

const element = (tag, className, text) => Object.assign(document.createElement(tag), { className, textContent: text ?? "" });
const sum = (list) => list.reduce((a, b) => a + b, 0);

/** report = wordMemory.report(). Returns the notebook as one element. onKnown(id, yes) = Bố marks a word Khang knows
 * (in the game only): then every word is listed, each with its mark button. */
export function drawNotebook({ battle, badges, pack, words, days }, onKnown = null) {
  const book = strings.book;
  const mastered = words.filter((w) => w.mastered).length, seen = words.filter((w) => w.seen).length;
  const lastDays = Object.keys(days).sort().reverse().slice(0, 7).map((day) => {
    const { asked, right } = days[day];
    return element("p", "", book.day(day, asked, Math.round((right / asked) * 100)));
  });
  const table = element("table", "words");
  const head = element("tr");
  head.append(...[...(onKnown ? [book.knownColumn] : []), ...book.columns].map((name) => element("th", "", name)));
  table.append(head);
  // the pack first, then words met, words not met yet, learned words, and words Bố marked known last
  const order = (w) => (w.known ? 4 : w.inPack ? 0 : w.mastered ? 3 : w.seen ? 1 : 2);
  const listed = words.filter((one) => onKnown || one.seen).sort((a, b) => order(a) - order(b) || sum(b.wrong) - sum(a.wrong) || a.level - b.level);
  for (const w of listed) {
    const row = element("tr", w.known ? "known" : w.mastered ? "done" : w.inPack ? "pack" : "");
    const state = w.known ? book.knownState : w.mastered ? book.learned : w.seen ? book.stage(w.stage) : book.unseen;
    row.append(element("td", "", `${w.word.ja} · ${meaningOf(w.word)}`), element("td", "", String(w.level)), element("td", "", state),
      element("td", "", w.right.join(" / ")), element("td", "", w.wrong.join(" / ")));
    if (onKnown) {
      const mark = element("button", "mark", w.known ? book.unmark : book.mark);
      mark.addEventListener("pointerdown", (e) => { e.preventDefault(); onKnown(w.word.id, !w.known); });
      const cell = element("td");
      cell.append(mark);
      row.prepend(cell); // first, so a phone shows it without scrolling sideways
    }
    table.append(row);
  }
  const list = element("div", "notebook");
  list.append(element("p", "", book.summary(battle, mastered, seen - mastered, words.length - seen, badges)),
    element("p", "", pack.size ? book.pack(pack.size, words.filter((w) => w.inPack).map((w) => w.word.ja).join(", ")) : book.noPack), element("p", "small", book.stages),
    element("div", "name", book.days), ...(lastDays.length ? lastDays : [element("p", "", book.noDays)]), element("div", "name", onKnown ? book.allWords : book.words), ...(onKnown ? [element("p", "small", book.markHint)] : []), table);
  return list;
}
