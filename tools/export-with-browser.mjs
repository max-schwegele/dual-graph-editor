/**
 * tools/export-with-browser.mjs
 * Turns a library in JSON (an array of graphs as the editor stores them) into the .tex file the editor itself would export,
 * by opening the editor in a headless browser.  Needs the package "playwright" and the editor served
 * over http (python3 -m http.server 8765).
 *
 *   node tools/export-with-browser.mjs <library.json> <library.tex> [url of the editor] [directory for screenshots]
 */
import fs from 'fs';
import path from 'path';
import { chromium } from 'playwright';

const [, , jsonFile, texFile, url = 'http://localhost:8765/index.html', shots = ''] = process.argv;
const library = JSON.parse(fs.readFileSync(jsonFile, 'utf8'));
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1500, height: 950 } });
page.on('pageerror', e => { console.error('Page error: ' + e.message); process.exitCode = 1; });
await page.goto(url);
await page.waitForFunction(() => window.MathJax && typeof window.MathJax.tex2svg === 'function', null, { timeout: 30000 });
await page.evaluate((lib) => window.graphEditor.replaceLibrary(lib, 0), library);
const tex = await page.evaluate(() => window.graphEditor.exportLibraryText());
fs.writeFileSync(texFile, tex);
console.log(`${texFile}: ${library.length} graphs`);
if (shots) {
    fs.mkdirSync(shots, { recursive: true });
    for (let i = 0; i < library.length; i++) {
        await page.evaluate((i) => { window.graphEditor.replaceLibrary(window.graphEditor.getLibrary(), i); window.graphEditor.setMode('pan'); window.graphEditor.focusView(); }, i);
        await page.waitForTimeout(80);
        await page.screenshot({ path: path.join(shots, `${String(i + 1).padStart(2, '0')}_${library[i].name}.png`) });
    }
}
await browser.close();
