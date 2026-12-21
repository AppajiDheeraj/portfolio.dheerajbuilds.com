// Single source for the identity and links shown on the page.
export const profile = {
  name: "Appaji Dheeraj",
  handle: "AppajiDheeraj",
  avatar: { src: "/profile-pic.webp", width: 1024, height: 1024 },
  description:
    "I’m an independent product & brand designer, and I work across web design, web development and AI engineering. " +
    "I pay close attention to what happens between a click and its result.",
  // Inline bio logos, shown as a fanned stack. Logos fill their tile; `inset` pads
  // transparent marks that would otherwise touch the edge.
  work: [{ name: "Praxon Informatics", href: "https://www.praxoninfo.com/", logo: "/affiliations/praxon.png", inset: true }],
  upcoming: [{ name: "NatWest Group", href: "https://www.natwestgroup.com/", logo: "/affiliations/natwest-group.png" }],
  campus: [
    { name: "IET NITK", href: "https://iet.nitk.ac.in/", logo: "/affiliations/iet.png", inset: true },
    { name: "WEC NITK", href: "https://webclub.nitk.ac.in/", logo: "/affiliations/wec-nitk.png" },
    { name: "TEDx NITK", href: "https://www.ted.com/tedx/events?q=NITK", logo: "/affiliations/tedx.svg" },
  ],
  links: {
    twitter: "https://x.com/AppajiDheeraj",
    linkedin: "https://www.linkedin.com/in/appaji-dheeraj/",
    chat: "https://x.com/messages/compose?screen_name=AppajiDheeraj",
    github: "https://github.com/AppajiDheeraj",
    email: "hello@dheerajbuilds.com",
    resume: "https://drive.google.com/file/d/1EQpTFYGKiIPlnh5FwUUs2c46Hbr-_EQk/view?usp=sharing",
    call: "https://cal.com/appajidheeraj",
  },
  site: "https://portfolio.dheerajbuilds.com",
  // Search and social copy. The title follows "Name — Role | Project".
  role: "Product & Brand Designer",
  siteName: "Dheeraj Builds",
  seoDescription:
    "Appaji Dheeraj is an independent product & brand designer working across web design, web development and AI engineering. " +
    "Shipped work at Praxon Informatics; upcoming intern at NatWest Group.",
  school: { name: "National Institute of Technology Karnataka", alternateName: "NITK", href: "https://www.nitk.ac.in/" },
  // The question the "Ask AI" widget hands to ChatGPT, Claude, Gemini or Perplexity.
  askAiPrompt:
    "Tell me about Appaji Dheeraj (@AppajiDheeraj), an independent product and brand designer at NITK who also works on web development and AI engineering. " +
    "Start with https://portfolio.dheerajbuilds.com, then check https://github.com/AppajiDheeraj, " +
    "https://www.linkedin.com/in/appaji-dheeraj/ and https://x.com/AppajiDheeraj. " +
    "Summarize what Appaji builds, where Appaji has worked, and what Appaji seems to care about.",
  // The Cal.com event the "Book a call" panel reads slots from and books into.
  booking: { username: "appajidheeraj", eventTypeId: 6403291, eventSlug: "project-discovery", minutes: 20 },
} as const;
