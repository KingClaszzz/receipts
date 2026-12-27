// Compiles circuit/ with the Noir compiler for Node. Writes the circuit (src/core/circuit.json) and the key its proofs
// are checked with (src/core/key.json). Both are committed, so making and checking use the same circuit.
import path from 'node:path';
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { UltraHonkBackend } from '@aztec-foundation/bb.js';
import { close, library } from '../src/core/verify.ts';

const { compile, createFileManager } = await import('@noir-lang/noir_wasm');
const paths = createRequire(import.meta.url)('node:path'), before = { ...paths };
let dir = path.resolve('circuit');
if (process.platform === 'win32') {
  // The compiler joins paths with both separators on Windows and then cannot find its own files. Give it POSIX paths:
  // a path without a drive letter still opens on the current drive.
  dir = dir.slice(2).replaceAll('\\', '/');
  Object.assign(paths, path.posix);
}
const quiet = () => {};
const result = await compile(createFileManager(dir), undefined, quiet, quiet);
Object.assign(paths, before);
if (!('program' in result)) throw new Error('The circuit did not compile.');
for (const w of result.warnings ?? []) console.warn(w.message ?? w);
// The compiler notes where the source lay on this machine. Keep only the part inside the repository.
for (const f of Object.values(result.program.file_map)) f.path = f.path.replace(`${dir}/`, 'circuit/');
writeFileSync('src/core/circuit.json', JSON.stringify(result.program));
console.log(`src/core/circuit.json written, compiler ${result.program.noir_version}`);

const key = await new UltraHonkBackend(result.program.bytecode, await library(new Uint8Array(readFileSync('public/zk/g1.dat')))).getVerificationKey({ verifierTarget: 'evm' });
writeFileSync('src/core/key.json', JSON.stringify('0x' + Buffer.from(key).toString('hex')) + '\n');
console.log(`src/core/key.json written, ${key.length} bytes`);
await close();
