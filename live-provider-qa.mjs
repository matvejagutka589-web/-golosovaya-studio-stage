// One-shot, opt-in production provider verification. Logs diagnostics only; never secrets
// or generated content. Only runs when STUDIO_RUN_LIVE_PROVIDER_QA=1 at server startup.
// Account quota: max one script, one storyboard, and two images per launch.
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {generateScript,generateStoryboards,writerConfigured} from './writer.mjs';
import {callImageProvider,makeVisualPrompt,imagesConfigured,IMAGE_WIDTH,IMAGE_HEIGHT} from './images.mjs';
function safeError(e){
 return String(e?.message||e).replace(/Bearer\s+\S+/gi,'[redacted]').replace(/[a-f0-9]{32,}/gi,'[redacted-id]').slice(0,220);
}
export async function runLiveProviderQA(){
 const startedAt=new Date().toISOString();
 const scriptOnly=process.env.STUDIO_LIVE_QA_MODE==='script';
 const report={startedAt,script:'SKIPPED',storyboard:'SKIPPED',reference:'SKIPPED',scene:'SKIPPED'};
 const topic='Загадочная находка в заброшенной лаборатории';
 const say=(step,status)=>{report[step]=status;console.log('[studio-live-qa] '+step+' '+status)};
 if(writerConfigured()){
  try{
   const result=await generateScript({topic,duration:30,genre:'story',pace:'cinematic'});
   if(result.source!=='ai'||result.script.length<90)throw Error('Unusable script response');
   say('script','PASS');
  }catch(e){say('script','FAIL '+safeError(e));}
  if(!scriptOnly){
  try{
   const result=await generateStoryboards({topic,script:'Герой заходит в заброшенную лабораторию и замечает, что старые приборы неожиданно включены. За дверью слышатся шаги. Он зовёт коллегу, и они вместе находят давно забытый архив. Оказывается, у этой истории есть простое объяснение.',duration:20,style:'cinematic'});
   if(result.source!=='ai'||result.concepts?.length!==3||result.concepts?.[0]?.scenes?.length!==4)throw Error('Unusable storyboard response');
   say('storyboard','PASS');
  }catch(e){say('storyboard','FAIL '+safeError(e));}
  }
 }else{say('script','SKIPPED not configured');say('storyboard','SKIPPED not configured');}
 if(!scriptOnly&&imagesConfigured()){
  let temporary=null;
  try{
   const ref=await callImageProvider({
    prompt:makeVisualPrompt({kind:'reference',topic,style:'cinematic',world:'woman researcher in a navy jacket, dim old laboratory, oxidized metal control panels'}),
    seed:5082
   });
   if(!['jpg','png'].includes(ref.format.extension)||ref.bytes.length<200)throw Error('Reference image invalid');
   say('reference','PASS '+IMAGE_WIDTH+'x'+IMAGE_HEIGHT+' '+ref.format.extension);
   temporary=await mkdtemp(path.join(os.tmpdir(),'golosovaya-live-smoke-'));
   const source=path.join(temporary,'reference.'+ref.format.extension);
   await writeFile(source,ref.bytes);
   try{
    const result=await callImageProvider({
     prompt:makeVisualPrompt({kind:'scene',topic,style:'cinematic',world:'woman researcher in a navy jacket, dim old laboratory, oxidized metal control panels',prompt:'Same researcher reaches toward an old panel as the corridor lights flicker, side camera angle with visible human movement'}),
     seed:5083,referenceFile:source
    });
    if(!['jpg','png'].includes(result.format.extension)||result.bytes.length<200)throw Error('Conditioned scene image invalid');
    say('scene','PASS reference-aware '+IMAGE_WIDTH+'x'+IMAGE_HEIGHT+' '+result.format.extension);
   }catch(e){say('scene','FAIL '+safeError(e));}
  }catch(e){say('reference','FAIL '+safeError(e));say('scene','SKIPPED reference failed');}
  finally{if(temporary)await rm(temporary,{recursive:true,force:true}).catch(()=>{});}
 }else{say('reference','SKIPPED not configured');say('scene','SKIPPED not configured');}
 console.log('[studio-live-qa] FINAL '+JSON.stringify(report));
 return report;
}
