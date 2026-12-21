  <div align="center">

# Appaji Dheeraj

**Product & brand designer** working across web design, web development and AI engineering.

[![Website](https://img.shields.io/badge/portfolio.dheerajbuilds.com-000?style=flat-square&logo=googlechrome&logoColor=white)](https://portfolio.dheerajbuilds.com)
[![Next.js](https://img.shields.io/badge/Next.js_16-000?style=flat-square&logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![React](https://img.shields.io/badge/React_19-149eca?style=flat-square&logo=react&logoColor=white)](https://react.dev)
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
npm run dev        # http://localhost:3000
npm run typecheck  # run before shipping
npm run build
```

Change your name and links in [`src/app/profile.ts`](src/app/profile.ts). Guidance for contributors and coding agents is in [AGENTS.md](AGENTS.md).

## Environment

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SITE_URL` | Sets the base URL for the canonical link, social preview, sitemap, robots, `llms.txt` and JSON-LD. Defaults to `https://portfolio.dheerajbuilds.com`; production builds read it from `.env.production`. |

When the custom domain is reachable over HTTPS, change this value (or override it in Vercel's Production environment) and redeploy.

## Project structure

```
src/app/
├── page.tsx        # the one-screen layout
├── profile.ts      # name, links, bio, booking and SEO copy
├── book-call.tsx   # Cal.com booking panel
├── ask-ai.tsx      # Ask AI card and mascot
├── not-found.tsx   # custom 404
├── icon.svg        # tab icon, switches to white in dark mode
└── globals.css     # every style and color token
```

## Roadmap

- [ ] **Preloader**: a short intro shown on your first visit in each browser tab.
- [ ] **Work**: case studies for the right-hand column.
- [ ] **Interactive red panda mascot**: animations that react to your cursor, clicks and idle time.

## License

[MIT](LICENSE) © Appaji Dheeraj
