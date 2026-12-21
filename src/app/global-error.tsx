"use client"; // Replaces the root layout, so it carries its own document and styles.

const css = `
:root { --page: #fcfcfc; --heading: #202020; color-scheme: light; }
@media (prefers-color-scheme: dark) { :root { --page: #0f0f0f; --heading: #ededed; color-scheme: dark; } }
html, body { height: 100%; margin: 0; }
body { display: grid; place-items: center; background: var(--page); color: var(--heading);
  font: 500 clamp(4rem, 12vw, 8rem)/1 ui-sans-serif, system-ui, sans-serif; letter-spacing: -0.04em;
  font-variant-numeric: tabular-nums; }
h1 { margin: 0; font: inherit; }
`;

export default function GlobalError() {
  return (
    <html lang="en">
      <head>
        <title>500</title>
        <meta name="robots" content="noindex" />
        <style dangerouslySetInnerHTML={{ __html: css }} />
      </head>
      <body>
        <h1>500</h1>
      </body>
    </html>
  );
}
