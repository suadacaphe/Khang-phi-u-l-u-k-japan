// What Khang owns and wears, and what monsters drop (data/gear.json). Rules only: no screen, no storage.

/** elements = the ids of all elements. */
export function createGear({ slots, sets, grades, bossGrade, sameElement, start, drops }, elements, random = Math.random) {
  let owned = []; // every thing he has: { id, slot, set, element, grade }
  const worn = {}; // slot -> id
  const lent = {}; // friend id -> id of the staff that friend holds
  let misses = 0; // wins since the last find
  let helped = false; // he has had staffs of two elements: no more sure finds

  const find = (id) => owned.find((item) => item.id === id);
  const wearing = (slot) => find(worn[slot]);
  const allWorn = () => Object.keys(slots).map(wearing).filter(Boolean);
  const any = (list) => list[Math.floor(random() * list.length)];
  const effect = ({ slot, grade }) => slots[slot].effect[grade];
  const staffElements = () => elements.filter((element) => owned.some((item) => item.slot === "staff" && item.element === element));

  const shown = (item) => (worn[item.slot] === item.id ? 2 : lentTo(item) ? 1 : 0); // which of equal things a stack shows
  const lentTo = (item) => Object.keys(lent).find((friend) => lent[friend] === item.id) ?? null;
  function wear(id) { const friend = lentTo(find(id)); if (friend) delete lent[friend]; worn[find(id).slot] = id; }

  /** Puts a thing in the bag; worn at once if he wears nothing there. */
  function add({ slot, set, element, grade }) {
    const item = { id: Math.max(0, ...owned.map((other) => other.id)) + 1, slot, set, element, grade };
    owned.push(item);
    helped ||= staffElements().length > 1;
    if (!wearing(slot)) wear(item.id);
    return item;
  }

  function anyGrade() {
    let left = random();
    return Math.max(0, grades.findIndex(({ chance }) => (left -= chance) < 0));
  }

  /** After a win: what the monster dropped, or null. */
  function drop(monster) {
    const own = Object.keys(sets).filter((id) => sets[id].from.includes(monster.id));
    const set = any(own.length ? own : Object.keys(sets)); // a monster no set names: any set
    const boss = monster.tier !== "normal", mine = staffElements();
    if (!helped) return add({ slot: "staff", set, element: any(elements.filter((element) => !mine.includes(element))), grade: boss ? bossGrade : 0 });
    if (!boss && random() >= drops.chance + drops.extraPerMiss * misses) { misses++; return null; }
    misses = 0;
    const element = random() < drops.ownElement ? monster.element : any(elements.filter((other) => other !== monster.element));
    return add({ slot: any(Object.keys(slots)), set, element, grade: boss ? bossGrade : anyGrade() });
  }

  start.forEach(add);

  return {
    all: (slot) => owned.filter((item) => item.slot === slot),
    /** Things of a slot that he does not wear. */
    spare: (slot) => owned.filter((item) => item.slot === slot && worn[slot] !== item.id && !lentTo(item)),
    remove(id) { owned = owned.filter((item) => item.id !== id); },
    /** Staffs held by friends: friendStaff(friend) = the thing or null; lend(friend, id) gives a staff he does not hold; takeBack(friend). */
    friendStaff: (friend) => (lent[friend] ? find(lent[friend]) ?? null : null),
    lend(friend, id) { if (find(id)?.slot === "staff" && worn.staff !== id) lent[friend] = id; },
    takeBack(friend) { delete lent[friend]; },
    lentTo,
    wearing, allWorn, staffElements, effect, wear, add, drop,
    takeOff(slot) { if (slot !== "staff") delete worn[slot]; }, // never without a weapon
    isWorn: (item) => worn[item.slot] === item.id,
    /** The things of a slot that pass the test, best first; equal ones together: [{ item, count }]. luck = from the forge, see trade.js. */
    stacks(slot, test = () => true) {
      const list = [];
      for (const item of owned.filter((one) => one.slot === slot && test(one))) {
        const same = list.find((stack) => ["set", "element", "grade", "luck"].every((key) => stack.item[key] === item[key]));
        if (!same) list.push({ item, count: 1 });
        else { same.count++; if (shown(item) > shown(same.item)) same.item = item; }
      }
      return list.sort((a, b) => b.item.grade - a.item.grade || elements.indexOf(a.item.element) - elements.indexOf(b.item.element));
    },
    /** What he wears, added up, for one slot: hat = mana, body = HP. */
    bonus: (slot) => (wearing(slot) ? effect(wearing(slot)) : 0),
    /** Extra share of damage for the moves of an element. */
    power(element) {
      const charm = wearing("charm");
      return effect(wearing("staff")) + (charm?.element === element ? effect(charm) : 0) + sameElement[allWorn().filter((item) => item.element === element).length];
    },
    /** Elements of the things that protect him. */
    armor: () => allWorn().filter((item) => item.slot !== "staff").map((item) => item.element),
    /** Picture name: "<set>-<element>", or of the set it borrows pictures from. */
    look: ({ set, element }) => `${sets[set].pictures ?? set}-${element}`,
    icon: (item) => `items/${item.slot}-${(sets[item.set].pictures ?? item.set)}-${item.element}`, // picture in assets/icons/
    name: ({ slot, set }, elementName) => `${slots[slot].name} ${sets[set].name} hệ ${elementName}`,
    toSave: () => ({ owned, worn, misses, helped, lent }),
    load(saved) {
      owned = saved.owned.filter((item) => slots[item.slot] && sets[item.set] && grades[item.grade] && elements.includes(item.element));
      for (const slot in worn) delete worn[slot];
      for (const id of Object.values(saved.worn)) if (find(id)) wear(id);
      for (const friend in lent) delete lent[friend];
      for (const [friend, id] of Object.entries(saved.lent ?? {})) if (find(id)?.slot === "staff" && worn.staff !== id) lent[friend] = id; // lent (2026-12-21) is missing in older saves: nobody holds a staff
      ({ misses } = saved);
      helped = Boolean(saved.helped) || staffElements().length > 1;
      if (!wearing("staff")) { const staff = owned.find((item) => item.slot === "staff"); if (staff) wear(staff.id); else start.forEach(add); }
    },
  };
}
