/**
 * labels.js
 * Font sizes, the size of typeset text, and the rules by which TikZ places a label next to a node.
 * Everything is in TeX points on paper, with y pointing up.
 */
export const PT_PER_CM = 28.452756;
export const LABEL_INNER_SEP_EM = 0.3333;     // TikZ's default inner sep
// TikZ's default outer sep (0.5 * 0.4pt line width), on a node without its own line width and on a label node
export const LABEL_OUTER_SEP_PT = 0.2;

// Font sizes of the standard LaTeX classes for the class options 10pt, 11pt and 12pt
export const LABEL_SIZES = { tiny: 5, scriptsize: 7, footnotesize: 8, small: 9, normalsize: 10, large: 12, Large: 14.4, LARGE: 17.28, huge: 20.74, Huge: 24.88 };
const SIZE_TABLES = {
    10: LABEL_SIZES,
    11: { tiny: 6, scriptsize: 8, footnotesize: 9, small: 10, normalsize: 10.95, large: 12, Large: 14.4, LARGE: 17.28, huge: 20.74, Huge: 24.88 },
    12: { tiny: 6, scriptsize: 8, footnotesize: 10, small: 10.95, normalsize: 12, large: 14.4, Large: 17.28, LARGE: 20.74, huge: 24.88, Huge: 24.88 }
};
export const SIZE_NAMES = Object.keys(LABEL_SIZES);

let documentFontPt = 10; // main font size of the user's LaTeX document (\documentclass[11pt]{...})
export function setDocumentFontSize(pt) { documentFontPt = SIZE_TABLES[pt] ? pt : 10; }
export function getDocumentFontSize() { return documentFontPt; }

// Size in pt of a LaTeX size name; unknown or empty names give the fallback name's size
export function fontPt(name, fallback = 'normalsize') {
    const table = SIZE_TABLES[documentFontPt];
    return table[name] || table[fallback] || table.normalsize;
}

// The inner sep of a node. Its "em" is that of the surrounding text: font=\scriptsize only changes the
// font of the node's text, so a small label keeps the padding of the document's normal size.
const EM_PT = { 10: 10, 11: 10.95, 12: 11.75 };
export function innerSepPt() { return LABEL_INNER_SEP_EM * EM_PT[documentFontPt]; }

// Exact measurement (set by the renderer once MathJax is available):
// text -> { w, h, d } in em (width, height above and depth below the baseline), or null
let labelMeasurer = null;
export function setLabelMeasurer(fn) { labelMeasurer = fn; }

// Number of symbols inside sub- and superscripts
function countScriptChars(text) {
    const src = text.replace(/\\[A-Za-z]+/g, 'x');
    let n = 0;
    for (let i = 0; i < src.length; i++) {
        if (src[i] !== '_' && src[i] !== '^') continue;
        if (src[i + 1] !== '{') { n++; continue; }
        let depth = 0, j = i + 1;
        for (; j < src.length; j++) {
            if (src[j] === '{') depth++;
            else if (src[j] === '}' && --depth === 0) break;
            else if (src[j] !== ' ') n++;
        }
        i = j;
    }
    return n;
}

// Metrics of Computer Modern digits and capitals at 10pt, for the case that MathJax is not available
const ROUGH = (text) => {
    const src = text.replace(/\$/g, '').replace(/\\(mathrm|mathit|mathbf|mathcal|mathsf|text|operatorname|widetilde)\s*/g, '').replace(/\\[A-Za-z]+/g, 'x');
    let w = 0, sub = false, sup = false;
    for (let i = 0; i < src.length; i++) {
        const c = src[i];
        if (c === '_' || c === '^') {
            if (c === '_') sub = true; else sup = true;
            const g = src[i + 1] === '{' ? src.slice(i + 2, src.indexOf('}', i + 2) >>> 0) : (src[i + 1] || '');
            w += 0.7 * 5 * g.replace(/[{}]/g, '').length;
            i += src[i + 1] === '{' ? g.length + 2 : 1;
        } else if (c !== '{' && c !== '}') w += 5;
    }
    return { w, h: 6.44 + (sup ? 2 : 0), d: sub ? 1.5 : 0 };
};

// Computer Modern has its own, wider design for small sizes (cmr5, cmr7, ...), while the preview scales
// the 10pt design. The factor is the width of a small font relative to the scaled 10pt font.
export function opticalWidth(sizePt) {
    const T = [[5, 1.36], [6, 1.22], [7, 1.139], [8, 1.0625], [9, 1.028], [10, 1]];
    if (sizePt <= 5) return T[0][1];
    for (let i = 1; i < T.length; i++) {
        if (sizePt <= T[i][0]) { const [a, fa] = T[i - 1], [b, fb] = T[i]; return fa + (fb - fa) * (sizePt - a) / (b - a); }
    }
    return 1;
}

