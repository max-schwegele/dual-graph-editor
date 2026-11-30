/**
 * app.js
 * The editor: tools, toolbars, keyboard and the life cycle of the page.
 */
import { DEFAULTS } from './defaults.js';
import { state, saveState, undo, redo, resetHistory } from './state.js';
import { newGraph, newVertex, normalizeGraph, nextVertexId, vertexById, deleteVertex, legAngles, norm360 } from './model.js';
import { PX_PER_PT, toScreen, fromScreen, screenUnit, snapValue, IS_COARSE } from './geometry.js';
import { setDocumentFontSize, hasIndexPlaceholder } from './labels.js';
import { vertexGeom, edgeGeom, edgePoint, projectOnEdge, legGeoms, toPt, fromPt, unitPt } from './tikzgeom.js';
import { generateTikz, parseTikz, HELPER_PREAMBLE } from './tikz-io.js';
import { contentBoxPt, autoBox, boxForMode } from './bbox.js';
import { initRenderer, render, renderBbox, GRAPH_MODES } from './renderer.js';
import { ANNOT_MODES, newText, newBrace } from './annotations.js';
import * as ops from './ops.js';
import { initLibrary, getLibrary, getActiveTabIndex, renderTabs, addNewTab, saveCurrentTab, exportLibrary, importLibrary, clearLibrary, replaceLibrary, libraryText, processImportedContent } from './library.js';
import { generatePermalink, loadFromPermalink } from './permalink.js';
import { showMessage, initDialogs } from './dialog.js';
import { initTouch } from './touch.js';
import { serializeLibrary, writeAutosave, startupAutosave, listAutosaves, startNewSlot } from './autosave.js';
import './mathlabel.js';

const $ = (id) => document.getElementById(id);
const svg = $('workspace');
const ioField = $('latex-io');
const RAD = Math.PI / 180;

// On a Mac, Cmd does what Ctrl does elsewhere, and the keys have other names
const IS_MAC = /Mac|iPhone|iPad/.test(navigator.platform || '');
const modKey = (e) => e.ctrlKey || e.metaKey;
const keyNames = (text) => (IS_MAC ? text.replace(/Ctrl/g, 'Cmd').replace(/Alt/g, 'Option') : text);

const G = () => state.graph;

// --- Coordinates ---------------------------------------------------------------------------------
function svgCoords(e) {
    const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
    return pt.matrixTransform(svg.getScreenCTM().inverse());
}
const mousePt = (e) => fromScreen(svgCoords(e));           // pt on paper
const mousePic = (e) => fromPt(G(), mousePt(e));           // picture units

const snapOn = (e) => $('ui-snap-enabled').checked && !(e && modKey(e));
const gridStep = () => { const v = parseFloat($('ui-snap-step').value); return v > 0 ? v : 0.5; };
const angleStep = () => { const v = parseFloat($('ui-angle-step').value); return v > 0 ? v : 15; };
const snapPic = (p, e) => (snapOn(e) ? { x: snapValue(p.x, gridStep()), y: snapValue(p.y, gridStep()) } : { x: Number(p.x.toFixed(3)), y: Number(p.y.toFixed(3)) });
const snapAngle = (a, e, step = angleStep()) => (e && modKey(e) ? Math.round(a * 10) / 10 : Math.round(a / step) * step);

// --- The active element and its toolbar ---------------------------------------------------------------
const activeOf = (kind) => {
    if (!state.active || state.active.kind !== kind) return null;
    const list = { vertex: G().vertices, edge: G().edges, leg: G().legs, annot: G().annotations }[kind];
    return list[state.active.index] || null;
};
function setActive(kind, index) {
    dropEmptyText(kind === 'annot' ? index : -1);
    state.active = kind ? { kind, index } : null;
    refreshUI();
}

const FIELDS = []; // { el, read: () => value, visible }
/**
 * Connects an input to a property of the active element.
 * get(item) -> value shown, set(item, value) stores it; `kind` is the kind of element the field belongs to.
 */
function field(id, kind, get, set, { type = 'text', nullable = false } = {}) {
    const el = $(id);
    if (!el) return;
    const read = () => {
        if (type === 'check') return el.checked;
        if (type === 'num') {
            const v = parseFloat(el.value);
            return Number.isFinite(v) ? v : (nullable ? null : undefined);
        }
        return el.value;
    };
    const apply = (record) => {
        const item = activeOf(kind), v = read();
        if (!item || v === undefined) return;
        set(item, v);
        updateAll(true, record);
    };
    el.addEventListener('input', () => apply(false));
    el.addEventListener('change', () => { apply(true); refreshUI(); });
    if (el.tagName === 'INPUT' && type !== 'check') el.addEventListener('keydown', (e) => { if (e.key === 'Enter') el.blur(); });
    FIELDS.push({ el, kind, get, type });
}

function fillFields() {
    FIELDS.forEach(f => {
        const item = activeOf(f.kind);
        if (!item || document.activeElement === f.el) return;
        const v = f.get(item);
        if (f.type === 'check') f.el.checked = !!v;
        else f.el.value = v === null || v === undefined ? '' : v;
    });
}

// Direction and opening of a loop from its in and out angles
function loopShape(e) {
    let open = norm360(e.in - e.out);
    let sign = 1;
    if (open > 180) { open = 360 - open; sign = -1; }
    return { dir: norm360(e.out + sign * open / 2), open, sign };
}
function setLoopShape(e, dir, open, sign = 1) {
    dir = norm360(dir);
    let i = dir + sign * open / 2, o = dir - sign * open / 2;
    if (Math.max(i, o) >= 360) { i -= 360; o -= 360; }
    e.in = Number(i.toFixed(1)); e.out = Number(o.toFixed(1));
}

function setupFields() {
    const optional = (v) => (v === '' ? null : v);
    // Vertex
    field('ui-vertex-text', 'vertex', v => v.text, (v, x) => { v.text = x; state.lastText = x; });
    field('ui-vertex-shape', 'vertex', v => v.shape, (v, x) => { v.shape = x; });
    field('ui-vertex-size', 'vertex', v => v.size, (v, x) => { v.size = x > 0 ? x : null; }, { type: 'num', nullable: true });
    field('ui-vertex-font', 'vertex', v => v.font || '', (v, x) => { v.font = optional(x); });
    field('ui-vertex-opts', 'vertex', v => v.opts, (v, x) => { v.opts = x; });
    field('ui-vertex-label', 'vertex', v => v.label, (v, x) => { v.label = x; });
    field('ui-vertex-label-angle', 'vertex', v => v.labelAngle, (v, x) => { v.labelAngle = x === null ? 90 : norm360(x); }, { type: 'num', nullable: true });
    field('ui-vertex-label-dist', 'vertex', v => v.labelDist || '', (v, x) => { v.labelDist = x || 0; }, { type: 'num', nullable: true });
    field('ui-vertex-label-font', 'vertex', v => v.labelFont || '', (v, x) => { v.labelFont = optional(x); });
    field('ui-vertex-label-opts', 'vertex', v => v.labelOpts, (v, x) => { v.labelOpts = x; });
    // Edge
    field('ui-edge-bend', 'edge', e => (e.type === 'bend' ? e.bend : 0), (e, x) => { e.bend = x || 0; e.type = e.bend ? 'bend' : 'line'; }, { type: 'num', nullable: true });
    field('ui-edge-looseness', 'edge', e => e.looseness, (e, x) => { e.looseness = x > 0 ? x : null; }, { type: 'num', nullable: true });
    field('ui-loop-dir', 'edge', e => loopShape(e).dir, (e, x) => { const s = loopShape(e); setLoopShape(e, x, s.open, s.sign); }, { type: 'num' });
    field('ui-loop-open', 'edge', e => loopShape(e).open, (e, x) => { const s = loopShape(e); setLoopShape(e, s.dir, Math.min(Math.max(x, 1), 359), s.sign); }, { type: 'num' });
    field('ui-loop-size', 'edge', e => e.loopSize, (e, x) => { e.loopSize = x > 0 ? x : null; }, { type: 'num', nullable: true });
    field('ui-edge-lw', 'edge', e => e.lw, (e, x) => { e.lw = x > 0 ? x : null; }, { type: 'num', nullable: true });
    field('ui-edge-opts', 'edge', e => e.opts, (e, x) => { e.opts = x; });
    field('ui-edge-label', 'edge', e => e.label, (e, x) => { e.label = x; });
    field('ui-edge-label-pos', 'edge', e => e.labelPos, (e, x) => { e.labelPos = Math.min(1, Math.max(0, x)); }, { type: 'num' });
    field('ui-edge-label-angle', 'edge', e => e.labelAngle, (e, x) => { e.labelAngle = x === null ? null : norm360(x); }, { type: 'num', nullable: true });
    field('ui-edge-label-dist', 'edge', e => e.labelDist || '', (e, x) => { e.labelDist = x || 0; }, { type: 'num', nullable: true });
    field('ui-edge-label-font', 'edge', e => e.labelFont || '', (e, x) => { e.labelFont = optional(x); });
    field('ui-edge-label-opts', 'edge', e => e.labelOpts, (e, x) => { e.labelOpts = x; });
    // Leg
    field('ui-leg-angle', 'leg', l => l.angle, (l, x) => { l.angle = norm360(x); }, { type: 'num' });
    field('ui-leg-len', 'leg', l => l.len, (l, x) => { if (x > 0) l.len = x; }, { type: 'num' });
    field('ui-leg-count', 'leg', l => l.count, (l, x) => { l.count = Math.max(1, Math.min(200, Math.round(x))); }, { type: 'num' });
    field('ui-leg-step', 'leg', l => l.step, (l, x) => { l.step = x; }, { type: 'num' });
    field('ui-leg-lw', 'leg', l => l.lw, (l, x) => { l.lw = x > 0 ? x : null; }, { type: 'num', nullable: true });
    field('ui-leg-opts', 'leg', l => l.opts, (l, x) => { l.opts = x; });
    field('ui-leg-label', 'leg', l => l.label, (l, x) => { l.label = x; });
    field('ui-leg-start', 'leg', l => l.indexStart, (l, x) => { l.indexStart = Math.round(x); }, { type: 'num' });
    field('ui-leg-ends', 'leg', l => l.labelEnds, (l, x) => { l.labelEnds = x; }, { type: 'check' });
    field('ui-leg-label-angle', 'leg', l => l.labelAngle, (l, x) => { l.labelAngle = x === null ? null : norm360(x); }, { type: 'num', nullable: true });
    field('ui-leg-label-dist', 'leg', l => l.labelDist || '', (l, x) => { l.labelDist = x || 0; }, { type: 'num', nullable: true });
    field('ui-leg-label-font', 'leg', l => l.labelFont || '', (l, x) => { l.labelFont = optional(x); });
    field('ui-leg-label-opts', 'leg', l => l.labelOpts, (l, x) => { l.labelOpts = x; });
    // Text and braces
    field('ui-annot-text', 'annot', a => (a.type === 'text' ? a.text : a.label), (a, x) => { if (a.type === 'text') a.text = x; else a.label = x; });
    field('ui-annot-size', 'annot', a => a.labelSize || '', (a, x) => { a.labelSize = optional(x); });
    field('ui-annot-amp', 'annot', a => a.amplitude, (a, x) => { if (x > 0) a.amplitude = x; }, { type: 'num' });

    const click = (id, fn) => { const b = $(id); if (b) b.addEventListener('click', (e) => { e.preventDefault(); fn(); b.blur(); }); };
    click('btn-vertex-delete', deleteActive);
    click('btn-edge-delete', deleteActive);
    click('btn-leg-delete', deleteActive);
    click('btn-annot-delete', deleteActive);
    ['btn-vertex-deselect', 'btn-edge-deselect', 'btn-leg-deselect', 'btn-annot-clear'].forEach(id => click(id, () => { setActive(null); updateAll(false, false); }));
    click('btn-vertex-loop', () => { const v = activeOf('vertex'); if (v) { const i = ops.addEdge(G(), v.id, v.id); setActive('edge', i); updateAll(true, true); } });
    click('btn-vertex-leg', () => { const v = activeOf('vertex'); if (v) { const i = ops.addLeg(G(), v.id); setActive('leg', i); updateAll(true, true); } });
    click('btn-edge-flip', () => { const e = activeOf('edge'); if (e && e.a !== e.b) { e.bend = -e.bend; refreshUI(); updateAll(true, true); } });
    click('btn-edge-label-side', () => {
        const e = activeOf('edge');
        if (!e) return;
        if (e.labelAngle !== null && e.labelAngle !== undefined) e.labelAngle = norm360(e.labelAngle + 180);
        else e.labelSide = e.labelSide === -1 ? 1 : -1;
        refreshUI(); updateAll(true, true);
    });
    click('btn-annot-flip', () => {
        const a = activeOf('annot');
        if (a && a.type === 'brace') { [a.x0, a.y0, a.x1, a.y1] = [a.x1, a.y1, a.x0, a.y0]; updateAll(true, true); }
    });
    // A new text is ready for typing
    $('ui-annot-text').addEventListener('focus', () => $('ui-annot-text').select());
}

