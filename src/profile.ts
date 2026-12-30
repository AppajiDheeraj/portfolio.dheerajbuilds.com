// Everything about you that the site shows.
export const profile = {
  name: "Appaji Dheeraj",
  handle: "AppajiDheeraj",
  // Logos are files in src/assets. `inset` adds padding around the mark.
  work: [{ name: "Praxon Informatics", href: "https://www.praxoninfo.com/", logo: "praxon.png", inset: true }],
  upcoming: [{ name: "NatWest Group", href: "https://www.natwestgroup.com/", logo: "natwest-group.png" }],
  campus: [
    { name: "IET NITK", href: "https://iet.nitk.ac.in/", logo: "iet.png", inset: true },
    { name: "WEC NITK", href: "https://webclub.nitk.ac.in/", logo: "wec-nitk.png" },
    { name: "TEDx NITK", href: "https://www.ted.com/tedx/events?q=NITK", logo: "tedx.svg" },
  ],
  // Files are in src/assets/work.
  projects: [
    { title: "Sentinel", summary: "AI purchasing in Slack, with a spending limit", image: "sentinel.jpg", icon: "icons/sentinel.png", href: "https://sentinel-rouge-delta.vercel.app", repo: "https://github.com/AppajiDheeraj/Sentinel" },
    { title: "AgentStack", summary: "200+ tools for AI engineers, in one directory", image: "agentstack.jpg", icon: "icons/agentstack.png", href: "https://agentstack.dheerajbuilds.com", repo: "https://github.com/AppajiDheeraj/agentstack.dheerajbuilds.com" },
    { title: "Meet.AI", summary: "Meetings with AI agents you create", image: "meet-ai.jpg", icon: "icons/meet-ai.svg", href: "https://meetai-pearl.vercel.app", repo: "https://github.com/AppajiDheeraj/meetai" },
  ],
  links: {
    twitter: "https://x.com/AppajiDheeraj",
    linkedin: "https://www.linkedin.com/in/appaji-dheeraj/",
    chat: "https://x.com/messages/compose?screen_name=AppajiDheeraj",
    github: "https://github.com/AppajiDheeraj",
    email: "hello@dheerajbuilds.com",
    resume: "https://drive.google.com/file/d/1EQpTFYGKiIPlnh5FwUUs2c46Hbr-_EQk/view?usp=sharing",
    resumeDownload: "https://drive.google.com/uc?export=download&id=1EQpTFYGKiIPlnh5FwUUs2c46Hbr-_EQk",
    call: "https://cal.com/appajidheeraj",
  },
  site: "https://portfolio.dheerajbuilds.com",
  role: "Product & Brand Designer", // for search engines
  // Shown one at a time under your name.
  roles: ["AI Engineer", "Web Designer", "Web Developer", "Coffee Addict", "Product Designer", "Brand Designer", "Professional Overthinker"],
  siteName: "Dheeraj Builds",
  seoDescription:
    "Appaji Dheeraj is an independent product & brand designer working across web design, web development and AI engineering. " +
    "Shipped work at Praxon Informatics; upcoming intern at NatWest Group.",
  school: { name: "National Institute of Technology Karnataka", alternateName: "NITK", href: "https://www.nitk.ac.in/", logo: "nitk.png" },
  // The question "Ask AI" sends to each assistant.
  askAiPrompt:
    "Tell me about Appaji Dheeraj (@AppajiDheeraj), an independent product and brand designer at NITK who also works on web development and AI engineering. " +
    "Start with https://portfolio.dheerajbuilds.com, then check https://github.com/AppajiDheeraj, " +
    "https://www.linkedin.com/in/appaji-dheeraj/ and https://x.com/AppajiDheeraj. " +
    "Summarize what Appaji builds, where Appaji has worked, and what Appaji seems to care about.",
} as const;

// The Cal.com event behind "Book a call". Apart from `profile`, so the booking script ships only this.
export const booking = { username: "appajidheeraj", eventTypeId: 6403291, eventSlug: "project-discovery", minutes: 20 };
