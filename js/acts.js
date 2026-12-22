// All acts as one story: one world, the acts are only chapters. Rules only: no screen, no storage.
// A later act may name the flag it starts after ("after"): its goals count only once that flag is set.
// The same character in two acts: the later act adds to it (or changes it).

/** acts = the story files in order. Gives one story shaped like a single act file. */
export function joinActs(acts) {
  const [first] = acts;
  const story = { startZone: first.startZone, heroWeapon: first.heroWeapon, characters: {}, monsters: {}, items: {}, lanterns: {}, zones: [], goals: [], scenes: [] };
  for (const act of acts) {
    for (const [id, who] of Object.entries(act.characters)) story.characters[id] = { ...story.characters[id], ...who };
    Object.assign(story.monsters, act.monsters);
    Object.assign(story.items, act.items);
    Object.assign(story.lanterns, act.lanterns);
    story.zones.push(...act.zones);
    story.scenes.push(...act.scenes);
    story.goals.push(...act.goals.map((goal) => ({ ...goal, flags: [...(act.after ? [act.after] : []), ...goal.flags] })));
  }
  return story;
}
