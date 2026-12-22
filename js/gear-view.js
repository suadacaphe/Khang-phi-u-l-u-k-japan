// How gear looks in the bag and at Chú Đe's: framed pictures, a grid with pages, and what a thing does.
import { button, element, iconOf } from "./element.js";
import { strings } from "./strings.js";

const PER_PAGE = 12; // things on one page

export function createGearView({ config: { elements, matchups }, gearData: { slots, grades }, gear }) {
  const elementName = (id) => elements[id].name;
  const nameOf = (item) => gear.name(item, elementName(item.element));

  /** A friend's face (its portrait). */
  function faceOf(friend, look) {
    const face = element("img", look);
    face.src = `assets/portraits/${friend}-happy.png`;
    return face;
  }

  /** A picture in a frame with the colour of its grade. */
  function framed(item) {
    const picture = element("span", `item grade-${item.grade}`);
    picture.style.setProperty("--color", grades[item.grade].color);
    picture.append(iconOf(gear.icon(item)));
    return picture;
  }

  /** Name, grade, what it gives, and what its element is good for. */
  /** effect = the line about what it gives (default: what it gives Khang). */
  function describe(item, effect = strings.effect[item.slot](gear.effect(item))) {
    const text = element("div"), grade = grades[item.grade], own = item.element, title = element("div", "name", nameOf(item));
    const names = (test) => Object.keys(elements).filter(test).map(elementName).join(", ");
    const strong = names((id) => matchups[own][id] > 1), weak = names((id) => matchups[id][own] > 1);
    title.style.color = grade.color;
    text.append(title, element("p", "", `${grade.name} · ${effect}`), element("p", "small", (item.slot === "staff" ? strings.attackNote : strings.armorNote)(strong, weak)));
    return text;
  }

  /**
   * A title and a grid. stacks = [{ item, count }]; sheet = the page; turn(page) and choose(item) when tapped.
   * empty = the text when there is nothing; off(item) = cannot be chosen; note(item) = a line under the picture.
   */
  function things({ title, stacks, sheet, turn, choose, chosen, empty, off = () => false, note }) {
    const top = element("div", "top"), grid = element("div", "things"), pages = Math.max(1, Math.ceil(stacks.length / PER_PAGE)), page = Math.min(sheet, pages - 1);
    top.append(element("div", "name", title));
    if (pages > 1) {
      top.append(button("turn", [strings.previous], () => turn((page + pages - 1) % pages)), element("b", "", `${page + 1}/${pages}`), button("turn", [strings.next], () => turn((page + 1) % pages)));
    }
    for (const { item, count } of stacks.slice(page * PER_PAGE, (page + 1) * PER_PAGE)) {
      const tile = button(`tile ${item.id === chosen?.id ? "chosen" : ""}`, [framed(item)], () => choose(item));
      tile.dataset.value = item.id;
      tile.ariaLabel = nameOf(item);
      tile.disabled = off(item);
      if (count > 1) tile.append(element("b", "plus", `×${count}`));
      if (gear.isWorn(item)) tile.append(element("b", "worn", "✓"));
      else if (gear.lentTo(item)) tile.append(faceOf(gear.lentTo(item), "lent"));
      if (note) tile.append(element("b", "price", note(item)));
      grid.append(tile);
    }
    if (!stacks.length) grid.append(element("p", "empty", empty));
    return [top, grid];
  }

  return { framed, faceOf, describe, things, nameOf, elementName, pageOf: (place) => Math.max(0, Math.floor(place / PER_PAGE)) };
}
