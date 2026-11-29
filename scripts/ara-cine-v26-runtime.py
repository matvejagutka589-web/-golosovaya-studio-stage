"""V26: optional mobile HDR postprocessing; preserve V25 actors and V22 camera."""
from pathlib import Path
import hashlib,subprocess
root=Path.cwd();vendor=root/'vendor/ara-pilot'
if not (vendor/'pilot/environments-v13/catalog.json').exists():raise SystemExit(0)
def patch(path,pairs):
 s=path.read_text()
 for a,b in pairs:
  if s.count(a)!=1:raise SystemExit('Cine V26 anchor mismatch: '+a[:150])
  s=s.replace(a,b,1)
 path.write_text(s)
module=vendor/'runtime/post-v26.mjs'
module.write_text(r'''// Mobile cinematic postprocessing, one HDR color/depth target and one fullscreen pass.
// The scene is rendered once. Three.js applies ACES and sRGB on the final screen pass.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function postBudget(w,h,maxTexture,memory){
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1)return false;
 return w*h<=2073600&&Math.max(w,h)<=maxTexture&&!(memory>0&&memory<3);
}
export function focusDepth(camera,actors,shot,T){
 const indices=shot.shot==='wide'?actors.map((_,i)=>i):[shot.focus??0];
 let furthest=0;
 camera.updateMatrixWorld(true);
 for(const i of indices){
  const head=actors[i]?.root.getObjectByName('Head');
  if(head){const p=head.getWorldPosition(new T.Vector3()).applyMatrix4(camera.matrixWorldInverse);furthest=Math.max(furthest,-p.z);}
 }
 return furthest>0?clamp(furthest+.5,camera.near+.1,camera.far-.1):camera.far;
}
const fragment=`
 varying vec2 vUv;
 uniform sampler2D colorMap;
 uniform sampler2D depthMap;
 uniform vec2 texel;
 uniform float nearPlane,farPlane,focusFar,blurGain,gradeGain;
 #include <packing>
 float depthAt(vec2 p){return -perspectiveDepthToViewZ(texture2D(depthMap,p).x,nearPlane,farPlane);}
 void main(){
  vec3 col=texture2D(colorMap,vUv).rgb;
  float depth=depthAt(vUv);
  float bg=smoothstep(focusFar,focusFar+2.0,depth)*blurGain;
  if(bg>.001){
   vec3 accum=col*2.0;float total=2.0;
   vec2 stepUV=texel*(1.0+bg*3.0);
   for(int i=0;i<4;i++){
    vec2 axis=i==0?vec2(1.,0.):i==1?vec2(-1.,0.):i==2?vec2(0.,1.):vec2(0.,-1.);
    vec2 uv=clamp(vUv+axis*stepUV,texel*.5,vec2(1.)-texel*.5);
    float other=depthAt(uv);
    float weight=smoothstep(focusFar,focusFar+.65,other)*(1.0-smoothstep(.4,2.0,abs(depth-other)));
    accum+=texture2D(colorMap,uv).rgb*weight;total+=weight;
   }
   col=mix(col,accum/total,bg*.75);
  }
  float lum=dot(col,vec3(.2126,.7152,.0722));
  vec3 graded=mix(vec3(lum),col,.97);
  graded*=mix(vec3(.99,1.005,1.018),vec3(1.025,1.006,.98),smoothstep(.06,.65,lum));
  vec2 p=(vUv-.5)*vec2(1.,.90);
  float vignette=1.0-.065*smoothstep(.24,.67,length(p));
  col=mix(col,graded*vignette,gradeGain);
  gl_FragColor=vec4(max(col,vec3(0.)),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`;
export function createCinePost(T,r){
 let target=null,material=null,quad=null,scene=null,camera=null,disabled=null;
 function release(){
  if(target){target.dispose();target=null;}
  material?.dispose();quad?.geometry.dispose();material=null;quad=null;scene=null;camera=null;
 }
 function init(w,h){
  if(target&&target.width===w&&target.height===h)return;
  release();
  target=new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType,format:T.RGBAFormat,depthBuffer:true,stencilBuffer:false,minFilter:T.LinearFilter,magFilter:T.LinearFilter});
  target.texture.colorSpace=T.LinearSRGBColorSpace;
  target.depthTexture=new T.DepthTexture(w,h,T.UnsignedIntType);
  target.depthTexture.minFilter=T.NearestFilter;target.depthTexture.magFilter=T.NearestFilter;
  material=new T.ShaderMaterial({uniforms:{colorMap:{value:target.texture},depthMap:{value:target.depthTexture},texel:{value:new T.Vector2(1/w,1/h)},nearPlane:{value:.05},farPlane:{value:50},focusFar:{value:4},blurGain:{value:0},gradeGain:{value:1}},vertexShader:'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:fragment,depthTest:false,depthWrite:false,toneMapped:true});
  quad=new T.Mesh(new T.PlaneGeometry(2,2),material);quad.frustumCulled=false;
  scene=new T.Scene();scene.add(quad);camera=new T.Camera();
 }
 function direct(world,view,reason){
  r.setRenderTarget(null);r.render(world,view);
  return {mode:'direct',reason,triangles:r.info.render.triangles};
 }
 return {release,render(world,view,pilot,shot,w,h,enabled=true){
  if(!enabled){release();return direct(world,view,'manual-off');}
  const gl=r.getContext();
  if(gl.isContextLost())throw Error('Ara WebGL context lost');
  if(disabled)return direct(world,view,disabled);
  if(!postBudget(w,h,r.capabilities.maxTextureSize,Number(globalThis.navigator?.deviceMemory)||0)){release();return direct(world,view,'mobile-budget');}
  if(!r.extensions.has('EXT_color_buffer_float'))return direct(world,view,'hdr-target-unsupported');
  const previous=r.debug.onShaderError;
  try{
   // Convert shader compile/link failures into a controlled direct-render fallback.
   r.debug.onShaderError=()=>{throw Error('Cine V26 shader compilation/link failed');};
   init(w,h);
   r.setRenderTarget(target);
   if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Cine V26 framebuffer incomplete');
   r.clear();r.render(world,view);
   const triangles=r.info.render.triangles;
   if(!(triangles>0))throw Error('Ara pilot empty scene');
   const focus=focusDepth(view,pilot.actors,shot,T),u=material.uniforms;
   u.nearPlane.value=view.near;u.farPlane.value=view.far;u.focusFar.value=focus;
   u.blurGain.value=shot.shot==='portrait'?.72:shot.shot==='medium'?.43:0;
   r.setRenderTarget(null);r.clear();r.render(scene,camera);
   return {mode:'hdr-cine-v26',triangles,focusFar:focus,backgroundBlur:u.blurGain.value};
  }catch(e){
   if(gl.isContextLost())throw e;
   disabled=String(e.message||e).slice(0,150);
   r.setRenderTarget(null);release();
   return direct(world,view,disabled);
  }finally{r.debug.onShaderError=previous;}
 }};
}
''')
bridge=vendor/'runtime/studio-bridge.mjs'
patch(bridge,[
 ("import {actingVoice,explicitEmotion,performGesture} from './acting-v25.mjs';","import {actingVoice,explicitEmotion,performGesture} from './acting-v25.mjs';\nimport {createCinePost} from './post-v26.mjs';"),
 ("const old=state;state=null;if(old)disposeScene(old.scene);","const old=state;state=null;if(old){old.post?.release();disposeScene(old.scene);}"),
 ("state={key,renderer:r,scene,camera,pilot,look,motions:","state={key,renderer:r,scene,camera,pilot,look,post:createCinePost(T,r),motions:"),
 ("releaseExportBuffers(w,h){r.setSize(w,h,false)}","releaseExportBuffers(w,h){state?.post?.release();r.setSize(w,h,false)}"),
 ("r.render(scene,camera);if(r.info.render.triangles<=0)throw Error('Ara pilot empty scene');","const post=w.lastPost=w.post.render(scene,camera,pilot,shot,width,height,new URLSearchParams(location.search).get('post')!=='0');if(post.triangles<=0)throw Error('Ara pilot empty scene');"),
 ("mode:'ara-pilot-v25-acting'","mode:'ara-pilot-v26-cine-post'"),
 ("triangles:r.info.render.triangles,actors:","triangles:state?.lastPost?.triangles??r.info.render.triangles,post:state?.lastPost??null,actors:"),
 ("triangles:r.info.render.triangles};\n}","post,triangles:post.triangles};\n}")
])
ui=root/'web/video-editor/motion-lab-ui.js'
patch(ui,[("ARA CINE V25 · актёрская игра и прямая речь","ARA CINE V26 · кинематографическая постобработка"),("url.searchParams.set('v','25');","url.searchParams.set('v','26');")])
s=ui.read_text().replace('ara-pilot-25','ara-pilot-26').replace('golosovaya-ara-v25-','golosovaya-ara-v26-').replace('ara-v25-qa-','ara-v26-qa-');ui.write_text(s)
html=root/'web/video-editor/index.html';html.write_text(html.read_text().replace('ara-pilot-25','ara-pilot-26'))
parent=root/'web/video-workspace.js';parent.write_text(parent.read_text().replace('araPilot=1&v=25','araPilot=1&v=26'))
export=root/'web/video-editor/motion-offline-export.js'
patch(export,[
 ("version:39,checkpointVersion","version:40,checkpointVersion"),
 ("blockedTravelFrames:0}","blockedTravelFrames:0,postFrames:0,postFallbackFrames:0}"),
 ("resume.version!==21","resume.version!==26"),
 ("a.cameraWarnings,a.blockedTravelFrames","a.cameraWarnings,a.blockedTravelFrames,a.postFrames,a.postFallbackFrames"),
 ("b.blockedTravelFrames=a.blockedTravelFrames;","b.blockedTravelFrames=a.blockedTravelFrames;b.postFrames=a.postFrames;b.postFallbackFrames=a.postFallbackFrames;"),
 ("if(Array.isArray(p.travel)&&p.travel.some(v=>v?.blocked))b.blockedTravelFrames++;","if(Array.isArray(p.travel)&&p.travel.some(v=>v?.blocked))b.blockedTravelFrames++;if(p.post?.mode==='hdr-cine-v26')b.postFrames++;else b.postFallbackFrames++;"),
 ("return {version:21,count,fps,checked,complete:","return {version:26,count,fps,checked,complete:")
])
manifest=vendor/'PAYLOAD-SHA256.txt';rows=[];seen=False
for line in manifest.read_text().splitlines():
 h,p=line.split('  payload/',1)
 if p=='runtime/studio-bridge.mjs':h=hashlib.sha256(bridge.read_bytes()).hexdigest();seen=True
 rows.append(h+'  payload/'+p)
if not seen:raise SystemExit('Cine V26 bridge hash missing')
rows.append(hashlib.sha256(module.read_bytes()).hexdigest()+'  payload/runtime/post-v26.mjs')
manifest.write_text('\n'.join(rows)+'\n')
for p in [module,bridge,export]:subprocess.run(['node','--check',str(p)],check=True)
test=r'''import assert from 'node:assert/strict';
import {postBudget} from './vendor/ara-pilot/runtime/post-v26.mjs';
assert.equal(postBudget(720,1280,4096,4),true);
assert.equal(postBudget(1080,1920,4096,4),true);
assert.equal(postBudget(1080,1920,1024,4),false);
assert.equal(postBudget(720,1280,4096,2),false);
assert.equal(postBudget(2160,3840,4096,8),false);
assert.equal(postBudget(0,1280,4096,4),false);
console.log('PASS V26 mobile pixel/texture budget (not GPU verification)');'''
subprocess.run(['node','--input-type=module','-e',test],check=True)
print('PASS V26 installer; actual shader, frame timing and Android NOT TESTED until physical render')
