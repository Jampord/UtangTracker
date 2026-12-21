// Renders the app icons from docs/design/brand/icon.svg. Run by hand: node scripts/render-icons.mjs
import { readFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const svg = await readFile(new URL('../docs/design/brand/icon.svg', import.meta.url), 'utf8');
const dataUri = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;

// Maskable icons are cropped to a circle of 80% of the width, so the art is drawn at 72% on the brand yellow.
const targets = [
  { file: 'icon-192.png', size: 192, art: 1 },
  { file: 'icon-512.png', size: 512, art: 1 },
  { file: 'icon-maskable-512.png', size: 512, art: 0.72 },
];

const browser = await chromium.launch();
for (const { file, size, art } of targets) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  const inset = Math.round((size * (1 - art)) / 2);
  await page.setContent(
    `<style>html,body{margin:0;background:#F5B700}img{position:absolute;inset:${inset}px;width:${size - 2 * inset}px;height:${size - 2 * inset}px}</style><img src="${dataUri}">`,
  );
  await page.locator('img').evaluate((img) => img.decode());
  await page.screenshot({ path: new URL(`../public/icons/${file}`, import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), omitBackground: false });
  await page.close();
}
await browser.close();
