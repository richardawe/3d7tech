// Renders public/og/default.png (1200x630) from the brand: ink background, the dark-mode 3D7 lockup
// (stepped 7, no paper tile) and the home H1 in Instrument Serif. scripts/make-logo-assets.mjs
// also writes this PNG from public/og/default.svg; use this script if that rasteriser is unavailable. Run with `npm run og` after changing the headline. Needs Playwright
// and Chromium installed locally; the output PNG is committed, so CI does not run this.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Playwright is not a project dependency; use a local or global install (NODE_PATH works with require).
const { chromium } = await import('playwright').catch(() => createRequire(import.meta.url)('playwright'));

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const font = (p) => 'data:font/woff2;base64,' + fs.readFileSync(path.join(root, 'node_modules', p)).toString('base64');
const logo = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(root, 'public/images/logo/logo-dark.svg')).toString('base64');

const html = `<!doctype html><html><head><style>
@font-face { font-family: 'IS'; src: url(${font('@fontsource/instrument-serif/files/instrument-serif-latin-400-normal.woff2')}); }
@font-face { font-family: 'IS'; font-style: italic; src: url(${font('@fontsource/instrument-serif/files/instrument-serif-latin-400-italic.woff2')}); }
@font-face { font-family: 'GM'; src: url(${font('@fontsource/geist-mono/files/geist-mono-latin-400-normal.woff2')}); }
* { margin: 0; box-sizing: border-box; }
body { width: 1200px; height: 630px; background: #0B0E13; color: #F3EFE6; position: relative; overflow: hidden; }
.grid { position: absolute; inset: 0;
  background-image: linear-gradient(to right, rgba(243,239,230,.05) 1px, transparent 1px), linear-gradient(to bottom, rgba(243,239,230,.05) 1px, transparent 1px);
  background-size: 64px 64px; }
.glow { position: absolute; inset: 0;
  background: radial-gradient(520px 380px at 15% 25%, rgba(200,240,74,.18), transparent 70%), radial-gradient(520px 380px at 90% 10%, rgba(255,106,61,.16), transparent 70%); }
.wrap { position: absolute; inset: 72px 80px; display: flex; flex-direction: column; justify-content: space-between; }
.logo { display: inline-flex; width: max-content; }
.logo img { height: 112px; display: block; }
.label { font-family: 'GM'; font-size: 22px; letter-spacing: .14em; text-transform: uppercase; color: #C8F04A; margin-bottom: 20px; }
h1 { font-family: 'IS'; font-weight: 400; font-size: 92px; line-height: 1.02; letter-spacing: -0.01em; max-width: 1000px; }
h1 em { color: #C8F04A; font-style: italic; }
.url { font-family: 'GM'; font-size: 22px; color: #8B93A1; letter-spacing: .06em; }
</style></head><body><div class="grid"></div><div class="glow"></div>
<div class="wrap">
  <div class="logo"><img src="${logo}" alt=""></div>
  <div><p class="label">AI transformation and change management</p>
  <h1>AI transformation your team <em>actually uses</em>.</h1></div>
  <p class="url">3d7tech.com</p>
</div></body></html>`;

const out = path.join(root, 'public/og/default.png');
fs.mkdirSync(path.dirname(out), { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await page.setContent(html, { waitUntil: 'load' });
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: out, type: 'png' });
await browser.close();
console.log('Wrote', path.relative(root, out));
