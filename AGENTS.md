# Portfolio contributor guidance

## Project

Appaji Dheeraj's personal portfolio at portfolio.dheerajbuilds.com. It is one screen with no page scroll on desktop: identity and contact on the left (~40%), work on the right. Treat it as a finished product. Every pixel gets reviewed.

## Stack

- Astro 7, static output, Tailwind CSS 4. No React and no UI framework (React is installed only for the temporary Agentation toolbar, see "Before launch").
- Keep it simple: one `.astro` file per part of the page, holding its own markup, styles and script. Prefer what the browser and Astro already do over new code or packages.
- Identity and links live in `src/profile.ts`. Change them there, not in markup. `public/llms.txt` is plain text, so update it by hand when they change.
- Colors live in `src/styles/global.css`, each as `light-dark(light, dark)`, and become Tailwind classes such as `text-heading`. The theme is `<html data-theme>`.
- Use Tailwind classes for layout and type. Use a `<style>` block in the component for animations and states that would make a class list hard to read.
- Icons are `.svg` files in `src/icons`, imported as components.
- The booking panel is `src/pages/booking.astro`, a page without `<html>` that `BookCall.astro` fetches after the home page loads. Its CSS is in `src/styles/booking.css` because Astro leaves `<style>` blocks out of such pages.
- The resume is `src/pages/resume-panel.astro`, loaded the same way by `Bio.astro`, and covers the page. Its Tailwind classes are built by `src/styles/resume.css`, so the home page doesn't carry them. Its download button hides a slingshot (`src/slingshot.ts`): a click always downloads.
- Fonts: Geist and Caveat through Astro's Fonts API in `astro.config.ts`. Size text columns in `em`, not `ch`: `ch` changes when the font arrives. Caveat only ships the letters listed there.
- Comments explain why, never what.
- Every page's HTML, CSS and inline scripts must stay under 14,000 bytes gzipped. For the home page: `npm run build && gzip -9c dist/index.html | wc -c`.
- Run with `npm run dev`; check with `npm run typecheck` and `npm run build`.

## Design bar

Reference sites, for feel rather than copying:

- [ample.studio](https://www.ample.studio/): the split layout and avatar card
- [sushant.tech](https://www.sushant.tech/): typography, the inline icon links, and link underlines
- [agentation.com](https://www.agentation.com/), [personia.framer.media](https://personia.framer.media/), [akoder.xyz](https://akoder.xyz/), [manasdutta.com](https://www.manasdutta.com/), [madebyadi.cc](https://madebyadi.cc/)

Rules:

- Desktop (> 860px) must fit in `100dvh` with no page scroll; the work column scrolls inside itself. Below that the columns stack and the page scrolls.
- Interactive elements: `scale(0.97)` on `:active`, hover styles only inside `@media (hover: hover) and (pointer: fine)`, honor `prefers-reduced-motion`.
- Every color needs a light and a dark value, through `light-dark()`. Never hard-code a color for a single theme in a component.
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

Project servers are in `.mcp.json`.

- `chrome-devtools`: drive a real Chrome to screenshot, inspect, and check console and performance.

## Before launch

Agentation is a temporary feedback toolbar that only loads in `npm run dev`. When the owner says the project is finished, remind them and remove it:

1. `npm uninstall agentation react react-dom @types/react @types/react-dom`
2. Delete `src/agentation.ts` and the `<script>` that imports it in `src/layouts/Layout.astro`.
3. Delete this section, the React note under "Stack", and the item in the README roadmap.

Until then, when the owner says they left feedback, read the pending Agentation notes first.

## Commits

One short, imperative line, such as `Add work placeholder`.
