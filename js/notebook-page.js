// notebook.html: Bố reads the notebook on his own phone while Khang plays. No server: the words come from a save file
// (Khang's iPad: wheel button -> "Lưu ra file", sent over by AirDrop). On Khang's own iPad it shows the save kept there,
// and there Bố can mark words Khang knows (kept in that save). A file is only read: marks made from it could not reach the iPad.
import { drawNotebook } from "./notebook-view.js";
import { keepKnownWords, loadGame, readImported } from "./save.js";
import { strings } from "./strings.js";
import { createWordMemory } from "./word-memory.js";

const $ = (id) => document.getElementById(id);
const text = strings.notebookPage;
const readJson = (path) => fetch(path, { cache: "no-cache" }).then((r) => { if (!r.ok) throw new Error(path); return r.json(); });

async function start() {
  document.title = strings.notebook;
  $("title").textContent = strings.notebook;
  $("hint").textContent = text.hint;
  $("choose-label").textContent = text.choose;
  const status = $("status"), book = $("book");

  let words, rules, groups, knownByParent;
  try {
    const config = await readJson("data/config.json");
    const wordFile = await readJson(config.words.file);
    ({ words, knownByParent } = wordFile); rules = config.words; groups = wordFile.lookAlike;
  } catch { status.textContent = text.cannotLoad; return; }

  /** here = the save of this device: then words can be marked, and each mark is kept at once. */
  function show(saved, label, here = false) {
    const memory = createWordMemory({ words, rules, groups, knownByParent });
    memory.load(saved.adventure.words);
    status.textContent = here ? `${label} · ${text.markHere}` : `${label} · ${text.markOnIpad}`;
    const draw = () => book.replaceChildren(drawNotebook(memory.report(), here ? mark : null));
    function mark(id, yes) {
      memory.setKnown(id, yes);
      if (!keepKnownWords(memory.state.known, memory.state.listed)) status.textContent = text.cannotMark;
      const scroll = window.scrollY;
      draw();
      window.scrollTo(0, scroll);
    }
    draw();
  }

  const here = loadGame();
  if (here) show(here, text.thisDevice(here.adventure.level), true);
  else status.textContent = text.nothing;

  $("choose").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    e.target.value = ""; // the same file can be chosen again after a new AirDrop
    if (!file) return;
    status.textContent = text.loading;
    const saved = readImported(await file.text());
    if (!saved) { status.textContent = strings.notASave; return; }
    const when = new Date(file.lastModified).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" });
    show(saved, text.fromFile(file.name, when, saved.adventure.level));
  });
}

start();