function refreshUI() {
    const kind = state.active ? state.active.kind : null;
    const mode = state.mode;
    const item = kind ? activeOf(kind) : null;
    if (kind && !item) state.active = null;
    $('vertex-toolbox').classList.toggle('show', kind === 'vertex' && !!item && mode !== 'select');
    $('edge-toolbox').classList.toggle('show', kind === 'edge' && !!item && mode !== 'select');
    $('leg-toolbox').classList.toggle('show', kind === 'leg' && !!item && mode !== 'select');
    $('annot-toolbox').classList.toggle('show', kind === 'annot' && !!item && mode !== 'select');
    $('select-toolbox').classList.toggle('show', mode === 'select');
    if (kind === 'vertex' && item) {
        $('ui-vertex-id').textContent = item.id;
        $('ui-vertex-text').disabled = item.shape === 'dot';
        $('ui-vertex-font').disabled = item.shape === 'dot';
    }
    if (kind === 'edge' && item) {
        const loop = item.a === item.b;
        $('ui-edge-title').textContent = loop ? `Loop at ${item.a}:` : `Edge ${item.a}–${item.b}:`;
        $('edge-toolbox').querySelectorAll('.loop-only').forEach(el => { el.style.display = loop ? '' : 'none'; });
        $('edge-toolbox').querySelectorAll('.edge-only').forEach(el => { el.style.display = loop ? 'none' : ''; });
        $('ui-edge-label-angle').placeholder = 'auto';
    }
    if (kind === 'leg' && item) {
        const fan = item.count > 1;
        $('ui-leg-step').disabled = !fan;
        $('ui-leg-ends').disabled = !fan;
        $('ui-leg-start').disabled = !hasIndexPlaceholder(item.label);
    }
    if (kind === 'annot' && item) {
        const brace = item.type === 'brace';
        $('ui-annot-title').textContent = brace ? 'Brace label:' : 'Text:';
        $('annot-toolbox').querySelectorAll('.annot-brace-only').forEach(el => { el.style.display = brace ? '' : 'none'; });
    }
    fillFields();
    if (mode === 'select') {
        const n = state.selection.length + state.selectionAnn.length;
        $('ui-select-count').textContent = n ? `${state.selection.length} ${state.selection.length === 1 ? 'vertex' : 'vertices'}${state.selectionAnn.length ? ` + ${state.selectionAnn.length} text` : ''}` : (IS_COARSE ? 'Box or tap vertices' : 'Box or click vertices');
        ['btn-sel-duplicate', 'btn-sel-copy', 'btn-sel-delete', 'btn-sel-mirror-y', 'btn-sel-mirror-x', 'btn-sel-rotate', 'btn-sel-move', 'btn-sel-clear'].forEach(id => { $(id).disabled = n === 0; });
        ['btn-sel-align-x', 'btn-sel-align-y'].forEach(id => { $(id).disabled = state.selection.length < 2; });
        ['btn-sel-dist-x', 'btn-sel-dist-y'].forEach(id => { $(id).disabled = state.selection.length < 3; });
        $('btn-sel-paste').disabled = !clipboard;
    }
}

// --- Picture settings (the fields of the settings panel belong to the open picture) ----------------------------
const SETTINGS = [
    ['ui-scale', 'scale', 'num'], ['ui-xscale', 'xscale', 'num'], ['ui-yscale', 'yscale', 'num'],
    ['ui-line-width', 'lineWidth', 'num'], ['ui-loop-size-default', 'loopSize', 'num'], ['ui-vertex-size-default', 'vertexSize', 'opt'],
    ['ui-dot-size', 'dotSize', 'num'], ['ui-vertex-font-default', 'vertexFont', 'str'], ['ui-label-size', 'labelSize', 'str'],
    ['ui-leg-length', 'legLength', 'num'], ['ui-bbox-mode', 'bboxMode', 'str']
];
function fillSettings() {
    const g = G();
    SETTINGS.forEach(([id, key]) => {
        const el = $(id);
        if (el && document.activeElement !== el) el.value = g[key] === null || g[key] === undefined ? '' : g[key];
    });
}
function setupSettings() {
    SETTINGS.forEach(([id, key, type]) => {
        const el = $(id);
        if (!el) return;
        const apply = (record) => {
            const g = G();
            if (type === 'str') g[key] = el.value;
            else {
                const v = parseFloat(el.value);
                if (type === 'opt') g[key] = Number.isFinite(v) && v > 0 ? v : null;
                else if (Number.isFinite(v) && v !== 0) g[key] = v;
                else return;
            }
            if (key === 'bboxMode') {
                if (g.bboxMode === 'manual' && !g.bbox) g.bbox = autoBox(g, bboxPad());
                if (g.bboxMode === 'off') g.bbox = null;
            }
            ensureTab();
            updateAll(true, record);
            if (record && (key === 'bboxMode' || key.endsWith('scale'))) focusView();
        };
        el.addEventListener('input', () => { if (el.tagName !== 'SELECT') apply(false); });
        el.addEventListener('change', () => apply(true));
    });
    $('ui-bbox-pad').addEventListener('input', () => updateAll(true, false));
    $('ui-bbox-pad').addEventListener('change', () => { updateAll(true, false); focusView(); });
    ['ui-snap-step', 'ui-angle-step'].forEach(id => $(id).addEventListener('change', () => forceRedraw()));
}
const bboxPad = () => parseFloat($('ui-bbox-pad').value) || 0;

// --- Bounding box ---------------------------------------------------------------------------------
function updateLiveBbox() {
    const g = G();
    if (!g.bboxMode || g.bboxMode === 'off') { g.bbox = null; return; }
    const lib = getLibrary(), at = getActiveTabIndex();
    const graphs = lib.map((t, i) => (i === at ? g : t));
    const b = boxForMode(g, g.bboxMode, graphs, bboxPad());
    if (b !== undefined) g.bbox = b;
    else if (!g.bbox) g.bbox = autoBox(g, bboxPad());
}

