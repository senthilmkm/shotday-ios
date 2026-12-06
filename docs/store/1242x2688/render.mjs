// Renders screens.html -> App Store PNGs (1242x2688).
//
// Setup (once, inside this folder; do NOT add to the app's package.json):
//   npm install puppeteer-core --no-save
// Run:
//   node render.mjs
//
// Each .shot is 414x896 CSS px captured at deviceScaleFactor 3 => 1242x2688.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

let puppeteer;
try {
  puppeteer = (await import('puppeteer-core')).default;
} catch {
  console.error('puppeteer-core not found. Run:  npm install puppeteer-core --no-save  (in this folder)');
  process.exit(1);
}

const CHROME_CANDIDATES = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
];
const executablePath = CHROME_CANDIDATES.find((p) => fs.existsSync(p));
if (!executablePath) {
  console.error('No Chrome/Edge found. Looked in:\n  ' + CHROME_CANDIDATES.join('\n  '));
  process.exit(1);
}

const OUTPUTS = [
  ['shot-01', 'screenshot-01-home-1242x2688.png'],
  ['shot-02', 'screenshot-02-sites-1242x2688.png'],
  ['shot-03', 'screenshot-03-fuel-1242x2688.png'],
  ['shot-04', 'screenshot-04-food-snap-1242x2688.png'],
  ['shot-05', 'screenshot-05-symptoms-1242x2688.png'],
  ['shot-06', 'screenshot-06-levels-1242x2688.png'],
  ['shot-07', 'screenshot-07-refill-1242x2688.png'],
  ['shot-08', 'screenshot-08-history-1242x2688.png'],
  ['shot-09', 'screenshot-09-paywall-1242x2688.png'],
  ['shot-10', 'screenshot-10-privacy-1242x2688.png'],
  ['shot-11', 'screenshot-11-weekly-progress-1242x2688.png'],
];

const WIDTH = 1242;
const HEIGHT = 2688;
const htmlUrl = pathToFileURL(path.join(__dirname, 'screens.html')).href;

function pngSize(file) {
  const buf = fs.readFileSync(file);
  // PNG signature (8) + IHDR length/type (8) -> width @16, height @20
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

console.log(`Using browser: ${executablePath}`);
const browser = await puppeteer.launch({
  executablePath,
  headless: true,
  args: ['--hide-scrollbars', '--force-color-profile=srgb', '--font-render-hinting=none'],
});

let failed = false;
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 414, height: 896, deviceScaleFactor: 3 });

  for (const [id, fileName] of OUTPUTS) {
    // "#solo=shot-NN" makes screens.html show only that shot at (0,0).
    await page.goto(`${htmlUrl}#solo=${id}`, { waitUntil: 'load' });
    await page.reload({ waitUntil: 'load' }); // hash-only goto doesn't re-run the script
    await page.evaluate(() => document.fonts.ready);

    const el = await page.$(`#${id}`);
    if (!el) throw new Error(`Missing element #${id}`);

    const outPath = path.join(__dirname, fileName);
    await el.screenshot({ path: outPath, type: 'png' });

    const { width, height } = pngSize(outPath);
    const ok = width === WIDTH && height === HEIGHT;
    if (!ok) failed = true;
    console.log(`${ok ? 'OK  ' : 'FAIL'} ${fileName}  ${width}x${height}`);
  }
} finally {
  await browser.close();
}

if (failed) {
  console.error(`One or more PNGs were not exactly ${WIDTH}x${HEIGHT}.`);
  process.exit(1);
}
console.log(`All ${OUTPUTS.length} screenshots rendered at ${WIDTH}x${HEIGHT}.`);
