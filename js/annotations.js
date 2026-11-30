/**
 * annotations.js
 * Free objects that do not belong to the graph: text (e.g. "\cdots") and braces with a label.
 *
 * Coordinates are in TikZ picture units:
 *   { type: 'text',  x, y, text, labelSize }
 *   { type: 'brace', x0, y0, x1, y1, label, amplitude, labelSize }
 * A brace points to the left of the direction from (x0, y0) to (x1, y1); swapping the ends flips it.
 *
 * A brace is exported as an explicit curve with exactly the shape of TikZ's "brace" decoration, so that
 * no extra \usetikzlibrary is needed in the document and the preview agrees with LaTeX by construction.
 * A comment line carries its data for re-import.
 */
import { PT_PER_CM, LABEL_SIZES, fontPt, textBox, labelPlacement, pointBorderPt } from './labels.js';

export const ANNOT_MODES = ['text', 'brace'];
export const BRACE_LINE_WIDTH = 0.5;          // pt
export const DEFAULT_BRACE_AMPLITUDE = 4;     // pt

export function newText(x, y, text = '$\\cdots$') {
    return { type: 'text', x, y, text, labelSize: null };
}

export function newBrace(x0, y0, x1, y1) {
    return { type: 'brace', x0, y0, x1, y1, label: '$r$', amplitude: DEFAULT_BRACE_AMPLITUDE, labelSize: 'scriptsize' };
}

// LaTeX's \vdots has 6pt of blank space above its dots, so they would sit 3pt below the centre of the node.
// Its dots are always 4pt apart, whatever the font size.
export const isVdots = (text) => (text || '').trim() === '$\\vdots$';
export const VDOTS_SHIFT_PT = 3, VDOTS_SPACING_PT = 4, VDOTS_DOT_EM = 0.105;

const fmt = (v, d = 4) => String(Number(v.toFixed(d)));
const pt = (p) => `(${fmt(p.x)}, ${fmt(p.y)})`;
const physOf = (g) => {
    const nz = (v) => { const x = parseFloat(v); return !Number.isFinite(x) || x === 0 ? 1 : x; };
    return { sx: nz(g.scale) * nz(g.xscale), sy: nz(g.scale) * nz(g.yscale) };
};
export const annotFontPt = (g, a) => fontPt(a.labelSize || g.labelSize);

/**
 * The shape of TikZ's brace decoration (pgflibrarydecorations.pathreplacing, aspect 0.5), in picture units.
 * Offsets are in pt on paper, like the size of labels, so they are divided by the picture scale.
 * Returns { ops: [{ c: [c1, c2] | null, p }, ...], start, tip, normalDeg }, or null for a degenerate brace.
 */
export function braceShape(b, g) {
    const phys = physOf(g);
    const a = { x: b.x0, y: b.y0 }, z = { x: b.x1, y: b.y1 };
    const sx = phys.sx * PT_PER_CM, sy = phys.sy * PT_PER_CM;
    const dx = (z.x - a.x) * sx, dy = (z.y - a.y) * sy;
    const L = Math.hypot(dx, dy);
    if (L < 1e-6) return null;
    const ex = dx / L, ey = dy / L, nx = -ey, ny = ex;     // along the brace; its left normal
    const A = b.amplitude || DEFAULT_BRACE_AMPLITUDE;
    const m = L / 2, c = 2 * A > m ? m / 2 : A;
    const map = (u, v) => ({ x: a.x + (ex * u + nx * v) / sx, y: a.y + (ey * u + ny * v) / sy });
    const C = (u1, v1, u2, v2, u, v) => ({ c: [map(u1, v1), map(u2, v2)], p: map(u, v) });
    const Ln = (u, v) => ({ c: null, p: map(u, v) });
    const ops = [
        C(0.15 * c, 0.3 * A, 0.5 * c, 0.5 * A, c, 0.5 * A),
        Ln(m - c, 0.5 * A),
        C(m - 0.5 * c, 0.5 * A, m - 0.15 * c, 0.7 * A, m, A),
        C(m + 0.15 * c, 0.7 * A, m + 0.5 * c, 0.5 * A, m + c, 0.5 * A),
        Ln(L - c, 0.5 * A),
        C(L - 0.5 * c, 0.5 * A, L - 0.15 * c, 0.3 * A, L, 0)
    ];
    return { ops, start: map(0, 0), tip: map(m, A), normalDeg: Math.atan2(ny, nx) * 180 / Math.PI };
}

// Centre of the label of a brace (pt on paper, relative to the tip) and the half size of its box
export function braceLabelOffset(normalDeg, box) {
    const a = Math.trunc(Number((((normalDeg % 360) + 360) % 360).toFixed(1)) % 360);
    return labelPlacement(a, pointBorderPt(a), 0, box);
}

