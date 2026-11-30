// The data model and the operations of the tools: ids, fans of legs and edges, loops, selections
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGraph, newVertex, newLeg, nextVertexId, legAngles, freeDirection, compactGraph, normalizeGraph, deleteVertex } from '../../js/model.js';
import { addEdge, removeEdge, extract, insert, moveSelection, mirrorAtX, mirrorAtY, rotateSelection, alignSelection, distributeSelection, removeSelection } from '../../js/ops.js';
import { substituteIndex, hasIndexPlaceholder, splitOptions } from '../../js/labels.js';
import { buildGallery } from '../../tools/examples.js';

function graphWith(vertices) {
    const g = newGraph('t');
    vertices.forEach(([id, x, y, text = '0']) => g.vertices.push(newVertex(id, x, y, text)));
    return g;
}
const bends = (g) => g.edges.map(e => (e.type === 'bend' ? e.bend : 0));

test('vertex ids run A, B, ..., Z, AA, AB and skip taken ones', () => {
    const g = newGraph('t');
    const ids = [];
    for (let i = 0; i < 28; i++) { const id = nextVertexId(g); ids.push(id); g.vertices.push(newVertex(id, i, 0)); }
    assert.deepEqual(ids.slice(0, 3), ['A', 'B', 'C']);
    assert.deepEqual(ids.slice(25), ['Z', 'AA', 'AB']);
    deleteVertex(g, 'B');
    assert.equal(nextVertexId(g), 'B');
    assert.equal(nextVertexId(g, ['B']), 'AC');
});

test('a fan of legs is centred on its direction', () => {
    assert.deepEqual(legAngles({ angle: 90, count: 3, step: 20 }), [70, 90, 110]);
    assert.deepEqual(legAngles({ angle: 0, count: 2, step: -40 }), [20, -20]);
    assert.deepEqual(legAngles({ angle: 45, count: 1, step: 20 }), [45]);
});

test('parallel edges fan out as in the Stable Curves Visualizer, and close up again', () => {
    const g = graphWith([['A', 0, 0], ['B', 2, 0]]);
    addEdge(g, 'A', 'B');
    assert.deepEqual(bends(g), [0]);
    addEdge(g, 'A', 'B');
    assert.deepEqual(bends(g), [30, -30]);
    addEdge(g, 'B', 'A'); // the other way round counts the same
    assert.deepEqual(bends(g).map((b, i) => b * (g.edges[i].a === 'A' ? 1 : -1)).sort((x, y) => y - x), [30, 0, -30]);
    removeEdge(g, 1);
    assert.deepEqual(bends(g).map((b, i) => b * (g.edges[i].a === 'A' ? 1 : -1)).sort((x, y) => y - x), [30, -30]);
});

test('an edge bent by hand stays as it is when another one is added', () => {
    const g = graphWith([['A', 0, 0], ['B', 2, 0]]);
    addEdge(g, 'A', 'B');
    Object.assign(g.edges[0], { type: 'bend', bend: 70 });
    addEdge(g, 'A', 'B');
    assert.equal(g.edges[0].bend, 70);
});

test('a new loop or leg goes into the widest free gap', () => {
    const g = graphWith([['A', 0, 0], ['B', 2, 0], ['C', -2, 0]]);
    addEdge(g, 'A', 'B'); addEdge(g, 'A', 'C'); // edges to the right and to the left
    assert.equal(freeDirection(g, 'A', 90), 90); // two equal gaps: the preferred one
    g.legs.push(newLeg('A', 90, 1));
    assert.equal(freeDirection(g, 'A', 90), 270);
    const i = addEdge(g, 'A', 'A');
    const mid = (g.edges[i].in + g.edges[i].out) / 2;
    assert.equal(((mid % 360) + 360) % 360, 270);
});

