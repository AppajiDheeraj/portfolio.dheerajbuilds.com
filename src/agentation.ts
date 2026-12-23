import { Agentation } from "agentation";
import { createElement } from "react";
import { createRoot } from "react-dom/client";

// The feedback toolbar, in `npm run dev` only.
createRoot(document.body.appendChild(document.createElement("div"))).render(createElement(() => Agentation({ endpoint: "http://localhost:4747" })));
