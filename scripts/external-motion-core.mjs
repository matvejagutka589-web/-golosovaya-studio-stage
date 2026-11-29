// Original project code. Rotations only; contact and root-motion QA required.
const MOTION_MAP={
  "pelvis": "hips",
  "spine_01": "spine",
  "spine_03": "chest",
  "head": "head",
  "upperarm_l": "upperarm.l",
  "lowerarm_l": "lowerarm.l",
  "hand_l": "hand.l",
  "upperarm_r": "upperarm.r",
  "lowerarm_r": "lowerarm.r",
  "hand_r": "hand.r",
  "thigh_l": "upperleg.l",
  "calf_l": "lowerleg.l",
  "foot_l": "foot.l",
  "ball_l": "toes.l",
  "thigh_r": "upperleg.r",
  "calf_r": "lowerleg.r",
  "foot_r": "foot.r",
  "ball_r": "toes.r"
};
function norm(q){const n=Math.hypot(...q);if(!Number.isFinite(n)||n<1e-8)throw Error("Bad quaternion");return q.map(x=>x/n);}

function mul(a,b){const [x,y,z,w]=a,[X,Y,Z,W]=b;return norm([w*X+x*W+y*Z-z*Y,w*Y-x*Z+y*W+z*X,w*Z+x*Y-y*X+z*W,w*W-x*X-y*Y-z*Z]);}

function inv(q){return [-q[0],-q[1],-q[2],q[3]];}

function slerp(a,b,t){let d=a.reduce((v,x,i)=>v+x*b[i],0);if(d<0){b=b.map(x=>-x);d=-d;}d=Math.min(1,d);if(d>.9995)return norm(a.map((x,i)=>x+(b[i]-x)*t));const th=Math.acos(d),s=Math.sin(th);return norm(a.map((x,i)=>(Math.sin((1-t)*th)*x+Math.sin(t*th)*b[i])/s));}

function parseGLB(bytes){const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),n=v.getUint32(12,true),end=20+n;if(v.getUint32(0,true)!==0x46546c67||v.getUint32(4,true)!==2||v.getUint32(8,true)!==bytes.length||v.getUint32(16,true)!==0x4e4f534a||v.getUint32(end+4,true)!==0x004e4942||end+8+v.getUint32(end,true)!==bytes.length)throw Error("Invalid GLB");return {json:JSON.parse(new TextDecoder().decode(bytes.subarray(20,end))),bin:bytes.subarray(end+8)};}

function rig(doc){
 const nodes=doc.nodes,parents=Array(nodes.length).fill(-1),ids=new Map(),rest=nodes.map(n=>norm(n.rotation||[0,0,0,1]));
 nodes.forEach((n,i)=>{if(n.matrix)throw Error("Matrix transforms not supported");if(n.name){if(ids.has(n.name))throw Error("Duplicate node name "+n.name);ids.set(n.name,i);}for(const k of n.children||[]){if(parents[k]!==-1)throw Error("Multiple parents");parents[k]=i;}});
 const world=local=>{const out=[];const visiting=new Set();function get(i){if(out[i])return out[i];if(visiting.has(i))throw Error("Cyclic rig");visiting.add(i);const p=parents[i];out[i]=p<0?local[i]:mul(get(p),local[i]);visiting.delete(i);return out[i];}nodes.forEach((_,i)=>get(i));return out;};
 return {ids,parents,rest,world,restWorld:world(rest)};
}

function readFloat(doc,bin,id,dim){const a=doc.accessors[id],v=doc.bufferViews[a.bufferView],offset=(a.byteOffset||0)+(v.byteOffset||0),stride=v.byteStride||dim*4;if(a.componentType!==5126||a.sparse||v.buffer!==0||a.type!==(dim===1?"SCALAR":"VEC4")||!a.count||offset+(a.count-1)*stride+dim*4>bin.length)throw Error("Unsupported float accessor "+id);const dv=new DataView(bin.buffer,bin.byteOffset,bin.byteLength),out=Array.from({length:a.count},(_,i)=>Array.from({length:dim},(_,k)=>dv.getFloat32(offset+i*stride+k*4,true)));if(out.some(v=>v.some(x=>!Number.isFinite(x))))throw Error("Nonfinite source track");return out;}

