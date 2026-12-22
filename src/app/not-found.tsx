import type { Metadata } from "next";
import Link from "next/link";
import { preload } from "react-dom";
import { ArrowLeftIcon } from "./icons";
import { profile } from "./profile";

export const metadata: Metadata = {
  title: { absolute: "404" },
  robots: { index: false, follow: true },
};

// The van sits on the bottom edge with a big fading "404" behind it.
const van = {
  src: "/404/van.webp",
  srcSet: "/404/van-400.webp 400w, /404/van-840.webp 840w, /404/van.webp 1280w",
  // The art uses 72% of the stage height and is capped by the panel width.
  sizes: "(max-width: 860px) calc(100vw - 40px), min(calc(100vw - 60px), calc(108dvh - 245px))",
  width: 1280,
  height: 853,
  alt: "Dheeraj with a coffee and his red panda with a laptop, sitting on the roof of an orange camper van.",
};

export default function NotFound() {
  preload("/404/grass.webp", { as: "image" });

  return (
    <main className="lost">
      <header className="lost-top">
        <Link className="lost-brand" href="/" aria-label={`${profile.siteName} portfolio, home`}>
          <img className="lost-avatar" src="/icon.svg" alt="" width={28} height={28} />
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
          <img {...van} fetchPriority="high" />
        </div>
      </figure>

      {/* The meadow the van stands on, tiled across the full width. */}
      <div className="lost-ground" aria-hidden="true" />
    </main>
  );
}
