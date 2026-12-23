# Portfolio contributor guidance

## Project

Appaji Dheeraj's personal portfolio at dheerajbuilds.com. It is one screen with no page scroll on desktop: identity and contact on the left (~44%), work on the right. Treat it as a finished product. Every pixel is visible at once, so every pixel gets reviewed.

## Stack

- Astro, static output, TypeScript, plain CSS in `src/styles`. No UI or CSS framework.
- Identity and links live in `src/profile.ts`. Change them there, not in markup.
- Theme is `<html data-theme>`, set before paint by the inline script in `src/Base.astro`. Read it from the DOM.
- Fonts: Geist and Caveat through Astro's Fonts API in `astro.config.ts`. Caveat only ships the letters listed there. Swap Geist through the `--font-sans` variable.
- The booking panel (`src/book.ts`) and Ask AI card (`src/ask.ts`) load on first hover, focus or click. Import their CSS with `?inline`, or Astro puts it in the page's HTML.
- The home page's HTML, CSS and inline scripts must stay under 14 KB gzipped (the `weight` test).
- Run with `npm run dev`; check with `npm run typecheck` and `npm test` (needs the recording below).

## Parity checks

`tests/parity.spec.ts` compares the site with a recording in `tests/baseline` (not in git) and mocks Cal.com, so nothing gets booked. `npm run baseline` records https://portfolio.dheerajbuilds.com, so record the Next.js version before this one replaces it. After an intended change, run `npx playwright test --update-snapshots=changed`.

## Design bar

Reference sites, for feel rather than copying:

- [ample.studio](https://www.ample.studio/): the split layout and avatar card
- [sushant.tech](https://www.sushant.tech/): typography, the inline icon links, and link underlines
- [agentation.com](https://www.agentation.com/), [personia.framer.media](https://personia.framer.media/), [akoder.xyz](https://akoder.xyz/), [manasdutta.com](https://www.manasdutta.com/), [madebyadi.cc](https://madebyadi.cc/)

Rules:

- Desktop (> 860px) must fit in `100dvh` with no scroll. Below that the columns stack and the page scrolls.
- Interactive elements: `scale(0.97)` on `:active`, hover styles only inside `@media (hover: hover) and (pointer: fine)`, honor `prefers-reduced-motion`.
- Colors are CSS variables on `:root` with a `[data-theme="dark"]` override. Never hard-code a color in a component.
- Verify every visual change at 1440×900 and 390×844, in light and dark, and with the keyboard (visible focus ring on every link and button).

## Skills to use

Invoke these by name (`/skill` in Claude Code, `$skill` in Codex) at the matching step:

| When | Skill |
| --- | --- |
| Any UI polish or interaction decision | `emil-design-eng` (the baseline; read it first) |
| Not sure which design skill fits | `ask-emil` |
| Adding one animation / several in sequence | `animate` / `choreograph` |
| Before calling UI work done | `break-ui`, `mobile-native`, `fix-layout-shift`, `review-animations` |
| Anything that opens and closes | `interrupt-ui` |
| End of a design session | `learn-taste` |

## MCP servers

Project servers are in `.mcp.json` (Claude Code) and `.codex/config.toml` (Codex). Keep the two in sync.

- `chrome-devtools`: drive a real Chrome to screenshot, inspect, and check console and performance.
- `agentation`: receives annotations from the `<Agentation />` toolbar (dev only, bottom-right). When the user says they left feedback, read pending annotations first.

## Commits

One short, imperative line, such as `Add work placeholder`.
