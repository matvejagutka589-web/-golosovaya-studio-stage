import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {MUSIC_MOODS,validateMusicSettings,renderProceduralMusic,MUSIC_SAMPLE_RATE} from '../free-music.mjs';

test('four original instrumental moods have strict limits and no provider configuration',()=>{
 assert.deepEqual(MUSIC_MOODS,['tension','epic','ambient','lofi']);
 assert.throws(()=>validateMusicSettings({mood:'remote'}),/настроение/);
 assert.throws(()=>validateMusicSettings({duration:66}),/Длительность/);
 assert.throws(()=>validateMusicSettings({duration:1}),/Длительность/);
 assert.throws(()=>validateMusicSettings({seed:-1}),/варианта/);
 assert.deepEqual(validateMusicSettings({mood:'ambient',duration:30,seed:7}),
  {mood:'ambient',duration:30,seed:7});
});
test('CPU composer produces playable non-silent original 16-bit stereo WAV and distinct moods',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'studio-music-'));
 try{
  const a=path.join(dir,'tension.wav'),b=path.join(dir,'ambient.wav');
  const first=await renderProceduralMusic({outputPath:a,mood:'tension',duration:12,seed:8});
  const second=await renderProceduralMusic({outputPath:b,mood:'ambient',duration:12,seed:8});
  assert.equal(first.externalAIRequests,0);
  assert.equal(first.requiresApiKey,false);
  assert.equal(first.sampleRate,MUSIC_SAMPLE_RATE);
  assert.equal(first.channels,2);
  assert.equal(first.duration,12);
  const pcm=await readFile(a),ambient=await readFile(b);
  assert.equal(pcm.toString('ascii',0,4),'RIFF');
  assert.equal(pcm.toString('ascii',8,16),'WAVEfmt ');
  assert.equal(pcm.toString('ascii',36,40),'data');
  assert.equal(pcm.readUInt16LE(20),1);
  assert.equal(pcm.readUInt16LE(22),2);
  assert.equal(pcm.readUInt32LE(24),MUSIC_SAMPLE_RATE);
  assert.equal(pcm.length,44+12*MUSIC_SAMPLE_RATE*4);
  assert.equal((await stat(b)).size,pcm.length);
  // Quiet fade-in, audible body, and a quiet tail.
  const peakFirst=Math.abs(pcm.readInt16LE(44));
  const peakMiddle=Math.abs(pcm.readInt16LE(44+MUSIC_SAMPLE_RATE*6*4));
  assert.ok(peakFirst<100,'Track must fade in');
  assert.ok(peakMiddle>80,'Track must be audible');
  assert.notDeepEqual(pcm.subarray(500000,500200),ambient.subarray(500000,500200));
  assert.ok(ambient.length<6*1024*1024);
 }finally{await rm(dir,{recursive:true,force:true});}
});
test('output path rejects traversal/relative paths and no existing track is overwritten',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'studio-music-safe-'));
 try{
  await assert.rejects(renderProceduralMusic({outputPath:'../../music.wav'}),/путь/);
  const file=path.join(dir,'track.wav');
  await renderProceduralMusic({outputPath:file,duration:12});
  await assert.rejects(renderProceduralMusic({outputPath:file,duration:12}),/EEXIST/);
  assert.ok((await stat(file)).size>300000);
 }finally{await rm(dir,{recursive:true,force:true});}
});
