import type { Metadata } from "next";
import Image from "next/image";
import { DocIcon, GitHubIcon, MailIcon, VideoIcon, XIcon } from "./icons";
import { profile } from "./profile";
import { ThemeToggle } from "./theme-toggle";
import { ContactButton } from "./contact-button";

const title = "Dheeraj Builds | Portfolio";
const description = "Dheeraj’s personal portfolio. Make it with intention.";
const socialImage = {
  url: "/portfolio-preview.png",
  width: 1671,
  height: 941,
  alt: "Illustration of Dheeraj with a red panda and the words “Make it with intention.”",
};

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  authors: [{ name: "Dheeraj" }],
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    url: "/",
    siteName: "Dheeraj Builds",
    title,
    description,
    images: [{ ...socialImage, type: "image/png" }],
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
    images: [{ url: socialImage.url, alt: socialImage.alt }],
  },
};

const external = { target: "_blank", rel: "noopener noreferrer" } as const;

type Org = { name: string; href: string; logo: string; inset?: boolean };

// Personia's fan: overlapping tilted tiles that spread apart while the stack is hovered.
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

export default function Home() {
  const { links } = profile;

  return (
    <main className="shell">
      <section className="intro" aria-label="About">
        <header className="intro-top">
          <div className="profile-identity">
            <div className="avatar">
              <Image {...profile.avatar} alt="" loading="eager" />
            </div>
            <div className="identity">
              <h1 className="name">
                <a className="identity-link" href={links.linkedin} {...external}>{profile.name}</a>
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
          <ContactButton href={links.call} variant="primary" icon={<VideoIcon className="button-icon button-icon-video" />}>
            Book a call
          </ContactButton>
        </div>

        <div className="bio">
          <p>
            I build software and pay close attention to what happens between a click and its
            result. I’ve shipped work at <LogoStack items={profile.work} />, I’m an upcoming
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
    </main>
  );
}
