import { defineConfig } from "@playwright/test";

const live = Boolean(process.env.LIVE);
const url = `http://localhost:${live ? 4322 : 4323}`;
const desktop = { viewport: { width: 1440, height: 900 } };
const mobile = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

// `npm run baseline` records the live site; `npm test` compares this build with that recording.
export default defineConfig({
  testDir: "tests",
  fullyParallel: true,
  timeout: 20_000,
  workers: 10,
  reporter: "line",
  updateSnapshots: "none", // only the live site may write the baseline
  snapshotPathTemplate: "tests/baseline/{projectName}/{testName}-{arg}{ext}",
  expect: { toHaveScreenshot: { maxDiffPixels: 60 } },
  use: { channel: "chromium", baseURL: url, locale: "en-US", timezoneId: "Asia/Kolkata", actionTimeout: 4_000 },
  projects: [
    { name: "desktop-light", use: { ...desktop, colorScheme: "light" } },
    { name: "desktop-dark", use: { ...desktop, colorScheme: "dark" } },
    { name: "mobile-light", use: { ...mobile, colorScheme: "light" } },
    { name: "mobile-dark", use: { ...mobile, colorScheme: "dark" } },
  ],
  webServer: { command: live ? "node tests/live.mjs" : "astro build && exec astro preview --port 4323 --ignore-lock", url: `${url}/robots.txt`, reuseExistingServer: false },
});
