import { profile } from "../profile";
import { siteUrl } from "../site";

// https://llmstxt.org: an H1, a blockquote summary, then H2 sections of annotated links.
export const dynamic = "force-static";

const list = (items: readonly { name: string; href: string }[]) => items.map(({ name, href }) => `- [${name}](${href})`).join("\n");

const body = `# ${profile.name}

> ${profile.name} (@${profile.handle}) is a ${profile.role.toLowerCase()} studying at ${profile.school.name} (${profile.school.alternateName}). ${profile.description}

${profile.name} has shipped work at ${profile.work.map((o) => o.name).join(", ")}, is an upcoming intern at ${profile.upcoming.map((o) => o.name).join(", ")}, and builds with the ${profile.campus.map((o) => o.name).join(", ")} student clubs. The favorite part of the work is getting a rough idea into someone's hands and seeing where they get stuck.

## Profiles

- [Portfolio](${siteUrl}): the one-page portfolio this file describes
- [GitHub](${profile.links.github}): code and open source work
- [LinkedIn](${profile.links.linkedin}): experience and education
- [X](${profile.links.twitter}): writing and updates, @${profile.handle}
- [Résumé](${profile.links.resume}): PDF résumé

## Contact

- [Email](mailto:${profile.links.email}): ${profile.links.email}
- [Book a call](${profile.links.call}): ${profile.booking.minutes}-minute project discovery call
- [Message on X](${profile.links.chat}): direct message

## Work

${list(profile.work)}

## Upcoming

${list(profile.upcoming)}

## Optional

${list(profile.campus)}
`;

export function GET() {
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
