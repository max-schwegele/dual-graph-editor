// The exported TikZ compiles with pdflatex, and the preview agrees with pdfTeX (skipped without LaTeX)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { ROOT } from '../helpers/server.js';
import { EXAMPLE_FILES } from '../helpers/files.js';
import { splitLibrary } from '../../js/tikz-io.js';

function missing(files, programs) {
    try {
        files.forEach(f => { if (!execFileSync('kpsewhich', [f], { stdio: 'pipe' }).toString().trim()) throw new Error(f); });
        programs.forEach(p => execFileSync(p, ['-v'], { stdio: 'ignore' }));
        return false;
    } catch (e) {
        return `needs pdflatex, TikZ with its bbox library, and ${programs.join(', ')}`;
    }
}
const skip = missing(['tikz.sty', 'pgflibrarybbox.code.tex'], ['pdflatex']);
const skipVerify = skip || missing([], ['pdftocairo']);

// Compiles a document that loads the library and shows every picture of it once
function compileLibrary(libraryText) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'graph-latex-'));
    try {
        fs.writeFileSync(path.join(dir, 'library.tex'), libraryText);
        const names = splitLibrary(libraryText).map(p => p.name);
        fs.writeFileSync(path.join(dir, 'doc.tex'), [
            '\\documentclass{article}', '\\usepackage{tikz}', '\\usetikzlibrary{bbox}', '\\input{library.tex}',
            '\\begin{document}', ...names.map(n => `\\DualGraph{${n}}\\par`), '\\end{document}'
        ].join('\n'));
        const run = spawnSync('pdflatex', ['-interaction=nonstopmode', '-halt-on-error', 'doc.tex'], { cwd: dir, encoding: 'utf8' });
        const log = fs.existsSync(path.join(dir, 'doc.log')) ? fs.readFileSync(path.join(dir, 'doc.log'), 'utf8') : run.stdout;
        const errors = log.split('\n').filter(l => l.startsWith('! '));
        return { ok: run.status === 0 && errors.length === 0, errors, pictures: names.length, tail: log.slice(-1500) };
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
}

for (const f of EXAMPLE_FILES) {
    test(`examples/${f} compiles`, { skip }, () => {
        const r = compileLibrary(fs.readFileSync(path.join(ROOT, 'examples', f), 'utf8'));
        assert.ok(r.pictures > 0, 'no pictures');
        assert.ok(r.ok, `${r.errors.join('\n')}\n${r.tail}`);
    });
}

test('the preview puts every line, circle and label where pdfTeX does (tools/verify.mjs)', { skip: skipVerify }, () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'graph-verify-'));
    try {
        const run = spawnSync(process.execPath, [path.join(ROOT, 'tools', 'verify.mjs'), dir], { encoding: 'utf8' });
        assert.equal(run.status, 0, run.stdout.split('\n').filter(l => /DIFF|problem|Largest/.test(l)).join('\n'));
        assert.match(run.stdout, /Everything agrees with pdfTeX/);
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});
