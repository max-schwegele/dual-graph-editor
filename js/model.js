/**
 * model.js
 * The data of one picture ("graph"), in TikZ picture coordinates.
 *
 * graph = {
 *   name,
 *   scale, xscale, yscale, lineWidth, loopSize, vertexSize, vertexFont, labelSize, dotSize, legLength,
 *   bboxMode, bbox: { minX, minY, maxX, maxY } | null,
 *   vertices: [ vertex ], edges: [ edge ], legs: [ leg ], annotations: [ text | brace ]
 * }
 *
 * vertex = { id, x, y,
 *   text,                      // LaTeX inside the vertex, e.g. the genus
 *   shape,                     // 'circle' | 'rect' | 'dot' (small filled disc, no text) | 'none' (text only)
 *   size,                      // minimum diameter in pt (dot: its diameter); null = picture default
 *   font,                      // LaTeX size name of the text; null = picture default
 *   opts,                      // extra raw TikZ options, e.g. 'fill=gray!20'
 *   label, labelAngle, labelDist, labelFont, labelOpts }   // a label outside the vertex
 *
 * edge = { a, b,              // ids of its vertices; a loop has a === b
 *   type,                      // 'line' | 'bend' | 'loop'
 *   bend,                      // degrees; positive bends to the left of the direction a -> b
 *   looseness,                 // null = TikZ default 1
 *   in, out,                   // loop: the angles at which it enters and leaves the vertex
 *   loopSize,                  // loop: min distance in cm; null = picture default
 *   lw, opts,                  // line width in pt (null = picture default) and extra raw TikZ options
 *   label, labelPos,           // LaTeX label and its position along the edge (0..1)
 *   labelSide,                 // 1 = left of the direction a -> b, -1 = right (used while labelAngle is null)
 *   labelAngle, labelDist, labelFont, labelOpts }
 *
 * leg = { v,                  // id of its vertex
 *   angle, len,                // direction in degrees and length in picture units
 *   count, step,               // a fan of `count` legs, `step` degrees apart and centred on `angle`
 *   lw, opts,
 *   label, indexStart,         // every # in the label is the running number, starting at indexStart
 *   labelEnds,                 // true: only the first and the last leg of a fan carry the label
 *   labelAngle,                // null = in the direction of the leg
 *   labelDist, labelFont, labelOpts }
 */
import { DEFAULTS } from './defaults.js';

export function newGraph(name = 'Graph 1', settings = {}) {
    return { name, ...JSON.parse(JSON.stringify(DEFAULTS.picture)), ...settings, vertices: [], edges: [], legs: [], annotations: [] };
}

// Fills in whatever an older or hand-made object lacks
export function normalizeGraph(g) {
    const d = DEFAULTS.picture;
    Object.keys(d).forEach(k => { if (g[k] === undefined) g[k] = d[k]; });
    ['vertices', 'edges', 'legs', 'annotations'].forEach(k => { if (!Array.isArray(g[k])) g[k] = []; });
    g.vertices = g.vertices.map(v => ({ ...newVertex(v.id, v.x, v.y), ...v }));
    g.edges = g.edges.map(e => ({ ...newEdge(e.a, e.b), ...e }));
    g.legs = g.legs.map(l => ({ ...newLeg(l.v, l.angle, l.len), ...l }));
    return g;
}

/**
 * A copy of a graph without everything that normalizeGraph() fills in again: used for permalinks,
 * which should be as short as possible.
 */
export function compactGraph(g) {
    const strip = (item, base, keep) => {
        const out = {};
        Object.keys(item).forEach(k => { if (keep.includes(k) || JSON.stringify(item[k]) !== JSON.stringify(base[k])) out[k] = item[k]; });
        return out;
    };
    const d = DEFAULTS.picture, out = {};
    Object.keys(g).forEach(k => { if (!(k in d) || JSON.stringify(g[k]) !== JSON.stringify(d[k])) out[k] = g[k]; });
    out.vertices = (g.vertices || []).map(v => strip(v, newVertex(v.id, v.x, v.y), ['id', 'x', 'y']));
    out.edges = (g.edges || []).map(e => strip(e, newEdge(e.a, e.b), ['a', 'b']));
    out.legs = (g.legs || []).map(l => strip(l, newLeg(l.v, l.angle, l.len), ['v', 'angle', 'len']));
    if (!out.annotations || out.annotations.length === 0) delete out.annotations;
    return out;
}

