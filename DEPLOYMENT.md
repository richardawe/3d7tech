# Deployment

3d7tech.com is hosted on cPanel. The live server answers with `Server: nginx`, probably nginx in front of Apache, so `.htaccess` files must be honoured for routing and for the `api/data/` protection to work.

## How a deploy runs

A push to `main` runs `.github/workflows/deploy.yml`:

1. Node 20, `npm ci`, `npm run build` (the `prebuild` step refreshes `src/data/news.json` and keeps the committed copy if the fetch fails).
2. `dist/` is uploaded over FTP to `server-dir: ./`. The FTP account is rooted at `/home/d7tech/public_html`, so `./` is the web root. (`public_html/` here would create a nested `public_html/public_html/`.)
3. `api/` is uploaded to `server-dir: ./api/` with `dangerous-clean-slate: false`.

Server-only files are listed in `exclude`. The action (4.3.0) applies `exclude` to both the upload and the delete list, so these are never uploaded, overwritten or deleted: `api/.htaccess` (secrets), `api/config.php` and everything in `api/data/` (leads, submissions, rate limits and the `data/.htaccess` deny rule). The site step also excludes `api/` and the stray `public_html/` folder. Because `api/data/` is excluded, the repo's `api/data/.htaccess` and `index.html` are no longer uploaded: if they are ever missing on the server, upload them by hand.

**A push to `main` goes live at once.** Work on a branch and open a pull request. `.github/workflows/ci.yml` builds and checks every pull request without deploying.

### GitHub settings

| Name | Type | Used for |
| --- | --- | --- |
| `FTP_SERVER`, `FTP_USERNAME`, `FTP_PASSWORD` | Secret | FTP deploy |
| `VITE_CLARITY_ID` | Secret | Passed to the build as `PUBLIC_CLARITY_ID` (a public ID) |
| `PUBLIC_GA4_ID` | Variable (optional) | Google Analytics 4, loaded only after consent |
| `PUBLIC_CHAT_ENABLED` | Variable (optional) | Set to `true` to show the chatbot. Leave unset while Ollama is not running on the server. |

The old secrets `VITE_API_KEY`, `VITE_PORTAL_ID`, `VITE_FORM_ID` and `VITE_3D_STRATEGY_FORM_ID` are no longer used and should be deleted.

## Server-only settings

Secrets live in `public_html/api/.htaccess` on the server as `SetEnv` lines. This file is **not** in the repo and must never be added to it: the FTP deploy would overwrite the server copy and wipe the secrets.

```apache
SetEnv OPENROUTER_API_KEY sk-or-...
# Optional:
SetEnv OPENROUTER_MODEL particle-ai/particle-1:free
SetEnv OPENROUTER_FALLBACK_MODEL dots-studio/dots-3-note-preview:free
SetEnv OPENROUTER_FALLBACK_MODEL_2 nvidia/nemotron-3.5-lightning:free
SetEnv LEAD_NOTIFY_EMAIL richard.awe@3d7tech.com
SetEnv MAIL_FROM noreply@3d7tech.com
SetEnv LEADS_DIR /home/<cpaneluser>/3d7-leads
SetEnv HUBSPOT_TOKEN <private app token>
```

