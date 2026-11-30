/**
 * tools/verify.mjs
 * Checks the geometry of js/tikzgeom.js against pdfTeX.
 *
 * It builds a few test pictures, lets pdflatex typeset the exported code, reads the positions of all
 * lines, curves, circles and glyphs back from the PDF (pdftocairo -svg), and reports how far each
 * one is from where the editor would draw it.  Needs pdflatex and pdftocairo.
 *
 *   node tools/verify.mjs [work directory]
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const js = (f) => path.join(here, '..', 'js', f);
const { newGraph, newVertex, newEdge, newLeg } = await import(js('model.js'));
const { vertexGeom, edgeGeom, legGeoms, labelGeoms } = await import(js('tikzgeom.js'));
const { generateTikz, HELPER_PREAMBLE, parseTikz } = await import(js('tikz-io.js'));

const BP = 1.00375; // pt per PostScript point

function V(g, id, x, y, text, extra = {}) { const v = { ...newVertex(id, x, y, text), ...extra }; g.vertices.push(v); return v; }
function E(g, a, b, extra = {}) { const e = { ...newEdge(a, b), ...extra }; g.edges.push(e); return e; }
function L(g, v, angle, len, extra = {}) { const l = { ...newLeg(v, angle, len), ...extra }; g.legs.push(l); return l; }

const tests = [];
{
    const g = newGraph('basic');
    V(g, 'A', -1, 0, '0'); V(g, 'B', 1, 0.5, '12'); V(g, 'C', 0.5, -1.5, '1', { shape: 'rect' }); V(g, 'D', -1.5, -1.5, '', { shape: 'dot' });
    E(g, 'A', 'B'); E(g, 'A', 'B', { type: 'bend', bend: 30 }); E(g, 'A', 'B', { type: 'bend', bend: -50, looseness: 1.5 });
    E(g, 'B', 'B', { in: 45, out: -45 }); E(g, 'A', 'A', { in: 200, out: 100 });
    E(g, 'A', 'C'); E(g, 'B', 'C', { type: 'bend', bend: 20 }); E(g, 'A', 'D'); E(g, 'C', 'D', { type: 'bend', bend: -35 });
    L(g, 'A', 90, 0.8); L(g, 'B', 60, 1, { count: 3, step: -25 }); L(g, 'C', 300, 0.9); L(g, 'D', 200, 0.5);
    tests.push(g);
}
{
    const g = newGraph('scaled', { scale: 1.3, xscale: 0.5, yscale: 1 });
    V(g, 'A', -1, 0, '0'); V(g, 'B', 1, 0.5, '12'); V(g, 'C', 2, -1, '1', { shape: 'rect', size: 20 });
    E(g, 'A', 'B', { type: 'bend', bend: 30 }); E(g, 'A', 'A', { in: 100, out: 200 }); E(g, 'A', 'C'); E(g, 'B', 'C', { type: 'bend', bend: 20 });
    L(g, 'A', 60, 1); L(g, 'B', 20, 1.5, { count: 4, step: 30 });
    tests.push(g);
}
{
    const g = newGraph('styled', { scale: 1, lineWidth: 1.2, loopSize: 1, vertexSize: 22, vertexFont: 'small', labelSize: 'scriptsize' });
    V(g, 'A', 0, 0, '3'); V(g, 'B', 2, 0, '0', { size: 12 }); V(g, 'C', 1, 1.5, '11', { shape: 'none' });
    E(g, 'A', 'B', { type: 'bend', bend: 45 }); E(g, 'A', 'B', { type: 'bend', bend: -45 }); E(g, 'A', 'A', { in: 210, out: 150 });
    E(g, 'B', 'B', { in: 30, out: -30, loopSize: 2 }); E(g, 'A', 'C'); E(g, 'B', 'C', { lw: 2 });
    L(g, 'C', 90, 0.7, { count: 5, step: -30 });
    tests.push(g);
}
{
    // labels: the label text is made of digits, whose size is known without MathJax
    const g = newGraph('labels', { scale: 1 });
    V(g, 'A', 0, 0, '0', { label: '11', labelAngle: 90 }); V(g, 'B', 3, 0, '1', { label: '22', labelAngle: 210 });
    V(g, 'C', 1.5, 2, '2', { label: '33', labelAngle: 0, labelDist: 3 }); V(g, 'D', 1.5, -2, '7', { shape: 'rect', label: '44', labelAngle: 300 });
    E(g, 'A', 'B', { label: '55' }); E(g, 'A', 'C', { label: '66', labelSide: -1 }); E(g, 'B', 'C', { type: 'bend', bend: 40, label: '77', labelPos: 0.3 });
    E(g, 'C', 'C', { in: 120, out: 60, label: '88' }); E(g, 'A', 'D', { label: '99', labelAngle: 200 });
    L(g, 'A', 180, 0.8, { label: '10' }); L(g, 'B', 0, 0.8, { count: 3, step: -40, label: '2#', indexStart: 0 });
    L(g, 'D', 270, 0.8, { count: 2, step: 50, label: '3#', labelFont: 'tiny' }); L(g, 'C', 135, 1, { label: '41', labelAngle: 90 });
    tests.push(g);
}

const dir = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), 'graph-verify-'));
fs.mkdirSync(dir, { recursive: true });
let tex = `\\documentclass[border=1mm, multi=tikzpicture]{standalone}\n\\usepackage{tikz}\n\\usetikzlibrary{bbox}\n${HELPER_PREAMBLE}\\begin{document}\n`;
// a short stroke from the origin marks where the origin of each picture is
tests.forEach(g => { tex += generateTikz(g).replace(/\n\\end\{tikzpicture\}$/, '\n    \\draw[line width=0.1pt] (0,0) -- (0.01pt,0);\n\\end{tikzpicture}') + '\n'; });
tex += '\\end{document}\n';
fs.writeFileSync(path.join(dir, 'verify.tex'), tex);
try {
    execFileSync('pdflatex', ['-interaction=nonstopmode', '-halt-on-error', 'verify.tex'], { cwd: dir, stdio: 'pipe' });
} catch (e) {
    console.error('pdflatex failed:\n' + String(e.stdout).split('\n').filter(l => /^!|^l\.\d+/.test(l)).join('\n'));
    process.exit(1);
}

function readPage(n) {
    execFileSync('pdftocairo', ['-svg', '-f', String(n), '-l', String(n), 'verify.pdf', `page${n}.svg`], { cwd: dir });
    const svg = fs.readFileSync(path.join(dir, `page${n}.svg`), 'utf8');
    const paths = [];
    const re = /<path fill="(none|[^"]*)"[^>]*?stroke-width="([\d.]+)"[^>]*? d="([^"]*)"[^>]*?transform="matrix\(([^)]*)\)"/g;
    let m;
    while ((m = re.exec(svg)) !== null) {
        const mt = m[4].split(',').map(Number);
        const nums = m[3].trim().split(/\s+/);
        const pts = [], cmds = [];
        for (let i = 0; i < nums.length;) {
            const c = nums[i];
            if (/^[MLCZ]$/.test(c)) { cmds.push(c); i++; continue; }
            pts.push({ x: Number(nums[i]) * BP, y: Number(nums[i + 1]) * BP }); i += 2;
        }
        paths.push({ cmds: cmds.join(''), pts, mt, lw: Number(m[2]) * BP });
    }
    const mt = paths.length ? paths[0].mt : [1, 0, 0, -1, 0, 0];
    // glyph runs: page coordinates -> picture coordinates
    const glyphs = [];
    const reG = /<use xlink:href="#glyph[^"]*" x="([-\d.]+)" y="([-\d.]+)"\/>/g;
    while ((m = reG.exec(svg)) !== null) glyphs.push({ x: (Number(m[1]) - mt[4]) / mt[0] * BP, y: (Number(m[2]) - mt[5]) / mt[3] * BP });
    // filled paths (dots) are given in page coordinates
    const reF = /<path fill-rule="nonzero" fill="rgb[^"]*"[^>]*? d="([^"]*)"\/>/g;
    while ((m = reF.exec(svg)) !== null) {
        const nums = m[1].trim().split(/\s+/), pts = [], cmds = [];
        for (let i = 0; i < nums.length;) {
            if (/^[MLCZ]$/.test(nums[i])) { cmds.push(nums[i]); i++; continue; }
            pts.push({ x: (Number(nums[i]) - mt[4]) / mt[0] * BP, y: (Number(nums[i + 1]) - mt[5]) / mt[3] * BP }); i += 2;
        }
        paths.push({ cmds: cmds.join(''), pts, mt, lw: 0, filled: true });
    }
    return { paths, glyphs };
}

const dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
let worst = 0, failures = 0;
const report = (what, err, tolerance = 0.1) => {
    worst = Math.max(worst, err);
    const bad = err > tolerance;
    if (bad) failures++;
    if (bad || process.env.VERBOSE) console.log(`  ${bad ? 'DIFF ' : 'ok   '} ${what}: ${err.toFixed(3)}pt`);
};

tests.forEach((g, ti) => {
    console.log(`Picture "${g.name}"`);
    const page = readPage(ti + 1);
    // the origin marker is the thinnest line
    const marker = page.paths.find(p => p.cmds === 'ML' && p.lw < 0.2);
    const o = marker ? marker.pts[0] : { x: 0, y: 0 };
    const rel = (p) => ({ x: p.x - o.x, y: p.y - o.y });
    const lines = page.paths.filter(p => p.cmds === 'ML' && p !== marker).map(p => p.pts.map(rel));
    const curves = page.paths.filter(p => p.cmds === 'MC').map(p => p.pts.map(rel));
    const circles = page.paths.filter(p => /^MCCCCZ/.test(p.cmds)).map(p => {
        const q = p.pts.map(rel), xs = q.map(a => a.x), ys = q.map(a => a.y);
        return { c: { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 }, r: (Math.max(...xs) - Math.min(...xs)) / 2 };
    });
    const rects = page.paths.filter(p => /^MLLLZ/.test(p.cmds)).map(p => {
        const q = p.pts.map(rel), xs = q.map(a => a.x), ys = q.map(a => a.y);
        return { c: { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 }, hw: (Math.max(...xs) - Math.min(...xs)) / 2, hh: (Math.max(...ys) - Math.min(...ys)) / 2 };
    });
    const closest = (list, f) => list.reduce((b, x) => Math.min(b, f(x)), Infinity);

    g.vertices.forEach(v => {
        const G = vertexGeom(g, v);
        if (v.shape === 'none') return;
        if (v.shape === 'rect') report(`vertex ${v.id} (rectangle)`, closest(rects, r => dist(r.c, G.c) + Math.abs(r.hw - G.hwPath) + Math.abs(r.hh - G.hhPath)));
        else report(`vertex ${v.id} (${v.shape})`, closest(circles, c => dist(c.c, G.c) + Math.abs(c.r - G.rPath)));
    });
    g.edges.forEach((e, i) => {
        const G = edgeGeom(g, e);
        const name = `edge ${i} ${e.a}-${e.b} (${e.a === e.b ? 'loop' : e.type})`;
        if (G.type === 'line') report(name, closest(lines, l => Math.max(dist(l[0], G.p0), dist(l[1], G.p3))));
        else report(name, closest(curves, c => Math.max(dist(c[0], G.p0), dist(c[1], G.p1), dist(c[2], G.p2), dist(c[3], G.p3))));
    });
    g.legs.forEach((l, i) => legGeoms(g, l).forEach(q => {
        report(`leg ${i}.${q.index} at ${l.v}`, closest(lines, s => Math.max(dist(s[0], q.p0), dist(s[1], q.p1))));
    }));
    // text: the first glyph of each node starts at the left end of the baseline of its box
    const texts = [];
    g.vertices.forEach(v => { const G = vertexGeom(g, v); if (v.text && v.shape !== 'dot') texts.push({ what: `text of vertex ${v.id}`, x: G.c.x - G.box.w / 2, y: G.c.y - (G.box.h - G.box.d) / 2 }); });
    labelGeoms(g).forEach(lb => texts.push({ what: `label "${lb.text}" (${lb.kind} ${lb.index})`, x: lb.c.x - lb.box.w / 2, y: lb.c.y - (lb.box.h - lb.box.d) / 2 }));
    texts.forEach(t => report(t.what, closest(page.glyphs, q => dist(rel(q), t)), 0.15));

    // reading the exported code back must give the same picture
    const back = parseTikz(generateTikz(g));
    back.name = g.name;
    const again = generateTikz(back);
    if (again !== generateTikz(g)) { failures++; console.log('  DIFF  export -> import -> export changes the code'); }
    if (back.unreadLines) { failures++; console.log('  DIFF  lines not read back: ' + back.unreadLines.join(' | ')); }
});
console.log(`\nLargest deviation: ${worst.toFixed(3)}pt. ${failures ? failures + ' problem(s).' : 'Everything agrees with pdfTeX.'}`);
console.log(`Files: ${dir}`);
process.exit(failures ? 1 : 0);
