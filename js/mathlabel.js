/**
 * mathlabel.js
 * Text typeset like LaTeX: MathJax gives TeX's layout, the Computer Modern fonts and TeX's box metrics.
 * Without MathJax (no internet connection) a simple imitation with SVG text is used.
 */
import { setLabelMeasurer, opticalWidth } from './labels.js';
import { PX_PER_PT } from './geometry.js';

const SVGNS = 'http://www.w3.org/2000/svg';

// A TikZ node is text mode: $...$ parts are math, everything else is upright text
function labelTeX(text) {
    return text.split(/(?<!\\)\$/).map((s, i) => (i % 2 ? s : (s === '' ? '' : `\\text{${s}}`))).join('');
}

const cache = new Map();
// { svg, w, h, d } with the box width, height and depth in em, or null if MathJax is not available
export function typeset(text) {
    const MJ = typeof window !== 'undefined' ? window.MathJax : null;
    if (!MJ || typeof MJ.tex2svg !== 'function') return null;
    if (cache.has(text)) return cache.get(text);
    let res = null;
    try {
        const svg = MJ.tex2svg(labelTeX(text), { display: false }).querySelector('svg');
        const vb = svg.getAttribute('viewBox').split(/[\s,]+/).map(Number); // units of 1/1000 em, y up to -height
        svg.removeAttribute('style'); svg.removeAttribute('width'); svg.removeAttribute('height');
        svg.setAttribute('overflow', 'visible');
        svg.setAttribute('preserveAspectRatio', 'none');
        res = { svg, w: vb[2] / 1000, h: -vb[1] / 1000, d: (vb[3] + vb[1]) / 1000 };
    } catch (e) { res = null; }
    cache.set(text, res);
    return res;
}
setLabelMeasurer(text => { const t = typeset(text); return t ? { w: t.w, h: t.h, d: t.d } : null; });

