import { readdir, readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';

const LIMIT_KB = 350;
const dir = new URL('../dist/assets/', import.meta.url);
const files = (await readdir(dir)).filter((f) => f.endsWith('.js'));
if (files.length === 0) throw new Error('No JS files in dist/assets');

let total = 0;
for (const file of files) total += gzipSync(await readFile(new URL(file, dir))).length;

const kb = total / 1024;
console.log(`JS gzip total ${kb.toFixed(1)} KB / limit ${LIMIT_KB} KB`);
if (kb > LIMIT_KB) process.exitCode = 1;
