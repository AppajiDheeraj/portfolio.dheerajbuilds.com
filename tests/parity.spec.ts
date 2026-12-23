import { expect, test, type Locator, type Page } from "@playwright/test";
import { gzipSync } from "node:zlib";

const NOW = new Date("2027-01-20T10:00:00+05:30");
const mobile = () => test.info().project.name.startsWith("mobile");
const lightOnly = () => test.skip(test.info().project.name.endsWith("dark"), "same in both themes");
const json = (value: unknown, name: string) => expect(JSON.stringify(value, null, 1)).toMatchSnapshot(`${name}.txt`);

const at = (day: string, hours: number[]) => hours.map((h) => ({ start: `${day}T${String(h).padStart(2, "0")}:30:00.000+05:30` }));
const SLOTS: Record<string, { start: string }[]> = {
  "2027-01-21": at("2027-01-21", [9, 10, 14]),
  "2027-01-25": Array.from({ length: 24 }, (_, h) => at("2027-01-25", [h])[0]),
  "2027-01-28": [],
  "2027-02-03": at("2027-02-03", [11]),
};

type Cal = { slots?: unknown; slotsStatus?: number; bookingStatus?: number; booking?: unknown; hold?: Promise<void> };
type Calls = { method: string; url: string; query: object; version: string; body: unknown }[];

// Nothing here may reach Cal.com: a stray request would book a real meeting.
async function mockCal(page: Page, cal: Cal = {}) {
  const calls: Calls = [];
  await page.route(/cal\.com/, async (route) => {
    const request = route.request();
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" } });
    const url = new URL(request.url());
    calls.push({ method: request.method(), url: url.origin + url.pathname, query: Object.fromEntries([...url.searchParams].sort()), version: request.headers()["cal-api-version"], body: request.postDataJSON() });
    const booking = url.pathname.endsWith("/bookings");
    await cal.hold;
    return route.fulfill({
      status: (booking ? cal.bookingStatus : cal.slotsStatus) ?? 200,
      headers: { "access-control-allow-origin": "*" },
      json: booking ? (cal.booking ?? { data: {} }) : { data: cal.slots ?? SLOTS },
    });
  });
  return calls;
}

// Timers, dates and animation frames run on a fake clock, so the mascot draws the same face every time.
async function open(page: Page, path = "/", { intro = false, cal = {} as Cal } = {}) {
  const calls = await mockCal(page, cal);
  await page.clock.install({ time: NOW.getTime() - 60_000 });
  await page.clock.pauseAt(NOW);
  if (!intro) await page.addInitScript(() => localStorage.setItem("splash", "1"));
  const broken: string[] = [];
  page.on("response", (response) => { if (response.status() >= 500 && !response.url().includes("cal.com")) broken.push(response.url()); });
  await page.goto(path, { waitUntil: "networkidle" });
  expect(broken).toEqual([]);
  await page.evaluate(async () => {
    await document.fonts.ready;
    // Chrome can keep the fallback font's line breaks in text-wrap: pretty paragraphs.
    document.querySelectorAll("p").forEach((p) => ((p.style.width = "0"), p.offsetHeight, p.removeAttribute("style")));
  });
  return calls;
}
const settle = async (page: Page, ms = 700) => {
  await page.waitForLoadState("networkidle");
  await page.clock.runFor(ms);
};
const shot = async (page: Page, name: string) => {
  await settle(page);
  await expect(page).toHaveScreenshot(`${name}.png`);
};

const focused = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement as HTMLElement;
    if (el === document.body) return "BODY";
    const { outline, outlineStyle } = getComputedStyle(el.querySelector(".logo-frame") ?? el);
    return `${el.tagName} ${el.getAttribute("aria-label") ?? el.innerText.trim().replace(/\s+/g, " ")}${outlineStyle === "none" ? "" : ` | ${outline}`}`;
  });

