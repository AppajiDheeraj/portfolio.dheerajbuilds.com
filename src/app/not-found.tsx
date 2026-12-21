import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeftIcon } from "./icons";
import { profile } from "./profile";

export const metadata: Metadata = {
  title: { absolute: "404" },
  robots: { index: false, follow: true },
};

// The van sits on the bottom edge with a big fading "404" behind it.
const van = {
  src: "/404/van.webp",
  width: 1510,
  height: 1006,
  alt: "Dheeraj with a coffee and his red panda with a laptop, sitting on the roof of an orange camper van.",
};

export default function NotFound() {
  return (
    <main className="lost">
      <header className="lost-top">
        <Link className="lost-brand" href="/" aria-label={`${profile.siteName} portfolio, home`}>
          <span className="lost-avatar">
            <Image {...profile.avatar} alt="" loading="eager" sizes="28px" />
          </span>
          <span className="lost-wordmark" aria-hidden="true">{profile.siteName}</span>
        </Link>
        <Link className="button button-secondary" href="/">
          <span className="button-content">
            <ArrowLeftIcon className="button-icon" />
            <span>Back to Home</span>
          </span>
        </Link>
      </header>

      <section className="lost-copy">
        <h1 className="lost-title">
          <span className="visually-hidden">404: </span>This page wandered off.
        </h1>
        <p className="lost-sub">The link may be old, or the page has moved. Everything else is where you left it.</p>
      </section>

      <figure className="lost-scene">
        <div className="lost-art">
          <p className="lost-numeral" aria-hidden="true">404</p>
          <Image {...van} preload sizes="(max-width: 860px) 100vw, 900px" />
        </div>
      </figure>

      {/* The meadow the van stands on, tiled across the full width. */}
      <div className="lost-ground" aria-hidden="true" />
    </main>
  );
}
