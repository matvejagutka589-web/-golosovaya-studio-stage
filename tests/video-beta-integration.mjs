import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const pin='f7a49f5d9409481d3f5d76ead2e47d552216ceb9';
const src=(await readFile('web/video-workspace.js','utf8')).replace(/^export /gm,'');
const run=new Function('document','window','location','fetch','URL','URLSearchParams','AbortSignal',src+'\nreturn connectVideoWorkspace;');
let count=0;const ok=(v,l)=>{assert.ok(v,l);count++;};
for(const cfg of [
 {query:'',marker:false,valid:false,expected:'/video-editor/',calls:0},
 {query:'?videoBeta=1',marker:false,valid:false,expected:'/video-editor/',calls:0},
 {query:'',marker:true,valid:true,expected:'/video-beta/video-editor/?araPilot=1&v=46&look45=1&fix=2',calls:1},
 {query:'?videoBeta=0',marker:true,valid:true,expected:'/video-editor/',calls:1},
 {query:'',marker:true,valid:false,expected:'/video-editor/',calls:1},
 {query:'?videoBeta=1',marker:true,valid:true,expected:'/video-beta/video-editor/?araPilot=1&v=46&look45=1&fix=2',calls:1},
 {query:'?videoBeta=1',marker:true,valid:false,expected:'/video-editor/',calls:1}
]){
 let calls=0,listener,posts=[],narrated=0;
 const loc={search:cfg.query,href:'https://example.test/'+cfg.query,origin:'https://example.test'};
 const child={postMessage:(m,o)=>posts.push({m,o})},frame={src:'',title:'',style:{},contentWindow:child,hasAttribute:k=>k==='src'&&!!frame.src};
 const link={dataset:{betaSource:cfg.marker?pin:''},hidden:true},status={hidden:true,textContent:''};
 const el={'video-workspace':frame,'video-workspace-status':status,'video-beta-link':link,'video-import':{},'create-video':{}};
 const wav={type:'audio/wav',size:100},read=()=>({script:'История',duration:6,voices:[{id:'v',title:'Voice'}],take:{id:'t',script:'История',voices:[{id:'v',title:'Voice'}]},audio:{samples:{length:144000},rate:24000}});
 const win={addEventListener:(e,f)=>{listener=f;}};
 const fetchMock=async()=>{calls++;return {ok:cfg.valid,headers:{get:()=> 'application/json'},json:async()=>({version:46,source:pin,profile:'experimental',inventorySha256:'a'.repeat(64)})}};
 const connect=run({getElementById:id=>el[id]},win,loc,fetchMock,URL,URLSearchParams,{timeout:()=>null});
 const api=connect({setView:()=>{},read,narrate:()=>{narrated++;return true;},toWav:()=>wav});
 api.show(true);el['create-video'].onclick();
 for(let i=0;i<12;i++)await Promise.resolve();
 ok(frame.src===cfg.expected,'route '+cfg.query);ok(calls===cfg.calls,'availability calls');
 ok(link.hidden===!(cfg.marker&&cfg.valid),'link gating');
 listener({origin:'https://evil.test',source:child,data:{type:'video-ready'}});ok(posts.length===0,'foreign origin ignored');
 listener({origin:loc.origin,source:{},data:{type:'video-ready'}});ok(posts.length===0,'foreign window ignored');
 listener({origin:loc.origin,source:child,data:{type:'video-ready'}});ok(posts.length===2&&posts[1].m.script==='История'&&posts[1].m.wav===wav&&posts[1].o===loc.origin,'WAV transfer after ready');
 listener({origin:loc.origin,source:child,data:{type:'video-narrate',script:'История',duration:6}});ok(narrated===1,'narration callback');
}
console.log('PASS '+count+' integration bridge assertions; DOM mocks, not a real browser');
