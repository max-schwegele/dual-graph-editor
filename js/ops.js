/**
 * ops.js
 * Operations on a graph that the tools share: adding edges so that parallel edges fan out nicely,
 * and copying, mirroring, rotating and aligning groups of vertices with everything attached to them.
 */
import { newEdge, newLeg, newVertex, nextVertexId, vertexById, freeDirection, norm360 } from './model.js';

const pairKey = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);

// Bends of k parallel edges between two vertices, as in the dual graphs of the Stable Curves Visualizer
const FAN = { 1: [0], 2: [30, -30], 3: [30, 0, -30], 4: [45, 15, -15, -45], 5: [50, 25, 0, -25, -50], 6: [60, 36, 12, -12, -36, -60] };
function fan(k) {
    if (FAN[k]) return FAN[k];
    const out = [];
    for (let i = 0; i < k; i++) out.push(Math.round(70 - 140 * i / (k - 1)));
    return out;
}

// The bend of an edge as seen in the direction from the smaller to the larger id
const orientedBend = (e) => ((e.type === 'bend' ? e.bend : 0) * (e.a < e.b ? 1 : -1));

/**
 * Parallel edges between a and b. If their bends are still the standard fan (nobody bent one by hand),
 * they are spread anew, e.g. after an edge was added or removed.
 */
export function refanEdges(g, a, b, force = false) {
    const group = g.edges.filter(e => e.a !== e.b && pairKey(e.a, e.b) === pairKey(a, b));
    if (group.length === 0) return;
    if (!force) {
        // was the rest a standard fan before this change?
        const others = group.slice(0, -1);
        const std = fan(others.length).slice().sort((x, y) => y - x);
        const cur = others.map(orientedBend).sort((x, y) => y - x);
        if (others.length && !cur.every((v, i) => Math.abs(v - std[i]) < 1e-6)) return;
    }
    // keep the order the edges have now (top to bottom), the new one takes the remaining place
    const order = group.map((e, i) => ({ e, i, b: orientedBend(e), isNew: !force && i === group.length - 1 }));
    order.sort((x, y) => (x.isNew ? 1 : 0) - (y.isNew ? 1 : 0) || y.b - x.b || x.i - y.i);
    fan(group.length).forEach((bend, i) => {
        const e = order[i].e, signed = bend * (e.a < e.b ? 1 : -1);
        e.type = signed === 0 ? 'line' : 'bend';
        e.bend = signed;
    });
}

// After an edge was removed: close the gap in the fan it belonged to
export function refanAfterRemoval(g, a, b, removedBend) {
    const group = g.edges.filter(e => e.a !== e.b && pairKey(e.a, e.b) === pairKey(a, b));
    if (group.length === 0) return;
    const std = fan(group.length + 1).slice().sort((x, y) => y - x);
    const cur = [...group.map(orientedBend), removedBend].sort((x, y) => y - x);
    if (!cur.every((v, i) => Math.abs(v - std[i]) < 1e-6)) return;
    const order = group.map((e, i) => ({ e, i, b: orientedBend(e) })).sort((x, y) => y.b - x.b || x.i - y.i);
    fan(group.length).forEach((bend, i) => {
        const e = order[i].e, signed = bend * (e.a < e.b ? 1 : -1);
        e.type = signed === 0 ? 'line' : 'bend';
        e.bend = signed;
    });
}

/** Adds an edge between two vertices (a loop if they are the same) and returns its index. */
export function addEdge(g, a, b) {
    const e = newEdge(a, b);
    if (a === b) {
        const loops = g.edges.filter(x => x.a === a && x.b === a).length;
        // one or two loops open by 90 degrees, more of them by 60
        const spread = loops >= 2 ? 60 : 90;
        const dir = Math.round(freeDirection(g, a, 90) / 15) * 15;
        e.in = norm360(dir + spread / 2); e.out = norm360(dir - spread / 2);
        // keep the familiar look "in=135, out=45" rather than "in=135, out=45+360"
        if (e.out > e.in && e.out - e.in > 180) e.out -= 360;
        g.edges.push(e);
        return g.edges.length - 1;
    }
    g.edges.push(e);
    refanEdges(g, a, b);
    return g.edges.length - 1;
}

