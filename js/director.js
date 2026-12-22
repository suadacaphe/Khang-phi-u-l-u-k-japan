// Leads the game: map -> talking -> battle -> map, and saves along the way.
import { saveGame } from "./save.js";
import { strings } from "./strings.js";

const wait = (ms) => new Promise((done) => setTimeout(done, ms));

export function createDirector({ game, config, gearData, tradeData, data, bag, workshop, travel, story, adventure, tower, readJson, controls, hud, panel, spellCanvas, dialogue, sound, openZone, flashBox, zoneName, lanterns, onProblem }) {
  let map = null; // the MapScene, once it is ready
  let zone = null, look = null; // where he is, and how it looks and sounds there ("look" in data/maps/)
  let busy = true;
  const known = new Set(lanterns); // the memory lanterns he has stood by: he can fly to them
  const zoneOf = (spot) => data.zones.find((z) => z.restSpots.includes(spot));
  let floor = null; // in the tower: { info (tower.js floor), done, chestOpen, outside (the town place he left, for saving) }
  const today = () => new Date().toLocaleDateString("sv"); // 2026-12-19, his own day

  function setBusy(on) {
    busy = on;
    map.still = on;
    controls.pause(on);
    hud.setTalk(null);
  }

  /** Runs one thing at a time, with Khang standing still. */
  async function lead(action) {
    if (busy) return;
    setBusy(true);
    try { await action(); await map.dressHero(); } catch (problem) { onProblem(problem); return; }
    await wait(250); // so the tap that closed a box does not also start the next one
    map.roamers.calm();
    setBusy(false);
  }

  function save() {
    if (!map) return;
    const place = floor ? floor.outside : { zone: zone.id, at: map.heroAt, rest: map.lastRest.spot }; // inside the tower: saved at its door
    saveGame({ ...place, lanterns: [...known], adventure: adventure.toSave(), story: story.toSave(), tower: tower.toSave() });
  }

  async function playScene(trigger) {
    const scene = story.find(trigger);
    if (!scene) return;
    await dialogue.play(scene.lines);
    const gained = story.finish(scene);
    map.followStory();
    hud.setGoal(story.goal());
    if (gained.length) sound.play("item");
    for (const id of gained) hud.toast(strings.gotItem(data.items[id].name), `assets/icons/items/${id}.png`);
    if (!scene.battle) save(); // with a battle: saved after it
    if (scene.opens) { await workshop.open(save, scene.opens); save(); }
    if (scene.battle) await fight(adventure.monster(scene.battle));
    if (scene.goToZone) { const next = data.zones.find((z) => z.id === scene.goToZone); await goTo(next, next.restSpots[0]); }
  }

  /** met = the roaming monster on the map; none for a story monster. */
  async function fight(found, met = null) {
    const monster = floor ? found : adventure.toughen(found); // the tower has its own growth, floor by floor
    const twist = floor?.info.twist ?? {};
    const couldForge = adventure.trade.canForgeAny();
    map.scene.pause();
    sound.play("encounter");
    sound.music("battle");
    await flash(false);
    hud.show(false); zoneName.hidden = true;
    map.scene.setVisible(false); // stays paused behind the battle
    const friends = twist.alone ? [] : story.followers().map((id) => { const { overworld, element, attackLine } = data.characters[id]; return { id, sprite: overworld, element, attackLine, share: adventure.friendShare(id, element) }; });
    const outcome = await new Promise((onEnd) => {
      game.scene.start("battle", { monster, friends, echoCharge: twist.echoCharge, background: monster.background ?? look.background, adventure, config, gearData, tradeData, bag, panel, spellCanvas, sound, heroName: story.nameOf("hero"), onEnd, onProblem });
      flash(true);
    });
    await flash(false);
    await map.dressHero();
    game.scene.stop("battle");
    sound.music(look.music);
    if (floor && outcome !== "win") { await leaveTower(strings.towerLost); return; } // lost in the tower: out at its door, already rested
    map.scene.setVisible(true).resume();
    map.afterBattle(outcome, met);
    hud.show(true);
    await flash(true);
    save();
    if (floor) { if (map.roamers.allBeaten()) await clearFloor(floor.info.gold); }
    else if (outcome === "win") await playScene({ type: "battleWon", monster: monster.id });
    if (!couldForge && adventure.trade.canForgeAny()) hud.toast(strings.canForge);
  }

  function flash(out) {
    flashBox.hidden = true; void flashBox.offsetWidth; // starts the animation again
    flashBox.className = out ? "out" : ""; flashBox.hidden = false;
    return wait(out ? 350 : 550).then(() => { if (out) flashBox.hidden = true; });
  }

  async function leave(exit) {
    if (floor) return inTower(exit.spot);
    if (!story.isOpen(exit)) await dialogue.play([{ speaker: "hero", portraitMood: "worried", text: exit.locked }]);
    else {
      const next = data.zones.find((z) => z.id === exit.to);
      if (exit.to === "tower") await enterTower();
      else if (next.ready) await goTo(next);
      else await dialogue.play([{ text: strings.zoneNotReady(next.name) }]);
    }
  }

  /** To another zone, through its door; or, flying, to one of its lanterns. */
  async function goTo(next, lantern = null, from = zone.id) {
    await flash(false);
    hud.show(false);
    arrive(await openZone(next, lantern ? {} : { from }));
    if (lantern) map.jumpTo(lantern);
    save();
    await flash(true);
    await playScene({ type: "enterZone", zone: zone.id });
  }

  // ---- Tháp Thử Thách (rules in tower.js, numbers in data/tower.json) ----

  /** At the tower door: the floor to start from (1, or above a boss he beat), then up. */
  async function enterTower() {
    const starts = tower.starts();
    let number = starts[0];
    if (starts.length > 1) {
      const chosen = await travel.choose([{ name: strings.towerName, lanterns: starts.map((n) => ({ spot: String(n), name: strings.towerFloor(n) })) }], null);
      if (!chosen) return;
      number = Number(chosen);
    }
    const [x, y] = map.setup.map.spots[map.inside]; // saved below the door, out of its reach
    const outside = { zone: zone.id, at: { x, y: y + config.walking.exitReach + 30 }, rest: map.lastRest.spot };
    await climb(number, outside);
  }

  /** To a floor: its room, then what the notice board says. */
  async function climb(number, outside) {
    const info = tower.floor(number), band = data.zones.find((z) => z.id === info.band.zone);
    const { map: room, foes } = tower.room(info);
    room.look = (await readJson(`data/maps/${band.id}.json`)).look;
    const exits = ["down", "up", "board", ...(info.twist.treasure ? ["chest"] : [])].map((spot) => ({ spot, to: spot, needs: [] }));
    const here = { id: "tower", name: strings.towerFloor(number), people: [], guards: [], restSpots: [], monsters: [], exits };
    await flash(false);
    hud.show(false);
    floor = { info, done: false, chestOpen: false, outside };
    arrive(await openZone(here, { map: room, foes }));
    zoneName.textContent = `${strings.towerName} · ${strings.towerFloor(number)}`;
    save();
    await flash(true);
    await readBoard();
    if (info.twist.rest) { adventure.rest(); sound.play("rest"); hud.toast(strings.rested); await clearFloor(info.gold); }
  }

  const readBoard = () => dialogue.play([{ text: strings.towerBoard(floor.info.number, floor.info.twist.name, floor.info.twist.text) }]);

  /** Nobody left to beat (or the chest is open): gold, maybe a new lantern, and the stairs up. */
  async function clearFloor(gold) {
    floor.done = true;
    adventure.trade.earn(gold);
    const { newBest, lantern } = tower.cleared(floor.info.number, today());
    sound.play("item");
    hud.toast(strings.floorCleared(gold, newBest));
    if (lantern) await dialogue.play([{ speaker: "knight", portraitMood: "happy", text: strings.towerLantern(floor.info.number + 1) }]);
    save();
  }

  /** He walked onto something in the room. */
  async function inTower(spot) {
    const { info } = floor;
    if (spot === "down") return leaveTower(null);
    if (spot === "board") return readBoard();
    if (spot === "chest") {
      if (floor.chestOpen) return dialogue.play([{ text: strings.chestEmpty }]);
      floor.chestOpen = true;
      return clearFloor(info.gold * info.twist.treasure);
    }
    if (!floor.done) return dialogue.play([{ text: info.twist.treasure ? strings.towerOpenChest : strings.towerBeatFirst }]);
    const next = info.number + 1;
    if (tower.canEnter(next, today()) === "tired") return dialogue.play([{ speaker: "knight", portraitMood: "happy", text: strings.towerTired(tower.rules.dailyFloors) }]);
    await climb(next, floor.outside);
  }

  /** Down to the town, at the tower door. why = what to tell him (he lost), or null. */
  async function leaveTower(why) {
    const town = data.zones.find((z) => z.id === floor.outside.zone);
    floor = null;
    await goTo(town, null, "tower");
    if (why) await dialogue.play([{ speaker: "knight", portraitMood: "neutral", text: why }]);
  }

  /** From the lantern he stands by to another one he knows. */
  async function fly(here) {
    const places = data.zones.filter((z) => z.restSpots.some((spot) => known.has(spot))).map((z) => ({
      name: z.name, lanterns: z.restSpots.filter((spot) => known.has(spot)).map((spot) => ({ spot, name: data.lanterns[spot] ?? spot })),
    }));
    const spot = await travel.choose(places, here);
    if (!spot || spot === here) return;
    sound.play("rest");
    const next = zoneOf(spot);
    if (next.id !== zone.id) return goTo(next, spot);
    await flash(false);
    map.jumpTo(spot);
    save();
    await flash(true);
  }

  /** Khang stands in a zone: its music, its people, its goal. */
  function arrive(mapScene) {
    map = mapScene;
    ({ zone } = map.setup);
    ({ look } = map.setup.map);
    map.still = true;
    sound.music(look.music);
    hud.setGoal(story.goal());
    hud.show(true);
    zoneName.textContent = zone.name;
    zoneName.hidden = true; void zoneName.offsetWidth; // starts the animation again
    zoneName.hidden = false;
  }

  // Leaving the page or locking the iPad: keep everything up to now.
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") save(); });
  window.addEventListener("pagehide", save);

  return {
    save, // Bố's notebook saves a word he marks known
    async start(mapScene) {
      arrive(mapScene);
      setBusy(true);
      busy = false;
      await lead(() => playScene({ type: "enterZone", zone: zone.id }));
      if (adventure.canImproveAny()) setTimeout(() => hud.toast(strings.pointsWaiting), 3600);
    },
    openBag: () => lead(async () => { await bag.open(); save(); }),
    // What the map reports:
    onMeet: (met) => lead(() => fight(met.home, met)),
    onTouch: (spot) => lead(() => playScene({ type: "touch", spot, zone: zone.id })),
    onExit: (exit) => lead(() => leave(exit)),
    onNear: (person, lantern) => {
      if (busy) return;
      if (lantern && !known.has(lantern)) { known.add(lantern); save(); }
      if (person) hud.setTalk({ name: story.nameOf(person), go: () => lead(() => playScene({ type: "talk", who: person, zone: zone.id })) });
      else if (lantern && known.size > 1) hud.setTalk({ label: strings.flyButton, go: () => lead(() => fly(lantern)) });
      else hud.setTalk(null);
    },
    onRest: (spot) => { known.add(spot); save(); },
  };
}
