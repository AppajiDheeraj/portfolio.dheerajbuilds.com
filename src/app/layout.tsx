import type { Metadata, Viewport } from "next";
import { Caveat, Geist } from "next/font/google";
import { Agentation } from "agentation";
import { profile } from "./profile";
import { siteUrl } from "./site";
import { splashGate } from "./splash";
import { WebMCP } from "./webmcp";
import "./globals.css";

// Geist for all UI type. Swap faces through the --font-sans variable.
const sans = Geist({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-sans" });
// Caveat for the handwritten note beside the avatar.
const hand = Caveat({ subsets: ["latin"], weight: ["400"], variable: "--font-hand" });

// Search engine ownership tokens, set per deployment. Empty values render nothing.
const verification: Metadata["verification"] = {
  google: process.env.GOOGLE_SITE_VERIFICATION?.trim() || undefined,
  other: process.env.BING_SITE_VERIFICATION?.trim() ? { "msvalidate.01": process.env.BING_SITE_VERIFICATION.trim() } : undefined,
};

export const metadata: Metadata = {
  // Canonical and social preview URLs resolve against the production origin, not the preview host.
  metadataBase: new URL(siteUrl),
  title: { default: `${profile.name} — ${profile.role} | ${profile.siteName}`, template: `%s | ${profile.siteName}` },
  description: profile.seoDescription,
  applicationName: profile.siteName,
  authors: [{ name: profile.name, url: siteUrl }],
  creator: profile.name,
  verification,
  alternates: { types: { "text/plain": "/llms.txt" } },
};

export const viewport: Viewport = {
  // Paint under the notch and home bar; globals.css pads content back with env(safe-area-inset-*).
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fcfcfc" },
    { media: "(prefers-color-scheme: dark)", color: "#0f0f0f" },
  ],
};

// Runs before first paint so a saved or system dark theme never flashes light.
const themeScript = `var root=document.documentElement,t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";try{var saved=localStorage.getItem("theme");if(saved==="light"||saved==="dark")t=saved}catch(e){}root.dataset.theme=t;root.classList.toggle("dark",t==="dark");${splashGate}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${hand.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        {children}
        <WebMCP />
        {process.env.NODE_ENV === "development" ? <Agentation endpoint="http://localhost:4747" /> : null}
      </body>
    </html>
  );
}
