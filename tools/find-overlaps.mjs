/**
 * tools/find-overlaps.mjs
 * Lists the labels of a library that touch something else: an edge, a leg, a vertex or another label.
 * The text is measured in the editor itself (headless browser), so the boxes are those of the preview.
 *
 *   node tools/find-overlaps.mjs <library.json | library.tex> [url of the editor]
 */
import fs from 'fs';
import { chromium } from 'playwright';

const [, , file, url = 'http://localhost:8765/index.html'] = process.argv;
const content = fs.readFileSync(file, 'utf8');
const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(url);
await page.waitForFunction(() => window.MathJax && typeof window.MathJax.tex2svg === 'function', null, { timeout: 30000 });
const report = await page.evaluate(async ({ content, isJson }) => {
    const T = await import('/js/tikzgeom.js'), A = await import('/js/annotations.js'), Lib = await import('/js/library.js'), M = await import('/js/model.js');
    const graphs = isJson ? JSON.parse(content).map(M.normalizeGraph) : Lib.graphsFromLibraryText(content);
    const out = [];
    const CLEAR = 1.0; // pt of free space every label should have around it
    graphs.forEach(g => {
        const boxes = [];
        T.labelGeoms(g).forEach(lb => boxes.push({ name: `${lb.kind} label ${lb.text}`, x0: lb.c.x - lb.box.w / 2, x1: lb.c.x + lb.box.w / 2, y0: lb.c.y - (lb.box.h + lb.box.d) / 2, y1: lb.c.y + (lb.box.h + lb.box.d) / 2 }));
        A.annotationBoxes(g, true).forEach((b, i) => { const a = g.annotations[i]; boxes.push({ name: `text ${a && a.type === 'text' ? a.text : 'brace'}`, x0: b.minX, x1: b.maxX, y0: b.minY, y1: b.maxY }); });
        const distToBox = (p, b) => Math.hypot(Math.max(b.x0 - p.x, 0, p.x - b.x1), Math.max(b.y0 - p.y, 0, p.y - b.y1));
        const hits = [];
        const lines = [];
        g.edges.forEach((e, i) => {
            const eg = T.edgeGeom(g, e); if (!eg) return;
            const pts = []; for (let k = 0; k <= 120; k++) pts.push(T.edgePoint(eg, k / 120));
            lines.push({ name: `edge ${e.a}-${e.b}`, pts, half: T.lineWidthOf(g, e) / 2 });
        });
        g.legs.forEach(l => T.legGeoms(g, l).forEach(q => {
            const pts = []; for (let k = 0; k <= 30; k++) pts.push({ x: q.p0.x + (q.p1.x - q.p0.x) * k / 30, y: q.p0.y + (q.p1.y - q.p0.y) * k / 30 });
            lines.push({ name: `leg at ${l.v} (${Math.round(q.angle)}°)`, pts, half: T.lineWidthOf(g, l) / 2 });
        }));
        const verts = g.vertices.map(v => ({ v, G: T.vertexGeom(g, v) }));
        boxes.forEach((b, i) => {
            lines.forEach(ln => { if (ln.pts.some(p => distToBox(p, b) < ln.half + CLEAR)) hits.push(`${b.name}  x  ${ln.name}`); });
            verts.forEach(({ v, G }) => { if (distToBox(G.c, b) < G.r + CLEAR) hits.push(`${b.name}  x  vertex ${v.id} (${v.label || v.text})`); });
            boxes.forEach((c, j) => { if (j > i && b.x0 < c.x1 + CLEAR && c.x0 < b.x1 + CLEAR && b.y0 < c.y1 + CLEAR && c.y0 < b.y1 + CLEAR) hits.push(`${b.name}  x  ${c.name}`); });
        });
        out.push({ name: g.name, hits });
    });
    return out;
}, { content, isJson: file.endsWith('.json') });
let total = 0;
report.forEach(r => { if (r.hits.length) { console.log(`${r.name}:`); r.hits.forEach(h => console.log('   ' + h)); total += r.hits.length; } });
console.log(`${total} overlap(s) in ${report.filter(r => r.hits.length).length} of ${report.length} graphs.`);
await browser.close();