// What each running animation moves, from where to where, and how.
const animations = (page: Page, within: string) =>
  page.evaluate(async (within) => {
    const seen = new Set<string>();
    const start = Number(document.timeline.currentTime);
    // Collect for 90ms. The page's clock is fake, the timeline's isn't.
    while (Number(document.timeline.currentTime) - start < 90) {
      await new Promise<void>((done) => { const c = new MessageChannel(); c.port1.onmessage = () => done(); c.port2.postMessage(0); });
      for (const a of document.getAnimations()) {
        const effect = a.effect as KeyframeEffect;
        if (!effect.target!.closest(within)) continue;
        const { duration, delay, easing } = effect.getTiming();
        const name = (a as CSSTransition).transitionProperty ?? (a as CSSAnimation).animationName;
        // Height is measured and colors may already be fading, so their start values depend on timing.
        const frames = /^(height|color|background-color)$/.test(name) ? "" : effect.getKeyframes().map(({ computedOffset, composite, offset, easing, ...frame }) => JSON.stringify(frame)).join(" > ");
        seen.add([effect.target!.getAttribute("class") ?? effect.target!.tagName, effect.pseudoElement, name, duration, delay, easing, frames].join(" "));
      }
    }
    return [...seen].sort();
  }, within);
const still = (page: Page) =>
  page.evaluate(() => Promise.allSettled(document.getAnimations().filter((a) => (a.effect as KeyframeEffect).target!.closest(".book, .ask")).map((a) => a.finished)));
const motion = async (target: Locator) => {
  await still(target.page());
  await target.evaluate((el: HTMLElement) => el.click());
  return animations(target.page(), ".book, .ask");
};

// Screenshots forgive small color differences, so colors are also compared as text.
// Skips what only the framework sees, the finished intro, and closed panels, which may not be loaded yet.
const looks = (page: Page, selector: string) =>
  page.locator(selector).evaluateAll(async (els) => {
    await Promise.allSettled(els.flatMap((el) => el.getAnimations({ subtree: true })).map((a) => a.finished));
    const keys = ["color", "backgroundColor", "backgroundImage", "borderColor", "boxShadow", "opacity", "filter", "transform", "translate", "scale", "rotate", "fill", "textDecorationColor", "cursor", "transition", "animation"] as const;
    const skip = "script, style, [hidden], next-route-announcer, html:not([data-splash]) .splash, :is(.book, .ask):not([data-open]) :is(.book-pop, .ask-pop)";
    const all = els.flatMap((el) => [el, ...el.querySelectorAll("*")]).filter((el) => !el.closest(skip) && !el.matches("g:not([class])")).flatMap((el) => ["", "::before", "::after"].flatMap((pseudo) => {
      const style = getComputedStyle(el, pseudo);
      if (pseudo && style.content === "none") return [];
      const name = (el !== document.documentElement && el.getAttribute("class")?.trim()) || el.tagName;
      return `${name}${pseudo}: ${pseudo && `${style.width} ${style.height} `}${keys.map((key) => (el.matches("img") && /color/i.test(key) ? "" : style[key])).join(" | ").replace(/url\([^)]*\)/g, "url()")}`;
    }));
    return [...new Set(all)];
  });

const states = async (page: Page, selector: string) => {
  await still(page);
  await page.locator(selector).first().hover();
  const hover = await looks(page, `:is(${selector}):hover`);
  await page.mouse.down();
  const press = await looks(page, `:is(${selector}):hover`);
  await page.mouse.move(700, 450);
  await page.mouse.up();
  return { hover, press };
};

const trigger = (page: Page) => page.locator(".book > button");
const panel = (page: Page) => page.locator(".book-panel");
// Focus preloads a panel, so what follows doesn't race its download.
const preload = async (button: Locator) => {
  await button.focus();
  await button.page().locator(".book-pop, .ask-pop").first().waitFor({ state: "attached" });
  await settle(button.page());
};
const openBook = async (page: Page) => {
  await press(trigger(page));
  await expect(page.locator(".book-foot")).toContainText("Times in");
  await settle(page);
};
// Clicks once the panel is still; Playwright scrolls the page around when its target is moving.
const press = async (locator: Locator) => {
  await still(locator.page());
  await (mobile() ? locator.tap() : locator.click());
};

