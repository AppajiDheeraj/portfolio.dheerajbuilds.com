# Portfolio contributor guidance

## Project

Appaji Dheeraj's personal portfolio at dheerajbuilds.com. It is one screen with no page scroll on desktop: identity and contact on the left (~44%), work on the right. Treat it as a finished product. Every pixel is visible at once, so every pixel gets reviewed.

## Stack

- Next.js App Router (`src/app`), React, TypeScript, plain CSS in `src/app/globals.css`. No CSS framework.
- Identity and links live in `src/app/profile.ts`. Change them there, not in JSX.
- Theme is `<html data-theme>`, set before paint by the inline script in `layout.tsx`. Components read it from the DOM; don't mirror it in React state.
- Font: Geist via `next/font/google`, matching ample.studio. Swap through the `--font-sans` variable.
- Run with `npm run dev`; check with `npm run typecheck` and `npm run build`.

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
| Writing or reviewing React/Next.js code | `vercel-react-best-practices` |
| Adding one animation / several in sequence | `animate` / `choreograph` |
| Before calling UI work done | `break-ui`, `mobile-native`, `fix-layout-shift`, `review-animations` |
| Anything that opens and closes | `interrupt-ui` |
| End of a design session | `learn-taste` |

## MCP servers

Project servers are in `.mcp.json` (Claude Code) and `.codex/config.toml` (Codex). Keep the two in sync.

- `chrome-devtools`: drive a real Chrome to screenshot, inspect, and check console and performance.
- `next-devtools`: read live Next.js dev-server errors, routes, and docs.
- `agentation`: receives annotations from the `<Agentation />` toolbar (dev only, bottom-right). When the user says they left feedback, read pending annotations first.

## Commits

One short, imperative line, such as `Add work placeholder`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