function retarget(target,source,bin,clipName,alias,fps=30){
 const tr=rig(target),sr=rig(source),pairs=Object.entries(MOTION_MAP).map(([t,s])=>[tr.ids.get(t),sr.ids.get(s),t,s]);if(pairs.some(p=>p[0]===undefined||p[1]===undefined))throw Error("Rig mapping incomplete");if(new Set(pairs.map(p=>p[0])).size!==pairs.length)throw Error("Duplicate mapping");
 const clip=source.animations.find(a=>a.name===clipName);if(!clip)throw Error("Missing source clip "+clipName);
 const tracks=new Map();let duration=0;
 for(const c of clip.channels){if(c.target.path!=="rotation")continue;const s=clip.samplers[c.sampler],ts=readFloat(source,bin,s.input,1).map(v=>v[0]),qs=readFloat(source,bin,s.output,4).map(norm);if(!["LINEAR","STEP",undefined].includes(s.interpolation)||ts.length!==qs.length||ts[0]<0||ts.some((v,i)=>i>0&&v<=ts[i-1]))throw Error("Unsupported rotation sampling");tracks.set(c.target.node,{ts,qs,step:s.interpolation==="STEP"});duration=Math.max(duration,ts.at(-1));}
 if(!Number.isFinite(duration)||duration<=0||duration>20||pairs.some(p=>!tracks.has(p[1])))throw Error("Incomplete source clip");
 const n=Math.ceil(duration*fps)+1,times=Array.from({length:n},(_,i)=>i===n-1?duration:i*duration/(n-1)),mapped=new Map(pairs.map(p=>[p[0],p[1]])),values=new Map(pairs.map(p=>[p[0],[]]));
 function sample(a,t){const {ts,qs,step}=a;if(t<=ts[0])return qs[0];if(t>=ts.at(-1))return qs.at(-1);let l=0,h=ts.length-1;while(h-l>1){const m=(l+h)>>1;if(ts[m]<=t)l=m;else h=m;}return step?qs[l]:slerp(qs[l],qs[h],(t-ts[l])/(ts[h]-ts[l]));}
 for(const t of times){
  const local=sr.rest.map((q,i)=>tracks.has(i)?sample(tracks.get(i),t):q),sw=sr.world(local),tw=[],tl=[];
  function get(i){if(tw[i])return tw[i];const p=tr.parents[i],parent=p<0?[0,0,0,1]:get(p),s=mapped.get(i);if(s===undefined){tl[i]=tr.rest[i];tw[i]=mul(parent,tl[i]);}else{tw[i]=mul(mul(sw[s],inv(sr.restWorld[s])),tr.restWorld[i]);tl[i]=mul(inv(parent),tw[i]);}return tw[i];}
  for(const [i] of pairs){get(i);let q=tl[i],v=values.get(i),last=v.at(-1);if(last&&last.reduce((d,x,k)=>d+x*q[k],0)<0)q=q.map(x=>-x);v.push(q);}
 }
 const result={name:alias,sourceClip:clipName,duration,times,tracks:pairs.map(([node,,name])=>({node,name,quaternions:values.get(node)})),rootMotion:"in-place; source translation discarded"};
 for(const tr of result.tracks)if(tr.quaternions.some(q=>Math.abs(Math.hypot(...q)-1)>1e-5))throw Error("Invalid result rotation");
 return result;
}

function appendClips(target,bin,clips){
 const j=JSON.parse(JSON.stringify(target));j.animations||=[];let len=bin.length;const chunks=[bin];
 function append(vals,dim){const pad=(4-len%4)%4;if(pad){chunks.push(new Uint8Array(pad));len+=pad;}const b=new Uint8Array(vals.length*4),dv=new DataView(b.buffer);vals.forEach((x,i)=>dv.setFloat32(i*4,x,true));const view=j.bufferViews.push({buffer:0,byteOffset:len,byteLength:b.length})-1;chunks.push(b);len+=b.length;const a={bufferView:view,componentType:5126,count:vals.length/dim,type:dim===1?"SCALAR":"VEC4"};if(dim===1){a.min=[vals[0]];a.max=[vals.at(-1)];}return j.accessors.push(a)-1;}
 for(const clip of clips){if(j.animations.some(a=>a.name===clip.name))throw Error("Clip name collision "+clip.name);const input=append(clip.times,1),channels=[],samplers=[];for(const t of clip.tracks){const output=append(t.quaternions.flat(),4);channels.push({sampler:samplers.length,target:{node:t.node,path:"rotation"}});samplers.push({input,output,interpolation:"LINEAR"});}j.animations.push({name:clip.name,channels,samplers});}
 const result=new Uint8Array(len);let offset=0;for(const c of chunks){result.set(c,offset);offset+=c.length;}j.buffers[0].byteLength=len;return {json:j,bin:result};
}
export {MOTION_MAP,parseGLB,retarget,appendClips};
