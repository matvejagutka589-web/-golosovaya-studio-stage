/* Studio 3D v1. Native WebGL, no external libraries, downloads, keys or APIs.
   Procedural articulated meshes, perspective camera, world-space props.
   The existing 2D canvas remains the single preview/export surface. */
(()=>{'use strict';
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t,smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
const sub=(a,b)=>a.map((x,i)=>x-b[i]),add=(a,b)=>a.map((x,i)=>x+b[i]),mul=(a,s)=>a.map(x=>x*s),dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],unit=a=>mul(a,1/(Math.hypot(...a)||1));
const matrix=(a,b)=>{const m=new Float32Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let k=0;k<4;k++)m[c*4+r]+=a[k*4+r]*b[c*4+k];return m;};
function view(eye,target){const z=unit(sub(eye,target)),x=unit(cross([0,1,0],z)),y=cross(z,x);return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1]);}
function perspective(aspect,fov){const f=1/Math.tan(fov/2),n=.1,r=90;return new Float32Array([f/aspect,0,0,0,0,f,0,0,0,0,(r+n)/(n-r),-1,0,0,2*r*n/(n-r),0]);}
const rgb=h=>{const n=parseInt(h.replace('#',''),16);return [(n>>16&255)/255,(n>>8&255)/255,(n&255)/255];};
function model(p,s,yaw=0,basis=null){const x=basis?.[0]||[Math.cos(yaw),0,-Math.sin(yaw)],y=basis?.[1]||[0,1,0],z=basis?.[2]||[Math.sin(yaw),0,Math.cos(yaw)];return new Float32Array([...mul(x,s[0]),0,...mul(y,s[1]),0,...mul(z,s[2]),0,...p,1]);}
// A smooth elliptical ring mesh, shared by sculpted heads, garments and shoes.
// Profile rows are [height, half-width, half-depth, depth-offset].
function ringMesh(rows,segments=24){
 const rings=rows.map(([y,rx,rz,d=0])=>Array.from({length:segments},(_,j)=>{const a=j*2*Math.PI/segments;return [rx*Math.cos(a),y,rz*Math.sin(a)+d];}));
 const out=[];
 const n=(i,j)=>{const r=rings[i],prev=rings[Math.max(0,i-1)],next=rings[Math.min(rings.length-1,i+1)];return unit(cross(sub(next[j],prev[j]),sub(r[(j+1)%segments],r[(j+segments-1)%segments])));};
 for(let i=0;i<rings.length-1;i++)for(let j=0;j<segments;j++){const k=(j+1)%segments;for(const [row,col] of [[i,j],[i+1,j],[i+1,k],[i,j],[i+1,k],[i,k]])out.push(...rings[row][col],...n(row,col));}
 return new Float32Array(out);
}
const profiles={
 head:[[-.50,.015,.025,.02],[-.43,.22,.29,.035],[-.30,.35,.39,.025],[-.10,.46,.46,0],[.13,.48,.46,-.01],[.34,.38,.39,-.025],[.47,.19,.22,-.03],[.50,.01,.01,-.03]],
 jacket:[[-.50,.34,.40,0],[-.40,.40,.46,0],[-.15,.38,.43,.015],[.12,.46,.49,.01],[.31,.50,.45,0],[.43,.38,.32,0],[.50,.17,.20,0]],
 pants:[[-.50,.30,.32,0],[-.28,.44,.44,0],[.13,.49,.50,0],[.40,.42,.41,0],[.50,.32,.35,0]],
 shoe:[[-.50,.32,.38,.03],[-.39,.48,.49,.04],[.08,.49,.50,.04],[.36,.36,.32,-.08],[.50,.22,.20,-.13]],
 haircap:[[-.50,.34,.40,-.03],[-.28,.49,.48,-.025],[.05,.50,.50,-.025],[.30,.38,.40,-.03],[.47,.20,.22,-.03],[.50,.01,.01,-.03]]
};
function terrainMesh(type){
 const pts=[],out=[],N=type==='ridge'?12:8;
 for(let j=0;j<=N;j++){const row=[];for(let i=0;i<=N;i++){
  const x=i/N-.5,z=j/N-.5,r=Math.hypot(x*1.8,z*1.8),q=Math.sin(i*17.13+j*57.31)*43758.5453,rand=q-Math.floor(q);
  let y=type==='ridge'?Math.max(0,1-r)*(.62+.32*rand)+Math.max(0,1-Math.abs(x)*3)*.11*(.5-Math.abs(z)):Math.max(0,1-r)*(.21+.14*rand);
  if(i===0||i===N||j===0||j===N)y=0;row.push([x,y,z]);}pts.push(row);}
 const tri=(a,b,c)=>{const n=unit(cross(sub(b,a),sub(c,a)));for(const p of [a,b,c])out.push(...p,...n);};
 for(let j=0;j<N;j++)for(let i=0;i<N;i++){const a=pts[j][i],b=pts[j+1][i],c=pts[j+1][i+1],d=pts[j][i+1];tri(a,b,c);tri(a,c,d);}
 return new Float32Array(out);
}
function geometry(type){
 if(type==='ridge'||type==='rock')return terrainMesh(type);
 if(profiles[type])return ringMesh(profiles[type]);const out=[],emit=(p,n)=>out.push(...p,...n),tri=(a,b,c,n)=>{emit(a,n);emit(b,n);emit(c,n);};
 if(type==='box'){for(const [n,u,v] of [[[1,0,0],[0,1,0],[0,0,1]],[[-1,0,0],[0,1,0],[0,0,-1]],[[0,1,0],[0,0,1],[1,0,0]],[[0,-1,0],[0,0,1],[-1,0,0]],[[0,0,1],[1,0,0],[0,1,0]],[[0,0,-1],[-1,0,0],[0,1,0]]]){const p=(x,y)=>add(mul(n,.5),add(mul(u,x),mul(v,y)));tri(p(-.5,-.5),p(.5,-.5),p(.5,.5),n);tri(p(-.5,-.5),p(.5,.5),p(-.5,.5),n);}}
 else if(type==='sphere'){const at=(i,j)=>{const a=i*Math.PI/12,b=j*Math.PI*2/20;return [Math.sin(a)*Math.cos(b),Math.cos(a),Math.sin(a)*Math.sin(b)];};for(let i=0;i<12;i++)for(let j=0;j<20;j++){const a=at(i,j),b=at(i+1,j),c=at(i+1,j+1),d=at(i,j+1);for(const n of [a,b,c,a,c,d])emit(mul(n,.5),n);}}
 else {const top=type==='cone'?0:.5;for(let j=0;j<20;j++){const a=j*Math.PI/10,b=(j+1)*Math.PI/10,A=[Math.cos(a)*.5,-.5,Math.sin(a)*.5],B=[Math.cos(b)*.5,-.5,Math.sin(b)*.5],C=[Math.cos(b)*top,.5,Math.sin(b)*top],D=[Math.cos(a)*top,.5,Math.sin(a)*top];const n=unit([Math.cos((a+b)/2),type==='cone'?.5:0,Math.sin((a+b)/2)]);tri(A,B,C,n);tri(A,C,D,n);tri([0,-.5,0],B,A,[0,-1,0]);if(top)tri([0,.5,0],D,C,[0,1,0]);}}
 return new Float32Array(out);}
