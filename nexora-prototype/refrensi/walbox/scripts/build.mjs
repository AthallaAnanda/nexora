import { cp, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const site = fileURLToPath(new URL('../site/', import.meta.url));
const output = fileURLToPath(new URL('../dist/', import.meta.url));

await rm(output, { recursive: true, force: true });
await cp(site, output, { recursive: true });
console.log('Built the Walbox preview in dist/.');
