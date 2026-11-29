import {verifyExternalCatalog} from './verify-external-catalog.mjs';
import {buildExternalMotionCandidates} from './build-external-motion.mjs';
import {buildImportedAnton} from './anton-import-wardrobe.mjs';
import { cp, mkdir, rename, rm, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { assembleLargeAssets } from './assemble-large-assets.mjs';
import {build} from 'esbuild';
await verifyExternalCatalog();
await rm('dist', { recursive: true, force: true });
await mkdir('dist/server', { recursive: true });
await mkdir('dist/.openai', { recursive: true });
await cp('web', 'dist/client', { recursive: true });
// Reassemble payload-limited resources once at build time; browsers receive normal static files.
await assembleLargeAssets();
await buildImportedAnton();
await buildExternalMotionCandidates();
await build({entryPoints:['video-editor-src/motion-assets-entry.js'],bundle:true,format:'esm',platform:'browser',target:'es2022',minify:true,outfile:'dist/client/video-editor/motion-assets.bundle.js'});
await build({entryPoints:['video-editor-src/gemini-human-v2-entry.mjs'],bundle:true,format:'esm',platform:'browser',target:'es2022',minify:true,external:['node:fs/promises'],outfile:'dist/client/video-editor/gemini-human-v2.bundle.js'});
await rename('dist/client/index.html','dist/client/studio-shell.asset');
await rename('dist/client/video-editor/index.html','dist/client/video-editor/motion-shell.asset');
await rename('dist/client/expressive-worker.js','dist/client/expressive-thread.asset');
await rename('dist/client/synth.js','dist/client/fast-thread.asset');
await rename('dist/client/export-mp3.js','dist/client/encoder-thread.asset');
await rename('dist/client/dsp-worker.js','dist/client/dsp-thread.asset');
await cp('worker', 'dist/server', { recursive: true });
await cp('.openai/hosting.json', 'dist/.openai/hosting.json');

// One content-addressed entry prevents old cached modules mixing with new exports.
const app=await build({entryPoints:['web/studio.js'],bundle:true,format:'esm',platform:'browser',target:'es2022',external:['./engine/*'],write:false});
const code=app.outputFiles[0].contents;
const name='studio-app.'+createHash('sha256').update(code).digest('hex').slice(0,12)+'.js';
await writeFile('dist/client/'+name,code);
const sw=(await readFile('web/sw.js','utf8')).replaceAll('__APP_VERSION__',name).replaceAll('__APP_ASSET__',name);await writeFile('dist/client/pwa-thread.asset',sw);await writeFile('dist/client/sw.js',sw);
const shell=await readFile('dist/client/studio-shell.asset','utf8');
await writeFile('dist/client/studio-shell.asset',shell.replace('src="./studio.js"','src="./'+name+'"'));
await build({entryPoints:['worker/index.js'],bundle:true,format:'esm',platform:'browser',target:'es2022',outfile:'dist/server/index.js'});


