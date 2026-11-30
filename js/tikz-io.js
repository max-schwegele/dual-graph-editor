/**
 * tikz-io.js
 * Writes a picture as TikZ code and reads such code back.
 *
 * The code uses a few short helper commands, in the style of the dual graphs of the Stable Curves
 * Visualizer:
 *   \nd[options]{A}{x,y}{text}           vertex
 *   \ed[options]{A}{B}                   straight edge
 *   \edb[options]{A}{B}{left=30}         bent edge
 *   \lp[options]{A}{in}{out}             loop
 *   \lg[options]{A}{angle}{length}       leg (half-edge)
 *   \lgl[options]{A}{angle}{length}{[label options]angle:{text}}   leg with a label at its end
 *   \lb[options]{x,y}{angle}{text}       label next to a point (used for edge labels)
 * Their appearance comes from the TikZ styles "graph vertex", "graph line", "graph loop", ...
 * Pictures written by hand with \nd, \ed, \edb and \lp only (without options) are read as well.
 */
import { DEFAULTS } from './defaults.js';
import { LABEL_SIZES, hasIndexPlaceholder, substituteIndex, splitOptions } from './labels.js';
import { newGraph, newVertex, newEdge, newLeg, vertexById, legAngles, norm360, nextVertexId } from './model.js';
import { edgeGeom, edgeLabelGeom, edgePoint, projectOnEdge, fromPt, toPt, lengthPt } from './tikzgeom.js';
import { generateAnnotationsTikz, parseAnnotations } from './annotations.js';

