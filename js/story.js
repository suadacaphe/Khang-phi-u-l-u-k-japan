// Which scene plays when, what has happened so far, what he carries. Rules only: no screen, no storage.
// The story itself is data (story/act-*.json, joined by acts.js).

export function createStory(data) {
  const flags = new Set(), played = new Set(), items = [];
  const has = (flag) => flags.has(flag);
  const allowed = ({ flags: must = [], notFlags: never = [] }) => must.every(has) && !never.some(has);

  /** The first scene for this trigger, e.g. { type: "talk", who: "elder", zone: "brook-forest" }, or null. */
  function find(trigger) {
    return data.scenes.find((scene) => (scene.repeat || !played.has(scene.id)) && allowed(scene)
      && Object.entries(scene.trigger).every(([key, value]) => trigger[key] === value)) ?? null;
  }

  /** Call when the last line was read. Returns the ids of the things he got. */
  function finish(scene) {
    played.add(scene.id);
    for (const flag of scene.setFlags ?? []) flags.add(flag);
    for (const id of scene.takeItems ?? []) if (items.includes(id)) items.splice(items.indexOf(id), 1);
    const gained = (scene.giveItems ?? []).filter((id) => !items.includes(id));
    items.push(...gained);
    return gained;
  }

  function nameOf(id) {
    const { name, unknownName, nameFlag, laterName } = data.characters[id];
    if (laterName && has(laterName.flag)) return laterName.name;
    return nameFlag && !has(nameFlag) ? unknownName : name;
  }

  return {
    has, find, finish, nameOf, items,
    goal: () => data.goals.filter((goal) => goal.flags.every(has)).at(-1).text,
    isOpen: (exit) => exit.needs.every(has),
    /** Who walks with Khang, and fights beside him. */
    followers: () => Object.keys(data.characters).filter((id) => has(data.characters[id].follows)),
    toSave: () => ({ flags: [...flags], played: [...played], items: [...items] }),
    load(saved) {
      saved.flags.forEach((flag) => flags.add(flag));
      saved.played.forEach((id) => played.add(id));
      items.push(...saved.items.filter((id) => data.items[id]));
      // A scene may take things away that it did not take when the game was saved (the story changed since).
      for (const scene of data.scenes) if (played.has(scene.id)) for (const id of scene.takeItems ?? []) if (items.includes(id)) items.splice(items.indexOf(id), 1);
    },
  };
}
