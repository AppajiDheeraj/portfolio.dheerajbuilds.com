import { profile } from "./profile";

// WebMCP (https://developer.chrome.com/docs/ai/webmcp): exposes this page's facts and
// controls as tools a browser agent can call, instead of scraping the DOM.
declare function setTheme(theme: string): void; // in Base.astro

type Tool = {
  name: string;
  description: string;
  inputSchema: object;
  annotations?: { readOnlyHint?: boolean };
  execute: (input: Record<string, unknown>) => Promise<unknown>;
};
export type ModelContext = { registerTool: (tool: Tool) => Promise<void> | void };

const emptySchema = { type: "object", properties: {} };

const tools: Tool[] = [
  {
    name: "get_profile",
    description: `Who ${profile.name} is: role, school, where they have worked, and the clubs they build with.`,
    inputSchema: emptySchema,
    annotations: { readOnlyHint: true },
    execute: async () => ({
      name: profile.name,
      handle: `@${profile.handle}`,
      role: profile.role,
      summary: profile.seoDescription,
      school: profile.school.name,
      work: profile.work.map(({ name, href }) => ({ name, url: href })),
      upcoming: profile.upcoming.map(({ name, href }) => ({ name, url: href })),
      clubs: profile.campus.map(({ name, href }) => ({ name, url: href })),
    }),
  },
  {
    name: "get_contact_options",
    description: `Ways to reach ${profile.name}: email, a bookable ${profile.booking.minutes}-minute call, X messages, and profile links.`,
    inputSchema: emptySchema,
    annotations: { readOnlyHint: true },
    execute: async () => ({
      email: profile.links.email,
      bookCall: profile.links.call,
      messageOnX: profile.links.chat,
      github: profile.links.github,
      linkedin: profile.links.linkedin,
      x: profile.links.twitter,
      resume: profile.links.resume,
    }),
  },
  {
    name: "set_theme",
    description: "Switch the portfolio between its light and dark color themes.",
    inputSchema: {
      type: "object",
      properties: { theme: { type: "string", enum: ["light", "dark"], description: "The theme to show." } },
      required: ["theme"],
    },
    execute: async ({ theme }) => {
      if (theme !== "light" && theme !== "dark") return "Theme must be light or dark.";
      setTheme(theme);
      return `Switched to the ${theme} theme.`;
    },
  },
];

export function register(modelContext: ModelContext) {
  // An unsupported or rejected tool should never break the page.
  tools.forEach(async (tool) => { try { await modelContext.registerTool(tool); } catch {} });
}
