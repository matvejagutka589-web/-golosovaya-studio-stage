"""Experimental automatic timing transport. Applied only in preview packaging; production unchanged."""
from pathlib import Path
import subprocess
root=Path.cwd()
if not (root/'vendor/ara-pilot/pilot/environments-v13/catalog.json').exists():raise SystemExit(0)
def patch(path,pairs):
 s=path.read_text()
 for a,b in pairs:
  if s.count(a)!=1:raise SystemExit('V42 automatic timing anchor mismatch: '+a[:150])
  s=s.replace(a,b,1)
 path.write_text(s)
patch(root/"worker/edge-read-aloud.js",[
 ("export async function readAloud(ssml,signal,{alternate=false}={}) {","import {parseEdgeMetadata} from '../web/video-editor/word-timing.mjs';\nexport async function readAloud(ssml,signal,{alternate=false,wordTiming=false}={}) {"),
 ("const chunks=[];\n    let size=0;","const chunks=[],words=[];let metadataOverflow=false;\n    let size=0;"),
 ("else resolve(new Blob(chunks,{type:'audio/mpeg'}));","else {const audio=new Blob(chunks,{type:'audio/mpeg'});resolve(wordTiming?{audio,words:metadataOverflow?[]:words}:audio);}"),
 ("if(lastPath==='turn.end')cleanup();","if(wordTiming&&lastPath==='audio.metadata'&&!metadataOverflow){words.push(...parseEdgeMetadata(data));if(words.length>1000){words.length=0;metadataOverflow=true;}}\n          if(lastPath==='turn.end')cleanup();"),
 ("sentenceBoundaryEnabled:'true',wordBoundaryEnabled:'false'","sentenceBoundaryEnabled:wordTiming?'false':'true',wordBoundaryEnabled:wordTiming?'true':'false'")
])
patch(root/"worker/index.js",[
 ("async function synthesizeEdge(text,voice,pitch,rate,signal) {","async function synthesizeEdge(text,voice,pitch,rate,signal,wordTiming=false) {"),
 ("{alternate:attempt.alternate}","{alternate:attempt.alternate,wordTiming}"),
 ("provider='azure',pitch='+0Hz',rate='+0%'}=JSON.parse","provider='azure',pitch='+0Hz',rate='+0%',wordTiming=false}=JSON.parse"),
 ("const audio=await synthesizeEdge(clean,voice,cleanPitch,rate,signal);\n      return new Response(audio,{headers:{","const result=await synthesizeEdge(clean,voice,cleanPitch,rate,signal,wordTiming===true);const audio=result.audio||result;const encoded=result.words?.length?encodeURIComponent(JSON.stringify(result.words)):'';\n      return new Response(audio,{headers:{...(encoded&&encoded.length<=6500?{'X-Speech-Words':encoded}:{}),")
])
patch(root/"web/cloud-clone.js",[
 ("import {makeWav} from './wav.js';","import {makeWav} from './wav.js';\nimport {validateCues} from './video-editor/word-timing.mjs';"),
 ("const payload=JSON.stringify({text,region:config.region,voice:speaker,provider,pitch,rate});","const payload=JSON.stringify({text,region:config.region,voice:speaker,provider,pitch,rate,...(provider==='edge-free'&&!demo?{wordTiming:true}:{})});"),
 ("if(model && model!==speaker)throw new Error('Нейродвижок вернул другую модель. Повтори озвучку.');\n    return decodeAudio(await bytesLimited(response,16*1024*1024),24000);","if(model && model!==speaker)throw new Error('Нейродвижок вернул другую модель. Повтори озвучку.');\n    const wave=await decodeAudio(await bytesLimited(response,16*1024*1024),24000);try{const header=response.headers.get('X-Speech-Words');if(header&&header.length<=6500){const words=validateCues(JSON.parse(decodeURIComponent(header)),wave.length/24000,text,true);if(words)wave.providerWords=words;}}catch{}return wave;")
])
patch(root/"web/studio.js",[
 ("import {makeWav} from './wav.js';","import {makeWav} from './wav.js';\nimport {rememberWords,collectTrackTiming,validateCues} from './video-editor/word-timing.mjs';"),
 ("const chunks=[],cues=[];let cursor=0;","const chunks=[],cues=[],providerWords=[];let cursor=0,completeWords=true;"),
 ("cues.push({start:cursor/24000,end:(cursor+samples.length)/24000,text:part.text});","cues.push({start:cursor/24000,end:(cursor+samples.length)/24000,text:part.text});const w=!profile&&!part.style&&samples.length===wave.length&&Math.abs(options.speed-1)<=.001&&validateCues(wave.providerWords,wave.length/24000,part.text,true);if(w)providerWords.push(...w.map(c=>({...c,start:c.start+cursor/24000,end:c.end+cursor/24000})));else completeWords=false;"),
 ("return {rate:24000,samples:concatPcm(chunks),cues,fallback:false};","const samples=concatPcm(chunks);if(completeWords)rememberWords(samples,providerWords,cues.map(c=>c.text).join(' '));return {rate:24000,samples,cues,fallback:false};"),
 ("return {rate,samples};\n}\n\nfunction toggleMastering","return {rate,samples,timing:collectTrackTiming(take,rate,fragmentGap)};\n}\n\nfunction toggleMastering"),
 ("renderedAudio = audio;\n    fileUrl","if(raw.timing&&audio.rate===raw.rate&&audio.samples.length===raw.samples.length){audio={...audio,timing:raw.timing};}\n    renderedAudio = audio;\n    fileUrl")
])
patch(root/"web/wav.js",[
 ("export function makeWav({samples, rate}) {","import {timingChunk} from './video-editor/word-timing.mjs';\nexport function makeWav({samples, rate,timing}) {\n  const chunk=timingChunk(samples,rate,timing);"),
 ("36 + samples.byteLength, true","36 + samples.byteLength + (chunk?.length||0), true"),
 ("new Blob([header,samples], {type:'audio/wav'})","new Blob(chunk?[header,samples,chunk]:[header,samples], {type:'audio/wav'})")
])
patch(root/'web/video-editor/motion-lab-ui.js',[
 ("if(uploadId!==voiceUploadId)return false;\n  setStatus('Голос загружен.","if(uploadId!==voiceUploadId)return false;\n  if(araDedicated&&/\\.wav$/i.test(file.name||'')||araDedicated&&file.type==='audio/wav'){try{const api=await import('./word-timing.mjs');const timing=api.readTimingWav(await file.arrayBuffer());const cues=timing&&api.validateCues(timing.cues,duration,$('script').value,timing.kind==='provider-words');if(uploadId===voiceUploadId&&cues){hasSrt=true;engine.setOptions({captions:cues.map(c=>({...c,wordTiming:timing.kind==='provider-words',phraseTiming:timing.kind==='phrase-cues'}))});setStatus('Озвучка и встроенные таймкоды загружены: '+(timing.kind==='provider-words'?'слова':'фразы'));render();return true;}}catch{}}\n  setStatus('Голос загружен."),
 ("wordTiming:c.wordTiming===true}","wordTiming:c.wordTiming===true,phraseTiming:c.phraseTiming===true}")
])
patch(root/'web/video-editor/ara-director-v14.js',[
 ("single=cues.length>0&&cues.every(c=>wordTokens(c.text).length===1)","single=cues.length>0&&cues.every(c=>!c.phraseTiming&&wordTokens(c.text).length===1)")
])
for p in ["worker/edge-read-aloud.js","worker/index.js","web/cloud-clone.js","web/studio.js","web/wav.js","web/video-editor/motion-lab-ui.js","web/video-editor/ara-director-v14.js","web/video-editor/word-timing.mjs"]:subprocess.run(['node','--check',p],check=True)
subprocess.run(['node','--input-type=module','-e',"import {tests} from './web/video-editor/word-timing.mjs';console.log('PASS V42 auto timing '+tests()+' transport fixtures; live provider NOT TESTED')"],check=True)