// --- Redraw -------------------------------------------------------------------------------------
function visibleBounds() {
    const p1 = svg.createSVGPoint(), p2 = svg.createSVGPoint();
    p1.x = 0; p1.y = 0; p2.x = svg.clientWidth; p2.y = svg.clientHeight;
    const m = svg.getScreenCTM().inverse(), a = p1.matrixTransform(m), b = p2.matrixTransform(m);
    return { minX: Math.min(a.x, b.x), minY: Math.min(a.y, b.y), maxX: Math.max(a.x, b.x), maxY: Math.max(a.y, b.y) };
}

// Grid lines at whole picture units (or coarser/finer, depending on the zoom); the axes are darker
function refreshGrid() {
    const group = $('grid');
    group.innerHTML = '';
    const b = visibleBounds(), u = unitPt(G());
    const ux = Math.abs(u.x) * PX_PER_PT, uy = Math.abs(u.y) * PX_PER_PT;       // SVG units per picture unit
    const screenPerSvg = Math.min(svg.clientWidth / state.vbWidth, svg.clientHeight / state.vbHeight) || 1;
    const pick = (ppu) => {
        let st = 1;
        if (!(ppu > 0)) return st;
        while (st * ppu < 25) st *= 2;
        while (st > 0.5 && st * ppu >= 50) st /= 2;
        return st;
    };
    const stepX = pick(ux * screenPerSvg), stepY = pick(uy * screenPerSvg);
    let d = '', axis = '';
    for (let k = Math.floor(b.minX / (ux * stepX)); k <= Math.ceil(b.maxX / (ux * stepX)); k++) {
        const line = `M ${k * stepX * ux},${b.minY - 100} L ${k * stepX * ux},${b.maxY + 100} `;
        if (k === 0) axis += line; else d += line;
    }
    for (let k = Math.floor(b.minY / (uy * stepY)); k <= Math.ceil(b.maxY / (uy * stepY)); k++) {
        const line = `M ${b.minX - 100},${k * stepY * uy} L ${b.maxX + 100},${k * stepY * uy} `;
        if (k === 0) axis += line; else d += line;
    }
    const add = (path, stroke, width) => {
        if (!path) return;
        const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        p.setAttribute('d', path); p.setAttribute('stroke', stroke); p.setAttribute('stroke-width', width);
        p.setAttribute('fill', 'none'); p.setAttribute('vector-effect', 'non-scaling-stroke');
        group.appendChild(p);
    };
    add(d, '#e4e4e4', '1');
    add(axis, '#a0a0a0', '2');
}

function forceRedraw() {
    const sw = screenUnit(state.vbWidth), pattern = $('diagonalHatch'), hatchLine = $('hatchLine');
    if (pattern && hatchLine) {
        pattern.setAttribute('width', 10 * sw); pattern.setAttribute('height', 10 * sw);
        hatchLine.setAttribute('y2', 10 * sw); hatchLine.setAttribute('stroke-width', 1 * sw);
    }
    refreshGrid();
    renderBbox(G(), state.mode, state.vbWidth);
    render({ g: G(), active: state.active, selection: state.selection, selectionAnn: state.selectionAnn, selectRect: state.selectRect,
        preview: state.preview, mode: state.mode, vbWidth: state.vbWidth });
}

let codeStale = true;
function updateAll(updateCode = true, recordHistory = false) {
    const g = G();
    const ids = new Set(g.vertices.map(v => v.id));
    state.selection = state.selection.filter(id => ids.has(id));
    state.selectionAnn = state.selectionAnn.filter(i => i < g.annotations.length);
    if (state.active && !activeOf(state.active.kind)) { state.active = null; refreshUI(); }
    updateLiveBbox();
    forceRedraw();
    if (updateCode) codeStale = true;
    if (recordHistory) saveState();
}

const afterHistory = () => { fillSettings(); refreshUI(); updateAll(true, false); };

// The first change on an empty page creates the first picture of the library
function ensureTab() {
    if (getActiveTabIndex() === -1) {
        const keep = state.graph, view = [state.vbX, state.vbY, state.vbWidth, state.vbHeight];
        addNewTab(true);
        [state.vbX, state.vbY, state.vbWidth, state.vbHeight] = view; // the picture must not jump under the mouse
        svg.setAttribute('viewBox', view.join(' '));
        // the new tab takes over what was set up before it existed
        const name = state.graph.name;
        state.graph = keep; state.graph.name = name;
        resetHistory();
        saveState();
    }
}

// --- Editing ------------------------------------------------------------------------------------
function deleteActive() {
    const a = state.active, g = G();
    if (!a) return;
    if (a.kind === 'vertex') { const v = g.vertices[a.index]; if (v) deleteVertex(g, v.id); }
    else if (a.kind === 'edge') ops.removeEdge(g, a.index);
    else if (a.kind === 'leg') g.legs.splice(a.index, 1);
    else if (a.kind === 'annot') g.annotations.splice(a.index, 1);
    state.active = null;
    refreshUI();
    updateAll(true, true);
}

// A text that was placed but never filled in is removed again
function dropEmptyText(keepIndex = -1) {
    const g = G();
    let dropped = false;
    for (let i = g.annotations.length - 1; i >= 0; i--) {
        const a = g.annotations[i];
        if (i !== keepIndex && a.type === 'text' && !String(a.text || '').trim()) {
            g.annotations.splice(i, 1); dropped = true;
            if (state.active && state.active.kind === 'annot' && state.active.index > i) state.active.index--;
            else if (state.active && state.active.kind === 'annot' && state.active.index === i) state.active = null;
        }
    }
    return dropped;
}

function addVertexAt(p) {
    ensureTab();
    const g = G();
    const v = newVertex(nextVertexId(g), p.x, p.y, state.lastText ?? '0');
    if (state.lastShape) v.shape = state.lastShape;
    if (v.shape === 'dot') v.text = '';
    g.vertices.push(v);
    return g.vertices.length - 1;
}

// The vertex under a point (pt on paper), preferring the closest centre; `except` is skipped
function vertexAt(p, except = -1, slackPt = 3) {
    const g = G();
    let best = -1, bd = Infinity;
    g.vertices.forEach((v, i) => {
        if (i === except) return;
        const V = vertexGeom(g, v), d = Math.hypot(p.x - V.c.x, p.y - V.c.y);
        if (d <= Math.max(V.r, 6) + slackPt && d < bd) { bd = d; best = i; }
    });
    return best;
}

// The bend (degrees) for which the middle of the edge passes closest to p
function bendToward(e, p) {
    const g = G(), probe = { ...e, type: 'bend' };
    const A = vertexGeom(g, vertexById(g, e.a)).c, B = vertexGeom(g, vertexById(g, e.b)).c;
    const L = Math.hypot(B.x - A.x, B.y - A.y) || 1;
    const side = (q) => ((B.x - A.x) * (q.y - A.y) - (B.y - A.y) * (q.x - A.x)) / L;
    const want = side(p);
    let best = 0, bd = Infinity;
    for (let t = -120; t <= 120; t += 1) {
        probe.bend = t; probe.type = t ? 'bend' : 'line';
        const eg = edgeGeom(g, probe);
        if (!eg) continue;
        const d = Math.abs(side(edgePoint(eg, 0.5)) - want);
        if (d < bd) { bd = d; best = t; }
    }
    return best;
}

// --- Select tool -----------------------------------------------------------------------------------
let clipboard = null, pasteCount = 0;
const selCount = () => state.selection.length + state.selectionAnn.length;
const afterSelectionChange = (record = true) => { refreshUI(); updateAll(true, record); };

