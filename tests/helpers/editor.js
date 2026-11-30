/**
 * Helpers to drive the editor in a real browser (Playwright), shared by the browser tests and
 * tools/screenshots.js. They reach the editor's state through its own ES modules, which the page has
 * already loaded, so `import('./js/state.js')` in the page returns the live state.
 */
import { chromium } from 'playwright';

export async function launch() {
    return chromium.launch();
}

/**
 * Opens the editor and waits until it has started (and loaded the library of `hash`, if given).
 * options: viewport, deviceScaleFactor, isMobile, hasTouch, mathjax (default false: the CDN is answered
 * with an empty script, so the tests run offline), hints (default false), tabs (expected number of tabs).
 */
export async function openEditor(browser, baseUrl, { hash = '', tabs = 0, viewport = { width: 1280, height: 800 },
    deviceScaleFactor = 1, isMobile = false, hasTouch = false, mathjax = false, hints = false, context = null } = {}) {
    const ctx = context || await browser.newContext({ viewport, deviceScaleFactor, isMobile, hasTouch });
    const page = await ctx.newPage();
    page.errors = [];
    page.on('pageerror', e => page.errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') page.errors.push(m.text()); });
    if (!mathjax) await page.route('https://cdn.jsdelivr.net/**', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
    if (!hints) await page.addInitScript(() => { try { localStorage.setItem('graph-editor.showHints', '0'); } catch (e) {} });
    await page.goto(baseUrl + (hash ? `#${hash.replace(/^#/, '')}` : ''));
    await waitForStart(page, tabs);
    // Playwright's mouse starts at (0, 0), where hovering slides the library in over the canvas
    await page.mouse.move(viewport.width / 2, viewport.height / 2);
    if (mathjax) {
        await page.waitForFunction(() => window.MathJax && typeof window.MathJax.tex2svg === 'function', null, { timeout: 30000 });
        await page.evaluate(() => window.graphEditor.redraw());
        await page.waitForTimeout(300);
    }
    return page;
}

export async function waitForStart(page, tabs = 0) {
    await page.waitForFunction(async (tabs) => {
        if (!window.graphEditor) return false;
        const { state } = await import('./js/state.js');
        const { getLibrary } = await import('./js/library.js');
        return state.historyIndex >= 0 && getLibrary().length >= tabs && !location.hash.startsWith('#p=');
    }, tabs);
}

// The picture on the canvas and the tool, as plain data
export function getState(page) {
    return page.evaluate(async () => {
        const { state } = await import('./js/state.js');
        return JSON.parse(JSON.stringify({ graph: state.graph, mode: state.mode, active: state.active, selection: state.selection }));
    });
}

export function getLibrary(page) {
    return page.evaluate(() => JSON.parse(JSON.stringify(window.graphEditor.getLibrary())));
}

// The TikZ code of the current picture, as the code window shows it
export function getCode(page) {
    return page.evaluate(() => window.graphEditor.code());
}

// Position on the screen (CSS px) of a point in picture coordinates
export function toScreen(page, x, y) {
    return page.evaluate(async ([x, y]) => {
        const { state } = await import('./js/state.js');
        const { toPt } = await import('./js/tikzgeom.js');
        const { toScreen } = await import('./js/geometry.js');
        const svg = document.getElementById('workspace'), p = svg.createSVGPoint(), q = toScreen(toPt(state.graph, x, y));
        p.x = q.x; p.y = q.y;
        const s = p.matrixTransform(svg.getScreenCTM());
        return { x: s.x, y: s.y };
    }, [x, y]);
}

export async function clickAt(page, x, y, options = {}) {
    const s = await toScreen(page, x, y);
    await page.mouse.click(s.x, s.y, options);
}

export async function tapAt(page, x, y) {
    const s = await toScreen(page, x, y);
    await page.touchscreen.tap(s.x, s.y);
}

export async function dragFromTo(page, [x0, y0], [x1, y1], steps = 8) {
    const a = await toScreen(page, x0, y0), b = await toScreen(page, x1, y1);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps });
    await page.mouse.up();
}

/**
 * Shows the whole picture inside the screen rectangle { left, top, right, bottom } (CSS px),
 * e.g. to keep it clear of the library sidebar and the toolbars in a screenshot.
 */
export async function frameView(page, rect) {
    await page.evaluate(async (rect) => {
        const { state } = await import('./js/state.js');
        const { contentBoxPt } = await import('./js/bbox.js');
        const { toScreen } = await import('./js/geometry.js');
        const svg = document.getElementById('workspace');
        const c = contentBoxPt(state.graph);
        const a = toScreen({ x: c.minX, y: c.maxY }), b = toScreen({ x: c.maxX, y: c.minY });
        const W = svg.clientWidth, H = svg.clientHeight;
        const k = Math.min((rect.right - rect.left) / (b.x - a.x), (rect.bottom - rect.top) / (b.y - a.y));
        state.vbWidth = W / k; state.vbHeight = H / k;
        state.vbX = (a.x + b.x) / 2 - ((rect.left + rect.right) / 2) / k;
        state.vbY = (a.y + b.y) / 2 - ((rect.top + rect.bottom) / 2) / k;
    }, rect);
    // The zoom buttons redraw the view; zooming out and in again keeps the view just set
    // (triggered from script, since phones hide these buttons)
    await page.evaluate(() => { document.getElementById('btn-zoom-out').click(); document.getElementById('btn-zoom-in').click(); });
}
