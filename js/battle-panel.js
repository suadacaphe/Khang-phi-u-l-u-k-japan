// The words and buttons of a battle (HTML over the canvas, so text stays sharp and easy to tap).
import { button as woodButton, element, iconOf } from "./element.js";
import { drawPrompt, drawWord, optionText } from "./word-view.js";
import { strings } from "./strings.js";

const LETTERS = ["A", "B", "X", "Y"];

export function createBattlePanel({ root, elements, moves, sound }) {
  const heroCard = createCard("hero-card"), monsterCard = createCard("monster-card");
  const message = element("div", "panel message");
  const choices = element("div", "choices");
  const result = element("div", "panel result");
  const mana = { bar: element("div", "bar mana"), fill: element("i") };
  mana.bar.append(mana.fill);
  heroCard.bar.after(mana.bar);
  root.replaceChildren(heroCard.node, monsterCard.node, message, choices, result);
  const ready = Object.fromEntries([...Object.keys(elements).map((id) => `skills/${id}`), ...Object.keys(moves).map((id) => `moves/${id}`)].map((name) => [name, iconOf(name)])); // loaded before the first battle
  let choose = null; // takes a value as if its button was tapped
  let keys = {}; // letter -> what it does now

  window.addEventListener("keydown", (e) => {
    if (root.hidden || e.repeat) return;
    const action = keys[e.code.replace(/Key|Digit/, "")] ?? (["Enter", "Space"].includes(e.code) ? keys.any : null);
    if (action) { e.preventDefault(); action(); }
  });

  function createCard(className) {
    const node = element("div", `panel card ${className}`);
    const title = element("div", "title"), bar = element("div", "bar"), fill = element("i"), small = element("div", "small");
    bar.append(fill); node.append(title, bar, small);
    return { node, title, bar, fill, small };
  }

  function setBar(card, hp, full) {
    card.fill.style.width = `${(100 * hp) / full}%`;
    card.fill.className = hp / full < 0.3 ? "low" : "";
  }

  function say(...lines) {
    message.replaceChildren(...lines.filter(Boolean).map((line) => (typeof line === "string" ? element("p", "", line) : line)));
  }

  /** Shows buttons and waits for one of them. items = [{ letter, value, content, off }]; off = cannot be chosen now. */
  function pick(items, className) {
    return new Promise((done) => {
      choose = (value) => { sound.play("tap"); keys = {}; for (const b of choices.querySelectorAll("button")) b.disabled = true; done(value); };
      choices.className = `choices ${className}`;
      keys = {};
      choices.replaceChildren(...items.map(({ letter, value, content, off = false }) => {
        const button = element("button", "panel wood");
        button.dataset.value = value;
        button.disabled = off;
        button.append(element("b", `letter ${letter}`, letter), ...content);
        button.addEventListener("pointerdown", (e) => { e.preventDefault(); if (!button.disabled) choose(value); });
        if (!off) keys[letter] = () => choose(value);
        return button;
      }));
    });
  }

  /** Two lines in a button. */
  function text(first, second) {
    const box = element("span", "", first);
    if (second) box.append(element("small", "", second));
    return box;
  }

  const icon = (name) => ready[name].cloneNode();

  return {
    open({ heroName, monster }) {
      heroCard.title.textContent = heroName;
      monsterCard.title.replaceChildren(icon(`skills/${monster.element}`), element("span", "", monster.name));
      choices.replaceChildren(); say(""); result.hidden = true; root.hidden = false;
    },
    close() { root.hidden = true; keys = {}; },
    say,
    /** mana = { now, most }. */
    setHero(hp, full, level, { now, most }) {
      setBar(heroCard, hp, full);
      mana.fill.style.width = `${(100 * now) / most}%`;
      heroCard.small.replaceChildren(strings.level(level), element("b", "mana-text", strings.mana(now, most)));
    },
    setMonster(hp, full, armorLayers) {
      setBar(monsterCard, hp, full);
      monsterCard.small.textContent = armorLayers ? `${strings.wordArmor} ${"◆".repeat(armorLayers)}` : "";
    },
    clearChoices: () => choices.replaceChildren(),

    /** Waits for a move, "gear" when he wants to change his gear, or "echo" for a Tiếng Vọng. moves = [{ id, name, mana, usable }] of the staff in his hand.
     *  echo = { now, need } when he knows a Tiếng Vọng for this staff, else null. */
    chooseMove(moves, echo = null) {
      say(strings.chooseMove);
      const picking = pick(moves.map(({ id, name, mana, usable }, i) => ({
        letter: LETTERS[i], value: id, off: !usable,
        content: [icon(`moves/${id}`), text(name, mana ? strings.manaCost(mana) : "")],
      })), "moves");
      const gear = woodButton("extra", [strings.changeGear], () => choose("gear"));
      gear.dataset.value = "gear";
      choices.append(gear);
      keys.C = () => choose("gear");
      if (echo) {
        const ready = echo.now >= echo.need, call = woodButton(`extra echo ${ready ? "ready" : ""}`, [strings.echoButton(echo.now, echo.need)], () => choose("echo"));
        call.dataset.value = "echo";
        call.disabled = !ready;
        choices.append(call);
        if (ready) keys.V = () => choose("echo");
      }
      return picking;
    },

    /** Waits for a Tiếng Vọng, or "back". echoes = [{ id, name, elements, known }]: the four that have the staff's element. */
    chooseEcho(echoes) {
      say(strings.chooseEcho);
      const picking = pick(echoes.map(({ id, name, elements: pair, known }, i) => ({
        letter: LETTERS[i], value: id, off: !known,
        content: [...pair.map((e) => icon(`skills/${e}`)), text(name, known ? "" : strings.echoUnknown)],
      })), "moves echoes");
      const back = woodButton("extra", [strings.back], () => choose("back"));
      back.dataset.value = "back";
      choices.append(back);
      keys.C = () => choose("back");
      return picking;
    },

    /** Shows a letter or word he never met, before the first question about it. */
    teach(word) {
      choices.replaceChildren();
      say(element("p", "small", strings.newWord[word.kind]), ...drawWord(word, true));
    },

    /** heard = the sound can be played; then a "listen" question has only a button to hear it again (hear). */
    ask({ word, prompt, options }, { heard, hear }) {
      say(...drawPrompt(word, prompt, heard, hear));
      return pick(options.map((option, i) => ({ letter: LETTERS[i], value: option.id, content: [optionText(option, prompt)] })), prompt === "ja" ? "words" : "words japanese");
    },

    /** Marks the right word (and his, if it was another one) and shows how it is used. */
    reveal(word, chosenId) {
      for (const button of choices.children) {
        if (button.dataset.value === word.id) button.classList.add("right");
        else button.classList.add(button.dataset.value === chosenId ? "wrong" : "faded");
      }
      say(...drawWord(word));
    },

    /** Waits for `most` seconds; a tap goes on sooner, once `least` seconds have passed. */
    pause(least, most) {
      return new Promise((done) => {
        const finish = () => { clearTimeout(end); root.removeEventListener("pointerdown", tap); keys = {}; done(); };
        const start = performance.now();
        const tap = () => { if (performance.now() - start >= least * 1000) finish(); };
        const end = setTimeout(finish, most * 1000);
        root.addEventListener("pointerdown", tap);
        keys = { any: tap, A: tap };
      });
    },

    /** buttons = [{ text, value }]; gives the value of the one he taps. find = { icon, color } shows what he found. */
    finish({ title, lines, buttons, find }) {
      return new Promise((done) => {
        choices.replaceChildren(); say("");
        const end = (value) => { sound.play("tap"); keys = {}; done(value); };
        const row = element("div", "buttons");
        row.append(...buttons.map(({ text, value }) => woodButton("", [text], () => end(value))));
        const picture = find && iconOf(find.icon);
        if (picture) { picture.className = "find"; picture.style.setProperty("--rarity", find.color); }
        result.replaceChildren(element("div", "result-title", title), ...(picture ? [picture] : []), ...lines.map(({ text, className }) => element("p", className, text)), row);
        result.hidden = false;
        const first = () => end(buttons[0].value);
        keys = { any: first, A: first };
      });
    },
  };
}
