import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import { Agentation } from "agentation";
import { profile } from "./profile";
import "./globals.css";

// Geist, matching ample.studio's buttons and type. Swap faces through the --font-sans variable.
const sans = Geist({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-sans" });

export const metadata: Metadata = {
  // Canonical and social preview URLs resolve against this origin.
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL?.trim() || "http://localhost:3000"),
  title: profile.name,
  description: profile.description,
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fcfcfc" },
    { media: "(prefers-color-scheme: dark)", color: "#0f0f0f" },
  ],
};

// Runs before first paint so a saved or system dark theme never flashes light.
const themeScript = `var root=document.documentElement,t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";try{var saved=localStorage.getItem("theme");if(saved==="light"||saved==="dark")t=saved}catch(e){}root.dataset.theme=t;root.classList.toggle("dark",t==="dark");`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={sans.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        {children}
        {process.env.NODE_ENV === "development" ? <Agentation endpoint="http://localhost:4747" /> : null}
      </body>
    </html>
  );
}
