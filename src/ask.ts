import { cheer, wake } from "./mascot";
import { profile } from "./profile";
import css from "./styles/ask.css?inline"; // a plain import would put it in the page's HTML

/*
  "Ask AI" corner card. Loaded when the pill is first hovered, focused or clicked. Hover opens
  it after a short delay, a click pins it open, Escape and outside clicks close it, and each
  assistant opens in a new tab with a ready-made question.

  A pocket for the mascot is cut out of the bottom-right corner, as in diegohaz's
  `border-shape` notch. border-shape isn't shipped widely yet, so it's drawn as an SVG.
*/

const OPEN_DELAY = 140;
const CLOSE_DELAY = 380;
// A click this soon after hover opened the card was aimed at opening it, so it pins
// the card. Any later click on the pill closes it.
const PIN_WINDOW = 500;

const q = encodeURIComponent(profile.askAiPrompt);
const assistants = [
  ["ChatGPT", `https://chatgpt.com/?q=${q}&hints=search`, "M9.205 8.658v-2.26c0-.19.072-.333.238-.428l4.543-2.616c.619-.357 1.356-.523 2.117-.523 2.854 0 4.662 2.212 4.662 4.566 0 .167 0 .357-.024.547l-4.71-2.759a.797.797 0 00-.856 0l-5.97 3.473zm10.609 8.8V12.06c0-.333-.143-.57-.429-.737l-5.97-3.473 1.95-1.118a.433.433 0 01.476 0l4.543 2.617c1.309.76 2.189 2.378 2.189 3.948 0 1.808-1.07 3.473-2.76 4.163zM7.802 12.703l-1.95-1.142c-.167-.095-.239-.238-.239-.428V5.899c0-2.545 1.95-4.472 4.591-4.472 1 0 1.927.333 2.712.928L8.23 5.067c-.285.166-.428.404-.428.737v6.898zM12 15.128l-2.795-1.57v-3.33L12 8.658l2.795 1.57v3.33L12 15.128zm1.796 7.23c-1 0-1.927-.332-2.712-.927l4.686-2.712c.285-.166.428-.404.428-.737v-6.898l1.974 1.142c.167.095.238.238.238.428v5.233c0 2.545-1.974 4.472-4.614 4.472zm-5.637-5.303l-4.544-2.617c-1.308-.761-2.188-2.378-2.188-3.948A4.482 4.482 0 014.21 6.327v5.423c0 .333.143.571.428.738l5.947 3.449-1.95 1.118a.432.432 0 01-.476 0zm-.262 3.9c-2.688 0-4.662-2.021-4.662-4.519 0-.19.024-.38.047-.57l4.686 2.71c.286.167.571.167.856 0l5.97-3.448v2.26c0 .19-.07.333-.237.428l-4.543 2.616c-.619.357-1.356.523-2.117.523zm5.899 2.83a5.947 5.947 0 005.827-4.756C22.287 18.339 24 15.84 24 13.296c0-1.665-.713-3.282-1.998-4.448.119-.5.19-.999.19-1.498 0-3.401-2.759-5.947-5.946-5.947-.642 0-1.26.095-1.88.31A5.962 5.962 0 0010.205 0a5.947 5.947 0 00-5.827 4.757C1.713 5.447 0 7.945 0 10.49c0 1.666.713 3.283 1.998 4.448-.119.5-.19 1-.19 1.499 0 3.401 2.759 5.946 5.946 5.946.642 0 1.26-.095 1.88-.309a5.96 5.96 0 004.162 1.713z"],
  ["Claude", `https://claude.ai/new?q=${q}`, "M4.709 15.955l4.72-2.647.08-.23-.08-.128H9.2l-.79-.048-2.698-.073-2.339-.097-2.266-.122-.571-.121L0 11.784l.055-.352.48-.321.686.06 1.52.103 2.278.158 1.652.097 2.449.255h.389l.055-.157-.134-.098-.103-.097-2.358-1.596-2.552-1.688-1.336-.972-.724-.491-.364-.462-.158-1.008.656-.722.881.06.225.061.893.686 1.908 1.476 2.491 1.833.365.304.145-.103.019-.073-.164-.274-1.355-2.446-1.446-2.49-.644-1.032-.17-.619a2.97 2.97 0 01-.104-.729L6.283.134 6.696 0l.996.134.42.364.62 1.414 1.002 2.229 1.555 3.03.456.898.243.832.091.255h.158V9.01l.128-1.706.237-2.095.23-2.695.08-.76.376-.91.747-.492.584.28.48.685-.067.444-.286 1.851-.559 2.903-.364 1.942h.212l.243-.242.985-1.306 1.652-2.064.73-.82.85-.904.547-.431h1.033l.76 1.129-.34 1.166-1.064 1.347-.881 1.142-1.264 1.7-.79 1.36.073.11.188-.02 2.856-.606 1.543-.28 1.841-.315.833.388.091.395-.328.807-1.969.486-2.309.462-3.439.813-.042.03.049.061 1.549.146.662.036h1.622l3.02.225.79.522.474.638-.079.485-1.215.62-1.64-.389-3.829-.91-1.312-.329h-.182v.11l1.093 1.068 2.006 1.81 2.509 2.33.127.578-.322.455-.34-.049-2.205-1.657-.851-.747-1.926-1.62h-.128v.17l.444.649 2.345 3.521.122 1.08-.17.353-.608.213-.668-.122-1.374-1.925-1.415-2.167-1.143-1.943-.14.08-.674 7.254-.316.37-.729.28-.607-.461-.322-.747.322-1.476.389-1.924.315-1.53.286-1.9.17-.632-.012-.042-.14.018-1.434 1.967-2.18 2.945-1.726 1.845-.414.164-.717-.37.067-.662.401-.589 2.388-3.036 1.44-1.882.93-1.086-.006-.158h-.055L4.132 18.56l-1.13.146-.487-.456.061-.746.231-.243 1.908-1.312-.006.006z"],
  ["Gemini", `https://www.google.com/search?udm=50&q=${q}`, "M20.616 10.835a14.147 14.147 0 01-4.45-3.001 14.111 14.111 0 01-3.678-6.452.503.503 0 00-.975 0 14.134 14.134 0 01-3.679 6.452 14.155 14.155 0 01-4.45 3.001c-.65.28-1.318.505-2.002.678a.502.502 0 000 .975c.684.172 1.35.397 2.002.677a14.147 14.147 0 014.45 3.001 14.112 14.112 0 013.679 6.453.502.502 0 00.975 0c.172-.685.397-1.351.677-2.003a14.145 14.145 0 013.001-4.45 14.113 14.113 0 016.453-3.678.503.503 0 000-.975 13.245 13.245 0 01-2.003-.678z", "Google AI Mode"],
  ["Perplexity", `https://www.perplexity.ai/search?q=${q}`, "M19.785 0v7.272H22.5V17.62h-2.935V24l-7.037-6.194v6.145h-1.091v-6.152L4.392 24v-6.465H1.5V7.188h2.884V0l7.053 6.494V.19h1.09v6.49L19.786 0zm-7.257 9.044v7.319l5.946 5.234V14.44l-5.946-5.397zm-1.099-.08l-5.946 5.398v7.235l5.946-5.234V8.965zm8.136 7.58h1.844V8.349H13.46l6.105 5.54v2.655zm-8.982-8.28H2.59v8.195h1.8v-2.576l6.192-5.62zM5.475 2.476v4.71h5.115l-5.115-4.71zm13.219 0l-5.115 4.71h5.115v-4.71z"],
];

