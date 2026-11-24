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
function geometry(type){
 if(profiles[type])return ringMesh(profiles[type]);const out=[],emit=(p,n)=>out.push(...p,...n),tri=(a,b,c,n)=>{emit(a,n);emit(b,n);emit(c,n);};
 if(type==='box'){for(const [n,u,v] of [[[1,0,0],[0,1,0],[0,0,1]],[[-1,0,0],[0,1,0],[0,0,-1]],[[0,1,0],[0,0,1],[1,0,0]],[[0,-1,0],[0,0,1],[-1,0,0]],[[0,0,1],[1,0,0],[0,1,0]],[[0,0,-1],[-1,0,0],[0,1,0]]]){const p=(x,y)=>add(mul(n,.5),add(mul(u,x),mul(v,y)));tri(p(-.5,-.5),p(.5,-.5),p(.5,.5),n);tri(p(-.5,-.5),p(.5,.5),p(-.5,.5),n);}}
 else if(type==='sphere'){const at=(i,j)=>{const a=i*Math.PI/12,b=j*Math.PI*2/20;return [Math.sin(a)*Math.cos(b),Math.cos(a),Math.sin(a)*Math.sin(b)];};for(let i=0;i<12;i++)for(let j=0;j<20;j++){const a=at(i,j),b=at(i+1,j),c=at(i+1,j+1),d=at(i,j+1);for(const n of [a,b,c,a,c,d])emit(mul(n,.5),n);}}
 else {const top=type==='cone'?0:.5;for(let j=0;j<20;j++){const a=j*Math.PI/10,b=(j+1)*Math.PI/10,A=[Math.cos(a)*.5,-.5,Math.sin(a)*.5],B=[Math.cos(b)*.5,-.5,Math.sin(b)*.5],C=[Math.cos(b)*top,.5,Math.sin(b)*top],D=[Math.cos(a)*top,.5,Math.sin(a)*top];const n=unit([Math.cos((a+b)/2),type==='cone'?.5:0,Math.sin((a+b)/2)]);tri(A,B,C,n);tri(A,C,D,n);tri([0,-.5,0],B,A,[0,-1,0]);if(top)tri([0,.5,0],D,C,[0,1,0]);}}
 return new Float32Array(out);}
