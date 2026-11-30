/**
 * examples.js
 * The example gallery of the README: the dual graphs of the made-up curves in the gallery of the
 * Hobby Curve Editor, built with the editor's own modules.
 *
 *   node tools/examples.js     writes examples/gallery.tex and the gallery section of README.md
 *
 * The permalinks point to the public editor (PUBLIC_URL). Run "npm run screenshots" for the pictures.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { newGraph, newVertex, newLeg, compactGraph } from '../js/model.js';
import { addEdge, extract, insert } from '../js/ops.js';
import { newText, newBrace } from '../js/annotations.js';
import { generateTikz, libraryHeader, libraryEntry } from '../js/tikz-io.js';

export const PUBLIC_URL = 'https://max-schwegele.github.io/dual-graph-editor/';
export const HOBBY_URL = 'https://github.com/max-schwegele/hobby-editor';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// --- Building blocks, in picture units ---

export function graph(name, settings = {}) {
    const g = newGraph(name, settings);
    return {
        g,
        vertex(id, x, y, text = '0', extra = {}) { g.vertices.push({ ...newVertex(id, x, y, text), ...extra }); return id; },
        edge(a, b, extra = {}) { const i = addEdge(g, a, b); Object.assign(g.edges[i], extra); return g.edges[i]; },
        leg(v, angle, extra = {}) { const l = { ...newLeg(v, angle, 1), ...extra }; g.legs.push(l); return l; },
        text(x, y, t, labelSize = null) { g.annotations.push({ ...newText(x, y, t), labelSize }); },
        brace([x0, y0], [x1, y1], label, labelSize = 'scriptsize') { g.annotations.push({ ...newBrace(x0, y0, x1, y1), label, labelSize }); }
    };
}

// --- The pictures (the names are those of the curves in the Hobby gallery) ---

// A genus 1 component with two rational tails, each carrying two marked points: a point of M_{1,4}-bar
function stableCurve() {
    const b = graph('stable-curve');
    b.vertex('E', 0, 0, '1');
    b.vertex('A', -1.5, 0); b.vertex('B', 1.5, 0);
    b.edge('E', 'A'); b.edge('E', 'B');
    b.leg('A', 180, { count: 2, step: 40, label: '$p_#$', indexStart: 1 });
    b.leg('B', 0, { count: 2, step: -40, label: '$p_#$', indexStart: 3 });
    return b.g;
}

// An irreducible rational curve with one node: a loop
function nodalCubic() {
    const b = graph('nodal-cubic');
    b.vertex('A', 0, 0);
    b.edge('A', 'A', { in: 225, out: 135, label: '$q$', labelSide: -1 }); // the label outside the loop
    b.leg('A', 0, { label: '$p$' });
    return b.g;
}

// A genus 2 component with n rational tails, two marked points on each: one tail is drawn, the others
// are copies of it (Duplicate and Move of the Select tool)
function comb() {
    const b = graph('comb', { labelSize: 'small' });
    b.vertex('S', 0, 1.8, '2');
    b.vertex('A', -3.6, 0);
    b.leg('A', 270, { count: 2, step: 60, len: 0.9, label: '$p_{1,#}$', indexStart: 1, labelAngle: 270 });
    const tail = extract(b.g, ['A']);
    [[1.8, '2'], [3.6, '3'], [7.2, 'n']].forEach(([dx, i]) => {
        const { ids: [id] } = insert(b.g, tail, dx, 0);
        b.g.legs.find(l => l.v === id).label = `$p_{${i},#}$`;
    });
    b.g.vertices.slice(1).forEach(v => b.edge('S', v.id));
    b.text(1.8, 0, '$\\cdots$');
    b.brace([4.3, -1.6], [-4.3, -1.6], '$n$ tails', 'small');
    return b.g;
}

// Two rational components meeting in two nodes
function banana() {
    const b = graph('banana');
    b.vertex('A', 0, 0); b.vertex('B', 2, 0);
    b.edge('A', 'B', { label: '$q_1$' });
    b.edge('A', 'B', { label: '$q_2$', labelSide: -1 });
    b.leg('A', 180, { label: '$p_1$' });
    b.leg('B', 0, { label: '$p_2$' });
    return b.g;
}

// A smooth curve of genus 2 and the two elliptic curves meeting in a node it degenerates to
function degeneration() {
    const b = graph('degeneration');
    b.vertex('A', 0, 0, '2');
    b.text(1.5, 0, '$\\longrightarrow$');
    b.text(1.5, 0.4, '$t \\to 0$', 'small');
    b.vertex('B', 3, 0, '1'); b.vertex('C', 4.5, 0, '1');
    b.edge('B', 'C', { label: '$q$' });
    return b.g;
}

export function buildGallery() {
    return [stableCurve(), nodalCubic(), comb(), banana(), degeneration()];
}

// --- Output in the editor's own formats ---

// The same link as the editor's link button (compact JSON, deflate-raw, URL-safe Base64)
export function permalink(library, index = 0, base = PUBLIC_URL) {
    const json = JSON.stringify({ l: library.map(compactGraph), i: index });
    const b64 = zlib.deflateRawSync(Buffer.from(json)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    return `${base}#p=${b64}`;
}

export const pictureTikz = (g) => generateTikz(g);

// The same file as "Export library" of the editor
export const libraryTex = (library, link) => libraryHeader(link) + library.map(libraryEntry).join('');

// --- The gallery of the README ---

const CAPTIONS = {
    'stable-curve': ['A stable curve of genus 1 with four marked points',
        'The genus inside the vertices; the marked points as fans of legs with the numbered label <code>$p_#$</code>.'],
    'nodal-cubic': ['A nodal cubic with a marked point',
        'The node is a loop at the vertex, with a label; the marked point is a leg.'],
    'comb': ['A genus 2 curve with <i>n</i> rational tails',
        'One tail drawn and copied with Duplicate and Move; a brace with a label and free text <code>$\\cdots$</code>.'],
    'banana': ['Two rational curves meeting in two nodes',
        'A second edge between the same two vertices: the parallel edges fan out by themselves.'],
    'degeneration': ['A genus 2 curve degenerating to two elliptic curves',
        'Free text between two graphs, and a label on the edge.']
};

const README_START = '<!-- gallery:start (written by tools/examples.js) -->';
const README_END = '<!-- gallery:end -->';
const pngWidth = (file) => fs.readFileSync(file).readUInt32BE(16);
// All pictures at the same scale (README px per px of the 250 dpi render), so that the text has the same size everywhere
const GALLERY_SCALE = 0.55;

export function galleryMarkdown(library) {
    const cell = (g, span = 1) => {
        const [title, text] = CAPTIONS[g.name] || [g.name, ''];
        const png = path.join(ROOT, 'img', 'gallery', `${g.name}.png`);
        const width = fs.existsSync(png) ? ` width="${Math.round(pngWidth(png) * GALLERY_SCALE)}"` : '';
        return `<td${span > 1 ? ` colspan="${span}"` : ' width="50%"'} valign="top">` +
            `<p align="center"><a href="${permalink([g])}"><img src="img/gallery/${g.name}.png"${width} alt="${title.replace(/<[^>]+>/g, '')}"></a></p>` +
            `<b>${title}</b><br>${text}<br><a href="${permalink([g])}">Open in the editor</a></td>`;
    };
    const rows = [];
    for (let i = 0; i < library.length; i += 2) {
        const pair = library.slice(i, i + 2);
        rows.push(`<tr>\n${pair.length === 2 ? pair.map(g => cell(g)).join('\n') : cell(pair[0], 2)}\n</tr>`);
    }
    return [README_START, '<table>', ...rows, '</table>', '',
        `All five graphs as one library: [open in the editor](${permalink(library)}) or [examples/gallery.tex](examples/gallery.tex), ` +
        'to use as <code>\\DualGraph{comb}</code> and so on.', README_END].join('\n');
}

export function updateReadme(library) {
    const file = path.join(ROOT, 'README.md');
    const text = fs.readFileSync(file, 'utf8');
    const a = text.indexOf(README_START), b = text.indexOf(README_END);
    if (a === -1 || b === -1) throw new Error('README.md has no gallery markers');
    fs.writeFileSync(file, text.slice(0, a) + galleryMarkdown(library) + text.slice(b + README_END.length));
}

export function writeGallery(library = buildGallery()) {
    fs.writeFileSync(path.join(ROOT, 'examples', 'gallery.tex'), libraryTex(library, permalink(library)));
    updateReadme(library);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    writeGallery();
    console.log('Wrote examples/gallery.tex and the gallery of README.md');
}
