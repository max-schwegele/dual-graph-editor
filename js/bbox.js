/**
 * bbox.js
 * Bounding boxes: the extent of a picture on paper, and the Auto-Box and Max-Box built from it.
 * Boxes are returned in picture units; the padding is given in cm on paper, so it looks the same for
 * every scale and on every side.
 */
import { PT_PER_CM, innerSepPt } from './labels.js';
import { vertexGeom, edgeGeom, edgeExtent, edgePoint, legGeoms, labelGeoms, lineWidthOf, unitPt } from './tikzgeom.js';
import { vertexById } from './model.js';
import { annotationBoxes } from './annotations.js';

/** Extent of everything in the picture, in pt on paper, or null for an empty picture. */
export function contentBoxPt(g) {
    const b = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
    const add = (x, y, rx = 0, ry = rx) => {
        b.minX = Math.min(b.minX, x - rx); b.maxX = Math.max(b.maxX, x + rx);
        b.minY = Math.min(b.minY, y - ry); b.maxY = Math.max(b.maxY, y + ry);
    };
    g.vertices.forEach(v => {
        const V = vertexGeom(g, v);
        if (v.shape === 'rect') add(V.c.x, V.c.y, V.hw, V.hh); else add(V.c.x, V.c.y, V.r);
    });
    g.edges.forEach(e => {
        const eg = edgeGeom(g, e);
        if (!eg) return;
        const half = lineWidthOf(g, e) / 2;
        edgeExtent(eg).forEach(p => add(p.x, p.y, half));
        if (e.a === e.b) { // the empty node TikZ puts in the middle of a loop
            const m = edgePoint(eg, 0.5), r = innerSepPt() + half;
            add(m.x, m.y, r);
        }
    });
    g.legs.forEach(l => {
        const half = lineWidthOf(g, l) / 2;
        legGeoms(g, l).forEach(q => { add(q.p0.x, q.p0.y, half); add(q.p1.x, q.p1.y, half); });
    });
    labelGeoms(g, false).forEach(lb => add(lb.c.x, lb.c.y, lb.hw, lb.hh));
    annotationBoxes(g).forEach(a => { add(a.minX, a.minY); add(a.maxX, a.maxY); });
    return Number.isFinite(b.minX) ? b : null;
}

// A box in pt on paper as a box in picture units (the scales may mirror it)
function toPicture(g, b) {
    const u = unitPt(g);
    const xs = [b.minX / u.x, b.maxX / u.x], ys = [b.minY / u.y, b.maxY / u.y];
    const r = (v) => Number(v.toFixed(4));
    return { minX: r(Math.min(...xs)), maxX: r(Math.max(...xs)), minY: r(Math.min(...ys)), maxY: r(Math.max(...ys)) };
}

// Content plus padding (cm on paper) on every side
export function autoBox(g, padCm = 0) {
    const c = contentBoxPt(g);
    if (!c) return null;
    const p = padCm * PT_PER_CM;
    return toPicture(g, { minX: c.minX - p, maxX: c.maxX + p, minY: c.minY - p, maxY: c.maxY + p });
}

// Every picture gets the paper size of the largest content among `graphs`, plus padding,
// centred on its own content. `g` should be one of `graphs` (or its live version).
export function maxBox(g, graphs, padCm = 0) {
    const c = contentBoxPt(g);
    if (!c) return null;
    let w = c.maxX - c.minX, h = c.maxY - c.minY;
    graphs.forEach(t => {
        const o = contentBoxPt(t);
        if (o) { w = Math.max(w, o.maxX - o.minX); h = Math.max(h, o.maxY - o.minY); }
    });
    const p = padCm * PT_PER_CM, ex = (w - (c.maxX - c.minX)) / 2 + p, ey = (h - (c.maxY - c.minY)) / 2 + p;
    return toPicture(g, { minX: c.minX - ex, maxX: c.maxX + ex, minY: c.minY - ey, maxY: c.maxY + ey });
}

// The box a picture should have for its mode, or undefined for modes without an automatic box
export function boxForMode(g, mode, graphs, padCm) {
    if (mode === 'auto') return autoBox(g, padCm);
    if (mode === 'max') return maxBox(g, graphs, padCm);
    return undefined;
}

export { vertexById };
