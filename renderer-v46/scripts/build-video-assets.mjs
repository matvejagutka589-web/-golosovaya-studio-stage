import {build} from 'esbuild';

await build({
 entryPoints:['video-editor-src/motion-assets-entry.js'],
 bundle:true,
 format:'esm',
 platform:'browser',
 target:'es2022',
 minify:true,
 outfile:'web/video-editor/motion-assets.bundle.js'
});
