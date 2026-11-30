/**
 * renderer.js
 * Draws the picture on the canvas exactly where TikZ will put it (see tikzgeom.js), plus the
 * things only the editor shows: selection highlights, handles and hit areas.
 */
import { PX_PER_PT, toScreen, screenUnit, IS_COARSE } from './geometry.js';
import { vertexGeom, edgeGeom, edgePoint, legGeoms, labelGeoms, lineWidthOf, toPt, unitPt } from './tikzgeom.js';
import { braceShape, braceLabelOffset, isVdots, annotFontPt, VDOTS_SPACING_PT, VDOTS_DOT_EM, ANNOT_MODES, BRACE_LINE_WIDTH } from './annotations.js';
import { textBox } from './labels.js';
import { drawText, optionColors, dashArray } from './mathlabel.js';

const SVGNS = 'http://www.w3.org/2000/svg';
export const GRAPH_MODES = ['vertex', 'edge', 'leg'];   // tools in which the graph itself is edited
const HILITE = '#2196f3';

let dom = {}, cb = {};
export function initRenderer(domElements, callbacks) { dom = domElements; cb = callbacks; }

const el = (name, attrs = {}, parent = null) => {
    const e = document.createElementNS(SVGNS, name);
    Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, v));
    if (parent) parent.appendChild(e);
    return e;
};
const down = (node, fn) => node.addEventListener('pointerdown', (e) => { if (e.button === 0) fn(e); });

function edgePathD(eg) {
    const a = toScreen(eg.p0), d = toScreen(eg.p3);
    if (eg.type === 'line') return `M ${a.x} ${a.y} L ${d.x} ${d.y}`;
    const b = toScreen(eg.p1), c = toScreen(eg.p2);
    return `M ${a.x} ${a.y} C ${b.x} ${b.y}, ${c.x} ${c.y}, ${d.x} ${d.y}`;
}

export function renderBbox(g, mode, vbWidth) {
    const group = dom.bboxGroup;
    group.innerHTML = '';
    const b = g.bbox;
    if (!b || !g.bboxMode || g.bboxMode === 'off' || (IS_COARSE && mode === 'pan')) return;
    const sw = screenUnit(vbWidth);
    const p = toScreen(toPt(g, b.minX, b.minY)), q = toScreen(toPt(g, b.maxX, b.maxY));
    const left = Math.min(p.x, q.x), top = Math.min(p.y, q.y), w = Math.abs(q.x - p.x), h = Math.abs(q.y - p.y);
    el('rect', { x: left, y: top, width: w, height: h, fill: 'url(#diagonalHatch)', stroke: '#9c27b0', 'stroke-dasharray': `${5 * sw},${5 * sw}`, 'stroke-width': 2 * sw, class: 'bbox-rect' }, group).style.pointerEvents = 'none';
    [['min', p], ['max', q]].forEach(([corner, s]) => {
        const size = 10 * sw;
        const handle = el('rect', { x: s.x - size / 2, y: s.y - size / 2, width: size, height: size, fill: '#9c27b0', stroke: '#fff', 'stroke-width': 1.5 * sw, class: 'bbox-handle' }, group);
        handle.style.cursor = 'grab';
        down(handle, (e) => { if (mode !== 'pan') cb.onBboxDown(corner, e); });
        handle.addEventListener('dblclick', (e) => { if (mode !== 'pan') cb.onBboxDblClick(e); });
    });
}

