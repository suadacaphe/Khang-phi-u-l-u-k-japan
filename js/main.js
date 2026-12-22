// Starts the game: reads the data files, offers the saved game, opens the zone. director.js leads from there.
// Add ?fps to the address to see the speed, or ?debug to see also what blocks the way.
import { createAdventure } from "./adventure.js";
import { createBag } from "./bag.js";
import { createBattlePanel } from "./battle-panel.js";
import { BattleScene } from "./battle-scene.js";
import { createControls } from "./controls.js";
import { createDialogue } from "./dialogue.js";
import { createDirector } from "./director.js";
import { createGear } from "./gear.js";
import { createGearView } from "./gear-view.js";
import { createHud } from "./hud.js";
import { MapScene } from "./map-scene.js";
import { loadGame } from "./save.js";
import { joinActs } from "./acts.js";
import { createSettings } from "./settings.js";
import { createStory } from "./story.js";
import { createTravel } from "./travel.js";
import { createSound } from "./sound.js";
import { strings } from "./strings.js";
import { createTower } from "./tower.js";
import { createTrade } from "./trade.js";
import { createWorkshop } from "./workshop.js";

const $ = (id) => document.getElementById(id);
const asked = new URLSearchParams(location.search);
const debug = asked.has("debug"), showSpeed = debug || asked.has("fps");

async function readJson(file) {
  const answer = await fetch(file);
  if (!answer.ok) throw new Error(`${file}: ${answer.status}`);
  const data = await answer.json();
  return Object.fromEntries(Object.entries(data).filter(([key]) => !key.startsWith("_"))); // _note = for people
}

function showError(problem) {
  console.error(problem);
  $("notice").textContent = strings.loadFailed;
}

/** Go on, or start again (asked twice, so a slip of the finger loses nothing). */
function chooseGame(saved) {
  return new Promise((done) => {
    const [title, goOn, again] = $("welcome").children;
    title.textContent = strings.title;
    goOn.textContent = strings.continueGame(saved.adventure.level);
    again.textContent = strings.newGame;
    let sure = false;
    const end = (choice) => (e) => { e.preventDefault(); $("welcome").hidden = true; done(choice); };
    goOn.addEventListener("pointerdown", end(saved));
    again.addEventListener("pointerdown", (e) => {
      if (sure) return end(null)(e);
      sure = true; again.textContent = strings.newGameSure;
    });
    $("welcome").hidden = false;
  });
}

