/**
 * tikzgeom.js
 * Where TikZ puts everything: the size of vertices, the course of edges, bends, loops and legs, and
 * the position of labels. The preview and the bounding box are drawn from these numbers, which follow
 * TikZ's own rules (shapes circle and rectangle, the "to" paths of the topaths library, label=angle:text)
 * and are checked against pdfTeX in tools/verify.
 *
 * All results are in TeX points on paper, y pointing up, relative to the origin of the picture.
 */
import { PT_PER_CM, fontPt, innerSepPt, textBox, labelPlacement, pointBorderPt, splitOptions, substituteIndex, LABEL_OUTER_SEP_PT } from './labels.js';
import { vertexById, legAngles, norm360 } from './model.js';

const RAD = Math.PI / 180;
const num = (v, d) => { const x = parseFloat(v); return Number.isFinite(x) ? x : d; };
const nonZero = (v) => { const x = num(v, 1); return x === 0 ? 0.001 : x; };

// Factors from picture units to pt on paper (negative for mirrored pictures)
export function unitPt(g) {
    const s = nonZero(g.scale);
    return { x: s * nonZero(g.xscale) * PT_PER_CM, y: s * nonZero(g.yscale) * PT_PER_CM, s };
}
export const toPt = (g, x, y) => { const u = unitPt(g); return { x: x * u.x, y: y * u.y }; };
export const fromPt = (g, p) => { const u = unitPt(g); return { x: p.x / u.x, y: p.y / u.y }; };

// A length such as "3pt", "2mm" or "0.5cm" in pt
export function lengthPt(str, fallback = null) {
    const m = String(str ?? '').trim().match(/^(-?[\d.]+)\s*(pt|mm|cm|em|ex|in|bp)?$/);
    if (!m) return fallback;
    const f = { pt: 1, mm: PT_PER_CM / 10, cm: PT_PER_CM, em: 10, ex: 4.3, in: 72.27, bp: 1.00375 }[m[2] || 'pt'];
    return parseFloat(m[1]) * f;
}

// The value of a key in a raw option list, e.g. optionValue('fill=red, inner sep=1pt', 'inner sep') = '1pt'
export function optionValue(opts, key) {
    let found = null;
    splitOptions(opts).forEach(o => {
        const i = o.indexOf('=');
        if (i !== -1 && o.slice(0, i).trim() === key) found = o.slice(i + 1).trim();
    });
    return found;
}
export const hasOption = (opts, key) => splitOptions(opts).some(o => o === key);

export const lineWidthOf = (g, item) => {
    const own = item && item.lw !== null && item.lw !== undefined ? item.lw : lengthPt(optionValue(item && item.opts, 'line width'));
    return own !== null && own !== undefined ? own : num(g.lineWidth, 0.8);
};

/**
 * A vertex as TikZ builds the node: centre, text box, and the border that edges end at.
 * { c, shape, lw, r, rPath (circle) | hw, hh, hwPath, hhPath (rect), box, fontPt, drawn, filled }
 */
export function vertexGeom(g, v) {
    const c = toPt(g, v.x, v.y);
    const isDot = v.shape === 'dot';
    const lw = lineWidthOf(g, v);
    const size = fontPt(v.font || g.vertexFont);
    const box = isDot ? { w: 0, h: 0, d: 0 } : textBox(v.text, size);
    const innerOpt = lengthPt(optionValue(v.opts, 'inner sep'));
    const inner = isDot ? 0 : (innerOpt !== null ? innerOpt : innerSepPt());
    const outerOpt = lengthPt(optionValue(v.opts, 'outer sep'));
    const outer = isDot ? 0 : (outerOpt !== null ? outerOpt : lw / 2);
    const minOpt = lengthPt(optionValue(v.opts, 'minimum size'));
    const min = isDot ? (v.size || g.dotSize || 4) : (v.size || minOpt || g.vertexSize || 0);
    const hx = box.w / 2 + inner, hy = (box.h + box.d) / 2 + inner;
    const geo = { c, shape: v.shape, lw, box, fontPt: size, drawn: v.shape === 'circle' || v.shape === 'rect', filled: isDot };
    if (v.shape === 'rect') {
        geo.hwPath = Math.max(hx, min / 2); geo.hhPath = Math.max(hy, min / 2);
        geo.hw = geo.hwPath + outer; geo.hh = geo.hhPath + outer;
        geo.r = Math.hypot(geo.hw, geo.hh);
    } else {
        geo.rPath = Math.max(Math.hypot(hx, hy), min / 2);
        geo.r = geo.rPath + outer;
    }
    return geo;
}

