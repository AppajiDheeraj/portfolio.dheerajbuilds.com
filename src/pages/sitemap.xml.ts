import { profile } from "../profile";

const url = (path: string, priority: number) => `<url>
<loc>${profile.site}${path}</loc>
<lastmod>${new Date().toISOString()}</lastmod>
<changefreq>monthly</changefreq>
<priority>${priority}</priority>
</url>`;

export const GET = () =>
  new Response(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${url("", 1)}
${url("/llms.txt", 0.5)}
</urlset>
`);
