// Generates the logo rasters (favicons, apple-touch and manifest icons, ICO, schema logo and the
// OG card) from the committed SVGs. Run with `node scripts/make-logo-assets.mjs` after changing
// an SVG. The outputs are committed, so CI does not run this.
import { mkdir, writeFile, copyFile, unlink } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import pngToIco from 'png-to-ico';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const publicDir = path.join(root, 'public');

async function png(svgPath, dest, size, opts = {}) {
  await mkdir(path.dirname(dest), { recursive: true });
  let img = sharp(svgPath, { density: Math.max(72, Math.ceil((size / 100) * 72 * 4)) }).resize(size, size);
  if (!opts.transparent) img = img.flatten({ background: '#0B0E13' });
  await img.png().toFile(dest);
}

const bleed = path.join(publicDir, 'images/logo/mark-bleed.svg');
const mark = path.join(publicDir, 'images/logo/mark.svg');
const fav = path.join(publicDir, 'favicons');
const ico48 = path.join(fav, '_48.png');

await png(bleed, path.join(fav, 'favicon-16x16.png'), 16);
await png(bleed, path.join(fav, 'favicon-32x32.png'), 32);
await png(bleed, ico48, 48);
await png(bleed, path.join(fav, 'apple-touch-icon.png'), 180);
await copyFile(path.join(fav, 'apple-touch-icon.png'), path.join(fav, 'apple-icon-180x180.png'));
await png(bleed, path.join(fav, 'icon-192.png'), 192);
await png(bleed, path.join(fav, 'icon-512.png'), 512);
await png(mark, path.join(publicDir, 'images/logo/Big.png'), 512, { transparent: true });

const ico = await pngToIco([path.join(fav, 'favicon-16x16.png'), path.join(fav, 'favicon-32x32.png'), ico48]);
await writeFile(path.join(publicDir, 'favicon.ico'), ico);
await writeFile(path.join(fav, 'favicon.ico'), ico);
await unlink(ico48);

await sharp(path.join(publicDir, 'og/default.svg'), { density: 144 })
  .resize(1200, 630)
  .png()
  .toFile(path.join(publicDir, 'og/default.png'));

console.log('Wrote favicons, icons, favicon.ico, images/logo/Big.png and og/default.png');
