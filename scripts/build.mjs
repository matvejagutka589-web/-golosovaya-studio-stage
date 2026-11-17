import { cp, mkdir, rename, rm } from 'node:fs/promises';
await rm('dist', { recursive: true, force: true });
await mkdir('dist/server', { recursive: true });
await mkdir('dist/.openai', { recursive: true });
await cp('web', 'dist/client', { recursive: true });
await rename('dist/client/index.html','dist/client/studio-shell.asset');
await rename('dist/client/expressive-worker.js','dist/client/expressive-thread.asset');
await cp('worker/index.js', 'dist/server/index.js');
await cp('.openai/hosting.json', 'dist/.openai/hosting.json');
