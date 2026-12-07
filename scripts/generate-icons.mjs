// PNG uygulama ikonlarını scripts/icon.svg'den üretir.
// Kullanım: node scripts/generate-icons.mjs   (Playwright + Chromium gerekir; yalnızca ikon değişince çalıştırılır)
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  ({ chromium } = require(process.env.PLAYWRIGHT_PATH || '/opt/node22/lib/node_modules/playwright'));
}

const svg = readFileSync(new URL('./icon.svg', import.meta.url), 'utf8');
// Maskable: tam dolu arka plan, içerik %72 güvenli alanda; köşe yuvarlatma yok.
const maskable = svg
  .replace('rx="112"', 'rx="0"')
  .replace('<g id="art">', '<g id="art" transform="translate(256 256) scale(0.78) translate(-256 -252)">');
// Apple: köşeleri iOS yuvarlar, düz kare kullan.
const apple = svg.replace('rx="112"', 'rx="0"');

const jobs = [
  ['public/icons/icon-192.png', svg, 192],
  ['public/icons/icon-512.png', svg, 512],
  ['public/icons/icon-maskable-512.png', maskable, 512],
  ['public/icons/apple-touch-icon.png', apple, 180],
];

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
const page = await browser.newPage();
for (const [out, src, size] of jobs) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(
    `<html><body style="margin:0;background:transparent">${src.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`,
  );
  await page.locator('svg').screenshot({ path: out, omitBackground: true });
  console.log('yazıldı', out);
}
await browser.close();