// The point of the border of a vertex that is seen from its centre at the given angle (radians)
export function borderAt(vg, ang) {
    const cx = Math.cos(ang), cy = Math.sin(ang);
    if (vg.shape === 'rect') {
        const t = Math.min(Math.abs(cx) > 1e-12 ? vg.hw / Math.abs(cx) : Infinity, Math.abs(cy) > 1e-12 ? vg.hh / Math.abs(cy) : Infinity);
        return { x: vg.c.x + cx * t, y: vg.c.y + cy * t };
    }
    return { x: vg.c.x + cx * vg.r, y: vg.c.y + cy * vg.r };
}
const borderToward = (vg, p) => borderAt(vg, Math.atan2(p.y - vg.c.y, p.x - vg.c.x));
// Distance from the centre to the border in a direction (degrees)
export const borderDist = (vg, deg) => { const p = borderAt(vg, deg * RAD); return Math.hypot(p.x - vg.c.x, p.y - vg.c.y); };

const LOOSENESS = 0.3915; // TikZ: distance of the control points as a fraction of the chord

/**
 * The course of an edge: { type: 'line', p0, p3 } or { type: 'curve', p0, p1, p2, p3 }, or null when a
 * vertex is missing or the two vertices overlap.
 */
export function edgeGeom(g, e) {
    const va = vertexById(g, e.a), vb = vertexById(g, e.b);
    if (!va || !vb) return null;
    const A = vertexGeom(g, va), B = vertexGeom(g, vb);
    const u = unitPt(g);
    const kx = u.x / PT_PER_CM, ky = u.y / PT_PER_CM;   // the scales of the picture (negative when mirrored)
    if (e.a === e.b || e.type === 'loop') {
        // TikZ's loop leaves the border anchor at "out" and comes back to the one at "in". The control points
        // lie in these directions, min distance away; that offset is a coordinate, so the picture scale
        // applies to it. The curve itself starts where the line to its first control point leaves the vertex.
        // (The looseness=8 of TikZ's loop style does not reach an edge that is drawn with "edge [loop]".)
        const o = e.out * RAD, i = e.in * RAD;
        const ao = borderAt(A, o), ai = borderAt(A, i);
        const minD = num(e.loopSize, num(g.loopSize, 1.5)) * PT_PER_CM;
        const d = Math.max(minD, LOOSENESS * num(e.looseness, 1) * Math.hypot(ai.x - ao.x, ai.y - ao.y));
        const p1 = { x: ao.x + d * Math.cos(o) * kx, y: ao.y + d * Math.sin(o) * ky };
        const p2 = { x: ai.x + d * Math.cos(i) * kx, y: ai.y + d * Math.sin(i) * ky };
        return { type: 'curve', p0: borderToward(A, p1), p1, p2, p3: borderToward(A, p2) };
    }
    const dx = B.c.x - A.c.x, dy = B.c.y - A.c.y;
    if (Math.hypot(dx, dy) < 1e-6) return null;
    if (e.type !== 'bend' || !e.bend) return { type: 'line', p0: borderToward(A, B.c), p3: borderToward(B, A.c) };
    // "bend left=t" is out=t, in=180-t relative to the line between the two vertices. TikZ turns that line
    // in the coordinates of the picture, so with unequal x and y scales the angles are distorted on paper.
    const t = e.bend * RAD, ux = dx / kx, uy = dy / ky;
    const rot = (x, y, a) => ({ x: (x * Math.cos(a) - y * Math.sin(a)) * kx, y: (x * Math.sin(a) + y * Math.cos(a)) * ky });
    const d0 = rot(ux, uy, t), d3 = rot(-ux, -uy, -t);
    const p0 = borderToward(A, { x: A.c.x + d0.x, y: A.c.y + d0.y }), p3 = borderToward(B, { x: B.c.x + d3.x, y: B.c.y + d3.y });
    const cx = (p3.x - p0.x) / kx, cy = (p3.y - p0.y) / ky, chord = Math.atan2(cy, cx);
    const d = LOOSENESS * num(e.looseness, 1) * Math.hypot(cx, cy);
    return { type: 'curve', p0, p3,
        p1: { x: p0.x + d * Math.cos(chord + t) * kx, y: p0.y + d * Math.sin(chord + t) * ky },
        p2: { x: p3.x + d * Math.cos(chord + Math.PI - t) * kx, y: p3.y + d * Math.sin(chord + Math.PI - t) * ky } };
}

