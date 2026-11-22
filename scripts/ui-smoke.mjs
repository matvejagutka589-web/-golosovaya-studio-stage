// Dependency-free browser startup smoke test for Studio's inline modules.
// Catches runtime failures that syntax-only checks miss (e.g. undefined startAsr).
import { readFile } from 'node:fs/promises';

async function checkPage(file){
 const html=await readFile(file,'utf8');
 const scripts=[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)].map(x=>x[1]).filter(Boolean);
 const nodes=new Map();
 function element(id=''){
  const listeners=new Set();
  return {id,value:'',textContent:'',hidden:false,disabled:false,style:{},dataset:{},files:[],options:[],listeners,children:[],
   classList:{add(){},remove(){},toggle(){},contains(){return false}},
   getBoundingClientRect(){return {top:0,width:390,height:700}},
   getAttribute(){return null},querySelectorAll(){return []},querySelector(){return element()},
   setAttribute(){},removeAttribute(){},replaceChildren(){},append(){},appendChild(){},
   remove(){},click(){},focus(){},addEventListener(type){listeners.add(type)},showModal(){},close(){},load(){},play(){return Promise.resolve()}
  };
 }
 const document={
  getElementById(id){if(!nodes.has(id))nodes.set(id,element(id));return nodes.get(id)},
  createElement(tag){return element(tag)},querySelector(){return element()},querySelectorAll(){return []},createTextNode(t){return {textContent:t}},
  body:element('body'),hidden:false,addEventListener(){}
 };
 const window={scrollY:0,scrollTo(){},addEventListener(){}};
 const storage={getItem(){return null},setItem(){},removeItem(){}};
 const fetch=async()=>({ok:true,status:200,json:async()=>({ai:false,images:false,video:false,music:false,render:true,renderAssets:true,asr:true,remoteStaging:true}),text:async()=>''});
 const props=['window','document','localStorage','sessionStorage','fetch','matchMedia','setTimeout','clearTimeout','URL','URLSearchParams','Blob','navigator','requestAnimationFrame','confirm','alert','AbortController'];
 const values=[window,document,storage,storage,fetch,()=>({matches:false}),()=>1,()=>{},class FakeURL{static createObjectURL(){return 'blob:fake'}static revokeObjectURL(){}},URLSearchParams,Blob,{},()=>{},()=>true,()=>{},AbortController];
 const cutout=await readFile('free-person-cutout.js','utf8');
 new Function(...props,cutout)(...values);
 const parallaxUI=await readFile('free-parallax-ui.js','utf8');
 new Function(...props,parallaxUI)(...values);
 const localAI=await readFile('free-local-image.js','utf8');
 new Function(...props,localAI)(...values);
 const localAIUI=await readFile('free-local-image-ui.js','utf8');
 new Function(...props,localAIUI)(...values);
 const clientAdminUI=await readFile('client-orders-admin-ui.js','utf8');
 new Function(...props,clientAdminUI)(...values);
 const gpuKit=await readFile('free-gpu-kit.js','utf8');
 new Function(...props,gpuKit)(...values);
 const gpuKitUI=await readFile('free-gpu-kit-ui.js','utf8');
 new Function(...props,gpuKitUI)(...values);
 const upscaleUI=await readFile('free-image-upscale.js','utf8');
 new Function(...props,upscaleUI)(...values);
 const sceneUI=await readFile('free-scene-prompt.js','utf8');
 new Function(...props,sceneUI)(...values);
 const qualityUI=await readFile('free-image-quality.js','utf8');
 new Function(...props,qualityUI)(...values);
 const localBatchUI=await readFile('free-image-batch-ui.js','utf8');
 new Function(...props,localBatchUI)(...values);
 const planner=await readFile('free-archive-plan.js','utf8');
 new Function(...props,planner)(...values);
 const commons=await readFile('free-commons-ui.js','utf8');
 new Function(...props,commons)(...values);
 const musicUI=await readFile('free-music-ui.js','utf8');
 new Function(...props,musicUI)(...values);
 const pipelineUI=await readFile('free-pipeline-ui.js','utf8');
 new Function(...props,pipelineUI)(...values);
 const topicUI=await readFile('free-topic-ui.js','utf8');
 new Function(...props,topicUI)(...values);
 for(const [index,source] of scripts.entries()){
  try{new Function(...props,source)(...values)}catch(e){throw Error(file+' script '+index+' startup failed: '+e.stack)}
 }
 for(let i=0;i<20;i++)await Promise.resolve();
 const get=id=>document.getElementById(id);
 for(const key of ['commons-search','commons-fill','commons-credits','commons-smart','commons-smart-apply','local-image-check','local-image-generate','local-image-apply','parallax-isolate','parallax-save','parallax-revert','make-free-script','refresh-free-script','refine-free-board','render-voice-upload','render-voice-handoff','render-voice-free','render-voice-preview','render-submit','render-preflight-check','render-asr-start','render-asr-download']){
  if(!get(key).listeners.has('click'))throw Error(file+' missing handler on '+key);
 }
 if(html.includes('id="local-image-batch-start"')){
  if(!get('local-image-batch-start').listeners.has('click')||
     !get('local-image-batch-accept').listeners.has('click')||
     !get('local-image-batch-stop').listeners.has('click'))
   throw Error(file+' Janus batch gallery is not wired');
  if(!window.__studioImageBatch?.start)
   throw Error(file+' local Janus batch orchestrator unavailable');
  if(!window.__studioImageQuality?.inspectPixels)
   throw Error(file+' local Janus technical image quality module unavailable');
  if(!window.__studioScenePrompt?.compose)
   throw Error(file+' concise local scene prompt module unavailable');
  if(!window.__studioImageUpscale?.enhance)
   throw Error(file+' local optional Swin2SR x2 enhancement unavailable');
  if(!get('local-image-batch-accept').disabled)
   throw Error(file+' unreviewed AI images must not upload');
 }
 if(html.includes('id="client-admin-create"')){
  if(!get('client-admin-create').listeners.has('click')||
     !get('client-admin-refresh').listeners.has('click'))
   throw Error(file+' client admin invite/orders buttons not wired');
  if(!window.__studioClientAdmin?.refresh)
   throw Error(file+' owner client-order admin module unavailable');
 }
 if(html.includes('id="gpu-kit-export"')){
  if(!get('gpu-kit-export').listeners.has('click')||
     !get('gpu-kit-import-files').listeners.has('change')||
     !get('gpu-kit-import-review').listeners.has('click'))
   throw Error(file+' GPU kit export / reviewed PNG import handlers missing');
  if(!window.__studioGpuKit?.packageKit||!window.__studioGpuKitUI?.exportKit)
   throw Error(file+' GPU kit scripts not initialized');
  if(!get('gpu-kit-import-review').disabled)
   throw Error(file+' GPU import must be disabled before manifest and visual review');
 }
 if(html.includes('id="free-pipeline-start"')){
  if(!get('free-pipeline-start').listeners.has('click'))throw Error(file+' missing one-click free production handler');
  if(!window.__studioAutopilot?.prepare)throw Error(file+' production orchestrator missing at startup');
  if(!window.__studioCommons?.suggestScenes)throw Error(file+' archival suggestion continuation unavailable');
  if(!get('free-pipeline-status').textContent.includes('Готово к запуску'))
   throw Error(file+' free pipeline did not initialize its status');
 }
 if(html.includes('id="topic-workflow-start"')){
  if(!get('topic-workflow-start').listeners.has('click'))
   throw Error(file+' topic workflow start not connected');
  if(!get('topic-workflow-approve').listeners.has('click'))
   throw Error(file+' script factual approval continuation not connected');
  if(!window.__studioTopicWorkflow?.draft)
   throw Error(file+' topic screenplay adapter did not initialize');
 }
 const renderText=get('render-connection').textContent;
 if(!renderText.includes('FFmpeg'))throw Error(file+' did not initialize FFmpeg UI: '+renderText);
 if(!window.__studioPersonCutout||!window.__studioParallaxUI)throw Error(file+' free CPU parallax modules unavailable');
 if(!get('parallax-save').disabled)throw Error(file+' unconfirmed foreground PNG cannot start FFmpeg');
 if(!get('parallax-revert').disabled)throw Error(file+' original-photo rollback must require an existing animation');
 if(!get('parallax-isolate').disabled)throw Error(file+' person segmentation should be unavailable without browser Canvas');
 if(!window.__studioLocalImage||!window.__studioLocalImageUI)throw Error(file+' local Janus image adapter unavailable');
 if(!get('local-image-generate').disabled)throw Error(file+' image generation must be unavailable without compatible WebGPU');
 if(!get('local-image-apply').disabled)throw Error(file+' unconfirmed images must not upload');
 if(!window.__studioArchivePlan?.suggestForScenes)throw Error(file+' scene-archive planner was not initialized');
 if(!window.__studioCommons)throw Error(file+' archive gallery was not initialized');
 if(!get('commons-smart-panel').hidden)throw Error(file+' smart archival gallery should start closed');
 if(!html.includes('id="render-preflight-status"')||!html.includes('id="render-preflight-steps"'))throw Error(file+' preflight markup absent');
 if(!html.includes('id="render-voice-handoff-status"'))throw Error(file+' voice transfer status markup missing');
 if(!html.includes('id="render-voice-handoff-link"'))throw Error(file+' voice transfer fallback link missing');
 if(get('commons-auto-render').checked===true)throw Error(file+' archival photos cannot launch FFmpeg without opt-in');
 if(get('render-auto-on-voice').checked===true)throw Error(file+' incoming voice cannot launch FFmpeg without opt-in');
 if(get('render-allow-test-voice').checked===true)throw Error(file+' robotic TTS must NEVER be selected by default');
 if(get('render-auto').disabled!==true)throw Error(file+' auto montage must require real uploaded audio or consent to robotic TTS');
 if(get('make-free-script').disabled!==true)throw Error(file+' free browser Qwen must remain disabled when mock has no WebGPU');
 if(!get('free-qwen-state').textContent.includes('WebGPU'))throw Error(file+' free Qwen compatibility notice missing');
 if(!get('render-asr-state').textContent.includes('Whisper')&&!get('render-asr-state').textContent.includes('распознаванию')){
  throw Error(file+' Whisper UI not initialized');
 }
 return {file,modules:scripts.length,renderText};
}
for(const path of ['video.html','public/index.html']){
 const test=await checkPage(path);
 console.log('[UI QA]',JSON.stringify(test));
}
console.log('[UI QA] SUCCESS: Startup, render and ASR controls wired');
