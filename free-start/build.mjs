// Build free, static Cloudflare Pages assets with zero runtime API keys.
// FFmpeg core (~31 MiB) is split into 16 MiB static chunks because each
// Cloudflare Pages asset must be <=25 MiB. Browser reassembles on demand.
// No media is sent to this build; only public open-source JS/WASM is packed.
import {fileURLToPath} from 'node:url';
import {join,dirname} from 'node:path';
import {mkdir,cp,rm,readFile,writeFile,stat,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';

const base=dirname(fileURLToPath(import.meta.url));
const dest=join(base,'dist');
const root=join(base,'node_modules','@ffmpeg');
const CHUNK_BYTES=16*1024*1024,ASSET_LIMIT=25*1024*1024;
const shell=['index.html','logic.js','wasm.js','app.js','sw.js','manifest.webmanifest','icon.svg','_headers','voice.html','voice-transfer.js','order.html','order-client.js','order-request.mjs','orders-admin.html','order-admin.js','_routes.json'];
const ensure=async p=>{
 const item=await stat(p);
 if(!item.isFile())throw Error('Missing file: '+p);
 return item;
};
export function splitBuffer(buffer,{chunkSize=CHUNK_BYTES}={}){
 if(!(buffer instanceof Uint8Array)||buffer.length<10||
  !Number.isSafeInteger(chunkSize)||chunkSize<8||chunkSize>ASSET_LIMIT)
  throw Error('Invalid FFmpeg WASM chunk bounds.');
 const files=[];
 for(let at=0;at<buffer.length;at+=chunkSize){
  const end=Math.min(buffer.length,at+chunkSize);
  files.push(buffer.subarray(at,end));
 }
 return files;
}
export async function buildSite({
 source=base,target=dest,packages=root,chunkBytes=CHUNK_BYTES,includeVoice=true
}={}){
 if(target===source||source===packages)throw Error('Refusing to overwrite source.');
 await rm(target,{recursive:true,force:true});
 await mkdir(target,{recursive:true});
 for(const f of shell){
  await ensure(join(source,f));
  await cp(join(source,f),join(target,f));
 }
 const ffmpeg=join(packages,'ffmpeg','dist','esm');
 const util=join(packages,'util','dist','esm');
 // The FFmpeg module Worker uses dynamic import(); it requires the ESM
 // core factory. UMD may exist but fails with 'failed to import ffmpeg-core.js'.
 const core=join(packages,'core','dist','esm');
 await Promise.all([
  ensure(join(ffmpeg,'index.js')),
  ensure(join(ffmpeg,'worker.js')),
  ensure(join(util,'index.js')),
  ensure(join(core,'ffmpeg-core.js')),
  ensure(join(core,'ffmpeg-core.wasm'))
 ]);
 await mkdir(join(target,'vendor'),{recursive:true});
 await cp(ffmpeg,join(target,'vendor','ffmpeg'),{recursive:true});
 await cp(util,join(target,'vendor','util'),{recursive:true});
 await mkdir(join(target,'vendor','core'),{recursive:true});
 await cp(join(core,'ffmpeg-core.js'),join(target,'vendor','core','ffmpeg-core.js'));
 if(includeVoice){
 // Browser-native Russian Piper TTS (experiment): no GPU, server, or paid API.
 // Runtime libraries are self-hosted; only the open voice model is downloaded
 // from Hugging Face by the visitor on first use.
 const {build}=await import('esbuild');
 await build({
  entryPoints:[join(source,'tts-client-entry.js')],
  outfile:join(target,'tts-client.js'),
  bundle:true,platform:'browser',format:'esm',target:['es2022'],minify:true,
  logLevel:'warning',
  plugins:[{
   name:'inert-node-only-piper-builtins',
   setup(ctx){
    // Emscripten's generated Piper glue includes Node-specific require('fs')
    // and require('path') branches unreachable in a browser. Replace these
    // references with inert shims instead of emitting unresolved bare imports.
    ctx.onResolve({filter:/^(?:node:)?(?:fs|path)$/},args=>({
     path:args.path,namespace:'browser-node-inert'
    }));
    ctx.onLoad({filter:/.*/,namespace:'browser-node-inert'},()=>({
     contents:'export default {};',loader:'js'
    }));
   }
  }]
 });
 const voiceRoot=join(source,'node_modules');
 const ortBase=join(voiceRoot,'onnxruntime-web','dist');
 const piperBase=join(voiceRoot,'@diffusionstudio','piper-wasm','build');
 await mkdir(join(target,'vendor','onnx'),{recursive:true});
 await mkdir(join(target,'vendor','piper'),{recursive:true});
 const ortWasm=(await readdir(ortBase)).filter(x=>x.endsWith('.wasm'));
 if(!ortWasm.length)throw Error('Missing onnxruntime-web WASM files.');
 for(const f of ortWasm){
  const src=join(ortBase,f);await ensure(src);
  if((await stat(src)).size>ASSET_LIMIT)throw Error('ONNX WASM exceeds Pages file limit: '+f);
  await cp(src,join(target,'vendor','onnx',f));
 }
 for(const f of ['piper_phonemize.wasm','piper_phonemize.data']){
  const src=join(piperBase,f);await ensure(src);
  if((await stat(src)).size>ASSET_LIMIT)throw Error('Piper WASM exceeds Pages file limit: '+f);
  await cp(src,join(target,'vendor','piper',f));
 }
 if((await stat(join(target,'tts-client.js'))).size>ASSET_LIMIT)throw Error('TTS JavaScript is too large for Pages.');
 }
 const wasm=await readFile(join(core,'ffmpeg-core.wasm'));
 if(wasm.length>70*1024*1024)throw Error('Unexpectedly huge FFmpeg WASM package.');
 const parts=splitBuffer(wasm,{chunkSize:chunkBytes});
 for(const [i,part] of parts.entries()){
  const filename='part-'+String(i+1).padStart(2,'0')+'.wasmchunk';
  await writeFile(join(target,'vendor','core',filename),part);
 }
 const metadata={
  schema:'golosovaya-free-wasm-chunks-v1',
  package:'@ffmpeg/core@0.12.10',
  sha256:createHash('sha256').update(wasm).digest('hex'),
  sizeBytes:wasm.length,
  chunks:parts.map((part,i)=>({
   file:'part-'+String(i+1).padStart(2,'0')+'.wasmchunk',sizeBytes:part.length
  }))
 };
 await writeFile(join(target,'vendor','core','chunks.json'),JSON.stringify(metadata,null,2)+'\n');
 for(const artifact of [join(target,'vendor','ffmpeg','index.js'),
  join(target,'vendor','ffmpeg','worker.js'),
  join(target,'vendor','util','index.js'),
  join(target,'vendor','core','ffmpeg-core.js')]){
  if((await stat(artifact)).size>ASSET_LIMIT)
   throw Error('Cloudflare Pages per-file cap exceeded: '+artifact);
 }
 if(parts.some(p=>p.length>ASSET_LIMIT))throw Error('WASM chunk exceeds Cloudflare asset limit.');
 return {output:target,chunks:parts.length,totalWasmBytes:wasm.length,metadata};
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
 try{
  const result=await buildSite();
  console.log('Free Studio static site built:',result.output,
   'WASM pieces:',result.chunks,
   'FFmpeg bytes:',result.totalWasmBytes);
 }catch(error){
  console.error('Static build failed:',error?.message||error);
  process.exitCode=1;
 }
}