test.describe("seo", () => {
  test.use({ javaScriptEnabled: false });
  for (const path of ["/", "/missing"]) {
    test(`head of ${path === "/" ? "home" : "404"}`, async ({ page }) => {
      lightOnly();
      const response = await page.goto(path);
      const tags = await page.evaluate(() => {
        const list = [...document.querySelectorAll("title, meta, link:not([rel=preload], [rel=stylesheet], [rel=modulepreload]), script[type='application/ld+json']")]
          .filter((el) => !/next-size-adjust|generator/.test(el.getAttribute("name") ?? "") && !el.matches("[name=robots]"))
          .map((el) => [el.tagName, ...[...el.attributes].map((a) => `${a.name}=${a.name === "href" ? a.value.replace(/\?.*/, "") : a.value.toLowerCase() === "utf-8" ? "utf-8" : a.value}`).sort(), el.textContent].join(" "));
        const robots = new Set([...document.querySelectorAll<HTMLMetaElement>("[name=robots]")].flatMap((el) => el.content.split(/,\s*/)));
        return { lang: document.documentElement.lang, robots: [...robots].sort(), tags: list.sort() };
      });
      json({ status: response!.status(), ...tags }, "head");
    });
  }

  for (const file of ["robots.txt", "sitemap.xml", "llms.txt"]) {
    test(file, async ({ request }) => {
      lightOnly();
      const response = await request.get(`/${file}`);
      const body = (await response.text()).replace(/<lastmod>[^<]+/g, "<lastmod>").trim();
      expect(`${response.status()}\n${body}`).toMatchSnapshot("body.txt");
    });
  }

  test("icons", async ({ request }) => {
    lightOnly();
    const sizes = await Promise.all(["/icon.svg", "/apple-icon.png", "/favicon.ico", "/profile-pic.webp", "/portfolio-preview.jpg"].map(async (path) => [path, (await (await request.get(path)).body()).length]));
    json(sizes, "sizes");
  });
});

test("404 page", async ({ page }) => {
  await open(page, "/missing");
  json(await animations(page, "body"), "animations");
  json(await looks(page, "body, main"), "looks");
  await shot(page, "page");
  expect(await page.locator("main").ariaSnapshot()).toMatchSnapshot("aria.txt");
  await press(page.getByText("Back to Home"));
  await expect(page).toHaveURL("/");
});

test("home page", async ({ page }) => {
  await open(page);
  json(await animations(page, ".intro"), "animations");
  json(await looks(page, "html, .shell"), "looks");
  await settle(page);
  await expect(page).toHaveScreenshot("page.png", { fullPage: true });
  expect(await page.locator("main").ariaSnapshot()).toMatchSnapshot("aria.txt");
  json(await page.locator("main a").evaluateAll((els) => els.filter((el) => !el.closest(".ask")).map((el) => ["href", "target", "rel"].map((a) => el.getAttribute(a)))), "links");
});

for (const [name, path, width] of [["home", "/", 320], ["home", "/", 768], ["home", "/", 860], ["home", "/", 861], ["home", "/", 1920], ["404", "/missing", 768]] as const) {
  test(`${name} at ${width}`, async ({ page }) => {
    test.skip(test.info().project.name !== "desktop-light", "one project covers every width");
    await page.setViewportSize({ width, height: 800 });
    await open(page, path);
    await settle(page);
    await expect(page).toHaveScreenshot("page.png", { fullPage: true });
  });
}

test("hover and press", async ({ page }) => {
  test.skip(mobile(), "mouse only");
  await open(page);
  const seen: Record<string, unknown> = {};
  for (const selector of [".logo-stack:last-of-type", ".button-secondary", ".button-primary", ".theme-toggle", ".link", ".identity-link", ".ask-trigger"]) seen[selector] = await states(page, selector);
  await page.locator(".logo-stack").last().locator(".logo-tile").nth(1).hover();
  await shot(page, "logos");

  const reopen = async (pill: string) => {
    await settle(page);
    if (!(await page.locator(`${pill}[data-open]`).count())) await press(page.locator(`${pill} > button`));
    await settle(page);
    await still(page);
  };
  for (const selector of [".book-icon-btn:enabled", ".book-icon-btn:disabled", ".book-day[data-open]", ".book-day:not([data-open])"]) {
    await reopen(".book");
    seen[selector] = selector.endsWith(":disabled") ? await looks(page, selector) : await states(page, selector);
  }
  await reopen(".book");
  await press(page.locator('[data-day="2027-01-25"]'));
  await reopen(".book");
  seen.slot = await states(page, ".book-slot");
  await reopen(".book");
  await press(page.locator(".book-slot").first());
  await reopen(".book");
  seen.submit = await states(page, ".book-submit");
  await page.keyboard.press("Escape");
  for (const selector of [".ask-link", ".ask-copy"]) {
    await page.mouse.move(700, 450);
    await reopen(".ask");
    seen[selector] = await states(page, selector);
  }
  json(seen, "looks");
});

