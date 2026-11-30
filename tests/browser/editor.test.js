// The editor in a real browser (headless Chromium via Playwright): tools, import, links, autosave, phones
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from '../helpers/server.js';
import { launch, openEditor, waitForStart, getState, getLibrary, getCode, clickAt, tapAt, dragFromTo } from '../helpers/editor.js';
import { buildGallery, permalink, libraryTex } from '../../tools/examples.js';

let server, browser;
before(async () => { server = await startServer(); browser = await launch(); });
after(async () => { await browser?.close(); await server?.close(); });

const localLink = (url) => `p=${url.split('#p=')[1]}`;
const exportAll = (page) => page.evaluate(() => window.graphEditor.exportLibraryText());

async function importTikz(page, text) {
    const hasPictures = (await getLibrary(page)).length > 0;
    await page.click('#btn-open-code');
    // with a library, the code window first fills itself with the link and the current picture
    if (hasPictures) await page.waitForFunction(() => document.getElementById('latex-io').value.startsWith('% http'));
    await page.fill('#latex-io', text);
    await page.click('#btn-import');
}

// Two vertices A at (0, 0) and B at (2, 0), placed with the Vertex tool
async function twoVertices(page) {
    await clickAt(page, 0.1, -0.1);
    await clickAt(page, 1.9, 0.05);
}

test('the editor starts without errors, with an empty library and the Vertex tool', async () => {
    const page = await openEditor(browser, server.url);
    const s = await getState(page);
    assert.equal(s.mode, 'vertex');
    assert.equal(s.graph.vertices.length, 0);
    assert.equal((await getLibrary(page)).length, 0);
    assert.deepEqual(page.errors, []);
    await page.context().close();
});

test('clicks place vertices on the grid, and the code shows them', async () => {
    const page = await openEditor(browser, server.url);
    await twoVertices(page);
    const { graph } = await getState(page);
    assert.deepEqual(graph.vertices.map(v => [v.id, v.x, v.y]), [['A', 0, 0], ['B', 2, 0]]);
    assert.equal((await getLibrary(page)).length, 1, 'the first click creates the first picture');
    const code = await getCode(page);
    assert.ok(code.includes('\\nd{A}{0,0}{0}') && code.includes('\\nd{B}{2,0}{0}'), code);
    assert.deepEqual(page.errors, []);
    await page.context().close();
});

test('the Edge tool: a drag joins two vertices, a second drag fans out, a click makes a loop', async () => {
    const page = await openEditor(browser, server.url);
    await twoVertices(page);
    await page.keyboard.press('e');
    await dragFromTo(page, [0, 0], [2, 0]);
    await dragFromTo(page, [2, 0], [0, 0]);
    await clickAt(page, 0, 0);
    const { graph } = await getState(page);
    assert.equal(graph.edges.length, 3);
    assert.deepEqual(graph.edges.slice(0, 2).map(e => e.type), ['bend', 'bend']);
    assert.equal(graph.edges[2].a, graph.edges[2].b);
    const code = await getCode(page);
    assert.match(code, /\\edb\{A\}\{B\}\{left=30\}/);
    assert.match(code, /\\lp\{A\}/);
    await page.context().close();
});

test('the Leg tool: a drag out of a vertex makes a leg in that direction', async () => {
    const page = await openEditor(browser, server.url);
    await clickAt(page, 0, 0);
    await page.keyboard.press('l');
    await dragFromTo(page, [0, 0], [0, -1]);
    const { graph } = await getState(page);
    assert.equal(graph.legs.length, 1);
    assert.equal(graph.legs[0].angle, 270);
    assert.match(await getCode(page), /\\lg\{A\}\{270\}/);
    await page.context().close();
});

test('undo and redo', async () => {
    const page = await openEditor(browser, server.url);
    await twoVertices(page);
    const full = (await getState(page)).graph;
    await page.keyboard.press('Control+z');
    assert.equal((await getState(page)).graph.vertices.length, 1);
    await page.keyboard.press('Control+y');
    assert.deepEqual((await getState(page)).graph, full);
    await page.context().close();
});

