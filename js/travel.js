// Flying between memory lanterns: the box that asks where to. director.js decides who may fly and does the flying.
import { strings } from "./strings.js";

const element = (tag, className, text) => Object.assign(document.createElement(tag), { className, textContent: text ?? "" });

/** root = the box. choose(places, here) gives the lantern spot chosen, or null to stay.
 *  places = [{ name, lanterns: [{ spot, name }] }], a zone each; here = the lantern he stands by. */
export function createTravel({ root, sound }) {
  return {
    choose(places, here) {
      return new Promise((done) => {
        const end = (spot) => (e) => { e.preventDefault(); e.stopPropagation(); root.hidden = true; if (spot) sound.play("tap"); done(spot); };
        const rows = places.flatMap(({ name, lanterns }) => [
          element("p", "zone", name),
          ...lanterns.map((lantern) => {
            const button = element("button", "panel wood", lantern.spot === here ? strings.flyHere(lantern.name) : lantern.name);
            if (lantern.spot === here) button.disabled = true;
            else button.addEventListener("pointerdown", end(lantern.spot));
            return button;
          }),
        ]);
        const stay = element("button", "panel wood stay", strings.flyStay);
        stay.addEventListener("pointerdown", end(null));
        root.replaceChildren(element("div", "title", strings.flyTitle), element("div", "list"), element("p", "hint", strings.flyHint), stay);
        root.querySelector(".list").replaceChildren(...rows);
        root.hidden = false;
      });
    },
  };
}
