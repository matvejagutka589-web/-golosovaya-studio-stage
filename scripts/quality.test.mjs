import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {parseAudioMetrics,parseBlackEvents,evaluateQuality,inspectRenderedVideo} from '../quality.mjs';

const passProbe={format:{duration:'5.000'},streams:[
 {codec_type:'video',codec_name:'h264',width:720,height:1280,avg_frame_rate:'30/1'},
 {codec_type:'audio',codec_name:'aac'}
]};
const audio={audibleRatio:.88,meanDb:-19,peakDb:-2.3,speechEnd:4.8,speechStart:.13};
const baseline=()=>({
 probe:passProbe,expectedDuration:5,outputAudio:audio,
 voiceAudio:{...audio,speechEnd:4.9},
 blackEvents:[],captions:{cues:9,words:30,coverage:.85}
});
test('clean finished MP4 receives a verifiable pass',()=>{
 const quality=evaluateQuality(baseline());
 assert.equal(quality.status,'PASS');
 assert.equal(quality.critical.length,0);
 assert.ok(quality.checks.some(c=>c.key==='duration'&&c.status==='PASS'));
 assert.equal(quality.metrics.fps,30);
});
test('missing audio, invalid dimensions, and wrong duration are critical',()=>{
 const broken=baseline();
 broken.probe={format:{duration:'3.000'},streams:[{codec_type:'video',width:640,height:480,avg_frame_rate:'30/1'}]};
 const result=evaluateQuality(broken);
 assert.equal(result.status,'FAIL');
 assert.ok(result.critical.some(t=>t.includes('звуковая')));
 assert.ok(result.critical.some(t=>t.includes('Длина MP4')));
 const dimensions=baseline();
 dimensions.probe={format:{duration:'5.000'},streams:[
  {codec_type:'video',codec_name:'h264',width:640,height:480,avg_frame_rate:'30/1'},
  {codec_type:'audio',codec_name:'aac'}]};
 assert.ok(evaluateQuality(dimensions).critical.some(t=>t.includes('размер')));
});
test('long black screen is warning, completely black movie is rejected',()=>{
 const warning=baseline();
 warning.blackEvents=[{start:.3,end:2.2,duration:1.9}];
 const partial=evaluateQuality(warning);
 assert.equal(partial.status,'WARN');
 assert.ok(partial.warnings.some(t=>t.includes('чёрный')));
 const failed=baseline();
 failed.blackEvents=[{start:0,end:4.85,duration:4.85}];
 assert.equal(evaluateQuality(failed).status,'FAIL');
});
test('near silent voice or missing end of source speech is rejected',()=>{
 const muted=baseline();muted.outputAudio={...audio,meanDb:-70,audibleRatio:.01,speechEnd:.1};
 assert.equal(evaluateQuality(muted).status,'FAIL');
 const clipped=baseline();clipped.outputAudio={...audio,speechEnd:3.7};
 assert.equal(evaluateQuality(clipped).status,'FAIL');
});
test('raw audio logs detect silence without inventing volume values',()=>{
 const sample='[silencedetect] silence_start: 0\n[silencedetect] silence_end: 1.000 | silence_duration: 1\n'+
 '[silencedetect] silence_start: 2.500\n[silencedetect] silence_end: 3.5 | silence_duration: 1\n'+
 '[Parsed_volumedetect_1] mean_volume: -24.0 dB\n[Parsed_volumedetect_1] max_volume: -1.2 dB';
 const signal=parseAudioMetrics(sample,5);
 assert.equal(signal.speechStart,1);
 assert.equal(signal.speechEnd,5);
 assert.equal(signal.audibleRatio,.6);
 assert.equal(signal.peakDb,-1.2);
 assert.equal(parseAudioMetrics('silence_start: 0\nmean_volume: -inf dB\nmax_volume: -inf dB',5).audibleRatio,0);
});
test('black detection retains long intervals and ignores duplicated black_start',()=>{
 const event='[blackdetect @ 0x1] black_start:0 black_end:1.5 black_duration:1.5';
 const data=parseBlackEvents(event,3);
 assert.equal(data.length,1);
 assert.equal(data[0].duration,1.5);
 assert.deepEqual(parseBlackEvents('',3),[]);
});
test('bad SRT stops release of output even with intact video and audio',()=>{
 const values=baseline();values.captions={error:'Bad subtitle time'};
 assert.equal(evaluateQuality(values).status,'FAIL');
});
test('real ffmpeg output is decoded and inspected without external AI',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'golosovaya-qc-'));
 const output=path.join(dir,'test.mp4'),voice=path.join(dir,'voice.wav');
 try{
  const wave=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-y',
   '-f','lavfi','-i','sine=frequency=300:sample_rate=48000:duration=2.8',
   '-c:a','pcm_s16le',voice],{timeout:25000});
  assert.equal(wave.status,0,wave.stderr?.toString());
  const video=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-y',
   '-f','lavfi','-i','testsrc2=size=720x1280:rate=30:duration=2.8',
   '-i',voice,'-c:v','libx264','-preset','ultrafast','-crf','31',
   '-pix_fmt','yuv420p','-c:a','aac','-b:a','160k','-t','2.8',
   '-movflags','+faststart',output],{timeout:50000});
  assert.equal(video.status,0,video.stderr?.toString());
  const srt=path.join(dir,'subs.srt');
  await writeFile(srt,'1\n00:00:00,100 --> 00:00:02,650\nПроверка готового видео\n');
  const report=await inspectRenderedVideo({file:output,voiceFile:voice,expectedDuration:2.8,subtitleFile:srt});
  assert.notEqual(report.status,'FAIL',JSON.stringify(report));
  assert.equal(report.metrics.fps,30);
  assert.equal(report.metrics.captions,1);
  assert.ok(report.checks.some(x=>x.key==='sound'&&x.status==='PASS'));
  assert.ok(report.checks.some(x=>x.key==='picture'&&x.status==='PASS'));
 }finally{await rm(dir,{recursive:true,force:true});}
});

test('complete original narration plus a 280ms ending hold is not falsely flagged as clipped',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'golosovaya-qc-tail-'));
 const voice=path.join(dir,'voice.wav'),video=path.join(dir,'tail.mp4');
 try{
  const a=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','lavfi','-i',
   'sine=frequency=300:sample_rate=48000:duration=2','-c:a','pcm_s16le',voice],{timeout:25000});
  assert.equal(a.status,0,a.stderr?.toString());
  const b=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-y',
   '-f','lavfi','-i','testsrc2=size=720x1280:rate=30:duration=2.28','-i',voice,
   '-filter_complex','[1:a]apad=pad_dur=0.28,atrim=duration=2.28[a]',
   '-map','0:v:0','-map','[a]','-c:v','libx264','-preset','ultrafast','-crf','32',
   '-pix_fmt','yuv420p','-c:a','aac','-b:a','128k','-t','2.28',video],{timeout:45000});
  assert.equal(b.status,0,b.stderr?.toString());
  const report=await inspectRenderedVideo({file:video,voiceFile:voice,expectedDuration:2.28});
  assert.equal(report.status,'PASS',JSON.stringify(report));
  assert.ok(!report.warnings.some(x=>x.includes('вплотную к концу')),
    'A 280 ms quiet hold must not be treated as continuing speech');
 }finally{await rm(dir,{recursive:true,force:true});}
});
