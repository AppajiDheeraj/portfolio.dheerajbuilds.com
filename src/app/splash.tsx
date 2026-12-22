// First-visit intro: "I'm (portrait) Dheeraj" fades in and holds, the portrait and name move to
// their place on the page with "Appaji" joining on the way, and everything else fades in as they
// settle. That move is the only motion; the rest is opacity. The portrait and name are the page's
// own elements, not copies, so what moves is exactly what stays.
// Plain inline script: it runs before hydration and adds no client bundle.
// play() is stringified into that script, so it can only use what is declared inside it.

// Runs in <head>, before first paint, so the page never flashes ahead of the intro.
// Home page only, once per visitor, never with reduced motion.
export const splashGate = `try{if(location.pathname==="/"&&!localStorage.getItem("splash")&&!matchMedia("(prefers-reduced-motion: reduce)").matches)root.dataset.splash=""}catch(e){}`;

function play() {
  const root = document.documentElement;
  if (root.dataset.splash === undefined) return;
  root.dataset.splash = "on"; // the script is running, so the CSS failsafe stands down

  const EASE_OUT = "cubic-bezier(0.23, 1, 0.32, 1)";
  // Leaves at once and lands softly. A steeper curve covers up to 70px in one frame at the middle of
  // the flight, which the eye sees as separate pictures; this one stays near 55.
  const EASE_FLIGHT = "cubic-bezier(0.5, 0, 0.2, 1)";
  // The picture is half-length, so in the circle it's framed on the face, headphones and shoulders,
  // and pulls back to the full picture on the way home.
  const FACE = "translate(-1.1%, 18.1%) scale(1.384)";
  const FADE_MS = 300;
  const HOLD_MS = 950; // from the first word appearing; time to read the line and take in the face
  const FLIGHT_MS = 700;
  const TRAIL_MS = 40; // the name leaves a beat after the portrait, so it never passes behind it
  const JOIN_MS = 380; // into the flight, when "Appaji" starts to show beside "Dheeraj"
  // The page shows as the two settle, but only once the name has passed the buttons; the handle,
  // right under the name, waits until it has stopped crossing that line.
  const REVEAL_MS = 520;
  const HANDLE_MS = 640;
  const END_MS = 820;
  const LOAD_WAIT_MS = 900; // on a slow connection, skip the intro and show the page

  const splash = document.querySelector<HTMLElement>(".splash")!;
  const dots = document.querySelector<HTMLElement>(".splash-dots")!;
  const im = document.querySelector<HTMLElement>(".splash-im")!;
  const avatar = document.querySelector<HTMLElement>(".avatar")!;
  const name = document.querySelector<HTMLElement>(".name-word")!;
  const firstName = document.querySelector<HTMLElement>(".name-lead")!;
  const handle = document.querySelector<HTMLElement>(".handle")!;
  const image = avatar.querySelector("img")!;

  const running: Animation[] = [];
  const skipOn = ["pointerdown", "keydown", "wheel", "touchmove"];
  let done = false;

  const finish = () => {
    if (done) return;
    done = true;
    skipOn.forEach((type) => removeEventListener(type, finish));
    running.forEach((animation) => animation.cancel());
    delete root.dataset.splash;
  };

  const run = (el: Element, frames: Keyframe[], duration: number, delay = 0, easing = EASE_OUT) => {
    const animation = el.animate(frames, { duration, delay, easing, fill: "both" });
    running.push(animation);
    return animation.finished;
  };

  const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

  // Where an element must start so it appears centered on (x, y) at the given scale.
  const from = (el: Element, x: number, y: number, scale: number) => {
    const box = el.getBoundingClientRect();
    return `translate(${x - (box.left + box.width / 2)}px, ${y - (box.top + box.height / 2)}px) scale(${scale})`;
  };

  // Opened in a background tab, the intro waits to be seen.
  const seen = () =>
    new Promise<void>((resolve) => {
      const check = () => {
        if (document.visibilityState !== "visible") return;
        document.removeEventListener("visibilitychange", check);
        resolve();
      };
      document.addEventListener("visibilitychange", check);
      check();
    });

  const intro = async () => {
    await seen();
    localStorage.setItem("splash", "1");
    skipOn.forEach((type) => addEventListener(type, finish, { passive: true }));

    // Nothing appears until the whole line can, so the portrait never leaves a hole in it.
    const ready = await Promise.race([
      Promise.all([image.decode(), document.fonts.ready]).then(() => true),
      wait(LOAD_WAIT_MS).then(() => false),
    ]);
    if (done) return;
    if (!ready) return finish();

    // Lay out "I'm (portrait) Dheeraj" as one centered line. Scroll restoration can leave a
    // phone partway down the page, so everything is measured from the viewport. The text size
    // comes from .splash, which scales it to the screen; the portrait and gaps follow it.
    const TEXT = parseFloat(getComputedStyle(im).fontSize);
    const PORTRAIT = TEXT * 3;
    const GAP = TEXT * 0.35;
    const nameScale = TEXT / parseFloat(getComputedStyle(name).fontSize);
    const nameWidth = name.getBoundingClientRect().width * nameScale;
    const left = (innerWidth - (im.offsetWidth + PORTRAIT + nameWidth + GAP * 2)) / 2;
    const y = innerHeight / 2;
    const avatarX = left + im.offsetWidth + GAP + PORTRAIT / 2;
    const avatarStart = from(avatar, avatarX, y, PORTRAIT / avatar.offsetWidth);
    const nameStart = from(name, avatarX + PORTRAIT / 2 + GAP + nameWidth / 2, y, nameScale);
    // "Appaji" rides along as if the full name were one piece: same scale, same spacing.
    const centerX = (el: Element) => el.getBoundingClientRect().left + el.getBoundingClientRect().width / 2;
    const firstX = avatarX + PORTRAIT / 2 + GAP + nameWidth / 2 - (centerX(name) - centerX(firstName)) * nameScale;
    const firstStart = from(firstName, firstX, y, nameScale);
    const card = getComputedStyle(avatar).borderRadius;

    // Placed first, then faded in where they stand.
    const fadeIn = [{ opacity: 0 }, { opacity: 1 }];
    run(im, [{ transform: `translate(${left}px, ${y - im.offsetHeight / 2}px)` }], 0);
    run(avatar, [{ transform: avatarStart, borderRadius: "50%" }], 0);
    run(image, [{ transform: FACE }], 0);
    run(name, [{ transform: nameStart }], 0);
    [dots, im, avatar, name].forEach((el) => run(el, fadeIn, FADE_MS));
    await wait(HOLD_MS);
    if (done) return;

    // Home. "I'm" clears out as the other two leave, on one curve, with nothing else on screen.
    run(im, [{ opacity: 1 }, { opacity: 0 }], 160);
    // The dots go with it, so the name crosses a clean page.
    run(dots, [{ opacity: 1 }, { opacity: 0 }], FADE_MS);
    // Kept apart from the flight: radius can't run on the compositor, and sharing one animation
    // would drag the flight onto the main thread while the page is still loading.
    run(avatar, [{ borderRadius: "50%" }, { borderRadius: card }], FLIGHT_MS, 0, EASE_FLIGHT);
    run(avatar, [{ transform: avatarStart }, { transform: "none" }], FLIGHT_MS, 0, EASE_FLIGHT);
    run(image, [{ transform: FACE }, { transform: "none" }], FLIGHT_MS, 0, EASE_FLIGHT);
    run(name, [{ transform: nameStart }, { transform: "none" }], FLIGHT_MS, TRAIL_MS, EASE_FLIGHT);
    run(firstName, [{ transform: firstStart }, { transform: "none" }], FLIGHT_MS, TRAIL_MS, EASE_FLIGHT);
    // It shows once the portrait is out of its way, and is solid by the time the name lands.
    run(firstName, fadeIn, FADE_MS, JOIN_MS, "ease-out");

    // The rest of the page fades in as they settle, so arriving and appearing are one moment.
    run(handle, fadeIn, END_MS - HANDLE_MS, HANDLE_MS, "ease-out");
    await run(splash, [{ opacity: 1 }, { opacity: 0 }], END_MS - REVEAL_MS, REVEAL_MS, "ease-out");
    finish();
  };

  // Any failure (a cancelled animation, a broken image, blocked storage) just shows the page.
  intro().catch(finish);
}

export function Splash() {
  return (
    <>
      <div className="splash" aria-hidden="true">
        <div className="splash-dots" />
        <span className="splash-im">I’m</span>
      </div>
      <script dangerouslySetInnerHTML={{ __html: `addEventListener("DOMContentLoaded",${play.toString()})` }} />
    </>
  );
}
