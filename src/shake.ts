// Feels the screen being shaken: the phone itself, or the browser window dragged about on a desktop.
// `push` gets the change in speed (px per second) of anything loose inside. Like marbles in a box,
// they stay behind when the box moves, so it points the other way.
// `lean` gets which way is down on the screen when the phone is tilted or turned over: 0, 1 is upright.

const FORCE = 430; // px per second² for every m/s² of the phone. About 2.5 times real, so a small shake is enough
const SHAKE = 8; // m/s². Walking or tapping stays below this
const FLAT = 1.5; // m/s². Lying flatter than this, down stays where it was
const STEEP = 6; // m/s². Tilted further than this (about 38°), things fall at full speed
const LEVEL = 0.2; // nobody holds a phone perfectly straight, so a slight slant (about 11°) doesn't count
const JUMP = 400; // px in one frame: the window was snapped somewhere, not dragged

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

// iPhones and iPads measure in the opposite direction. This property is only theirs. Asking for
// permission isn't: Chrome has that too.
const sign = CSS.supports("-webkit-touch-callout", "none") ? -1 : 1;
const askPermission = (globalThis.DeviceMotionEvent as { requestPermission?: () => Promise<string> })?.requestPermission;

type Send = (x: number, y: number) => void;

export function shake(push: Send, lean: Send) {
  let box = { x: 0, y: 0, width: 0, height: 0 };
  let [vx, vy, frame, lastFrame, lastMotion] = [0, 0, 0, 0, 0];
  let gravity: { x: number; y: number }; // as the sensor feels it
  let asked = false;

  // The sensor doesn't turn with the screen. Its y points up, and the screen's points down.
  function onScreen(x: number, y: number) {
    const turn = ((screen.orientation?.angle ?? 0) * Math.PI) / 180;
    return [sign * (x * Math.cos(turn) - y * Math.sin(turn)), -sign * (x * Math.sin(turn) + y * Math.cos(turn))];
  }

  function phoneMoved({ acceleration, accelerationIncludingGravity: total, timeStamp }: DeviceMotionEvent) {
    if (typeof total?.x !== "number" || typeof total.y !== "number") return;
    const dt = clamp((timeStamp - lastMotion) / 1000, 0, 0.05);
    lastMotion = timeStamp;

    // Some phones can't tell a shake from gravity. There, gravity is whatever stays the same.
    const known = typeof acceleration?.x === "number" && typeof acceleration.y === "number";
    const now = known ? { x: total.x - acceleration.x, y: total.y - acceleration.y } : total;
    gravity ??= { x: now.x, y: now.y };
    const blend = 1 - Math.exp(-dt / (known ? 0.08 : 0.4));
    gravity.x += (now.x - gravity.x) * blend;
    gravity.y += (now.y - gravity.y) * blend;

    // What the sensor feels is the hand pushing back, so things fall the other way.
    const [x, y] = onScreen(-gravity.x, -gravity.y);
    const tilt = Math.hypot(x, y);
    if (tilt > FLAT) {
      const level = LEVEL * Math.max(Math.abs(x), Math.abs(y));
      const straighten = (part: number) => (Math.sign(part) * Math.max(0, Math.abs(part) - level)) / (1 - LEVEL);
      const strength = Math.min(1, tilt / STEEP) / Math.hypot(straighten(x), straighten(y));
      lean(straighten(x) * strength, straighten(y) * strength);
    }

    const [right, down] = known
      ? onScreen(acceleration.x, acceleration.y)
      : onScreen(total.x - gravity.x, total.y - gravity.y);
    if (Math.hypot(right, down) > SHAKE) push(-right * FORCE * dt, -down * FORCE * dt);
  }

  // Browsers have no event for a moving window.
  function watchWindow(now: number) {
    frame = requestAnimationFrame(watchWindow);
    const dt = Math.max((now - lastFrame) / 1000, 0.001);
    const from = box;
    lastFrame = now;
    box = { x: screenX, y: screenY, width: outerWidth, height: outerHeight };
    const dx = box.x - from.x;
    const dy = box.y - from.y;
    // Resizing from the top or left moves the corner too, but that isn't a shake.
    const resized = box.width !== from.width || box.height !== from.height;
    if (resized || dt > 0.25 || Math.hypot(dx, dy) > JUMP) {
      vx = vy = 0;
      return;
    }
    // Smoothed, because the position arrives in uneven steps.
    const blend = 1 - Math.exp(-dt / 0.05);
    const changeX = (dx / dt - vx) * blend;
    const changeY = (dy / dt - vy) * blend;
    vx += changeX;
    vy += changeY;
    if (Math.hypot(changeX, changeY) > 1) push(-changeX, -changeY);
  }

  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    removeEventListener("devicemotion", phoneMoved);
  }

  function start() {
    if (frame) return;
    vx = vy = 0;
    gravity = undefined;
    box = { x: screenX, y: screenY, width: outerWidth, height: outerHeight };
    lastFrame = lastMotion = performance.now();
    frame = requestAnimationFrame(watchWindow);
    addEventListener("devicemotion", phoneMoved);
  }

  // Shows the iPhone's popup, once. It has to be called from a touch.
  async function ask() {
    if (!askPermission || asked) return;
    asked = true;
    try {
      const answer = await askPermission.call(DeviceMotionEvent);
      if (answer !== "granted" || !frame) return;
      // Listening from before the answer may not count.
      stop();
      start();
    } catch {
      asked = false; // the browser didn't count that touch, so the next one may ask
    }
  }

  return { start, stop, ask };
}
