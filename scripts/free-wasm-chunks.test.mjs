import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash,webcrypto} from 'node:crypto';
import {runInNewContext} from 'node:vm';

const code=await readFile(new URL('../free-start/wasm.js',import.meta.url),'utf8');
const window={},location={href:'https://studio.example.test/',origin:'https://studio.example.test'};
runInNewContext(code,{window,globalThis:{},URL,Uint8Array,location,crypto:webcrypto});
const api=window.__studioFreeWasm;
const first=Buffer.alloc(600000,0x03),second=Buffer.alloc(600000,0x07);
const bytes=Buffer.concat([first,second]);
const manifest=()=>({
 schema:'golosovaya-free-wasm-chunks-v1',
 package:'@ffmpeg/core@0.12.10',
 sha256:createHash('sha256').update(bytes).digest('hex'),
 sizeBytes:bytes.length,
 chunks:[
  {file:'part-01.wasmchunk',sizeBytes:first.length},
  {file:'part-02.wasmchunk',sizeBytes:second.length}
 ]
});
test('static split-WASM metadata is verified and bounded by the free hosting asset limit',()=>{
 assert.equal(api.validateManifest(manifest()),true);
 for(const changed of [
  {sizeBytes:bytes.length+10},{sha256:'x'.repeat(64)},
  {schema:'invalid'},{package:'untrusted'},
  {chunks:[{file:'../secrets',sizeBytes:bytes.length}]},
  {chunks:[{file:'part-01.wasmchunk',sizeBytes:16*1024*1024+1},
   {file:'part-02.wasmchunk',sizeBytes:16*1024*1024}]}
 ])assert.throws(()=>api.validateManifest({...manifest(),...changed}));
});
test('rebuild original FFmpeg WASM bytes and verify SHA-256 before executing any WebAssembly',async()=>{
 const calls=[],assembled=await api.assemble(manifest(),async name=>{
  calls.push(name);
  return name==='part-01.wasmchunk'?first:second;
 },{cryptoImpl:webcrypto,onProgress:p=>assert.ok(p>0&&p<=1)});
 assert.equal(assembled.length,bytes.length);
 assert.equal(Buffer.compare(Buffer.from(assembled),bytes),0);
 assert.deepEqual(calls,['part-01.wasmchunk','part-02.wasmchunk']);
});
test('tampered and truncated WASM downloads fail closed',async()=>{
 await assert.rejects(()=>api.assemble(manifest(),async name=>
  name==='part-01.wasmchunk'?Buffer.alloc(first.length,0):second,
  {cryptoImpl:webcrypto}),/Хеш/);
 await assert.rejects(()=>api.assemble(manifest(),async name=>
  name==='part-01.wasmchunk'?first.subarray(1):second,
  {cryptoImpl:webcrypto}),/не полностью/);
});
test('first-party loader fetches only approved core filenames, never uploads customer files',async()=>{
 const fetched=[];
 const fetcher=async u=>{
  fetched.push(String(u));
  const name=new URL(u).pathname.split('/').pop();
  return name==='chunks.json'?{ok:true,json:async()=>manifest()}:
   {ok:true,arrayBuffer:async()=>{
    const data=name==='part-01.wasmchunk'?first:second;
    return data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength);
   }};
 };
 const output=await api.loadLocalWasm({
  baseURL:'https://studio.example.test/vendor/core/',
  fetcher,cryptoImpl:webcrypto
 });
 assert.equal(output.length,bytes.length);
 assert.equal(fetched.length,3);
 assert.ok(fetched.every(x=>x.startsWith('https://studio.example.test/vendor/core/')));
 assert.match(fetched[0],/chunks\.json$/);
 await assert.rejects(()=>api.loadLocalWasm({
  baseURL:'https://evil.example/wasm/',fetcher,cryptoImpl:webcrypto
 }),/этого же сайта/);
});
test('first-party static loader contains no paid AI API, GPU calls or CDN URLs',()=>{
 assert.doesNotMatch(code,/api\.openai|api\.stripe|gpu\.runpod|cdn\.jsdelivr\.net|unpkg\.com/);
 assert.doesNotMatch(code,/fetch\s*\([^)]*\/api\//);
});
