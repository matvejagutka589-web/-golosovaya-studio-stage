import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const source=await readFile(new URL('../free-pipeline-ui.js',import.meta.url),'utf8');
function app({ready=true,voice='uploaded',hasMusic=false,jobStatus='EMPTY',
 attempts=0,approved=true,found=2,animate=false,originalArt=false,cutoutSupported=true,parallaxBlocked='',clipFormats={},script='A historically accurate documentary narration about Soviet architecture'}={}){
 const nodes=new Map(),calls=[],flashes=[],trace={confirms:0,archive:0,auto:0,refresh:0,persist:0,scroll:0,parallax:0,events:[]};
 const el=id=>{
  if(!nodes.has(id))nodes.set(id,{id,checked:false,value:'',disabled:false,textContent:'',
   listeners:{},addEventListener(t,fn){this.listeners[t]=fn;},
   scrollIntoView:()=>{trace.scroll++;}
  });
  return nodes.get(id);
 };
 el('free-pipeline-music').checked=true;
 el('free-pipeline-animate').checked=animate;
 el('free-pipeline-original-art').checked=originalArt;
 el('free-music-mood').value='tension';
 el('free-music-variant').value='17';
 el('render-music-source').value='none';
 el('render-allow-test-voice').checked=false;
 const model={id:'auto-test-project-88',director:0,duration:32,script,
  concepts:[{scenes:[{shot:'old building'},{shot:'archival people'}]}],renderOptions:{}};
 let assets={voice:voice!=='none',voiceSource:voice==='none'?null:voice,music:hasMusic,musicKind:hasMusic?'uploaded':null,
  clips:ready?['0-0','0-1']:[],clipFormats};
 const window={
  __studioCommons:{suggestScenes:async()=>{trace.archive++;return {found,missing:2,errors:0};}},
  __studioPersonCutout:{supported:()=>cutoutSupported},
  __studioParallaxUI:{runBatch:async options=>{
   assert.equal(options.alreadyApproved,true);
   trace.parallax++;trace.events.push('parallax');
   return {done:1,failed:0,skipped:1,blocked:parallaxBlocked};
  }}
 };
 const confirm=()=>{trace.confirms++;return approved;};
 const fetch=async(url,options)=>{
  calls.push({url:String(url),options});
  if(String(url).includes('/render/assets?'))return{ok:true,json:async()=>assets};
  if(String(url).includes('/render/status?'))return{ok:true,json:async()=>({status:jobStatus,attempts})};
  if(String(url).includes('/free/illustration?')){
   const data=JSON.parse(options.body);
   assert.equal(options.method,'POST');
   assert.ok(data.sceneIndex===0||data.sceneIndex===1);
   assert.equal(data.replace,undefined);
   trace.events.push('original-art-'+data.sceneIndex);
   const key=data.conceptIndex+'-'+data.sceneIndex;
   assets={...assets,clips:[...assets.clips,key],clipFormats:{...assets.clipFormats,[key]:'png'}};
   return {ok:true,json:async()=>({ok:true,source:'original-illustration',externalAIRequests:0})};
  }
  if(String(url).includes('/free/music?')){
   trace.events.push('music');
   assets={...assets,music:true,musicKind:'procedural'};
   return{ok:true,json:async()=>({ok:true,externalAIRequests:0,requiresApiKey:false})};
  }
  throw Error('Unexpected '+url);
 };
 runInNewContext(source,{window,document:{getElementById:el},URLSearchParams,fetch,confirm,console});
 window.__studioAutopilot.init({
  getModel:()=>model,getCode:()=> 'owner-secret',
  refreshAssets:async()=>{trace.refresh++;},
  autoSubmit:async settings=>{trace.auto++;trace.events.push('auto');assert.equal(settings.alreadyApproved,true);return true;},
  persist:()=>{trace.persist++;},flash:s=>flashes.push(s),askCode:()=>{throw Error('not expected');}
 });
 return{window,model,el,calls,flashes,trace,setAssets:a=>{assets=a}};
}
test('no network and no paid requests happen during startup',()=>{
 const x=app();assert.equal(x.calls.length,0);assert.equal(x.trace.auto,0);
 assert.equal(x.el('free-pipeline-start').disabled,false);
});
test('one confirmation generates original music and launches Whisper/FFmpeg when voice+scenes are ready',async()=>{
 const x=app();
 assert.equal(await x.window.__studioAutopilot.prepare(),true);
 assert.equal(x.trace.confirms,1);
 assert.equal(x.trace.auto,1);
 assert.equal(x.trace.archive,0);
 assert.equal(x.trace.refresh,1);
 assert.equal(x.trace.persist,1);
 assert.equal(x.el('render-music-source').value,'uploaded');
 const writes=x.calls.filter(c=>c.options?.method==='POST');
 assert.equal(writes.length,1);
 assert.match(writes[0].url,/\/api\/video\/free\/music\?/);
 assert.equal(writes[0].options.headers['X-Video-Access'],'owner-secret');
 assert.equal(JSON.parse(writes[0].options.body).replace,false);
 assert.match(x.el('free-pipeline-status').textContent,/автоматический монтаж/i);
});
test('existing music is reused and does not overwrite user upload',async()=>{
 const x=app({hasMusic:true});
 await x.window.__studioAutopilot.prepare();
 assert.equal(x.calls.filter(c=>c.options?.method==='POST').length,0);
 assert.equal(x.trace.auto,1);
});
test('empty scenes lead to a reviewed archive gallery, no unapproved image import or montage',async()=>{
 const x=app({ready:false});
 const result=await x.window.__studioAutopilot.prepare();
 assert.equal(result,false);
 assert.equal(x.trace.archive,1);
 assert.equal(x.trace.auto,0);
 assert.equal(x.trace.scroll,1);
 assert.equal(x.el('commons-auto-render').checked,true);
 assert.equal(x.calls.filter(c=>c.options?.method==='POST').length,0);
});
test('after verified archive import the same project resumes music and montage',async()=>{
 const x=app({ready:false});
 await x.window.__studioAutopilot.prepare();
 x.setAssets({voice:true,voiceSource:'uploaded',music:false,clips:['0-0','0-1'],clipFormats:{}});
 const result=await x.window.__studioAutopilot.afterArchive({alreadyApproved:true});
 assert.equal(result,true);
 assert.equal(x.trace.auto,1);
 assert.equal(x.trace.confirms,1,'Do not repeat the initial confirmation');
});
test('no real voice means pipeline cannot silently choose the robotic test voice',async()=>{
 const x=app({voice:'none'});
 const result=await x.window.__studioAutopilot.prepare();
 assert.equal(result,false);
 assert.equal(x.trace.auto,0);
 assert.equal(x.calls.filter(c=>c.options?.method==='POST').length,0);
 assert.match(x.el('free-pipeline-status').textContent,/качественная озвучка/);
});
test('exhausted render quota does not create music or run the encoder',async()=>{
 const x=app({attempts:3});
 await x.window.__studioAutopilot.prepare();
 assert.equal(x.trace.auto,0);
 assert.equal(x.calls.filter(c=>c.options?.method==='POST').length,0);
 assert.match(x.el('free-pipeline-status').textContent,/три попытки/);
});
test('project switch interrupts before music generation',async()=>{
 const x=app({ready:false});
 x.window.__studioCommons.suggestScenes=async()=>{x.model.id='another-user-project';return {found:2,missing:2};};
 await x.window.__studioAutopilot.prepare();
 assert.equal(x.trace.auto,0);
 assert.equal(x.calls.filter(c=>c.options?.method==='POST').length,0);
 assert.match(x.el('free-pipeline-status').textContent,/проект или раскадровка изменились/i);
});
test('refused initial confirmation sends no requests at all',async()=>{
 const x=app({approved:false});
 await x.window.__studioAutopilot.prepare();
 assert.equal(x.calls.length,0);
 assert.equal(x.trace.auto,0);
});

