import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
const code=await readFile(new URL('../free-start/logic.js',import.meta.url),'utf8');
const global={window:{}};runInNewContext(code,global);
const core=global.window.__studioFreeBrowserCore;
function file(video,audio){
 const buffer=new Uint8Array(4096);const view=new DataView(buffer.buffer);
 const code=(i,s)=>{for(let k=0;k<4;k++)buffer[i+k]=s.charCodeAt(k);};
 code(4,'ftyp');
 for(const [index,codec] of [video,audio].entries()){
  const p=index===0?96:460;
  view.setUint32(p-4,80,false);code(p,'stsd');
  view.setUint32(p+8,1,false);view.setUint32(p+12,56,false);code(p+16,codec);
 }
 return buffer;
}
test('real Chromium MP4 VP9/Opus is NOT a standard client delivery format',()=>{
 const d=core.mp4CodecSummary(file('vp09','Opus'));
 assert.equal(d.video,'vp9');assert.equal(d.audio,'opus');assert.equal(d.standard,false);
});
test('standard H264/AAC codec metadata allows delivery',()=>{
 const d=core.mp4CodecSummary(file('avc1','mp4a'));
 assert.equal(d.video,'h264');assert.equal(d.audio,'aac');assert.equal(d.standard,true);
});
test('unknown codecs fail closed (container extension is not enough)',()=>{
 assert.equal(core.mp4CodecSummary(new Uint8Array(20)).standard,false);
 assert.equal(core.mp4CodecSummary(file('vp09','mp4a')).standard,false);
 assert.equal(core.mp4CodecSummary(file('avc1','Opus')).standard,false);
});
test('browser always validates codec and permits transcoding nonstandard MP4',async()=>{
 const app=await readFile(new URL('../free-start/app.js',import.meta.url),'utf8');
 assert.match(app,/core\.mp4CodecSummary\(/);
 assert.match(app,/outputReady=type==='video\/mp4'&&codec\.standard/);
 assert.match(app,/\$\('convert'\)\.hidden=Boolean\(codec\?\.standard\)/);
 assert.match(app,/inputName=core\.extension\(outputMime\)==='mp4'\?'input\.mp4':'input\.webm'/);
 assert.match(app,/if\(!verified\.standard\)/);
 assert.match(app,/H\.264\/AAC/);
 assert.match(app,/const targetFps=\$\('fps'\)\.value==='30'\?'30':'24'/);
});
