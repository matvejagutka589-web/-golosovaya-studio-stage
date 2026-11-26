import assert from 'node:assert/strict';
import {mkdtemp,readdir,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {narrationRequest,renderNarration} from '../motion-narration.mjs';
import {offlineVoiceAvailable} from '../free-stack.mjs';

const request={
 seconds:6,
 segments:[
  {text:'Инженер спросил механика.',voice:'ru+m3'},
  {text:'Механик тут же ответил.',voice:'ru+f3'},
  {text:'Они открыли дверь.',voice:'ru'}
 ]
};

test('narration validates the Studio duration, voice and text contracts',()=>{
 assert.deepEqual(narrationRequest(request),request);
 assert.throws(()=>narrationRequest({...request,seconds:6.02}),/длительность/);
 assert.throws(()=>narrationRequest({...request,segments:[...request.segments,{text:'Привет',voice:'en'}]}),/голос/);
 assert.throws(()=>narrationRequest({...request,segments:request.segments.map(s=>({...s,text:'123'}))}),/40/);
 assert.throws(()=>narrationRequest({...request,segments:request.segments.map(s=>({...s,text:'<p> </p>'}))}),/40/);
});

test('real local synthesis delivers exact-duration PCM and contiguous scene cuts',{skip:!offlineVoiceAvailable()},async()=>{
 const directory=await mkdtemp(path.join(os.tmpdir(),'motion-narration-test-'));
 try{
  const {wav,timeline}=await renderNarration(narrationRequest(request),directory);
  assert.equal(wav.length,44+6*22050*2);
  assert.equal(wav.readUInt32LE(24),22050);
  assert.equal(timeline[0].start,0);
  assert.equal(timeline.at(-1).cut,6);
  for(const [i,cue] of timeline.entries()){
   assert.equal(cue.start,timeline[i-1]?.cut??0);
   assert.ok(cue.end>cue.start&&cue.cut>=cue.end);
   const start=Math.round(cue.start*22050),end=Math.round(cue.end*22050);
   assert.ok(wav.subarray(44+start*2,44+end*2).some(byte=>byte!==0));
  }
  assert.deepEqual(await readdir(directory),[]);
 }finally{await rm(directory,{recursive:true,force:true});}
});
