/**
 * geometry.js
 * The canvas: an SVG whose user unit is 1/50 cm on paper, with y pointing down.
 * The picture itself is computed in pt on paper (see tikzgeom.js) and mapped here.
 */
import { PT_PER_CM } from './labels.js';

export const SCALE = 50;                       // SVG units per cm on paper
export const PX_PER_PT = SCALE / PT_PER_CM;    // SVG units per TeX point

export const toScreen = (p) => ({ x: p.x * PX_PER_PT, y: -p.y * PX_PER_PT });
export const fromScreen = (s) => ({ x: s.x / PX_PER_PT, y: -s.y / PX_PER_PT });

// A finger is much less precise than a mouse pointer
export const IS_COARSE = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

/** Size of one on-screen pixel for handles and hit areas, in SVG units. */
export function screenUnit(vbWidth) {
    const width = (typeof document !== 'undefined' && document.getElementById('workspace')?.clientWidth) || 850;
    return vbWidth / Math.min(850, width) * (IS_COARSE ? 1.4 : 1);
}

export function snapValue(v, step) {
    if (!(step > 0)) return v;
    return Number((Math.round(v / step) * step).toFixed(6));
}
