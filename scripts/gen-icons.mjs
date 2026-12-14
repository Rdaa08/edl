// Génère les icônes PNG à partir de public/icons/icon.svg (livre ouvert).
// Nécessite Playwright (chromium) : node scripts/gen-icons.mjs
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const dir = fileURLToPath(new URL('../public/icons/', import.meta.url));
const svg = readFileSync(dir + 'icon.svg', 'utf8');
// Variante « maskable » : le livre réduit à 78 % pour rester dans la zone sûre.
const maskable = svg.replace('<g id="livre">', '<g id="livre" transform="translate(50 52) scale(.78) translate(-50 -52)">');

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
async function render(src, size, file) {
  await page.setViewportSize({ width: size, height: size });
  const body = src.replace('<svg ', `<svg width="${size}" height="${size}" `);
  await page.setContent(`<html><body style="margin:0">${body}</body></html>`);
  await page.screenshot({ path: dir + file, clip: { x: 0, y: 0, width: size, height: size } });
}
for (const s of [180, 192, 512]) await render(svg, s, `icon-${s}.png`);
await render(maskable, 512, 'icon-maskable-512.png');
await browser.close();
console.log('Icônes générées dans public/icons/');
