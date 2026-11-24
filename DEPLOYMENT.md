# Deployment

3d7tech.com is hosted on cPanel. The live server answers with `Server: nginx`, probably nginx in front of Apache, so `.htaccess` files must be honoured for routing and for the `api/data/` protection to work.

## How a deploy runs

A push to `main` runs `.github/workflows/deploy.yml`:

1. Node 20, `npm ci`, `npm run build` (the `prebuild` step refreshes `src/data/news.json` and keeps the committed copy if the fetch fails).
2. `dist/` is uploaded to `public_html/` over FTP.
3. `api/` is uploaded to `public_html/api/` over FTP with `dangerous-clean-slate: false`. Lead and submission files in `data/` are excluded, so server data is never overwritten.

**A push to `main` goes live at once.** Work on a branch and open a pull request. `.github/workflows/ci.yml` builds and checks every pull request without deploying.

### GitHub settings

| Name | Type | Used for |
| --- | --- | --- |
| `FTP_SERVER`, `FTP_USERNAME`, `FTP_PASSWORD` | Secret | FTP deploy |
| `VITE_CLARITY_ID` | Secret | Passed to the build as `PUBLIC_CLARITY_ID` (a public ID) |
| `PUBLIC_GA4_ID` | Variable (optional) | Google Analytics 4, loaded only after consent |

The old secrets `VITE_API_KEY`, `VITE_PORTAL_ID`, `VITE_FORM_ID` and `VITE_3D_STRATEGY_FORM_ID` are no longer used and should be deleted.

## Server-only settings

Secrets live in `public_html/api/.htaccess` on the server as `SetEnv` lines. This file is **not** in the repo and must never be added to it: the FTP deploy would overwrite the server copy and wipe the secrets.

```apache
SetEnv OPENROUTER_API_KEY sk-or-...
# Optional:
SetEnv LEAD_NOTIFY_EMAIL richard.awe@3d7tech.com
SetEnv MAIL_FROM noreply@3d7tech.com
SetEnv LEADS_DIR /home/<cpaneluser>/3d7-leads
SetEnv HUBSPOT_TOKEN <private app token>
```

| Setting | Default | Notes |
| --- | --- | --- |
| `OPENROUTER_API_KEY` | none | Needed by the AI plan tool. `api/config.php` (gitignored) also works. |
| `LEAD_NOTIFY_EMAIL` | `richard.awe@3d7tech.com` | Where new-lead emails go |
| `MAIL_FROM` | `noreply@3d7tech.com` | Must be able to send: set up the mailbox or forwarder, and turn on SPF and DKIM in cPanel Email Deliverability |
| `LEADS_DIR` | `public_html/api/data/` | Put this outside the web root. Create it with `chmod 0750`. |
| `HUBSPOT_TOKEN` | unset | When unset, HubSpot is skipped and leads are only saved and emailed |

`api/data/` ships with an `.htaccess` that denies all web access and an empty `index.html`. After a deploy, `https://3d7tech.com/api/data/leads.jsonl` must return 403.

## Routing

`public/.htaccess` (deployed to `public_html/.htaccess`) forces HTTPS on the apex domain, 301s the old SPA URLs (`/aboutUs`, `/contactUs`, `/privacyPolicy`, `/revenue-workflow`, `/aiQuiz`, `/text2AI`, `/Play-v1.0.dmg`), serves real files and directories (Astro writes `/about/index.html`), maps extension-less API URLs to `.php`, and serves `/404.html` for missing pages. Apache's DirectorySlash 301s `/about` to `/about/`, which matches the canonical URLs.

## Play download

The `/play/` page has no download button, because `Play-v1.0.dmg` is not in the repo or on the server (`*.dmg` is gitignored). Visitors are sent to `/contact/?topic=play` for early access. Once the .dmg is uploaded to the server, a download button can come back on `src/pages/play.astro`; also remove the `/Play-v1.0.dmg` redirect from `public/.htaccess`.

## Smoke test after a deploy

```bash
for p in / /about /aboutUs /revenue-workflow /nope /favicon.ico /api/data/leads.jsonl /api/data/workflow-submissions.json; do printf "%-36s" "$p"; curl -s -o /dev/null -w "%{http_code} %{content_type} %{redirect_url}\n" "https://3d7tech.com$p"; done
```

Expected: `/` 200, `/about` 301 to `/about/`, `/aboutUs` 301, `/revenue-workflow` 301, `/nope` 404, `/favicon.ico` 200 image, both `/api/data/...` 403. Then submit one test lead, generate one AI plan and open the chatbot.

## Rollback

Restore the backup tarball over `public_html/`. Reverting the merge commit on `main` also redeploys, but it brings back the old SPA bundle that contained the HubSpot token, so prefer the tarball.
