// Standalone Spark 2.3.1 / Three r180 GPU probe, isolated from the Ara build.
// From repo root: npm ci
// In a separate prefix: npm install --prefix /tmp/ara-spark --ignore-scripts --no-audit --no-fund @sparkjsdev/spark@2.3.1 three@0.180.0
// Run: node tools/spark-v28/probe.mjs /tmp/ara-spark /path/to/chromium /path/to/output
// No cloud API, no external asset requests, no production deployment.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir,mkdtemp,rm} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {tmpdir} from 'node:os';
import {createServer} from 'node:http';
function admit(bytes,count,width,height,memory=0){
 return Number.isSafeInteger(bytes)&&bytes>=1&&bytes<=20*1024*1024&&Number.isSafeInteger(count)&&count>=1&&count<=250000&&Number.isInteger(width)&&width>0&&Number.isInteger(height)&&height>0&&width*height<=921600&&!(memory>0&&memory<3);
}
if(process.argv[2]==='--selftest'){
 assert.equal(admit(320000,10000,720,1280,4),true);
 assert.equal(admit(20*1024*1024+1,10000,720,1280,4),false);
 assert.equal(admit(100,250001,720,1280,4),false);
 assert.equal(admit(100,1000,1080,1920,8),false);
 assert.equal(admit(100,1000,720,1280,2),false);
 assert.equal(admit(100,1000,0,1280,4),false);
 assert.equal(admit(100,1000,720,1280,0),true);
 console.log('PASS 7 mobile budget checks (no GPU)');process.exit(0);
}
const [prefixArg,chromeArg,outArg]=process.argv.slice(2);
if(!prefixArg||!chromeArg||!outArg)throw Error('Usage: probe.mjs <npm prefix> <chromium> <output>');
const prefix=resolve(prefixArg),out=resolve(outArg),chrome=resolve(chromeArg);
const modules=join(prefix,'node_modules');
for(const [name,want] of [['@sparkjsdev/spark','2.3.1'],['three','0.180.0']]){
 const p=JSON.parse(await readFile(join(modules,name,'package.json'),'utf8'));assert.equal(p.version,want);
}
const {build}=await import('esbuild');
const {chromium}=await import('playwright-core');
await mkdir(out,{recursive:true});
const tmp=await mkdtemp(join(tmpdir(),'ara-spark-v28-'));
const code="import * as THREE from 'three';\nimport {SparkRenderer,SplatMesh} from '@sparkjsdev/spark';\nfunction admit(bytes,count,width,height,memory=0){\n return Number.isSafeInteger(bytes)&&bytes>=1&&bytes<=20*1024*1024&&Number.isSafeInteger(count)&&count>=1&&count<=250000&&Number.isInteger(width)&&width>0&&Number.isInteger(height)&&height>0&&width*height<=921600&&!(memory>0&&memory<3);\n}\nconst W=720,H=1280;\nconst renderer=new THREE.WebGLRenderer({antialias:false,alpha:false,preserveDrawingBuffer:true});\nrenderer.setPixelRatio(1);renderer.setSize(W,H,false);\nrenderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.NoToneMapping;\ndocument.body.append(renderer.domElement);\nconst scene=new THREE.Scene();scene.background=new THREE.Color(0x20242a);\nconst camera=new THREE.PerspectiveCamera(40,W/H,.05,40);\nconst spark=new SparkRenderer({renderer,autoUpdate:false,enableLod:false,depthTest:true,depthWrite:false});\nscene.add(spark);\n// Synthetic blue wall with a conventional opaque mesh in front, for a known depth test.\nconst object=new THREE.Mesh(new THREE.BoxGeometry(.7,1,.35),new THREE.MeshBasicMaterial({color:0xff1818}));\nobject.position.set(0,1,.55);scene.add(object);\nconst mesh=new SplatMesh({constructSplats:packed=>{\n const q=new THREE.Quaternion(),s=new THREE.Vector3(.045,.045,.025),c=new THREE.Color(0x207aff);\n for(let i=0;i<80;i++)for(let j=0;j<70;j++){\n  const p=new THREE.Vector3((i-39.5)*.035,.1+j*.035,-.65);\n  packed.pushSplat(p,s,q,.85,c);\n }\n}});\nawait mesh.initialized;\nif(!admit(5600*32,mesh.numSplats,W,H,Number(navigator.deviceMemory)||0))throw Error('Synthetic splat budget rejected');\nscene.add(mesh);\nconst out=document.createElement('canvas');out.width=W;out.height=H;const ctx=out.getContext('2d',{willReadFrequently:true});\nfunction cameraAt(x){camera.position.set(x,1.1,4);camera.lookAt(0,1.1,0);scene.updateMatrixWorld(true);camera.updateMatrixWorld(true);}\nasync function draw(x,show){\n mesh.visible=show;cameraAt(x);\n const start=performance.now();\n await spark.update({scene,camera});\n renderer.render(scene,camera);\n if(renderer.getContext().isContextLost())throw Error('WebGL context lost');\n ctx.drawImage(renderer.domElement,0,0);\n const pixels=ctx.getImageData(0,0,W,H).data;\n let red=0,blue=0,hash=2166136261;\n for(let i=0;i<pixels.length;i+=4){const r=pixels[i],g=pixels[i+1],b=pixels[i+2];if(r>130&&r>g*1.6&&r>b*1.6)red++;if(b>90&&b>r*1.5&&b>g*1.15)blue++;hash=Math.imul(hash^r,16777619);hash=Math.imul(hash^g,16777619);hash=Math.imul(hash^b,16777619);}\n return {red,blue,hash:hash>>>0,ms:performance.now()-start};\n}\nwindow.runSparkProbe=async()=>{\n const baseline=await draw(0,false),center=await draw(0,true),right=await draw(.8,true),repeat=await draw(0,true);\n const checks={meshVisible:baseline.red>1000,splatVisible:center.blue>baseline.blue+1000,opaqueMeshPreserved:center.red>=baseline.red*.98,viewChanges:right.hash!==center.hash,repeatedViewStable:repeat.hash===center.hash};\n const report={version:28,kind:'synthetic-depth-and-offline-sort',splats:mesh.numSplats,width:W,height:H,checks,baseline,center,right,repeat,pass:Object.values(checks).every(Boolean),photorealism:'NOT TESTED',android:'NOT TESTED'};\n return report;\n};\nwindow.cleanupSparkProbe=()=>{scene.remove(mesh,spark,object);mesh.dispose();spark.dispose();object.geometry.dispose();object.material.dispose();renderer.dispose();};\n";
let server,browser;
try{
 await build({stdin:{contents:code,resolveDir:prefix,sourcefile:'spark-probe.js'},nodePaths:[modules],bundle:true,platform:'browser',format:'esm',target:'es2022',outfile:join(tmp,'probe.js')});
 const js=await readFile(join(tmp,'probe.js'));
 const html='<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#20242a}canvas{display:block;max-height:100vh;max-width:100vw}</style><script type="module" src="/probe.js"></script>';
 server=createServer((req,res)=>{
  if(req.url==='/'){res.setHeader('Content-Type','text/html; charset=utf-8');res.end(html);}
  else if(req.url==='/probe.js'){res.setHeader('Content-Type','text/javascript');res.end(js);}
  else{res.statusCode=404;res.end();}
 });
 await new Promise((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',ok);});
 const origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({executablePath:chrome,headless:true,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:720,height:1280},deviceScaleFactor:1});
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.route('**/*',route=>{const u=new URL(route.request().url());return u.origin===origin||['blob:','data:'].includes(u.protocol)?route.continue():route.abort();});
 await page.goto(origin);await page.waitForFunction(()=>typeof window.runSparkProbe==='function',{},{timeout:120000});
 const report=await page.evaluate(()=>window.runSparkProbe());
 await page.screenshot({path:join(out,'spark-v28-frame.png')});
 const result={...report,errors,backend:'Chromium software GPU / NOT physical Android',pass:report.pass&&!errors.length};
 await writeFile(join(out,'spark-v28-report.json'),JSON.stringify(result,null,2));
 await page.evaluate(()=>window.cleanupSparkProbe());
 if(!result.pass)throw Error('Spark GPU probe failed; inspect report');
 console.log('PASS Spark mixed-render probe',JSON.stringify(result));
}finally{await browser?.close();if(server)await new Promise(ok=>server.close(ok));await rm(tmp,{recursive:true,force:true});}
