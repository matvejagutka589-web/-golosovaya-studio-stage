import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {
 buildVoiceMasterFilter,voiceMasterMode,voiceModeDescription,
 VOICE_MASTER_MODES,DEFAULT_VOICE_MASTER_MODE
} from '../voice-master.mjs';
function ffmpeg(args,timeout=45000){
 const result=spawnSync('ffmpeg',['-hide_banner','-nostdin','-loglevel','error','-y',...args],{timeout,maxBuffer:3000000});
 assert.equal(result.status,0,result.stderr?.toString().slice(-600));
 return result;
}
function probe(file){
 const p=spawnSync('ffprobe',['-v','error','-show_entries','format=duration','-of','default=noprint_wrappers=1:nokey=1',file],{timeout:12000});
 assert.equal(p.status,0,p.stderr?.toString());
 return Number(p.stdout.toString().trim());
}
function volume(file){
 const r=spawnSync('ffmpeg',['-hide_banner','-nostats','-loglevel','info','-i',file,'-af','volumedetect','-f','null','-'],{timeout:20000,maxBuffer:250000});
 assert.equal(r.status,0,r.stderr?.toString());
 const str=r.stderr.toString();
 return {
  mean:Number(/mean_volume:\s*(-?\d+(?:\.\d+)?) dB/.exec(str)?.[1]),
  peak:Number(/max_volume:\s*(-?\d+(?:\.\d+)?) dB/.exec(str)?.[1])
 };
}
test('voice presets do not allow arbitrary FFmpeg arguments',()=>{
 assert.deepEqual(VOICE_MASTER_MODES,['balanced','gentle','off']);
 assert.equal(DEFAULT_VOICE_MASTER_MODE,'balanced');
 assert.equal(voiceMasterMode('off'),'off');
 assert.equal(voiceMasterMode('balanced'),'balanced');
 assert.equal(voiceMasterMode('loudnorm,asetrate=9999'),'balanced');
 assert.ok(voiceModeDescription('gentle').includes('без шумоподавления'));
 assert.throws(()=>buildVoiceMasterFilter({duration:800}),/длительность/);
 assert.throws(()=>buildVoiceMasterFilter({duration:NaN}),/длительность/);
 const defaultFilter=buildVoiceMasterFilter({duration:20});
 assert.ok(defaultFilter.includes('afftdn=nr=6:nf=-52'));
 assert.ok(defaultFilter.includes('loudnorm=I=-16:TP=-2:LRA=9:dual_mono=true'));
 assert.ok(defaultFilter.includes('alimiter=limit=0.94:level=false'));
 assert.ok(defaultFilter.includes('aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo'));
 assert.ok(!buildVoiceMasterFilter({mode:'off',duration:20}).includes('aformat='));
 const gentle=buildVoiceMasterFilter({mode:'gentle',duration:20});
 assert.ok(!gentle.includes('afftdn'));
 const off=buildVoiceMasterFilter({mode:'off',duration:20});
 assert.ok(!off.includes('loudnorm'));
 assert.ok(!off.includes('afftdn'));
 assert.ok(off.includes('atrim=duration=20.000'));
});
test('actual FFmpeg processing raises quiet voice, avoids clipping and preserves timing',async()=>{
 const folder=await mkdtemp(path.join(os.tmpdir(),'studio-voice-test-'));
 try{
  const original=path.join(folder,'original.wav'),clean=path.join(folder,'balanced.wav');
  const gentle=path.join(folder,'gentle.wav'),off=path.join(folder,'off.wav');
  ffmpeg(['-f','lavfi','-i','sine=frequency=320:sample_rate=48000:duration=3.2',
   '-af','volume=0.055','-ac','1','-ar','48000','-c:a','pcm_s16le',original]);
  const run=(mode,out)=>ffmpeg(['-i',original,'-af',buildVoiceMasterFilter({mode,duration:3.2}),
   '-ar','48000','-ac','1','-c:a','pcm_s16le',out]);
  run('balanced',clean);run('gentle',gentle);run('off',off);
  // Render the actual complex filtergraph form; a simple -af test misses
  // channel-layout negotiation regressions in the production concat pipeline.
  const complex=path.join(folder,'complex.m4a');
  ffmpeg(['-i',original,'-filter_complex',
   '[0:a]'+buildVoiceMasterFilter({mode:'balanced',duration:3.2})+'[voice];[voice]anull[aout]',
   '-map','[aout]','-c:a','aac','-b:a','160k',complex]);
  assert.ok(Math.abs(probe(complex)-3.2)<.07,'Complex audio graph drifted');
  for(const file of [clean,gentle,off]){
   assert.ok(Math.abs(probe(file)-probe(original))<.075,'Voice audio timing shifted');
  }
  const source=volume(original),mastered=volume(clean),normal=volume(gentle),originalMode=volume(off);
  assert.ok(mastered.mean>source.mean+7,JSON.stringify({source,mastered}));
  assert.ok(normal.mean>source.mean+7,JSON.stringify({source,normal}));
  assert.ok(mastered.peak< -0.6,JSON.stringify(mastered));
  assert.ok(normal.peak< -0.6,JSON.stringify(normal));
  assert.ok(Math.abs(originalMode.mean-source.mean)<1.1,JSON.stringify({source,originalMode}));
  assert.ok(mastered.mean> -40,'Default noise reduction removed the test voice');
 }finally{await rm(folder,{force:true,recursive:true});}
});

test('optional 280 ms closing tail is silent padding, not stretched speech',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'studio-tail-'));
 try{
  const original=path.join(dir,'original.wav'),padded=path.join(dir,'padded.wav');
  ffmpeg(['-f','lavfi','-i','sine=frequency=320:sample_rate=48000:duration=2.0',
   '-ac','1','-c:a','pcm_s16le',original]);
  const filter=buildVoiceMasterFilter({mode:'off',duration:2.28,tailSeconds:.28});
  assert.match(filter,/apad=pad_dur=0\.280/);
  assert.throws(()=>buildVoiceMasterFilter({duration:2,tailSeconds:.9}),/пауз/);
  ffmpeg(['-i',original,'-af',filter,'-ac','1','-c:a','pcm_s16le',padded]);
  assert.ok(Math.abs(probe(padded)-2.28)<.05,'Audio must include complete 280 ms finish hold');
 }finally{await rm(dir,{recursive:true,force:true});}
});
