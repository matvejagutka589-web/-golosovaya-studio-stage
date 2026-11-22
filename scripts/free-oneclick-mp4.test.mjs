import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const app=await readFile(new URL('../free-start/app.js',import.meta.url),'utf8');
const html=await readFile(new URL('../free-start/index.html',import.meta.url),'utf8');
const qa=await readFile(new URL('./browser-video-qa.mjs',import.meta.url),'utf8');
test('one-click MP4 is opt-in and never silently enables high-memory work',()=>{
 assert.match(html,/<input id="auto-mp4" type="checkbox">/);
 assert.doesNotMatch(html,/<input id="auto-mp4"[^>]*checked/);
 assert.match(app,/const wantAutomaticMp4=\$\('auto-mp4'\)\.checked/);
 assert.match(app,/wantAutomaticMp4\?' После записи FFmpeg\.wasm/);
});
test('automatic conversion occurs after recording stops and audio is disposed',()=>{
 const start=app.indexOf('async function render(){');
 const end=app.indexOf('function stop(){',start);
 const render=app.slice(start,end);
 assert.ok(start>0&&end>start);
 assert.match(render,/finally\{disposeAudio\(\);\}/);
 assert.match(render,/if\(wantAutomaticMp4&&outputBlob&&!outputReady&&!frameStats\?\.underpowered\)/);
 assert.match(render,/await convertMp4\(\{automatic:true\}\)/);
 assert.ok(render.indexOf('disposeAudio()')<render.indexOf('convertMp4({automatic:true})'));
});
test('conversion refuses unsafe input and still preserves downloadable source',()=>{
 const convert=app.slice(app.indexOf('async function convertMp4('));
 assert.match(convert,/if\(recording\|\|!outputBlob\|\|outputReady\)return/);
 assert.match(convert,/navigator\.deviceMemory<4/);
 assert.match(convert,/outputBlob\.size>maxBytes/);
 assert.match(convert,/if\(!automatic&&!confirm\(/);
 assert.match(convert,/if\(!verified\.standard\)/);
 assert.match(convert,/catch\(error\)/);
 assert.match(convert,/Первоначальный исходник сохранён/);
 assert.match(convert,/mp4CodecSummary/);
});
test('real browser QA verifies automatic MP4 codec without a manual conversion button',()=>{
 assert.match(qa,/STUDIO_QA_AUTO_MP4/);
 assert.match(qa,/page\.locator\('#auto-mp4'\)\.check\(\)/);
 assert.match(qa,/One-click MP4 output failed/);
 assert.match(qa,/if\(!isStandardMp4\)/);
 assert.match(qa,/vv\?\.codec_name!=='h264'\|\|aa\?\.codec_name!=='aac'/);
});