export function newVertex(id, x, y, text = '0') {
    return { id, x, y, text, shape: 'circle', size: null, font: null, opts: '',
        label: '', labelAngle: 90, labelDist: 0, labelFont: null, labelOpts: '' };
}

export function newEdge(a, b) {
    const e = { a, b, type: a === b ? 'loop' : 'line', bend: 0, looseness: null, in: 135, out: 45, loopSize: null, lw: null, opts: '',
        label: '', labelPos: 0.5, labelSide: 1, labelAngle: null, labelDist: 0, labelFont: null, labelOpts: '' };
    return e;
}

export function newLeg(v, angle = 90, len = DEFAULTS.picture.legLength) {
    return { v, angle, len, count: 1, step: -20, lw: null, opts: '',
        label: '', indexStart: 0, labelEnds: false, labelAngle: null, labelDist: 0, labelFont: null, labelOpts: '' };
}

// A, B, ..., Z, AA, AB, ...
function idAt(n) {
    let s = '';
    for (n += 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s;
    return s;
}

export function nextVertexId(g, taken = []) {
    const used = new Set([...g.vertices.map(v => v.id), ...taken]);
    for (let i = 0; ; i++) if (!used.has(idAt(i))) return idAt(i);
}

export const vertexById = (g, id) => g.vertices.find(v => v.id === id) || null;

// Angles of the legs of a fan, in the order of their numbers
export function legAngles(leg) {
    const n = Math.max(1, Math.round(leg.count || 1));
    const out = [];
    for (let i = 0; i < n; i++) out.push(leg.angle + (i - (n - 1) / 2) * (n > 1 ? (leg.step || 0) : 0));
    return out;
}

export const norm360 = (a) => ((a % 360) + 360) % 360;

/**
 * Removes a vertex together with its edges and legs.
 */
export function deleteVertex(g, id) {
    g.vertices = g.vertices.filter(v => v.id !== id);
    g.edges = g.edges.filter(e => e.a !== id && e.b !== id);
    g.legs = g.legs.filter(l => l.v !== id);
}

/**
 * A free direction for a new loop or leg at a vertex: the middle of the widest gap between the
 * directions that are already used there (edges, loops and legs). `prefer` is used at an empty vertex.
 */
export function freeDirection(g, id, prefer = 90) {
    const v = vertexById(g, id);
    if (!v) return prefer;
    const dirs = [];
    const sx = (g.scale || 1) * (g.xscale || 1), sy = (g.scale || 1) * (g.yscale || 1);
    g.edges.forEach(e => {
        if (e.a === id && e.b === id) { dirs.push(norm360(e.in), norm360(e.out)); return; }
        if (e.a !== id && e.b !== id) return;
        const o = vertexById(g, e.a === id ? e.b : e.a);
        if (!o) return;
        let d = Math.atan2((o.y - v.y) * sy, (o.x - v.x) * sx) * 180 / Math.PI;
        if (e.type === 'bend') d += e.a === id ? e.bend : -e.bend;
        dirs.push(norm360(d));
    });
    g.legs.forEach(l => { if (l.v === id) legAngles(l).forEach(a => dirs.push(norm360(a))); });
    if (dirs.length === 0) return prefer;
    dirs.sort((a, b) => a - b);
    let best = -1, mid = prefer;
    for (let i = 0; i < dirs.length; i++) {
        const a = dirs[i], b = i === dirs.length - 1 ? dirs[0] + 360 : dirs[i + 1];
        // among equally wide gaps, take the one closest to the preferred direction
        const m = norm360((a + b) / 2), w = b - a;
        const closer = Math.abs(((m - prefer + 540) % 360) - 180) < Math.abs(((mid - prefer + 540) % 360) - 180);
        if (w > best + 1e-6 || (Math.abs(w - best) <= 1e-6 && closer)) { best = w; mid = m; }
    }
    return Math.round(mid);
}
