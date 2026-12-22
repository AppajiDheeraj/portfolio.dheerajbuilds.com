import type { Metadata } from "next";
import Image from "next/image";
import { DocIcon, GitHubIcon, MailIcon, XIcon } from "./icons";
import { profile } from "./profile";
import { siteUrl } from "./site";
import { Splash } from "./splash";
import { ThemeToggle } from "./theme-toggle";
import { ContactButton } from "./contact-button";
import { BookCall } from "./book-call";
import { AskAI } from "./ask-ai";

const title = `${profile.name} | Product Designer and Builder`;
const description = profile.seoDescription;
const socialImage = {
  url: "/portfolio-preview.jpg",
  width: 1671,
  height: 941,
  alt: "Illustration of Dheeraj with a red panda and the words “Make it with intention.”",
};

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: "/", types: { "text/plain": "/llms.txt" } },
  openGraph: {
    type: "profile",
    url: "/",
    siteName: profile.siteName,
    locale: "en_US",
    title,
    description,
    firstName: "Appaji",
    lastName: "Dheeraj",
    username: profile.handle,
    images: [{ ...socialImage, type: "image/jpeg" }],
  },
  twitter: {
    card: "summary_large_image",
    site: `@${profile.handle}`,
    creator: `@${profile.handle}`,
    title,
    description,
    images: [{ url: socialImage.url, alt: socialImage.alt }],
  },
};

// ProfilePage + Person, so search engines and LLMs tie this site to the same identity
// as the GitHub, LinkedIn and X profiles in sameAs.
const jsonLd = {
  "@context": "https://schema.org",
  "@type": "ProfilePage",
  url: siteUrl,
  name: title,
  mainEntity: {
    "@type": "Person",
    "@id": `${siteUrl}/#person`,
    name: profile.name,
    alternateName: [profile.handle, "Dheeraj"],
    url: siteUrl,
    image: `${siteUrl}${profile.avatar.src}`,
    description: profile.seoDescription,
    jobTitle: profile.role,
    email: `mailto:${profile.links.email}`,
    alumniOf: { "@type": "CollegeOrUniversity", name: profile.school.name, alternateName: profile.school.alternateName, url: profile.school.href },
    worksFor: profile.work.map(({ name, href }) => ({ "@type": "Organization", name, url: href })),
    memberOf: profile.campus.map(({ name, href }) => ({ "@type": "Organization", name, url: href })),
    sameAs: [profile.links.github, profile.links.linkedin, profile.links.twitter, profile.links.call],
  },
};

const external = { target: "_blank", rel: "noopener noreferrer" } as const;

type Org = { name: string; href: string; logo: string; inset?: boolean };

// Fan stack: overlapping tilted tiles that spread apart while the stack is hovered.
function LogoStack({ items }: { items: readonly Org[] }) {
  return (
    <span className="logo-stack">
      {items.map(({ name, href, logo, inset }) => (
        <a key={name} className="logo-tile" href={href} aria-label={name} {...external}>
          <span className="logo-frame">
            <Image src={logo} width={48} height={48} alt="" className={inset ? "logo-inset" : undefined} />
          </span>
          <span className="logo-name" aria-hidden="true">{name}</span>
        </a>
      ))}
    </span>
  );
}

// A margin note in pen: "Okay" is struck out and corrected to "Obsessed", pointing at the portrait.
function HandNote() {
  return (
    <div className="hand-note" aria-hidden="true">
      <span className="hand-note-line">
        <span className="hand-note-fix">
          <span className="hand-note-struck">Okay</span>
          <span className="hand-note-correction">Obsessed</span>
        </span>{" "}
        with details
      </span>
      <svg className="hand-note-arrow" viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path pathLength={1} d="M34 4c1 15-5 26-21 30" />
        <path pathLength={1} d="m22 37-9-3 7.5-8" />
      </svg>
    </div>
  );
}

export default function Home() {
  const { links } = profile;

  return (
    <main className="shell">
      <Splash />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <section className="intro" aria-label="About">
        <header className="intro-top">
          <div className="profile-identity">
            <div className="avatar-anchor">
              <div className="avatar">
                {/* Sized for the intro, where the face crop draws it at about twice its size here. */}
                <Image {...profile.avatar} alt="" loading="eager" quality={90} sizes="(max-width: 860px) 165px, 232px" />
              </div>
              <HandNote />
            </div>
            <div className="identity">
              <h1 className="name">
                <a className="identity-link" href={links.linkedin} {...external}>
                  {/* The intro flies the last word of the name into place, then brings in the rest. */}
                  <span className="name-lead">{profile.name.slice(0, profile.name.lastIndexOf(" "))}</span>{" "}
                  <span className="name-word">{profile.name.slice(profile.name.lastIndexOf(" ") + 1)}</span>
                </a>
              </h1>
              <p className="handle">
                <a className="identity-link" href={links.twitter} {...external}>@{profile.handle.toLowerCase()}</a>
              </p>
            </div>
          </div>
          <ThemeToggle />
        </header>

        <div className="actions">
          <ContactButton href={links.chat} variant="secondary" icon={<XIcon className="button-icon" />}>
            Let’s chat
          </ContactButton>
          <BookCall />
        </div>

        <div className="bio">
          <p>
            I’m an independent product &amp; brand designer, and I work across web design, web
            development and AI engineering. I pay close attention to what happens between a
            click and its result. I’ve shipped work at <LogoStack items={profile.work} />, I’m an upcoming
            intern at <LogoStack items={profile.upcoming} />, and I build with student clubs
            like <LogoStack items={profile.campus} /> at NITK.
          </p>
          <p>
            My favorite part is getting a rough idea into someone’s hands and seeing where they
            get stuck.
          </p>
          <p>
            See my code on{" "}
            <span className="nowrap">
              <GitHubIcon className="inline-icon" />
              <a className="link" href={links.github} {...external}>GitHub</a>
            </span>
            , email me at{" "}
            <span className="nowrap">
              <MailIcon className="inline-icon" />
              <a className="link" href={`mailto:${links.email}`}>{links.email}</a>
            </span>
            , or read my{" "}
            <span className="nowrap">
              <DocIcon className="inline-icon" />
              <a className="link" href={links.resume} {...external}>résumé</a>
            </span>
            .
          </p>
        </div>

        <hr className="divider" />
      </section>

      <section className="showcase" aria-label="Work">
        <div className="placeholder">
          <span className="placeholder-label">Work coming soon</span>
        </div>
      </section>

      <AskAI />
    </main>
  );
}