test('TikZ pasted into the code window is imported, and unreadable lines are reported first', async () => {
    const page = await openEditor(browser, server.url);
    await importTikz(page, '\\begin{tikzpicture}[scale=0.8]\n\\nd{A}{0,0}{1}\n\\nd{B}{2,0}{0}\n\\ed{A}{B}\n\\end{tikzpicture}');
    assert.equal((await getState(page)).graph.edges.length, 1);

    await importTikz(page, '\\begin{tikzpicture}\n\\nd{A}{0,0}{2}\n\\draw (1,1) circle (1);\n\\end{tikzpicture}');
    await page.waitForSelector('#parse-warning', { state: 'visible' });
    assert.match(await page.textContent('#parse-warning-text'), /circle/);
    assert.equal((await getState(page)).graph.edges.length, 1, 'nothing changes before the warning is answered');
    await page.click('#btn-parse-anyway');
    const { graph } = await getState(page);
    assert.deepEqual(graph.vertices.map(v => [v.id, v.text]), [['A', '2']]);
    assert.deepEqual(page.errors, []);
    await page.context().close();
});

test('the Select tool takes the vertices in a box and mirrors them with their legs', async () => {
    const page = await openEditor(browser, server.url);
    await importTikz(page, '\\begin{tikzpicture}[scale=0.8]\n\\nd{A}{0,0}{0}\n\\nd{B}{4,0}{1}\n\\ed{A}{B}\n\\lg{A}{150}{1}\n\\end{tikzpicture}');
    await page.keyboard.press('s');
    await dragFromTo(page, [-1.5, 1.2], [0.7, -0.7]);
    assert.deepEqual((await getState(page)).selection, ['A']);
    await page.fill('#ui-sel-mirror-x', '1');
    await page.click('#btn-sel-mirror-x');
    const { graph } = await getState(page);
    assert.deepEqual(graph.vertices.map(v => [v.id, v.x]), [['A', 2], ['B', 4]]);
    assert.equal(graph.legs[0].angle, 30);
    await page.context().close();
});

test('a permalink opens the library exactly as it was', async () => {
    const library = buildGallery();
    const page = await openEditor(browser, server.url, { hash: localLink(permalink(library, 2)), tabs: library.length });
    const tabs = await getLibrary(page);
    assert.deepEqual(tabs.map(g => g.name), library.map(g => g.name));
    assert.equal((await getState(page)).graph.name, 'comb');
    // without MathJax, the editor measures text as tools/examples.js does in Node
    assert.equal(await exportAll(page), libraryTex(library, ''));
    assert.deepEqual(page.errors, []);
    await page.context().close();
});

test('the link button gives a link that reopens the same library', async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: server.url.replace(/\/$/, '') });
    const page = await openEditor(browser, server.url, { context });
    await twoVertices(page);
    await page.keyboard.press('e');
    await dragFromTo(page, [0, 0], [2, 0]);
    await page.click('#btn-copy-link');
    await page.waitForFunction(async () => (await navigator.clipboard.readText()).includes('#p='));
    const link = await page.evaluate(() => navigator.clipboard.readText());
    const before = await exportAll(page);
    const other = await openEditor(browser, server.url, { hash: localLink(link), tabs: 1 });
    assert.equal(await exportAll(other), before);
    await context.close();
    await other.context().close();
});

test('autosave brings the picture back after a reload', async () => {
    const page = await openEditor(browser, server.url);
    await twoVertices(page);
    const drawn = (await getState(page)).graph;
    await page.waitForTimeout(2000); // autosave runs every 1.5 s
    await page.reload();
    await waitForStart(page, 1);
    assert.deepEqual((await getState(page)).graph, drawn);
    await page.context().close();
});

test('on a phone, a shared link opens for viewing, so a tap does not change the picture', async () => {
    const library = buildGallery();
    const page = await openEditor(browser, server.url, { hash: localLink(permalink(library, 0)), tabs: library.length,
        viewport: { width: 390, height: 760 }, isMobile: true, hasTouch: true });
    const s = await getState(page);
    assert.equal(s.mode, 'pan');
    await tapAt(page, 0.5, 1);
    await page.waitForTimeout(300);
    assert.deepEqual((await getState(page)).graph, s.graph);
    assert.deepEqual(page.errors, []);
    await page.context().close();
});
