/**
 * Reading the editor's own file formats in the tests: permalinks and the example libraries.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { ROOT } from './server.js';

// The data behind a permalink of the editor
export function decodePermalink(url) {
    let b64 = url.split('#p=')[1].replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    return JSON.parse(zlib.inflateRawSync(Buffer.from(b64, 'base64')).toString());
}

export const EXAMPLE_FILES = fs.readdirSync(path.join(ROOT, 'examples')).filter(f => f.endsWith('.tex')).sort();