function selectAll() {
    state.selection = G().vertices.map(v => v.id);
    state.selectionAnn = G().annotations.map((a, i) => i);
    refreshUI(); updateAll(false, false);
}
function duplicateSelection() {
    if (!selCount()) return;
    const part = ops.extract(G(), state.selection, state.selectionAnn), st = gridStep();
    const res = ops.insert(G(), part, st, -st);
    state.selection = res.ids; state.selectionAnn = res.annIdx;
    afterSelectionChange();
}
function copySelection() {
    if (!selCount()) return;
    clipboard = ops.extract(G(), state.selection, state.selectionAnn); pasteCount = 0;
    refreshUI();
}
function pasteClipboard() {
    if (!clipboard) return;
    ensureTab();
    pasteCount++;
    const st = gridStep();
    const res = ops.insert(G(), JSON.parse(JSON.stringify(clipboard)), st * pasteCount, -st * pasteCount);
    setMode('select', true);
    state.selection = res.ids; state.selectionAnn = res.annIdx;
    afterSelectionChange();
}
function deleteSelection() {
    if (!selCount()) return;
    ops.removeSelection(G(), state.selection, state.selectionAnn);
    state.selection = []; state.selectionAnn = [];
    afterSelectionChange();
}
function moveSelectionBy(dx, dy) {
    if (!selCount() || (!dx && !dy)) return;
    ops.moveSelection(G(), state.selection, state.selectionAnn, dx, dy);
    afterSelectionChange();
}
function mirrorSelection(axis) {
    if (!selCount()) return;
    const c = ops.selectionCentre(G(), state.selection, state.selectionAnn);
    const raw = parseFloat($(axis === 'y' ? 'ui-sel-mirror-y' : 'ui-sel-mirror-x').value);
    if (axis === 'y') ops.mirrorAtY(G(), state.selection, state.selectionAnn, Number.isFinite(raw) ? raw : c.y);
    else ops.mirrorAtX(G(), state.selection, state.selectionAnn, Number.isFinite(raw) ? raw : c.x);
    afterSelectionChange();
}
function rotateSelection() {
    if (!selCount()) return;
    const deg = parseFloat($('ui-sel-rotate').value) || 0, c = ops.selectionCentre(G(), state.selection, state.selectionAnn);
    ops.rotateSelection(G(), state.selection, state.selectionAnn, deg, c.x, c.y);
    afterSelectionChange();
}
function setupSelectToolbar() {
    const click = (id, fn) => { const b = $(id); b.addEventListener('click', (e) => { e.preventDefault(); fn(); b.blur(); }); };
    click('btn-sel-duplicate', duplicateSelection);
    click('btn-sel-copy', copySelection);
    click('btn-sel-paste', pasteClipboard);
    click('btn-sel-delete', deleteSelection);
    click('btn-sel-mirror-y', () => mirrorSelection('y'));
    click('btn-sel-mirror-x', () => mirrorSelection('x'));
    click('btn-sel-rotate', rotateSelection);
    click('btn-sel-move', () => moveSelectionBy(parseFloat($('ui-sel-dx').value) || 0, parseFloat($('ui-sel-dy').value) || 0));
    click('btn-sel-align-x', () => { ops.alignSelection(G(), state.selection, 'x'); afterSelectionChange(); });
    click('btn-sel-align-y', () => { ops.alignSelection(G(), state.selection, 'y'); afterSelectionChange(); });
    click('btn-sel-dist-x', () => { ops.distributeSelection(G(), state.selection, 'x'); afterSelectionChange(); });
    click('btn-sel-dist-y', () => { ops.distributeSelection(G(), state.selection, 'y'); afterSelectionChange(); });
    click('btn-sel-clear', () => { state.selection = []; state.selectionAnn = []; refreshUI(); updateAll(false, false); });
}

// --- Pointer: what a press on each kind of element does ---------------------------------------------------
function startDrag(d, e) {
    state.drag = { ...d, startClient: { x: e.clientX, y: e.clientY }, moved: false };
    e.stopPropagation();
}
const movedEnough = (e) => {
    const d = state.drag;
    if (d.moved) return true;
    if (Math.hypot(e.clientX - d.startClient.x, e.clientY - d.startClient.y) > (e.pointerType === 'touch' ? 8 : 3)) d.moved = true;
    return d.moved;
};

function pressSelect(kind, key, e) {
    const list = kind === 'vertex' ? state.selection : state.selectionAnn;
    const has = list.includes(key);
    const additive = modKey(e) || e.shiftKey || e.pointerType === 'touch';
    if (additive) {
        if (has && e.pointerType !== 'touch') { list.splice(list.indexOf(key), 1); refreshUI(); updateAll(false, false); e.stopPropagation(); return; }
        if (!has) list.push(key);
    } else if (!has) {
        state.selection = kind === 'vertex' ? [key] : [];
        state.selectionAnn = kind === 'annot' ? [key] : [];
    }
    refreshUI();
    forceRedraw();
    startDrag({ type: 'selection', last: mousePic(e), sum: { x: 0, y: 0 }, clicked: { kind, key }, wasSelected: has, touch: e.pointerType === 'touch' }, e);
}

const callbacks = {
    onVertexDown(i, e) {
        const g = G(), v = g.vertices[i];
        if (state.mode === 'select') { pressSelect('vertex', v.id, e); return; }
        if (e.altKey) { setActive('vertex', i); deleteActive(); e.stopPropagation(); return; }
        if (state.mode === 'vertex') {
            setActive('vertex', i);
            forceRedraw();
            startDrag({ type: 'vertex', index: i, orig: { x: v.x, y: v.y }, start: mousePic(e) }, e);
        } else if (state.mode === 'edge') {
            setActive('vertex', i);
            startDrag({ type: 'newEdge', from: i }, e);
            forceRedraw();
        } else if (state.mode === 'leg') {
            setActive('vertex', i);
            startDrag({ type: 'newLeg', from: i }, e);
            forceRedraw();
        }
    },
    onVertexDblClick(i) {
        if (!GRAPH_MODES.includes(state.mode)) return;
        setActive('vertex', i);
        const f = $('ui-vertex-text');
        if (!f.disabled) { f.focus(); f.select(); }
    },
    onEdgeDown(i, e) {
        if (e.altKey) { setActive('edge', i); deleteActive(); e.stopPropagation(); return; }
        setActive('edge', i);
        forceRedraw();
        startDrag({ type: 'edge', index: i }, e);
    },
    onLegDown(i, sub, isHandle, e) {
        if (e.altKey) { setActive('leg', i); deleteActive(); e.stopPropagation(); return; }
        setActive('leg', i);
        forceRedraw();
        startDrag({ type: 'leg', index: i, sub }, e);
    },
    onLabelDown(kind, i, sub, e) {
        if (e.altKey) {
            const item = { vertex: G().vertices, edge: G().edges, leg: G().legs }[kind][i];
            if (item) { item.label = ''; setActive(kind, i); updateAll(true, true); }
            e.stopPropagation(); return;
        }
        setActive(kind, i);
        forceRedraw();
        startDrag({ type: 'label', kind, index: i, sub }, e);
    },
    onAnnotDown(i, part, e) {
        if (state.mode === 'select') { pressSelect('annot', i, e); return; }
        if (e.altKey) { setActive('annot', i); deleteActive(); e.stopPropagation(); return; }
        setActive('annot', i);
        forceRedraw();
        startDrag({ type: 'annot', index: i, part, last: mousePic(e) }, e);
    },
    onBboxDown(corner, e) {
        const g = G();
        if (g.bboxMode !== 'manual') { g.bboxMode = 'manual'; fillSettings(); }
        startDrag({ type: 'bbox', corner }, e);
    },
    onBboxDblClick() {
        G().bboxMode = 'auto'; fillSettings(); updateAll(true, true);
    }
};

function onBackgroundDown(e) {
    if (e.button === 1 || (e.button === 0 && state.mode === 'pan')) {
        state.isPanning = true; state.startPanX = e.clientX; state.startPanY = e.clientY;
        svg.style.cursor = 'grabbing';
        e.preventDefault();
        return;
    }
    if (e.button !== 0) return;
    const p = mousePic(e);
    if (state.mode === 'vertex') {
        // a click next to the active element first lets go of it, like in the curve tool of the Hobby editor?
        // No: every click on free space places a vertex, which is what makes drawing fast.
        const i = addVertexAt(snapPic(p, e));
        setActive('vertex', i);
        updateAll(true, true);
        const v = G().vertices[i];
        startDrag({ type: 'vertex', index: i, orig: { x: v.x, y: v.y }, start: p, fresh: true }, e);
    } else if (state.mode === 'edge' || state.mode === 'leg') {
        if (state.active) { setActive(null); updateAll(false, false); }
    } else if (state.mode === 'select') {
        if (!(modKey(e) || e.shiftKey)) { state.selection = []; state.selectionAnn = []; }
        state.selectRect = { x0: p.x, y0: p.y, x1: p.x, y1: p.y };
        startDrag({ type: 'selectRect', base: [...state.selection], baseAnn: [...state.selectionAnn] }, e);
        refreshUI(); forceRedraw();
    } else if (state.mode === 'text') {
        ensureTab();
        const q = snapPic(p, e), last = [...G().annotations].reverse().find(a => a.type === 'text');
        const t = newText(q.x, q.y);
        if (last) t.labelSize = last.labelSize;
        G().annotations.push(t);
        setActive('annot', G().annotations.length - 1);
        updateAll(true, true);
        if (!IS_COARSE) setTimeout(() => { $('ui-annot-text').focus(); }, 0);
    } else if (state.mode === 'brace') {
        ensureTab();
        const q = snapPic(p, e), last = [...G().annotations].reverse().find(a => a.type === 'brace');
        const b = newBrace(q.x, q.y, q.x, q.y);
        if (last) { b.label = last.label; b.amplitude = last.amplitude; b.labelSize = last.labelSize; }
        G().annotations.push(b);
        setActive('annot', G().annotations.length - 1);
        startDrag({ type: 'annot', index: G().annotations.length - 1, part: 'p1', last: p, fresh: true }, e);
    }
}

