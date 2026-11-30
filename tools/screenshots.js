/**
 * screenshots.js
 * Makes the pictures of the README from the example gallery (tools/examples.js):
 *   examples/gallery.tex      exported by the editor itself, so labels are placed by MathJax's exact sizes
 *   img/gallery/<name>.png    the LaTeX output of every example (needs pdflatex and pdftoppm)
 *   img/screenshot.png        the editor with the gallery open
 *   img/features/*.png        single features (legs, edges, select, phone) and a large library
 * and writes the gallery section of README.md.
 *
 *   npm run screenshots
 *
 * Needs a network connection for MathJax, which typesets the text in the editor.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { startServer, ROOT } from '../tests/helpers/server.js';
import { launch, openEditor, clickAt, dragFromTo, frameView } from '../tests/helpers/editor.js';
import { buildGallery, permalink, updateReadme } from './examples.js';
import { libraryHeader } from '../js/tikz-io.js';

const out = (...p) => path.join(ROOT, ...p);
fs.mkdirSync(out('img', 'gallery'), { recursive: true });
fs.mkdirSync(out('img', 'features'), { recursive: true });

const library = buildGallery();
const index = (name) => library.findIndex(g => g.name === name);
const hashOf = (url) => `p=${url.split('#p=')[1]}`;

// --- The library file, exported by the editor ---
async function exportGallery(browser, server) {
    const page = await openEditor(browser, server.url, { hash: hashOf(permalink(library, 0, server.url)), tabs: library.length, mathjax: true });
    const text = await page.evaluate(() => window.graphEditor.exportLibraryText());
    await page.context().close();
    // the same file with the public link in its header
    fs.writeFileSync(out('examples', 'gallery.tex'), libraryHeader(permalink(library)) + text.slice(libraryHeader('').length));
}

// --- LaTeX output ---
function renderLatex() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'graph-gallery-'));
    const doc = [
        '\\documentclass[border=6pt, multi=tikzpicture]{standalone}',
        '\\usepackage{tikz}', '\\usetikzlibrary{bbox}',
        `\\input{${out('examples', 'gallery.tex')}}`,
        '\\begin{document}',
        ...library.map(g => `\\DualGraph{${g.name}}`),
        '\\end{document}'
    ].join('\n');
    fs.writeFileSync(path.join(dir, 'gallery.tex'), doc);
    execFileSync('pdflatex', ['-interaction=nonstopmode', '-halt-on-error', 'gallery.tex'], { cwd: dir, stdio: 'ignore' });
    library.forEach((g, i) => {
        execFileSync('pdftoppm', ['-r', '250', '-png', '-singlefile', '-f', String(i + 1), '-l', String(i + 1),
            path.join(dir, 'gallery.pdf'), out('img', 'gallery', g.name)]);
    });
    fs.rmSync(dir, { recursive: true, force: true });
}

// --- The editor ---
const SIDEBAR = 290; // the library sidebar covers the left of the canvas when it is open

// Parks the mouse: over the library (which then slides in) or on an empty spot at the right edge
async function mouseAway(page, showLibrary = false) {
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
    const { width, height } = page.viewportSize();
    await page.mouse.move(showLibrary ? 5 : width - 3, showLibrary ? height / 2 : height / 3);
}

async function shot(page, file, { showLibrary = false } = {}) {
    await mouseAway(page, showLibrary);
    await page.waitForTimeout(600);
    await page.screenshot({ path: out('img', ...file.split('/')) });
}

async function renderEditor(browser, server) {
    const open = (name, opts = {}) => openEditor(browser, server.url, {
        hash: hashOf(permalink(library, index(name), server.url)), tabs: library.length, mathjax: true, deviceScaleFactor: 2, ...opts
    });
    // Overview: the comb, with a fan of legs selected
    // (wide enough that the toolbar of the leg stands clear of the library)
    let page = await open('comb', { viewport: { width: 1600, height: 850 } });
    await frameView(page, { left: SIDEBAR + 140, top: 150, right: 1460, bottom: 720 });
    await page.keyboard.press('l');
    await clickAt(page, -3.6 + 0.5 * Math.cos(240 * Math.PI / 180), 0.5 * Math.sin(240 * Math.PI / 180));
    await shot(page, 'screenshot.png', { showLibrary: true });
    await page.context().close();

    // Legs: a numbered fan of legs, selected
    page = await open('stable-curve', { viewport: { width: 1100, height: 640 } });
    await frameView(page, { left: 120, top: 190, right: 980, bottom: 540 });
    await page.keyboard.press('l');
    await clickAt(page, 1.5 + 0.6 * Math.cos(20 * Math.PI / 180), 0.6 * Math.sin(20 * Math.PI / 180));
    await shot(page, 'features/legs.png');
    await page.context().close();

    // Edges: two parallel edges, one of them selected
    page = await open('banana', { viewport: { width: 1100, height: 640 } });
    await frameView(page, { left: 160, top: 190, right: 940, bottom: 540 });
    await page.keyboard.press('e');
    await clickAt(page, 1, -0.39); // the middle of the lower edge
    await shot(page, 'features/edges.png');
    await page.context().close();

    // Select: some tails selected, with the toolbar for duplicate, align, mirror, rotate and move
    page = await open('comb', { viewport: { width: 1100, height: 640 } });
    await frameView(page, { left: 60, top: 190, right: 1040, bottom: 560 });
    await page.keyboard.press('s');
    await dragFromTo(page, [-4.4, 0.7], [0.9, -1.4]); // a vertex is taken when its legs are inside too
    await shot(page, 'features/select.png');
    await page.context().close();

    // A large library: the dual graphs of the stable curves of genus 3
    page = await openEditor(browser, server.url, { mathjax: true, deviceScaleFactor: 2, viewport: { width: 1280, height: 720 } });
    await page.evaluate((text) => window.graphEditor.importLibraryText(text), fs.readFileSync(out('examples', 'stable_genus3_graphs.tex'), 'utf8'));
    await page.waitForFunction(() => window.graphEditor.getLibrary().length >= 42);
    await page.evaluate(async () => {
        const { switchTab, getLibrary } = await import('./js/library.js');
        switchTab(getLibrary().findIndex(g => g.name === '0nne'));
    });
    await page.waitForTimeout(300);
    await frameView(page, { left: SIDEBAR + 260, top: 170, right: 1020, bottom: 560 });
    await shot(page, 'features/library.png', { showLibrary: true });
    await page.context().close();

    // Phone: a shared link opens for viewing
    page = await open('stable-curve', { viewport: { width: 390, height: 760 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
    await frameView(page, { left: 24, top: 220, right: 366, bottom: 540 });
    await shot(page, 'features/phone.png');
    await page.context().close();
}

const server = await startServer();
const browser = await launch();
try {
    await exportGallery(browser, server);
    console.log('examples/gallery.tex written by the editor');
    renderLatex();
    updateReadme(library);
    console.log('LaTeX pictures written to img/gallery/, README gallery updated');
    await renderEditor(browser, server);
    console.log('Screenshots written to img/screenshot.png and img/features/');
} finally {
    await browser.close();
    await server.close();
}
