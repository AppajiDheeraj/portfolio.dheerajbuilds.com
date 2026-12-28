// Temporary: the Agentation feedback toolbar, for development only.
// To remove it, follow "Before launch" in AGENTS.md.
import { Agentation } from "agentation";
import { createElement } from "react";
import { createRoot } from "react-dom/client";

// Start at the bottom left, clear of Ask AI. Drag it anywhere; it remembers.
localStorage["feedback-toolbar-position"] ??= JSON.stringify({ x: 20, y: innerHeight - 64 });

const container = document.body.appendChild(document.createElement("div"));
createRoot(container).render(createElement(Agentation, { endpoint: "http://localhost:4747" }));

// An open <dialog> blocks everything outside it, so the toolbar moves in while one is open.
document.addEventListener(
  "toggle",
  (event) => {
    if (!(event.target instanceof HTMLDialogElement)) return;
    const parent = event.target.open ? event.target : document.body;
    parent.append(document.querySelector("[data-agentation-portal]"));
  },
  true,
);
