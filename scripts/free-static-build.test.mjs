import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,mkdir,writeFile,readFile,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {splitBuffer,buildSite} from '../free-start/build.mjs';

const shell=['index.html','logic.js','wasm.js','app.js','sw.js','manifest.webmanifest','icon.svg','_headers','voice.html','voice-transfer.js','order.html','order-client.js','order-request.mjs','orders-admin.html','order-admin.js','_routes.json'];
test('FFmpeg static split respects Cloudflare 25MiB single-asset limit',()=>{
 const buffer=Buffer.alloc(33*1024*1024,8);
 const parts=splitBuffer(buffer);
 assert.equal(parts.length,3);
 assert.ok(parts.every(part=>part.length<=16*1024*1024));
 assert.equal(parts.reduce((sum,p)=>sum+p.length,0),buffer.length);
 assert.equal(Buffer.concat(parts).equals(buffer),true);
 assert.throws(()=>splitBuffer(buffer,{chunkSize:26*1024*1024}),/bounds/);
});
test('Cloudflare Pages builder creates a self-contained shell, FFmpeg ESM worker and small WASM pieces',async t=>{
 const root=await mkdtemp(path.join(tmpdir(),'studio-static-builder-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 const source=path.join(root,'source'),target=path.join(root,'dist');
 const packages=path.join(root,'packages');
 await mkdir(source,{recursive:true});
 for(const name of shell)await writeFile(path.join(source,name),'// local static fixture');
 const packagePaths=[
  path.join(packages,'ffmpeg','dist','esm'),
  path.join(packages,'util','dist','esm'),
  path.join(packages,'core','dist','esm')
 ];
 for(const p of packagePaths)await mkdir(p,{recursive:true});
 await writeFile(path.join(packagePaths[0],'index.js'),'export class FFmpeg {}');
 await writeFile(path.join(packagePaths[0],'worker.js'),'// local module worker');
 await writeFile(path.join(packagePaths[1],'index.js'),'export function hello(){}');
 await writeFile(path.join(packagePaths[2],'ffmpeg-core.js'),'// emscripten core');
 const wasm=Buffer.alloc(1_200_000,0x44);
 await writeFile(path.join(packagePaths[2],'ffmpeg-core.wasm'),wasm);
 const result=await buildSite({source,target,packages,chunkBytes:620000,includeVoice:false});
 assert.equal(result.chunks,2);
 assert.equal(result.totalWasmBytes,wasm.length);
 for(const asset of shell)assert.ok((await stat(path.join(target,asset))).size>0);
 assert.ok((await readFile(path.join(target,'vendor','ffmpeg','worker.js'),'utf8')).includes('module worker'));
 const meta=JSON.parse(await readFile(path.join(target,'vendor','core','chunks.json'),'utf8'));
 assert.equal(meta.schema,'golosovaya-free-wasm-chunks-v1');
 assert.equal(meta.chunks.length,2);
 assert.equal(meta.chunks[0].sizeBytes,620000);
 assert.equal(meta.chunks[1].sizeBytes,580000);
 assert.equal(meta.sha256,createHash('sha256').update(wasm).digest('hex'));
 const rebuilt=Buffer.concat(await Promise.all(meta.chunks.map(x=>
  readFile(path.join(target,'vendor','core',x.file)))));
 assert.deepEqual(rebuilt,wasm);
 assert.equal((await stat(path.join(target,'vendor','core','ffmpeg-core.js'))).isFile(),true);
});
test('builder rejects missing npm packages instead of deploying a half-working MP4 button',async t=>{
 const root=await mkdtemp(path.join(tmpdir(),'studio-static-missing-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 await mkdir(path.join(root,'source'),{recursive:true});
 for(const file of shell)await writeFile(path.join(root,'source',file),'fixture');
 await assert.rejects(()=>buildSite({
  source:path.join(root,'source'),
  target:path.join(root,'dist'),
  packages:path.join(root,'missing'),includeVoice:false
 }),/ENOENT/);
});