test("theme", async ({ page }) => {
  await open(page);
  const theme = () => page.evaluate(() => [document.documentElement.dataset.theme, document.documentElement.classList.contains("dark"), localStorage.theme]);
  const seen = [await theme()];
  await press(page.locator(".theme-toggle"));
  seen.push(await theme());
  await shot(page, "toggled");
  await page.reload();
  seen.push(await theme());
  json(seen, "state");
});

test("tab order and focus rings", async ({ page }) => {
  test.skip(mobile(), "keyboard only");
  await open(page);
  const seen: string[] = [];
  for (let i = 0; i < 16; i++) {
    await page.keyboard.press("Tab");
    await settle(page, 100);
    seen.push(await focused(page));
  }
  json(seen, "order");
  await page.locator(".logo-tile").first().focus();
  json(await looks(page, ".logo-tile:focus-visible"), "logo-looks");
});

test("intro", async ({ page }) => {
  await open(page, "/", { intro: true });
  await expect(page.locator("html")).toHaveAttribute("data-splash", "on");
  await expect.poll(() => page.evaluate(() => document.getAnimations().length)).toBeGreaterThan(7);
  await page.evaluate(() => document.getAnimations().forEach((a) => a.finish()));
  await expect(page).toHaveScreenshot("hold.png", { animations: "allow" });
  await page.clock.runFor(960);
  await expect.poll(() => page.evaluate(() => document.getAnimations().length)).toBeGreaterThan(9);
  for (const ms of [200, 450, 650]) {
    await page.evaluate((time) => document.getAnimations().forEach((a) => { a.pause(); a.currentTime = time; }), ms);
    await expect(page).toHaveScreenshot(`flight-${ms}.png`, { animations: "allow" });
  }
  await page.evaluate(() => document.getAnimations().forEach((a) => a.finish()));
  await expect(page.locator("html")).not.toHaveAttribute("data-splash");
  expect(await page.evaluate(() => localStorage.splash)).toBe("1");
  await page.reload();
  await expect(page.locator("html")).not.toHaveAttribute("data-splash");
});

for (const type of ["pointerdown", "keydown", "wheel", "touchmove"]) {
  test(`intro skips on ${type}`, async ({ page }) => {
    lightOnly();
    await open(page, "/", { intro: true });
    await expect(page.locator("html")).toHaveAttribute("data-splash", "on");
    await expect.poll(() => page.evaluate(() => document.getAnimations().length)).toBeGreaterThan(7);
    await page.evaluate((type) => document.body.dispatchEvent(new Event(type, { bubbles: true })), type);
    await expect(page.locator("html")).not.toHaveAttribute("data-splash");
  });
}

test("intro respects reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, "/", { intro: true });
  await expect(page.locator("html")).not.toHaveAttribute("data-splash");
});

test("booking", async ({ page }) => {
  const calls = await open(page);
  const focus: string[] = [];
  const step = async (name: string) => {
    await settle(page);
    await page.mouse.move(0, 0);
    focus.push(await focused(page));
    await shot(page, name);
    expect(await panel(page).ariaSnapshot()).toMatchSnapshot(`${name}.txt`);
    json(await looks(page, ".book"), `${name}-looks`);
  };
  await openBook(page);
  await step("1-month");
  await press(page.getByLabel("Next month"));
  await step("2-next-month");
  await press(page.getByLabel("Previous month"));
  await press(page.locator('[data-day="2027-01-25"]'));
  await step("3-times");
  await press(page.locator(".book-slot").nth(9));
  await step("4-details");
  await page.getByLabel("Name").fill(" Ada ");
  await page.getByLabel("Email").fill("ada@example.com");
  await page.getByLabel("What should").fill("Hello");
  await press(page.getByLabel("Back"));
  await step("5-times-selected");
  await press(page.getByLabel("Back"));
  await step("5-day-selected");
  await press(page.locator(".book-day[data-selected]"));
  await press(page.locator(".book-slot[data-selected]"));
  await step("6-details-kept");
  await press(page.locator(".book-submit"));
  await step("7-done");
  await press(page.getByText("Done", { exact: true }));
  await settle(page);
  focus.push(await focused(page));
  await openBook(page);
  await step("8-fresh");
  json(focus, "focus");
  json(calls, "requests");
});