const D = DEFAULTS.picture;
export const fmt = (v, d = 4) => String(Number(Number(v).toFixed(d)));
const metaJson = (o) => JSON.stringify(o).replace(/#/g, '\\u0023'); // # would be read as a macro argument

// The helper commands and styles every picture needs, once per document
export const HELPER_PREAMBLE =
`\\tikzset{
    graph line/.style={line width=${D.lineWidth}pt},
    graph vertex/.style={shape=circle, draw=black, graph line},
    graph dot/.style={fill, draw=none, inner sep=0pt, outer sep=0pt, minimum size=${D.dotSize}pt},
    graph edge/.style={graph line},
    graph loop/.style={loop, min distance=${D.loopSize}cm},
    graph leg/.style={graph line},
    graph label/.style={},
    graph text/.style={graph label, inner sep=0pt},
    graph point/.style={inner sep=0pt, minimum size=0pt},
}
\\providecommand{\\nd}{}\\renewcommand{\\nd}[4][]{\\node[graph vertex,#1] (#2) at (#3) {#4};}
\\providecommand{\\ed}{}\\renewcommand{\\ed}[3][]{\\draw[graph edge,#1] (#2) -- (#3);}
\\providecommand{\\edb}{}\\renewcommand{\\edb}[4][]{\\draw[graph edge,#1] (#2) to[bend #4] (#3);}
\\providecommand{\\lp}{}\\renewcommand{\\lp}[4][]{\\path (#2) edge [graph loop,in=#3,out=#4,graph line,#1] node {} (#2);}
\\providecommand{\\lg}{}\\renewcommand{\\lg}[4][]{\\draw[graph leg,#1] (#2) -- ++(#3:#4);}
\\providecommand{\\lgl}{}\\renewcommand{\\lgl}[5][]{\\draw[graph leg,#1] (#2) -- ++(#3:#4) node[graph point, label={#5}] {};}
\\providecommand{\\lb}{}\\renewcommand{\\lb}[4][]{\\node[graph point, label={[graph label,#1]#3:{#4}}] at (#2) {};}
`;

const fontOpt = (name) => (name && LABEL_SIZES[name] ? `font=\\${name}` : '');

// Options of the tikzpicture that differ from the defaults of the helper styles
export function pictureOptions(g) {
    const o = [];
    const s = Number(g.scale) || 1, xs = Number(g.xscale) || 1, ys = Number(g.yscale) || 1;
    if (s !== 1) o.push(`scale=${fmt(s)}`);
    if (xs !== 1) o.push(`xscale=${fmt(xs)}`);
    if (ys !== 1) o.push(`yscale=${fmt(ys)}`);
    o.push('bezier bounding box');
    if (Number(g.lineWidth) !== D.lineWidth) o.push(`graph line/.style={line width=${fmt(g.lineWidth, 2)}pt}`);
    const vx = [];
    if (g.vertexSize) vx.push(`minimum size=${fmt(g.vertexSize, 2)}pt`);
    if (g.vertexFont && g.vertexFont !== 'normalsize' && LABEL_SIZES[g.vertexFont]) vx.push(`font=\\${g.vertexFont}`);
    if (vx.length) o.push(`graph vertex/.append style={${vx.join(', ')}}`);
    if (Number(g.dotSize) !== D.dotSize) o.push(`graph dot/.append style={minimum size=${fmt(g.dotSize, 2)}pt}`);
    if (Number(g.loopSize) !== D.loopSize) o.push(`graph loop/.style={loop, min distance=${fmt(g.loopSize, 3)}cm}`);
    if (g.labelSize && g.labelSize !== 'normalsize' && LABEL_SIZES[g.labelSize]) o.push(`graph label/.style={font=\\${g.labelSize}}`);
    return o;
}

const bracket = (opts) => (opts.length ? `[${opts.join(', ')}]` : '');
const raw = (s) => (s && s.trim() ? [s.trim()] : []);

function labelSpec(angle, text, font, dist, opts) {
    const lo = ['graph label'];
    if (dist) lo.push(`label distance=${fmt(dist, 2)}pt`);
    if (fontOpt(font)) lo.push(fontOpt(font));
    lo.push(...raw(opts));
    return `[${lo.join(', ')}]${fmt(norm360(angle), 1)}:{${text}}`;
}

function vertexLine(g, v) {
    const o = [];
    if (v.shape === 'rect') o.push('rectangle');
    if (v.shape === 'none') o.push('draw=none');
    if (v.shape === 'dot') { o.push('graph dot'); if (v.size) o.push(`minimum size=${fmt(v.size, 2)}pt`); }
    else {
        if (v.size) o.push(`minimum size=${fmt(v.size, 2)}pt`);
        if (fontOpt(v.font)) o.push(fontOpt(v.font));
    }
    o.push(...raw(v.opts));
    if (v.label) o.push(`label={${labelSpec(v.labelAngle ?? 90, v.label, v.labelFont, v.labelDist, v.labelOpts)}}`);
    return `    \\nd${bracket(o)}{${v.id}}{${fmt(v.x)},${fmt(v.y)}}{${v.shape === 'dot' ? '' : v.text}}\n`;
}

function edgeLines(g, e) {
    const o = [];
    if (e.lw !== null && e.lw !== undefined) o.push(`line width=${fmt(e.lw, 2)}pt`);
    let out = '';
    if (e.a === e.b || e.type === 'loop') {
        if (e.loopSize) o.push(`min distance=${fmt(e.loopSize, 3)}cm`);
        if (e.looseness) o.push(`looseness=${fmt(e.looseness, 2)}`);
        o.push(...raw(e.opts));
        out = `    \\lp${bracket(o)}{${e.a}}{${fmt(e.in, 1)}}{${fmt(e.out, 1)}}\n`;
    } else if (e.type === 'bend' && e.bend) {
        o.push(...raw(e.opts));
        const spec = `${e.bend > 0 ? 'left' : 'right'}=${fmt(Math.abs(e.bend), 1)}` + (e.looseness ? `, looseness=${fmt(e.looseness, 2)}` : '');
        out = `    \\edb${bracket(o)}{${e.a}}{${e.b}}{${spec}}\n`;
    } else {
        o.push(...raw(e.opts));
        out = `    \\ed${bracket(o)}{${e.a}}{${e.b}}\n`;
    }
    const L = edgeLabelGeom(g, e);
    if (L) {
        const p = fromPt(g, L.at), lo = [];
        if (e.labelDist) lo.push(`label distance=${fmt(e.labelDist, 2)}pt`);
        if (fontOpt(e.labelFont)) lo.push(fontOpt(e.labelFont));
        lo.push(...raw(e.labelOpts));
        out += `    \\lb${bracket(lo)}{${fmt(p.x)},${fmt(p.y)}}{${fmt(L.angle, 1)}}{${e.label}}\n`;
    }
    return out;
}

function legLines(g, leg) {
    const o = [];
    if (leg.lw !== null && leg.lw !== undefined) o.push(`line width=${fmt(leg.lw, 2)}pt`);
    o.push(...raw(leg.opts));
    const angles = legAngles(leg), n = angles.length;
    const numbered = hasIndexPlaceholder(leg.label);
    let out = '';
    if (n > 1 || numbered) {
        const meta = { count: n, angle: leg.angle, step: leg.step, label: leg.label, labelAngle: leg.labelAngle ?? null };
        if (numbered) meta.indexStart = Number.isFinite(leg.indexStart) ? leg.indexStart : 0;
        if (leg.labelEnds) meta.labelEnds = true;
        out += `    % graph legs ${metaJson(meta)}\n`;
    }
    const start = Number.isFinite(leg.indexStart) ? leg.indexStart : 0;
    angles.forEach((a, i) => {
        const labelled = leg.label && (!leg.labelEnds || i === 0 || i === n - 1);
        const head = `${bracket(o)}{${leg.v}}{${fmt(norm360(a), 2)}}{${fmt(leg.len)}}`;
        if (!labelled) { out += `    \\lg${head}\n`; return; }
        const text = substituteIndex(leg.label, start + i);
        // the label continues the leg; with unequal x and y scales that is not the angle of the leg itself
        const tip = toPt(g, leg.len * Math.cos(a * Math.PI / 180), leg.len * Math.sin(a * Math.PI / 180));
        const la = leg.labelAngle === null || leg.labelAngle === undefined ? Math.round(norm360(Math.atan2(tip.y, tip.x) * 180 / Math.PI)) : leg.labelAngle;
        out += `    \\lgl${head}{${labelSpec(la, text, leg.labelFont, leg.labelDist, leg.labelOpts)}}\n`;
    });
    return out;
}

/**
 * The tikzpicture of a graph. extraOptions is appended to the options of the picture ('#1' in a library).
 */
export function generateTikz(g, extraOptions = '') {
    const opts = pictureOptions(g);
    if (extraOptions) opts.push(extraOptions);
    let out = `\\begin{tikzpicture}[${opts.join(', ')}]\n`;
    if (g.bboxMode && g.bboxMode !== 'off' && g.bbox) {
        const b = g.bbox, box = `(${fmt(b.minX)},${fmt(b.minY)}) rectangle (${fmt(b.maxX)},${fmt(b.maxY)})`;
        out += `    \\useasboundingbox ${box};\n`;
        if (g.bboxMode === 'manual') out += `    \\clip ${box};\n`;
    }
    g.vertices.forEach(v => { out += vertexLine(g, v); });
    g.edges.forEach(e => { if (vertexById(g, e.a) && vertexById(g, e.b)) out += edgeLines(g, e); });
    g.legs.forEach(l => { if (vertexById(g, l.v)) out += legLines(g, l); });
    out += generateAnnotationsTikz(g);
    out += `\\end{tikzpicture}`;
    return out;
}

// ---------------------------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------------------------

// The end of a group that opens at text[start] (either { or [), or -1
function groupEnd(text, start) {
    const open = text[start], close = open === '{' ? '}' : ']';
    let depth = 0, braces = 0;
    for (let i = start; i < text.length; i++) {
        const c = text[i];
        if (c === '\\') { i++; continue; }
        if (open === '[') { // brackets inside braces do not count
            if (c === '{') braces++; else if (c === '}') braces--;
            if (braces > 0) continue;
        }
        if (c === open) depth++;
        else if (c === close && --depth === 0) return i;
    }
    return -1;
}

// Reads "[optional]{arg}{arg}..." after a command name: { opt, args, end } or null
function readCall(text, i, nArgs) {
    while (/\s/.test(text[i] || '')) i++;
    let opt = '';
    if (text[i] === '[') {
        const e = groupEnd(text, i);
        if (e === -1) return null;
        opt = text.slice(i + 1, e); i = e + 1;
    }
    const args = [];
    for (let k = 0; k < nArgs; k++) {
        while (/\s/.test(text[i] || '')) i++;
        if (text[i] !== '{') return null;
        const e = groupEnd(text, i);
        if (e === -1) return null;
        args.push(text.slice(i + 1, e)); i = e + 1;
    }
    return { opt, args, end: i };
}

const stripComments = (text) => text.split('\n').map(l => l.replace(/(^|[^\\])%.*$/, '$1')).join('\n');

// "[graph label, font=\small]90:{text}" -> { angle, text, font, dist, opts }
function parseLabelSpec(spec) {
    let s = spec.trim(), o = '';
    if (s[0] === '[') { const e = groupEnd(s, 0); if (e === -1) return null; o = s.slice(1, e); s = s.slice(e + 1).trim(); }
    const m = s.match(/^(-?[\d.]+|above|below|left|right|above left|above right|below left|below right)\s*:\s*([\s\S]*)$/);
    const named = { right: 0, 'above right': 45, above: 90, 'above left': 135, left: 180, 'below left': 225, below: 270, 'below right': 315 };
    let angle = 90, text = s;
    if (m) { angle = named[m[1]] !== undefined ? named[m[1]] : parseFloat(m[1]); text = m[2].trim(); }
    if (text[0] === '{' && groupEnd(text, 0) === text.length - 1) text = text.slice(1, -1);
    const res = { angle, text, font: null, dist: 0, opts: '' };
    const extra = [];
    splitOptions(o).forEach(x => {
        let mm;
        if (x === 'graph label') return;
        if ((mm = x.match(/^label distance\s*=\s*(.+)$/))) { res.dist = lengthPt(mm[1], 0); return; }
        if ((mm = x.match(/^font\s*=\s*\\([A-Za-z]+)$/)) && LABEL_SIZES[mm[1]]) { res.font = mm[1]; return; }
        extra.push(x);
    });
    res.opts = extra.join(', ');
    return res;
}

function parsePictureOptions(g, optStr) {
    splitOptions(optStr).forEach(o => {
        let m;
        if ((m = o.match(/^scale\s*=\s*(-?[\d.]+)$/))) g.scale = parseFloat(m[1]);
        else if ((m = o.match(/^xscale\s*=\s*(-?[\d.]+)$/))) g.xscale = parseFloat(m[1]);
        else if ((m = o.match(/^yscale\s*=\s*(-?[\d.]+)$/))) g.yscale = parseFloat(m[1]);
        else if ((m = o.match(/^graph line\/\.style\s*=\s*\{\s*line width\s*=\s*([\d.]+)pt\s*\}$/))) g.lineWidth = parseFloat(m[1]);
        else if ((m = o.match(/^graph vertex\/\.append style\s*=\s*\{([\s\S]*)\}$/))) {
            splitOptions(m[1]).forEach(x => {
                let mm;
                if ((mm = x.match(/^minimum size\s*=\s*(.+)$/))) g.vertexSize = lengthPt(mm[1]);
                else if ((mm = x.match(/^font\s*=\s*\\([A-Za-z]+)$/)) && LABEL_SIZES[mm[1]]) g.vertexFont = mm[1];
            });
        }
        else if ((m = o.match(/^graph dot\/\.append style\s*=\s*\{\s*minimum size\s*=\s*([^}]+)\}$/))) g.dotSize = lengthPt(m[1], D.dotSize);
        else if ((m = o.match(/^graph loop\/\.style\s*=\s*\{[\s\S]*min distance\s*=\s*([\d.]+)cm[\s\S]*\}$/))) g.loopSize = parseFloat(m[1]);
        else if ((m = o.match(/^graph label\/\.style\s*=\s*\{\s*font\s*=\s*\\([A-Za-z]+)\s*\}$/)) && LABEL_SIZES[m[1]]) g.labelSize = m[1];
    });
}

