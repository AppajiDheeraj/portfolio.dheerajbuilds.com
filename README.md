# Dheeraj's Portfolio

Personal portfolio website built with Next.js, React, and Tailwind CSS.

## Getting started

Install dependencies and start the development server:

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to view the site.

## Scripts

- `npm run dev` — start the development server
- `npm run build` — create a production build
- `npm run start` — serve the production build
- `npm run lint` — run ESLint

## Environment

Set `NEXT_PUBLIC_SITE_URL` in `.env` to override the local development default of `http://localhost:3000`. Production builds default to the public site URL in `.env.production`.

Next.js uses `NEXT_PUBLIC_SITE_URL` for the canonical link and social preview URLs. When the custom domain is reachable over HTTPS, update the value in `.env.production` or override it in Vercel's Production environment, then redeploy.

## License

This project is licensed under the [MIT License](LICENSE).