// Point and direction on an edge at t in [0, 1]
export function edgePoint(eg, t) {
    if (eg.type === 'line') {
        return { x: eg.p0.x + (eg.p3.x - eg.p0.x) * t, y: eg.p0.y + (eg.p3.y - eg.p0.y) * t, dx: eg.p3.x - eg.p0.x, dy: eg.p3.y - eg.p0.y };
    }
    const m = 1 - t, a = m * m * m, b = 3 * m * m * t, c = 3 * m * t * t, d = t * t * t;
    const { p0, p1, p2, p3 } = eg;
    let dx = 3 * m * m * (p1.x - p0.x) + 6 * m * t * (p2.x - p1.x) + 3 * t * t * (p3.x - p2.x);
    let dy = 3 * m * m * (p1.y - p0.y) + 6 * m * t * (p2.y - p1.y) + 3 * t * t * (p3.y - p2.y);
    if (Math.hypot(dx, dy) < 1e-9) { dx = p3.x - p0.x; dy = p3.y - p0.y; }
    return { x: a * p0.x + b * p1.x + c * p2.x + d * p3.x, y: a * p0.y + b * p1.y + c * p2.y + d * p3.y, dx, dy };
}

// The parameter of the point of an edge closest to p (pt), and its distance
export function projectOnEdge(eg, p) {
    let best = 0, bd = Infinity;
    for (let i = 0; i <= 60; i++) {
        const q = edgePoint(eg, i / 60), d = Math.hypot(q.x - p.x, q.y - p.y);
        if (d < bd) { bd = d; best = i / 60; }
    }
    let lo = Math.max(0, best - 1 / 60), hi = Math.min(1, best + 1 / 60);
    const dist = (t) => { const q = edgePoint(eg, t); return Math.hypot(q.x - p.x, q.y - p.y); };
    for (let it = 0; it < 30; it++) {
        const m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3;
        if (dist(m1) < dist(m2)) hi = m2; else lo = m1;
    }
    const t = (lo + hi) / 2;
    return { t, dist: dist(t) };
}

// Extent of an edge: its end points and, for curves, the extrema of the Bézier curve
export function edgeExtent(eg) {
    const pts = [eg.p0, eg.p3];
    if (eg.type === 'curve') {
        ['x', 'y'].forEach(k => {
            const a = eg.p0[k], b = eg.p1[k], c = eg.p2[k], d = eg.p3[k];
            // derivative: 3[(b-a)(1-t)^2 + 2(c-b)(1-t)t + (d-c)t^2]
            const qa = (d - 3 * c + 3 * b - a), qb = 2 * (c - 2 * b + a), qc = b - a;
            const roots = [];
            if (Math.abs(qa) < 1e-12) { if (Math.abs(qb) > 1e-12) roots.push(-qc / qb); }
            else {
                const disc = qb * qb - 4 * qa * qc;
                if (disc >= 0) { const s = Math.sqrt(disc); roots.push((-qb + s) / (2 * qa), (-qb - s) / (2 * qa)); }
            }
            roots.filter(t => t > 0 && t < 1).forEach(t => pts.push(edgePoint(eg, t)));
        });
    }
    return pts;
}