export function render(ctx) {
    const { g, active, selection, selectionAnn, selectRect, preview, mode, vbWidth } = ctx;
    const sw = screenUnit(vbWidth);
    const graphLive = GRAPH_MODES.includes(mode);
    const isActive = (kind, i) => active && active.kind === kind && active.index === i;
    ['selectGroup', 'edgesGroup', 'legsGroup', 'verticesGroup', 'labelsGroup', 'annotGroup', 'overlayGroup'].forEach(k => { dom[k].innerHTML = ''; });
    const sel = new Set(mode === 'select' ? selection : []);

    // --- Edges and loops ---
    const edgeGeoms = g.edges.map(e => edgeGeom(g, e));
    g.edges.forEach((e, i) => {
        const eg = edgeGeoms[i];
        if (!eg) return;
        const d = edgePathD(eg), lw = lineWidthOf(g, e), col = optionColors(e.opts);
        if (isActive('edge', i)) el('path', { d, fill: 'none', stroke: HILITE, 'stroke-opacity': 0.35, 'stroke-width': lw * PX_PER_PT + 8 * sw, 'stroke-linecap': 'round', class: 'active-halo' }, dom.selectGroup);
        const path = el('path', { d, fill: 'none', stroke: col.draw || '#000', 'stroke-width': lw * PX_PER_PT, class: e.a === e.b ? 'edge loop' : 'edge' }, dom.edgesGroup);
        const dash = dashArray(col.dash, lw);
        if (dash) path.setAttribute('stroke-dasharray', dash.map(v => v * PX_PER_PT).join(' '));
        path.style.pointerEvents = 'none';
        if (graphLive) {
            const hit = el('path', { d, fill: 'none', stroke: 'transparent', 'stroke-width': Math.max((IS_COARSE ? 22 : 13) * sw, lw * PX_PER_PT + 8 * sw), class: 'edge-hit' }, dom.edgesGroup);
            hit.style.cursor = 'pointer';
            down(hit, (ev) => cb.onEdgeDown(i, ev));
        }
        // handle in the middle: drag it to bend the edge or to turn the loop
        if (isActive('edge', i) && graphLive) {
            const m = toScreen(edgePoint(eg, 0.5)), r = 4.5 * sw;
            const h = el('rect', { x: m.x - r, y: m.y - r, width: 2 * r, height: 2 * r, fill: '#fff', stroke: '#0e639c', 'stroke-width': 1.5 * sw, class: 'edge-handle' }, dom.overlayGroup);
            h.style.cursor = 'move';
            down(h, (ev) => cb.onEdgeDown(i, ev));
        }
    });

    // --- Legs ---
    g.legs.forEach((l, i) => {
        const lw = lineWidthOf(g, l), col = optionColors(l.opts), dash = dashArray(col.dash, lw);
        legGeoms(g, l).forEach(q => {
            if (q.short) return; // shorter than the radius of its vertex: TikZ draws nothing visible
            const a = toScreen(q.p0), b = toScreen(q.p1);
            const attrs = { x1: a.x, y1: a.y, x2: b.x, y2: b.y };
            if (isActive('leg', i)) el('line', { ...attrs, stroke: HILITE, 'stroke-opacity': 0.35, 'stroke-width': lw * PX_PER_PT + 8 * sw, 'stroke-linecap': 'round', class: 'active-halo' }, dom.selectGroup);
            const line = el('line', { ...attrs, stroke: col.draw || '#000', 'stroke-width': lw * PX_PER_PT, class: 'leg' }, dom.legsGroup);
            if (dash) line.setAttribute('stroke-dasharray', dash.map(v => v * PX_PER_PT).join(' '));
            line.style.pointerEvents = 'none';
            if (graphLive) {
                const hit = el('line', { ...attrs, stroke: 'transparent', 'stroke-width': Math.max((IS_COARSE ? 22 : 13) * sw, lw * PX_PER_PT + 8 * sw), 'stroke-linecap': 'round', class: 'leg-hit' }, dom.legsGroup);
                hit.style.cursor = 'pointer';
                down(hit, (ev) => cb.onLegDown(i, q.index, false, ev));
            }
            if (isActive('leg', i) && graphLive) {
                const h = el('circle', { cx: b.x, cy: b.y, r: (IS_COARSE ? 8 : 4.5) * sw, fill: '#fff', stroke: '#0e639c', 'stroke-width': 1.5 * sw, class: 'leg-handle' }, dom.overlayGroup);
                h.style.cursor = 'move';
                down(h, (ev) => cb.onLegDown(i, q.index, true, ev));
            }
        });
    });

    // --- Vertices ---
    g.vertices.forEach((v, i) => {
        const V = vertexGeom(g, v), c = toScreen(V.c), col = optionColors(v.opts);
        const group = el('g', { class: 'vertex' }, dom.verticesGroup);
        const highlighted = isActive('vertex', i) || sel.has(v.id);
        const stroke = col.draw || '#000';
        let hitR;
        if (v.shape === 'rect') {
            const hw = V.hwPath * PX_PER_PT, hh = V.hhPath * PX_PER_PT;
            if (highlighted) el('rect', { x: c.x - hw - 4 * sw, y: c.y - hh - 4 * sw, width: 2 * hw + 8 * sw, height: 2 * hh + 8 * sw, rx: 3 * sw, fill: HILITE, 'fill-opacity': 0.3, class: 'active-halo' }, dom.selectGroup);
            const r = el('rect', { x: c.x - hw, y: c.y - hh, width: 2 * hw, height: 2 * hh, fill: col.fill || 'none', stroke, 'stroke-width': V.lw * PX_PER_PT }, group);
            const dash = dashArray(col.dash, V.lw);
            if (dash) r.setAttribute('stroke-dasharray', dash.map(x => x * PX_PER_PT).join(' '));
            hitR = Math.max(hw, hh);
        } else {
            const r = V.rPath * PX_PER_PT;
            if (highlighted) el('circle', { cx: c.x, cy: c.y, r: Math.max(r, 3 * sw) + V.lw * PX_PER_PT / 2 + 4 * sw, fill: HILITE, 'fill-opacity': 0.3, class: 'active-halo' }, dom.selectGroup);
            if (v.shape === 'dot') el('circle', { cx: c.x, cy: c.y, r, fill: col.fill || stroke }, group);
            else if (v.shape === 'none') {
                // only the editor shows where the invisible border is
                if (mode !== 'pan') el('circle', { cx: c.x, cy: c.y, r, fill: 'none', stroke: '#9aa', 'stroke-width': 1 * sw, 'stroke-dasharray': `${2 * sw} ${3 * sw}`, class: 'ghost-border' }, group);
            } else {
                const circ = el('circle', { cx: c.x, cy: c.y, r, fill: col.fill || 'none', stroke, 'stroke-width': V.lw * PX_PER_PT }, group);
                const dash = dashArray(col.dash, V.lw);
                if (dash) circ.setAttribute('stroke-dasharray', dash.map(x => x * PX_PER_PT).join(' '));
            }
            hitR = r;
        }
        if (v.shape !== 'dot' && v.text) drawText(group, v.text, V.fontPt, col.text || '#000', c.x, c.y);
        group.style.pointerEvents = 'none';
        if (graphLive || mode === 'select') {
            const hit = el('circle', { cx: c.x, cy: c.y, r: Math.max(hitR + V.lw * PX_PER_PT / 2, (IS_COARSE ? 15 : 8) * sw), fill: 'transparent', class: 'vertex-hit' }, dom.verticesGroup);
            hit.dataset.vertex = v.id;
            hit.style.cursor = mode === 'vertex' || mode === 'select' ? 'move' : 'crosshair';
            down(hit, (ev) => cb.onVertexDown(i, ev));
            hit.addEventListener('dblclick', (ev) => cb.onVertexDblClick(i, ev));
        }
    });

    // --- Labels of vertices, edges and legs ---
    labelGeoms(g).forEach(lb => {
        const c = toScreen(lb.c), hw = lb.hw * PX_PER_PT, hh = lb.hh * PX_PER_PT;
        const selected = isActive(lb.kind, lb.index);
        const area = el('rect', { x: c.x - hw, y: c.y - hh, width: 2 * hw, height: 2 * hh, rx: 2 * sw, class: 'label-box', fill: selected ? 'rgba(14, 99, 156, 0.12)' : 'transparent' }, dom.labelsGroup);
        drawText(dom.labelsGroup, lb.text, lb.fontPt, optionColors(lb.opts).text || '#000', c.x, c.y);
        if (graphLive) {
            area.style.cursor = 'move';
            down(area, (ev) => cb.onLabelDown(lb.kind, lb.index, lb.sub, ev));
        } else area.style.pointerEvents = 'none';
    });

    renderAnnotations(g, ctx, sw);

    // --- Select tool: the box while it is dragged ---
    if (selectRect) {
        const a = toScreen(toPt(g, selectRect.x0, selectRect.y0)), b = toScreen(toPt(g, selectRect.x1, selectRect.y1));
        el('rect', { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(b.x - a.x), height: Math.abs(b.y - a.y), fill: HILITE, 'fill-opacity': 0.08,
            stroke: HILITE, 'stroke-width': 1 * sw, 'stroke-dasharray': `${4 * sw} ${3 * sw}`, class: 'selection-box' }, dom.overlayGroup).style.pointerEvents = 'none';
    }

    // --- Rubber band of a new edge or leg ---
    if (preview) {
        const a = toScreen(preview.from), b = toScreen(preview.to);
        el('line', { x1: a.x, y1: a.y, x2: b.x, y2: b.y, stroke: '#0e639c', 'stroke-width': 1.5 * sw, 'stroke-dasharray': `${5 * sw} ${4 * sw}`, class: 'rubber-band' }, dom.overlayGroup).style.pointerEvents = 'none';
        if (preview.ring) {
            const r = toScreen(preview.ring.c);
            el('circle', { cx: r.x, cy: r.y, r: preview.ring.r * PX_PER_PT + 4 * sw, fill: 'none', stroke: '#0e639c', 'stroke-width': 2 * sw, class: 'target-ring' }, dom.overlayGroup).style.pointerEvents = 'none';
        }
    }
}

