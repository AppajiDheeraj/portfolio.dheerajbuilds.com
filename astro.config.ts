import { defineConfig, fontProviders } from "astro/config";

const google = fontProviders.google();

export default defineConfig({
  build: { inlineStylesheets: "always" },
  fonts: [
    // Geist for all UI type; Caveat for the handwritten note beside the avatar, cut down to its letters.
    { provider: google, name: "Geist", cssVariable: "--font-sans", weights: ["400 500"], styles: ["normal"], subsets: ["latin", "latin-ext"], fallbacks: ["sans-serif"] },
    { provider: google, name: "Caveat", cssVariable: "--font-hand", styles: ["normal"], fallbacks: ["sans-serif"], options: { experimental: { glyphs: [..."Okay Obsessed with details"] } } },
  ],
  // Same reach as the Next.js build. Without it, Safari 15 and Chrome 119 lose the mobile layout and masks.
  vite: { build: { cssTarget: ["chrome100", "safari15"] } },
});