function vertexFromOptions(v, optStr) {
    const extra = [];
    splitOptions(optStr).forEach(o => {
        let m;
        if (o === 'rectangle' || /^shape\s*=\s*rectangle$/.test(o)) v.shape = 'rect';
        else if (o === 'draw=none') v.shape = 'none';
        else if (o === 'graph dot') v.shape = 'dot';
        else if (o === 'graph vertex' || o === 'graph line' || /^shape\s*=\s*circle$/.test(o) || o === 'circle' || /^draw(\s*=\s*black)?$/.test(o) || /^scale\s*=\s*1(\.0*)?$/.test(o)) { /* the default look */ }
        else if ((m = o.match(/^minimum size\s*=\s*(.+)$/)) && lengthPt(m[1]) !== null) v.size = Number(lengthPt(m[1]).toFixed(3));
        else if ((m = o.match(/^font\s*=\s*\\([A-Za-z]+)$/)) && LABEL_SIZES[m[1]]) v.font = m[1];
        else if ((m = o.match(/^label\s*=\s*([\s\S]+)$/))) {
            let spec = m[1].trim();
            if (spec[0] === '{' && groupEnd(spec, 0) === spec.length - 1) spec = spec.slice(1, -1);
            const L = parseLabelSpec(spec);
            if (L) { v.label = L.text; v.labelAngle = L.angle; v.labelFont = L.font; v.labelDist = L.dist; v.labelOpts = L.opts; }
        }
        else extra.push(o);
    });
    v.opts = extra.join(', ');
}

