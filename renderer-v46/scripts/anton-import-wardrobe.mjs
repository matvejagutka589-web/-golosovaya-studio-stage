import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
// Original integration code; imported data is CC0, not upstream GPL code.
export function fitImportedWardrobe(target, originalBin, garments){
 const j=JSON.parse(JSON.stringify(target)),bin=new Uint8Array(originalBin),body=j.nodes.find(n=>n.name==='HumanV2Body'),root=j.nodes.find(n=>n.name==='HumanV2Rig'),skin=j.skins[body?.skin];
 if(!body||!root||skin?.joints.length!==53)throw Error('Unexpected Human V2 rig');
 const names=skin.joints.map(i=>j.nodes[i].name),mesh=j.meshes[body.mesh],sourcePrims=mesh.primitives;
 const chunks=[bin];let length=bin.length;
 const report={joints:53,garments:[],removedShells:0,maskedTriangles:0,retainedTriangles:0,faceMorphs:sourcePrims[0].targets?.length||0};
 const add=(a,b)=>a.map((x,i)=>x+b[i]),sub=(a,b)=>a.map((x,i)=>x-b[i]),mul=(a,k)=>a.map(x=>x*k),dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),norm=a=>Math.hypot(...a),unit=a=>mul(a,1/Math.max(1e-10,norm(a)));
 function reader(doc,data,index){
  const a=doc.accessors[index],v=doc.bufferViews[a.bufferView],n={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}[a.type],size={5121:1,5123:2,5125:4,5126:4}[a.componentType],o=(v.byteOffset||0)+(a.byteOffset||0),stride=v.byteStride||n*size;
  if(!n||!size||a.sparse||v.buffer!==0||o+(a.count-1)*stride+n*size>data.length)throw Error('Unsupported base accessor '+index);
  const dv=new DataView(data.buffer,data.byteOffset,data.byteLength);
  return {a,get(i){return Array.from({length:n},(_,k)=>{const p=o+i*stride+k*size;return a.componentType===5126?dv.getFloat32(p,true):a.componentType===5125?dv.getUint32(p,true):a.componentType===5123?dv.getUint16(p,true):dv.getUint8(p);});}};
 }
 function append(bytes,targetType){const pad=(4-length%4)%4;if(pad){chunks.push(new Uint8Array(pad));length+=pad;}const v={buffer:0,byteOffset:length,byteLength:bytes.length};if(targetType)v.target=targetType;chunks.push(bytes);length+=bytes.length;return j.bufferViews.push(v)-1;}
 function acc(values,n,type=5126,bounds=false){const bytes=new Uint8Array(values.length*(type===5126?4:type===5123?2:1)),dv=new DataView(bytes.buffer);values.forEach((v,i)=>{if(!Number.isFinite(v))throw Error('Nonfinite fitted value');if(type===5126)dv.setFloat32(i*4,v,true);else if(type===5123)dv.setUint16(i*2,v,true);else dv.setUint8(i,v);});const a={bufferView:append(bytes,n===1?34963:34962),componentType:type,count:values.length/n,type:['','SCALAR','VEC2','VEC3','VEC4'][n]};if(bounds){a.min=Array(n).fill(Infinity);a.max=Array(n).fill(-Infinity);for(let i=0;i<values.length;i++){const v=dv.getFloat32(i*4,true);a.min[i%n]=Math.min(a.min[i%n],v);a.max[i%n]=Math.max(a.max[i%n],v);}}return j.accessors.push(a)-1;}
 // All source/target bind matrices in these verified MPFB rigs are rigid.
 // IBM maps model positions into the local coordinate system of a bone;
 // transpose of its rotation maps them back into the target model space.
 const local=(m,p,vector=false)=>[0,1,2].map(i=>m[i]*p[0]+m[i+4]*p[1]+m[i+8]*p[2]+(vector?0:m[i+12]));
 const fromLocal=(m,p,vector=false)=>[0,1,2].map(i=>m[i*4]*(p[0]-(vector?0:m[12]))+m[i*4+1]*(p[1]-(vector?0:m[13]))+m[i*4+2]*(p[2]-(vector?0:m[14])));
 function matrices(doc,data,s){const a=reader(doc,data,s.inverseBindMatrices);return s.joints.map((_,i)=>{const m=a.get(i);for(const k of [0,4,8])if(Math.abs(Math.hypot(...m.slice(k,k+3))-1)>.002)throw Error('Nonrigid bind matrix');return m;});}
 const tm=matrices(j,bin,skin),jointPos=tm.map(m=>fromLocal(m,[0,0,0]));
 const bodySamples=[];const skinMaterial=j.materials.findIndex(m=>m.name.startsWith('mh_skin'));
 for(const p of sourcePrims){const name=j.materials[p.material].name;if(!/skin|shirt|trousers/i.test(name))continue;const pos=reader(j,bin,p.attributes.POSITION),n=reader(j,bin,p.attributes.NORMAL),ji=reader(j,bin,p.attributes.JOINTS_0),w=reader(j,bin,p.attributes.WEIGHTS_0);for(let i=0;i<pos.a.count;i++)bodySamples.push({p:pos.get(i),n:n.get(i),j:ji.get(i),w:w.get(i)});}
 const fitted=[];
 for(const g of garments){
  const doc=g.json,data=g.bin,s=doc.skins[0],sm=matrices(doc,data,s),sn=s.joints.map(i=>doc.nodes[i].name),map=sn.map(n=>names.indexOf(n));
  if(sn.length!==53||new Set(map).size!==53||map.some(i=>i<0))throw Error('Bone names incompatible '+g.id);
  const srcJoint=sm.map(m=>fromLocal(m,[0,0,0])),dist=(points,a,b)=>norm(sub(points[a],points[b]));
  const srcPelvis=sn.indexOf('pelvis'),srcHead=sn.indexOf('head'),srcFoot=sn.indexOf('foot_l');
  const ratio=dist(jointPos,map[srcHead],map[srcFoot])/dist(srcJoint,srcHead,srcFoot);
  if(ratio<.8||ratio>1.4)throw Error('Implausible scale '+ratio);
  const mp=doc.meshes[0].primitives[0],p=reader(doc,data,mp.attributes.POSITION),n=reader(doc,data,mp.attributes.NORMAL),uv=reader(doc,data,mp.attributes.TEXCOORD_0),ji=reader(doc,data,mp.attributes.JOINTS_0),w=reader(doc,data,mp.attributes.WEIGHTS_0),ix=reader(doc,data,mp.indices);
  const pos=[],normal=[],joints=[],weights=[],uvs=[],indices=[];let maxWeightError=0,maxClearance=0;
  for(let i=0;i<p.a.count;i++){
   const v=p.get(i),nn=n.get(i),jj=ji.get(i),ww=w.get(i),total=ww.reduce((a,b)=>a+b,0);if(!(total>.98&&total<1.02)||jj.some(k=>k<0||k>=53))throw Error('Bad source weights');
   let q=[0,0,0],qn=[0,0,0];const wk=ww.map(x=>x/total),mapped=jj.map(k=>map[k]);
   for(let k=0;k<4;k++)if(wk[k]>0){q=add(q,mul(fromLocal(tm[mapped[k]],mul(local(sm[jj[k]],v),ratio)),wk[k]));qn=add(qn,mul(fromLocal(tm[mapped[k]],local(sm[jj[k]],nn,true),true),wk[k]));}
   qn=unit(qn);
   // Conservative fit correction against nearby anatomy with matching
   // dominant bone. Never replace the real garment with body topology.
   const dominant=mapped[wk.indexOf(Math.max(...wk))];let near=null,best=.065**2;
   for(const b of bodySamples){if(!b.j.some((x,k)=>x===dominant&&b.w[k]>.18))continue;const d=dot(sub(q,b.p),sub(q,b.p));if(d<best){best=d;near=b;}}
   if(near&&dot(qn,near.n)>.35){const gap=dot(sub(q,near.p),unit(near.n)),push=Math.max(0,Math.min(.025,.008-gap));q=add(q,mul(unit(near.n),push));maxClearance=Math.max(maxClearance,push);}
   pos.push(q);normal.push(qn);joints.push(...mapped);weights.push(...wk);uvs.push(...uv.get(i));maxWeightError=Math.max(maxWeightError,Math.abs(wk.reduce((a,b)=>a+b,0)-1));
  }
  for(let i=0;i<ix.a.count;i++){const k=ix.get(i)[0];if(k>=pos.length)throw Error('Bad garment index');indices.push(k);}
  const mat=JSON.parse(JSON.stringify(doc.materials[mp.material]));delete mat.extras;mat.name='CC0_'+g.id;mat.doubleSided=true;
  function importTexture(info){if(!info)return;const t=doc.textures[info.index],image=doc.images[t.source],bv=doc.bufferViews[image.bufferView];if(!bv||bv.buffer!==0||!image.mimeType)throw Error('External texture not allowed');const view=append(data.slice(bv.byteOffset||0,(bv.byteOffset||0)+bv.byteLength));const imageIndex=j.images.push({bufferView:view,mimeType:image.mimeType,name:image.name||g.id})-1;const tex={source:imageIndex};if(t.sampler!==undefined){j.samplers||=[];tex.sampler=j.samplers.push({...doc.samplers[t.sampler]})-1;}info.index=j.textures.push(tex)-1;}
  for(const info of [mat.pbrMetallicRoughness?.baseColorTexture,mat.pbrMetallicRoughness?.metallicRoughnessTexture,mat.normalTexture,mat.occlusionTexture,mat.emissiveTexture])importTexture(info);
  const material=j.materials.push(mat)-1,attrs={POSITION:acc(pos.flat(),3,5126,true),NORMAL:acc(normal.flat(),3),TEXCOORD_0:acc(uvs,2),JOINTS_0:acc(joints,4,5121),WEIGHTS_0:acc(weights,4)},m=j.meshes.push({name:'CC0_'+g.id,primitives:[{attributes:attrs,material,indices:acc(indices,1,5123)}]})-1;
  root.children.push(j.nodes.push({name:'CC0_'+g.id,mesh:m,skin:body.skin})-1);
  fitted.push({id:g.id,pos,normal,indices});
  report.garments.push({id:g.id,vertices:pos.length,triangles:indices.length/3,scale:ratio,maxWeightError,maxClearance,bounds:{min:[0,1,2].map(k=>Math.min(...pos.map(v=>v[k]))),max:[0,1,2].map(k=>Math.max(...pos.map(v=>v[k])))},texture:!!mat.pbrMetallicRoughness?.baseColorTexture});
 }
 // Hide underlying skin only in intended covered areas. Keep neck, face and
 // hands; near cuffs/collar require proximity to the actual fitted garment.
 // These are conservative anatomical masks for Anton, not universal fit proof.
 const shirt=fitted.find(g=>g.id==='shirt'),jeans=fitted.find(g=>g.id==='jeans'),boots=fitted.find(g=>g.id==='boots');
 if(!shirt||!jeans||!boots)throw Error('Incomplete outfit');
 function closeTo(g,p,limit){return g.pos.some(q=>dot(sub(q,p),sub(q,p))<limit*limit);}
 function covered(p,joints,w){
  const [x,y,z]=p,hand=w.reduce((s,v,i)=>s+(/hand_|index_|middle_|thumb_|pinky_|ring_/.test(names[joints[i]])?v:0),0);
  if(y>.788||hand>.18)return false;
  if(y<-.69)return closeTo(boots,p,.12);
  if(y<.11)return closeTo(jeans,p,.13)||closeTo(boots,p,.12);
  if(Math.abs(x)>.47)return closeTo(shirt,p,.065);
  if(y<.745)return closeTo(shirt,p,.13);
  return closeTo(shirt,p,.048);
 }
 const remaining=[];
 for(const p of sourcePrims){const name=j.materials[p.material].name;if(!/skin|shirt|trousers/i.test(name)){remaining.push(p);continue;}const pos=reader(j,bin,p.attributes.POSITION),ji=reader(j,bin,p.attributes.JOINTS_0),w=reader(j,bin,p.attributes.WEIGHTS_0),ix=reader(j,bin,p.indices),mask=Array.from({length:pos.a.count},(_,i)=>covered(pos.get(i),ji.get(i),w.get(i))),keep=[];
  for(let i=0;i<ix.a.count;i+=3){const ids=[ix.get(i)[0],ix.get(i+1)[0],ix.get(i+2)[0]];if(ids.every(k=>mask[k]))report.maskedTriangles++;else{keep.push(...ids);report.retainedTriangles++;}}
  if(keep.length)remaining.push({...p,material:skinMaterial,indices:acc(keep,1,5123)});
 }
 mesh.primitives=remaining;
 for(const n of j.nodes)if(/^HumanV2(Top|Trousers)$/.test(n.name)){delete n.mesh;delete n.skin;report.removedShells++;}
 if(report.removedShells!==2||report.maskedTriangles<1000||report.retainedTriangles<1000||report.garments.some(g=>!g.texture||g.maxWeightError>1e-6))throw Error('Outfit validation failed');
 // Keep original face morphs and skin weights. Eye geometry is left intact;
 // the existing Anton runtime eye/blink experiment still operates.
 const result=new Uint8Array(length);let offset=0;for(const b of chunks){result.set(b,offset);offset+=b.length;}j.buffers[0].byteLength=length;
 return {json:j,bin:result,report};
}

