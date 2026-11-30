// Real files: the example libraries, the gallery and the links of the README
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parseTikz, generateTikz, splitLibrary } from '../../js/tikz-io.js';
import { compactGraph, normalizeGraph } from '../../js/model.js';
import { ROOT } from '../helpers/server.js';
import { decodePermalink, EXAMPLE_FILES } from '../helpers/files.js';
import { buildGallery, permalink } from '../../tools/examples.js';

const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const graphsOf = (file) => splitLibrary(read(file)).map(({ name, tikz }) => {
    const g = parseTikz(tikz);
    assert.equal(g.unreadLines, undefined, `${file}: ${name} has lines the editor cannot read: ${g.unreadLines}`);
    g.name = name;
    return g;
});
const same = (g) => JSON.stringify(compactGraph(normalizeGraph(JSON.parse(JSON.stringify(g)))));

test('every picture of every example library is read completely and exported unchanged', () => {
    let pictures = 0;
    for (const file of EXAMPLE_FILES) {
        graphsOf(`examples/${file}`).forEach(g => {
            pictures++;
            const once = generateTikz(g);
            assert.equal(generateTikz(parseTikz(once)), once, `${file}: ${g.name} changes on a second import`);
        });
    }
    assert.ok(pictures >= 50, `only ${pictures} pictures found`);
});

test('examples/gallery.tex holds the graphs of tools/examples.js', () => {
    const lib = buildGallery(), file = graphsOf('examples/gallery.tex');
    assert.deepEqual(file.map(same), lib.map(same), 'run "npm run screenshots" to regenerate the gallery');
    assert.ok(read('examples/gallery.tex').includes(`% Permalink: ${permalink(lib)}`));
});

test('the links of the README open the gallery and the example libraries', () => {
    const readme = read('README.md');
    const lib = buildGallery();
    lib.forEach(g => assert.ok(readme.includes(permalink([g])), `README has no up-to-date link for "${g.name}"`));
    assert.ok(readme.includes(permalink(lib)), 'README has no up-to-date link for the whole gallery');
    // "More examples": each link holds exactly the graphs of its .tex file
    const links = [...readme.matchAll(/\[Open in Editor\]\((https:[^)]+)\) \| \[\.tex source\]\((examples\/[^)]+)\)/g)];
    assert.ok(links.length >= 2);
    links.forEach(([, url, file]) => {
        const { l } = decodePermalink(url);
        assert.deepEqual(l.map(g => same({ ...g })), graphsOf(file).map(same), file);
    });
    // Links to the private repository and to localhost do not belong in the README
    assert.ok(!readme.includes('-private'), 'README links to the private repository');
    assert.ok(!/localhost|127\.0\.0\.1/.test(readme.replace(/open `http:\/\/localhost:8000`/, '').replace(/served on port 8765/, '')), 'README links to localhost');
});