// Options of an edge or leg: the line width becomes a field, the rest stays raw
function lineFromOptions(item, optStr, defaultLw) {
    const extra = [];
    splitOptions(optStr).forEach(o => {
        let m;
        if ((m = o.match(/^line width\s*=\s*([\d.]+)\s*(pt)?$/))) { const w = parseFloat(m[1]); item.lw = Math.abs(w - defaultLw) < 1e-9 ? null : w; }
        else if ((m = o.match(/^min distance\s*=\s*([\d.]+)cm$/)) && 'loopSize' in item) item.loopSize = parseFloat(m[1]);
        else if ((m = o.match(/^looseness\s*=\s*([\d.]+)$/)) && 'looseness' in item) item.looseness = parseFloat(m[1]);
        else if (o === 'graph edge' || o === 'graph leg' || o === 'graph line') { /* the default look */ }
        else extra.push(o);
    });
    item.opts = extra.join(', ');
}

function parseBend(e, spec) {
    splitOptions(spec.replace(/^bend\s+/, '')).forEach((o, i) => {
        let m;
        if ((m = o.match(/^(?:bend\s+)?(left|right)(?:\s*=\s*(-?[\d.]+))?$/))) {
            const a = m[2] !== undefined ? parseFloat(m[2]) : 30;
            e.type = 'bend'; e.bend = m[1] === 'left' ? a : -a;
        } else if ((m = o.match(/^looseness\s*=\s*([\d.]+)$/))) e.looseness = parseFloat(m[1]);
    });
    if (!e.bend) e.type = 'line';
}

