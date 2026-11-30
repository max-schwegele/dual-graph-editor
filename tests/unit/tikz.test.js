// The TikZ code: what the editor writes, and that it reads all of it back
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGraph, newVertex, newLeg } from '../../js/model.js';
import { addEdge } from '../../js/ops.js';
import { generateTikz, parseTikz, splitLibrary, libraryHeader, libraryEntry, HELPER_PREAMBLE } from '../../js/tikz-io.js';
import { buildGallery } from '../../tools/examples.js';

const body = (t) => t.split('\n').slice(1, -1).map(l => l.trim());
const reexport = (t) => { const g = parseTikz(t); assert.equal(g.unreadLines, undefined, `unread: ${g.unreadLines}`); return generateTikz(g); };

function sample() {
    const g = newGraph('sample');
    g.vertices.push(newVertex('A', 0, 0, '1'), newVertex('B', 2, 0, '0'));
    addEdge(g, 'A', 'B'); addEdge(g, 'A', 'B'); addEdge(g, 'A', 'A');
    g.edges[0].label = '$q$';
    g.legs.push({ ...newLeg('B', 0, 1), label: '$p_#$', count: 2, step: -40, indexStart: 1 });
    g.legs.push(newLeg('A', 270, 0.6));
    return g;
}

test('a graph is written with the short helper commands', () => {
    assert.deepEqual(body(generateTikz(sample())), [
        '\\nd{A}{0,0}{1}',
        '\\nd{B}{2,0}{0}',
        '\\edb{A}{B}{left=30}',
        '\\lb{1,0.3926}{90}{$q$}',
        '\\edb{A}{B}{right=30}',
        '\\lp{A}{225}{135}',
        '% graph legs {"count":2,"angle":0,"step":-40,"label":"$p_\\u0023$","labelAngle":null,"indexStart":1}',
        '\\lgl{B}{20}{1}{[graph label]20:{$p_1$}}',
        '\\lgl{B}{340}{1}{[graph label]340:{$p_2$}}',
        '\\lg{A}{270}{0.6}'
    ]);
    assert.ok(generateTikz(sample()).startsWith('\\begin{tikzpicture}[scale=0.8, bezier bounding box]'));
});

test('everything the editor writes is read back unchanged', () => {
    const g = sample();
    g.vertices[0].label = '$C_1$'; g.vertices[0].labelAngle = 135; g.vertices[0].shape = 'rect'; g.vertices[0].opts = 'fill=gray!20';
    g.vertices.push({ ...newVertex('C', 1, -1.5, ''), shape: 'dot' });
    addEdge(g, 'B', 'C'); g.edges[3].opts = 'dashed'; g.edges[3].lw = 1.2;
    g.legs[1].labelEnds = false; g.legs[1].opts = 'red';
    g.annotations.push({ type: 'text', x: 3, y: 1, text: '$\\cdots$', labelSize: 'small' });
    g.annotations.push({ type: 'brace', x0: 3, y0: -2, x1: -1, y1: -2, label: '$n$', amplitude: 4, labelSize: 'scriptsize' });
    Object.assign(g, { scale: 1.2, lineWidth: 1, labelSize: 'small' });
    const once = generateTikz(g);
    assert.equal(reexport(once), once);
    for (const p of buildGallery()) { const t = generateTikz(p); assert.equal(reexport(t), t, p.name); }
});

test('hand-written pictures with \\nd, \\ed, \\edb and \\lp are read', () => {
    const g = parseTikz(`\\begin{tikzpicture}[scale=0.8]
    \\nd{A}{-1,0}{0}
    \\nd{B}{0.5,0}{2}
    \\edb{A}{B}{left=30}
    \\edb{A}{B}{right=30}
    \\lp{A}{225}{135}
    \\ed{B}{A}
\\end{tikzpicture}`);
    assert.equal(g.unreadLines, undefined);
    assert.deepEqual(g.vertices.map(v => [v.id, v.x, v.y, v.text]), [['A', -1, 0, '0'], ['B', 0.5, 0, '2']]);
    assert.deepEqual(g.edges.map(e => e.a === e.b ? 'loop' : e.type), ['bend', 'bend', 'loop', 'line']);
    assert.equal(g.scale, 0.8);
});

test('lines the editor cannot read are reported, not dropped silently', () => {
    const g = parseTikz('\\begin{tikzpicture}\n    \\nd{A}{0,0}{0}\n    \\draw (0,0) circle (1);\n    \\fill (1,1) rectangle (2,2);\n\\end{tikzpicture}');
    assert.equal(g.vertices.length, 1);
    assert.equal(g.unreadLines.length, 2);
    assert.match(g.unreadLines.join('\n'), /circle/);
});

test('a library file holds the helpers once and every picture under its name', () => {
    const lib = buildGallery();
    const text = libraryHeader('https://example.org/#p=x') + lib.map(libraryEntry).join('');
    assert.equal(text.split('\\providecommand{\\nd}').length, 2, 'the helpers come once');
    assert.ok(text.includes('\\providecommand{\\DualGraph}[2][]'));
    assert.ok(text.includes('% Permalink: https://example.org/#p=x'));
    const pics = splitLibrary(text);
    assert.deepEqual(pics.map(p => p.name), lib.map(g => g.name));
    pics.forEach((p, i) => assert.equal(generateTikz(parseTikz(p.tikz)), generateTikz(lib[i]), p.name));
    // a label with # in it cannot break \newcommand, whose arguments are #1, #2, ...
    assert.ok(!/% graph legs .*#/.test(text));
    assert.ok(HELPER_PREAMBLE.includes('graph vertex/.style'));
});
