/**
 * state.js
 * What is on the canvas right now, and its undo history.
 */
import { newGraph } from './model.js';

export const state = {
    graph: newGraph(),
    // The element being edited: { kind: 'vertex' | 'edge' | 'leg' | 'annot', index } or null
    active: null,
    // Select tool: ids of vertices, indices of annotations
    selection: [],
    selectionAnn: [],
    selectRect: null,        // { x0, y0, x1, y1 } in picture units while a selection box is dragged
    preview: null,           // rubber band of a new edge or leg: { from: {x, y}, to: {x, y} } in pt

    // Viewport
    vbX: 0, vbY: 0, vbWidth: 850, vbHeight: 500,

    // Interaction
    isPanning: false, startPanX: 0, startPanY: 0,
    mode: 'vertex',
    drag: null,

    // History
    historyStates: [],
    historyIndex: -1,
    isHistoryMutating: false
};

export function saveState() {
    if (state.isHistoryMutating) return;
    const str = JSON.stringify(state.graph);
    if (state.historyIndex < state.historyStates.length - 1) state.historyStates = state.historyStates.slice(0, state.historyIndex + 1);
    if (state.historyStates.length > 0 && state.historyStates[state.historyStates.length - 1] === str) return;
    state.historyStates.push(str);
    state.historyIndex++;
}

function restore(str, done) {
    state.isHistoryMutating = true;
    state.graph = JSON.parse(str);
    state.active = null; state.selection = []; state.selectionAnn = []; state.drag = null; state.preview = null;
    if (done) done();
    state.isHistoryMutating = false;
}

export function undo(done) {
    if (state.historyIndex > 0) { state.historyIndex--; restore(state.historyStates[state.historyIndex], done); }
}

export function redo(done) {
    if (state.historyIndex < state.historyStates.length - 1) { state.historyIndex++; restore(state.historyStates[state.historyIndex], done); }
}

export function resetHistory(history = null) {
    state.historyStates = history ? history.states : [];
    state.historyIndex = history ? history.index : -1;
}
