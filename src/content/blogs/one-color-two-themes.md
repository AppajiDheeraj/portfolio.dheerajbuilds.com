---
title: One color, two themes
summary: Dark mode with light-dark()
description: Dark mode often means a second copy of every color. CSS can keep both values on one line instead.
section: Design
order: 2
tiles:
  - { icon: contrast, color: violet }
  - { icon: swatches, color: pink }
  - { icon: switch, color: red }
---

## Both values in one place

The `light-dark()` function takes two colors and uses the one that fits the current theme. Every color on this site is written that way:

```css
--color-page: light-dark(#fcfcfc, #0f0f0f);
--color-heading: light-dark(#202020, #ededed);
--color-body: light-dark(#646464, #a1a1a1);
```

There is no second block of overrides to keep in step. You can't add a light color and forget the dark one, because the line isn't finished without it.

## Switching

The theme button only changes one attribute on the page. That attribute sets `color-scheme`, and every `light-dark()` follows it.

## No flash

The saved theme has to be known before anything is drawn, or a dark page flashes white first. A few lines of script in the head read the choice and set the attribute before the first paint.
