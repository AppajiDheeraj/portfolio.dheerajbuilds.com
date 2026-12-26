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
  integrations: [sitemap({ filter: (page) => !page.endsWith("/booking") })],
  build: { inlineStylesheets: "always" },
  markdown: {
    shikiConfig: { themes: { light: "github-light", dark: "github-dark" }, defaultColor: "light-dark()" },
  },
  vite: {
    plugins: [tailwindcss()],
    build: { assetsInlineLimit: 1024 }, // scripts over 1 KB get their own file
  },
  fonts: [
    {
      provider: google,
      name: "Geist",
      cssVariable: "--font-sans",
      weights: ["400 500"],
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
      // Only the letters in HandNote.astro are downloaded.
      options: { experimental: { glyphs: [..."Okay Obsessed with details"] } },
    },
    {
      provider: google,
      name: "Inconsolata",
      cssVariable: "--font-caption",
      styles: ["normal"],
      fallbacks: ["monospace"],
      // Only the letters in the caption of BlogArc.astro are downloaded.
      options: { experimental: { glyphs: [..."Click the head to give it all a spin"] } },
    },
  ],
});