test("booking failures", async ({ page }) => {
  let release = () => {};
  const cal: Cal = { slotsStatus: 500, hold: new Promise<void>((done) => (release = done)) };
  await open(page, "/", { cal });
  const texts: unknown[] = [];
  const read = async (selector: string) => {
    texts.push(await page.locator(selector).evaluate((el) => [(el as HTMLElement).innerText, [...el.querySelectorAll("a")].map((a) => a.href)]));
  };
  await press(trigger(page));
  await page.clock.runFor(700);
  texts.push(await focused(page));
  await read(".book-foot");
  release();
  await expect(page.locator(".book-foot")).toContainText("load times");
  await shot(page, "load-error");
  await read(".book-foot");
  await page.keyboard.press("ArrowRight");
  await press(page.getByLabel("Next month"));
  await read(".book-foot"); // still there
  await press(page.getByLabel("Previous month"));
  if (!mobile()) json(await states(page, ".book-text-btn"), "retry-looks");
  cal.slotsStatus = 200;
  await press(page.getByText("Retry"));
  await settle(page);
  await press(page.locator('[data-day="2027-01-21"]'));
  await press(page.locator(".book-slot").first());
  await page.getByLabel("Name").fill("Ada");
  await page.getByLabel("Email").fill("ada@example.com");
  cal.bookingStatus = 400;
  for (const message of ["Invalid email", "User either already has booking at this time or is not available", "Boom", undefined]) {
    cal.booking = message ? { error: { message } } : {};
    await press(page.locator(".book-submit"));
    await settle(page);
    await read(".book-error");
  }
  await shot(page, "book-error");
  json(texts, "texts");
});

test("booking opens on a double click while it downloads", async ({ page }) => {
  test.skip(Boolean(process.env.LIVE), "the live site has nothing to download");
  await open(page);
  await page.route(/book.*\.js/, async (route) => { await new Promise((done) => setTimeout(done, 300)); await route.continue(); });
  await trigger(page).evaluate((el: HTMLElement) => { el.click(); el.click(); });
  await expect(page.locator(".book-foot")).toContainText("Times in");
  await expect(page.locator(".book")).toHaveAttribute("data-open");
});

test("booking validates and sends once", async ({ page }) => {
  const cal: Cal = {};
  const calls = await open(page, "/", { cal });
  await trigger(page).hover();
  await expect.poll(() => calls.length, "hovering fetches the times").toBe(1);
  await openBook(page);
  await press(page.locator('[data-day="2027-01-21"]'));
  await press(page.locator(".book-slot").first());
  await press(page.locator(".book-submit"));
  await page.getByLabel("Name").fill("Ada");
  await page.getByLabel("Email").fill("not an email");
  await press(page.locator(".book-submit"));
  await settle(page);
  expect(calls.length).toBe(1);

  let release = () => {};
  cal.hold = new Promise<void>((done) => (release = done));
  await page.getByLabel("Email").fill("ada@example.com");
  await press(page.locator(".book-submit"));
  await page.getByLabel("Email").press("Enter");
  await page.clock.runFor(700);
  await expect(page.locator(".book-submit")).toBeDisabled();
  await expect(page).toHaveScreenshot("busy.png");
  json(await looks(page, ".book-submit"), "busy-looks");
  release();
  await expect(page.locator(".book-done")).toBeVisible();
  expect(calls.length).toBe(2);
  expect(calls[1].body).not.toHaveProperty("bookingFieldsResponses");
});

test("booking keyboard and dismissal", async ({ page }) => {
  test.skip(mobile(), "keyboard only");
  await open(page);
  const seen: string[] = [];
  const isOpen = () => page.locator(".book").evaluate((el) => el.hasAttribute("data-open"));
  const key = async (name: string) => {
    await page.keyboard.press(name);
    await settle(page, 400);
    seen.push(`${name}: ${await isOpen()} ${await focused(page)}`);
  };
  await preload(trigger(page));
  for (const name of ["Enter", "ArrowRight", "ArrowDown", "ArrowUp", "ArrowLeft", "End", "ArrowDown", "ArrowDown", "Shift+Tab", "Tab", "Escape", "Enter", "Enter", "Enter", "Tab", "Shift+Tab", "Shift+Tab", "Enter", "Escape", "Space"]) await key(name);
  await page.mouse.click(1200, 100);
  await settle(page, 400);
  seen.push(`outside: ${await isOpen()} ${await focused(page)}`);
  json(seen, "log");
});

