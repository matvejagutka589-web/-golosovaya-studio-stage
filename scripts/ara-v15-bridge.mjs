import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {RGBELoader} from 'three/addons/loaders/RGBELoader.js';
import {createPilot} from './pilot-runtime.mjs';
import {applyAraEnvironmentLighting,frameAraEnvironment} from './environment-v13.mjs';
import {validateAraFilm,araFilmBeat,araSelectionKey,araProofMatches} from './timeline-v15.mjs';
export {validateAraFilm,araFilmBeat,araProofMatches};
let state=null,pending=null,renderer=null,castCatalog=null;
function manualSelection(){
 const q=new URLSearchParams(location.search);
 return {cast:[q.get('actor1')||'athletic-man',q.get('actor2')||'businesswoman'],motions:[q.get('motion1')||'auto',q.get('motion2')||'auto'],environment:q.get('environment')||'env_apartment',camera:q.get('camera')||'auto'};
}
function disposeScene(scene){
 if(!scene)return;
 const geometries=new Set(),materials=new Set(),textures=new Set(),skeletons=new Set(),shadows=new Set();
 scene.traverse(o=>{if(o.geometry)geometries.add(o.geometry);if(o.skeleton)skeletons.add(o.skeleton);if(o.shadow)shadows.add(o.shadow);for(const m of Array.isArray(o.material)?o.material:[o.material])if(m){materials.add(m);for(const v of Object.values(m))if(v?.isTexture)textures.add(v);}});
 for(const t of [scene.environment,scene.background])if(t?.isTexture)textures.add(t);
 for(const s of skeletons)s.dispose();for(const s of shadows)s.dispose?.();for(const g of geometries)g.dispose();for(const m of materials)m.dispose();for(const t of textures)t.dispose();scene.clear();
 renderer?.renderLists.dispose();
}
function ensureRenderer(){
 if(renderer&&!renderer.getContext().isContextLost())return renderer;
 if(renderer){renderer.dispose();renderer=null;}
 renderer=new T.WebGLRenderer({antialias:true,alpha:false,preserveDrawingBuffer:true});
 renderer.setPixelRatio(1);renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
 return renderer;
}
export const araPilotReady=()=>!!state&&!!renderer&&!renderer.getContext().isContextLost();
export async function prepareAraPilot(selection=null){
 const spec=selection||manualSelection(),key=araSelectionKey(spec);
 if(araPilotReady()&&state.key===key)return state;
 if(pending){await pending;return prepareAraPilot(spec);}
 pending=(async()=>{
  // Dispose previous scene before loading the next: one active scene and one GL context.
  const old=state;state=null;if(old)disposeScene(old.scene);
  const scene=new T.Scene();let hdr=null;
  try{
   const r=ensureRenderer();r.toneMappingExposure=.88;scene.background=new T.Color('#151719');
   if(!castCatalog){const resp=await fetch('/integrated-pilot/cast/catalog.json');if(!resp.ok)throw Error('Ara cast catalog HTTP '+resp.status);castCatalog=new Set((await resp.json()).characters.map(a=>a.id));}
   if(spec.cast.some(id=>!castCatalog.has(id))||!['auto','wide','medium','portrait'].includes(spec.camera))throw Error('Ara invalid cast or camera');
   const pilot=await createPilot({T,loader:new GLTFLoader(),scene,base:'/integrated-pilot',lod:1,cast:spec.cast,motions:spec.motions,environmentId:spec.environment});
   hdr=await new RGBELoader().loadAsync(pilot.env.hdrPath);applyAraEnvironmentLighting(T,r,scene,pilot.env,hdr);
   if(pilot.actors.map(a=>a.id).join(',')!==spec.cast.join(','))throw Error('Ara cast mismatch');
   const camera=new T.PerspectiveCamera(39,9/16,.05,50);
   const gl=r.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');
   state={key,renderer:r,scene,camera,pilot,motions:spec.motions.slice(),environmentId:spec.environment,cameraMode:spec.camera,rendererName:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),releaseExportBuffers(w,h){r.setSize(w,h,false)},profileSnapshot(){return {mode:'ara-pilot-v15',triangles:r.info.render.triangles,actors:pilot.actors.map(a=>a.id),environment:spec.environment}}};
   return state;
  }catch(e){if(hdr&&scene.environment!==hdr)hdr.dispose();disposeScene(scene);throw e;}
 })().finally(()=>{pending=null});return pending;
}
export function araPilotWorld(){if(!araPilotReady())throw Error('Ara pilot not loaded');return state;}
export async function prepareAraFilmFrame(film,t){
 const beat=araFilmBeat(film,t);
 if(!araPilotReady()||state.key!==araSelectionKey(beat))await prepareAraPilot(beat);
 return beat;
}
export function drawAraPilot(engine,t){
 engine._araPilotProof=null;engine._rendererUsed=null;
 const w=araPilotWorld(),{renderer:r,scene,camera,pilot,motions,environmentId,cameraMode}=w;
 const {width,height}=engine.canvas;if(r.getContext().isContextLost())throw Error('Ara WebGL context lost');
 if(r.domElement.width!==width||r.domElement.height!==height)r.setSize(width,height,false);
 if(camera.aspect!==width/height){camera.aspect=width/height;camera.updateProjectionMatrix();}
 const total=Math.max(6,Math.min(60,Number(engine.options.duration)||6)),actual=Math.max(0,Math.min(total,Number(t)||0)),film=engine.options.plan?.araFilm;
 const beat=film?araFilmBeat(film,actual):null;
 if(beat&&w.key!==araSelectionKey(beat))throw Error('Ara film: wrong episode loaded');
 const local=beat?actual-beat.start:actual,span=beat?beat.end-beat.start:total,phase=Math.max(0,Math.min(6,local/span*6));
 const energy=.2*(engine.speechOpenAt(Math.max(0,actual-.04))||0)+.6*(engine.speechOpenAt(actual)||0)+.2*(engine.speechOpenAt(Math.min(total,actual+.04))||0);
 pilot.drawAt(local,energy,phase);frameAraEnvironment(T,camera,pilot.actors,phase,cameraMode);
 r.render(scene,camera);if(r.info.render.triangles<=0)throw Error('Ara pilot empty scene');
 const c=engine.c;c.setTransform(1,0,0,1,0,0);c.drawImage(r.domElement,0,0,width,height);
 engine._directFrameSource=null;engine._cameraProof=null;engine._rendererUsed='three-asset-v1';
 engine._araPilotProof={renderer:'three-ara-pilot-v1',actors:pilot.actors.map(a=>a.id),motions:motions.slice(),environmentId,cameraMode,episode:beat?.index??null,time:actual,triangles:r.info.render.triangles};
}