test('explicit optional portrait animation executes before music and Whisper/FFmpeg with one approval',async()=>{
 const x=app({animate:true,clipFormats:{'0-0':'jpg','0-1':'mp4'}});
 assert.equal(await x.window.__studioAutopilot.prepare(),true);
 assert.equal(x.trace.parallax,1);
 assert.deepEqual(x.trace.events,['parallax','music','auto']);
 assert.equal(x.trace.confirms,1);
 assert.equal(x.trace.auto,1);
 assert.match(x.el('free-pipeline-status').textContent,/2\.5D: 1 MP4/);
});
test('without opt-in no segmentation requests are sent even when photos are present',async()=>{
 const x=app({animate:false,clipFormats:{'0-0':'jpg','0-1':'jpg'}});
 await x.window.__studioAutopilot.prepare();
 assert.equal(x.trace.parallax,0);
 assert.equal(x.trace.auto,1);
});
test('unsupported portrait cutout falls back safely to FFmpeg without generating 2.5D',async()=>{
 const x=app({animate:true,cutoutSupported:false,clipFormats:{'0-0':'jpg','0-1':'png'}});
 assert.equal(await x.window.__studioAutopilot.prepare(),true);
 assert.equal(x.trace.parallax,0);
 assert.equal(x.trace.auto,1);
 assert.match(x.el('free-pipeline-status').textContent,/2\.5D недоступна/);
});
test('existing video clips cannot enter a 2.5D cutout batch',async()=>{
 const x=app({animate:true,clipFormats:{'0-0':'mp4','0-1':'mp4'}});
 assert.equal(await x.window.__studioAutopilot.prepare(),true);
 assert.equal(x.trace.parallax,0);
 assert.equal(x.trace.auto,1);
});

