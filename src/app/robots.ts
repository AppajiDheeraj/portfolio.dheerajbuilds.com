import type { MetadataRoute } from "next";
import { siteUrl } from "./site";

// Everything is public, including to AI crawlers; llms.txt is the summary meant for them.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/" },
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}
