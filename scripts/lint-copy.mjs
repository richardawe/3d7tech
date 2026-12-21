// Checks the built site in dist/ for copy-rule breaches, SEO basics and leaked secrets.
// Run after `npm run build`:  npm run lint
import fs from 'node:fs';
import path from 'node:path';

const DIST = path.resolve('dist');
if (!fs.existsSync(DIST)) {
  console.error('dist/ not found. Run `npm run build` first.');
  process.exit(1);
}

const walk = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : [p];
  });
const files = walk(DIST);
const rel = (f) => path.relative(DIST, f);

// Copy rules (section 9 of the rebuild brief). Checked on visible text only: tags, scripts and
// styles are stripped first, so CSS classes or code cannot trigger a false hit.
// TODO and RICHARD are matched case-sensitively, so "Todoist" and "Richard Awe" are fine.
const BANNED =
  /quietly|most people|like a pro|seamless|powerful|cutting-edge|game-chang|→|£|TODO|RICHARD|lorem|Docuhelp|gbr\.ltd|JRS|text2AI|aiQuiz|pat-na1|VITE_API_KEY/gi;
const CASE_SENSITIVE = new Set(['TODO', 'RICHARD']);
// Secrets must not appear anywhere in the output, including scripts.
const SECRETS = /pat-na1|VITE_API_KEY|hubapi|VITE_PORTAL_ID|VITE_FORM_ID|VITE_3D_STRATEGY_FORM_ID/g;

const problems = [];
const titles = new Map();
const descriptions = new Map();

const visibleText = (html) =>
  html
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&quot;/g, '"');

for (const f of files) {
  const r = rel(f);
  const ext = path.extname(f);
  if (!['.html', '.txt', '.xml', '.js', '.json', '.css'].includes(ext)) continue;
  const src = fs.readFileSync(f, 'utf8');

  for (const m of src.matchAll(SECRETS)) problems.push(`${r}: secret pattern "${m[0]}"`);
  if (!['.html', '.txt', '.xml'].includes(ext)) continue;

  // Meta tags carry copy too, so include their content attributes.
  const metaCopy = [...src.matchAll(/<meta[^>]+content="([^"]*)"/g)].map((m) => m[1]).join(' ');
  const text = ext === '.html' ? visibleText(src) + ' ' + metaCopy : src;
  for (const m of text.matchAll(BANNED)) {
    // Prices are allowed only where they are the point: the privacy policy, the data leads page and its
    // Services teaser.
    if (m[0] === '£' && (r.startsWith('privacy') || r.startsWith('data-leads') || r.startsWith('services'))) continue;
    if (CASE_SENSITIVE.has(m[0].toUpperCase()) && m[0] !== m[0].toUpperCase()) continue;
    const at = Math.max(0, m.index - 40);
    problems.push(`${r}: banned "${m[0]}" in "...${text.slice(at, m.index + 40).replace(/\s+/g, ' ')}..."`);
  }

  if (ext !== '.html') continue;

  const h1s = (src.match(/<h1[\s>]/g) || []).length;
  if (h1s !== 1) problems.push(`${r}: expected one <h1>, found ${h1s}`);

  const title = (src.match(/<title>([^<]*)<\/title>/) || [])[1];
  if (!title) problems.push(`${r}: missing <title>`);
  else if (titles.has(title)) problems.push(`${r}: duplicate title (also ${titles.get(title)})`);
  else titles.set(title, r);

  const desc = (src.match(/<meta name="description" content="([^"]*)"/) || [])[1];
  if (!desc) problems.push(`${r}: missing meta description`);
  else {
    const plain = desc.replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"');
    // /data-leads/ uses an approved 171-character description; every other page keeps the 150-160 rule.
    const maxLen = r.startsWith('data-leads') ? 175 : 160;
    if (plain.length < 150 || plain.length > maxLen) problems.push(`${r}: description is ${plain.length} characters (want 150-${maxLen})`);
    if (descriptions.has(desc)) problems.push(`${r}: duplicate description (also ${descriptions.get(desc)})`);
    else descriptions.set(desc, r);
  }

  const canonical = (src.match(/<link rel="canonical" href="([^"]*)"/) || [])[1];
  const noindex = /<meta name="robots" content="[^"]*noindex/.test(src);
  if (noindex) {
    if (canonical) problems.push(`${r}: noindex page should not have a canonical`);
  } else if (!canonical) problems.push(`${r}: missing canonical`);
  else if (!/^https:\/\/3d7tech\.com\/([a-z0-9-]+\/)*$/.test(canonical))
    problems.push(`${r}: canonical "${canonical}" is not an https://3d7tech.com/... URL ending in a slash`);

  for (const m of src.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try {
      JSON.parse(m[1]);
    } catch (e) {
      problems.push(`${r}: JSON-LD does not parse (${e.message})`);
    }
  }
  if (!src.includes('"@type":"Organization"')) problems.push(`${r}: missing Organization JSON-LD`);

  for (const m of src.matchAll(/<meta name="viewport" content="([^"]*)"/g)) {
    if (/maximum-scale|user-scalable/.test(m[1])) problems.push(`${r}: viewport blocks zoom`);
  }

  // Internal links should use the trailing-slash form.
  for (const m of src.matchAll(/href="(\/[^"#?]*)/g)) {
    const href = m[1];
    if (href === '/' || href.endsWith('/') || /\.[a-z0-9]+$/i.test(href)) continue;
    problems.push(`${r}: internal link without trailing slash: ${href}`);
  }
}

// /sitemap.xml is a 301 to /sitemap-index.xml in public/.htaccess. A real file would never be
// served (the redirect runs first), so the build must not produce one.
if (fs.existsSync(path.join(DIST, 'sitemap.xml'))) problems.push('sitemap.xml: the build must not output this file (it is redirected to sitemap-index.xml)');

console.log(`Checked ${titles.size} pages.`);
if (problems.length) {
  console.error(`\n${problems.length} problem(s):\n- ` + problems.join('\n- '));
  process.exit(1);
}
console.log('No problems found.');