/**
 * Size of typeset text in pt: { w, h, d }.
 * `exact` gives TeX's own box (used for the node around the text); otherwise the box is slightly
 * generous, so that a bounding box built from it contains every glyph.
 */
export function textBox(text, sizePt = 10, exact = true) {
    if (!text) return { w: 0, h: 0, d: 0 };
    const m = labelMeasurer ? labelMeasurer(text) : null;
    if (m) {
        if (exact) return { w: m.w * sizePt * opticalWidth(sizePt), h: m.h * sizePt, d: m.d * sizePt };
        // MathJax scales one font, while LaTeX uses wider optical sizes for small text and scripts
        const a = Math.max(1.05, 1 + 0.07 * (10 - sizePt)), perScript = 1 + 0.14 * Math.max(0, 10 - sizePt);
        return { w: m.w * sizePt * a + countScriptChars(text) * perScript + 2.5, h: m.h * sizePt + 0.5, d: m.d * sizePt + 0.5 };
    }
    const r = ROUGH(text), f = sizePt / 10;
    return { w: r.w * f * opticalWidth(sizePt), h: r.h * f, d: r.d * f };
}

// Which corner or side of a label TikZ attaches to its node: { ax, ay } says on which side of the
// attachment point the label lies (+1 right/above, -1 left/below, 0 centred). (\tikz@auto@anchor)
export function labelAnchor(angDeg) {
    const r = angDeg * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
    return { ax: c > 0.05 ? 1 : c < -0.05 ? -1 : 0, ay: s > 0.05 ? 1 : s < -0.05 ? -1 : 0 };
}

// The angle TikZ really uses for label=angle:text: the border anchor is a whole number of degrees
export function effectiveAngle(angDeg) {
    const a = Number((((angDeg % 360) + 360) % 360).toFixed(1)) % 360;
    return Math.trunc(a);
}

// The border of a node without any size (TikZ style "graph point"), seen from its centre
export function pointBorderPt(angDeg, outerPt = LABEL_OUTER_SEP_PT) {
    const r = angDeg * Math.PI / 180;
    return outerPt / Math.max(Math.abs(Math.cos(r)), Math.abs(Math.sin(r)));
}

/**
 * Centre of a label (pt, relative to the centre of the node it belongs to) and the half size of its box.
 * borderPt: distance from the node's centre to its outer border in the label's direction.
 * box: { w, h, d } of the label's text.
 */
export function labelPlacement(angle, borderPt, distPt, box, outerPt = LABEL_OUTER_SEP_PT) {
    const angDeg = effectiveAngle(angle), r = angDeg * Math.PI / 180, k = borderPt + (distPt || 0);
    const inner = innerSepPt(), hw = box.w / 2 + inner, hh = (box.h + box.d) / 2 + inner;
    const { ax, ay } = labelAnchor(angDeg);
    return {
        x: Math.cos(r) * k + ax * (hw + outerPt),
        y: Math.sin(r) * k + ay * (hh + outerPt),
        hw, hh
    };
}

/*
 * Numbering placeholder: '#'.
 * A bare # can never occur in a working LaTeX label (TeX rejects it outside macro definitions),
 * so it cannot collide with anything a user would type; a literal # is written \# and left alone.
 * Numbers with more than one character are wrapped in braces, so Q_# gives Q_{10}, not Q_10.
 */
function scanPlaceholders(template, onPlaceholder, onText) {
    for (let i = 0; i < template.length; i++) {
        const c = template[i];
        if (c === '\\' && i + 1 < template.length) { onText(c + template[i + 1]); i++; }
        else if (c === '#') onPlaceholder();
        else onText(c);
    }
}

export function hasIndexPlaceholder(template) {
    let found = false;
    if (template) scanPlaceholders(template, () => { found = true; }, () => {});
    return found;
}

export function substituteIndex(template, n) {
    const num = String(n);
    const rep = num.length > 1 ? `{${num}}` : num;
    let out = '';
    scanPlaceholders(template || '', () => { out += rep; }, (t) => { out += t; });
    return out;
}

// Splits "a, b={x, y}, c" at top-level commas
export function splitOptions(str) {
    const out = [];
    let depth = 0, cur = '';
    for (const c of (str || '')) {
        if (c === '{' || c === '[') depth++;
        if (c === '}' || c === ']') depth--;
        if (c === ',' && depth === 0) { if (cur.trim()) out.push(cur.trim()); cur = ''; }
        else cur += c;
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
}