function ortho(l,r,b,t,n,f){return new Float32Array([2/(r-l),0,0,0,0,2/(t-b),0,0,0,0,-2/(f-n),0,-(r+l)/(r-l),-(t+b)/(t-b),-(f+n)/(f-n),1]);}
const VS='attribute vec3 p;attribute vec3 n;uniform mat4 vp,m,lightVP;varying vec3 N,W;varying vec4 L;void main(){vec4 w=m*vec4(p,1.);W=w.xyz;L=lightVP*w;vec3 a=m[0].xyz,b=m[1].xyz,c=m[2].xyz;N=normalize(a*n.x/max(dot(a,a),.00001)+b*n.y/max(dot(b,b),.00001)+c*n.z/max(dot(c,c),.00001));gl_Position=vp*w;}';
const DEPTH_VS='attribute vec3 p;uniform mat4 vp,m;void main(){gl_Position=vp*m*vec4(p,1.);}';
// Encode depth into RG, independent of optional depth-texture extensions.
const DEPTH_FS='precision mediump float;void main(){float z=min(gl_FragCoord.z,.99998);vec2 enc=fract(z*vec2(1.,255.));enc.x-=enc.y/255.;gl_FragColor=vec4(enc,0.,1.);}';
const FS=`precision mediump float;
varying vec3 N,W;varying vec4 L;
uniform vec3 col,sky,eye,key,keyTint,fillTint;
uniform float unlit,rough,metal,shadowEnabled,texel,depthOutput;
uniform sampler2D shadowMap;
float depthAt(vec2 uv){vec2 a=texture2D(shadowMap,uv).rg;return a.x+a.y/255.;}
float visibility(vec3 n,vec3 k){
 vec3 v=L.xyz/L.w*.5+.5;
 if(shadowEnabled<.5||v.x<.003||v.x>.997||v.y<.003||v.y>.997||v.z<0.||v.z>1.)return 1.;
 float bias=.0015+.003*(1.-max(dot(n,k),0.)),result=0.;
 for(int i=-1;i<=1;i++){for(int j=-1;j<=1;j++){float d=depthAt(v.xy+vec2(float(i),float(j))*texel*1.35);result+=step(v.z-bias,d);}}
 return result/9.;
}
void main(){
 vec3 n=normalize(N),k=normalize(key),v=normalize(eye-W),h=normalize(k+v);
 float ndl=max(dot(n,k),0.),vis=visibility(n,k),hemi=.5+.5*n.y;
 float spec=pow(max(dot(n,h),0.),mix(88.,7.,rough))*(1.-rough)*(.10+.45*metal)*vis;
 float rim=pow(1.-max(dot(n,v),0.),3.)*.075;
 float ambient=.32+.22*hemi,oc=clamp(W.y*.85+.68,.54,1.);
 vec3 base=col*(fillTint*ambient*oc+keyTint*ndl*(.12+.70*vis));
 base+=keyTint*spec+fillTint*rim;
 // Fine stable surface variation; no animated noise or screen-space flicker.
 float grain=sin(W.x*29.+W.z*23.)*sin(W.y*31.+W.z*17.);
 base*=1.+grain*.018*rough;
 base=mix(base,col,unlit);
 float haze=smoothstep(9.,33.,length(eye-W));
 gl_FragColor=vec4(clamp(mix(base,sky,haze),0.,1.),mix(1.,clamp(length(eye-W)/24.,0.,1.),depthOutput));
}`;
const POST_VS='attribute vec2 p;varying vec2 uv;void main(){uv=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
const POST_FS=`precision mediump float;varying vec2 uv;uniform sampler2D image;uniform vec2 pixel;uniform float focus,aperture;
void main(){
 vec4 center=texture2D(image,uv);
 float coc=smoothstep(.055,.29,abs(center.a-focus))*aperture;
 vec3 sum=center.rgb*4.;float weight=4.;
 for(int i=0;i<8;i++){
  float angle=float(i)*.785398;
  vec2 offset=vec2(cos(angle),sin(angle))*pixel*coc*4.0;
  vec4 sampleColor=texture2D(image,clamp(uv+offset,vec2(.001),vec2(.999)));
  float w=1.-smoothstep(.015,.065,abs(sampleColor.a-center.a));
  sum+=sampleColor.rgb*w;weight+=w;
 }
 vec3 c=sum/weight;
 // Very subtle optical falloff, not a black frame.
 float vignette=1.-.10*smoothstep(.28,.73,length((uv-.5)*vec2(.85,1.)));
 c*=vignette;gl_FragColor=vec4(c,1.);
}`;
function material(type,col){
 const cloth=['jacket','pants','haircap','limb'].includes(type);
 return cloth?[.86,0]:type==='head'?[.72,0]:type==='shoe'?[.47,0]:['#435c60','#465d66','#374c55','#536a73'].includes(col)?[.30,.55]:[.68,0];
}
function lighting(id,weather){
 const indoor=!['alley','station','bridge','square','beach','mountain','river','forest','park'].includes(id);
 if(weather==='rain'||weather==='storm')return {key:[.15,1,.55],warm:[.83,.93,1.08],fill:[.81,.94,1.11]};
 if(weather==='sunset')return {key:[.95,.63,.55],warm:[1.19,.89,.60],fill:[.72,.85,1.10]};
 if(id==='basement'||id==='archive')return {key:[-.60,1,.85],warm:[1.17,1.02,.76],fill:[.78,.86,1.02]};
 if(id==='server-room'||id==='laboratory')return {key:[-.55,1,.85],warm:[.96,1.04,1.08],fill:[.80,.96,1.13]};
 return {key:indoor?[-.6,1,.9]:[-.8,1,.65],warm:[1.10,1.02,.87],fill:[.86,.94,1.06]};
}
let shared=null;
class World{
 constructor(){
  this.canvas=document.createElement('canvas');const g=this.g=this.canvas.getContext('webgl',{alpha:false,antialias:true,preserveDrawingBuffer:true});if(!g)throw Error('3D требует WebGL. Выбери резервный 2D режим.');
  const compile=(type,src)=>{let sh=g.createShader(type);g.shaderSource(sh,src);g.compileShader(sh);if(!g.getShaderParameter(sh,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(sh));return sh;};
  const program=(vs,fs)=>{const p=g.createProgram(),a=compile(g.VERTEX_SHADER,vs),b=compile(g.FRAGMENT_SHADER,fs);g.attachShader(p,a);g.attachShader(p,b);g.linkProgram(p);g.deleteShader(a);g.deleteShader(b);if(!g.getProgramParameter(p,g.LINK_STATUS))throw Error(g.getProgramInfoLog(p));return p;};
  this.p=program(VS,FS);this.depth=program(DEPTH_VS,DEPTH_FS);this.loc={};for(const k of ['vp','m','col','sky','eye','key','unlit','lightVP','keyTint','fillTint','rough','metal','shadowEnabled','shadowMap','texel','depthOutput'])this.loc[k]=g.getUniformLocation(this.p,k);
  this.dloc={vp:g.getUniformLocation(this.depth,'vp'),m:g.getUniformLocation(this.depth,'m')};this.dp=g.getAttribLocation(this.depth,'p');this.a=[g.getAttribLocation(this.p,'p'),g.getAttribLocation(this.p,'n')];
  this.mesh={};for(const k of ['box','sphere','cylinder','cone','ridge','rock',...Object.keys(profiles)]){const data=geometry(k),buf=g.createBuffer();g.bindBuffer(g.ARRAY_BUFFER,buf);g.bufferData(g.ARRAY_BUFFER,data,g.STATIC_DRAW);this.mesh[k]={buf,count:data.length/6,data};}
  this.dynamic=g.createBuffer();this.setCache=new Map();g.enable(g.DEPTH_TEST);
  // Standard WebGL 1 framebuffer: color stores packed depth, renderbuffer tests depth.
  this.shadowSize=Math.min(1024,g.getParameter(g.MAX_TEXTURE_SIZE)||1024);
  this.shadowTex=g.createTexture();g.bindTexture(g.TEXTURE_2D,this.shadowTex);
  g.texImage2D(g.TEXTURE_2D,0,g.RGBA,this.shadowSize,this.shadowSize,0,g.RGBA,g.UNSIGNED_BYTE,null);
  for(const [k,v] of [[g.TEXTURE_MIN_FILTER,g.NEAREST],[g.TEXTURE_MAG_FILTER,g.NEAREST],[g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE],[g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE]])g.texParameteri(g.TEXTURE_2D,k,v);
  this.shadowFbo=g.createFramebuffer();this.shadowDepth=g.createRenderbuffer();g.bindFramebuffer(g.FRAMEBUFFER,this.shadowFbo);g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,this.shadowTex,0);
  g.bindRenderbuffer(g.RENDERBUFFER,this.shadowDepth);g.renderbufferStorage(g.RENDERBUFFER,g.DEPTH_COMPONENT16,this.shadowSize,this.shadowSize);g.framebufferRenderbuffer(g.FRAMEBUFFER,g.DEPTH_ATTACHMENT,g.RENDERBUFFER,this.shadowDepth);
  this.shadows=g.checkFramebufferStatus(g.FRAMEBUFFER)===g.FRAMEBUFFER_COMPLETE;g.bindFramebuffer(g.FRAMEBUFFER,null);g.bindTexture(g.TEXTURE_2D,null);
  this.post=program(POST_VS,POST_FS);this.postPos=g.getAttribLocation(this.post,'p');this.postLoc={};for(const k of ['image','pixel','focus','aperture'])this.postLoc[k]=g.getUniformLocation(this.post,k);
  this.postBuf=g.createBuffer();g.bindBuffer(g.ARRAY_BUFFER,this.postBuf);g.bufferData(g.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),g.STATIC_DRAW);
  this.sceneTex=g.createTexture();this.sceneDepth=g.createRenderbuffer();this.sceneFbo=g.createFramebuffer();this.postSize='';
 }
 preparePost(w,h){
  const g=this.g,key=w+'x'+h;if(this.postSize===key)return this.postOK;this.postSize=key;
  if(w>g.getParameter(g.MAX_TEXTURE_SIZE)||h>g.getParameter(g.MAX_TEXTURE_SIZE))return this.postOK=false;
  g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,this.sceneTex);g.texImage2D(g.TEXTURE_2D,0,g.RGBA,w,h,0,g.RGBA,g.UNSIGNED_BYTE,null);
  for(const [k,v] of [[g.TEXTURE_MIN_FILTER,g.LINEAR],[g.TEXTURE_MAG_FILTER,g.LINEAR],[g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE],[g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE]])g.texParameteri(g.TEXTURE_2D,k,v);
  g.bindFramebuffer(g.FRAMEBUFFER,this.sceneFbo);g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,this.sceneTex,0);g.bindRenderbuffer(g.RENDERBUFFER,this.sceneDepth);g.renderbufferStorage(g.RENDERBUFFER,g.DEPTH_COMPONENT16,w,h);g.framebufferRenderbuffer(g.FRAMEBUFFER,g.DEPTH_ATTACHMENT,g.RENDERBUFFER,this.sceneDepth);
  this.postOK=g.checkFramebufferStatus(g.FRAMEBUFFER)===g.FRAMEBUFFER_COMPLETE;g.bindFramebuffer(g.FRAMEBUFFER,null);g.bindTexture(g.TEXTURE_2D,null);return this.postOK;
 }
 start(w,h,eye,target,sky,key,fov=.64,light={},lens={}){
  const g=this.g;if(g.isContextLost())throw Error('WebGL context lost');if(this.canvas.width!==w||this.canvas.height!==h){this.canvas.width=w;this.canvas.height=h;}
  this.frame={w,h,eye,sky,key,warm:light.warm||[1,1,1],fill:light.fill||[1,1,1],vp:matrix(perspective(w/h,fov),view(eye,target)),focus:Math.hypot(...sub(eye,lens.focus||target))/24,aperture:lens.aperture??.75};this.usePost=this.preparePost(w,h);
  const center=[target[0],.8,-.4],lightEye=add(center,mul(unit(key),9));this.frame.lightVP=matrix(ortho(-4.8,4.8,-4.8,4.8,.2,23),view(lightEye,center));
  this.queue=[];this.calls=0;
 }
 draw(type,p,s,col,yaw=0,basis=null,unlit=0){this.queue.push({type,m:model(p,s,yaw,basis),col,unlit,cast:!(type==='sphere'&&s[1]<.025)});this.calls++;}
 finish(){
  const g=this.g,f=this.frame;
  const bind=(cmd,depth)=>{
   const o=cmd.buffer?{buf:cmd.buffer,count:cmd.count}:cmd.data?{buf:this.dynamic,count:cmd.data.length/6}:this.mesh[cmd.type];
   g.bindBuffer(g.ARRAY_BUFFER,o.buf);if(cmd.data)g.bufferData(g.ARRAY_BUFFER,cmd.data,g.DYNAMIC_DRAW);
   if(depth){g.enableVertexAttribArray(this.dp);g.vertexAttribPointer(this.dp,3,g.FLOAT,false,24,0);g.uniformMatrix4fv(this.dloc.m,false,cmd.m);}
   else{for(let i=0;i<2;i++){g.enableVertexAttribArray(this.a[i]);g.vertexAttribPointer(this.a[i],3,g.FLOAT,false,24,i*12);}g.uniformMatrix4fv(this.loc.m,false,cmd.m);g.uniform3fv(this.loc.col,rgb(cmd.col));g.uniform1f(this.loc.unlit,cmd.unlit||0);const [rough,metal]=material(cmd.type,cmd.col);g.uniform1f(this.loc.rough,rough);g.uniform1f(this.loc.metal,metal);}
   g.drawArrays(g.TRIANGLES,0,o.count);
  };
  if(this.shadows){
   g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,null);g.bindFramebuffer(g.FRAMEBUFFER,this.shadowFbo);g.viewport(0,0,this.shadowSize,this.shadowSize);g.clearColor(1,1,1,1);g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);g.useProgram(this.depth);g.uniformMatrix4fv(this.dloc.vp,false,f.lightVP);
   for(const cmd of this.queue)if(cmd.cast!==false)bind(cmd,true);
  }
  g.bindFramebuffer(g.FRAMEBUFFER,this.usePost?this.sceneFbo:null);g.viewport(0,0,f.w,f.h);g.clearColor(...rgb(f.sky),1);g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);g.useProgram(this.p);g.uniform1f(this.loc.depthOutput,this.usePost?1:0);
  for(const [k,m] of [['vp',f.vp],['lightVP',f.lightVP]])g.uniformMatrix4fv(this.loc[k],false,m);
  for(const [k,v] of [['sky',rgb(f.sky)],['eye',f.eye],['key',f.key],['keyTint',f.warm],['fillTint',f.fill]])g.uniform3fv(this.loc[k],v);
  g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,this.shadowTex);g.uniform1i(this.loc.shadowMap,0);g.uniform1f(this.loc.shadowEnabled,this.shadows?1:0);g.uniform1f(this.loc.texel,1/this.shadowSize);
  for(const cmd of this.queue)bind(cmd,false);
  this.queue=[];g.bindTexture(g.TEXTURE_2D,null);
  if(this.usePost){g.bindFramebuffer(g.FRAMEBUFFER,null);g.viewport(0,0,f.w,f.h);g.disable(g.DEPTH_TEST);g.useProgram(this.post);g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,this.sceneTex);g.uniform1i(this.postLoc.image,0);g.uniform2f(this.postLoc.pixel,1/f.w,1/f.h);g.uniform1f(this.postLoc.focus,f.focus);g.uniform1f(this.postLoc.aperture,f.aperture);g.bindBuffer(g.ARRAY_BUFFER,this.postBuf);for(const attr of this.a)if(attr!==this.postPos)g.disableVertexAttribArray(attr);g.enableVertexAttribArray(this.postPos);g.vertexAttribPointer(this.postPos,2,g.FLOAT,false,8,0);g.drawArrays(g.TRIANGLES,0,6);g.bindTexture(g.TEXTURE_2D,null);g.enable(g.DEPTH_TEST);}
 }
 // Static scenery is merged by material and retained on the GPU. Limit memory
 // to three locations; animated actors, LEDs and waves stay independent.
 staticSet(id,build){
  let cached=this.setCache.get(id);
  if(!cached){
   const first=this.queue.length;build();const raw=this.queue.splice(first),groups=new Map();
   for(const cmd of raw){
    const key=[cmd.type,cmd.col,cmd.unlit,cmd.cast].join('|');
    if(!groups.has(key))groups.set(key,[]);groups.get(key).push(cmd);
   }
   cached=[];const g=this.g;
   for(const cmds of groups.values()){
    const firstCmd=cmds[0],size=cmds.reduce((n,c)=>n+this.mesh[c.type].data.length,0),data=new Float32Array(size);let off=0;
    for(const cmd of cmds){const m=cmd.m,src=this.mesh[cmd.type].data,ax=[m[0],m[1],m[2]],ay=[m[4],m[5],m[6]],az=[m[8],m[9],m[10]],ix=1/Math.max(dot(ax,ax),.00001),iy=1/Math.max(dot(ay,ay),.00001),iz=1/Math.max(dot(az,az),.00001);
     for(let k=0;k<src.length;k+=6){const x=src[k],y=src[k+1],z=src[k+2],nx=src[k+3]*ix,ny=src[k+4]*iy,nz=src[k+5]*iz;
      const n=unit([ax[0]*nx+ay[0]*ny+az[0]*nz,ax[1]*nx+ay[1]*ny+az[1]*nz,ax[2]*nx+ay[2]*ny+az[2]*nz]);
      data[off++]=m[12]+ax[0]*x+ay[0]*y+az[0]*z;data[off++]=m[13]+ax[1]*x+ay[1]*y+az[1]*z;data[off++]=m[14]+ax[2]*x+ay[2]*y+az[2]*z;data[off++]=n[0];data[off++]=n[1];data[off++]=n[2];
     }
    }
    const buffer=g.createBuffer();g.bindBuffer(g.ARRAY_BUFFER,buffer);g.bufferData(g.ARRAY_BUFFER,data,g.STATIC_DRAW);
    cached.push({type:firstCmd.type,buffer,count:data.length/6,m:model([0,0,0],[1,1,1]),col:firstCmd.col,unlit:firstCmd.unlit,cast:firstCmd.cast});
   }
   if(this.setCache.size>=3){const oldest=this.setCache.keys().next().value;for(const c of this.setCache.get(oldest))g.deleteBuffer(c.buffer);this.setCache.delete(oldest);}
   this.setCache.set(id,cached);
  }else{this.setCache.delete(id);this.setCache.set(id,cached);}
  this.queue.push(...cached);
 }
 // A single flexible tube spans both bones; no disconnected joint spheres.
 limb(points,radii,col){
  const g=this.g,rows=[],segments=10;
  for(let i=0;i<points.length;i++){
   const tangent=unit(sub(points[Math.min(i+1,points.length-1)],points[Math.max(i-1,0)]));
   const ref=Math.abs(tangent[1])>.9?[0,0,1]:[0,1,0],x=unit(cross(ref,tangent)),z=unit(cross(tangent,x));
   rows.push(Array.from({length:segments},(_,j)=>{const a=j*Math.PI*2/segments,n=add(mul(x,Math.cos(a)),mul(z,Math.sin(a)));return {p:add(points[i],mul(n,radii[i])),n};}));
  }
  const out=[];for(let i=0;i<rows.length-1;i++)for(let j=0;j<segments;j++){const k=(j+1)%segments;for(const o of [rows[i][j],rows[i+1][j],rows[i+1][k],rows[i][j],rows[i+1][k],rows[i][k]])out.push(...o.p,...o.n);}
  this.queue.push({type:'limb',data:new Float32Array(out),m:model([0,0,0],[1,1,1]),col,unlit:0,cast:true});this.calls++;
 }
 box(p,s,c,y=0){this.draw('box',p,s,c,y);}
 ball(p,s,c,y=0){this.draw('sphere',p,s,c,y);}
 rod(a,b,width,c,shape='cylinder'){const y=unit(sub(b,a)),x=unit(cross(Math.abs(y[1])>.94?[0,0,1]:[0,1,0],y)),z=cross(x,y);this.draw(shape,mul(add(a,b),.5),[width,Math.hypot(...sub(b,a)),width],c,0,[x,y,z]);}
}
const palette=['#3b5360','#805747','#536a51','#61566d','#8e7958','#486373'];
const skins=['#c99675','#e4b893','#a86e51','#d6a483','#e9c5a6','#92634e'];
const hair=['#332b29','#65483a','#252a30','#a49785','#49372e','#252629'];
const noise=(i,j=0)=>{let a=Math.sin(i*127.1+j*41.7)*43758.5453;return a-Math.floor(a);};
// Environment kit: geometry is placed in metres, with a clear stage in
// the foreground. Each set has its own architectural vocabulary.
const outdoors=new Set(['alley','station','bridge','square','beach','mountain','river','forest','park']);
const wood=['#76604b','#957a57','#a38b69','#655444'];
const stone=['#86877e','#a3a397','#767c76','#92988e'];
function shelf(w,x,z,kind){
 const book=kind==='archive'||kind==='library',server=kind==='server-room';
 const body=server?'#34434c':book?'#674f3b':'#5e6869',trim=server?'#647981':book?'#ad9167':'#a6a193';
 for(const side of [-1,1])w.box([x+side*.64,1.51,z],[.08,3.02,.74],body);
 w.box([x,1.51,z-.36],[1.28,3.02,.05],body);
 for(let row=0;row<6;row++){
  const y=.18+row*.47;w.box([x,y,z],[1.35,.075,.80],trim);
  if(server){w.box([x,y+.20,z+.04],[1.17,.32,.61],'#253944');w.box([x,y+.20,z+.365],[1.09,.27,.025],'#51636d');for(let j=0;j<9;j++)w.box([x-.45+j*.10,y+.19,z+.385],[.055,.14,.012],'#24343d');}
  else if(book){for(let j=0;j<8;j++){const hh=.22+noise(j,row)*.16,xx=x-.54+j*.145;w.box([xx,y+.05+hh*.5,z+.08],[.122,hh,.41],palette[(j+row)%6]);w.box([xx,y+.10+hh*.71,z+.295],[.096,.02,.014],'#c5ad84');}}
  else for(let j=0;j<3;j++){w.box([x-.40+j*.40,y+.20,z+.04],[.34,.32,.53],wood[(j+row)%4]);w.box([x-.40+j*.40,y+.20,z+.315],[.29,.035,.01],'#b7a58b');}
 }
 w.box([x,3.01,z],[1.40,.11,.86],trim);
}
function table(w,x,z,width=1.4,depth=.75,top='#9b876d'){
 if(w.prop){w.prop('desk',[x,0,z],[width,.90,depth]);return;}
 w.box([x,.85,z],[width,.10,depth],top);
 for(const dx of [-1,1])for(const dz of [-1,1])w.box([x+dx*(width*.5-.08),.40,z+dz*(depth*.5-.08)],[.075,.8,.075],'#454d4e');
}
function chair(w,x,z){if(w.prop){w.prop('chairdesk',[x,0,z],.85);return;}w.box([x,.44,z],[.44,.08,.42],'#776e60');w.box([x,.75,z-.19],[.42,.48,.07],'#8c8070');for(const a of [-1,1])for(const b of [-1,1])w.box([x+a*.16,.21,z+b*.15],[.045,.42,.045],'#414b4e');}
function facade(w,x,z,h,col){
 w.box([x,h*.5,z],[2.8,h,2.6],col);
 w.box([x,h+.08,z],[3.02,.16,2.83],'#a4a397');
 for(let row=0;row<Math.floor(h/1.15);row++)for(let j=0;j<2;j++){
  const xx=x-.68+j*1.36,y=.83+row*1.14;if(y+.36>h)continue;
  w.box([xx,y,z+1.31],[.76,.83,.06],'#b2b2a6');w.box([xx,y,z+1.35],[.62,.69,.035],'#394f5c');
  w.box([xx,y,z+1.38],[.035,.69,.025],'#8d9a98');w.box([xx,y-.39,z+1.40],[.83,.06,.19],'#b8b6a8');
 }
 w.box([x,.13,z+1.33],[2.85,.24,.11],'#666f70');
}
function landscape(w,id){
 const mountain=id==='mountain',coast=id==='beach'||id==='river';
 for(let row=0;row<3;row++)for(let j=0;j<6;j++){
  const x=(j-2.5)*6+(row%2)*2,z=-16-row*6-noise(j,row)*3,height=mountain?5+noise(j,row+9)*6:1.6+noise(j,row+7)*2;
  w.draw('ridge',[x,0,z],[9,height,10],['#526c70','#748989','#9caaaa'][row],noise(j,row)*.9);
 }
 if(mountain){
  for(let i=0;i<18;i++){const x=(i%2?1:-1)*(1.7+noise(i)*4),z=2-noise(i,4)*10;w.draw('rock',[x,0,z],[.6+noise(i,8)*1.3,1+noise(i,5),.9],stone[i%4],noise(i)*6);}
  for(let i=0;i<12;i++){const x=(i%2?1:-1)*(3+noise(i,1)*6),z=-4-noise(i,3)*9;w.rod([x,0,z],[x,1.7,z],.10,'#574f40');w.draw('cone',[x,1.6,z],[.85,1.7,.85],'#465d50');}
 }else if(coast){
  w.box([0,-.018,-6],[40,.035,8],'#4f8998');
  w.box([0,-.012,-1.9],[28,.028,.34],id==='beach'?'#bfb295':'#7e8e91');
  if(id==='river')for(const side of [-1,1]){w.rod([side*6,.9,-1.7],[0,.9,-1.7],.07,'#52686c');for(let i=0;i<7;i++)w.rod([side*i,0,-1.7],[side*i,.9,-1.7],.055,'#536b70');}
  for(let i=0;i<22;i++){const x=(noise(i,2)-.5)*13,z=-1.55+noise(i,3)*.40;w.draw('rock',[x,.005,z],[.12+noise(i)*.18,.18,.22],stone[i%4]);}
 }else{
  for(let i=0;i<17;i++){const x=(i%2?1:-1)*(2.1+noise(i)*5),z=-noise(i,3)*13,h=2.4+noise(i,5)*2;
   w.rod([x,0,z],[x,h,z],.18,'#514637');
   for(let j=0;j<3;j++){let xx=x+(noise(i,j)-.5)*.85;w.ball([xx,h-.25+j*.35,z+(noise(i,j+7)-.5)*.7],[1.2,1.3,1.2],['#405d48','#566e50','#687b54'][j]);}
  }
 }
}
function buildSet(w,id){
 const outside=outdoors.has(id),natural=['mountain','beach','river','forest','park'].includes(id);
 const asset=typeof w.prop==='function',woodFloor=asset&&['archive','library','cafe','office'].includes(id),floor=woodFloor?'#806447':asset&&id==='basement'?'#555b59':id==='beach'?'#b8a37e':id==='mountain'?'#828a74':outside?'#838782':id==='archive'||id==='cafe'?'#806d57':'#737771';
 w.box([0,-.12,0],[50,.2,50],floor);
 if(woodFloor&&!w.lens?.realisticPilot){for(let j=-9;j<=9;j++)for(let k=-2;k<=2;k++){const z=k*3.2+(j%2)*1.6;w.box([j*.43,-.018,z],[.416,.025,3.18],['#7e654b','#947654','#896e50','#766047'][(j+16+k+3)%4]);}}
 else if(!natural&&!w.lens?.realisticPilot){
  for(let i=-7;i<=7;i++)w.box([i*.85,-.013,-2],[.013,.018,18],outside?'#687573':'#565d58');
  for(let i=-7;i<=6;i++)w.box([0,-.013,i*.85],[13,.018,.014],outside?'#687573':'#565d58');
 }
 if(outside){
  if(natural){landscape(w,id);return;}
  if(id==='bridge'){
   for(const side of [-1,1]){
    w.box([side*2.25,.04,-4],[.20,.14,18],'#b5b0a4');
    w.rod([side*2.2,.94,4],[side*2.2,.94,-15],.075,'#41575e');
    w.rod([side*2.2,.44,4],[side*2.2,.44,-15],.047,'#839498');
    for(let j=0;j<10;j++)w.box([side*2.2,.48,4-j*2],[.09,.96,.12],'#52676c');
    const x=side*2.8;w.box([x,2.4,-9],[.62,4.8,.65],'#829092');w.box([x,4.78,-9],[.82,.19,.85],'#b0b6af');
    for(let j=0;j<8;j++)w.rod([x,4.5,-9],[side*2.25,.12,-1-j*1.7],.024,'#9eaeaf');
   }w.box([0,4.16,-9],[6.1,.44,.56],'#798b8c');
  }else if(id==='station'){
   w.box([-3.1,1.04,-5],[1.95,2.08,9.2],'#557581');w.box([-3.1,2.11,-5],[2.02,.16,9.35],'#9aa8a4');
   for(let i=0;i<6;i++){const z=-1.3-i*1.4;w.box([-2.10,1.32,z],[.07,.68,.85],'#293f50');w.box([-2.052,1.32,z],[.025,.57,.73],'#7b9da7');}
   for(let i=0;i<3;i++){const z=-2.4-i*2.8;w.box([-2.075,.99,z],[.055,1.65,.43],'#a1aca7');w.box([-2.04,1.39,z],[.02,.55,.31],'#405963');}
   w.box([0,3.56,-4],[6.0,.16,11.8],'#667b80');
   for(let i=0;i<4;i++)for(const side of [-1,1]){const z=.4-i*3;w.box([side*2.4,1.76,z],[.17,3.52,.17],'#4d6269');w.rod([side*2.4,3.4,z],[0,3.58,z],.075,'#9ba9a9');}
   w.box([-1.83,.006,-4],[.09,.015,13],'#c6ae64');
   w.box([1.25,2.20,-4.2],[1.4,.40,.11],'#293e4f');
   for(let j=0;j<6;j++)w.box([.70+j*.18,2.21,-4.13],[.12,.025,.012],'#e6d5a0');
  }else{
   for(let i=0;i<8;i++){const x=(i%2?1:-1)*(id==='alley'?3.1:4.7)+ (noise(i)-.5)*.2,z=-2-Math.floor(i/2)*3.2,h=3.2+noise(i,7)*2;facade(w,x,z,h,stone[i%4]);}
   if(id==='square'){facade(w,0,-11,5.4,'#a4a293');for(let i=0;i<4;i++)w.box([-2.1+i*1.4,1.85,-8.8],[.20,3.7,.25],'#c5beb0');w.box([0,3.80,-8.8],[5.1,.22,.42],'#b2ada0');}
   for(const side of [-1,1])for(let i=0;i<3;i++){const x=side*2.25,z=-2-i*3;w.rod([x,0,z],[x,2.6,z],.065,'#3e5157');w.rod([x,2.6,z],[x-side*.30,2.68,z],.055,'#3e5157');w.box([x-side*.30,2.63,z],[.24,.12,.20],'#d9c899');}
  }return;
 }
 // Interior shell with architectural frames, skirting and suspended lights.
 const wall=asset&&id==='archive'?'#78614c':asset&&id==='cafe'?'#a38765':asset&&id==='server-room'?'#586c78':asset&&id==='basement'?'#575c5b':id==='basement'?'#70665a':id==='archive'?'#8c7e6a':id==='laboratory'?'#a6b7b5':id==='cafe'?'#a59884':'#949e99';
 w.box([0,2.2,-5.6],[13,4.4,.18],wall);
 for(const side of [-1,1]){w.box([side*5.9,2.2,-1.8],[.18,4.4,7.8],wall);w.box([side*5.78,.08,-1.8],[.09,.16,7.8],'#5e6967');}
 w.box([0,.09,-5.43],[12,.18,.13],'#5e6967');
 if(asset&&['archive','library','cafe','office'].includes(id)){for(let j=0;j<7;j++){const x=-4.5+j*1.5;w.box([x,.72,-5.43],[1.38,1.25,.085],id==='cafe'?'#71523f':'#624d3c');w.box([x,1.36,-5.36],[1.43,.08,.11],'#957858');}}
 for(let i=0;i<5;i++){const z=.1-i*1.25;w.box([0,3.98,z],[6.0,.10,.22],'#65736f');w.draw('box',[0,3.90,z],[1.50,.055,.15],'#e8e3cf',0,null,1);}
 if(['archive','library','warehouse','server-room'].includes(id)){
  for(const side of [-1,1])for(let j=0;j<3;j++)shelf(w,side*(2.2+j*.95),-2.1-j*1.45,id);
  if(id==='archive'||id==='library'){w.box([0,1.66,-5.42],[1.30,2.05,.10],'#c3b58c');w.box([0,1.66,-5.34],[1.12,1.86,.05],'#8f9e9c');for(const side of [-1,1])w.box([side*.29,1.66,-5.28],[.045,1.86,.06],'#6e6251');}
 }else if(id==='factory'||id==='garage'||id==='workshop'){
  for(const side of [-1,1])for(let j=0;j<3;j++){
   const x=side*(2.25+j*.8),z=-2.6-j*1.15;
   if(id==='factory'){w.box([x,.84,z],[1.23,1.68,.85],'#536b6d');w.box([x,1.55,z+.44],[1.02,.20,.07],'#8a9b9a');w.draw('cylinder',[x,1.02,z+.47],[.48,.12,.48],'#44565e',0,[[1,0,0],[0,0,1],[0,-1,0]]);w.box([x,.26,z+.46],[.92,.24,.10],'#364a51');}
   else{table(w,x,z,1.1,.72,'#8d7a60');w.box([x,1.46,z-.31],[1.07,.90,.07],'#697b80');for(let k=0;k<4;k++)w.rod([x-.35+k*.22,1.24,z-.26],[x-.35+k*.22,1.70,z-.26],.046,'#b6bbad');w.box([x,.40,z+.03],[.8,.38,.51],'#53656d');}
  }
  for(let j=0;j<4;j++){const z=.0-j*1.8;w.rod([-4,3.7,z],[4,3.7,z],.11,'#52636a');w.rod([-4,3.7,z],[0,4.25,z],.07,'#728280');w.rod([0,4.25,z],[4,3.7,z],.07,'#728280');}
 }else if(id==='basement'){
  for(let j=0;j<8;j++)for(let i=0;i<12;i++){const x=-5.5+i+.5*(j%2);w.box([x,.26+j*.50,-5.45],[.96,.465,.07],['#746b60','#82776b','#776e63'][(i+j)%3]);}
  w.box([0,1.30,-5.25],[1.30,2.60,.11],'#4d4c43');w.box([0,1.30,-5.18],[1.10,2.40,.07],'#343d3b');w.ball([.43,1.18,-5.1],[.06,.06,.06],'#ad9971');
  for(const side of [-1,1]){w.rod([side*2.2,0,-4.9],[side*2.2,3.68,-4.9],.15,'#4c5a5c');w.rod([side*2.2,3.68,-4.9],[0,3.68,-4.9],.15,'#4c5a5c');for(let k=0;k<5;k++)w.box([side*2.2,.45+k*.66,-4.9],[.21,.08,.21],'#939b91');}
 }else if(id==='laboratory'){
  for(const side of [-1,1]){const x=side*2.5;table(w,x,-3.1,1.55,.84,'#d4ded8');w.box([x,.42,-3.2],[1.38,.64,.66],'#87a3a2');
   for(let j=0;j<4;j++){const xx=x-.53+j*.35;w.draw('cylinder',[xx,1.10,-3.12],[.12,.39,.12],['#76a89c','#b7bd93','#8daeb9'][j%3]);w.box([xx,1.30,-3.12],[.13,.04,.13],'#637c7c');}
   w.box([x,2.1,-5.4],[1.95,1.3,.12],'#c2d4cf');w.box([x,2.1,-5.3],[1.76,1.11,.04],'#6f969e');
  }
 }else if(id==='school'){
  w.box([0,2.02,-5.38],[4.5,1.64,.13],'#8b7e65');w.box([0,2.02,-5.28],[4.3,1.48,.055],'#365c50');
  for(let j=0;j<4;j++)w.box([-.7,2.52-j*.28,-5.24],[2.5-j*.42,.018,.02],'#bdcbb7');
  w.box([0,1.18,-5.16],[4.4,.08,.18],'#b8a17f');
  for(const side of [-1,1]){w.box([side*3.4,2.2,-5.38],[1.55,1.65,.13],'#c8d3c8');w.box([side*3.4,2.2,-5.28],[1.32,1.43,.04],'#84a8b0');w.box([side*3.4,2.2,-5.24],[.05,1.43,.05],'#d5dfd7');}
 }else if(id==='cafe'){
  for(const side of [-1,1])for(let j=0;j<2;j++){const x=side*(2.3+j*.8),z=-2.3-j*1.6;table(w,x,z,1.0,.75,'#a58a68');chair(w,x-.65,z);chair(w,x+.65,z);w.draw('cylinder',[x,.98,z],[.13,.19,.13],'#d9d5c0');}
  for(const side of [-1,1]){w.box([side*2.2,2.15,-5.4],[1.65,1.8,.10],'#c7c4ac');w.box([side*2.2,2.15,-5.31],[1.44,1.60,.04],'#779ba4');w.box([side*2.2,2.15,-5.26],[.06,1.6,.07],'#8c8069');}
  w.box([0,.58,-4.9],[1.95,1.16,.65],'#836c52');w.box([0,1.18,-4.9],[2.05,.11,.76],'#b49a77');
 }else{
  for(const side of [-1,1]){const x=side*2.5;table(w,x,-3.0,1.6,.75,'#8c9a94');chair(w,x,-2.4);w.box([x,1.22,-3.27],[.63,.47,.07],'#344852');w.box([x,1.22,-3.22],[.56,.39,.03],'#6e929c');w.box([x,2.25,-5.41],[1.8,1.55,.1],'#becfc7');}
 }
}
function set(w,id,t){
 w.staticSet(id,()=>buildSet(w,id));
 if(id==='server-room')for(const side of [-1,1])for(let j=0;j<3;j++)for(let row=0;row<6;row++){
  const x=side*(2.2+j*.95)+.47,z=-2.1-j*1.45+.39,y=.38+row*.47;
  w.draw('box',[x,y,z],[.048,.032,.012],Math.sin(t*2.8+j+row)>.1?'#91dfb7':'#d0b16c',0,null,.8);
 }
 if(id==='beach'||id==='river')for(let i=0;i<26;i++){
  const x=(noise(i,3)-.5)*25,z=-2.2-noise(i,4)*6,shift=.08*Math.sin(t*.9+i);
  w.box([x+shift,.010,z],[.35+noise(i)*1.5,.009,.045],'#9fbfc0');
 }
}
// Analytic two-bone solution with a defined bend plane. Clamp inaccessible
// targets rather than lengthening arms or letting knees flip unpredictably.
function solve(a,goal,upper,lower,hint){
 const delta=sub(goal,a),length=Math.hypot(...delta),d=clamp(length,Math.abs(upper-lower)+.001,upper+lower-.001);
 const dir=length>.00001?unit(delta):[0,-1,0];
 let bend=sub(hint,mul(dir,dot(hint,dir)));if(Math.hypot(...bend)<.001)bend=cross(dir,[0,0,1]);if(Math.hypot(...bend)<.001)bend=[1,0,0];bend=unit(bend);
 const along=(upper*upper-lower*lower+d*d)/(2*d),height=Math.sqrt(Math.max(0,upper*upper-along*along));
 return {joint:add(a,add(mul(dir,along),mul(bend,height))),end:add(a,mul(dir,d))};
}
// Distance-driven gait: the stance foot moves backwards exactly as far
// as the root moves forwards, rather than cycling on an unrelated clock.
function gaitSample(distance,side,run=false){
 const stride=run?.78:.49,stance=run?.43:.62,travel=stride*stance;
 const q=((distance/stride+(side===1?0:.5))%1+1)%1;
 if(q<stance)return {z:travel*.5-stride*q,lift:0,stance:true,pitch:mix(-.09,.15,q/stance)};
 const u=(q-stance)/(1-stance);
 return {z:mix(-travel*.5,travel*.5,smooth(u)),lift:(run?.145:.085)*Math.sin(Math.PI*u),stance:false,pitch:.25*Math.sin(Math.PI*2*u)};
}
function actingArc(p,pose){
 const q=clamp(p),r=(a,b)=>smooth((q-a)/(b-a)),hold=r(.04,.24)*(1-r(.78,.99));
 const jump=pose==='jump'?4*clamp((q-.26)/.42)*(1-clamp((q-.26)/.42)):0;
 const load=pose==='jump'?r(.02,.15)*(1-r(.15,.26)):0,land=pose==='jump'?r(.68,.79)*(1-r(.79,.99)):0;
 return {hold,jump,load,land,lean:pose==='recoil'?-.13*hold:pose==='inspect'||pose==='read'?.09*hold:pose==='reach'?.12*hold:0};
}
function actor(w,{x=0,z=0,yaw=0,variant=0,pose='idle',t=0,p=.5,target=null,targets=null,prop=null,seated=false,distance=0,emotion='focus',contactSide=1,interaction=null,gaze=null,speaking=false,speechOpen=null,castId=null,contactGrip=null,contactDirection=null,geminiPose=null}){
 if(typeof w.actor==='function')return w.actor({x,z,yaw,variant,pose,t,p,target,targets,prop,seated,distance,emotion,contactSide,interaction,gaze,speaking,speechOpen,castId,contactGrip,contactDirection,geminiPose});
 const i=((Number(variant)||0)%32+32)%32,skin=skins[i%6],coat=i===10||i===15?'#d3dad3':palette[(i*5)%6],trouser='#303c43',h=1+(i%5-2)*.035,slim=.88+(i%4)*.06;
 const to=a=>[x+a[0]*Math.cos(yaw)+a[2]*Math.sin(yaw),a[1]*h,z-a[0]*Math.sin(yaw)+a[2]*Math.cos(yaw)];
 const local=a=>{const v=sub(a,[x,0,z]);return [v[0]*Math.cos(yaw)-v[2]*Math.sin(yaw),v[1]/h,v[0]*Math.sin(yaw)+v[2]*Math.cos(yaw)];};
 const ball=(p,s,c)=>w.ball(to(p),s.map(v=>v*h),c,yaw),box=(p,s,c)=>w.box(to(p),s.map(v=>v*h),c,yaw),rod=(a,b,d,c)=>w.rod(to(a),to(b),d*h,c);
 const gait=['walk','run','march','sneak'].includes(pose),run=pose==='run',phase=distance/(run?.78:.49)*Math.PI*2,arc=actingArc(p,pose);
 const bob=gait?(run?.026:.013)*Math.cos(phase*2):0,hip=seated?.72:.935+bob+arc.jump*.32-arc.load*.12-arc.land*.10-(pose==='crouch'?.23*arc.hold:0),shoulder=hip+.53;
 const sway=gait?.027*Math.cos(phase):.012*Math.sin(t*.83+i),lean=arc.lean+(gait?(run?.055:.025):0),breath=.006*Math.sin(t*2.1+i);
 const upper=a=>[a[0]+sway*(a[1]-hip)/.53,a[1],a[2]+lean*(a[1]-hip)/.53];
 // Ground contact ellipse is geometry, not a screen-space sprite.
 if(!w.shadows)w.ball([x,.012,z],[.73,.018,.47],'#414a47');
 const mesh=(type,p,s,c)=>w.draw(type,to(p),s.map(v=>v*h),c,yaw);
 mesh('jacket',upper([0,hip+.235,0]),[.45*slim,.64,.28+breath],coat);
 mesh('pants',[0,hip-.065,0],[.36*slim,.23,.25],trouser);
 // Collar, shirt, lapels and closure are physical details on the torso.
 const formal=[10,12,15,20,21,30].includes(i),lining=formal?'#d7d8cf':'#35474d';
 box(upper([0,shoulder-.075,.119]),[.105,.18,.025],lining);
 for(const side of [-1,1]){w.rod(to(upper([side*.115,shoulder-.025,.102])),to(upper([side*.025,shoulder-.20,.146])),.038*h,coat);if(formal)box(upper([side*.108,hip+.18,.142]),[.075,.055,.018],coat);}
 for(let k=0;k<3;k++)ball(upper([0,hip+.12+k*.085,.15]),[.017,.017,.012],'#555858');
 rod(upper([0,shoulder-.02,0]),upper([0,shoulder+.15,0]),.13,skin);
 const headY=shoulder+.27+(pose==='nod'?.024*Math.sin(p*Math.PI*2):0),headYaw=pose==='inspect'||pose==='read'?-.09:pose==='recoil'?-.22*arc.hold:.10*Math.sin(t*.84+i);
 const headPoint=a=>{const dx=a[0],dz=a[2];return upper([dx*Math.cos(headYaw)+dz*Math.sin(headYaw),a[1],-dx*Math.sin(headYaw)+dz*Math.cos(headYaw)]);};
 const hb=(p,s,c)=>w.ball(to(headPoint(p)),s.map(v=>v*h),c,yaw+headYaw),hm=(type,p,s,c)=>w.draw(type,to(headPoint(p)),s.map(v=>v*h),c,yaw+headYaw),hx=(p,s,c)=>w.box(to(headPoint(p)),s.map(v=>v*h),c,yaw+headYaw);
 hm('head',[0,headY,0],[.26+(i%4)*.012,.34+(i%5)*.009,.28],skin);if(i===10||i===11){for(const side of [-1,1])hb([side*.12,headY+.05,-.02],[.075,.17,.25],'#b8b6ae');}else{hm('haircap',[0,headY+.105,-.023],[.29,.23,.30],hair[i%6]);if([9,13,19,24,27,29].includes(i))hb([0,headY-.09,-.095],[.25,.40,.15],hair[i%6]);}
 // Hair, ears, eyes and nose are actual geometry in the head frame.
 const blink=Math.pow(Math.max(0,Math.cos(t*1.53+i*.37)),100);for(const side of [-1,1]){hb([side*.135,headY-.025,0],[.043,.068,.045],skin);hb([side*.055,headY+.015,.126],[.044,.018*(1-.93*blink),.012],'#d8d3c9');hb([side*.055+.004*Math.sin(t*.8+i),headY+.015,.134],[.018,.017*(1-.93*blink),.007],'#323a3c');hx([side*.054,headY+.039,.124],[.055,.008,.012],hair[i%6]);}
 hb([0,headY-.036,.144],[.048,.066,.053],skin);hb([0,headY-.092,.119],[.073,.013+.006*Math.sin(t*8)**2,.017],'#70453f');if([9,10,15,20,27].includes(i)){for(const side of [-1,1]){hx([side*.055,headY+.045,.148],[.065,.012,.015],'#65564d');hx([side*.055,headY-.012,.148],[.065,.009,.015],'#65564d');}hx([0,headY+.018,.148],[.035,.01,.015],'#65564d');}
 const hands={};
 const bendLimb=(a,b,upper,lower,hint,radii,color)=>{
  const q=solve(a,b,upper,lower,hint),j=q.joint,e=q.end;
  const points=[a,add(mul(a,.48),mul(j,.52)),add(mul(a,.12),mul(j,.88)),j,add(mul(j,.86),mul(e,.14)),add(mul(j,.42),mul(e,.58)),e].map(to);
  w.limb(points,radii.map(v=>v*h),color);return e;
 };
 for(const side of [-1,1]){
  const step=gait?gaitSample(distance,side,run):{z:0,lift:0,stance:true,pitch:0},swing=gait?step.z/(run?.20:.16):0,foot=[side*.11,seated?.12:.065+step.lift+arc.jump*.32,gait?step.z/h:seated?.31:0];
  const ankle=bendLimb([side*.11,hip,0],foot,.48,.46,[0,0,1],[.09,.082,.066,.065,.063,.052,.043].map(v=>v*slim),trouser);
  mesh('shoe',add(ankle,[0,-.025,.065]),[.14,.105,.26],'#282e34');
  let hand=[side*.25,shoulder-.52,gait?-swing*(run?.26:.15):.04+.009*Math.sin(t*1.6+side+i)];
  if(['book','read','inspect','type','write'].includes(pose)){hand=[side*.12,shoulder-.32,.35];if(pose==='write'||pose==='type'){hand[1]+=.012*Math.sin(t*(pose==='type'?17:6)+side);hand[2]+=.015*Math.sin(t*4+side);}}
  if(['handoff','handshake','reach','wave','recoil','point','gesture'].includes(pose)){const q=arc.hold,active=side===contactSide||pose==='recoil';if(active){hand=[side*(.22+(pose==='recoil'?.15:.02)*q),shoulder-.48+q*(pose==='wave'?.66:pose==='recoil'?.45:.24),.04+q*.34];if(pose==='gesture')hand[1]+=.04*q*Math.sin(p*Math.PI*4);if(pose==='wave')hand[0]+=.055*q*Math.sin(p*Math.PI*6);}}
  if(pose==='jump')hand=[side*.24,shoulder-.50+arc.jump*.65,.03+arc.jump*.15];
  if(pose==='carry'||pose==='lift')hand=[side*.15,shoulder-.40+arc.hold*.05,.31];
  if(pose==='think'&&side===1)hand=[.08,shoulder+.12,.16];
  if(pose==='camera')hand=[side*.10,shoulder+.16,.20];
  hand=upper(hand);
  const destination=targets?.[side]||(side===contactSide?target:null);if(destination)hand=local(destination);
  const a=upper([side*.22*slim,shoulder-.05,0]),goal=hand;const wrist=bendLimb(a,goal,.30,.28,[side*.65,-.45,.35],[.071,.065,.052,.052,.049,.043,.038],coat);hands[side]=wrist;ball(wrist,[.072,.102,.058],skin);
 }
 if(prop==='sample'){const at=mul(add(hands[-1],hands[1]),.5);w.draw('cylinder',to(add(at,[0,.08,.035])),[.075,.24,.075],'#73bbab',yaw);mesh('shoe',add(at,[0,.20,.035]),[.078,.035,.078],'#435c60');}
 if(prop==='book'||pose==='book'||pose==='read'){const at=mul(add(hands[-1],hands[1]),.5);box(add(at,[0,.04,.035]),[.32,.22,.045],'#8a6045');box(add(at,[0,.04,.060]),[.29,.20,.015],'#e2d2ac');}
 if(prop==='envelope'){w.box(add(to(hands[contactSide]),[0,.045,.03]),[.28,.17,.025],'#d4b88b',yaw);}
 if(pose==='camera'){const at=mul(add(hands[-1],hands[1]),.5);box(at,[.21,.13,.11],'#26353c');w.draw('cylinder',to(add(at,[0,0,.083])),[.10,.11,.10],'#465d66',yaw,[[Math.cos(yaw),0,-Math.sin(yaw)],[Math.sin(yaw),0,Math.cos(yaw)],[0,-1,0]]);}
 if(pose==='carry'||pose==='lift'){const at=mul(add(hands[-1],hands[1]),.5);box(add(at,[0,.06,.06]),[.37,.28,.28],'#96774e');}
 return {hands:{'-1':to(hands[-1]),'1':to(hands[1])}};
}
// Purposeful lens and camera blocking; frame the relevant subject bounds,
// with conservative limits for vertical video and no arbitrary roll.
function project(vp,p){const x=p[0],y=p[1],z=p[2],w=vp[3]*x+vp[7]*y+vp[11]*z+vp[15];return [(vp[0]*x+vp[4]*y+vp[8]*z+vp[12])/w,(vp[1]*x+vp[5]*y+vp[9]*z+vp[13])/w,w];}
function cameraFor(scene,shot,p,aspect=9/16){
 const m=scene.semantic?.mode||scene.mode,pose=scene.pose||'idle',group=m==='group',pair=m==='pair'||m==='dialogue',moving=['walk','run','march','sneak'].includes(pose)||m==='chase',f=scene.composition||{};
 const detail=Boolean(f.detailPair),reaction=f.coverage==='face'&&!pair&&!group&&!moving,prop=f.coverage==='hands'||m==='letter';
 const travel=moving?-.85+1.7*smooth(p):0;
 let kind=group?'ensemble':detail?'interaction-detail':pair?'two-shot':moving?'tracking':m==='device'?'workstation':m==='evidence'?'discovery':reaction?'portrait':prop?'object':'medium';
 let dist=4.8,angle=.16,height=1.65,fov=.63,focus=[travel,1.03,0],bounds=[[-.37,.02,-.25],[.37,2.12,.40]],aperture=.8;
 if(group){dist=8.6;fov=.78;height=2.7;angle=.09;focus=[0,1.0,-.55];bounds=[[-1.4,.0,-1.5],[1.4,2.12,.42]];aperture=.36;}
 else if(pair){dist=5.2;fov=.68;height=1.60;angle=m==='dialogue'?.22:.04;focus=[0,1.06,.05];bounds=[[-.80,.02,-.25],[.80,2.12,.43]];aperture=.48;
  if(detail){dist=3.0;fov=.57;height=1.36;angle=.13;focus=[0,1.28,.22];bounds=[[-.53,1.0,-.03],[.53,1.65,.42]];aperture=.8;}}
 else if(moving){dist=5.7;fov=.69;height=1.72;angle=.17;focus=[m==='chase'?travel-.30:travel,1.04,-.10];bounds=[[travel-(m==='chase'?1.1:.43),.02,-.88],[travel+.48,2.14,.43]];aperture=.48;}
 else if(m==='device'){dist=5.5;fov=.65;height=1.84;angle=.35;focus=[.05,1.04,.10];bounds=[[-.72,.05,-.30],[.94,1.98,.74]];aperture=.52;}
 else if(m==='evidence'){dist=4.7;fov=.66;height=1.55;angle=-.24;focus=[-.23,1.02,.05];bounds=[[-1.10,.04,-.34],[.56,2.12,.53]];aperture=.62;}
 else if(reaction){dist=2.7;fov=.58;height=1.78;angle=.13;focus=[0,1.68,.07];bounds=[[-.27,1.29,-.20],[.27,2.12,.30]];aperture=.88;}
 else if(prop){dist=3.6;fov=.61;height=1.62;angle=.18;focus=[0,1.40,.12];bounds=[[-.37,.76,-.23],[.37,2.12,.52]];aperture=.75;}
 else if(['jump','stretch','carry','lift','camera'].includes(pose)){bounds=[[-.53,.01,-.32],[.53,pose==='jump'?2.48:2.14,.53]];}
 // Direction is stable across cuts. Alternate modestly within the same side.
 const direction=scene.camera==='pull'?1:-1,drift=(smooth(shot)-.5)*.14;
 dist*=1+direction*(smooth(shot)-.5)*.075;angle+=scene.camera==='track'?drift*.50:drift;
 const corners=[];for(const x of [bounds[0][0],bounds[1][0]])for(const y of [bounds[0][1],bounds[1][1]])for(const z of [bounds[0][2],bounds[1][2]])corners.push([x,y,z]);
 let eye,vp,maxX,maxY;
 for(let i=0;i<16;i++){eye=[focus[0]+Math.sin(angle)*dist,height,focus[2]+Math.cos(angle)*dist];vp=matrix(perspective(aspect,fov),view(eye,focus));const pp=corners.map(a=>project(vp,a));maxX=Math.max(...pp.map(a=>Math.abs(a[0])));maxY=Math.max(...pp.map(a=>Math.abs(a[1])));if(maxX<=.91&&maxY<=.91&&pp.every(a=>a[2]>.1))break;dist*=1.075;}
 return {eye,target:focus,fov,focus,aperture,kind,maxX,maxY};
}
// Lens blocking for the imported 1.66–1.80m characters. The lower part
// of a portrait is reserved for captions; no fake portrait cropping.
// Independent ensemble blocking, bounded to eight rigs for mobile export.
// Stable variants and phase offsets survive arbitrary timeline seeks.
// A single hinge transform governs geometry and the hand contact target.
function doorBeat(p,knock=false){
 p=clamp(p);const hinge=[.83,0,-.52],angle=knock?0:1.02*smooth((p-.28)/.55),c=Math.cos(angle),s=Math.sin(angle),point=(x,y,z=0)=>[hinge[0]+x*c+z*s,y,hinge[2]-x*s+z*c];
 const handle=point(-.70,1.02,.065),touch=knock?point(-.57,1.26,.10+.075*(.5+.5*Math.cos(p*6*Math.PI))):handle;
 const grip=smooth(p/.22)*(1-smooth((p-.86)/.14)),rest=[-.17,.94,.12],target=touch.map((v,i)=>mix(rest[i],v,grip));
 return {angle,hinge,center:point(-.43,1.025),handle,target,grip,point};
}
function drawDoor(w,b,location){
 const h=b.hinge,depth=.16,wallTop=3.7,openingTop=2.16;
 const plaster=['basement','garage','factory','bunker'].includes(location)?'#77766b':
  ['castle','palace','archive'].includes(location)?'#a19681':'#b1aca0';
 const left=h[0]-.91,right=h[0]+.045,partitionZ=h[2]-.025;
 for(const [start,end] of [[-5.5,left],[right,5.5]]){
  const center=(start+end)/2,width=end-start;
  w.box([center,wallTop/2,partitionZ],[width,wallTop,depth],plaster);
  w.box([center,.086,partitionZ+depth/2],[width,.172,.045],'#675a48');
 }
 w.box([(left+right)/2,(wallTop+openingTop)/2,partitionZ],[right-left,wallTop-openingTop,depth],plaster);
 for(const s of [-1,1])w.box([h[0]+(s===1?0:-.86),1.05,h[2]],[.09,2.10,.13],'#635546');
 w.box([h[0]-.43,2.10,h[2]],[.95,.12,.13],'#635546');
 w.box(b.center,[.84,2.03,.065],'#947354',b.angle);
 for(const y of [.52,1.54]){w.box(b.point(-.43,y,.038),[.64,.76,.018],'#a98b66',b.angle);}
 w.ball(b.handle,[.075,.075,.075],'#b7a16f');
 for(const y of [.32,1.67])w.draw('cylinder',b.point(-.018,y,0),[.045,.14,.045],'#677078');
}
function ensembleFor(kind,seed=0,t=0,p=.5,hero=0,secondary=3){
 const modes=['march','audience','queue','meeting','dance','workers','classroom','crowd'];kind=modes.includes(kind)?kind:'crowd';seed=(Number(seed)||0)>>>0;const q=clamp(p),members=[],used=new Set();
 const total=kind==='meeting'||kind==='classroom'||kind==='workers'?6:8;
 const pick=i=>{let v=i===0?hero:i===1?secondary:(seed+i*7)%32;v=((Number(v)||0)%32+32)%32;while(used.has(v))v=(v+1)%32;used.add(v);return v;};
 for(let i=0;i<total;i++){
  const col=i%4,row=Math.floor(i/4),phase=((seed%97)*.071+i*.619)%1,shift=.08*Math.sin(t*.8+i*1.7),variant=pick(i);
  let x=(col-1.5)*.91,z=-row*1.32,yaw=.10,pose='idle',seated=false,gaze=null,speaking=false,distance=0,emotion='neutral',localP=.35+.30*Math.sin(t*.7+phase*6.28);
  if(kind==='classroom'){x=(i%3-1)*1.10;z=-Math.floor(i/3)*1.60;seated=true;pose=i%3===0?'listen':'write';gaze=[0,1.5,2];emotion='focus';}
  else if(kind==='meeting'){x=(i%3-1)*1.20;z=-Math.floor(i/3)*1.35;const turn=Math.floor(t/2.8)%total;speaking=i===turn;pose=speaking?'explain':i%3===0?'nod':'listen';gaze=[(turn%3-1)*1.20,1.48,-Math.floor(turn/3)*1.35];if(!speaking){yaw=clamp((gaze[0]-x)*.24,-.42,.42);emotion='focus';}}
  else if(kind==='workers'){x=(i%3-1)*1.12;z=-Math.floor(i/3)*1.45;pose=['lift','hammer','carry','sweep','inspect','write'][i];localP=pose==='lift'?q:localP;emotion='focus';yaw=i%2?.22:-.16;}
  else if(kind==='march'){z+=.58*smooth(q);distance=.58*smooth(q);pose='march';localP=q;}
  else if(kind==='queue'){x=(i%2?1:-1)*.50;z=-Math.floor(i/2)*1.02;pose=['idle','check-watch','type-phone','idle'][i%4];yaw=.10;}
  else if(kind==='audience'){pose=i%4===0?'listen':'applaud';emotion='happy';yaw=(1.5-col)*.07;}
  else if(kind==='dance'){x+=shift*1.6;z+=.07*Math.cos(t*1.8+i);pose='dance';emotion='happy';yaw=.18*Math.sin(t*1.6+phase*6.28);}
  else {x+=shift;z+=.10*Math.sin(t*.9+i);pose=['gesture','idle','think','listen','wave','idle','nod','idle'][i];yaw=.18*Math.sin(t*.6+i);gaze=[0,1.48,.4];}
  members.push({x,z,yaw,variant,pose,seated,gaze,speaking,distance,emotion,p:localP,t:kind==='march'?t:t+phase*.8});
 }
 return members;
}
function travelFor(scene,p,realistic=false){
 const pose=scene.semantic?.mode==='chase'||scene.mode==='chase'?'run':scene.pose;
 const duration=Math.max(.1,(scene.composition?.eventEnd??scene.end??6)-(scene.composition?.eventStart??scene.start??0));
 const constrained=['forest','park','station','bridge','archive','office','cafe','library'].includes(scene.location);
 const length=realistic?pose==='run'?Math.min(constrained?2.2:3.4,Math.max(1.7,duration*1.6)):pose==='sneak'?Math.min(1.7,Math.max(.75,duration*.48)):pose==='march'?Math.min(2.2,Math.max(1.5,duration*.9)):1.7:1.7;
 // Smooth start/end with a mostly uniform pace in the middle.
 const q=clamp(p);
 // The piecewise expression is integrated from a trapezoid speed profile.
 const u=realistic&&pose==='run'?(q<.15?q*q/.30:q>.85?.85-(1-q)*(1-q)/.30:q-.075)/.85:smooth(q);
 return {distance:length*u,x:length*(u-.5),length};
}
function assetCameraFor(scene,shot,p,aspect=9/16,cinematic=false){
 const mode=scene.semantic?.mode||scene.mode,pose=scene.pose||'idle',f=scene.composition||{},group=mode==='group',pair=mode==='pair'||mode==='dialogue',moving=['walk','run','march','sneak'].includes(pose)||mode==='chase';
 const travel=moving?travelFor(scene,p,cinematic).x:0,contact=scene.pair,detail=!!f.detailPair,coverage=f.coverage,step=smooth(shot),phase=step-.5;
 let kind='medium',dist=3.7,angle=.19,height=1.45,fov=.65,look=[0,1.10,0],focus=[0,1.30,.08],lo=[-.44,.20,-.30],hi=[.44,1.87,.44],aperture=.68;
 if(group){kind='establishing';dist=7.5;fov=.78;angle=.08;height=2.10;look=[0,.95,-.55];focus=[0,1.10,-.45];lo=[-1.44,0,-1.55];hi=[1.44,1.87,.55];aperture=.25;if(cinematic){const queue=scene.group==='queue';lo=[-2.05,0,queue?-3.55:-2.02];hi=[2.05,1.98,scene.group==='march'?1.05:.65];look=[0,.95,queue?-1.45:-.62];focus=[0,1.1,look[2]];height=2.55;aperture=.18;}}
 else if(pair){
  const reaction=!contact&&scene.shot==='reaction',reverse=!contact&&scene.shot==='reverse',insert=detail||contact==='high-five'||(contact==='gift'&&scene.index%2===1);
  if(reaction||reverse){const side=reaction?-1:1;kind=reaction?'reaction-close':'reverse-close';dist=2.25;fov=.55;angle=side*.23;height=1.50;look=[side*.43,1.40,.06];focus=[side*.43,1.48,.12];lo=[side*.43-.30,1.00,-.27];hi=[side*.43+.30,1.86,.36];aperture=.86;}
  else{kind=insert?'interaction-insert':'two-shot';dist=insert?2.6:4.2;fov=insert?.60:.66;angle=.12;height=insert?1.36:1.48;look=[0,insert?(contact==='high-five'?1.51:1.22):1.12,.10];focus=[0,look[1],.25];lo=insert?[-.55,.88,-.12]:[-.90,.30,-.38];hi=insert?[.55,1.84,.46]:[.90,1.87,.48];aperture=insert?.76:.48;}
 }
 else if(moving){kind='tracking';dist=5.1;fov=.72;angle=.20;height=1.32;look=[mode==='chase'?travel-.35:travel,.93,-.08];focus=[look[0],1.10,0];lo=[travel-(mode==='chase'?1.15:.43),0,-.95];hi=[travel+.55,1.89,.47];aperture=.35;}
 else if(mode==='device'){const over=scene.shot==='over-shoulder';kind=over?'workstation-side':'workstation';dist=over?3.45:4;fov=.68;angle=over?-.68:.40;height=over?1.72:1.47;look=[.03,.98,.16];focus=[-.10,1.02,.37];lo=[-.75,.43,-.34];hi=[.88,1.56,.75];aperture=.50;}
 else if(mode==='evidence'){kind='discovery';dist=4.0;fov=.66;angle=-.20;height=1.52;look=[-.26,1.10,.10];focus=[mix(-.40,.12,smooth(p)),mix(1.02,1.47,smooth(p)),.23];lo=[-1.09,.15,-.35];hi=[.62,1.88,.53];aperture=.72;}
 else if(coverage==='face'||(f.intent==='reaction'&&coverage==='medium')){kind='portrait';dist=2.25;fov=.55;angle=.15;height=1.61;look=[0,1.43,.08];focus=[0,1.53,.10];lo=[-.30,1.02,-.22];hi=[.30,1.87,.32];aperture=.84;}
 else if(coverage==='hands'||mode==='letter'||['book','write','inspect'].includes(pose)){kind='object-and-face';dist=2.95;fov=.60;angle=.21;height=1.52;look=[0,1.26,.13];focus=[0,1.20,.33];lo=[-.44,.84,-.23];hi=[.44,1.87,.52];aperture=.77;}
 else if(coverage==='wide'||f.intent==='establish'){kind='environment';dist=5.3;fov=.77;height=1.66;angle=.17;look=[0,.99,0];focus=[0,1.15,.10];lo=[-.55,0,-.38];hi=[.55,1.92,.50];aperture=.32;}
 if(pose==='jump')hi[1]=2.30;
 if(cinematic&&['open-door','knock'].includes(pose)&&!pair&&!group){kind='door-interaction';dist=4.2;fov=.66;look=[.12,1.12,-.18];focus=[.12,1.15,-.15];lo=[-.70,0,-.70];hi=[.94,2.20,.78];aperture=.46;}
 if(cinematic&&['sit','stand-up','crouch','lift','bow','jump'].includes(pose)&&!pair&&!group&&!moving){kind='full-body-action';dist=4.5;fov=.70;look=[0,1.03,.08];focus=[0,1.12,.12];lo=[-.57,-.02,-.55];hi=[.57,pose==='jump'?2.30:1.98,.68];aperture=.42;}
 if(cinematic){
  // A shot may crop irrelevant legs, never the action's hands or head.
  const expressive=['wave','salute','stretch','stop','clap','applaud','push','pull','point','cross-arms','shrug','hammer','sweep','phone','type-phone','check-watch','gesture','explain'];
  if(!group&&!pair&&!moving&&mode!=='device'&&mode!=='evidence'){
   if(expressive.includes(pose)){
    lo[0]=Math.min(lo[0],-.64);hi[0]=Math.max(hi[0],.64);hi[2]=Math.max(hi[2],.65);
    lo[1]=Math.min(lo[1],.65);hi[1]=Math.max(hi[1],pose==='stretch'?2.04:1.97);
    if(kind==='portrait'){kind='gesture-medium';look[1]=1.20;dist=3.1;fov=.61;aperture=.65;}
   }else hi[1]=Math.max(hi[1],1.96);
   if(kind==='environment'&&coverage==='wide'){lo[0]=Math.min(lo[0],-.67);hi[0]=Math.max(hi[0],.67);}
  }
  if(group||pair||moving)hi[1]=Math.max(hi[1],1.96);
  if(f.cinema==='establish'&&!pair&&!moving&&!group&&kind==='medium'){kind='environment';dist=4.8;fov=.72;look[1]=1.02;lo[1]=.03;aperture=.34;}
  if(f.cinema==='reaction'&&!pair&&!moving&&!group&&kind==='medium'&&!expressive.includes(pose)){kind='portrait';dist=2.55;fov=.56;look[1]=1.43;focus=[0,1.56,.10];lo=[-.32,1.03,-.25];hi=[.32,1.97,.35];aperture=.82;}
  // Headroom, caption clearance and subtle off-centre composition. Keep
  // dialogue on its established axis, and travel in its existing direction.
  const offset=clamp((f.horizontal||0)/20,-1,1);
  if(!pair&&!group&&!moving){look[0]+=.09*offset;look[1]-=.065;angle+=.09*offset;}
  if(kind==='tracking'){look[0]+=.13;focus[0]=travel;angle=.25;}
  if(kind==='environment'||kind==='establishing')height+=.10;
 }
 // Motion paths keep their viewing side through successive cuts.
 if(scene.camera==='pull')dist*=1+.12*phase;
 else if(scene.camera==='push')dist*=1-.14*phase;
 else if(scene.camera==='track'){angle+=.19*phase;look[0]+=.05*phase;}
 else {angle+=.11*phase;height+=.065*phase;}
 if(cinematic){
  const scale=kind==='portrait'||kind==='reaction-close'||kind==='reverse-close'?.45:kind==='environment'||kind==='establishing'?.75:1;
  const arc=Math.sin(phase*Math.PI)*scale;
  if(scene.camera==='push')dist*=1-.085*arc;
  else if(scene.camera==='pull')dist*=1+.065*arc;
  else if(scene.camera==='track')angle+=.105*arc;
  else height+=.045*arc;
 }
 const corners=[];for(const x of [lo[0],hi[0]])for(const y of [lo[1],hi[1]])for(const z of [lo[2],hi[2]])corners.push([x,y,z]);
 let eye,maxX,maxY,top,bottom,minDepth;
 const safeBottom=cinematic?.78:.90,safeTop=cinematic?.89:.90,safeX=cinematic?.88:.90;
 for(let i=0;i<40;i++){
  eye=[look[0]+Math.sin(angle)*dist,height,look[2]+Math.cos(angle)*dist];
  const vp=matrix(perspective(aspect,fov),view(eye,look)),pp=corners.map(x=>project(vp,x));
  maxX=Math.max(...pp.map(x=>Math.abs(x[0])));top=Math.max(...pp.map(x=>x[1]));bottom=Math.min(...pp.map(x=>x[1]));maxY=Math.max(top,-bottom);minDepth=Math.min(...pp.map(x=>x[2]));
  if(maxX<=safeX&&top<=safeTop&&bottom>=-safeBottom&&minDepth>.1)break;dist*=1.055;
 }
 return {eye,target:look,focus,fov,aperture,kind,maxX,maxY,top,bottom,minDepth,cinematic};
}
const dialogueCasts=new WeakMap();
function humanV2PilotCamera(camera,seconds,pilot){
 const t=Math.max(0,Math.min(6,seconds)),wide=smooth((t-3.35)/1.35),push=smooth(t/2.5),z=pilot.walkDistance;
 return {...camera,kind:t<1.8?'portrait':t<4.65?'gesture-medium':'full-body',eye:[.48-.16*push+.12*wide,1.51-.16*wide,2.85+.95*wide+z],target:[0,1.28-.37*wide,z],focus:[0,1.33-.20*wide,z],fov:.57+.06*wide,aperture:.48,maxX:.78,maxY:.87,top:.86,bottom:-.82};
}
function render(engine,seconds){
 const plan=engine.options.plan;if(!plan?.scenes?.length)return false;
 const s=plan.scenes.find(q=>seconds>=q.start&&seconds<q.end)||plan.scenes.at(-1),planDuration=Number(plan.duration||plan.scenes.at(-1)?.end||0),geminiPilot=engine.options.humanV2&&plan.geminiHumanV2Pilot===true&&Math.abs(planDuration-6)<.1&&window.GeminiHumanV2?.sixSecondPilotAt?window.GeminiHumanV2.sixSecondPilotAt(seconds):null,m=geminiPilot?'portrait':s.semantic?.mode||s.mode,shot=clamp((seconds-s.start)/(s.end-s.start)),eventStart=s.composition?.eventStart??s.start,eventEnd=s.composition?.eventEnd??s.end,p=clamp((seconds-eventStart)/Math.max(.01,eventEnd-eventStart)),id=geminiPilot?'cozy-apartment':s.location||'office',pose=geminiPilot?geminiPilot.pose:s.pose||'idle';
 const weather=s.atmosphere||'clear',sky=weather==='rain'?'#637987':weather==='sunset'?'#d4ad82':['basement','archive'].includes(id)?'#73736d':'#a3b6ba';
 const group=m==='group',pair=m==='pair'||m==='dialogue',moving=['walk','run','march','sneak'].includes(pose)||m==='chase';
 const asset=engine.options.characterStyle==='asset3d';let camera=(asset?assetCameraFor:cameraFor)(s.qaFallback?{...s,camera:'pull',composition:{...s.composition,horizontal:0,vertical:0,tilt:0,zoom:1,coverage:'wide'}}:s,shot,p,engine.canvas.width/engine.canvas.height,asset&&engine.options.realisticPilot===true);
  if(geminiPilot)camera=humanV2PilotCamera(camera,seconds,geminiPilot);
 engine._ensembleProof=null;engine._doorProof=null;engine._dialogueProof=null;const w=asset?(geminiPilot?window.StudioAsset3D.humanV2PilotWorld():window.StudioAsset3D.world()):shared||(shared=new World()),light={...lighting(id,weather),weather};w.start(engine.canvas.width,engine.canvas.height,camera.eye,camera.target,sky,light.key,camera.fov,light,{...camera,timelineSeconds:seconds,era:s.era||'default',diagnostic:engine.options.diagnosticProof===true,realisticPilot:engine.options.realisticPilot===true,humanV2:engine.options.humanV2===true,gaitExperiment:engine.options.gaitExperiment===true,offlineExport:engine.options.offlineExport===true,qualityProfile:engine.options.renderQualityProfile||'auto'});
 set(w,id,seconds);
 const realistic=asset&&engine.options.realisticPilot===true;
 let identities=null;
 if(realistic){
  if(!dialogueCasts.has(plan))dialogueCasts.set(plan,window.StudioAsset3D.castDialogue(plan.scenes));
  identities=dialogueCasts.get(plan);
 }

 const mood=asset?(s.semantic?.mood||window.StudioAsset3D.narrativeMood(s.semantic?.beatText||s.text||s.title,pose,s.pair,m)):s.emotion;const A={variant:s.variant,castId:identities?.get(s.variant),t:seconds,p,pose,prop:s.semantic?.prop,emotion:mood};
 if(group&&asset&&engine.options.realisticPilot===true){
  const members=ensembleFor(s.group,plan.seed,seconds,p,s.variant,s.secondaryVariant),seats=members.filter(a=>a.seated);
  const furniture=a=>{w.box([a.x,.78,a.z+.43],[.78,.08,.52],'#a88b69');for(const side of [-1,1])w.rod([a.x+side*.30,0,a.z+.43],[a.x+side*.30,.78,a.z+.43],.05,'#555b58');chair(w,a.x,a.z);};
  if(seats.length){if(w.fixedGroup&&!engine.options.referenceFurniture)w.fixedGroup('seats|'+seats.map(a=>a.x+','+a.z).join(';'),()=>{for(const a of seats)furniture(a);});else for(const a of seats)furniture(a);}
  for(const a of members)actor(w,{...A,...a,prop:null,castId:identities?.get(a.variant)});
  engine._ensembleProof={kind:s.group||'crowd',members};
 }
 else if(group){for(let row=0;row<2;row++)for(let j=0;j<3;j++){let x=(j-1)*1.02,z=-row*1.15;const sitting=s.group==='classroom';if(sitting){w.box([x,.78,z+.43],[.78,.08,.52],'#a88b69');for(const side of [-1,1])w.rod([x+side*.30,0,z+.43],[x+side*.30,.78,z+.43],.05,'#555b58');chair(w,x,z);}actor(w,{...A,x,z,variant:(s.variant+j+row*3)%32,castId:null,pose:sitting?'write':s.group==='workers'?'carry':'idle',seated:sitting,yaw:.1});}}
 else if(pair){
  const kind=s.pair||pose,q=smooth(p/.28)*smooth((1-p)/.18),contact=['high-five','handshake','gift','key','book-exchange','tool-exchange','handoff','fist-bump'].includes(kind),exchange=['gift','key','book-exchange','tool-exchange'].includes(kind);
  const high=kind==='high-five',pump=kind==='handshake'?Math.sin(p*Math.PI*6)*.025*q:0,yy=(high?1.58:1.23)+pump;
  const real=asset&&engine.options.realisticPilot===true&&contact,xa=real?-.33:-.43,xb=real?.33:.43,receive=exchange?smooth((p-.51)/.27):0;
  const beat=real?window.StudioAsset3D.contactBeat(kind,p):null,sideA=real?(kind==='handshake'?1:-1):1,sideB=real?1:-1;
  const dialogue=s.semantic?.dialogue,turn=dialogue==='listen'?'partner':dialogue?'actor':p<.53?'actor':'partner',speech=asset&&!contact&&m==='dialogue',speechOpen=speech?engine.speechOpenAt(seconds):null;
  const aa=actor(w,{...A,x:xa,yaw:real?1.05:.65,pose:real&&contact?'handoff':high?'wave':contact?'handoff':pose,contactSide:sideA,interaction:kind,contactGrip:beat?.grip,contactDirection:real?(high?[0,1,0]:[1,0,.15]):null,gaze:asset?[xb,1.47,.04]:null,speaking:speech&&turn==='actor',speechOpen:turn==='actor'?speechOpen:null,target:real?beat.a:contact?[mix(-.24,-.022,q),yy,.23]:null});
  const bb=actor(w,{...A,x:xb,yaw:real?-1.05:-.65,variant:s.secondaryVariant,castId:identities?.get(s.secondaryVariant),pose:contact?'handoff':speech?(turn==='partner'?'gesture':'listen'):'idle',contactSide:sideB,interaction:kind,contactGrip:beat?.grip,contactDirection:real?(high?[0,1,0]:[-1,0,.15]):null,gaze:asset?[xa,1.47,.04]:null,speaking:speech&&turn==='partner',speechOpen:turn==='partner'?speechOpen:null,emotion:speech&&turn==='actor'?'focus':asset&&mood==='fear'?'neutral':mood,target:real?beat.b:contact?[mix(.24,.022,q)+receive*.13,yy-receive*.10,.23]:null});
  if(speech)engine._dialogueProof={actor:s.variant,partner:s.secondaryVariant,turn,dialogue:dialogue||null,mood};
  if(exchange){const q2=real?beat.pass:smooth((p-.43)/.12),at=add(mul(aa.hands[sideA],1-q2),mul(bb.hands[sideB],q2));if(asset&&camera.kind==='interaction-insert')w.focusAt(at);if(asset&&kind==='tool-exchange'){w.rod(add(at,[0,-.055,0]),add(at,[0,.18,0]),.035,'#806447');w.box(add(at,[0,.18,0]),[.19,.065,.065],'#465d66');}else if(asset&&kind==='key'){w.rod(add(at,[-.055,.045,.025]),add(at,[.07,.045,.025]),.018,'#c3a56b');w.ball(add(at,[-.07,.045,.025]),[.065,.045,.021],'#c3a56b');w.box(add(at,[.058,.020,.025]),[.022,.045,.023],'#c3a56b');}else w.box(add(at,[0,.055,.018]),kind==='gift'?[.22,.20,.18]:kind==='key'?[.13,.035,.035]:[.20,.14,.06],kind==='gift'?'#ab5960':'#bfaa82');if(kind==='gift'){w.box(add(at,[0,.055,.113]),[.031,.20,.012],'#e8cf9b');w.box(add(at,[0,.055,.114]),[.22,.028,.012],'#e8cf9b');}}
 } else if(m==='device'){chair(w,-.36,.03);w.box([.2,.82,.35],[1.5,.10,.7],'#788b8e');for(const side of [-1,1])w.rod([.2+side*.62,0,.35],[.2+side*.62,.82,.35],.06,'#374c55');w.box([.48,1.27,.13],[.66,.49,.07],'#243b49');w.box([.48,1.27,.176],[.59,.41,.015],'#4a7585');for(let j=0;j<5;j++)w.box([.43,1.41-j*.06,.189],[.32-(j%3)*.05,.014,.012],'#83cdb9');w.box([.20,.89,.55],[.52,.035,.23],'#263943');actor(w,{...A,x:-.36,z:.03,yaw:.48,pose:'type',seated:true,targets:{'-1':[.04+.012*Math.sin(seconds*16),.92,.55],'1':[.27+.014*Math.sin(seconds*19),.92,.55]}});}
 else if(m==='evidence'){w.box([-.72,.68,.0],[.62,1.36,.54],'#887052');for(let i=0;i<3;i++)w.box([-.72,.25+i*.38,.29],[.55,.33,.06],'#a68c69');actor(w,{...A,x:.18,yaw:-.48,pose:'reach',prop:'envelope',target:[mix(-.4,.04,smooth(p)),1.0,.25]});}
 else if(asset&&engine.options.realisticPilot===true&&['open-door','knock'].includes(pose)){const b=doorBeat(p,pose==='knock');drawDoor(w,b,id);const a=actor(w,{...A,x:-.34,z:.19,yaw:2.48,pose:'reach',target:b.target,contactSide:1,contactGrip:pose==='knock'?'grasp':'grasp',contactDirection:[.38,0,-.92]});engine._doorProof={angle:b.angle,handle:b.handle,target:b.target,actual:a.hands[1],grip:b.grip};}
 else if(geminiPilot){actor(w,{...A,x:0,z:geminiPilot.walkDistance,distance:geminiPilot.walkDistance,yaw:0,pose:geminiPilot.pose,prop:null,gaze:geminiPilot.gazeCamera?camera.eye:null,geminiPose:geminiPilot,variant:0,castId:'anton'});engine._geminiPilotProof={...geminiPilot,renderer:'three-human-v2'};}
 else{const path=travelFor(s,p,asset&&engine.options.realisticPilot===true),d=moving?path.distance:0;if(asset&&engine.options.realisticPilot===true&&['sit','stand-up'].includes(pose))chair(w,0,-.12);actor(w,{...A,x:moving?path.x:0,distance:d,yaw:moving?Math.PI/2:.15,pose:m==='letter'?'read':m==='chase'?'run':pose});if(m==='chase')actor(w,{...A,x:path.x-.75,z:-.6,distance:d,yaw:Math.PI/2,variant:s.secondaryVariant,castId:identities?.get(s.secondaryVariant),pose:'run'});}
 if(asset&&engine.options.realisticPilot===true){const allowPeople=!group&&!pair&&['environment','establishing','tracking'].includes(camera.kind);w.ambient(id,seconds,weather,allowPeople,s.variant||0);}
 w.finish();engine._shadowMode=w.shadows?'packed-depth-pcf':'contact-fallback';engine._lensMode=asset?w.lensMode:(w.usePost?'depth-aware':'direct');engine._shotKind=camera.kind;engine._cameraProof={kind:camera.kind,eye:camera.eye,target:camera.target,maxX:camera.maxX,maxY:camera.maxY,top:camera.top,bottom:camera.bottom};
 const decorate=()=>{if(['rain','fog','storm','snow','wind','embers','dust','smoke'].includes(weather)){engine.weather(seconds,{accent:'#c6dce4'},weather,'front',.65);}engine.caption(seconds,{accent:'#e5c59c',secondary:'#a9d3d1'});};
 if(asset&&engine.options.offlineExport===true&&w.quality?.softwareRenderer){w.overlay((ctx,canvas)=>{const oldCanvas=engine.canvas,oldContext=engine.c;engine.canvas=canvas;engine.c=ctx;ctx.save();ctx.setTransform(canvas.width/432,0,0,canvas.height/768,0,0);decorate();ctx.restore();engine.canvas=oldCanvas;engine.c=oldContext;});engine._directFrameSource=w.canvas;}
 else{engine._directFrameSource=null;const c=engine.c;c.save();c.setTransform(1,0,0,1,0,0);c.drawImage(w.canvas,0,0,engine.canvas.width,engine.canvas.height);c.setTransform(engine.canvas.width/432,0,0,engine.canvas.height/768,0,0);decorate();c.restore();}engine._rendererUsed=asset?'three-asset-v1':'webgl-3d-v1';return true;
}
window.Motion3D={render,version:6,geometry,model,view,perspective,ortho,solve,gaitSample,actingArc,lighting,cameraFor,assetCameraFor,travelFor,ensembleFor,doorBeat};
const E=window.MotionEngine;if(E){const draw=E.prototype.draw;E.prototype.draw=function(t){if(['3d','asset3d'].includes(this.options.characterStyle)){if(!render(this,Number(t)||0))throw Error('Нет режиссёрского плана для 3D');return;}this._rendererUsed='canvas-2d';return draw.call(this,t);};}
})();