test('user pressing Stop during portrait batch cancels downstream music and render',async()=>{
 const x=app({animate:true,clipFormats:{'0-0':'jpg'},parallaxBlocked:'Остановлено после завершения текущего кадра'});
 const result=await x.window.__studioAutopilot.prepare();
 assert.equal(result,false);
 assert.equal(x.trace.parallax,1);
 assert.equal(x.trace.auto,0);
 assert.deepEqual(x.trace.events,['parallax']);
 assert.match(x.el('free-pipeline-status').textContent,/остановлена/i);
});

test('opt-in one click generates missing original art, music, and starts video without archive search',async()=>{
 const x=app({ready:false,originalArt:true});
 const result=await x.window.__studioAutopilot.prepare();
 assert.equal(result,true);
 assert.equal(x.trace.archive,0);
 assert.equal(x.trace.auto,1);
 assert.equal(x.trace.confirms,1);
 assert.deepEqual(x.trace.events,['original-art-0','original-art-1','music','auto']);
 assert.equal(x.calls.filter(c=>c.options?.method==='POST').length,3);
});
test('one-click art preserves already uploaded scene and does not generate when voice unavailable',async()=>{
 const x=app({ready:false,originalArt:true});
 x.setAssets({voice:true,voiceSource:'uploaded',music:false,clips:['0-0'],clipFormats:{'0-0':'mp4'}});
 const result=await x.window.__studioAutopilot.prepare();
 assert.equal(result,true);
 assert.deepEqual(x.trace.events,['original-art-1','music','auto']);
 const noVoice=app({ready:false,originalArt:true,voice:'none'});
 const rejected=await noVoice.window.__studioAutopilot.prepare();
 assert.equal(rejected,false);
 assert.equal(noVoice.trace.events.length,0);
});
test('no opt-in keeps human-reviewed archive workflow and never auto-generates illustrations',async()=>{
 const x=app({ready:false,originalArt:false});
 await x.window.__studioAutopilot.prepare();
 assert.equal(x.trace.archive,1);
 assert.equal(x.trace.events.length,0);
});
