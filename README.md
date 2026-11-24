# 3d7tech.com

Website for 3D7 Technologies Limited: AI transformation and change management.

Built with [Astro 5](https://astro.build) as a static site, with React islands for the readiness check, the AI plan tool, the contact form and the chatbot. A small PHP API in `api/` handles leads, the AI plan generator and the chatbot.

## Getting started

```bash
npm ci
npm run dev
```

Open http://localhost:4321/.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Refreshes news headlines, then builds the static site to `dist/` |
| `npm run preview` | Serves `dist/` locally |
| `npm run check` | Astro type check |
| `npm run lint` | Type check, then checks the built site for copy rules, SEO basics and leaked secrets |
| `npm run og` | Re-renders the social sharing image `public/og/default.png` (needs Playwright) |

## Configuration

Copy `.env.example` to `.env` for local builds. All front-end variables are public IDs (`PUBLIC_*`) and are optional. Server secrets for the PHP API are set on the server only; see `DEPLOYMENT.md`.

## Where things live

- Pages: `src/pages/`
- Company facts, services, products, FAQ: `src/data/company.ts`
- Readiness check questions and actions: `src/data/readiness.ts`
- Design tokens: `src/styles/tokens.css`
- News posts: `src/content/news/`
- PHP API: `api/`

See `CLAUDE.md` for architecture notes and `DEPLOYMENT.md` for the server set-up.