// The label of an edge: where it is attached, in which direction it lies, and its text
export function edgeLabelGeom(g, e, eg = edgeGeom(g, e)) {
    if (!eg || !e.label) return null;
    const pos = Math.max(0, Math.min(1, num(e.labelPos, 0.5)));
    const p = edgePoint(eg, pos);
    let angle = e.labelAngle;
    if (angle === null || angle === undefined) {
        // perpendicular to the edge, snapped to whole degrees so that the exported angle is exact
        angle = Math.round(norm360(Math.atan2(p.dy, p.dx) / RAD + (e.labelSide === -1 ? -90 : 90)));
    }
    return { at: { x: p.x, y: p.y }, angle: norm360(angle), text: e.label };
}

/**
 * The legs of a fan: [{ p0, p1, angle, text, labelAngle }] with p0 on the border of the vertex and
 * p1 the free end.
 */
export function legGeoms(g, leg) {
    const v = vertexById(g, leg.v);
    if (!v) return [];
    const V = vertexGeom(g, v), u = unitPt(g);
    const angles = legAngles(leg), n = angles.length;
    return angles.map((a, i) => {
        // the end is a coordinate of the picture, so its direction follows the scales
        const p1 = { x: V.c.x + leg.len * Math.cos(a * RAD) * u.x, y: V.c.y + leg.len * Math.sin(a * RAD) * u.y };
        const p0 = borderToward(V, p1);
        const labelled = leg.label && (!leg.labelEnds || i === 0 || i === n - 1);
        const start = Number.isFinite(leg.indexStart) ? leg.indexStart : 0;
        const dir = Math.atan2(p1.y - V.c.y, p1.x - V.c.x) / RAD;
        const la = leg.labelAngle === null || leg.labelAngle === undefined ? Math.round(norm360(dir)) : norm360(leg.labelAngle);
        return { p0, p1, angle: a, index: i, text: labelled ? substituteIndex(leg.label, start + i) : '', labelAngle: la,
            short: Math.hypot(p1.x - V.c.x, p1.y - V.c.y) <= Math.hypot(p0.x - V.c.x, p0.y - V.c.y) };
    });
}

/**
 * Every label of a picture with the box TikZ gives it:
 * [{ kind: 'vertex'|'edge'|'leg', index, sub, text, fontPt, c: {x, y}, hw, hh, box, opts }]
 * c is the centre of the label node; hw, hh its half size including the inner sep.
 */
export function labelGeoms(g, exact = true) {
    const out = [];
    const place = (kind, index, sub, text, font, anchor, angle, border, dist, opts, outer = LABEL_OUTER_SEP_PT) => {
        const size = fontPt(font || g.labelSize), box = textBox(text, size, exact);
        const off = labelPlacement(angle, border, dist, box, outer);
        out.push({ kind, index, sub, text, fontPt: size, c: { x: anchor.x + off.x, y: anchor.y + off.y }, hw: off.hw, hh: off.hh, box, opts: opts || '', angle });
    };
    g.vertices.forEach((v, i) => {
        if (!v.label) return;
        const V = vertexGeom(g, v), a = norm360(num(v.labelAngle, 90));
        place('vertex', i, 0, v.label, v.labelFont, V.c, a, borderDist(V, Math.trunc(Number(a.toFixed(1)))), v.labelDist, v.labelOpts);
    });
    g.edges.forEach((e, i) => {
        const L = edgeLabelGeom(g, e);
        if (L) place('edge', i, 0, L.text, e.labelFont, L.at, L.angle, pointBorderPt(Math.trunc(Number(L.angle.toFixed(1)))), e.labelDist, e.labelOpts);
    });
    g.legs.forEach((l, i) => {
        legGeoms(g, l).forEach(q => {
            // the node at the end of a leg and its label are part of the leg's path, so their outer sep
            // is half the line width of the leg
            const half = lineWidthOf(g, l) / 2;
            if (q.text) place('leg', i, q.index, q.text, l.labelFont, q.p1, q.labelAngle, pointBorderPt(Math.trunc(Number(q.labelAngle.toFixed(1))), half), l.labelDist, l.labelOpts, half);
        });
    });
    return out;
}

export { LABEL_OUTER_SEP_PT };
