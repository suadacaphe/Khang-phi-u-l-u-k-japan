/** A new HTML element with a class and a text. */
export function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** A picture from assets/icons/, e.g. "skills/fire". */
export function iconOf(name) {
  const picture = element("img");
  picture.src = `assets/icons/${name}.png`;
  picture.alt = "";
  return picture;
}

/** A button that acts as soon as the finger is down. */
export function button(className, content, action) {
  const node = element("button", `panel wood ${className}`);
  node.append(...content);
  node.addEventListener("pointerdown", (e) => { e.preventDefault(); if (!node.disabled) action(); });
  return node;
}
