// Create one dashboard-deployable source file using the exact reviewed validator.
// Emits source only; no variables or credentials are read or embedded.
import {readFileSync} from 'node:fs';
const read=(path)=>readFileSync(new URL(path,import.meta.url),'utf8');
const validator=read('../../../lib/domain/guestSubmission.ts');
const handler=read('./handler.mjs');
const entry=read('./index.ts').replace(/^import .*;\n/gm,'');
process.stdout.write(`${handler}\n${validator}\n${entry}`);