test("booking opens on the first month with times", async ({ page }) => {
  await open(page, "/", { cal: { slots: { "2027-01-28": [], "2027-02-03": SLOTS["2027-02-03"] } } });
  await openBook(page);
  await shot(page, "month");
});

test("booking motion", async ({ page }) => {
  await open(page);
  await preload(trigger(page));
  const log: Record<string, string[]> = { open: await motion(trigger(page)) };
  await settle(page);
  log.month = await motion(page.getByLabel("Next month"));
  log.back = await motion(page.getByLabel("Previous month"));
  log.day = await motion(page.locator('[data-day="2027-01-21"]'));
  log.close = await motion(page.locator(".book-panel").getByLabel("Close"));
  json(log, "log");
});

// The mascot, because an open card covers the middle of the pill.
const ask = (page: Page) => page.locator(".ask-mascot");
const askButton = (page: Page) => page.locator(".ask-trigger");
const askOpen = (page: Page) => page.locator(".ask").evaluate((el) => el.hasAttribute("data-open"));

test("ask ai", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await open(page);
  await press(ask(page));
  await expect.poll(() => askOpen(page)).toBe(true);
  await shot(page, "open");
  json(await looks(page, ".ask"), "looks");
  expect(await page.locator(".ask-pop").ariaSnapshot()).toMatchSnapshot("aria.txt");
  json(await page.locator(".ask-link").evaluateAll((els) => els.map((el) => ["href", "title", "aria-label", "target", "rel"].map((a) => el.getAttribute(a)))), "links");
  await press(page.locator(".ask-copy"));
  await page.clock.runFor(400);
  await expect(page).toHaveScreenshot("copied.png");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatchSnapshot("prompt.txt");
  await page.clock.runFor(1700);
  await expect(page).toHaveScreenshot("copied-reset.png");
  await press(ask(page));
  await settle(page);
  expect(await askOpen(page)).toBe(false);
});

test("ask ai copy blocked", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.clipboard.writeText = () => Promise.reject(new Error("blocked"));
    document.execCommand = () => (document.documentElement.dataset.fallback = (document.activeElement as HTMLTextAreaElement).value, !document.documentElement.dataset.block);
  });
  await open(page);
  await press(ask(page));
  await settle(page);
  const status = () => page.locator(".ask-copy").evaluate((el) => [el.getAttribute("data-status"), el.parentElement!.querySelector("[aria-live]")!.textContent, document.documentElement.dataset.fallback]);
  const seen = [];
  for (const block of [false, true]) {
    await page.evaluate((on) => { document.documentElement.dataset.block = on ? "1" : ""; }, block);
    await press(page.locator(".ask-copy"));
    await page.clock.runFor(100);
    seen.push(await status());
    if (block) await expect(page).toHaveScreenshot("failed.png");
    await page.clock.runFor(2700);
    seen.push(await status());
  }
  json(seen, "states");
});

test("ask ai stays closed when the pointer leaves while it downloads", async ({ page }) => {
  test.skip(mobile(), "mouse only");
  await open(page);
  await page.route(/ask.*\.js/, async (route) => { await new Promise((done) => setTimeout(done, 300)); await route.continue(); });
  await ask(page).hover();
  await page.mouse.move(600, 400);
  await page.locator(".ask-pop").waitFor({ state: "attached" });
  await page.clock.runFor(1000);
  expect(await askOpen(page)).toBe(false);
});

test("ask ai hover, pin and keyboard", async ({ page }) => {
  test.skip(mobile(), "mouse and keyboard only");
  await open(page);
  await settle(page);
  const seen: string[] = [];
  const log = async (label: string) => void seen.push(`${label}: ${await askOpen(page)} ${await focused(page)}`);
  await ask(page).hover();
  await page.clock.runFor(100);
  await log("hover 100ms");
  await page.locator(".ask-pop").waitFor({ state: "attached" });
  await page.clock.runFor(60);
  await log("hover 160ms");
  await page.mouse.move(600, 400);
  await page.clock.runFor(300);
  await log("left 300ms");
  await page.clock.runFor(100);
  await log("left 400ms");
  await ask(page).hover();
  await page.clock.runFor(200);
  await ask(page).click();
  await page.mouse.move(600, 400);
  await page.clock.runFor(1000);
  await log("pinned, left 1s");
  await page.mouse.click(600, 400);
  await log("outside click");
  await askButton(page).focus();
  for (const key of ["Enter", "Tab", "Tab", "Escape", "Space", "Escape"]) {
    await page.keyboard.press(key);
    await settle(page, 300);
    await log(key);
  }
  await ask(page).hover();
  await page.clock.runFor(800);
  await ask(page).click();
  await log("late click");
  json(seen, "log");
});