export function removeEdge(g, index) {
    const e = g.edges[index];
    if (!e) return;
    const bend = orientedBend(e);
    g.edges.splice(index, 1);
    if (e.a !== e.b) refanAfterRemoval(g, e.a, e.b, bend);
}

export function addLeg(g, id, angle = null, len = null) {
    const leg = newLeg(id, angle === null ? freeDirection(g, id, 90) : angle, len === null ? (g.legLength || 0.6) : len);
    g.legs.push(leg);
    return g.legs.length - 1;
}

// --- Groups of vertices -------------------------------------------------------------------------

/** The selected vertices with the edges between them, their legs and the selected annotations, as a copy. */
export function extract(g, ids, annIdx = []) {
    const set = new Set(ids);
    return JSON.parse(JSON.stringify({
        vertices: g.vertices.filter(v => set.has(v.id)),
        edges: g.edges.filter(e => set.has(e.a) && set.has(e.b)),
        legs: g.legs.filter(l => set.has(l.v)),
        annotations: annIdx.map(i => g.annotations[i]).filter(Boolean)
    }));
}

/** Inserts a copy made by extract() with fresh ids. Returns { ids, annIdx } of the new elements. */
export function insert(g, part, dx = 0, dy = 0) {
    const map = new Map(), taken = [];
    part.vertices.forEach(v => { const id = nextVertexId(g, taken); taken.push(id); map.set(v.id, id); });
    const ids = [];
    part.vertices.forEach(v => { const n = { ...newVertex('', 0, 0), ...v, id: map.get(v.id), x: v.x + dx, y: v.y + dy }; g.vertices.push(n); ids.push(n.id); });
    part.edges.forEach(e => g.edges.push({ ...e, a: map.get(e.a), b: map.get(e.b) }));
    part.legs.forEach(l => g.legs.push({ ...l, v: map.get(l.v) }));
    const annIdx = [];
    (part.annotations || []).forEach(a => {
        const n = { ...a };
        if (n.type === 'text') { n.x += dx; n.y += dy; } else { n.x0 += dx; n.x1 += dx; n.y0 += dy; n.y1 += dy; }
        g.annotations.push(n); annIdx.push(g.annotations.length - 1);
    });
    return { ids, annIdx };
}

export function removeSelection(g, ids, annIdx = []) {
    const set = new Set(ids);
    g.vertices = g.vertices.filter(v => !set.has(v.id));
    g.edges = g.edges.filter(e => !set.has(e.a) && !set.has(e.b));
    g.legs = g.legs.filter(l => !set.has(l.v));
    const drop = new Set(annIdx);
    g.annotations = g.annotations.filter((a, i) => !drop.has(i));
}

const r4 = (v) => Number(v.toFixed(4));
const mapAnnotations = (g, annIdx, f) => annIdx.forEach(i => {
    const a = g.annotations[i];
    if (!a) return;
    if (a.type === 'text') { const p = f(a.x, a.y); a.x = p.x; a.y = p.y; }
    else { const p = f(a.x0, a.y0), q = f(a.x1, a.y1); a.x0 = p.x; a.y0 = p.y; a.x1 = q.x; a.y1 = q.y; }
});

export function moveSelection(g, ids, annIdx, dx, dy) {
    const set = new Set(ids);
    g.vertices.forEach(v => { if (set.has(v.id)) { v.x = r4(v.x + dx); v.y = r4(v.y + dy); } });
    mapAnnotations(g, annIdx, (x, y) => ({ x: r4(x + dx), y: r4(y + dy) }));
}

