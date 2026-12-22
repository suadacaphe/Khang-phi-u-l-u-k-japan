// Where Khang wants to go: on-screen stick (put the thumb anywhere) or arrow keys / WASD.
const KEYS = {
  ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right",
  ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down",
};

export function createControls({ area, stick, radius, dead }) {
  const knob = stick.firstElementChild;
  const held = []; // directions of the keys held down, newest last
  let thumb = null; // { id, x, y } = where the thumb landed
  let stickDirection = null;
  let paused = false;

  const place = (x, y) => { stick.style.left = `${x}px`; stick.style.top = `${y}px`; };
  function rest() {
    thumb = null; stickDirection = null;
    knob.style.transform = ""; stick.classList.add("resting");
    place(110, window.innerHeight - 110);
  }

  area.addEventListener("pointerdown", (e) => {
    if (thumb || paused) return;
    thumb = { id: e.pointerId, x: e.clientX, y: e.clientY };
    area.setPointerCapture(e.pointerId);
    stick.hidden = false; stick.classList.remove("resting");
    place(e.clientX, e.clientY);
  });
  area.addEventListener("pointermove", (e) => {
    if (e.pointerId !== thumb?.id) return;
    const dx = e.clientX - thumb.x, dy = e.clientY - thumb.y, length = Math.hypot(dx, dy);
    const shown = Math.min(1, radius / (length || 1));
    knob.style.transform = `translate(${dx * shown}px, ${dy * shown}px)`;
    if (length < dead) { stickDirection = null; return; }
    // Near a diagonal, keep the direction he already has, so the picture does not flicker.
    const sideways = stickDirection === "left" || stickDirection === "right";
    const bias = stickDirection ? (sideways ? 1.3 : 1 / 1.3) : 1;
    stickDirection = Math.abs(dx) * bias > Math.abs(dy) ? (dx < 0 ? "left" : "right") : (dy < 0 ? "up" : "down");
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    area.addEventListener(type, (e) => { if (e.pointerId === thumb?.id) rest(); });
  }
  // Safari still zooms and scrolls on some gestures unless told not to. A file field must get its touch, or it does not open.
  for (const type of ["touchstart", "touchmove", "gesturestart", "dblclick", "contextmenu"]) {
    document.addEventListener(type, (e) => { if (e.target.type !== "file") e.preventDefault(); }, { passive: false });
  }

  const release = (direction) => { const i = held.indexOf(direction); if (i >= 0) held.splice(i, 1); };
  window.addEventListener("keydown", (e) => {
    const direction = KEYS[e.code];
    if (!direction) return;
    e.preventDefault();
    if (!e.repeat) { release(direction); held.push(direction); }
  });
  window.addEventListener("keyup", (e) => release(KEYS[e.code]));
  window.addEventListener("blur", () => { held.length = 0; rest(); });
  window.addEventListener("resize", () => { if (!thumb) rest(); });

  rest();
  stick.hidden = !window.matchMedia("(pointer: coarse)").matches; // on a Mac it only shows when used
  const touchScreen = window.matchMedia("(pointer: coarse)").matches;
  return {
    direction: () => (paused ? null : stickDirection ?? held[held.length - 1] ?? null),
    /** During a battle the stick goes away. */
    pause(on) { paused = on; held.length = 0; rest(); stick.hidden = on || !touchScreen; },
  };
}