const VS='attribute vec3 p;attribute vec3 n;uniform mat4 vp,m;varying vec3 N,W;void main(){vec4 w=m*vec4(p,1.);W=w.xyz;vec3 a=m[0].xyz,b=m[1].xyz,c=m[2].xyz;N=normalize(a*n.x/max(dot(a,a),.00001)+b*n.y/max(dot(b,b),.00001)+c*n.z/max(dot(c,c),.00001));gl_Position=vp*w;}';
const FS='precision mediump float;varying vec3 N,W;uniform vec3 col,sky,eye,key;uniform float unlit;void main(){vec3 n=normalize(N);float d=max(dot(n,normalize(key)),0.);float rim=pow(1.-max(dot(n,normalize(eye-W)),0.),3.);float oc=clamp(W.y*.8+.47,.38,1.);vec3 lit=col*(.43+.65*d)*oc+vec3(.07,.10,.13)*rim;lit=mix(lit,col,unlit);float f=smoothstep(8.,32.,length(eye-W));gl_FragColor=vec4(mix(lit,sky,f),1.);}';
let shared=null;
class World{
 constructor(){this.canvas=document.createElement('canvas');const g=this.g=this.canvas.getContext('webgl',{alpha:false,antialias:true,preserveDrawingBuffer:true});if(!g)throw Error('3D требует WebGL. Выбери резервный 2D режим.');const compile=(type,src)=>{let sh=g.createShader(type);g.shaderSource(sh,src);g.compileShader(sh);if(!g.getShaderParameter(sh,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(sh));return sh;};let p=this.p=g.createProgram();g.attachShader(p,compile(g.VERTEX_SHADER,VS));g.attachShader(p,compile(g.FRAGMENT_SHADER,FS));g.linkProgram(p);if(!g.getProgramParameter(p,g.LINK_STATUS))throw Error(g.getProgramInfoLog(p));this.loc={};for(const k of ['vp','m','col','sky','eye','key','unlit'])this.loc[k]=g.getUniformLocation(p,k);this.a=[g.getAttribLocation(p,'p'),g.getAttribLocation(p,'n')];this.mesh={};for(const k of ['box','sphere','cylinder','cone',...Object.keys(profiles)]){const data=geometry(k),buf=g.createBuffer();g.bindBuffer(g.ARRAY_BUFFER,buf);g.bufferData(g.ARRAY_BUFFER,data,g.STATIC_DRAW);this.mesh[k]={buf,count:data.length/6};}this.dynamic=g.createBuffer();g.enable(g.DEPTH_TEST);}
 start(w,h,eye,target,sky,key,fov=.64){const g=this.g;if(g.isContextLost())throw Error('WebGL context lost');if(this.canvas.width!==w||this.canvas.height!==h){this.canvas.width=w;this.canvas.height=h;}g.viewport(0,0,w,h);g.clearColor(...rgb(sky),1);g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);g.useProgram(this.p);g.uniformMatrix4fv(this.loc.vp,false,matrix(perspective(w/h,fov),view(eye,target)));g.uniform3fv(this.loc.sky,rgb(sky));g.uniform3fv(this.loc.eye,eye);g.uniform3fv(this.loc.key,key);this.last=null;this.calls=0;}
 draw(type,p,s,col,yaw=0,basis=null,unlit=0){const g=this.g,o=this.mesh[type];if(this.last!==type){g.bindBuffer(g.ARRAY_BUFFER,o.buf);for(let i=0;i<2;i++){g.enableVertexAttribArray(this.a[i]);g.vertexAttribPointer(this.a[i],3,g.FLOAT,false,24,i*12);}this.last=type;}g.uniformMatrix4fv(this.loc.m,false,model(p,s,yaw,basis));g.uniform3fv(this.loc.col,rgb(col));g.uniform1f(this.loc.unlit,unlit);g.drawArrays(g.TRIANGLES,0,o.count);this.calls++;}
 // A single flexible tube spans both bones; no disconnected joint spheres.
 limb(points,radii,col){
  const g=this.g,rows=[],segments=10;
  for(let i=0;i<points.length;i++){
   const tangent=unit(sub(points[Math.min(i+1,points.length-1)],points[Math.max(i-1,0)]));
   const ref=Math.abs(tangent[1])>.9?[0,0,1]:[0,1,0],x=unit(cross(ref,tangent)),z=unit(cross(tangent,x));
   rows.push(Array.from({length:segments},(_,j)=>{const a=j*Math.PI*2/segments,n=add(mul(x,Math.cos(a)),mul(z,Math.sin(a)));return {p:add(points[i],mul(n,radii[i])),n};}));
  }
  const out=[];for(let i=0;i<rows.length-1;i++)for(let j=0;j<segments;j++){const k=(j+1)%segments;for(const o of [rows[i][j],rows[i+1][j],rows[i+1][k],rows[i][j],rows[i+1][k],rows[i][k]])out.push(...o.p,...o.n);}
  g.bindBuffer(g.ARRAY_BUFFER,this.dynamic);g.bufferData(g.ARRAY_BUFFER,new Float32Array(out),g.DYNAMIC_DRAW);
  for(let i=0;i<2;i++){g.enableVertexAttribArray(this.a[i]);g.vertexAttribPointer(this.a[i],3,g.FLOAT,false,24,i*12);}
  g.uniformMatrix4fv(this.loc.m,false,model([0,0,0],[1,1,1]));g.uniform3fv(this.loc.col,rgb(col));g.uniform1f(this.loc.unlit,0);g.drawArrays(g.TRIANGLES,0,out.length/6);this.last=null;this.calls++;
 }
 box(p,s,c,y=0){this.draw('box',p,s,c,y);}
 ball(p,s,c,y=0){this.draw('sphere',p,s,c,y);}
 rod(a,b,width,c,shape='cylinder'){const y=unit(sub(b,a)),x=unit(cross(Math.abs(y[1])>.94?[0,0,1]:[0,1,0],y)),z=cross(x,y);this.draw(shape,mul(add(a,b),.5),[width,Math.hypot(...sub(b,a)),width],c,0,[x,y,z]);}
}
const palette=['#3b5360','#805747','#536a51','#61566d','#8e7958','#486373'];
const skins=['#c99675','#e4b893','#a86e51','#d6a483','#e9c5a6','#92634e'];
const hair=['#332b29','#65483a','#252a30','#a49785','#49372e','#252629'];
const noise=(i,j=0)=>{let a=Math.sin(i*127.1+j*41.7)*43758.5453;return a-Math.floor(a);};
function set(w,id,t){
 const outdoors=['alley','station','bridge','square','beach','mountain','river','forest','park'].includes(id);
 const ground=outdoors?'#737c70':'#62605b';
 w.box([0,-.12,0],[50,.2,50],ground);
 if(outdoors){
  if(['mountain','beach','river','forest','park'].includes(id)){
   for(let i=0;i<12;i++){let x=(i-5.5)*3,z=-12-noise(i,1)*8,h=2+noise(i,3)*4;w.draw('cone',[x,h*.5,z],[4+noise(i,5)*3,h,5],'#7b8e91');if(id==='mountain')w.draw('cone',[x,h*.85,z],[1.5,h*.30,1.9],'#dce3df');}
   if(id==='beach'||id==='river'){w.box([0,.01,-6],[35,.12,9],'#4d8999');for(let i=0;i<20;i++)w.box([(noise(i,3)-.5)*25,.08,-3-noise(i,4)*6],[.5+noise(i)*2,.012,.08],'#a6c3c1',Math.sin(t*.7+i)*.07);}
   if(id==='forest'||id==='park')for(let i=0;i<16;i++){const x=(i%2?1:-1)*(2.8+noise(i)*5),z=-noise(i,3)*12;w.rod([x,0,z],[x,3.6,z],.23,'#514637');w.ball([x,3.6,z],[1.8,2.2,1.8],'#405d48');}
  }else if(id==='bridge'){
   for(const side of [-1,1]){w.box([side*3,-.01,0],[.25,.15,30],'#b5aca0');w.rod([side*2.8,.9,5],[side*2.8,.9,-18],.08,'#354b54');for(let i=0;i<10;i++)w.rod([side*2.8,0,5-i*2.4],[side*2.8,1,5-i*2.4],.08,'#435862');w.box([side*3.5,2.7,-10],[.5,5.4,.7],'#75868c');}
  }else{
   for(let i=0;i<10;i++){const x=(i%2?1:-1)*(4+noise(i)*2),z=-2-Math.floor(i/2)*4,h=3+noise(i,7)*4;w.box([x,h*.5,z],[2.5,h,3.3],['#8e8171','#677b81','#a69784'][i%3]);for(let y=.8;y<h-.4;y+=1)for(let k=0;k<2;k++)w.box([x-.65+k*1.2,y,z+1.67],[.55,.62,.04],'#314a59');}
   if(id==='station'){w.box([-3,1,-4],[1.8,2,7],'#54717e');for(let i=0;i<5;i++)w.box([-2.08,1.2,-6.8+i*1.2],[.04,.7,.7],'#a2bdc2');w.box([0,3.7,-3],[7,.16,11],'#65737a');}
  }
 }else{
  w.box([0,2.4,-5.6],[13,4.8,.2],id==='basement'?'#605c54':id==='laboratory'?'#91a6a6':'#7e827c');
  for(const side of [-1,1])w.box([side*6,2.4,-1],[.2,4.8,10],'#535d60');
  for(let i=0;i<5;i++)w.box([0,4.1,-5+i*1.8],[6,.10,.16],'#dce4d6');
  if(['archive','library','warehouse','server-room','factory','garage','workshop'].includes(id)){
   for(const side of [-1,1])for(let j=0;j<3;j++){let x=side*(3.2+j*.8),z=-1.8-j*1.5;w.box([x,1.45,z],[1.35,2.9,.65],'#444f50');for(let k=0;k<5;k++){const y=.3+k*.52;w.box([x,y,z+.35],[1.2,.05,.6],'#9b9179');for(let b=0;b<5;b++)w.box([x-.46+b*.23,y+.19,z+.21],[.17,.34,.31],id==='server-room'?'#526771':palette[(b+k)%6]);if(id==='server-room')w.ball([x+.43,y+.17,z+.39],[.045,.045,.045],Math.sin(t*3+j+k)>0?'#83dbaf':'#d9ac61');}}
  }else if(id==='school'){
   w.box([0,2.1,-5.45],[4.2,1.5,.09],'#365c50');for(let j=0;j<4;j++)w.box([-.5,2.57-j*.25,-5.38],[2.3-j*.3,.018,.02],'#b8cbbb');
  }else if(id==='laboratory'){for(const side of [-1,1]){w.box([side*3,1,-3],[2,.13,1],'#bac9c4');for(let i=0;i<4;i++)w.draw('cylinder',[side*3-.6+i*.4,1.29,-3],[.15,.43,.15],['#77ad9c','#c7b87f','#8bb3bc'][i%3]);}}
  else if(id==='basement'){for(let j=0;j<8;j++)for(let i=0;i<12;i++)w.box([-5.5+i+.5*(j%2),.28+j*.53,-5.43],[.94,.47,.05],'#746a60');w.box([0,1.3,-5.25],[1.2,2.6,.1],'#343b3b');}
  else if(id==='cafe'){for(const side of [-1,1]){w.box([side*3,1,-3],[1.6,.12,1.2],'#a98963');w.rod([side*3,0,-3],[side*3,1,-3],.16,'#3d4648');w.box([side*3,2.2,-5.45],[1.5,1.6,.1],'#abc2bf');}}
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
function actor(w,{x=0,z=0,yaw=0,variant=0,pose='idle',t=0,p=.5,target=null,prop=null,seated=false}){
 const i=((Number(variant)||0)%32+32)%32,skin=skins[i%6],coat=i===10||i===15?'#d3dad3':palette[(i*5)%6],trouser='#303c43',h=1+(i%5-2)*.035,slim=.88+(i%4)*.06;
 const to=a=>[x+a[0]*Math.cos(yaw)+a[2]*Math.sin(yaw),a[1]*h,z-a[0]*Math.sin(yaw)+a[2]*Math.cos(yaw)];
 const ball=(p,s,c)=>w.ball(to(p),s.map(v=>v*h),c,yaw),box=(p,s,c)=>w.box(to(p),s.map(v=>v*h),c,yaw),rod=(a,b,d,c)=>w.rod(to(a),to(b),d*h,c);
 const gait=['walk','run','march','sneak'].includes(pose),phase=t*(pose==='run'?12:7),bob=gait?.032*Math.abs(Math.sin(phase)):0,hip=seated?.72:.96+bob,shoulder=hip+.53;
 // Ground contact ellipse is geometry, not a screen-space sprite.
 w.ball([x,.012,z],[.73,.018,.47],'#414a47');
 const mesh=(type,p,s,c)=>w.draw(type,to(p),s.map(v=>v*h),c,yaw);
 mesh('jacket',[0,hip+.235,0],[.45*slim,.64,.28],coat);
 mesh('pants',[0,hip-.065,0],[.36*slim,.23,.25],trouser);
 // Collar, shirt, lapels and closure are physical details on the torso.
 const formal=[10,12,15,20,21,30].includes(i),lining=formal?'#d7d8cf':'#35474d';
 box([0,shoulder-.075,.119],[.105,.18,.025],lining);
 for(const side of [-1,1]){w.rod(to([side*.115,shoulder-.025,.102]),to([side*.025,shoulder-.20,.146]),.038*h,coat);if(formal)box([side*.108,hip+.18,.142],[.075,.055,.018],coat);}
 for(let k=0;k<3;k++)ball([0,hip+.12+k*.085,.15],[.017,.017,.012],'#555858');
 rod([0,shoulder-.02,0],[0,shoulder+.15,0],.13,skin);
 const headY=shoulder+.27;
 mesh('head',[0,headY,0],[.26+(i%4)*.012,.34+(i%5)*.009,.28],skin);if(i===10||i===11){for(const side of [-1,1])ball([side*.12,headY+.05,-.02],[.075,.17,.25],'#b8b6ae');}else{mesh('haircap',[0,headY+.105,-.023],[.29,.23,.30],hair[i%6]);if([9,13,19,24,27,29].includes(i))ball([0,headY-.09,-.095],[.25,.40,.15],hair[i%6]);}
 // Hair, ears, eyes and nose are actual geometry in the head frame.
 const blink=Math.pow(Math.max(0,Math.cos(t*1.53+i*.37)),100);for(const side of [-1,1]){ball([side*.135,headY-.025,0],[.043,.068,.045],skin);ball([side*.055,headY+.015,.126],[.044,.018*(1-.93*blink),.012],'#d8d3c9');ball([side*.055+.004*Math.sin(t*.8+i),headY+.015,.134],[.018,.017*(1-.93*blink),.007],'#323a3c');box([side*.054,headY+.039,.124],[.055,.008,.012],hair[i%6]);}
 ball([0,headY-.036,.144],[.048,.066,.053],skin);ball([0,headY-.092,.119],[.073,.013+.006*Math.sin(t*8)**2,.017],'#70453f');if([9,10,15,20,27].includes(i)){for(const side of [-1,1]){box([side*.055,headY+.045,.148],[.065,.012,.015],'#65564d');box([side*.055,headY-.012,.148],[.065,.009,.015],'#65564d');}box([0,headY+.018,.148],[.035,.01,.015],'#65564d');}
 const hands={};
 const bendLimb=(a,b,upper,lower,hint,radii,color)=>{
  const q=solve(a,b,upper,lower,hint),j=q.joint,e=q.end;
  const points=[a,add(mul(a,.48),mul(j,.52)),add(mul(a,.12),mul(j,.88)),j,add(mul(j,.86),mul(e,.14)),add(mul(j,.42),mul(e,.58)),e].map(to);
  w.limb(points,radii.map(v=>v*h),color);return e;
 };
 for(const side of [-1,1]){
  const swing=gait?Math.sin(phase+side*Math.PI*.5):0,foot=[side*.11,seated?.12:.085+Math.max(0,swing)*.11,gait?swing*.22:seated?.31:0];
  const ankle=bendLimb([side*.11,hip,0],foot,.46,.44,[0,0,1],[.09,.082,.066,.065,.063,.052,.043].map(v=>v*slim),trouser);
  mesh('shoe',add(ankle,[0,-.025,.065]),[.14,.105,.26],'#282e34');
  let elbow=[side*.27,shoulder-.27,gait?-swing*.14:.02],hand=[side*.25,shoulder-.52,gait?-swing*.24:.04];
  if(['book','read','inspect','type','write'].includes(pose)){elbow=[side*.23,shoulder-.24,.16];hand=[side*.12,shoulder-.32,.35];}
  if(['handoff','handshake','reach','wave','recoil','point','gesture'].includes(pose)){const q=smooth(p/.3)*smooth((1-p)/.15);elbow=[side*.28,shoulder-.15*q,.12*q];hand=[side*.22,shoulder-.48+q*(pose==='wave'?.72:.24),.04+q*.34];}
  if(target&&side===1){const local=sub(target,[x,0,z]);hand=[local[0]*Math.cos(yaw)-local[2]*Math.sin(yaw),local[1]/h,local[0]*Math.sin(yaw)+local[2]*Math.cos(yaw)];elbow=[mix(side*.23,hand[0],.43),mix(shoulder-.10,hand[1],.45),mix(0,hand[2],.53)];}
  const a=[side*.22*slim,shoulder-.05,0],goal=hand;const wrist=bendLimb(a,goal,.30,.28,[side*.65,-.45,.35],[.071,.065,.052,.052,.049,.043,.038],coat);hands[side]=wrist;ball(wrist,[.072,.102,.058],skin);
 }
 if(prop==='sample'){const at=mul(add(hands[-1],hands[1]),.5);w.draw('cylinder',to(add(at,[0,.08,.035])),[.075,.24,.075],'#73bbab',yaw);mesh('shoe',add(at,[0,.20,.035]),[.078,.035,.078],'#435c60');}
 if(prop==='book'||pose==='book'||pose==='read'){const at=mul(add(hands[-1],hands[1]),.5);box(add(at,[0,.04,.035]),[.32,.22,.045],'#8a6045');box(add(at,[0,.04,.060]),[.29,.20,.015],'#e2d2ac');}
 if(prop==='envelope'){if(target)w.box(add(to(hands[1]),[0,.045,.03]),[.28,.17,.025],'#d4b88b',yaw);else box([.12,shoulder-.29,.34],[.28,.17,.025],'#d4b88b');}
}
function render(engine,seconds){
 const plan=engine.options.plan;if(!plan?.scenes?.length)return false;
 const s=plan.scenes.find(q=>seconds>=q.start&&seconds<q.end)||plan.scenes.at(-1),m=s.semantic?.mode||s.mode,p=clamp((seconds-s.start)/(s.end-s.start)),id=s.location||'office',pose=s.pose||'idle';
 const weather=s.atmosphere||'clear',sky=weather==='rain'?'#637987':weather==='sunset'?'#d4ad82':['basement','archive'].includes(id)?'#73736d':'#a3b6ba';
 const group=m==='group',pair=m==='pair'||m==='dialogue',moving=['walk','run','march','sneak'].includes(pose)||m==='chase';
 const zoom=group?8.6:pair?6.7:m==='device'?6.8:4.9,angle=(m==='device'?.48:pair?.06:m==='evidence'?-.27:.16)+(p-.5)*.11;
 const target=[moving?mix(-.65,.65,smooth(p))*.6:0,1.03,0];
 const eye=[target[0]+Math.sin(angle)*zoom,2.25+(group?.42:0),Math.cos(angle)*zoom];
 const w=shared||(shared=new World());w.start(engine.canvas.width,engine.canvas.height,eye,target,sky,weather==='rain'?[.2,1,.4]:[-.6,1,.7],group?.75:.66);
 set(w,id,seconds);
 const A={variant:s.variant,t:seconds,p,pose,prop:s.semantic?.prop};
 if(group){for(let row=0;row<2;row++)for(let j=0;j<3;j++){let x=(j-1)*1.02,z=-row*1.15;const sitting=s.group==='classroom';if(sitting){w.box([x,.62,z-.14],[.78,.10,.5],'#a88b69');for(const side of [-1,1])w.rod([x+side*.30,0,z-.14],[x+side*.30,.62,z-.14],.05,'#555b58');}actor(w,{...A,x,z,variant:(s.variant+j+row*3)%32,pose:sitting?'write':s.group==='workers'?'carry':'idle',seated:sitting,yaw:.1});}}
 else if(pair){const kind=s.pair||pose,q=smooth(p/.28)*smooth((1-p)/.18),hand=[0,kind==='high-five'?1.7:1.23,.12],contact=['high-five','handshake','gift','key','book-exchange','tool-exchange','handoff','fist-bump'].includes(kind);actor(w,{...A,x:-.70,yaw:.72,pose:kind==='high-five'?'wave':contact?'handoff':pose,target:contact?[mix(-.43,hand[0],q),hand[1],.12]:null});actor(w,{...A,x:.70,yaw:-.72,variant:s.secondaryVariant,pose:contact?'handoff':'idle',target:contact?[mix(.43,hand[0],q),hand[1],.12]:null});if(['gift','key','book-exchange','tool-exchange'].includes(kind)){const q2=smooth((p-.43)/.12),xx=mix(mix(-.43,0,q),mix(.43,0,q),q2);w.box([xx,1.27,.13],kind==='gift'?[.22,.2,.18]:kind==='key'?[.13,.035,.035]:[.20,.14,.06],kind==='gift'?'#ab5960':'#bfaa82');}}
 else if(m==='device'){w.box([.2,.82,.35],[1.5,.10,.7],'#788b8e');for(const side of [-1,1])w.rod([.2+side*.62,0,.35],[.2+side*.62,.82,.35],.06,'#374c55');w.box([.48,1.27,.13],[.66,.49,.07],'#243b49');w.box([.48,1.27,.176],[.59,.41,.015],'#4a7585');for(let j=0;j<5;j++)w.box([.43,1.41-j*.06,.189],[.32-(j%3)*.05,.014,.012],'#83cdb9');w.box([.20,.89,.55],[.52,.035,.23],'#263943');actor(w,{...A,x:-.36,z:.03,yaw:.48,pose:'type',seated:true,target:[.2,.9,.55]});}
 else if(m==='evidence'){w.box([-.72,.68,.0],[.62,1.36,.54],'#887052');for(let i=0;i<3;i++)w.box([-.72,.25+i*.38,.29],[.55,.33,.06],'#a68c69');actor(w,{...A,x:.18,yaw:-.48,pose:'reach',prop:'envelope',target:[mix(-.4,.04,smooth(p)),1.0,.25]});}
 else{actor(w,{...A,x:moving?mix(-.85,.85,smooth(p)):0,yaw:moving?.9:.15,pose:m==='letter'?'read':pose});if(m==='chase')actor(w,{...A,x:mix(-1.6,.1,smooth(p)),z:-.6,yaw:.9,variant:s.secondaryVariant,pose:'run'});}
 const c=engine.c;c.save();c.setTransform(1,0,0,1,0,0);c.drawImage(w.canvas,0,0,engine.canvas.width,engine.canvas.height);c.setTransform(engine.canvas.width/432,0,0,engine.canvas.height/768,0,0);if(weather==='rain'||weather==='fog'||weather==='storm')engine.weather(seconds,{accent:'#c6dce4'},weather,'front',.65);engine.caption(seconds,{accent:'#e5c59c',secondary:'#a9d3d1'});c.restore();engine._rendererUsed='webgl-3d-v1';return true;
}
window.Motion3D={render,version:2,geometry,model,view,perspective,solve};
const E=window.MotionEngine;if(E){const draw=E.prototype.draw;E.prototype.draw=function(t){if(this.options.characterStyle==='3d'){if(!render(this,Number(t)||0))throw Error('Нет режиссёрского плана для 3D');return;}this._rendererUsed='canvas-2d';return draw.call(this,t);};}
})();