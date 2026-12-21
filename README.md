# dheerajbuilds.com

Personal portfolio. Next.js App Router, one screen, no scroll.

```sh
npm install
npm run dev
```

Open [localhost:3000](http://localhost:3000). Run `npm run typecheck` and `npm run build` before shipping.

Edit name and links in `src/app/profile.ts`. Contributor and agent guidance is in [AGENTS.md](AGENTS.md).

## Environment

`NEXT_PUBLIC_SITE_URL` sets the canonical link, social preview, sitemap, robots, `llms.txt` and JSON-LD URLs (see `src/app/site.ts`). It defaults to `https://portfolio.dheerajbuilds.com`; production builds read it from `.env.production`. When the custom domain is reachable over HTTPS, update that value (or override it in Vercel's Production environment) and redeploy.

## License

[MIT](LICENSE)
