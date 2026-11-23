// Motion V13: real Chromium depth, action and parallax, absolutely no audio or TTS.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
const require=createRequire(import.meta.url);
const {chromium}=require('/tmp/motion-v12-deps/node_modules/playwright-core');
const out=resolve('motion-v12-visual-preview');
await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',
 args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=swiftshader']});
const errors=[],stories=[
 ['archive','В архиве обнаружили тайное письмо. Исследователь раскрыл конверт и прочитал записку. Затем нашёл другую улику. В конце ему открылась разгадка.'],
 ['friends','Два друга встретились в кафе. Они обсудили новости. Затем друг пожал руку другу. Они улыбнулись и пришли к решению.'],
 ['chase','В тёмном переулке началась погоня. Герой убежал от преследователей. Он позвонил другу. В финале загадка раскрылась.'],
 ['technology','В мастерской программист открыл компьютер. Он изучил данные и отправил сообщение. Затем показал важные результаты. В конце всё получилось.']
];
try{
 const page=await browser.newPage({viewport:{width:980,height:920}});
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto(pathToFileURL(resolve('motion-lab.html')).href,{waitUntil:'load',timeout:25000});
 await page.waitForFunction(()=>window.MotionEngine&&window.MotionDirector,{timeout:12000});
 const frames=[];
 for(const [key,story] of stories){
  const planned=await page.evaluate(story=>{
   const plan=window.MotionDirector.create(story,18);
   if(!window.MotionDirector.validate(plan))throw Error('Invalid plan');
   const c=document.createElement('canvas');c.width=432;c.height=768;
   const engine=new window.MotionEngine(c);
   engine.setOptions({plan,duration:18,style:'amber',captions:[],transitionStyle:'cut',showSceneLabels:false});
   window.__v12={c,engine,plan};
   return {modes:plan.scenes.map(s=>s.mode),horizontal:plan.scenes.map(s=>s.composition.horizontal),
    shots:plan.scenes.map(s=>s.shot)};
  },story);
  assert.ok(planned.horizontal.every(x=>Math.abs(x)<=24));
  for(let i=0;i<Math.min(4,planned.modes.length);i++){
   const {image,brightness,variance}=await page.evaluate(i=>{
    const v=window.__v12,scene=v.plan.scenes[i];
    const t=scene.start+(scene.end-scene.start)*.54;
    v.engine.draw(t);
    const pixels=v.c.getContext('2d').getImageData(0,0,432,768).data;
    let a=0,b=0,n=0;
    for(let y=50;y<650;y+=9)for(let x=20;x<410;x+=9){
     const idx=(y*432+x)*4,lum=.2126*pixels[idx]+.7152*pixels[idx+1]+.0722*pixels[idx+2];
     a+=lum;b+=lum*lum;n++;
    }
    return {image:v.c.toDataURL('image/png').split(',').pop(),brightness:a/n,variance:b/n-(a/n)**2};
   },i);
   assert.ok(brightness>7&&variance>100,key+' scene '+i+' is blank or featureless');
   const bytes=Buffer.from(image,'base64'),name=key+'-scene-'+(i+1)+'.png';
   await writeFile(join(out,name),bytes);
   frames.push({name,key,mode:planned.modes[i],shot:planned.shots[i],brightness:Number(brightness.toFixed(1)),
    variance:Number(variance.toFixed(1)),hash:createHash('sha256').update(bytes).digest('hex').slice(0,14)});
  }
 }
 assert.ok(new Set(frames.map(x=>x.hash)).size>=12,'Storyboard repeated too many pictures');
 // Visual-only depth test: foreground changes the picture, while scene story and actors stay unchanged.
 const depthComparisons=[];
 for(const [key,story] of stories){
  const check=await page.evaluate(story=>{
   const canvas=document.createElement('canvas');canvas.width=432;canvas.height=768;
   const engine=new window.MotionEngine(canvas);
   const plan=window.MotionDirector.create(story,18);
   engine.setOptions({plan,duration:18,style:'amber',captions:[],transitionStyle:'cut',showSceneLabels:false,depthMotion:true});
   const item=plan.scenes.find(x=>['archive','alley','station','park','cafe','workshop','office','home'].includes(x.location));
   const t=item.start+(item.end-item.start)*.61;
   engine.draw(t);
   const withDepth=canvas.getContext('2d').getImageData(0,0,432,768).data.slice();
   engine.setOptions({depthMotion:false});engine.draw(t);
   const withoutDepth=canvas.getContext('2d').getImageData(0,0,432,768).data;
   let amount=0,n=0;
   for(let y=110;y<590;y+=7){
    for(let x=2;x<432;x+=7){
     // Near layers should chiefly affect edges, not faces or caption region.
     if(x>105&&x<325)continue;
     const i=(y*432+x)*4;
     for(let k=0;k<3;k++){amount+=Math.abs(withDepth[i+k]-withoutDepth[i+k]);n++;}
    }
   }
   return {location:item.location,depthDelta:amount/Math.max(1,n)};
  },story);
  assert.ok(check.depthDelta>1.5,key+' parallax not visible');
  depthComparisons.push({key,...check,depthDelta:Number(check.depthDelta.toFixed(3))});
 }

 const difference=await page.evaluate(()=>{
  const {c,engine,plan}=window.__v12;
  const selected=plan.scenes.find(x=>Math.abs(x.composition.horizontal)>=10);
  if(!selected)throw Error('No asymmetric composition');
  const t=(selected.start+selected.end)/2;
  engine.draw(t);const refined=c.getContext('2d').getImageData(0,0,432,768).data.slice();
  const old=selected.composition;selected.composition={horizontal:0,vertical:0,tilt:0,zoom:1,hook:false};
  engine.draw(t);const neutral=c.getContext('2d').getImageData(0,0,432,768).data;
  selected.composition=old;
  let delta=0,n=0;
  for(let y=90;y<600;y+=12)for(let x=35;x<400;x+=12){
   const k=(y*432+x)*4;delta+=Math.abs(refined[k]-neutral[k])+Math.abs(refined[k+1]-neutral[k+1])+
    Math.abs(refined[k+2]-neutral[k+2]);n+=3;
  }
  return delta/Math.max(1,n);
 });
 assert.ok(difference>2,'Composition metadata does not change rendered pixels');
 assert.deepEqual(errors,[],'JavaScript error on browser render');
 const report={version:13,stories:stories.length,frames,depthComparisons,comparedPixelDelta:Number(difference.toFixed(3)),errors};
 await writeFile(join(out,'report.json'),JSON.stringify(report,null,2));
 console.log('MOTION V13 VISUAL CHROMIUM PASS '+JSON.stringify({
  stories:report.stories,frames:frames.length,uniqueFrames:new Set(frames.map(x=>x.hash)).size,delta:report.comparedPixelDelta,depth:depthComparisons.map(x=>x.depthDelta)
 }));
}finally{await browser.close()}
