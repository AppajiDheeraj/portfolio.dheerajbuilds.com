  <div align="center">

# Appaji Dheeraj

**Product & brand designer** working across web design, web development and AI engineering.

[![Website](https://img.shields.io/badge/portfolio.dheerajbuilds.com-000?style=flat-square&logo=googlechrome&logoColor=white)](https://portfolio.dheerajbuilds.com)
[![Astro](https://img.shields.io/badge/Astro_7-BC52EE?style=flat-square&logo=astro&logoColor=white)](https://astro.build)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178c6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Vercel](https://img.shields.io/badge/Vercel-000?style=flat-square&logo=vercel&logoColor=white)](https://vercel.com)
[![License: MIT](https://img.shields.io/badge/license-MIT-lightgrey?style=flat-square)](LICENSE)

[![Portfolio preview](public/portfolio-preview.jpg)](https://portfolio.dheerajbuilds.com)

</div>

## About

My personal portfolio: one screen with no scrolling on desktop. Who I am and how to reach me are on the left, and my work is on the right. Below 860px the two columns stack and the page scrolls.

## Features

- **Book a call**: pick a time and book a meeting from a Cal.com calendar without leaving the page.
- **Ask AI**: opens ChatGPT, Claude, Gemini or Perplexity with a ready-made question about me, next to a small mascot that follows your cursor.
- **Light and dark themes**: picked up from your system and set before the page draws, so there's no flash of the wrong theme. The tab icon follows your system too.
- **Built for agents and search engines**: `llms.txt`, JSON-LD, a sitemap and [WebMCP](https://developer.chrome.com/docs/ai/webmcp) tools.
- **Polished details**: buttons press down when clicked, every control has a visible keyboard focus ring, and motion respects the reduced-motion setting.

## Getting started

```sh
npm install
npm run dev        # http://localhost:4321
npm run typecheck  # run before shipping
npm run build
```

Change your name and links in [`src/profile.ts`](src/profile.ts). Guidance for contributors and coding agents is in [AGENTS.md](AGENTS.md).

## Environment

All optional; see [`.env.example`](.env.example).

| Variable | Purpose |
| --- | --- |
| `GOOGLE_SITE_VERIFICATION` | Google Search Console tag |
| `BING_SITE_VERIFICATION` | Bing Webmaster Tools tag |
| `WEBMCP_ORIGIN_TRIAL_TOKEN` | Chrome origin trial token for the WebMCP tools |

The site's address is `site` in [`src/profile.ts`](src/profile.ts). [`public/robots.txt`](public/robots.txt) and `askAiPrompt` name it too.

## Project structure

```
src/
├── pages/          # home, 404, sitemap and llms.txt
├── Base.astro      # head tags and the theme script
├── profile.ts      # name, links, bio, booking and SEO copy
├── Splash.astro    # first-visit intro
├── book.ts         # Cal.com booking panel, loaded on use
├── ask.ts          # Ask AI card, loaded on use
├── mascot.ts       # the Ask AI mascot
└── styles/         # every style and color token
```

## Roadmap

- [x] **Preloader**: a short intro shown on your first visit.
- [ ] **Work**: case studies for the right-hand column.
- [ ] **Interactive red panda mascot**: animations that react to your cursor, clicks and idle time.

## License

[MIT](LICENSE) © Appaji Dheeraj
