/**
 * tools/build-stable.mjs
 * Reads the dual graphs of the Stable Curves Visualizer (genus 2 and 3) and writes them as libraries
 * of this editor into examples/.   node tools/build-stable.mjs <genus-2-diagrams.tex> <genus-3-diagrams.tex>
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const here = path.dirname(fileURLToPath(import.meta.url));
const { splitLibrary, parseTikz, libraryHeader, libraryEntry } = await import(path.join(here, '..', 'js', 'tikz-io.js'));

[[process.argv[2], 'stable_genus2_graphs.tex'], [process.argv[3], 'stable_genus3_graphs.tex']].forEach(([src, out]) => {
    const graphs = splitLibrary(fs.readFileSync(src, 'utf8')).map(({ name, tikz }) => {
        const g = parseTikz(tikz);
        if (g.unreadLines) throw new Error(`${name}: cannot read ${g.unreadLines.join(' | ')}`);
        g.name = name;
        return g;
    });
    fs.writeFileSync(path.join(here, '..', 'examples', out), libraryHeader() + graphs.map(libraryEntry).join(''));
    console.log(`${out}: ${graphs.length} graphs`);
});