/**
 * Reads one tikzpicture. Returns a graph (without a name); lines it does not understand are listed
 * in graph.unreadLines (not saved).
 */
export function parseTikz(text) {
    const g = newGraph('');
    g.scale = 1; // a picture without a scale option has scale 1
    const unread = [];
    const begin = text.match(/\\begin\{tikzpicture\}/);
    let bodyStart = 0;
    if (begin) {
        let i = begin.index + begin[0].length;
        while (/[ \t]/.test(text[i] || '')) i++;
        if (text[i] === '[') {
            const e = groupEnd(text, i);
            if (e !== -1) { parsePictureOptions(g, text.slice(i + 1, e)); i = e + 1; }
        }
        bodyStart = i;
    }
    const endAt = text.indexOf('\\end{tikzpicture}');
    const fullBody = text.slice(bodyStart, endAt === -1 ? text.length : endAt);
    g.annotations = parseAnnotations(fullBody);

    // Fans of legs announce themselves in a comment
    const lines = fullBody.split('\n');
    let pendingLegs = null;
    const pendingLabels = []; // \lb: attached to the nearest edge afterwards
    const vid = (name) => name.trim();

    const handle = (line) => {
        const meta = line.match(/^\s*%\s*graph legs\s+(\{.*\})\s*$/);
        if (meta) {
            try { const m = JSON.parse(meta[1]); pendingLegs = { meta: m, left: m.count || 1, leg: null }; } catch (e) { pendingLegs = null; }
            return;
        }
        if (/^\s*%\s*graph brace/.test(line)) { skipBrace = 2; return; }
        const code = stripComments(line).trim();
        if (!code) return;
        let m;
        if ((m = code.match(/^\\(nd|ed|edb|lp|lgl|lg|lb)(?![A-Za-z])/))) {
            const name = m[1], n = { nd: 3, ed: 2, edb: 3, lp: 3, lg: 3, lgl: 4, lb: 3 }[name];
            const call = readCall(code, m[0].length, n);
            if (!call) { unread.push(code); return; }
            const a = call.args;
            if (name === 'nd') {
                const xy = a[1].split(',').map(parseFloat);
                if (xy.length !== 2 || xy.some(isNaN)) { unread.push(code); return; }
                const v = newVertex(vid(a[0]), xy[0], xy[1], a[2].trim());
                vertexFromOptions(v, call.opt);
                if (v.shape === 'dot') v.text = '';
                g.vertices.push(v);
            } else if (name === 'ed' || name === 'edb') {
                const e = newEdge(vid(a[0]), vid(a[1]));
                e.type = 'line';
                lineFromOptions(e, call.opt, g.lineWidth);
                if (name === 'edb') parseBend(e, a[2]);
                g.edges.push(e);
            } else if (name === 'lp') {
                const e = newEdge(vid(a[0]), vid(a[0]));
                e.in = parseFloat(a[1]); e.out = parseFloat(a[2]);
                if (isNaN(e.in) || isNaN(e.out)) { unread.push(code); return; }
                lineFromOptions(e, call.opt, g.lineWidth);
                g.edges.push(e);
            } else if (name === 'lg' || name === 'lgl') {
                const angle = parseFloat(a[1]), len = parseFloat(a[2]);
                if (isNaN(angle) || isNaN(len)) { unread.push(code); return; }
                if (pendingLegs && pendingLegs.left > 0) {
                    if (!pendingLegs.leg) {
                        const pm = pendingLegs.meta, leg = newLeg(vid(a[0]), Number.isFinite(pm.angle) ? pm.angle : angle, len);
                        leg.count = pm.count || 1; leg.step = Number.isFinite(pm.step) ? pm.step : leg.step;
                        leg.label = typeof pm.label === 'string' ? pm.label : '';
                        leg.labelAngle = pm.labelAngle ?? null;
                        if (Number.isFinite(pm.indexStart)) leg.indexStart = pm.indexStart;
                        leg.labelEnds = !!pm.labelEnds;
                        lineFromOptions(leg, call.opt, g.lineWidth);
                        pendingLegs.leg = leg;
                        g.legs.push(leg);
                    }
                    if (name === 'lgl') {
                        const L = parseLabelSpec(a[3]);
                        if (L) { const leg = pendingLegs.leg; leg.labelFont = L.font; leg.labelDist = L.dist; leg.labelOpts = L.opts; }
                    }
                    if (--pendingLegs.left === 0) pendingLegs = null;
                    return;
                }
                const leg = newLeg(vid(a[0]), angle, len);
                lineFromOptions(leg, call.opt, g.lineWidth);
                if (name === 'lgl') {
                    const L = parseLabelSpec(a[3]);
                    if (L) {
                        leg.label = L.text; leg.labelFont = L.font; leg.labelDist = L.dist; leg.labelOpts = L.opts;
                        // a label in the direction of its leg keeps following the leg
                        const tip = toPt(g, Math.cos(angle * Math.PI / 180), Math.sin(angle * Math.PI / 180));
                        const own = Math.round(norm360(Math.atan2(tip.y, tip.x) * 180 / Math.PI));
                        leg.labelAngle = Math.abs(((L.angle - own + 540) % 360) - 180) < 0.6 ? null : L.angle;
                    }
                }
                g.legs.push(leg);
            } else if (name === 'lb') {
                const xy = a[0].split(',').map(parseFloat), angle = parseFloat(a[1]);
                if (xy.length !== 2 || xy.some(isNaN) || isNaN(angle)) { unread.push(code); return; }
                const L = parseLabelSpec(`[${call.opt}]${angle}:{${a[2]}}`);
                pendingLabels.push({ x: xy[0], y: xy[1], angle, text: a[2], font: L.font, dist: L.dist, opts: L.opts });
            }
            return;
        }
        // Plain TikZ for the same things
        if ((m = code.match(/^\\draw\s*(?:\[([^\]]*)\])?\s*\(([^()]+)\)\s*--\s*\(([^()]+)\)\s*;$/)) && !/[,.]/.test(m[2] + m[3])) {
            const e = newEdge(vid(m[2]), vid(m[3])); e.type = 'line';
            lineFromOptions(e, m[1] || '', g.lineWidth);
            g.edges.push(e); return;
        }
        if ((m = code.match(/^\\draw\s*(?:\[([^\]]*)\])?\s*\(([^()]+)\)\s*to\s*\[([^\]]*)\]\s*\(([^()]+)\)\s*;$/)) && /bend/.test(m[3]) && !/[,.]/.test(m[2] + m[4])) {
            const e = newEdge(vid(m[2]), vid(m[4]));
            lineFromOptions(e, m[1] || '', g.lineWidth);
            parseBend(e, m[3]);
            g.edges.push(e); return;
        }
        if (/^\\(useasboundingbox|clip)\b/.test(code)) {
            const b = code.match(/\(\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*\)\s*rectangle\s*\(\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*\)/);
            if (b) {
                const n = b.slice(1).map(parseFloat);
                g.bbox = { minX: Math.min(n[0], n[2]), minY: Math.min(n[1], n[3]), maxX: Math.max(n[0], n[2]), maxY: Math.max(n[1], n[3]) };
                g.bboxMode = /^\\clip/.test(code) ? 'manual' : (g.bboxMode === 'manual' ? 'manual' : 'auto');
            }
            return;
        }
        if (/^\\tikzset\b/.test(code)) return;
        if (isAnnotationLine(code)) return;
        if (skipBrace > 0 && /^\\(path|node)\b/.test(code)) { skipBrace--; return; }
        unread.push(code);
    };
    let skipBrace = 0;
    // Join lines of a command that was broken over several lines (up to its semicolon or closing brace)
    lines.forEach(line => handle(line));

    // Edges of vertices that do not exist cannot be drawn
    g.edges = g.edges.filter(e => vertexById(g, e.a) && vertexById(g, e.b));
    g.legs = g.legs.filter(l => vertexById(g, l.v));

    // Labels that sit on an edge belong to that edge; the others become free text
    pendingLabels.forEach(L => {
        const p = toPt(g, L.x, L.y);
        let best = null, bd = 0.6; // pt
        g.edges.forEach(e => {
            if (e.label) return;
            const eg = edgeGeom(g, e);
            if (!eg) return;
            const pr = projectOnEdge(eg, p);
            if (pr.dist < bd) { bd = pr.dist; best = { e, t: pr.t, eg }; }
        });
        if (!best) {
            g.annotations.push({ type: 'text', x: L.x, y: L.y, text: L.text, labelSize: L.font });
            return;
        }
        const e = best.e;
        e.label = L.text; e.labelPos = Number(best.t.toFixed(3)); e.labelFont = L.font; e.labelDist = L.dist; e.labelOpts = L.opts;
        if (Math.abs(e.labelPos - 0.5) < 0.004) e.labelPos = 0.5;
        // an angle perpendicular to the edge keeps following the edge
        const q = edgePoint(best.eg, e.labelPos), left = Math.round(norm360(Math.atan2(q.dy, q.dx) * 180 / Math.PI + 90));
        const diff = (x, y) => Math.abs(((x - y + 540) % 360) - 180);
        if (diff(L.angle, left) < 0.6) { e.labelAngle = null; e.labelSide = 1; }
        else if (diff(L.angle, left + 180) < 0.6) { e.labelAngle = null; e.labelSide = -1; }
        else e.labelAngle = L.angle;
    });

    if (unread.length) g.unreadLines = unread;
    return g;
}