// Applies an angle map to everything that has a direction at the selected vertices
function mapAngles(g, set, f, flip) {
    g.vertices.forEach(v => { if (set.has(v.id) && v.labelAngle !== null && v.labelAngle !== undefined) v.labelAngle = norm360(f(v.labelAngle)); });
    g.edges.forEach(e => {
        if (!set.has(e.a) || !set.has(e.b)) return;
        if (e.a === e.b) {
            const i = f(e.in), o = f(e.out);
            // a mirrored loop is still drawn from "out" to "in"; the two simply swap sides
            e.in = flip ? norm360(o) : norm360(i); e.out = flip ? norm360(i) : norm360(o);
            if (e.out > e.in && e.out - e.in > 180) e.out -= 360;
            else if (e.in > e.out && e.in - e.out > 180) e.in -= 360;
        } else if (flip) { e.bend = -e.bend; e.labelSide = -(e.labelSide || 1); }
        if (e.labelAngle !== null && e.labelAngle !== undefined) e.labelAngle = norm360(f(e.labelAngle));
    });
    g.legs.forEach(l => {
        if (!set.has(l.v)) return;
        l.angle = norm360(f(l.angle));
        if (flip) l.step = -l.step;
        if (l.labelAngle !== null && l.labelAngle !== undefined) l.labelAngle = norm360(f(l.labelAngle));
    });
}

// Mirror at the horizontal line y = a
export function mirrorAtY(g, ids, annIdx, a = 0) {
    const set = new Set(ids);
    g.vertices.forEach(v => { if (set.has(v.id)) v.y = r4(2 * a - v.y); });
    mapAngles(g, set, (t) => -t, true);
    mapAnnotations(g, annIdx, (x, y) => ({ x, y: r4(2 * a - y) }));
    annIdx.forEach(i => { const n = g.annotations[i]; if (n && n.type === 'brace') [n.x0, n.y0, n.x1, n.y1] = [n.x1, n.y1, n.x0, n.y0]; });
}

// Mirror at the vertical line x = a
export function mirrorAtX(g, ids, annIdx, a = 0) {
    const set = new Set(ids);
    g.vertices.forEach(v => { if (set.has(v.id)) v.x = r4(2 * a - v.x); });
    mapAngles(g, set, (t) => 180 - t, true);
    mapAnnotations(g, annIdx, (x, y) => ({ x: r4(2 * a - x), y }));
    annIdx.forEach(i => { const n = g.annotations[i]; if (n && n.type === 'brace') [n.x0, n.y0, n.x1, n.y1] = [n.x1, n.y1, n.x0, n.y0]; });
}

// Rotate counterclockwise around (cx, cy)
export function rotateSelection(g, ids, annIdx, deg, cx = 0, cy = 0) {
    const set = new Set(ids), t = deg * Math.PI / 180, c = Math.cos(t), s = Math.sin(t);
    const rot = (x, y) => ({ x: r4(cx + (x - cx) * c - (y - cy) * s), y: r4(cy + (x - cx) * s + (y - cy) * c) });
    g.vertices.forEach(v => { if (set.has(v.id)) { const p = rot(v.x, v.y); v.x = p.x; v.y = p.y; } });
    mapAngles(g, set, (a) => a + deg, false);
    mapAnnotations(g, annIdx, rot);
}

/** Puts the selected vertices on one line: axis 'x' gives them the same x, 'y' the same y (their mean). */
export function alignSelection(g, ids, axis) {
    const vs = ids.map(id => vertexById(g, id)).filter(Boolean);
    if (vs.length < 2) return;
    const mean = r4(vs.reduce((s, v) => s + v[axis], 0) / vs.length);
    vs.forEach(v => { v[axis] = mean; });
}

/** Spaces the selected vertices evenly along an axis, keeping the outermost two where they are. */
export function distributeSelection(g, ids, axis) {
    const vs = ids.map(id => vertexById(g, id)).filter(Boolean).sort((p, q) => p[axis] - q[axis]);
    if (vs.length < 3) return;
    const lo = vs[0][axis], hi = vs[vs.length - 1][axis];
    vs.forEach((v, i) => { v[axis] = r4(lo + (hi - lo) * i / (vs.length - 1)); });
}

// Centre of the selected vertices and annotations (middle of their extent)
export function selectionCentre(g, ids, annIdx = []) {
    const xs = [], ys = [];
    ids.forEach(id => { const v = vertexById(g, id); if (v) { xs.push(v.x); ys.push(v.y); } });
    annIdx.forEach(i => { const a = g.annotations[i]; if (!a) return; if (a.type === 'text') { xs.push(a.x); ys.push(a.y); } else { xs.push(a.x0, a.x1); ys.push(a.y0, a.y1); } });
    if (xs.length === 0) return { x: 0, y: 0 };
    return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
}
