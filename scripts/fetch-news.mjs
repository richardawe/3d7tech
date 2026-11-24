// Fetches UK business and AI adoption headlines from Google News RSS into src/data/news.json.
// Ported from 3d7tech-v2/scripts/fetch-news.js. Runs as the `prebuild` step.
// If every fetch fails (no network, rate limit), the committed src/data/news.json is kept,
// so the build never breaks.
import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data', 'news.json');
const QUERIES = ['"AI adoption" UK business', '"artificial intelligence" UK SMEs', 'AI "North West" business'];
const BASE = 'https://news.google.com/rss/search?hl=en-GB&gl=GB&ceid=GB:en&q=';
const TIMEOUT_MS = 10000;
// Third-party headlines are shown as links. Skip ones that would trip the site's copy checks
// (see scripts/lint-copy.mjs), such as prices or hype words.
const SKIP = /quietly|most people|like a pro|seamless|powerful|cutting-edge|game-chang|\u2192|\u00a3|lorem/i;

function get(url, redirects = 0) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; 3D7NewsBot/1.0)' } }, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location && redirects < 3) {
        res.resume();
        return get(res.headers.location, redirects + 1).then(resolve, reject);
      }
      if (res.statusCode !== 200) {
        res.resume();
        return reject(new Error(`HTTP ${res.statusCode}`));
      }
      let data = '';
      res.setEncoding('utf8');
      res.on('data', (c) => (data += c));
      res.on('end', () => resolve(data));
    });
    req.setTimeout(TIMEOUT_MS, () => req.destroy(new Error('timeout')));
    req.on('error', reject);
  });
}

function decode(str) {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .trim();
}

function parseItems(xml) {
  const items = [];
  const rx = /<item>([\s\S]*?)<\/item>/g;
  let m;
  while ((m = rx.exec(xml)) !== null) {
    const block = m[1];
    const title = decode((block.match(/<title[^>]*>([\s\S]*?)<\/title>/) || [])[1] || '');
    const link = decode((block.match(/<link[^>]*>\s*([\s\S]*?)\s*<\/link>/) || [])[1] || '');
    const pubDate = ((block.match(/<pubDate>([\s\S]*?)<\/pubDate>/) || [])[1] || '').trim();
    const source = decode((block.match(/<source[^>]*>([\s\S]*?)<\/source>/) || [])[1] || '');
    if (!title || !/^https:\/\//.test(link) || link.includes('google.com/search')) continue;
    if (SKIP.test(title)) continue;
    // Google News appends " - Source" to titles; the source is shown separately.
    const cleanTitle = source && title.endsWith(` - ${source}`) ? title.slice(0, -(source.length + 3)) : title;
    const d = new Date(pubDate);
    const ts = Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
    items.push({ title: cleanTitle, link, source, ts });
  }
  return items;
}

const all = [];
for (const q of QUERIES) {
  try {
    const items = parseItems(await get(BASE + encodeURIComponent(q)));
    all.push(...items);
    console.log(`[news] ${q}: ${items.length} items`);
  } catch (err) {
    console.warn(`[news] ${q}: fetch failed (${err.message})`);
  }
}

const seen = new Set();
const items = all
  .filter((i) => (seen.has(i.title) ? false : (seen.add(i.title), true)))
  .sort((a, b) => new Date(b.ts) - new Date(a.ts))
  .slice(0, 12);

if (items.length === 0) {
  console.warn('[news] No items fetched. Keeping the committed src/data/news.json.');
} else {
  fs.writeFileSync(OUT, JSON.stringify({ updated: new Date().toISOString(), items }, null, 2) + '\n');
  console.log(`[news] Saved ${items.length} items to src/data/news.json`);
}
