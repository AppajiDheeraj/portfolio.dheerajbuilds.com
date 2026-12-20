import { profile } from "./profile";

// The one origin for canonical, Open Graph, sitemap, robots, llms.txt and JSON-LD URLs.
// Production reads it from .env.production; flip that file when the custom domain serves this site.
export const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL?.trim() || profile.site).replace(/\/$/, "");