test("ask ai motion", async ({ page }) => {
  await open(page);
  await preload(askButton(page));
  const log: Record<string, string[]> = { open: await motion(askButton(page)) };
  log.close = await motion(askButton(page));
  json(log, "log");
});

test("mascot", async ({ page }) => {
  await open(page);
  const face = () => page.locator(".ask-mascot").evaluate((el) => el.innerHTML);
  await page.clock.runFor(1000);
  if (!mobile()) {
    await page.mouse.move(100, 100);
    await page.clock.runFor(500);
    await expect(page.locator(".ask-trigger")).toHaveScreenshot("looks-up-left.png");
  }
  await page.clock.runFor(70_000);
  await expect(page.locator(".ask-trigger")).toHaveScreenshot("asleep.png");
  const asleep = await face();
  await page.clock.runFor(5000);
  expect(await face()).toBe(asleep); // the loop has stopped
  await page.locator(".theme-toggle").focus();
  await page.clock.runFor(1000);
  expect(await face()).not.toBe(asleep);
});

for (const name of ["home", "booking", "ask"]) {
  test(`reduced motion ${name}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page);
    if (name === "home") {
      json(await animations(page, "body"), "animations");
      json(await looks(page, "html, .shell"), "looks");
      if (!mobile()) await page.mouse.move(100, 100);
      return shot(page, "page");
    }
    const target = name === "ask" ? askButton(page) : trigger(page);
    await preload(target);
    json(await motion(target), "motion");
    await shot(page, "open");
  });
}

for (const host of ["document", "navigator"]) test(`webmcp on ${host}`, async ({ page }) => {
  lightOnly();
  await page.addInitScript((host) => {
    const tools: unknown[] = ((window as any).tools = []);
    Object.defineProperty((window as any)[host], "modelContext", { value: { registerTool: (tool: unknown) => { tools.push(tool); return Promise.reject(new Error("rejected tools must not break the page")); } } });
  }, host);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await open(page);
  await expect.poll(() => page.evaluate(() => (window as any).tools.length)).toBe(3);
  const result = await page.evaluate(async () => {
    const out = [];
    for (const tool of (window as any).tools) for (const input of tool.name === "set_theme" ? [{ theme: "blue" }, { theme: "dark" }] : [{}]) out.push([tool, await tool.execute(input), document.documentElement.dataset.theme]);
    return out;
  });
  json({ result, errors }, "tools");
});

test("weight", async ({ page, request }) => {
  test.skip(Boolean(process.env.LIVE), "a budget for the port, not a comparison");
  lightOnly();
  const html = await (await request.get("/")).text();
  const sheets = [...html.matchAll(/<link[^>]+rel="stylesheet"[^>]*href="([^"]+)"/g)].map((m) => m[1]);
  const css = await Promise.all(sheets.map(async (href) => (await request.get(href)).text()));
  const size = [html, ...css].reduce((sum, text) => sum + gzipSync(text).length, 0);
  test.info().annotations.push({ type: "gzipped bytes", description: String(size) });
  console.log(`home HTML, CSS and inline scripts: ${size} bytes gzipped`);
  expect(size).toBeLessThan(14_000);

  const loaded: string[] = [];
  page.on("request", (r) => loaded.push(new URL(r.url()).pathname));
  await open(page);
  await settle(page);
  expect(loaded.filter((path) => path.startsWith("/404/"))).toEqual([]);
  expect(await page.locator(".book-pop, .ask-pop").count()).toBe(0);
  for (const target of [trigger(page), ask(page)]) {
    const before = loaded.length;
    await press(target);
    await settle(page);
    expect(loaded.slice(before).filter((path) => path.endsWith(".js")).length).toBeGreaterThan(0);
  }
});