document.head.insertAdjacentHTML("beforeend", `<style>${css}</style>`);
const root = document.querySelector<HTMLElement>(".ask")!;
root.insertAdjacentHTML("afterbegin", `
  <div id="ask-pop" class="ask-pop" role="dialog" tabindex="-1" aria-labelledby="ask-title" aria-describedby="ask-desc" inert>
    <svg class="ask-shape" aria-hidden="true"><path /></svg>
    <div class="ask-body">
      <p class="ask-title" id="ask-title">Ask an AI about me</p>
      <p class="ask-desc" id="ask-desc">Opens your favorite assistant with a question about me already typed in.</p>
      <ul class="ask-list" aria-label="Assistants">${assistants.map(([label, href, icon, note]) => `
        <li>
          <a class="ask-link" href="${href}" target="_blank" rel="noopener noreferrer" aria-label="Ask ${label}${note ? ` (${note})` : ""}" title="${label}${note ? ` · ${note}` : ""}">
            <svg viewBox="0 0 24 24" aria-hidden="true" class="ask-logo" fill="currentColor" fill-rule="evenodd"><path d="${icon}" /></svg>
          </a>
        </li>`).join("")}
      </ul>
      <button type="button" class="ask-copy">
        <span class="ask-copy-icon" aria-hidden="true">
          <svg viewBox="0 0 16 16" class="ask-copy-glyph ask-copy-glyph-copy">
            <rect x="5.5" y="5.5" width="8" height="8" rx="2" />
            <path d="M10.5 3.5v-.25A1.75 1.75 0 0 0 8.75 1.5h-5.5A1.75 1.75 0 0 0 1.5 3.25v5.5c0 .97.78 1.75 1.75 1.75h.25" />
          </svg>
          <svg viewBox="0 0 16 16" class="ask-copy-glyph ask-copy-glyph-check"><path d="M3 8.5l3.2 3L13 4.5" /></svg>
        </span>
        <span class="ask-copy-text">
          <span class="ask-copy-label ask-copy-idle">Copy the prompt instead</span>
          <span class="ask-copy-label ask-copy-done" aria-hidden="true">Copied to clipboard</span>
          <span class="ask-copy-label ask-copy-failed" aria-hidden="true">Browser blocked copying</span>
        </span>
      </button>
      <span class="visually-hidden" aria-live="polite"></span>
    </div>
  </div>`);

