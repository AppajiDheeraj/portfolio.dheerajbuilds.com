  <div align="center">

# Appaji Dheeraj

**Product & brand designer** working across web design, web development and AI engineering.

[![Website](https://img.shields.io/badge/portfolio.dheerajbuilds.com-000?style=flat-square&logo=googlechrome&logoColor=white)](https://portfolio.dheerajbuilds.com)
[![Astro](https://img.shields.io/badge/Astro_7-BC52EE?style=flat-square&logo=astro&logoColor=white)](https://astro.build)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![Vercel](https://img.shields.io/badge/Vercel-000?style=flat-square&logo=vercel&logoColor=white)](https://vercel.com)
[![License: MIT](https://img.shields.io/badge/license-MIT-lightgrey?style=flat-square)](LICENSE)

[![Portfolio preview](public/portfolio-preview.jpg)](https://portfolio.dheerajbuilds.com)

</div>

## About

My personal portfolio: one screen on desktop, where only the work column scrolls. Who I am and how to reach me are on the left, and my work is on the right. Below 860px the two columns stack and the page scrolls.

## Features

- **Book a call**: pick a time and book a meeting from a Cal.com calendar without leaving the page.
- **Ask AI**: opens ChatGPT, Claude, Gemini or Perplexity with a ready-made question about me, next to a small mascot that follows your cursor.
- **Light and dark themes**: picked up from your system and set before the page draws, so there's no flash of the wrong theme.
- **Built for agents and search engines**: `llms.txt`, JSON-LD and a sitemap.
- **Polished details**: buttons press down when clicked, every control has a visible keyboard focus ring, and motion respects the reduced-motion setting.

## Getting started

```sh
npm install
npm run dev        # http://localhost:4321
npm run typecheck  # run before shipping
npm run build
```

Change your name and links in [`src/profile.ts`](src/profile.ts). Guidance for contributors and coding agents is in [AGENTS.md](AGENTS.md).

The site's address is `site` in [`src/profile.ts`](src/profile.ts). [`public/robots.txt`](public/robots.txt), [`public/llms.txt`](public/llms.txt) and `askAiPrompt` name it too.

## Project structure

```
src/
├── pages/          # home, 404, and the booking and resume panels
├── layouts/        # the <head> and theme script shared by every page
├── components/
│   ├── Hero        # portrait, name and the two buttons
│   ├── Bio         # the text, with LogoStack for the logos
│   ├── BookCall    # booking button; loads pages/booking.astro after the page
│   ├── Work        # project covers and links
│   ├── AskAI       # Ask AI card, with Mascot
│   ├── Splash      # page-load intro
│   └── ...         # Button, Cup, HandNote, Role, Seo, ThemeToggle
├── icons/          # .svg files, imported as components
├── styles/         # Tailwind setup, shared colors, and the CSS for the two panels
├── cal.ts          # the two Cal.com requests
├── slingshot.ts    # the resume download's hidden slingshot
└── profile.ts      # name, links, booking and SEO copy
```

## Roadmap

- [x] **Preloader**: a short intro shown on every page load.
- [ ] **Work**: case studies for the right-hand column.
- [ ] **Interactive red panda mascot**: animations that react to your cursor, clicks and idle time.
- [ ] **Before launch**: remove the Agentation dev toolbar and React (steps in [AGENTS.md](AGENTS.md)).

## License

[MIT](LICENSE) © Appaji Dheeraj