const isAnnotationLine = (code) => /^\\node\s*\[\s*graph (text|point)\b/.test(code) || /^\\path\s*\[\s*draw\s*,\s*line width=[\d.]+pt\]/.test(code);

/**
 * All pictures of a library file: [{ name, tikz }]. Understands this editor's exports and files that
 * define \csname graph:NAME\endcsname by hand.
 */
export function splitLibrary(content) {
    const regex = /\\expandafter\\newcommand\\csname graph:(.*?)\\endcsname\[1\]\[\]\{\s*([\s\S]*?\\end\{tikzpicture\})/g;
    const out = [];
    let m;
    while ((m = regex.exec(content)) !== null) {
        out.push({ name: m[1], tikz: m[2].replace(/,\s*#1(?!\d)|#1\s*,|#1(?!\d)/g, '') });
    }
    return out;
}

export function libraryHeader(url = '') {
    let out = `% --- Automatically generated by the Dual Graph Editor ---\n`;
    out += `% Needs \\usepackage{tikz} and \\usetikzlibrary{bbox} in the preamble of your document.\n`;
    if (url) out += `% Permalink: ${url}\n`;
    out += `\n% Helper commands and styles for graphs (safe to load more than once)\n`;
    out += HELPER_PREAMBLE;
    out += `\n% Wrapper command (supports optional TikZ parameters): \\DualGraph[scale=0.5]{name}\n`;
    out += `\\providecommand{\\DualGraph}[2][]{%\n    \\csname graph:#2\\endcsname[#1]%\n}\n\n`;
    return out;
}

export function libraryEntry(g) {
    return `\\expandafter\\newcommand\\csname graph:${g.name}\\endcsname[1][]{%\n${generateTikz(g, '#1')}%\n}\n\n`;
}

export { nextVertexId };
