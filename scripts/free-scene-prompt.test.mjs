import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const source=await readFile(new URL('../free-scene-prompt.js',import.meta.url),'utf8');
function engine(){
 const window={};
 runInNewContext(source,{window});
 return window.__studioScenePrompt;
}
test('local scene prompts use shot action, archive clue and different composition without network',()=>{
 const x=engine();
 const scene={
  shot:'A worried railway employee opens the doors to an empty station corridor',
  archiveQuery:'old rail station platform',
  prompt:'Unrelated huge novel with a lot of text'};
 const a=x.compose({scene,index:0,style:'cinematic'});
 const b=x.compose({scene,index:1,style:'cinematic'});
 assert.match(a,/employee opens the doors/);
 assert.match(a,/old rail station platform/);
 assert.match(a,/close-up/);
 assert.match(b,/Medium composition/);
 assert.notEqual(a,b);
 assert.ok(a.length<=376);
 assert.ok(b.length<=376);
});
test('short prompts prefer scene description, not long narration or fabricated facts',()=>{
 const x=engine();
 const scene={
  shot:'Portrait',
  prompt:'One determined worker opens a wooden door in a dim corridor',
  narration:'Здесь очень много слов, имён и утверждений, которые мы не должны превращать в фото без проверки'};
 const output=x.compose({scene,topic:'Railway archive',index:2});
 assert.match(output,/determined worker/);
 assert.ok(!output.includes('утверждений'));
 assert.match(output,/Wide establishing shot/);
});
test('dates, 9:16 tokens and HTML are omitted from small-model prompt',()=>{
 const x=engine();
 const result=x.compose({scene:{shot:'Documentary interior of a warehouse in 1978, 9:16 <b>vertical</b> camera shot'},index:0});
 assert.ok(!result.includes('1978'));
 assert.ok(!result.includes('9:16'));
 assert.ok(!result.includes('<b>'));
 assert.match(result,/warehouse/);
});
test('style presets remain visually distinct and unsupported styles fall back',()=>{
 const x=engine();
 const scene={shot:'A detective observes a shadow beneath the door'};
 const realistic=x.compose({scene,index:0,style:'realistic'});
 const anime=x.compose({scene,index:0,style:'anime'});
 const defaultStyle=x.compose({scene,index:0,style:'someUnknownStyle'});
 assert.match(realistic,/photorealistic/);
 assert.match(anime,/anime/);
 assert.match(defaultStyle,/cinematic natural-light/);
});
test('invalid input rejects rather than manufacturing a silently empty frame',()=>{
 const x=engine();
 assert.throws(()=>x.compose({scene:null}),/сцена/i);
 assert.throws(()=>x.compose({scene:{},index:12}),/номер сцены/i);
});
