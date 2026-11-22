import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {buildMusicMixFilter,musicDuckingMode,DEFAULT_MUSIC_DUCKING} from '../audio-mix.mjs';

const run=(args,maxBuffer=4*1024*1024)=>{
 const r=spawnSync('ffmpeg',['-hide_banner','-nostdin','-loglevel','error','-y',...args],{timeout:55000,maxBuffer});
 assert.equal(r.status,0,r.stderr?.toString().slice(-750));
 return r.stdout;
};
test('ducking mode and user-supplied values cannot inject arbitrary FFmpeg filters',()=>{
 assert.equal(DEFAULT_MUSIC_DUCKING,'auto');
 assert.equal(musicDuckingMode('off'),'off');
 assert.equal(musicDuckingMode('garbage,volume=100'),'auto');
 assert.ok(buildMusicMixFilter({musicIndex:1,duration:8,musicVolume:.16}).includes('sidechaincompress='));
 assert.ok(!buildMusicMixFilter({musicIndex:1,duration:8,musicVolume:.16,duckingMode:'off'}).includes('sidechaincompress='));
 for(const param of [{musicIndex:-1,duration:5,musicVolume:.1},{musicIndex:1,duration:99,musicVolume:.1},{musicIndex:1,duration:5,musicVolume:20}]){
  assert.throws(()=>buildMusicMixFilter(param));
 }
});
const amplitude=(data,begin,end,frequency=950,rate=48000)=>{
 const a=Math.floor(begin*rate),b=Math.floor(end*rate),count=b-a;
 let s=0,c=0;
 for(let i=a;i<b;i++){
  const value=data.readFloatLE(4*i),phase=2*Math.PI*frequency*i/rate;
  s+=value*Math.sin(phase);c+=value*Math.cos(phase);
 }
 return 2*Math.hypot(s,c)/count;
};
test('sidechain preserves music in gaps while reducing it underneath narration',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'golosovaya-sidechain-'));
 try{
  const voice=path.join(dir,'voice.wav'),music=path.join(dir,'music.wav');
  run(['-f','lavfi','-i','sine=frequency=300:sample_rate=48000:duration=5',
   '-af',"volume='if(between(t,1,2.1),0.75,0)':eval=frame",
   '-c:a','pcm_s16le',voice]);
  run(['-f','lavfi','-i','sine=frequency=950:sample_rate=48000:duration=5','-c:a','pcm_s16le',music]);
  const mixed={};
  for(const mode of ['auto','off']){
   const out=path.join(dir,'mix-'+mode+'.wav');
   const filter='[0:a]aresample=48000,atrim=duration=5,asetpts=PTS-STARTPTS[voice];'
    +buildMusicMixFilter({musicIndex:1,duration:5,musicVolume:.30,duckingMode:mode});
   run(['-i',voice,'-i',music,'-filter_complex',filter,'-map','[aout]',
    '-c:a','pcm_s16le',out]);
   const pcm=run(['-i',out,'-ar','48000','-ac','1','-f','f32le','pipe:1'],5*48000*4+2048);
   assert.equal(pcm.length,5*48000*4,'Audio output must preserve exact 5 s');
   mixed[mode]={speech:amplitude(pcm,1.5,1.8),gap:amplitude(pcm,3.2,3.5)};
  }
  assert.ok(mixed.auto.speech<mixed.auto.gap*.65,'Automatic mode did not duck: '+JSON.stringify(mixed));
  assert.ok(mixed.auto.gap>mixed.off.gap*.85,'Music did not recover after speech: '+JSON.stringify(mixed));
  assert.ok(mixed.off.speech>mixed.off.gap*.9,'Off mode unexpectedly ducks: '+JSON.stringify(mixed));
  assert.ok(mixed.auto.speech<mixed.off.speech*.7,'Auto music not sufficiently quieter than fixed music: '+JSON.stringify(mixed));
 }finally{await rm(dir,{recursive:true,force:true});}
});
