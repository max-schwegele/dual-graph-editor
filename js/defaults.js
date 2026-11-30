/**
 * defaults.js
 * Start-up settings. The picture defaults reproduce the dual graphs of the Stable Curves Visualizer:
 * scale 0.8, lines of 0.8pt, round vertices that are as large as their text needs, loops of 1.5cm.
 */
export const DEFAULTS = {
    tool: 'vertex',               // a fresh page is empty, so start with the tool that adds vertices
    snap: true, snapStep: 0.5,    // grid for vertices; hold Ctrl to place or drag freely
    angleStep: 15,                // degrees, for bends, loops and legs; hold Ctrl for free angles
    bboxPad: 0,
    // Visible region of a fresh canvas, in cm on paper
    // (the left part is covered by the library sidebar, hence the extra room on the left)
    view: { minX: -6, minY: -3.5, maxX: 7, maxY: 3.5 },
    picture: {
        scale: 0.8, xscale: 1, yscale: 1,
        lineWidth: 0.8,           // pt: outline of vertices, edges, loops and legs
        loopSize: 1.5,            // cm: TikZ "min distance" of a loop
        vertexSize: null,         // pt: minimum diameter of a vertex; null = as large as its text needs
        vertexFont: 'normalsize', // text inside vertices
        labelSize: 'normalsize',  // labels of vertices, edges and legs, and free text
        dotSize: 4,               // pt: diameter of vertices drawn as dots
        legLength: 0.6,           // length of new legs, in picture units
        bboxMode: 'off',          // off = TikZ's own (tight) box, auto, max or manual
        bbox: null
    }
};