function onPointerMove(e) {
    if (state.isPanning) {
        const k = state.vbWidth / svg.clientWidth, ky = state.vbHeight / svg.clientHeight, f = Math.max(k, ky);
        state.vbX -= (e.clientX - state.startPanX) * f; state.vbY -= (e.clientY - state.startPanY) * f;
        state.startPanX = e.clientX; state.startPanY = e.clientY;
        svg.setAttribute('viewBox', `${state.vbX} ${state.vbY} ${state.vbWidth} ${state.vbHeight}`);
        refreshGrid();
        return;
    }
    const d = state.drag;
    if (!d) return;
    const g = G();
    if (!movedEnough(e)) return;
    const p = mousePic(e), ppt = mousePt(e);
    if (d.type === 'vertex') {
        const v = g.vertices[d.index];
        if (!v) return;
        const q = snapPic({ x: d.orig.x + (p.x - d.start.x), y: d.orig.y + (p.y - d.start.y) }, e);
        v.x = q.x; v.y = q.y;
        updateAll(true, false);
        showCoords(`${v.id}: (${v.x}, ${v.y})`);
    } else if (d.type === 'newEdge') {
        const from = g.vertices[d.from];
        const target = vertexAt(ppt, -1);
        const F = vertexGeom(g, from);
        state.preview = { from: F.c, to: ppt, ring: target !== -1 ? { c: vertexGeom(g, g.vertices[target]).c, r: vertexGeom(g, g.vertices[target]).r } : null };
        if (target === -1) { const q = toPt(g, ...Object.values(snapPic(p, e))); state.preview.to = q; }
        forceRedraw();
    } else if (d.type === 'newLeg') {
        const from = g.vertices[d.from];
        const s = legFromMouse(from, p, e);
        const tip = toPt(g, from.x + s.len * Math.cos(s.angle * RAD), from.y + s.len * Math.sin(s.angle * RAD));
        state.preview = { from: vertexGeom(g, from).c, to: tip };
        d.shape = s;
        forceRedraw();
        showCoords(`${s.angle}°, length ${s.len}`);
    } else if (d.type === 'edge') {
        const ed = g.edges[d.index];
        if (!ed) return;
        if (ed.a === ed.b) {
            const c = vertexGeom(g, vertexById(g, ed.a)).c, s = loopShape(ed);
            setLoopShape(ed, snapAngle(Math.atan2(ppt.y - c.y, ppt.x - c.x) / RAD, e), s.open, s.sign);
            showCoords(`direction ${loopShape(ed).dir}°`);
        } else {
            let t = bendToward(ed, ppt);
            if (!modKey(e)) t = Math.round(t / 5) * 5;
            ed.bend = t; ed.type = t ? 'bend' : 'line';
            showCoords(t ? `bend ${t > 0 ? 'left' : 'right'} ${Math.abs(t)}°` : 'straight');
        }
        refreshUI();
        updateAll(true, false);
    } else if (d.type === 'leg') {
        const leg = g.legs[d.index], v = leg && vertexById(g, leg.v);
        if (!v) return;
        const s = legFromMouse(v, p, e, false), offs = legAngles(leg)[d.sub] - leg.angle;
        leg.angle = norm360(Number((s.angle - offs).toFixed(1))); leg.len = s.len;
        // the fan as a whole snaps, so that its middle sits on a round angle
        if (!modKey(e)) leg.angle = norm360(snapAngle(leg.angle, e, angleStep() / (leg.count % 2 === 0 ? 2 : 1)));
        refreshUI();
        updateAll(true, false);
        showCoords(`${leg.angle}°, length ${leg.len}`);
    } else if (d.type === 'label') {
        dragLabel(d, ppt, e);
        refreshUI();
        updateAll(true, false);
    } else if (d.type === 'selection') {
        const st = gridStep();
        let dx = p.x - d.last.x, dy = p.y - d.last.y;
        if (snapOn(e)) { dx = Math.round(dx / st) * st; dy = Math.round(dy / st) * st; }
        if (dx || dy) {
            ops.moveSelection(g, state.selection, state.selectionAnn, dx, dy);
            d.last = { x: d.last.x + dx, y: d.last.y + dy };
            d.changed = true;
            updateAll(true, false);
        }
    } else if (d.type === 'selectRect') {
        state.selectRect.x1 = p.x; state.selectRect.y1 = p.y;
        const r = state.selectRect, x0 = Math.min(r.x0, r.x1), x1 = Math.max(r.x0, r.x1), y0 = Math.min(r.y0, r.y1), y1 = Math.max(r.y0, r.y1);
        const inside = (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
        state.selection = [...new Set([...d.base, ...g.vertices.filter(v => inside(v.x, v.y)).map(v => v.id)])];
        const anns = g.annotations.map((a, i) => (a.type === 'text' ? inside(a.x, a.y) : inside(a.x0, a.y0) && inside(a.x1, a.y1)) ? i : -1).filter(i => i >= 0);
        state.selectionAnn = [...new Set([...d.baseAnn, ...anns])];
        refreshUI();
        forceRedraw();
    } else if (d.type === 'annot') {
        const a = g.annotations[d.index];
        if (!a) return;
        if (a.type === 'text') {
            const q = snapPic(p, e); a.x = q.x; a.y = q.y;
        } else if (d.part === 'p0' || d.part === 'p1') {
            const q = snapPic(p, e);
            if (d.part === 'p0') { a.x0 = q.x; a.y0 = q.y; } else { a.x1 = q.x; a.y1 = q.y; }
        } else {
            const st = gridStep();
            let dx = p.x - d.last.x, dy = p.y - d.last.y;
            if (snapOn(e)) { dx = Math.round(dx / st) * st; dy = Math.round(dy / st) * st; }
            a.x0 += dx; a.x1 += dx; a.y0 += dy; a.y1 += dy;
            d.last = { x: d.last.x + dx, y: d.last.y + dy };
        }
        updateAll(true, false);
    } else if (d.type === 'bbox') {
        const b = g.bbox || autoBox(g, 0) || { minX: -1, minY: -1, maxX: 1, maxY: 1 };
        const q = snapOn(e) ? { x: snapValue(p.x, gridStep() / 2), y: snapValue(p.y, gridStep() / 2) } : { x: Number(p.x.toFixed(3)), y: Number(p.y.toFixed(3)) };
        const fixed = d.corner === 'min' ? { x: b.maxX, y: b.maxY } : { x: b.minX, y: b.minY };
        if (!d.fixed) d.fixed = fixed;
        g.bbox = { minX: Math.min(q.x, d.fixed.x), maxX: Math.max(q.x, d.fixed.x), minY: Math.min(q.y, d.fixed.y), maxY: Math.max(q.y, d.fixed.y) };
        updateAll(true, false);
    }
}

// Direction and length of a leg whose end is dragged to p (picture units)
function legFromMouse(v, p, e, forNew = true) {
    const dx = p.x - v.x, dy = p.y - v.y;
    let angle = norm360(Math.atan2(dy, dx) / RAD), len = Math.hypot(dx, dy);
    if (forNew) angle = norm360(snapAngle(angle, e));
    len = modKey(e) ? Number(len.toFixed(2)) : Math.max(0.1, Math.round(len * 10) / 10);
    return { angle: Number(angle.toFixed(1)), len };
}

function dragLabel(d, ppt, e) {
    const g = G();
    if (d.kind === 'vertex') {
        const v = g.vertices[d.index], c = vertexGeom(g, v).c;
        v.labelAngle = norm360(snapAngle(Math.atan2(ppt.y - c.y, ppt.x - c.x) / RAD, e));
    } else if (d.kind === 'edge') {
        const ed = g.edges[d.index], eg = edgeGeom(g, ed);
        if (!eg) return;
        if (ed.a === ed.b) { // around a loop the label turns about the point it is attached to
            const at = edgePoint(eg, ed.labelPos ?? 0.5);
            ed.labelAngle = norm360(snapAngle(Math.atan2(ppt.y - at.y, ppt.x - at.x) / RAD, e));
            return;
        }
        const pr = projectOnEdge(eg, ppt);
        let t = pr.t;
        if (!modKey(e)) { t = Math.round(t * 20) / 20; }
        ed.labelPos = Number(Math.min(0.95, Math.max(0.05, t)).toFixed(3));
        const q = edgePoint(eg, ed.labelPos);
        const cross = q.dx * (ppt.y - q.y) - q.dy * (ppt.x - q.x);
        ed.labelAngle = null;
        ed.labelSide = cross >= 0 ? 1 : -1;
    } else if (d.kind === 'leg') {
        const leg = g.legs[d.index], q = legGeoms(g, leg).find(x => x.index === d.sub);
        if (!q) return;
        const a = norm360(snapAngle(Math.atan2(ppt.y - q.p1.y, ppt.x - q.p1.x) / RAD, e));
        // In a fan the labels follow their legs unless one direction is chosen for all of them; dragging a
        // label back onto the line of its leg returns to that
        const own = Math.round(norm360(Math.atan2(q.p1.y - q.p0.y, q.p1.x - q.p0.x) / RAD));
        leg.labelAngle = Math.abs(((a - own + 540) % 360) - 180) < angleStep() / 2 ? null : a;
    }
}

let coordTimer = 0;
function showCoords(text) {
    const pill = $('point-coordinates-display');
    if (!pill) return;
    $('ui-point-coords').textContent = text;
    pill.classList.remove('hidden');
    clearTimeout(coordTimer);
    coordTimer = setTimeout(() => pill.classList.add('hidden'), 1200);
}

function endPointerAction(e) {
    if (state.isPanning) { state.isPanning = false; svg.style.cursor = ''; forceRedraw(); }
    const d = state.drag;
    if (!d) return;
    state.drag = null;
    const g = G();
    if (d.type === 'newEdge') {
        state.preview = null;
        const from = g.vertices[d.from];
        let created = -1;
        if (!d.moved) created = ops.addEdge(g, from.id, from.id);              // a click: a loop
        else {
            const ppt = mousePt(e), target = vertexAt(ppt, -1);
            if (target === d.from) created = ops.addEdge(g, from.id, from.id);
            else if (target !== -1) created = ops.addEdge(g, from.id, g.vertices[target].id);
            else {                                                              // released on free space: a new vertex
                const i = addVertexAt(snapPic(mousePic(e), e));
                created = ops.addEdge(g, from.id, g.vertices[i].id);
            }
        }
        if (created !== -1) setActive('edge', created);
        updateAll(true, true);
    } else if (d.type === 'newLeg') {
        state.preview = null;
        const from = g.vertices[d.from];
        const i = d.moved && d.shape ? ops.addLeg(g, from.id, d.shape.angle, d.shape.len) : ops.addLeg(g, from.id);
        // new legs continue the look of the last one at this vertex
        const prev = g.legs.slice(0, -1).reverse().find(l => l.v === from.id) || g.legs.slice(0, -1).reverse()[0];
        if (prev) { const n = g.legs[i]; n.lw = prev.lw; n.opts = prev.opts; n.labelFont = prev.labelFont; if (!d.moved) n.len = prev.len; }
        setActive('leg', i);
        updateAll(true, true);
    } else if (d.type === 'selectRect') {
        state.selectRect = null;
        refreshUI(); updateAll(false, false);
    } else if (d.type === 'selection') {
        if (!d.moved) {
            const additive = modKey(e) || e.shiftKey;
            if (d.touch && d.wasSelected) { // a tap on a selected element removes it
                if (d.clicked.kind === 'vertex') state.selection = state.selection.filter(x => x !== d.clicked.key);
                else state.selectionAnn = state.selectionAnn.filter(x => x !== d.clicked.key);
            } else if (!additive && !d.touch) {
                state.selection = d.clicked.kind === 'vertex' ? [d.clicked.key] : [];
                state.selectionAnn = d.clicked.kind === 'annot' ? [d.clicked.key] : [];
            }
            refreshUI();
        }
        updateAll(true, !!d.changed);
    } else if (d.type === 'annot') {
        const a = g.annotations[d.index];
        // a brace needs two different ends; a click without dragging leaves nothing behind
        if (a && a.type === 'brace' && Math.hypot(a.x1 - a.x0, a.y1 - a.y0) < 1e-6) { g.annotations.splice(d.index, 1); state.active = null; refreshUI(); }
        updateAll(true, true);
    } else if (d.type === 'vertex') {
        updateAll(true, d.moved || d.fresh);
    } else {
        updateAll(true, d.moved);
    }
}

// --- View -------------------------------------------------------------------------------------
function zoomView(factor, cx = state.vbX + state.vbWidth / 2, cy = state.vbY + state.vbHeight / 2) {
    const w = state.vbWidth / factor;
    if (w < 20 || w > 40000) return;
    state.vbX = cx - (cx - state.vbX) / factor; state.vbY = cy - (cy - state.vbY) / factor;
    state.vbWidth = w; state.vbHeight /= factor;
    svg.setAttribute('viewBox', `${state.vbX} ${state.vbY} ${state.vbWidth} ${state.vbHeight}`);
    forceRedraw();
}

function focusView() {
    const g = G();
    let box = null;
    const c = contentBoxPt(g);
    if (c) {
        const a = toScreen({ x: c.minX, y: c.maxY }), b = toScreen({ x: c.maxX, y: c.minY });
        box = { minX: a.x, minY: a.y, maxX: b.x, maxY: b.y };
        if (g.bbox && g.bboxMode !== 'off') {
            const p = toScreen(toPt(g, g.bbox.minX, g.bbox.minY)), q = toScreen(toPt(g, g.bbox.maxX, g.bbox.maxY));
            box = { minX: Math.min(box.minX, p.x, q.x), minY: Math.min(box.minY, p.y, q.y), maxX: Math.max(box.maxX, p.x, q.x), maxY: Math.max(box.maxY, p.y, q.y) };
        }
    }
    const aspect = 850 / 500;
    if (box) {
        // the toolbars cover the top and the sidebar the left, so leave generous room; never zoom in absurdly
        const w = Math.max(box.maxX - box.minX, 1), h = Math.max(box.maxY - box.minY, 1);
        state.vbWidth = Math.max(w * 1.9, 420); state.vbHeight = Math.max(h * 1.9, 420 / aspect);
        if (state.vbWidth / state.vbHeight > aspect) state.vbHeight = state.vbWidth / aspect; else state.vbWidth = state.vbHeight * aspect;
        const wide = svg.clientWidth > 700;
        state.vbX = (box.minX + box.maxX) / 2 - state.vbWidth * (wide ? 0.54 : 0.5); state.vbY = (box.minY + box.maxY) / 2 - state.vbHeight * 0.52;
    } else {
        const v = DEFAULTS.view;
        state.vbWidth = (v.maxX - v.minX) * 50; state.vbHeight = (v.maxY - v.minY) * 50;
        if (state.vbWidth / state.vbHeight > aspect) state.vbHeight = state.vbWidth / aspect; else state.vbWidth = state.vbHeight * aspect;
        state.vbX = (v.minX + v.maxX) / 2 * 50 - state.vbWidth / 2; state.vbY = -(v.minY + v.maxY) / 2 * 50 - state.vbHeight / 2;
    }
    svg.setAttribute('viewBox', `${state.vbX} ${state.vbY} ${state.vbWidth} ${state.vbHeight}`);
    forceRedraw();
}

// --- Tools -------------------------------------------------------------------------------------
const TOOL_KEYS = { h: 'pan', v: 'vertex', e: 'edge', l: 'leg', s: 'select', t: 'text', b: 'brace' };
const TOOL_HINTS = {
    pan: 'Drag to move the view. Use the Vertex, Edge and Leg tools to edit.',
    vertex: 'Click to add a vertex, drag to move it, type digits to set its genus. Alt-click or Del removes.',
    edge: 'Drag from one vertex to another for an edge; click a vertex for a loop. Drag an edge to bend it or a loop to turn it.',
    leg: 'Drag out of a vertex to add a leg, or click the vertex. Drag the end of a leg to turn it. Count > 1 makes a fan.',
    select: 'Drag a box around vertices, or click one. Hold Ctrl to add or remove.',
    text: 'Click to place a text, then type LaTeX at the top. Esc deselects.',
    brace: 'Drag from one end to the other. The brace points to the left of the drag.'
};
const TOUCH_HINTS = {
    pan: 'Drag to move the view. Pinch with two fingers to zoom.',
    vertex: 'Tap to add a vertex, drag to move it. Tap a vertex to edit it.',
    edge: 'Drag from one vertex to another for an edge; tap a vertex for a loop. Drag an edge to bend it.',
    leg: 'Drag out of a vertex to add a leg, or tap the vertex.',
    select: 'Drag a box around vertices, or tap them to add or remove.',
    text: 'Tap to place a text, then type LaTeX in the panel.',
    brace: 'Drag from one end to the other. The brace points to the left of the drag.'
};
function updateToolHint() {
    const hint = $('tool-hint'), on = $('ui-show-hints');
    if (hint) hint.textContent = on && on.checked ? (IS_COARSE ? (TOUCH_HINTS[state.mode] || '') : keyNames(TOOL_HINTS[state.mode] || '')) : '';
}

function setMode(mode, keepSelection = false) {
    state.mode = mode;
    state.drag = null; state.preview = null; state.selectRect = null;
    if (mode !== 'select' && !keepSelection) { state.selection = []; state.selectionAnn = []; }
    const gone = dropEmptyText();
    const k = state.active ? state.active.kind : null;
    // each tool keeps only what it can edit
    if (mode === 'pan' || mode === 'select') state.active = null;
    else if (ANNOT_MODES.includes(mode) && k !== 'annot') state.active = null;
    else if (GRAPH_MODES.includes(mode) && k === 'annot') state.active = null;
    Object.values(TOOL_KEYS).forEach(m => { const b = $(`btn-mode-${m}`); if (b) b.classList.toggle('active-mode', m === mode); });
    svg.setAttribute('class', `tool-${mode}`);
    svg.style.cursor = mode === 'pan' ? 'grab' : '';
    updateToolHint();
    syncToolGroups();
    refreshUI();
    updateAll(gone, gone);
}

function toggleSnap() {
    const box = $('ui-snap-enabled');
    box.checked = !box.checked;
    box.dispatchEvent(new Event('change'));
}

// --- Compact layout (narrow screens) -------------------------------------------------------------------
function closeFloatingPanels() {
    const popup = $('tool-popup');
    if (popup) { popup.classList.remove('show'); popup.dataset.group = ''; }
    $('left-sidebar-area')?.classList.remove('open');
}
function syncToolGroups() {
    document.querySelectorAll('.group-button a').forEach(btn => {
        const active = btn.dataset.group === 'annotate' && ANNOT_MODES.includes(state.mode);
        btn.classList.toggle('active-mode', active);
        const source = active ? document.querySelector(`#btn-mode-${state.mode} img`) : null;
        const img = btn.querySelector('img'), icon = source ? source.getAttribute('src') : btn.dataset.icon;
        if (img && icon) img.src = icon;
    });
}
function setupToolGroups() {
    const popup = $('tool-popup');
    if (!popup) return;
    document.querySelectorAll('.group-button a').forEach(btn => {
        btn.dataset.icon = btn.querySelector('img') ? btn.querySelector('img').getAttribute('src') : '';
        btn.addEventListener('click', (e) => {
            e.preventDefault();
            const group = btn.dataset.group;
            if (popup.dataset.group === group) { closeFloatingPanels(); return; }
            popup.innerHTML = '';
            document.querySelectorAll(`#toolbox li[data-group="${group}"] a`).forEach(original => {
                const copy = original.cloneNode(true);
                copy.removeAttribute('id');
                copy.title = original.parentElement.title || '';
                copy.addEventListener('click', (ev) => { ev.preventDefault(); closeFloatingPanels(); original.click(); });
                popup.appendChild(copy);
            });
            popup.dataset.group = group;
            popup.classList.add('show');
        });
    });
    syncToolGroups();
}
function setupCompactLayout() {
    const area = $('left-sidebar-area');
    $('btn-library')?.addEventListener('click', (e) => { e.preventDefault(); area.classList.toggle('open'); });
    $('tabs-container')?.addEventListener('click', (e) => {
        if (e.target.closest('.sidebar-tab-item') && !e.target.closest('.tab-action-btn')) area.classList.remove('open');
    });
    const vv = window.visualViewport;
    if (vv) { // keeps the panels above the on-screen keyboard
        const place = () => document.documentElement.style.setProperty('--keyboard', `${Math.max(0, window.innerHeight - vv.height - vv.offsetTop)}px`);
        vv.addEventListener('resize', place);
        vv.addEventListener('scroll', place);
    }
}

// --- Touch ------------------------------------------------------------------------------------
const touchSnapshot = () => ({ graph: JSON.stringify(state.graph), historyIndex: state.historyIndex });
function touchRestore(snap) {
    state.drag = null; state.selectRect = null; state.isPanning = false; state.preview = null;
    state.graph = JSON.parse(snap.graph);
    if (state.historyIndex > snap.historyIndex) { state.historyIndex = snap.historyIndex; state.historyStates.length = snap.historyIndex + 1; }
    refreshUI();
    updateAll(true, false);
}
let pinchRedraw = 0;
function pinchView(from, to) {
    const at = (x, y) => svgCoords({ clientX: x, clientY: y });
    const anchor = at(from.x, from.y);
    const zoom = Math.min(Math.max(to.dist / from.dist, 0.5), 2);
    const width = state.vbWidth / zoom;
    if (width >= 20 && width <= 40000) {
        state.vbX = anchor.x - (anchor.x - state.vbX) / zoom; state.vbY = anchor.y - (anchor.y - state.vbY) / zoom;
        state.vbWidth = width; state.vbHeight /= zoom;
        svg.setAttribute('viewBox', `${state.vbX} ${state.vbY} ${state.vbWidth} ${state.vbHeight}`);
    }
    const moved = at(to.x, to.y); // keeps the picture under the fingers
    state.vbX += anchor.x - moved.x; state.vbY += anchor.y - moved.y;
    svg.setAttribute('viewBox', `${state.vbX} ${state.vbY} ${state.vbWidth} ${state.vbHeight}`);
    if (!pinchRedraw) pinchRedraw = requestAnimationFrame(() => { pinchRedraw = 0; forceRedraw(); });
}
// A long press removes what is under the finger, like Alt-click
function touchLongPress(x, y, press) {
    if (!GRAPH_MODES.includes(state.mode) || (state.drag && state.drag.moved)) return;
    const under = document.elementFromPoint(x, y);
    if (!under || !/(vertex|edge|leg)-hit/.test(under.getAttribute('class') || '')) return;
    state.drag = null; state.preview = null;
    press(under, true);
    if (navigator.vibrate) navigator.vibrate(20);
}

// --- Autosave ---------------------------------------------------------------------------------
const AUTOSAVE_INTERVAL_MS = 1500;
let autosaveBaseline = null; // what is already stored; null until the start-up state is known
let autosaveFailed = false;
function autosaveNow() {
    if (state.drag) return;
    saveCurrentTab();
    const json = serializeLibrary(getLibrary(), getActiveTabIndex());
    if (autosaveBaseline === null) { autosaveBaseline = json; return; } // just opening something is not a change
    if (json === autosaveBaseline) return;
    autosaveFailed = !writeAutosave(json);
    if (!autosaveFailed) autosaveBaseline = json;
    const note = $('autosave-warning');
    if (note) note.style.display = autosaveFailed ? 'block' : 'none';
}
function openRecoverDialog() {
    autosaveNow();
    const overlay = $('recover-modal-overlay'), list = $('recover-list');
    list.innerHTML = '';
    const slots = listAutosaves();
    if (slots.length === 0) list.textContent = 'There is no other autosaved library in this browser.';
    slots.forEach(slot => {
        const names = slot.l.map(t => t.name).slice(0, 4).join(', ') + (slot.l.length > 4 ? ', …' : '');
        const btn = document.createElement('button');
        btn.className = 'recover-item';
        btn.textContent = `${new Date(slot.t).toLocaleString()}: ${slot.l.length} picture${slot.l.length === 1 ? '' : 's'} (${names})`;
        btn.addEventListener('click', () => {
            startNewSlot(); // the library that is open now stays available in its own slot
            autosaveBaseline = '';
            replaceLibrary(slot.l, slot.i);
            overlay.style.display = 'none';
            autosaveNow();
        });
        list.appendChild(btn);
    });
    overlay.style.display = 'flex';
}

// --- Code window ---------------------------------------------------------------------------------
function currentCode() {
    updateLiveBbox();
    return generateTikz(G());
}
function setupCodeWindow() {
    const warning = $('parse-warning');
    const hideWarning = () => { warning.style.display = 'none'; };
    const showWarning = (message, canContinue) => {
        $('parse-warning-text').textContent = message;
        $('btn-parse-anyway').style.display = canContinue ? '' : 'none';
        warning.style.display = 'block';
    };
    // Replaces the current picture by the text in the code window. It can be undone like any other change.
    const importCode = () => {
        const parsed = parseTikz(ioField.value);
        delete parsed.unreadLines;
        ensureTab();
        parsed.name = G().name;
        state.graph = normalizeGraph(parsed);
        state.active = null; state.selection = []; state.selectionAnn = [];
        fillSettings(); refreshUI();
        updateAll(true, true);
        focusView();
        hideWarning();
        $('modal-overlay').classList.remove('show');
    };
    $('btn-import').addEventListener('click', () => {
        if (!/\\begin\{tikzpicture\}/.test(ioField.value)) { showWarning('There is no tikzpicture in this text, so the picture was left as it is.', false); return; }
        const parsed = parseTikz(ioField.value);
        if (parsed.vertices.length === 0 && parsed.annotations.length === 0) { showWarning('No vertices were found in this text, so the picture was left as it is.', false); return; }
        if (parsed.unreadLines && parsed.unreadLines.length) {
            const shown = parsed.unreadLines.slice(0, 3).map(l => (l.length > 60 ? l.slice(0, 57) + '…' : l)).join('   ');
            showWarning(`The editor cannot read ${parsed.unreadLines.length === 1 ? 'this line' : `these ${parsed.unreadLines.length} lines`}, and ${parsed.unreadLines.length === 1 ? 'it' : 'they'} would be lost: ${shown}${parsed.unreadLines.length > 3 ? ' …' : ''}`, true);
            return;
        }
        importCode();
    });
    $('btn-parse-anyway').addEventListener('click', importCode);
    $('btn-parse-cancel').addEventListener('click', hideWarning);
    $('btn-close-code').addEventListener('click', hideWarning);
    ioField.addEventListener('input', hideWarning);
    $('btn-open-code').addEventListener('click', async (e) => {
        e.preventDefault();
        saveCurrentTab();
        let head = '';
        if (getLibrary().length > 0) {
            try { head = `% ${await generatePermalink(getLibrary(), getActiveTabIndex())}\n`; } catch (err) { console.error('Error generating the permalink:', err); }
        }
        ioField.value = `${head}% Needs \\usepackage{tikz} and \\usetikzlibrary{bbox}, and once per document the helper commands below\n% (an exported library contains them already).\n${HELPER_PREAMBLE}\n${currentCode()}\n`;
        codeStale = false;
    });
    $('btn-copy-code').addEventListener('click', () => {
        navigator.clipboard.writeText(ioField.value).then(() => { ioField.focus(); ioField.select(); });
    });
}

async function copyLink() {
    saveCurrentTab();
    const library = getLibrary();
    if (library.length === 0) { showMessage('The library is empty, so there is nothing to share.'); return; }
    let url = '';
    try {
        url = await generatePermalink(library, getActiveTabIndex());
        if (navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(url);
        else {
            const ta = document.createElement('textarea');
            ta.value = url; ta.style.position = 'absolute'; ta.style.left = '-999999px';
            document.body.appendChild(ta); ta.select();
            const ok = document.execCommand('copy');
            ta.remove();
            if (!ok) throw new Error('copy failed');
        }
        const img = document.querySelector('#btn-copy-link img');
        if (img) {
            const old = img.src;
            img.src = 'data:image/svg+xml;utf8,<svg fill="%234CAF50" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M9 16.2L4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4L9 16.2z"/></svg>';
            setTimeout(() => { img.src = old; }, 2000);
        }
    } catch (err) {
        if (url) window.location.hash = url.split('#')[1];
        showMessage('The browser blocked copying, but the link is now in your address bar.');
    }
}

// --- Keyboard -----------------------------------------------------------------------------------
const anyDialogOpen = () => $('modal-overlay').classList.contains('show')
    || ['merge-modal-overlay', 'recover-modal-overlay', 'app-dialog-overlay'].some(id => $(id).style.display === 'flex');

let digitBuffer = { index: -1, at: 0 };
window.addEventListener('keydown', (e) => {
    const key = e.key.toLowerCase();
    const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement && document.activeElement.tagName);
    if (anyDialogOpen()) return;
    if (modKey(e) && key === 'z' && !e.shiftKey && !typing) { e.preventDefault(); undo(afterHistory); return; }
    if (modKey(e) && (key === 'y' || (key === 'z' && e.shiftKey)) && !typing) { e.preventDefault(); redo(afterHistory); return; }
    if (e.key === 'Escape') {
        e.preventDefault();
        if (typing) document.activeElement.blur();
        state.drag = null; state.preview = null; state.selectRect = null;
        const gone = dropEmptyText();
        state.active = null; state.selection = []; state.selectionAnn = [];
        refreshUI();
        updateAll(gone, gone);
        return;
    }
    if (typing) return;
    if (modKey(e) && key === 'v' && clipboard) { e.preventDefault(); pasteClipboard(); return; }
    if (state.mode === 'select') {
        if (modKey(e) && key === 'a') { e.preventDefault(); selectAll(); return; }
        if (modKey(e) && key === 'c') { e.preventDefault(); copySelection(); return; }
        if (modKey(e) && key === 'd') { e.preventDefault(); duplicateSelection(); return; }
        if ((e.key === 'Delete' || e.key === 'Backspace') && selCount()) { e.preventDefault(); deleteSelection(); return; }
    }
    const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
    if (arrows[e.key]) {
        const st = e.shiftKey ? gridStep() / 5 : gridStep(), [ax, ay] = arrows[e.key];
        if (state.mode === 'select' && selCount()) { e.preventDefault(); moveSelectionBy(ax * st, ay * st); return; }
        const v = activeOf('vertex');
        if (v) { e.preventDefault(); v.x = Number((v.x + ax * st).toFixed(4)); v.y = Number((v.y + ay * st).toFixed(4)); updateAll(true, true); return; }
        const a = activeOf('annot');
        if (a) {
            e.preventDefault();
            if (a.type === 'text') { a.x += ax * st; a.y += ay * st; } else { a.x0 += ax * st; a.x1 += ax * st; a.y0 += ay * st; a.y1 += ay * st; }
            updateAll(true, true); return;
        }
    }
    if ((e.key === 'Delete' || e.key === 'Backspace') && state.active) { e.preventDefault(); deleteActive(); return; }
    if (modKey(e) || e.altKey) return;
    // Digits typed while a vertex is selected set its text (the genus)
    const v = activeOf('vertex');
    if (v && /^[0-9]$/.test(e.key) && v.shape !== 'dot') {
        e.preventDefault();
        const now = performance.now(), cont = digitBuffer.index === state.active.index && now - digitBuffer.at < 1200;
        v.text = (cont ? v.text : '') + e.key;
        state.lastText = v.text;
        digitBuffer = { index: state.active.index, at: now };
        refreshUI();
        updateAll(true, true);
        return;
    }
    if (TOOL_KEYS[key]) { e.preventDefault(); setMode(TOOL_KEYS[key]); return; }
    if (key === 'g') { e.preventDefault(); toggleSnap(); return; }
    if (key === 'f') { e.preventDefault(); focusView(); return; }
    if (e.key === 'Enter' && v) { e.preventDefault(); callbacks.onVertexDblClick(state.active.index); }
});

// --- Start --------------------------------------------------------------------------------------
function init() {
    initRenderer({
        bboxGroup: $('bbox-group'), selectGroup: $('select-group'), edgesGroup: $('edges-group'), legsGroup: $('legs-group'),
        verticesGroup: $('vertices-group'), labelsGroup: $('labels-group'), annotGroup: $('annot-group'), overlayGroup: $('overlay-group')
    }, callbacks);

    initLibrary({
        tabsContainer: $('tabs-container'),
        getCurrentGraph: () => state.graph,
        setCurrentName: (name) => { state.graph.name = name; },
        getHistory: () => ({ states: state.historyStates, index: state.historyIndex }),
        getPad: bboxPad,
        loadGraph: (tab, savedHistory) => {
            state.active = null; state.selection = []; state.selectionAnn = []; state.drag = null; state.preview = null;
            if (!tab) {
                state.graph = newGraph('');
                resetHistory();
                fillSettings(); refreshUI();
                updateAll(true, true);
                focusView();
                return;
            }
            state.graph = normalizeGraph(JSON.parse(JSON.stringify(tab)));
            const restored = !!(savedHistory && savedHistory.states.length);
            resetHistory(restored ? savedHistory : null);
            fillSettings(); refreshUI();
            updateAll(true, !restored);
            focusView();
        }
    });

    const on = (id, event, fn) => { const el = $(id); if (el) el.addEventListener(event, fn); };
    on('btn-lib-add', 'click', () => addNewTab(false));
    on('btn-lib-import', 'click', () => $('file-upload').click());
    on('btn-lib-export', 'click', exportLibrary);
    on('btn-lib-clear', 'click', clearLibrary);
    on('file-upload', 'change', importLibrary);
    on('btn-lib-recover', 'click', openRecoverDialog);
    on('btn-recover-cancel', 'click', () => { $('recover-modal-overlay').style.display = 'none'; });

    setupFields();
    setupSettings();
    setupSelectToolbar();
    setupCodeWindow();

    on('btn-undo', 'click', (e) => { e.preventDefault(); undo(afterHistory); });
    on('btn-redo', 'click', (e) => { e.preventDefault(); redo(afterHistory); });
    Object.values(TOOL_KEYS).forEach(m => on(`btn-mode-${m}`, 'click', (e) => { e.preventDefault(); setMode(m); }));
    on('btn-zoom-in', 'click', () => zoomView(1.2));
    on('btn-zoom-out', 'click', () => zoomView(1 / 1.2));
    on('btn-focus', 'click', focusView);
    on('btn-copy-link', 'click', (e) => { e.preventDefault(); copyLink(); });
    on('btn-toggle-snap', 'click', (e) => { e.preventDefault(); toggleSnap(); });
    $('ui-snap-enabled').addEventListener('change', () => $('btn-toggle-snap').classList.toggle('active-mode', $('ui-snap-enabled').checked));

    // Remembered in this browser: properties of the user's paper and habits, not of a picture
    const remember = (id, key, apply) => {
        const el = $(id);
        try { const v = localStorage.getItem(key); if (v !== null) { if (el.type === 'checkbox') el.checked = v === '1'; else el.value = v; } } catch (e) {}
        apply();
        el.addEventListener('change', () => {
            try { localStorage.setItem(key, el.type === 'checkbox' ? (el.checked ? '1' : '0') : el.value); } catch (e) {}
            apply();
        });
    };
    remember('ui-doc-font', 'graph-editor.documentFontPt', () => { setDocumentFontSize(parseFloat($('ui-doc-font').value)); updateAll(true, false); });
    remember('ui-show-hints', 'graph-editor.showHints', updateToolHint);
    $('ui-snap-step').value = DEFAULTS.snapStep; $('ui-angle-step').value = DEFAULTS.angleStep; $('ui-bbox-pad').value = DEFAULTS.bboxPad;

    // Once MathJax has loaded, redraw the text typeset like LaTeX (vertices then get their true size)
    window.addEventListener('mathjax-ready', () => updateAll(true, false));
    if (window.MathJax && typeof window.MathJax.tex2svg === 'function') setTimeout(() => updateAll(true, false), 0);

    svg.addEventListener('pointerdown', closeFloatingPanels, true);
    initTouch(svg, { snapshot: touchSnapshot, restore: touchRestore, pinch: pinchView, longPress: touchLongPress });
    svg.addEventListener('pointerdown', onBackgroundDown);
    svg.addEventListener('mousedown', (e) => e.preventDefault()); // keeps the focus in a field that is being edited
    svg.addEventListener('pointerdown', () => { const a = document.activeElement; if (a && ['INPUT', 'SELECT'].includes(a.tagName)) a.blur(); }, true);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', endPointerAction);
    window.addEventListener('pointercancel', endPointerAction);
    svg.addEventListener('wheel', (e) => {
        e.preventDefault();
        const p = svgCoords(e);
        zoomView(e.deltaY < 0 ? 1.1 : 1 / 1.1, p.x, p.y);
    }, { passive: false });
    window.addEventListener('resize', () => forceRedraw());

    initDialogs();
    document.querySelectorAll('[title]').forEach(el => { el.title = keyNames(el.title); });
    setupToolGroups();
    setupCompactLayout();

    fillSettings();
    setMode(DEFAULTS.tool);
    focusView();

    loadFromPermalink().then(data => {
        if (data && data.l && data.l.length > 0) {
            startNewSlot(); // a shared link must not overwrite the work saved in this browser
            history.replaceState(null, null, ' ');
            replaceLibrary(data.l, data.i !== undefined ? data.i : 0);
            if (IS_COARSE) setMode('pan'); // a shared picture opens for viewing, so a stray tap cannot change it
        } else {
            const saved = startupAutosave();
            if (saved && saved.l.length > 0) replaceLibrary(saved.l, saved.i);
        }
        autosaveNow();
        setInterval(autosaveNow, AUTOSAVE_INTERVAL_MS);
    });
    window.addEventListener('pagehide', autosaveNow);
    document.addEventListener('visibilitychange', () => { if (document.hidden) autosaveNow(); });
}

init();

window.addEventListener('beforeunload', (e) => {
    autosaveNow();
    if (!autosaveFailed && autosaveBaseline !== null) return; // everything is stored, so nothing can be lost
    const has = (g) => g && (g.vertices.length > 0 || g.annotations.length > 0);
    if (has(state.graph) || getLibrary().some(has)) { e.preventDefault(); e.returnValue = ''; }
});

// For scripts and tests: the page can be driven without the mouse
window.graphEditor = {
    state,
    getLibrary: () => { saveCurrentTab(); return getLibrary(); },
    replaceLibrary: (items, index = 0) => replaceLibrary(items, index),
    importLibraryText: (text) => processImportedContent(text),
    exportLibraryText: () => { saveCurrentTab(); return libraryText('', bboxPad()); },
    code: () => currentCode(),
    setMode, focusView, redraw: () => updateAll(true, false)
};