const $ = <T extends Element = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
const pop = $(".ask-pop");
const trigger = $(".ask-trigger");
const copyButton = $(".ask-copy");
trigger.setAttribute("aria-controls", pop.id);

let open = false;
let pinned = false; // opened by click: hover-out won't close it
let hoverOpenedAt = 0;
let hoverTimer = 0;
let copyTimer = 0;

// The shape follows the card's real size: 18px corners, and a half circle of 22px around the mascot.
new ResizeObserver(() => {
  const { offsetWidth: w, offsetHeight: h } = pop;
  $("svg").setAttribute("width", `${w}`);
  $("svg").setAttribute("height", `${h}`);
  $("path").setAttribute("d", `M18 0H${w - 18}a18 18 0 0 1 18 18v${h - 71.11}a9.11 9.11 0 0 1-15.56 6.44 22 22 0 0 0-31.11 0 22 22 0 0 0 0 31.11 9.11 9.11 0 0 1-6.44 15.56H18a18 18 0 0 1-18-18V18A18 18 0 0 1 18 0Z`);
}).observe(pop);

function setOpen(next: boolean, returnFocus = pop.contains(document.activeElement)) {
  clearTimeout(hoverTimer);
  void pop.offsetWidth; // settle the closed card first, so even the first open animates
  open = next;
  if (!open) {
    pinned = false;
    if (returnFocus) trigger.focus({ preventScroll: true });
  }
  root.toggleAttribute("data-open", open);
  trigger.ariaExpanded = String(open);
  pop.inert = !open;
  wake();
}

/** `at` is when the pointer arrived, so loading this file doesn't add to the delay. */
export function pointerenter(e: PointerEvent, at: number) {
  if (e.pointerType === "touch" || !matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  clearTimeout(hoverTimer); // cancels a pending hover close
  if (open) return; // back inside before it closed: it never left
  hoverTimer = window.setTimeout(() => {
    hoverOpenedAt = performance.now();
    setOpen(true);
  }, OPEN_DELAY - (performance.now() - at));
}

export function pointerleave(e: PointerEvent) {
  if (e.pointerType === "touch" || pinned) return;
  clearTimeout(hoverTimer);
  hoverTimer = window.setTimeout(() => setOpen(false), CLOSE_DELAY);
}

export function click(e: MouseEvent) {
  if (open && (pinned || performance.now() - hoverOpenedAt >= PIN_WINDOW)) return setOpen(false);
  setOpen(true);
  pinned = true;
  if (e.detail === 0) pop.focus({ preventScroll: true }); // opened from the keyboard
}

document.addEventListener("keydown", (e) => {
  if (open && e.key === "Escape") setOpen(false, true);
});
document.addEventListener("pointerdown", (e) => {
  if (open && !root.contains(e.target as Node)) setOpen(false);
});
$(".ask-list").addEventListener("click", (e) => {
  if ((e.target as Element).closest("a")) setOpen(false);
});

// For pages without the async Clipboard API, such as a phone opening the dev server
// over the LAN (plain http). execCommand is deprecated but still the only fallback.
function legacyCopy(text: string) {
  const active = document.activeElement as HTMLElement | null;
  const field = document.createElement("textarea");
  field.value = text;
  field.readOnly = true;
  field.style.cssText = "position:fixed;top:0;left:0;opacity:0;pointer-events:none;font-size:16px";
  document.body.append(field);
  field.select();
  field.setSelectionRange(0, text.length); // iOS ignores select() on a read-only field
  try {
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    field.remove();
    active?.focus({ preventScroll: true });
  }
}

function showStatus(status: "idle" | "copied" | "failed") {
  copyButton.toggleAttribute("data-status", status !== "idle");
  if (status !== "idle") copyButton.dataset.status = status;
  const labels = { idle: "", copied: "Prompt copied", failed: "Couldn’t copy the prompt. Use an assistant link instead." };
  root.querySelectorAll(".ask-copy-label").forEach((label, i) => (label.ariaHidden = Object.keys(labels)[i] === status ? null : "true"));
  $("[aria-live]").textContent = labels[status];
}

copyButton.addEventListener("click", async () => {
  let ok = true;
  try {
    await navigator.clipboard.writeText(profile.askAiPrompt);
  } catch {
    ok = legacyCopy(profile.askAiPrompt);
  }
  showStatus(ok ? "copied" : "failed");
  if (ok) cheer();
  clearTimeout(copyTimer);
  copyTimer = window.setTimeout(showStatus, ok ? 1600 : 2600, "idle");
});
