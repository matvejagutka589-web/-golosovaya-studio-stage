import { cp, mkdir, rename, rm } from 'node:fs/promises';
await rm('dist', { recursive: true, force: true });
await mkdir('dist/server', { recursive: true });
await mkdir('dist/.openai', { recursive: true });
await cp('web', 'dist/client', { recursive: true });
await rename('dist/client/index.html','dist/client/studio-shell.asset');
await rename('dist/client/expressive-worker.js','dist/client/expressive-thread.asset');
await rename('dist/client/synth.js','dist/client/fast-thread.asset');
await rename('dist/client/export-mp3.js','dist/client/encoder-thread.asset');
await cp('worker', 'dist/server', { recursive: true });
await cp('.openai/hosting.json', 'dist/.openai/hosting.json');

import {build} from 'esbuild';
await build({entryPoints:['worker/index.js'],bundle:true,format:'esm',platform:'browser',target:'es2022',outfile:'dist/server/index.js'});