test('a compact graph (as in permalinks) becomes the full graph again', () => {
    for (const g of buildGallery()) {
        const back = normalizeGraph(JSON.parse(JSON.stringify(compactGraph(g))));
        assert.deepEqual(back, normalizeGraph(JSON.parse(JSON.stringify(g))), g.name);
        assert.ok(JSON.stringify(compactGraph(g)).length < JSON.stringify(g).length / 2, 'compact means short');
    }
});

test('copies get fresh ids and bring their edges, loops and legs along', () => {
    const g = graphWith([['A', 0, 0], ['B', 2, 0], ['C', 4, 0]]);
    addEdge(g, 'A', 'B'); addEdge(g, 'B', 'C'); addEdge(g, 'A', 'A');
    g.legs.push(newLeg('A', 270, 1));
    const { ids } = insert(g, extract(g, ['A', 'B']), 0, -3);
    assert.deepEqual(ids, ['D', 'E']);
    assert.ok(g.edges.some(e => e.a === 'D' && e.b === 'E'));
    assert.ok(g.edges.some(e => e.a === 'D' && e.b === 'D'));
    assert.ok(!g.edges.some(e => (e.a === 'E' && e.b === 'C') || (e.b === 'E' && e.a === 'C')), 'edges to vertices outside the copy stay behind');
    assert.ok(g.legs.some(l => l.v === 'D'));
    assert.deepEqual([g.vertices[3].y, g.vertices[4].y], [-3, -3]);
    removeSelection(g, ['D', 'E']);
    assert.equal(g.vertices.length, 3); assert.equal(g.edges.length, 3); assert.equal(g.legs.length, 1);
});

test('moving, mirroring and rotating turn everything attached to the vertices', () => {
    const g = graphWith([['A', 1, 0], ['B', 3, 0]]);
    addEdge(g, 'A', 'B'); addEdge(g, 'A', 'B');
    g.legs.push({ ...newLeg('A', 150, 1), count: 2, step: 20 });
    moveSelection(g, ['A', 'B'], [], 1, 0.5);
    assert.deepEqual(g.vertices.map(v => [v.x, v.y]), [[2, 0.5], [4, 0.5]]);

    mirrorAtX(g, ['A', 'B'], [], 3);
    assert.deepEqual(g.vertices.map(v => [v.x, v.y]), [[4, 0.5], [2, 0.5]]);
    assert.equal(g.legs[0].angle, 30);
    assert.equal(g.legs[0].step, -20); // the fan keeps its order on paper
    assert.deepEqual(bends(g), [-30, 30]);

    mirrorAtY(g, ['A', 'B'], [], 0.5);
    assert.equal(g.legs[0].angle, 330);

    rotateSelection(g, ['A', 'B'], [], 90, 3, 0.5);
    assert.deepEqual(g.vertices.map(v => [v.x, v.y]), [[3, 1.5], [3, -0.5]]);
    assert.equal(g.legs[0].angle, 60);
});

test('align and space evenly', () => {
    const g = graphWith([['A', 0, 0.2], ['B', 1, -0.4], ['C', 5, 0.5]]);
    alignSelection(g, ['A', 'B', 'C'], 'y');
    assert.deepEqual(g.vertices.map(v => v.y), [0.1, 0.1, 0.1]);
    distributeSelection(g, ['A', 'B', 'C'], 'x');
    assert.deepEqual(g.vertices.map(v => v.x), [0, 2.5, 5]);
});

test('the running number of a label, and options split at top-level commas', () => {
    assert.equal(substituteIndex('$p_#$', 3), '$p_3$');
    assert.equal(substituteIndex('$p_#$', 12), '$p_{12}$');
    assert.equal(substituteIndex('$\\#p_#$', 2), '$\\#p_2$');
    assert.ok(hasIndexPlaceholder('$p_{i,#}$'));
    assert.ok(!hasIndexPlaceholder('$\\#$'));
    assert.deepEqual(splitOptions('dashed, red, label={[red]90:{$a,b$}}'), ['dashed', 'red', 'label={[red]90:{$a,b$}}']);
});