function decodeGLB(bytes){
 if(bytes.toString('ascii',0,4)!=='glTF'||bytes.readUInt32LE(4)!==2||bytes.readUInt32LE(8)!==bytes.length)throw Error('Invalid Anton GLB header');
 const l=bytes.readUInt32LE(12),end=20+l;if(bytes.readUInt32LE(16)!==0x4e4f534a||bytes.readUInt32LE(end+4)!==0x004e4942||end+8+bytes.readUInt32LE(end)!==bytes.length)throw Error('Invalid GLB chunks');
 return {json:JSON.parse(bytes.toString('utf8',20,end)),bin:bytes.subarray(end+8)};
}
function encodeGLB(json,bin){const raw=Buffer.from(JSON.stringify(json)),pad=(4-raw.length%4)%4,jsonChunk=Buffer.concat([raw,Buffer.alloc(pad,32)]),binary=Buffer.concat([Buffer.from(bin),Buffer.alloc((4-bin.length%4)%4)]),header=Buffer.alloc(12),jh=Buffer.alloc(8),bh=Buffer.alloc(8);header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(12+8+jsonChunk.length+8+binary.length,8);jh.writeUInt32LE(jsonChunk.length,0);jh.writeUInt32LE(0x4e4f534a,4);bh.writeUInt32LE(binary.length,0);bh.writeUInt32LE(0x004e4942,4);return Buffer.concat([header,jh,jsonChunk,bh,binary]);}
const hash=b=>createHash('sha256').update(b).digest('hex');


