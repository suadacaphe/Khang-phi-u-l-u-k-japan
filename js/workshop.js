// The town shops: Chú Đe's forge (forge, shop, selling, another element), Chị Lọ's potions, Ông Khắc's engraving for word badges.
import { button, element, iconOf } from "./element.js";
import { clipOf, drawPrompt, drawWord, optionText } from "./word-view.js";
import { strings } from "./strings.js";

const LETTERS = ["A", "B", "X", "Y"];
/** Who keeps each shop (a scene "opens" it): its pages and the face beside them. */
const PLACES = {
  workshop: { tabs: ["forge", "buy", "sell", "stone"], face: "smith-neutral" },
  "potion-shop": { tabs: ["potions"], face: "potion-maker-neutral" },
  "badge-shop": { tabs: ["engrave"], face: "engraver-neutral" },
};
const wait = (seconds) => new Promise((done) => setTimeout(done, seconds * 1000));

export function createWorkshop({ root, config, gearData, tradeData, adventure, view, sound }) {
  const { gear, trade } = adventure, { slots, grades } = gearData, { potions, stone, coin, forge, engrave } = tradeData;
  let place = "workshop", tab = "forge", slot = "staff", sheet = 0, news = "";
  let grade = 0; // engraving: which of the grades he wants
  let main = null, other = null; // the two things on the anvil
  let chosen = null, sure = false, target = null; // sell, stone, buy: what he looks at; asked twice; the new element
  let close = null, busy = false, onDeal = null, keys = {};

  window.addEventListener("keydown", (e) => {
    if (!close || e.repeat) return;
    const letter = keys[e.code.replace("Key", "")];
    if (letter || e.code === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); if (letter) letter(); else if (!busy) close(); }
  });

  const forget = () => { main = other = chosen = target = null; sure = false; news = ""; sheet = 0; };
  const act = (change) => () => { if (busy) return; sound.play("tap"); news = ""; change(); draw(); };
  /** Something was paid or made: kept at once. */
  function deal(text, sounds) { news = text; sure = false; sound.play(sounds); onDeal(); draw(); }
  const priced = (text, price) => [text, iconOf(coin), String(price)];
  const payButton = (text, price, action) => { const node = button("wear pay", priced(text, price), () => { if (!busy) action(); }); node.disabled = price > trade.state.gold; return node; };

  function draw() {
    const tabs = element("div", "tabs"), page = element("div", `panel page ${tab}`), body = element("div", "main"), purse = element("div", "panel purse");
    for (const id of PLACES[place].tabs) tabs.append(Object.assign(button(id === tab ? "chosen" : "", [strings.workshopTabs[id]], act(() => { forget(); tab = id; })), { id: `tab-${id}` }));
    if (tab === "engrave") purse.append(strings.badgesHave(adventure.memory.state.badges));
    else purse.append(iconOf(coin), String(trade.state.gold));
    tabs.append(purse, button("close", [strings.close], () => { if (!busy) { sound.play("tap"); close(); } }));
    body.append(...{ forge: drawForge, buy: drawShop, sell: drawSell, stone: drawStone, potions: drawPotions, engrave: drawEngrave }[tab]());
    page.append(drawSide(), body);
    root.replaceChildren(tabs, page);
  }

  function drawSide() {
    const side = element("div", "side"), face = element("img", "face");
    face.src = `assets/portraits/${PLACES[place].face}.png`;
    side.append(face, element("p", "says", news || strings.smithSays[tab](trade.state.winsLeft)));
    if (tab === "buy" || tab === "potions") return side;
    for (const [id, { name }] of Object.entries(slots)) {
      const row = button(`slot ${id === slot ? "chosen" : ""}`, [name], act(() => { forget(); slot = id; }));
      row.dataset.value = id;
      if (tab === "forge" && trade.canForge(id)) row.append(element("b", "badge", "!"));
      side.append(row);
    }
    return side;
  }

  const turn = (page) => act(() => { sheet = page; })();
  const choose = (item) => act(() => { chosen = item; sure = false; target = null; })();

  // ---- The forge ----

  function drawForge() {
    const partners = main && trade.partners(main);
    const list = view.things({
      title: main ? strings.forgeSecond : strings.forgeFirst,
      stacks: main ? gear.stacks(slot, (item) => partners.includes(item)) : gear.stacks(slot),
      sheet, turn, empty: main ? strings.noPartner : strings.nothingHere, chosen: other,
      off: main ? undefined : (item) => !trade.partners(item).length,
      choose: (item) => act(() => { if (main) other = item; else { main = item; sheet = 0; } })(),
    });
    return [...list, drawAnvil()];
  }

  function drawAnvil() {
    const box = element("div", "detail anvil"), row = element("div", "blend");
    const place = (item, back) => (item ? Object.assign(button("tile", [view.framed(item)], act(back)), { ariaLabel: strings.takeBack }) : element("span", "item"));
    const better = main && main.grade < grades.length - 1 ? { ...main, grade: main.grade + 1 } : null;
    row.append(place(main, () => { main = other = null; }), element("b", "", "+"), place(other, () => { other = null; }), element("b", "", "→"), better ? view.framed(better) : element("span", "item"));
    const text = element("div");
    if (better) {
      text.append(element("div", "name", grades[better.grade].name), element("p", "", strings.effect[better.slot](gear.effect(better))), element("p", "small", strings.chance(trade.chance(main))));
    } else text.append(element("p", "", main ? strings.bestGrade : strings.forgeHelp));
    box.append(row, text);
    if (main && other) box.append(payButton(strings.strike, trade.fee(main), strike));
    return box;
  }

  async function strike() {
    busy = true;
    sound.play("tap");
    const right = await ask();
    draw();
    root.querySelector(".blend").classList.add("struck");
    for (let blow = 0; blow < 3; blow++) { sound.play("hammer"); await wait(0.4); }
    const done = trade.strike(main, other, right);
    busy = false;
    const made = main;
    other = null;
    if (done) main = null; // a new start, with the better thing in the list
    sheet = 0;
    deal(done ? strings.forged(view.nameOf(made), grades[made.grade].name) : strings.forgeFailed(view.nameOf(made), forge.perFailure), done ? "level-up" : "forge-fail");
    if (done) root.querySelector(`.tile[data-value="${made.id}"]`)?.classList.add("new");
  }

  /** One word makes the fire hotter. Gives true when he knew it. */
  async function ask() {
    const word = adventure.memory.oneWord(), { prompt: shown, options, stage, fresh } = adventure.memory.question(word, sound.isListening());
    const heard = await Promise.race([sound.canSay(clipOf(word)), wait(config.readSeconds.voice).then(() => false)]), hear = () => sound.speak(clipOf(word));
    const body = root.querySelector(".main"), prompt = element("div", "prompt"), answers = element("div", "answers"), chance = strings.hotter(forge.word);
    if (fresh) {
      prompt.append(element("p", "small", strings.newWord[word.kind]), ...drawWord(word, true));
      body.replaceChildren(prompt);
      hear();
      await reading(config.readSeconds.tapAfter, config.readSeconds.teach);
    }
    prompt.replaceChildren(element("p", "small", chance), ...drawPrompt(word, shown, heard, hear));
    if (shown === "listen" && heard) hear();
    const picked = await new Promise((done) => {
      keys = {};
      answers.append(...options.map((option, i) => {
        const pick = () => done(option.id), node = button("", [element("b", `letter ${LETTERS[i]}`, LETTERS[i]), optionText(option, shown)], pick);
        node.dataset.value = option.id;
        keys[LETTERS[i]] = pick;
        return node;
      }));
      body.replaceChildren(prompt, answers);
    });
    keys = {};
    const right = picked === word.id;
    const learned = adventure.remember(word, right, stage);
    for (const node of answers.children) {
      node.disabled = true;
      node.classList.add(node.dataset.value === word.id ? "right" : node.dataset.value === picked ? "wrong" : "faded");
    }
    prompt.replaceChildren(element("p", "small", right ? strings.fireHot : strings.fireSame), ...drawWord(word), ...(learned.mastered ? [element("p", "small", strings.mastered(word, learned))] : []));
    if (!right) sound.play("miss");
    sound.speak(word.id);
    await reading(config.readSeconds.tapAfter, right ? config.readSeconds.right : config.readSeconds.missed);
    return right;
  }

  /** Waits for `most` seconds; a tap goes on sooner, once `least` seconds have passed. */
  async function reading(least, most) {
    let tap;
    await wait(least);
    await Promise.race([wait(most - least), new Promise((done) => { tap = done; root.addEventListener("pointerdown", tap); keys = { A: done }; })]);
    root.removeEventListener("pointerdown", tap);
    keys = {};
  }

  // ---- The shop ----

  function drawShop() {
    const grid = element("div", "things"), { stock, potions: has } = trade.state;
    const tile = (value, picture, price, off) => {
      const node = button(`tile ${chosen === value ? "chosen" : ""}`, [picture], act(() => { chosen = value; }));
      node.disabled = off;
      const tag = element("b", "price");
      tag.append(...(off ? [strings.sold] : [iconOf(coin), String(price)]));
      node.append(tag);
      grid.append(node);
      return node;
    };
    stock.forEach((offer) => { tile(offer, view.framed(offer), trade.buyPrice(offer), offer.sold).dataset.value = offer.slot; });
    potionTiles(tile, has);
    const top = element("div", "top");
    top.append(element("div", "name", strings.shopTitle));
    return [top, grid, ...(chosen ? [potions[chosen] ? drawPotion(chosen) : drawOffer(chosen)] : [])];
  }

  function potionTiles(tile, has) {
    for (const id in potions) {
      const picture = element("span", "item");
      picture.append(iconOf(potions[id].picture));
      const node = tile(id, picture, potions[id].price, false);
      node.dataset.value = id;
      if (has[id]) node.append(element("b", "plus", `×${has[id]}`));
    }
  }

  /** Chị Lọ sells only potions. */
  function drawPotions() {
    const grid = element("div", "things"), top = element("div", "top");
    potionTiles((value, picture, price) => {
      const node = button(`tile ${chosen === value ? "chosen" : ""}`, [picture], act(() => { chosen = value; }));
      const tag = element("b", "price");
      tag.append(iconOf(coin), String(price));
      node.append(tag);
      grid.append(node);
      return node;
    }, trade.state.potions);
    top.append(element("div", "name", strings.potionTitle));
    return [top, grid, ...(chosen ? [drawPotion(chosen)] : [])];
  }

  // ---- Ông Khắc: a rare thing made to order, paid with word badges ----

  function drawEngrave() {
    const memory = adventure.memory, sets = Object.keys(gearData.sets), set = chosen ?? sets[0], own = target ?? "fire";
    const thing = { slot, set, element: own, grade: engrave.grades[grade] }, price = engrave.badges[grade];
    const top = element("div", "top"), grid = element("div", "things"), row = element("div", "elements"), levels = element("div", "elements");
    top.append(element("div", "name", strings.engraveTitle));
    for (const id of sets) {
      const node = button(`tile ${id === set ? "chosen" : ""}`, [view.framed({ ...thing, set: id })], act(() => { chosen = id; }));
      node.dataset.value = id;
      grid.append(node);
    }
    for (const id of Object.keys(config.elements)) {
      const node = button(`tile ${id === own ? "chosen" : ""}`, [iconOf(`skills/${id}`)], act(() => { target = id; }));
      node.dataset.value = id;
      node.ariaLabel = view.elementName(id);
      row.append(node);
    }
    engrave.grades.forEach((g, i) => levels.append(button(`wear ${i === grade ? "chosen" : ""}`, [grades[g].name], act(() => { grade = i; }))));
    const choices = element("div", "options"), box = element("div", "detail");
    choices.append(row, levels);
    const pay = button("wear pay", [strings.engrave, " · ", strings.badgesHave(price)], () => {
      if (busy || memory.state.badges < price) return;
      memory.state.badges -= price;
      const item = gear.add(thing);
      deal(strings.engraved(view.nameOf(item)), "coin");
    });
    pay.disabled = memory.state.badges < price;
    box.append(view.framed(thing), view.describe(thing), pay);
    return [top, grid, choices, box];
  }

  function drawOffer(offer) {
    const box = element("div", "detail");
    box.append(view.describe(offer));
    if (!offer.sold) {
      box.append(payButton(strings.buy, trade.buyPrice(offer), () => {
        const item = trade.buy(offer);
        if (item) { chosen = null; deal(strings.bought(view.nameOf(item)), "coin"); }
      }));
    }
    return box;
  }

  function drawPotion(id) {
    const box = element("div", "detail"), text = element("div"), { name, price } = potions[id];
    text.append(element("div", "name", name), element("p", "", strings.potion(potions[id])), element("p", "small", strings.potionNote));
    box.append(text);
    if (trade.state.potions[id] >= tradeData.most) box.append(element("b", "small", strings.bagFull));
    else box.append(payButton(strings.buy, price, () => { if (trade.buyPotion(id)) deal(strings.bought(name), "coin"); }));
    return box;
  }

  // ---- Selling ----

  function drawSell() {
    const spare = gear.spare(slot), list = view.things({ title: strings.sellTitle, stacks: gear.stacks(slot, (item) => spare.includes(item)), sheet, turn, choose, chosen, empty: strings.nothingSpare });
    if (!chosen) return list;
    const box = element("div", "detail"), item = chosen;
    box.append(view.describe(item), button("wear pay", priced(sure ? strings.sellSure : strings.sell, `+${trade.sellPrice(item)}`), () => {
      if (item.grade > 1 && !sure) { sound.play("tap"); sure = true; draw(); return; } // rare things: asked twice
      if (trade.sell(item)) { chosen = null; deal(strings.soldNow(view.nameOf(item)), "coin"); }
    }));
    return [...list, box];
  }

  // ---- Another element ----

  function drawStone() {
    const list = view.things({ title: strings.stoneTitle, stacks: gear.stacks(slot), sheet, turn, choose, chosen, empty: strings.nothingHere });
    list[0].prepend(iconOf(stone.picture));
    if (!chosen) return list;
    const box = element("div", "detail"), text = element("div"), row = element("div", "elements"), now = target ? { ...chosen, element: target } : chosen;
    for (const id of Object.keys(config.elements)) {
      const node = button(`tile ${id === now.element ? "chosen" : ""}`, [iconOf(`skills/${id}`)], act(() => { target = id === chosen.element ? null : id; }));
      node.dataset.value = id;
      node.ariaLabel = view.elementName(id);
      row.append(node);
    }
    text.append(row, element("p", "", view.nameOf(now)));
    box.append(view.framed(now), text);
    if (target) {
      box.append(payButton(strings.change, stone.price, () => {
        if (trade.changeElement(chosen, target)) { target = null; deal(strings.changed(view.nameOf(chosen)), "move"); }
      }));
    }
    return [...list, box];
  }

  return {
    /** Resolves when Khang leaves. onDealt = called after everything he pays, sells or makes. */
    /** shop = a key of PLACES. */
    open(onDealt, shop = "workshop") {
      return new Promise((done) => {
        onDeal = onDealt;
        forget();
        place = shop; grade = 0;
        tab = PLACES[place].tabs[0];
        slot = Object.keys(slots).find(trade.canForge) ?? "staff";
        close = () => { close = null; root.hidden = true; done(); };
        draw();
        root.hidden = false;
      });
    },
  };
}
