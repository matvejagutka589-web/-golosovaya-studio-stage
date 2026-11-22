import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const content=await readFile(new URL('../free-start/logic.js',import.meta.url),'utf8');
const runtime={window:{}};runInNewContext(content,runtime);
const core=runtime.window.__studioFreeBrowserCore;

function pixels(w,h,painter){
 const out=new Uint8ClampedArray(w*h*4);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const [r,g,b]=painter(x,y),o=(y*w+x)*4;
  out[o]=r;out[o+1]=g;out[o+2]=b;out[o+3]=255;
 }
 return out;
}
const W=96,H=96;
test('offline analyzer identifies exposure and missing contrast warnings',()=>{
 const dark=core.analyzeFramePixels(pixels(W,H,()=>[13,16,22]),W,H);
 assert.ok(dark.warnings.some(v=>v.includes('тёмная')));
 assert.ok(dark.warnings.some(v=>v.includes('контраст')));
 assert.ok(dark.darkFraction>.9);
 const white=core.analyzeFramePixels(pixels(W,H,()=>[253,252,250]),W,H);
 assert.ok(white.warnings.some(v=>v.includes('светлых')));
 assert.ok(white.brightFraction>.9);
 const detailed=core.analyzeFramePixels(pixels(W,H,(x,y)=>
  (x+y)%2?[245,180,130]:[11,38,63]),W,H);
 assert.ok(detailed.contrast>35);
 assert.ok(detailed.detail>12);
 assert.equal(detailed.hash.length,16);
});
test('perceptual near-duplicate guard requires similar layout AND similar average color',()=>{
 const block=pixels(W,H,(x,y)=>x<48?[16,42,61]:y<50?[186,204,210]:[225,221,188]);
 const exact=core.analyzeFramePixels(block,W,H);
 assert.equal(core.framesLookDuplicated(exact,exact),true);
 const tinted=core.analyzeFramePixels(pixels(W,H,(x,y)=>
  x<48?[19,46,64]:y<50?[188,200,207]:[226,216,188]),W,H);
 assert.equal(core.framesLookDuplicated(exact,tinted),true);
 const unrelated=core.analyzeFramePixels(pixels(W,H,(x,y)=>x<48?[241,18,15]:[10,230,34]),W,H);
 assert.equal(core.framesLookDuplicated(exact,unrelated),false);
 assert.equal(core.framesLookDuplicated(null,tinted),false);
});
test('analyzer rejects malformed pixel buffers and oversized arrays',()=>{
 assert.throws(()=>core.analyzeFramePixels(new Uint8ClampedArray(3),96,96),/пиксели/);
 assert.throws(()=>core.analyzeFramePixels(new Uint8ClampedArray(256*300*4),256,300),/пиксели/);
 assert.throws(()=>core.analyzeFramePixels([],0,0),/пиксели/);
});
test('input photo QC stays on-device, nonblocking and integrates export reporting',async()=>{
 const app=await readFile(new URL('../free-start/app.js',import.meta.url),'utf8');
 const html=await readFile(new URL('../free-start/index.html',import.meta.url),'utf8');
 for(const id of ['audit-scenes','audit-clear','audit-report','audit-results']){
  assert.ok(html.includes('id="'+id+'"'),'missing visual QA control #'+id);
 }
 assert.match(app,/async function auditScenes\(\)/);
 assert.match(app,/createImageBitmap\(file,\{resizeWidth:96,resizeHeight:96/);
 assert.match(app,/core\.analyzeFramePixels\(pixels\.data,96,96\)/);
 assert.match(app,/core\.framesLookDuplicated\(item\.result,prev\.result\)/);
 assert.match(app,/showAuditResults\(\)/);
 assert.match(app,/sceneAudit=new WeakMap\(\)/);
 assert.match(app,/qualityAudit\.warnings\.push/);
 assert.doesNotMatch(app,/\bfetch\s*\(\s*['"]\/api\//);
});
