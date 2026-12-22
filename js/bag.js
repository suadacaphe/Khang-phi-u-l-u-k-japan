// Khang's bag: what he wears, what he found, and the moves he learns with his points. Opened from the map, or in battle to change gear.
import { button, element, iconOf } from "./element.js";
import { meaningOf } from "./word-memory.js";
import { strings } from "./strings.js";

/** storyItems = () => [{ id, name }]; knows(flag) = the story has it. */
/** friends = () => [{ id, name, element }]: who follows him now. */
export function createBag({ root, config, gearData, tradeData, adventure, view, sound, heroName, storyItems, friends = () => [], knows = () => false }) {
  const { gear, trade } = adventure, { elements, moves, learning } = config, { slots, sameElement } = gearData;
  let tab = "gear", slot = "staff", chosen = null, sheet = 0; // what he looks at: slot, thing, page
  let friend = null; // the friend whose staff he looks at (instead of a slot of his own)
  let move = null, echo = null, news = "", close = null; // echo = the Tiếng Vọng he looks at (instead of a move)
  let inBattle = null, potion = null; // the battle's state (HP and mana right now); the potion he drinks there

  window.addEventListener("keydown", (e) => {
    if (close && !e.repeat && ["Escape", "KeyI"].includes(e.code)) { e.preventDefault(); e.stopImmediatePropagation(); close(); }
  });

  const act = (change) => () => { sound.play("tap"); news = ""; change(); draw(); };
  const { framed, elementName } = view;
  const look = (next) => { friend = null; slot = next; chosen = gear.wearing(slot) ?? null; sheet = view.pageOf(gear.stacks(slot).findIndex(({ item }) => gear.isWorn(item))); };

  function draw() {
    const tabs = element("div", "tabs");
    if (inBattle) tabs.append(element("div", "panel note", strings.battleBag));
    else for (const id of ["gear", "spells", ...(knows(config.echoes.flag) ? ["echoes"] : []), "book"]) {
      const choice = button(id === tab ? "chosen" : "", [strings.bagTabs[id]], act(() => { tab = id; }));
      if (id === "spells" && adventure.canImproveAny()) choice.append(element("b", "badge", adventure.points()));
      tabs.append(choice);
    }
    tabs.append(button("close", [inBattle ? strings.done : strings.close], () => { sound.play("tap"); close(); }));
    const page = element("div", `panel page ${tab}`);
    page.append(...(tab === "gear" ? [drawHero(), drawThings()] : tab === "book" ? drawBook() : tab === "echoes" ? drawEchoes() : drawMoves()));
    root.replaceChildren(tabs, page);
  }

  function drawHero() {
    const side = element("div", "side"), face = element("img", "face");
    face.src = "assets/portraits/hero-happy.png";
    side.append(face, element("div", "name", `${heroName} · ${strings.level(adventure.hero.level)}`), element("p", "stats", strings.heroStats(adventure.fullHp(), adventure.mostMana(), trade.state.gold)));
    for (const [id, { name }] of Object.entries(slots)) {
      const item = gear.wearing(id), text = element("span");
      text.append(element("small", "", name), item ? `${gearData.sets[item.set].name} · ${elementName(item.element)}` : strings.emptySlot);
      const row = button(`slot ${id === slot && !friend ? "chosen" : ""}`, [item ? framed(item) : element("span", "item"), text], act(() => look(id)));
      row.dataset.value = id;
      side.append(row);
    }
    const helpers = friends().filter((one) => one.element);
    if (helpers.length && !inBattle) {
      const row = element("div", "friends");
      for (const one of helpers) {
        const staff = gear.friendStaff(one.id), choice = button(`friend ${one.id === friend?.id ? "chosen" : ""}`, [view.faceOf(one.id, "face-small"), staff ? framed(staff) : element("span", "item")], act(() => lookFriend(one)));
        choice.dataset.value = one.id;
        choice.ariaLabel = one.name;
        row.append(choice);
      }
      side.append(element("small", "", strings.friendsTitle), row);
    }
    for (const id of Object.keys(elements)) {
      const share = sameElement[gear.allWorn().filter((item) => item.element === id).length];
      if (share) side.append(element("p", "small", strings.sameElement(elementName(id), share)));
    }
    return side;
  }

  /** He looks at the staffs a friend can hold: of its element, not the one in his own hand. */
  function lookFriend(one) {
    friend = one; slot = "staff";
    chosen = gear.friendStaff(one.id);
    sheet = view.pageOf(friendStaffs().findIndex(({ item }) => item.id === chosen?.id));
  }
  const friendStaffs = () => gear.stacks("staff", (item) => item.element === friend.element && !gear.isWorn(item));

  function drawFriend() {
    const main = element("div", "main"), elementOf = elementName(friend.element);
    main.append(...view.things({
      title: strings.friendStaffTitle(friend.name, elementOf), stacks: friendStaffs(), sheet, chosen, empty: strings.noFriendStaff(elementOf),
      turn: (page) => act(() => { sheet = page; })(), choose: (item) => act(() => { chosen = item; })(),
    }));
    if (chosen) {
      const detail = element("div", "detail"), holds = gear.lentTo(chosen) === friend.id, text = view.describe(chosen, strings.friendBoost(friend.name, Math.round(config.friends.staffBoost[chosen.grade] * 100)));
      detail.append(text, holds
        ? button("wear", [strings.friendTakeBack], act(() => gear.takeBack(friend.id)))
        : button("wear", [strings.giveTo(friend.name)], act(() => gear.lend(friend.id, chosen.id))));
      main.append(detail);
    }
    return main;
  }

  function drawThings() {
    if (friend) return drawFriend();
    const main = element("div", "main");
    main.append(...view.things({
      title: slots[slot].name, stacks: gear.stacks(slot), sheet, chosen, empty: strings.nothingHere,
      turn: (page) => act(() => { sheet = page; })(), choose: (item) => act(() => { chosen = item; })(),
    }));
    if (chosen) main.append(drawThing(chosen));
    const kept = element("div", "kept");
    for (const [id, count] of Object.entries(trade.state.potions)) if (count) kept.append(drawPotion(id, count));
    if (!inBattle) kept.append(...storyItems().map(({ id }) => iconOf(`items/${id}`)));
    if (kept.children.length) main.append(kept);
    return main;
  }

  /** On the map he drinks at once; in battle it ends his choice. */
  function drawPotion(id, count) {
    const { name, picture, heal = 0, mana = 0 } = tradeData.potions[id], now = inBattle || { heroHp: adventure.hero.hp, mana: adventure.hero.mana };
    const node = button("potion", [iconOf(picture), `${name} ×${count}`], inBattle ? () => { sound.play("tap"); potion = id; close(); } : () => { adventure.drink(id); sound.play("rest"); draw(); });
    node.dataset.value = id;
    node.disabled = !((heal && now.heroHp < adventure.fullHp()) || (mana && now.mana < adventure.mostMana()));
    return node;
  }

  function drawThing(item) {
    const detail = element("div", "detail"), isStaff = item.slot === "staff", on = gear.isWorn(item);
    detail.append(view.describe(item));
    const holder = gear.lentTo(item) && friends().find((one) => one.id === gear.lentTo(item));
    if (holder) detail.firstChild.append(element("p", "small", strings.heldBy(holder.name)));
    if (!on) detail.append(button("wear", [isStaff ? strings.hold : strings.wear], act(() => adventure.changeGear(() => gear.wear(item.id)))));
    else if (!isStaff) detail.append(button("wear", [strings.takeOff], act(() => adventure.changeGear(() => gear.takeOff(item.slot)))));
    return detail;
  }

  function drawMoves() {
    move ??= Object.keys(moves).find((id) => moves[id].element === gear.wearing("staff").element);
    const rows = Object.entries(elements).map(([id, { name }]) => {
      const row = element("div", "row"), label = element("div", "element");
      label.append(iconOf(`skills/${id}`), name);
      row.append(label, ...adventure.movesOf(id).map(drawMove));
      return row;
    });
    return [element("div", "name", strings.points(adventure.points())), element("p", "small", strings.pointsHint(learning.pointsPerLevel)), ...rows, drawMoveDetail()];
  }

  /** Tiếng Vọng: one tile for each pair of elements, then the one he looks at. */
  function drawEchoes() {
    echo ??= Object.keys(config.echoes.list)[0];
    const row = element("div", "echo-tiles");
    row.append(...Object.entries(config.echoes.list).map(([id, { name, elements: pair }]) => {
      const known = adventure.echoes.includes(id);
      const icons = element("span", "pair");
      icons.append(...pair.map((e) => iconOf(`skills/${e}`)));
      const tile = button(`tile ${id === echo ? "chosen" : ""} ${known ? "" : "unknown"}`, [icons, element("span", "", name)], act(() => { echo = id; }));
      tile.dataset.value = id;
      return tile;
    }));
    return [element("div", "name", `${strings.echoTitle} · ${strings.badges(adventure.memory.state.badges)}`), element("p", "small", strings.echoHint(config.echoes.cost)), row, drawEchoDetail()];
  }

  function drawEchoDetail() {
    const { name, text: about, elements: pair } = config.echoes.list[echo], box = element("div", "detail"), text = element("div");
    const known = adventure.echoes.includes(echo), cost = adventure.echoCost();
    text.append(element("div", "name", news || name), element("p", "", about), element("p", "small", pair.map(elementName).join(" + ")));
    box.append(iconOf(`skills/${pair[0]}`), text);
    if (known) box.append(element("b", "small", strings.echoKnown));
    else if (adventure.memory.state.badges >= cost) {
      box.append(button("wear improve", [strings.echoLearn(cost)], () => {
        if (!adventure.learnEcho(echo)) return;
        sound.play("level-up");
        news = strings.echoLearned(name);
        draw();
      }));
    } else box.append(element("b", "small", strings.echoNeed(cost)));
    return box;
  }

  /** The spell book: every word he learned for good, and his word badges. */
  function drawBook() {
    const { memory } = adventure, learned = memory.mastered(), { badges } = memory.state, need = config.words.badgesPerPoint;
    const head = element("div", "book-head");
    head.append(element("div", "name", strings.bookTitle(learned.length, memory.report().words.length)), element("p", "", strings.badges(badges)));
    const buy = button("wear improve", [strings.buyPoint(need)], () => {
      if (!memory.buyPoint()) return;
      sound.play("level-up");
      news = strings.pointBought;
      draw();
    });
    buy.disabled = badges < need;
    head.append(buy);
    const list = element("div", "book-words");
    list.append(...learned.map((w) => element("span", "book-word", `${w.ja} · ${meaningOf(w)}`)));
    return [head, element("p", "small", news || strings.bookHint), learned.length ? list : element("p", "", strings.bookEmpty)];
  }

  function drawMove(id) {
    const raised = adventure.ranks[id] - 1, learned = adventure.isLearned(id), text = element("span", "", moves[id].name);
    if (learned) text.append(element("b", "pips", "◆".repeat(raised) + "◇".repeat(learning.mostRaises - raised)));
    const tile = button(`tile ${id === move ? "chosen" : ""} ${learned ? "" : "unknown"} ${adventure.canImprove(id) ? "can" : ""}`, [iconOf(`moves/${id}`), text], act(() => { move = id; }));
    tile.dataset.value = id;
    return tile;
  }

  function drawMoveDetail() {
    const { name, text: about, mana, power, element: own } = moves[move], box = element("div", "detail"), text = element("div");
    const learned = adventure.isLearned(move), cost = adventure.costOf(move), line = adventure.movesOf(own);
    text.append(element("div", "name", news || name), element("p", "", about),
      element("p", "small", strings.moveNumbers(Math.round(adventure.damage() * power * adventure.power(move)), mana)));
    box.append(iconOf(`moves/${move}`), text);
    if (adventure.canImprove(move)) {
      box.append(button("wear improve", [(learned ? strings.raise : strings.learn)(cost)], () => {
        adventure.improve(move);
        sound.play("level-up");
        news = learned ? "" : strings.learned(name);
        draw();
      }));
    } else {
      box.append(element("b", "small", cost !== null ? strings.needPoints(cost) : learned ? strings.strongest : strings.learnFirst(moves[line.find((id) => !adventure.isLearned(id))].name)));
    }
    return box;
  }

  return {
    /** Resolves when Khang closes the bag: { changed: he wears other things now, potion: the one he drinks }. battle = its state, in battle: only gear and potions. */
    open({ battle = null } = {}) {
      return new Promise((done) => {
        const worn = () => gear.allWorn().map((item) => item.id).join(), before = worn();
        close = () => { close = null; root.hidden = true; done({ changed: worn() !== before, potion }); };
        inBattle = battle; potion = null;
        tab = !inBattle && adventure.canImproveAny() ? "spells" : "gear";
        look("staff"); move = null; echo = null; news = "";
        draw();
        root.hidden = false;
      });
    },
  };
}
