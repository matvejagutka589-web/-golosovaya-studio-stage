// Build-time only. No WASM is shipped to mobile clients.
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {readFile,writeFile,copyFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
import {loadAraEnvironment} from '../vendor/ara-pilot/runtime/environment-v13.mjs';
import {travelGeometry} from '../vendor/ara-pilot/runtime/travel-v18.mjs';
import {routeClear,pathLength,freeFloorTriangles} from './ara-cine-v24-path.mjs';
const packageRoot=resolve(process.argv[2]),require=createRequire(packageRoot+'/package.json');
const {init,NavMeshQuery}=await import(pathToFileURL(require.resolve('@recast-navigation/core')).href);
const {generateSoloNavMesh}=await import(pathToFileURL(require.resolve('@recast-navigation/generators')).href);
await init();
globalThis.self=globalThis;globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});
const base='vendor/ara-pilot/pilot/environments-v13',json=async p=>JSON.parse(await readFile(p,'utf8')),catalog=await json(base+'/catalog.json');
const loader=new GLTFLoader(),load=async p=>{const b=await readFile(p);return loader.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');};
const output={version:24,backend:'recast-navigation-0.43.1',environments:{},stats:{environments:0,meshes:0,routes:0,detours:0}};
for(const row of catalog.environments){
 const env=await loadAraEnvironment(T,{loadAsync:load},base,row.id,{fetchJson:json,textureLoader:{loadAsync:async p=>{await readFile(p);return new T.Texture();}}});
 const {bounds,obstacles}=travelGeometry(T,env),limit=env.manifest.indoor?4:7;
 const records=[[],[]];output.environments[row.id]=records;output.stats.environments++;
 const {positions,indices}=freeFloorTriangles(bounds,obstacles);
 if(!indices.length)continue;
 const result=generateSoloNavMesh(positions,indices,{cs:.10,ch:.05,walkableSlopeAngle:45,walkableHeight:36,walkableClimb:1,walkableRadius:4,minRegionArea:0,mergeRegionArea:0,maxSimplificationError:.8});
 if(!result.success){console.warn('Recast no mesh',row.id,result.error);continue;}
 output.stats.meshes++;const mesh=result.navMesh,query=new NavMeshQuery(mesh);
 try{
  for(let i=0;i<2;i++){
   const s=env.manifest.characterSlots[i],other=env.manifest.characterSlots[1-i],start=[s.position[0],s.position[2]],partner=[other.position[0],other.position[2]];
   const blockers=[...obstacles,{min:partner.map(v=>v-.36),max:partner.map(v=>v+.36)}];
   // Deterministic destinations around each authored starting slot, not random.
   for(const angle of [0,.45,-.45,.9,-.9,1.57,-1.57,2.35,-2.35,Math.PI])for(const distance of [limit*.4,limit*.65,limit*.85]){
    const yaw=s.facingYawRad+angle,end=[start[0]+Math.sin(yaw)*distance,start[1]+Math.cos(yaw)*distance];
    const res=query.computePath({x:start[0],y:0,z:start[1]},{x:end[0],y:0,z:end[1]},{halfExtents:{x:.32,y:1,z:.32}});
    if(!res.success||res.path.length<2)continue;
    const p=res.path.map(p=>[p.x,p.z]);
    if(Math.hypot(p[0][0]-start[0],p[0][1]-start[1])>.025||Math.hypot(p.at(-1)[0]-end[0],p.at(-1)[1]-end[1])>.20)continue;
    p[0]=start.slice();
    if(!routeClear(p,bounds,blockers)||pathLength(p)>limit||pathLength(p)<.65)continue;
    records[i].push(p);output.stats.routes++;if(p.length>2)output.stats.detours++;
   }
  }
 }finally{query.destroy?.();mesh.destroy();}
}
if(!output.stats.routes)throw Error('Recast returned zero validated routes');
const out='vendor/ara-pilot/runtime/recast-v24-routes.mjs';
await writeFile(out,'export default '+JSON.stringify(output)+';\n');
// Retain actual package license files in public assets, although no runtime code is shipped.
for(const n of ['core','generators','wasm'])await copyFile(resolve(packageRoot,'node_modules/@recast-navigation',n,'LICENSE'),'vendor/ara-pilot/pilot/RECAST-'+n.toUpperCase()+'-LICENSE.txt');
console.log('PASS Recast build-time routes',JSON.stringify(output.stats));
