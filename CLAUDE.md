# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev       # Astro dev server
npm run build     # Fetch news (prebuild), then static build to dist/
npm run preview   # Serve dist/ locally
npm run check     # astro check (types)
npm run lint      # astro check + scripts/lint-copy.mjs (needs a build first)
npm run og        # Re-render public/og/default.png (needs Playwright installed)
```

Node 20+. One lockfile: `package-lock.json` (CI runs `npm ci`). There is no unit test suite; `npm run lint` checks the built HTML for copy-rule breaches, one H1 per page, unique titles, 150-160 character descriptions, trailing-slash canonicals, parseable JSON-LD and leaked secrets.

## Architecture

The 3D7 Technologies website: an **Astro 5 static site** (`output: 'static'`, `build.format: 'directory'`, `trailingSlash: 'always'`) deployed as files to cPanel (`public_html/`). A small **PHP API** in `api/` is deployed to `public_html/api/`.

- `src/pages/`: one `.astro` file per page. Every page uses `src/layouts/Base.astro` (head, SEO, Organization JSON-LD, nav, footer, mobile action bar, consent banner, chatbot, analytics loader) and ends with a call to action (usually `EndCta.astro`).
- `src/components/`: plain `.astro` components with scoped CSS.
- `src/islands/`: React islands, only where interactivity is needed: `ReadinessCheck`, `AiPlan` (+ `MermaidDiagram`), `ContactForm`, `LeadGate`, `Chatbot`.
- `src/lib/`: client helpers. `lead.ts` (POST to `/api/v1/lead.php` with UTM), `analytics.ts` (consent-aware `track()`), `utm.ts`, `pdf.ts` (jsPDF, loaded on demand), `schema.ts`.
- `src/styles/tokens.css` holds the design tokens; `global.css` holds base styles, buttons, cards and form fields. Use the tokens, not hard-coded colours.

### Sources of truth

- `src/data/company.ts`: company facts, services, products, client projects, FAQ. It also builds the chatbot system prompt and `/llms.txt` + `/llms-full.txt` (`src/pages/llms*.txt.ts`). Change facts here only.
- `src/data/readiness.ts`: readiness questions, scoring bands and the 15 dimension x band actions.
- `src/config/partners.ts`: OpenAI Partner Network wording. Text only. `short` ("Member of the OpenAI Partner Network") is for the home trust strip and the footer; `sentence` (membership and independence from OpenAI) is for About, `/llms.txt`, `/llms-full.txt` and the chatbot. There is no disclaimer or trademark string; do not add one. Never add "certified", "official partner", "endorsed" or the OpenAI logo; set `tier`/`badgeSrc` only after the Partner Portal confirms.
- `src/data/testimonials.ts`: empty by design. The section renders nothing until approved quotes are added.
- `src/content/news/*.md`: "From 3D7" posts (content collection, also `/rss.xml`).
- `src/data/news.json`: third-party headlines written by `scripts/fetch-news.mjs` at build time. The committed copy is kept if the fetch fails.

### Copy rules

UK spelling. No "quietly", "most people", "like a pro", "seamless", "powerful", "cutting-edge", "game-changing", arrows, emoji, prices (except on `/data-leads/` and its Services teaser), or statistics without a source. Write to one reader as "you". `npm run lint` enforces the word list on the built site.

### Analytics and consent

Nothing loads until the visitor clicks Accept (localStorage `3d7_consent` = `1`). Clarity (`PUBLIC_CLARITY_ID`), GA4 (`PUBLIC_GA4_ID`), LinkedIn (`PUBLIC_LINKEDIN_PARTNER_ID`) and the X pixel (`PUBLIC_X_PIXEL_ID`) load only if their ID is set. `PUBLIC_*` values are public; never put a secret in one. The chatbot is off unless `PUBLIC_CHAT_ENABLED=true` at build time (it needs Ollama running on the server).

## Backend API (`api/`)

- `api/lib/bootstrap.php`: shared helpers: `api_env()` (reads SetEnv values, including `REDIRECT_` copies), CORS for `https://3d7tech.com`, `api_data_dir()` (`LEADS_DIR` or `api/data/`), hashed IPs, `flock` rate limits.
- `api/v1/lead.php`: contact, readiness and AI plan leads. Honeypot, 3-second timing check, 5 per IP per 10 minutes, saves to `leads.jsonl`, emails via `mail()`, optional HubSpot upsert when `HUBSPOT_TOKEN` is set.
- `api/v1/generate-workflow.php`: AI plan tool (OpenRouter). The model comes from `OPENROUTER_MODEL` (default `particle-ai/particle-1:free`), then `OPENROUTER_FALLBACK_MODEL` (default `dots-studio/dots-3-note-preview:free`), then `OPENROUTER_FALLBACK_MODEL_2` (default `nvidia/nemotron-3.5-lightning:free`). Each model call is capped at about 10 seconds and the chain at about 28 seconds (after a website fetch of up to 6 seconds), then a friendly busy message. Reasoning is off and `max_tokens` is 8192. Non-`:free` models are refused unless `OPENROUTER_ALLOW_PAID=1`; `openrouter/free` is never used. Called at `https://3d7tech.com/api/v1/generate-workflow`; keep the URL and request shape.
- `api/v1/chat/completions.php`: OpenAI-compatible proxy to Ollama, used by the chatbot. Ollama is not running on the live server, so the chatbot is switched off by default.
- `api/v1/save-strategy.php`: legacy endpoint, kept working.
- `api/data/` is gitignored apart from `.htaccess` (deny all) and `index.html`.

Secrets are read with `getenv()` from `SetEnv` lines in `public_html/api/.htaccess`, which exists only on the server. **Never create `api/.htaccess` in the repo**: the FTP deploy would overwrite the server copy and wipe the secrets.

## Deployment

Push to `main` runs `.github/workflows/deploy.yml` and deploys to production straight away. Work on a branch and open a pull request; `.github/workflows/ci.yml` builds and checks every PR. See `DEPLOYMENT.md`.
