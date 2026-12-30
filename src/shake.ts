// Feels the screen being shaken: the phone itself, or the browser window dragged about on a desktop.
// `push` gets the change in speed (px per second) of anything loose inside. Like marbles in a box,
// they stay behind when the box moves, so it points the other way.

const FORCE = 430; // px per second² for every m/s² of the phone. About 2.5 times real, so a small shake is enough
const SHAKE = 8; // m/s². Walking or tapping stays below this
const JUMP = 400; // px in one frame: the window was snapped somewhere, not dragged

// Only iPhones and iPads have this. They ask the visitor first, and measure in the opposite direction.
const askApple = (globalThis.DeviceMotionEvent as { requestPermission?: () => Promise<string> })?.requestPermission;

export function shake(push: (vx: number, vy: number) => void) {
  let box = { x: 0, y: 0, width: 0, height: 0 };
  let [vx, vy, frame, lastFrame, lastMotion] = [0, 0, 0, 0, 0];
  let asked = false;

  function phoneMoved({ acceleration, timeStamp }: DeviceMotionEvent) {
    const dt = Math.min((timeStamp - lastMotion) / 1000, 0.05);
    lastMotion = timeStamp;
    const { x, y } = acceleration ?? {};
    if (Math.hypot(x, y) < SHAKE) return;
    // The sensor doesn't turn with the screen. Its y points up, and the screen's points down.
    const turn = ((screen.orientation?.angle ?? 0) * Math.PI) / 180;
    const right = x * Math.cos(turn) - y * Math.sin(turn);
    const up = x * Math.sin(turn) + y * Math.cos(turn);
    const force = FORCE * dt * (askApple ? -1 : 1);
    push(-right * force, up * force);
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
    box = { x: screenX, y: screenY, width: outerWidth, height: outerHeight };
    lastFrame = lastMotion = performance.now();
    frame = requestAnimationFrame(watchWindow);
    addEventListener("devicemotion", phoneMoved);
  }

  // Shows Apple's popup, once. It has to be called from a touch.
  async function ask() {
    if (!askApple || asked) return;
    asked = true;
    try {
      const answer = await askApple.call(DeviceMotionEvent);
      if (answer !== "granted" || !frame) return;
      // Listening from before the answer may not count.
      stop();
      start();
    } catch {
      asked = false; // Safari didn't count that touch, so the next one may ask
    }
  }

  return { start, stop, ask };
}
