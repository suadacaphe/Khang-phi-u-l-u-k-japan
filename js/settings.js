// The wheel button: sound on or off, questions to listen to on or off, the saved game as a file (to keep it safe or take it to another iPad), and Bố's word notebook.
// The game still saves itself; the file is a copy of the last save.
import { exportGame, keepImported, readImported } from "./save.js";
import { drawNotebook } from "./notebook-view.js";
import { strings } from "./strings.js";

const element = (tag, className, text) => Object.assign(document.createElement(tag), { className, textContent: text ?? "" });
const press = (button, act) => button.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); act(); });

/** button = the wheel; root = the box it opens; sound from sound.js. setGame(game, wordReport, markKnown) once the game runs: it waits while the box is open. */
export function createSettings({ button, root, sound }) {
  let game = null, wordReport = null, markKnown = null, chosen = null; // chosen = the game from a file, waiting for the second tap
  const title = element("div", "title", strings.settings);
  const soundButton = element("button", "panel wood");
  const listeningButton = element("button", "panel wood");
  const saveButton = element("button", "panel wood", strings.saveToFile);
  const openButton = element("button", "panel wood", strings.openFile);
  const closeButton = element("button", "panel wood", strings.close);
  const notebookButton = element("button", "panel wood", strings.notebook);
  const note = element("p", "note");
  // An iPad opens the file chooser only when the finger touches the file field itself (a field opened by code does
  // nothing), so a see-through file field lies over the button until a file is chosen.
  const picker = Object.assign(document.createElement("input"), { type: "file", accept: ".json,application/json,text/plain", className: "picker" });
  const openBox = element("div", "open-box");
  openBox.append(openButton, picker);
  const credit = element("p", "credit", strings.voiceCredit); // the voice may be used only with its name shown
  const front = [title, soundButton, listeningButton, saveButton, openBox, notebookButton, note, closeButton, credit];
  root.replaceChildren(...front);

  const showSound = () => { soundButton.textContent = sound.isOn() ? strings.soundIsOn : strings.soundIsOff; };
  const showListening = () => { listeningButton.textContent = sound.isListening() ? strings.listeningIsOn : strings.listeningIsOff; };
  const say = (text) => { note.textContent = text; };
  const showOpen = () => { openButton.textContent = chosen ? strings.openSure(chosen.adventure.level) : strings.openFile; picker.hidden = !!chosen; };
  function open() {
    root.classList.remove("wide"); root.replaceChildren(...front);
    chosen = null; say(""); showSound(); showListening();
    showOpen();
    root.hidden = false;
    if (game && !game.isPaused) game.pause();
  }
  function close() {
    root.hidden = true;
    if (game?.isPaused) game.resume();
  }

  function saveToFile() {
    const saved = exportGame();
    if (!saved) return say(strings.nothingSaved);
    const day = new Date(), two = (n) => String(n).padStart(2, "0");
    const name = `khang-${day.getFullYear()}-${two(day.getMonth() + 1)}-${two(day.getDate())}-${strings.levelInFile}${saved.level}.json`;
    const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([saved.text], { type: "application/json" })), download: name });
    document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    say(strings.savedToFile(name));
  }

  function openFile() {
    if (!chosen) return; // the file field over the button takes the tap
    if (!keepImported(chosen)) return say(strings.cannotKeep);
    location.reload(); // starts again with the game from the file
  }
  picker.addEventListener("change", async () => {
    const file = picker.files[0];
    picker.value = "";
    if (!file) return;
    chosen = readImported(await file.text());
    showOpen();
    say(chosen ? strings.openWarning : strings.notASave);
  });

  press(button, () => (root.hidden ? open() : close()));
  press(soundButton, () => { sound.toggle(); showSound(); });
  press(listeningButton, () => { sound.toggleListening(); showListening(); say(sound.isListening() ? "" : strings.noListening); });
  press(saveButton, saveToFile);
  press(openButton, openFile);
  press(closeButton, close);
  press(notebookButton, () => showNotebook());
  picker.addEventListener("pointerdown", (e) => e.stopPropagation()); // no preventDefault: the iPad must see this tap
  root.addEventListener("pointerdown", (e) => e.stopPropagation());
  button.ariaLabel = strings.settings;
  button.hidden = false;
  /** Bố's notebook (notebook-view.js): a word marked known is saved at once, and the list keeps its place. */
  function showNotebook() {
    if (!wordReport) return;
    const onKnown = (id, yes) => {
      const scroll = root.querySelector(".notebook")?.scrollTop ?? 0;
      markKnown?.(id, yes);
      showNotebook();
      root.querySelector(".notebook").scrollTop = scroll;
    };
    const back = element("button", "panel wood", strings.back);
    press(back, open);
    root.classList.add("wide");
    root.replaceChildren(element("div", "title", strings.notebook), drawNotebook(wordReport(), markKnown ? onKnown : null), back);
  }

  return { setGame: (running, report, mark) => { game = running; wordReport = report; markKnown = mark; } };
}