const sourceManifest=[{"id":"shirt","size":605956,"sha":"c46eb5a6afadedba00eae10a77aebcd6ad326233","source":"male_casualsuit03"},{"id":"jeans","size":428704,"sha":"10b38785efef7196bc9903c9d8cdf236d28dc584","source":"male_casualsuit04"},{"id":"boots","size":696608,"sha":"7fea477d6496c9ccbfc4694a06ecebe9ed80abec","source":"shoes03"}];
export async function buildImportedAnton(root='dist/client/human-v2-assets'){
 const inputs=[];
 for(const a of sourceManifest){const bytes=await readFile('vendor/cc0-charactercreator/clothing_'+a.id+'.glb');const gitSha=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');if(bytes.length!==a.size||gitSha!==a.sha)throw Error('Imported CC0 asset integrity '+a.id);inputs.push({id:a.id,...decodeGLB(bytes)});}
 const reports=[];
 for(const lod of [0,1]){const bytes=await readFile(root+'/anton-lod'+lod+'.glb'),src=decodeGLB(bytes),r=fitImportedWardrobe(src.json,src.bin,inputs),out=encodeGLB(r.json,r.bin),round=decodeGLB(out);
  if(JSON.stringify(round.json.skins)!==JSON.stringify(src.json.skins)||JSON.stringify(round.json.animations)!==JSON.stringify(src.json.animations)||!Buffer.from(r.bin.subarray(0,src.bin.length)).equals(src.bin)||r.report.faceMorphs!==(lod===0?7:0))throw Error('Imported wardrobe rig regression');
  await writeFile(root+'/anton-import-lod'+lod+'.glb',out);reports.push({lod,bytes:out.length,sha256:hash(out),...r.report});}
 await writeFile(root+'/anton-import-report.json',JSON.stringify(reports,null,2)+'\n');console.log('Imported wardrobe QA',JSON.stringify(reports));return reports;
}
