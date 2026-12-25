// Fits the game to the screen: always 768 high, and as wide as the screen allows (an iPad about 1024, a phone on its side up to 1704).
// Things of the page (HTML) lie on the stage, exactly over the game picture. Also the full screen button.
export const HEIGHT = 768, NARROW = 1024, WIDE = 1704;
const SMALL = 0.62; // smaller than this on the glass: bigger letters (style.css, .phone)

/** How wide the game is on this screen. */
export function gameWidth() {
  const { clientWidth, clientHeight } = document.getElementById("game");
  if (!clientHeight) return NARROW;
  return Math.max(NARROW, Math.min(WIDE, 2 * Math.round((HEIGHT * clientWidth) / clientHeight / 2)));
}

export function fitScreen(game, stage) {
  const lay = () => {
    const { left, top, width } = game.canvas.getBoundingClientRect(), wide = game.scale.width, size = width / wide;
    stage.style.width = `${wide}px`;
    stage.style.transform = `translate(${left}px, ${top}px) scale(${size})`;
    stage.classList.toggle("phone", size < SMALL);
  };
  const fit = () => {
    if (game.scale.width !== gameWidth()) game.scale.setGameSize(gameWidth(), HEIGHT);
    game.scale.refresh();
    lay();
  };
  game.scale.on("resize", lay);
  new ResizeObserver(fit).observe(document.getElementById("game"));
  fit();
}

/** The boxes in the middle of the screen (settings, start, flying) get smaller on a low screen; needed before the game runs too. */
export function fitBoxes() {
  const fit = () => document.documentElement.style.setProperty("--box", Math.min(1, window.innerHeight / 660));
  window.addEventListener("resize", fit);
  fit();
}

/** Shown on a touch screen in a browser that can do it, while the game is not full screen yet. */
export function offerFullScreen(button, label) {
  const root = document.documentElement, ask = root.requestFullscreen ?? root.webkitRequestFullscreen;
  const isFull = () => Boolean(document.fullscreenElement ?? document.webkitFullscreenElement) || ["fullscreen", "standalone"].some((mode) => matchMedia(`(display-mode: ${mode})`).matches);
  const show = () => { button.hidden = !ask || isFull() || !matchMedia("(pointer: coarse)").matches; };
  button.ariaLabel = label;
  button.addEventListener("pointerdown", (e) => e.stopPropagation());
  button.addEventListener("pointerup", async (e) => { // a browser allows it when the finger goes up, not down
    e.preventDefault();
    try {
      await ask.call(root, { navigationUI: "hide" });
      await screen.orientation?.lock?.("landscape");
    } catch { /* not allowed here: the game goes on as it is */ }
    show();
  });
  for (const type of ["fullscreenchange", "webkitfullscreenchange"]) document.addEventListener(type, show);
  show();
}