| Setting | Default | Notes |
| --- | --- | --- |
| `OPENROUTER_API_KEY` | none | Needed by the AI plan tool. `api/config.php` (gitignored) also works. |
| `OPENROUTER_MODEL` | `particle-ai/particle-1:free` | Model for the AI plan tool, called with reasoning off (`reasoning.effort: none`) and `max_tokens` 8192. |
| `OPENROUTER_FALLBACK_MODEL` | `dots-studio/dots-3-note-preview:free` | Tried next if the primary stops at the token limit, returns no content, is rate-limited (429), errors upstream or times out. Each model call is capped at about 10 seconds and the whole model chain at about 28 seconds, then the visitor sees a friendly busy message. |
| `OPENROUTER_FALLBACK_MODEL_2` | `nvidia/nemotron-3.5-lightning:free` | Second fallback, tried the same way if the first fallback fails. From a different provider, so one provider's rate limit does not stop the whole chain. |
| `LEAD_NOTIFY_EMAIL` | `richard.awe@3d7tech.com` | Where new-lead emails go |
| `MAIL_FROM` | `noreply@3d7tech.com` | Must be able to send: set up the mailbox or forwarder, and turn on SPF and DKIM in cPanel Email Deliverability |
| `LEADS_DIR` | `public_html/api/data/` | Put this outside the web root. Create it with `chmod 0750`. |
| `HUBSPOT_TOKEN` | unset | When unset, HubSpot is skipped and leads are only saved and emailed |
| `TURNSTILE_SECRET_KEY` | unset | Cloudflare Turnstile secret for the lead forms. When unset, the token check is skipped (one log warning an hour). Set it only after a build with `PUBLIC_TURNSTILE_SITE_KEY` is live, or every lead is dropped. `api/config.php` may define it instead. |
| `LEAD_HOURLY_CAP` | `30` | Accepted submissions per form (contact, readiness, AI plan) per rolling hour. Over the cap nothing is saved or sent, and one line is logged. |

The Turnstile site key is a build value, not a server one: set the repository variable `PUBLIC_TURNSTILE_SITE_KEY` (Settings, Secrets and variables, Actions, Variables) and redeploy. It is public.

To stop emailing someone, add their address (or its lowercase sha256) on its own line in `suppressed-emails.txt` in the leads directory (`LEADS_DIR`). The lead forms email each address at most once per form per 24 hours, and never one that is suppressed, disposable or has no mail server. `mail()` has no bounce or complaint handling, so bounces must be added to that file by hand.

Both models must be `:free` unless `SetEnv OPENROUTER_ALLOW_PAID 1` is also set, which needs Richard's approval for the spend. `openrouter/free` (a random-model router) is never used. Failures are logged to the PHP error log with the model and the reason, for example `status=finish_reason=length` or `status=rate_limited`.

`api/data/` ships with an `.htaccess` that denies all web access and an empty `index.html`. After a deploy, `https://3d7tech.com/api/data/leads.jsonl` must return 403.

## Routing

`public/.htaccess` (deployed to `public_html/.htaccess`) forces HTTPS on the apex domain, 301s the old SPA URLs (`/aboutUs`, `/contactUs`, `/privacyPolicy`, `/revenue-workflow`, `/aiQuiz`, `/text2AI`, `/Play-v1.0.dmg`), 301s `/sitemap.xml` to `/sitemap-index.xml` (the build must not output a `sitemap.xml`; `npm run lint` checks), serves real files and directories (Astro writes `/about/index.html`), maps extension-less API URLs to `.php`, and serves `/404.html` for missing pages. Apache's DirectorySlash 301s `/about` to `/about/`, which matches the canonical URLs.

## Play download

The `/play/` page has no download button, because `Play-v1.0.dmg` is not in the repo or on the server (`*.dmg` is gitignored). Visitors are sent to `/contact/?topic=play` for early access. Once the .dmg is uploaded to the server, a download button can come back on `src/pages/play.astro`; also remove the `/Play-v1.0.dmg` redirect from `public/.htaccess`.

## Smoke test after a deploy

```bash
for p in / /about /aboutUs /revenue-workflow /nope /favicon.ico /api/data/leads.jsonl /api/data/workflow-submissions.json; do printf "%-36s" "$p"; curl -s -o /dev/null -w "%{http_code} %{content_type} %{redirect_url}\n" "https://3d7tech.com$p"; done
```

Expected: `/` 200, `/about` 301 to `/about/`, `/aboutUs` 301, `/revenue-workflow` 301, `/nope` 404, `/favicon.ico` 200 image, both `/api/data/...` 403. Then submit one test lead, generate one AI plan and open the chatbot.

## Rollback

Restore the backup tarball over `public_html/`. Reverting the merge commit on `main` also redeploys, but it brings back the old SPA bundle that contained the HubSpot token, so prefer the tarball.
