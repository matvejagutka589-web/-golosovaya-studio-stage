import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewClipSources} from '../editorial-media.mjs';
const photo=(title)=>({source:'commons',sourceTitle:'File:'+title});
test('two schematic archive sources create an honest visual-quality warning',()=>{
 const r=reviewClipSources([
  photo('Yuri Gagarin portrait.jpg'),photo('Vostok rocket drawing.png'),
  photo('Vostok cutaway seating.jpg'),photo('Yuri Gagarin launch.jpg'),
  {source:'uploaded',format:'mp4'},photo('Gagarin landing photo.jpg')
 ]);
 assert.equal(r.diagramCount,2);
 assert.deepEqual(r.diagramSceneNumbers,[2,3]);
 assert.equal(r.warnings.length,2);
 assert.ok(r.warnings.some(x=>x.includes('первых трёх сценах')));
 assert.equal(r.verifiedAesthetically,false);
 assert.equal(r.verifiedHistorically,false);
});
test('reusing the same archive photo is flagged but user original clips are not treated as duplicates',()=>{
 const r=reviewClipSources([photo('Yuri Gagarin.jpg'),
  {source:'uploaded',format:'mp4',sourceTitle:'File:Yuri Gagarin.jpg'},
  photo('Yuri_Gagarin.jpg'),photo('Different Yuri Gagarin.jpg')]);
 assert.deepEqual(r.duplicateSceneNumbers,[3]);
 assert.ok(r.warnings.some(x=>x.includes('Повторяются')));
});
test('authentic diverse photo set has no metadata warnings but does not claim verification',()=>{
 const r=reviewClipSources([photo('A.jpg'),photo('B.jpg'),photo('C.jpg'),photo('D.jpg')]);
 assert.deepEqual(r.warnings,[]);
 assert.equal(r.verifiedHistorically,false);
 assert.throws(()=>reviewClipSources(Array.from({length:31},()=>({}))),/up to 30/);
});

test('offline original art is explicitly identified as illustration, not fabricated archive',()=>{
 const r=reviewClipSources([
  {source:'original-illustration',illustrationKind:'capsule'},
  {source:'original-illustration',illustrationKind:'parachute'},
  {source:'uploaded',format:'mp4'}
 ]);
 assert.equal(r.originalArtCount,2);
 assert.deepEqual(r.originalArtSceneNumbers,[1,2]);
 assert.ok(r.warnings.some(x=>x.includes('не являются историческими')));
 assert.equal(r.verifiedHistorically,false);
});
