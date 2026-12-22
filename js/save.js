// Keeps the game on this iPad (localStorage). Only this file knows the format.
const KEY = "khang-adventure-japan"; // not the English game's: both may be on one iPad
const VERSION = 1;

// When the format changes: raise VERSION and add a step here, from the old version to the next: { 1: (old) => ({ ...old, version: 2 }) }.
const upgrades = {};

/** A saved game from its text, brought up to this version; null when it is not one (or from the English game). */
function read(text) {
  try {
    let saved = JSON.parse(text);
    while (saved && upgrades[saved.version]) saved = upgrades[saved.version](saved);
    const whole = saved?.game === KEY && saved.version === VERSION && saved.adventure?.level >= 1 && Array.isArray(saved.story?.flags);
    return whole ? saved : null;
  } catch { return null; }
}

/** Returns the saved game, or null when there is none (or it cannot be read). */
export function loadGame() {
  try { return read(localStorage.getItem(KEY)); } catch { return null; }
}

/** The last save as the text of a file (the game saves itself; this is a copy to keep elsewhere). null when there is none. */
export function exportGame() {
  const saved = loadGame();
  return saved && { text: JSON.stringify(saved), level: saved.adventure.level };
}

/** Reads a file made by exportGame. Returns the game (to be kept with keepImported), or null when it is not one. */
export const readImported = read;

let replaced = false; // a game from a file waits for the page to start again: the game left on screen must not save over it

/** Puts a game read from a file in place of the one on this iPad. */
export function keepImported(saved) {
  try { localStorage.setItem(KEY, JSON.stringify(saved)); replaced = true; return true; } catch { return false; }
}

/** Bố's notebook page on Khang's iPad: puts its list of words Khang knows into the game kept here, nothing else. */
export function keepKnownWords(known, listed) {
  const saved = loadGame();
  if (!saved) return false;
  Object.assign(saved.adventure.words, { known: [...known], listed: [...listed] });
  try { localStorage.setItem(KEY, JSON.stringify(saved)); return true; } catch { return false; }
}

/** game = { zone, at, rest, lanterns, adventure, story }. Returns false when the browser refuses (private window, full). */
export function saveGame(game) {
  if (replaced) return false;
  try { localStorage.setItem(KEY, JSON.stringify({ game: KEY, version: VERSION, ...game })); return true; } catch { return false; }
}