// Free text and braces. They react to the mouse only in their own tools and in the Select tool.
function renderAnnotations(g, ctx, sw) {
    const { active, selectionAnn, mode } = ctx;
    const group0 = dom.annotGroup;
    const interactive = ANNOT_MODES.includes(mode) || mode === 'select';
    const color = '#000';
    const u = unitPt(g);
    const scr = (p) => toScreen({ x: p.x * u.x, y: p.y * u.y });
    g.annotations.forEach((a, i) => {
        const group = el('g', {}, group0);
        const isAct = active && active.kind === 'annot' && active.index === i;
        const highlighted = isAct || (mode === 'select' && (selectionAnn || []).includes(i));
        const bind = (node, part) => {
            if (!interactive) { node.style.pointerEvents = 'none'; return; }
            node.style.cursor = 'move';
            down(node, (e) => cb.onAnnotDown(i, part, e));
        };
        const box = (cx, cy, hw, hh) => el('rect', { x: cx - hw, y: cy - hh, width: 2 * hw, height: 2 * hh, rx: 2 * sw, class: 'annot-box', fill: highlighted ? 'rgba(14, 99, 156, 0.15)' : 'transparent' });
        if (a.type === 'text') {
            const c = scr(a), size = annotFontPt(g, a), fontPx = size * PX_PER_PT;
            if (isVdots(a.text)) { // drawn directly, since MathJax's dots are spaced differently from LaTeX's
                const gap = VDOTS_SPACING_PT * PX_PER_PT;
                const area = box(c.x, c.y, Math.max(fontPx / 4, 8 * sw), gap + 2 * sw);
                group.appendChild(area);
                [-gap, 0, gap].forEach(dy => { el('circle', { cx: c.x, cy: c.y + dy, r: VDOTS_DOT_EM * fontPx / 2, fill: color }, group).style.pointerEvents = 'none'; });
                bind(area, 'body');
                return;
            }
            const b = textBox(a.text || ' ', size);
            const area = box(c.x, c.y, Math.max(b.w * PX_PER_PT / 2 + 2 * sw, 8 * sw), Math.max((b.h + b.d) * PX_PER_PT / 2 + 2 * sw, 6 * sw));
            group.appendChild(area);
            if (a.text) drawText(group, a.text, size, color, c.x, c.y);
            bind(area, 'body');
            return;
        }
        const s = braceShape(a, g);
        if (s) {
            const P = (p) => { const q = scr(p); return `${q.x} ${q.y}`; };
            let d = `M ${P(s.start)} `;
            s.ops.forEach(o => { d += o.c ? `C ${P(o.c[0])}, ${P(o.c[1])}, ${P(o.p)} ` : `L ${P(o.p)} `; });
            if (highlighted) el('path', { d, fill: 'none', stroke: HILITE, 'stroke-opacity': 0.35, 'stroke-width': 8 * sw }, group).style.pointerEvents = 'none';
            el('path', { d, fill: 'none', stroke: color, 'stroke-width': BRACE_LINE_WIDTH * PX_PER_PT, class: 'annot-brace' }, group).style.pointerEvents = 'none';
            const hit = el('path', { d, fill: 'none', stroke: 'transparent', 'stroke-width': Math.max(12 * sw, 3) }, group);
            hit.style.pointerEvents = 'stroke';
            bind(hit, 'body');
            if (a.label) {
                const size = annotFontPt(g, a), tip = scr(s.tip);
                const off = braceLabelOffset(s.normalDeg, textBox(a.label, size));
                drawText(group, a.label, size, color, tip.x + off.x * PX_PER_PT, tip.y - off.y * PX_PER_PT);
            }
        }
        if (isAct) {
            [['p0', a.x0, a.y0], ['p1', a.x1, a.y1]].forEach(([part, x, y]) => {
                const p = scr({ x, y });
                const h = el('circle', { cx: p.x, cy: p.y, r: (IS_COARSE ? 9 : 5) * sw, fill: '#fff', stroke: '#0e639c', 'stroke-width': 1.5 * sw, class: 'annot-handle' }, group);
                bind(h, part);
            });
        }
    });
}
