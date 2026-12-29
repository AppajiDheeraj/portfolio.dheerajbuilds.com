import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, fontProviders } from "astro/config";
import { profile } from "./src/profile";

const google = fontProviders.google();

export default defineConfig({
  site: profile.site,
  trailingSlash: "never",
  scopedStyleStrategy: "class",
  compressHTML: true, // keeps the spaces around inline links and icons
  integrations: [sitemap({ filter: (page) => !/\/(booking|resume-panel)$/.test(page) })],
  build: { inlineStylesheets: "always" },
  vite: {
    plugins: [tailwindcss()],
    build: { assetsInlineLimit: 1024 }, // scripts over 1 KB get their own file
  },
  fonts: [
    {
      provider: google,
      name: "Geist",
      cssVariable: "--font-sans",
      weights: ["400 600"],
      styles: ["normal"],
      subsets: ["latin"],
      fallbacks: ["Geist Fallback", "sans-serif"], // sized in global.css
      optimizedFallbacks: false,
    },
    {
      provider: google,
      name: "Caveat",
      cssVariable: "--font-hand",
      styles: ["normal"],
      fallbacks: ["sans-serif"],
      // Only the letters in HandNote.astro and the note in resume-panel.astro are downloaded.
      options: { experimental: { glyphs: [..."Okay Obsessed with details grab the formal PDF"] } },
    },
  ],
});