/**
 * Extent of all annotations as boxes in pt on paper: [{ minX, minY, maxX, maxY }].
 */
export function annotationBoxes(g, exact = false) {
    const out = [];
    const phys = physOf(g), ux = phys.sx * PT_PER_CM, uy = phys.sy * PT_PER_CM;
    (g.annotations || []).forEach(n => {
        if (n.type === 'text') {
            if (!n.text) return;
            const box = textBox(n.text, annotFontPt(g, n), exact), cx = n.x * ux, cy = n.y * uy;
            const hh = isVdots(n.text) ? VDOTS_SPACING_PT + 1 : (box.h + box.d) / 2;
            out.push({ minX: cx - box.w / 2, maxX: cx + box.w / 2, minY: cy - hh, maxY: cy + hh });
            return;
        }
        const s = braceShape(n, g);
        if (!s) return;
        const b = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
        const add = (p) => { b.minX = Math.min(b.minX, p.x * ux); b.maxX = Math.max(b.maxX, p.x * ux); b.minY = Math.min(b.minY, p.y * uy); b.maxY = Math.max(b.maxY, p.y * uy); };
        add(s.start);
        s.ops.forEach(o => { add(o.p); if (o.c) o.c.forEach(add); });
        // boxes may be mirrored by negative scales
        out.push({ minX: Math.min(b.minX, b.maxX), maxX: Math.max(b.minX, b.maxX), minY: Math.min(b.minY, b.maxY), maxY: Math.max(b.minY, b.maxY) });
        if (n.label) {
            const off = braceLabelOffset(paperNormal(s, phys), textBox(n.label, annotFontPt(g, n), exact));
            const cx = s.tip.x * ux + off.x, cy = s.tip.y * uy + off.y;
            out.push({ minX: cx - off.hw, maxX: cx + off.hw, minY: cy - off.hh, maxY: cy + off.hh });
        }
    });
    return out;
}

// Direction in which a brace points on paper (its label lies there)
export const paperNormal = (s, phys) => s.normalDeg;

export function generateAnnotationsTikz(g) {
    let out = '';
    (g.annotations || []).forEach(n => {
        const font = n.labelSize && LABEL_SIZES[n.labelSize] ? `font=\\${n.labelSize}` : '';
        if (n.type === 'text') {
            if (!n.text) return;
            out += `    \\node[graph text${font ? ', ' + font : ''}${isVdots(n.text) ? `, yshift=${VDOTS_SHIFT_PT}pt` : ''}] at (${fmt(n.x)}, ${fmt(n.y)}) {${n.text}};\n`;
            return;
        }
        const s = braceShape(n, g);
        if (!s) return;
        const meta = { x0: n.x0, y0: n.y0, x1: n.x1, y1: n.y1, label: n.label, amplitude: n.amplitude, labelSize: n.labelSize };
        out += `    % graph brace ${JSON.stringify(meta).replace(/#/g, '\\u0023')}\n`;
        let path = pt(s.start);
        s.ops.forEach(o => { path += o.c ? ` .. controls ${pt(o.c[0])} and ${pt(o.c[1])} .. ${pt(o.p)}` : ` -- ${pt(o.p)}`; });
        out += `    \\path[draw, line width=${BRACE_LINE_WIDTH}pt] ${path};\n`;
        if (n.label) {
            const ang = ((s.normalDeg % 360) + 360) % 360;
            out += `    \\node[graph point, label={[graph label${font ? ', ' + font : ''}]${fmt(ang, 1)}:{${n.label}}}] at ${pt(s.tip)} {};\n`;
        }
    });
    return out;
}

export function parseAnnotations(text) {
    const out = [];
    text.split('\n').forEach(line => {
        const bm = line.match(/^\s*%\s*(?:graph|hobby) brace\s+(\{.*\})\s*$/);
        if (bm) {
            let d;
            try { d = JSON.parse(bm[1]); } catch (e) { return; }
            out.push({ type: 'brace', x0: d.x0, y0: d.y0, x1: d.x1, y1: d.y1, label: d.label || '', amplitude: d.amplitude || DEFAULT_BRACE_AMPLITUDE, labelSize: d.labelSize || null });
            return;
        }
        const tm = line.match(/^\s*\\node\[graph text([^\]]*)\]\s*at\s*\(\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*\)\s*\{(.*)\}\s*;\s*$/);
        if (tm) {
            const f = tm[1].match(/font=\\([A-Za-z]+)/);
            out.push({ type: 'text', x: parseFloat(tm[2]), y: parseFloat(tm[3]), text: tm[4], labelSize: f && LABEL_SIZES[f[1]] ? f[1] : null });
        }
    });
    return out;
}