const GREEK = { alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ', iota: 'ι', kappa: 'κ',
    lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ', phi: 'φ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
    Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω', infty: '∞', prime: '′', ell: 'ℓ', cdot: '·', cdots: '⋯', vdots: '⋮', ldots: '…' };

function fillPlain(textEl, latex, fontPx) {
    const src = latex.replace(/\$/g, '').replace(/\\(mathrm|mathit|mathbf|mathcal|mathsf|text|operatorname|widetilde)\s*/g, '')
        .replace(/\\([A-Za-z]+)/g, (m, name) => (GREEK[name] !== undefined ? GREEK[name] : name)).replace(/\\,|\\;|\\!|~/g, ' ');
    let i = 0, shift = 0, plain = '';
    const push = (str, kind) => {
        if (!str) return;
        const t = document.createElementNS(SVGNS, 'tspan');
        const newShift = kind === 'sub' ? 0.3 * fontPx : kind === 'sup' ? -0.4 * fontPx : 0;
        t.setAttribute('dy', newShift - shift); shift = newShift;
        if (kind) t.setAttribute('font-size', fontPx * 0.7);
        t.textContent = str;
        textEl.appendChild(t);
    };
    const readGroup = () => {
        if (src[i] === '{') {
            let depth = 1, j = i + 1;
            while (j < src.length && depth > 0) { if (src[j] === '{') depth++; else if (src[j] === '}') depth--; j++; }
            const g = src.slice(i + 1, j - 1); i = j; return g.replace(/[{}]/g, '');
        }
        const c = src[i] || ''; i++; return c;
    };
    while (i < src.length) {
        const c = src[i];
        if (c === '_' || c === '^') { push(plain, null); plain = ''; i++; push(readGroup(), c === '_' ? 'sub' : 'sup'); }
        else if (c === '{' || c === '}') i++;
        else { plain += c; i++; }
    }
    push(plain, null);
}

/**
 * Draws text into `group`, with its box (width, height + depth) centred at (cx, cy) in SVG units.
 * Returns the element and the size of the box.
 */
export function drawText(group, text, sizePt, color, cx, cy) {
    const fontPx = sizePt * PX_PER_PT;
    const tex = typeset(text);
    if (tex) {
        const el = tex.svg.cloneNode(true);
        const bw = tex.w * fontPx * opticalWidth(sizePt), bh = (tex.h + tex.d) * fontPx;
        el.setAttribute('width', bw); el.setAttribute('height', bh);
        el.setAttribute('x', cx - bw / 2); el.setAttribute('y', cy - bh / 2);
        el.setAttribute('color', color); el.style.color = color;
        el.style.pointerEvents = 'none';
        group.appendChild(el);
        return { el, bw, bh };
    }
    const el = document.createElementNS(SVGNS, 'text');
    el.setAttribute('font-size', fontPx); el.setAttribute('fill', color);
    el.setAttribute('class', 'plain-label');
    fillPlain(el, text, fontPx);
    group.appendChild(el);
    let bb = { x: 0, y: -fontPx * 0.7, width: fontPx * 0.5 * text.length, height: fontPx };
    try { const b = el.getBBox(); if (b.width > 0) bb = b; } catch (e) {}
    el.setAttribute('x', cx - (bb.x + bb.width / 2)); el.setAttribute('y', cy - (bb.y + bb.height / 2));
    el.style.pointerEvents = 'none';
    return { el, bw: bb.width, bh: bb.height };
}

// Colours of xcolor, for the preview of options such as "red", "fill=blue!20" or "gray!50!white"
const XCOLORS = { red: [255, 0, 0], green: [0, 255, 0], blue: [0, 0, 255], cyan: [0, 255, 255], magenta: [255, 0, 255], yellow: [255, 255, 0],
    black: [0, 0, 0], gray: [128, 128, 128], darkgray: [64, 64, 64], lightgray: [191, 191, 191], white: [255, 255, 255], brown: [191, 128, 64],
    lime: [191, 255, 0], olive: [128, 128, 0], orange: [255, 128, 0], pink: [255, 191, 191], purple: [191, 0, 64], teal: [0, 128, 128], violet: [128, 0, 128] };

export function xcolor(spec) {
    const parts = String(spec || '').trim().split('!');
    let col = XCOLORS[parts[0]];
    if (!col) return null;
    for (let i = 1; i < parts.length; i += 2) {
        const pct = parseFloat(parts[i]), other = XCOLORS[parts[i + 1]] || XCOLORS.white;
        if (!Number.isFinite(pct)) return null;
        col = col.map((c, k) => c * pct / 100 + other[k] * (1 - pct / 100));
    }
    return `rgb(${col.map(c => Math.round(c)).join(', ')})`;
}

/** Colours in a raw option list: { draw, fill, text } (each null when not given). */
export function optionColors(opts) {
    const res = { draw: null, fill: null, text: null, dash: null };
    let depth = 0, cur = '';
    const items = [];
    for (const c of (opts || '')) {
        if (c === '{' || c === '[') depth++;
        if (c === '}' || c === ']') depth--;
        if (c === ',' && depth === 0) { items.push(cur.trim()); cur = ''; } else cur += c;
    }
    if (cur.trim()) items.push(cur.trim());
    items.forEach(o => {
        let m;
        if ((m = o.match(/^(draw|fill|text|color)\s*=\s*(.+)$/))) {
            const c = xcolor(m[2]);
            if (!c) return;
            if (m[1] === 'color') { res.draw = c; res.text = c; } else res[m[1]] = c;
        } else if (xcolor(o)) { res.draw = xcolor(o); res.text = xcolor(o); }
        else if (o === 'fill') res.fill = res.draw || 'rgb(0, 0, 0)';
        else if (/^(densely |loosely )?(dashed|dotted|dash dot)$/.test(o)) res.dash = o;
    });
    return res;
}

// TikZ's dash patterns in pt, for a line of the given width
export function dashArray(name, lw) {
    if (!name) return null;
    const P = { dashed: [3, 3], 'densely dashed': [3, 2], 'loosely dashed': [3, 6], dotted: [lw, 2], 'densely dotted': [lw, 1], 'loosely dotted': [lw, 4],
        'dash dot': [3, 2, lw, 2], 'densely dash dot': [3, 1, lw, 1], 'loosely dash dot': [3, 4, lw, 4] };
    return P[name] || null;
}
