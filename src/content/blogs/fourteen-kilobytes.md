---
title: Fitting a page in 14 KB
summary: Why the first round trip matters
description: Every page on this site stays under 14,000 bytes, compressed. Here is where that number comes from, and what it takes to keep it.
section: Building
order: 1
tiles:
  - { icon: box, color: orange }
  - { icon: trip, color: blue }
  - { icon: timer, color: green }
---

## Where the number comes from

A server doesn't send a whole page at once. It sends a small first batch of packets, waits for the browser to say they arrived, and then sends more. That first batch is usually around 14 KB.

If the page fits, the browser can draw it after one round trip. If it doesn't, the visitor waits for another one, and on a slow phone connection that wait is easy to feel.

## What had to go

The biggest saving was the framework. This site is static HTML from Astro, with a few small scripts for the parts that move. The styles sit inside the page, so there is no second request before the first paint.

The booking calendar was the hard part. It is heavier than everything around it, so it lives on a page of its own and loads after the home page is ready.

## Keeping it that way

A limit only works if it is easy to check. This one is a single command:

```sh
npm run build && gzip -9c dist/index.html | wc -c
```

If the number goes over 14,000, something has to come out before anything else goes in.