async function start() {
  $("notice").textContent = strings.loading;
  $("rotate").firstElementChild.textContent = strings.rotate;
  const [config, objectTypes, sounds, gearData, tradeData, towerRules] = await Promise.all(["data/config.json", "data/objects.json", "data/sounds.json", "data/gear.json", "data/trade.json", "data/tower.json"].map(readJson));
  const data = joinActs(await Promise.all(config.acts.map(readJson)));
  const sound = createSound(sounds);
  const settings = createSettings({ button: $("settings-button"), root: $("settings"), sound });
  let saved = loadGame();
  if (saved) { $("notice").textContent = ""; saved = await chooseGame(saved); $("notice").textContent = strings.loading; }

  const zone = data.zones.find((z) => z.id === (saved?.zone ?? data.startZone));
  const wordFile = await readJson(config.words.file);
  const { words } = wordFile;

  const story = createStory(data);
  const elements = Object.keys(config.elements), gear = createGear(gearData, elements);
  const adventure = createAdventure({ config, monsters: data.monsters, words, lookAlike: wordFile.lookAlike, knownByParent: wordFile.knownByParent, gear, trade: createTrade(tradeData, gearData, gear, elements) });
  const tower = createTower({ rules: towerRules, zones: data.zones, monsterOf: adventure.monster, elements });
  if (saved) { story.load(saved.story); adventure.load(saved.adventure); tower.load(saved.tower); }
  const controls = createControls({ area: $("touch"), stick: $("stick"), radius: config.walking.stickRadius, dead: config.walking.stickDead });
  const hud = createHud({ root: $("hud"), goalBox: $("goal"), talkButton: $("talk"), bagButton: $("bag-button"), toastBox: $("toast"), heroName: story.nameOf("hero"), adventure });
  const panel = createBattlePanel({ root: $("battle"), elements: config.elements, moves: config.moves, sound });
  const view = createGearView({ config, gearData, gear });
  const workshop = createWorkshop({ root: $("workshop"), config, gearData, tradeData, adventure, view, sound });
  const bag = createBag({
    root: $("bag"), config, gearData, tradeData, adventure, view, sound, heroName: story.nameOf("hero"),
    storyItems: () => story.items.map((id) => ({ id, name: data.items[id].name })),
    friends: () => story.followers().map((id) => ({ id, name: story.nameOf(id), element: data.characters[id].element })),
    knows: story.has,
  });
  const dialogue = createDialogue({ root: $("dialogue"), characters: data.characters, nameOf: story.nameOf, sound });

  // Canvas and camera: ART-CONTRACT.md section A.
  const game = new Phaser.Game({
    type: Phaser.AUTO, parent: "game", width: 1024, height: 768, backgroundColor: "#181615",
    pixelArt: true, antialias: false, roundPixels: true,
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    banner: false, audio: { noAudio: true }, scene: [],
  });
  const director = createDirector({
    game, config, gearData, tradeData, data, bag, workshop, story, adventure, tower, readJson, controls, hud, panel, spellCanvas: $("spells"), dialogue, sound, openZone,
    flashBox: $("flash"), zoneName: $("zone-name"), onProblem: showError,
    travel: createTravel({ root: $("travel"), sound }), lanterns: knownLanterns(data, saved),
  });

  $("bag-button").addEventListener("pointerdown", (e) => { e.preventDefault(); director.openBag(); });
  window.addEventListener("keydown", (e) => { if (e.code === "KeyI" && !e.repeat && !$("bag-button").hidden) director.openBag(); });

  /** Puts Khang in a zone; gives the map scene once it is drawn. place = { saved, from, foes }, see map-scene.js;
   *  place.map = a map made in the game (a tower floor) instead of a file. */
  async function openZone(zone, { map: made, ...place }) {
    const map = made ?? await readJson(`data/maps/${zone.id}.json`);
    const scene = await new Promise((onReady) => game.scene.start("map", {
      config, gearData, objectTypes, zone, map, characters: data.characters, controls, adventure, story, hud, sound, director, debug, onReady, onError: showError, ...place,
    }));
    if (showSpeed) Object.assign(window, { mapScene: scene, debugParts: { adventure, story, game, director, sound } }); // for tests in the browser console
    return scene;
  }

  settings.setGame(game, () => adventure.memory.report(), (id, yes) => { adventure.memory.setKnown(id, yes); director.save(); });
  game.scene.add("battle", BattleScene, false);
  game.scene.add("map", MapScene, false);
  await new Promise((done) => (game.isBooted ? done() : game.events.once(Phaser.Core.Events.READY, done)));
  const scene = await openZone(zone, { saved });
  fitStage(game);
  game.scale.on("resize", () => fitStage(game));
  window.addEventListener("resize", () => setTimeout(() => fitStage(game), 100));
  scene.events.on("update", hud.update);
  $("notice").textContent = "";
  $("game").className = "ready";
  if (showSpeed) showDebug(game);
  director.start(scene);
}

/** The memory lanterns he can fly to. A game saved before flying (2026-12-18): those of his zone and the zones before it. */
function knownLanterns(data, saved) {
  if (!saved) return [];
  if (saved.lanterns) return saved.lanterns;
  const reached = data.zones.findIndex((z) => z.id === saved.zone);
  return data.zones.slice(0, reached + 1).flatMap((z) => z.restSpots);
}

/** Lays the HTML stage exactly over the game picture. */
function fitStage(game) {
  const { left, top, width } = game.canvas.getBoundingClientRect();
  $("stage").style.transform = `translate(${left}px, ${top}px) scale(${width / 1024})`;
}

function showDebug(game) {
  $("debug").hidden = false;
  let slowest = Infinity;
  setTimeout(() => setInterval(() => {
    const fps = game.loop.actualFps;
    slowest = Math.min(slowest, fps);
    const { x, y } = window.mapScene.heroAt;
    $("debug").textContent = `fps ${fps.toFixed(0)}  min ${slowest.toFixed(0)}  x ${x.toFixed(0)}  y ${y.toFixed(0)}`;
  }, 500), 3000);
}

window.addEventListener("error", (e) => showError(e.error ?? e.message));
start().catch(showError);
