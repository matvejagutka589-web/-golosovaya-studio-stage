import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
// Independent parametric garment geometry for the Anton QA rig.
// The old skin-derived shells are discarded; source bones/morphs remain unchanged.
export function tailorAnton(input, originalBin, {style='modern',lod=0}={}){
 if(!['modern','historical'].includes(style)||![0,1].includes(lod))throw Error('Invalid tailoring options');
 const j=JSON.parse(JSON.stringify(input)),bin=new Uint8Array(originalBin),nodes=j.nodes,body=nodes.find(n=>n.name==='HumanV2Body'),rig=nodes.find(n=>n.name==='HumanV2Rig');
 if(!body||!rig||j.skins[body.skin]?.joints.length!==53||j.buffers.length!==1)throw Error('Unexpected Anton rig');
 const mesh=j.meshes[body.mesh],matId=s=>j.materials.findIndex(m=>m.name.startsWith(s)),skin=matId('mh_skin'),shirt=matId('human_v2_shirt'),pants=matId('human_v2_trousers');
 if([skin,shirt,pants].some(i=>i<0)||mesh.primitives.length!==5)throw Error('Unexpected source layout');
 const historical=style==='historical',chunks=[bin];let length=bin.length;
 const report={style,lod,independentMeshes:0,garmentTriangles:0,maskedBodyTriangles:0,remainingBodyTriangles:0,sourceBodyTriangles:0,weightVertices:0,maxWeightError:0,removedShells:0,morphChannels:mesh.primitives[0].targets?.length||0,hairTriangles:0};
 const add=(a,b)=>a.map((v,i)=>v+b[i]),sub=(a,b)=>a.map((v,i)=>v-b[i]),scale=(a,s)=>a.map(v=>v*s),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),norm=a=>Math.hypot(...a),unit=a=>scale(a,1/Math.max(1e-12,norm(a))),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],mix=(a,b,t)=>a+(b-a)*t,clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
 function access(i){const a=j.accessors[i],v=j.bufferViews[a.bufferView],n={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type],size={5121:1,5123:2,5125:4,5126:4}[a.componentType],o=(v.byteOffset||0)+(a.byteOffset||0),s=v.byteStride||n*size;
  if(!n||!size||a.sparse||v.buffer!==0||o+(a.count-1)*s+n*size>bin.length)throw Error('Unsupported accessor '+i);
  const d=new DataView(bin.buffer,bin.byteOffset,bin.byteLength);
  return {a,get(k){return Array.from({length:n},(_,c)=>{const x=o+k*s+c*size;return a.componentType===5126?d.getFloat32(x,true):a.componentType===5125?d.getUint32(x,true):a.componentType===5123?d.getUint16(x,true):d.getUint8(x);});}};
 }
 function pushAccessor(values,n,type=5126,withBounds=false){
  const bytes=new Uint8Array(values.length*(type===5126?4:type===5123?2:1)),d=new DataView(bytes.buffer),pad=(4-length%4)%4;if(pad){chunks.push(new Uint8Array(pad));length+=pad;}
  values.forEach((v,i)=>{if(!Number.isFinite(v))throw Error('Nonfinite garment geometry');if(type===5126)d.setFloat32(i*4,v,true);else if(type===5123)d.setUint16(i*2,v,true);else d.setUint8(i,v);});
  const view=j.bufferViews.push({buffer:0,byteOffset:length,byteLength:bytes.length,target:n===1?34963:34962})-1;chunks.push(bytes);length+=bytes.length;
  const a={bufferView:view,componentType:type,count:values.length/n,type:['','SCALAR','VEC2','VEC3','VEC4'][n]};
  if(withBounds){a.min=Array(n).fill(Infinity);a.max=Array(n).fill(-Infinity);for(let i=0;i<values.length;i++){let v=d.getFloat32(i*4,true);a.min[i%n]=Math.min(a.min[i%n],v);a.max[i%n]=Math.max(a.max[i%n],v);}}
  return j.accessors.push(a)-1;
 }
 const material=(name,color,roughness=.82,metallic=0)=>j.materials.push({name,pbrMetallicRoughness:{baseColorFactor:[...color,1],metallicFactor:metallic,roughnessFactor:roughness}})-1;
 const fabric=material('Anton_woven_shirt',historical?[.20,.18,.125]:[.052,.104,.16],.82),trim=material('Anton_seams_and_cuffs',historical?[.13,.11,.073]:[.039,.073,.113],.84),trouser=material('Anton_trouser_twill',historical?[.091,.074,.052]:[.044,.052,.063],.86),leather=material('Anton_leather_boot',historical?[.072,.039,.021]:[.026,.035,.045],.65),sole=material('Anton_rubber_sole',[.012,.014,.016],.92),button=material('Anton_buttons',historical?[.28,.19,.075]:[.10,.13,.17],.46,historical?.5:.05);
 const samples=[],prims=[];
 for(const p of mesh.primitives){
  if(![skin,shirt,pants].includes(p.material)){prims.push({p,keep:true});continue;}
  const pos=access(p.attributes.POSITION),n=access(p.attributes.NORMAL),ji=access(p.attributes.JOINTS_0),we=access(p.attributes.WEIGHTS_0),ix=access(p.indices);
  if(pos.a.count!==ji.a.count||pos.a.count!==we.a.count||ix.a.count%3)throw Error('Invalid source topology');
  const pts=Array.from({length:pos.a.count},(_,i)=>{const q={p:pos.get(i),n:n.get(i),j:ji.get(i),w:we.get(i)};samples.push(q);return q;});
  prims.push({p,pts,ix});
 }
 // Keep the source face geometry, but weld shading normals across duplicated
 // skin vertices at UV seams without changing facial morph positions.
 const normalMap=new Map(),key=p=>p.map(v=>Math.round(v*100000)).join(',');
 for(const q of samples)if(q.p[1]>.82){const k=key(q.p);normalMap.set(k,add(normalMap.get(k)||[0,0,0],q.n));}
 // Separate sewn volumes. Coordinates are calibrated against Anton's bind-space
 // joint locations and body extents; no triangles are copied into clothing.
 const ring=(x,y,z,rx,rz)=>({c:[x,y,z],rx,rz});
 const torso=[ring(0,.075,.018,.220,.130),ring(0,.105,.017,.219,.141),ring(0,.18,.015,.206,.137),ring(0,.30,.022,.183,.139),ring(0,.43,.028,.177,.145),ring(0,.53,.028,.190,.145),ring(0,.62,.019,.231,.133),ring(0,.69,.015,.246,.116),ring(0,.735,.020,.219,.103),ring(0,.771,.022,.147,.081),ring(0,.795,.018,.087,.068)];
 const pelvis=[ring(0,-.008,.024,.239,.115),ring(0,.055,.025,.246,.130),ring(0,.105,.022,.245,.137),ring(0,.155,.018,.231,.135)];
 const sleeve=s=>[ring(s*.178,.715,.023,.094,.091),ring(s*.238,.668,.022,.097,.094),ring(s*.310,.590,.023,.086,.085),ring(s*.384,.495,.025,.080,.077),ring(s*.423,.452,.088,.076,.073),ring(s*.470,.410,.148,.065,.064),ring(s*.515,.371,.208,.054,.053)];
 const leg=s=>[ring(s*.118,.115,.024,.132,.133),ring(s*.130,.035,.026,.126,.118),ring(s*.144,-.10,.029,.111,.106),ring(s*.160,-.265,.035,.091,.091),ring(s*.180,-.415,.022,.079,.083),ring(s*.195,-.570,.014,.070,.073),ring(s*.207,-.702,.025,.066,.069)];
 const boot=s=>[ring(s*.211,-.828,.083,.071,.163),ring(s*.211,-.807,.083,.074,.164),ring(s*.211,-.779,.085,.074,.153),ring(s*.208,-.748,.053,.068,.115),ring(s*.208,-.716,.026,.064,.074),ring(s*.205,historical?-.650:-.685,.023,.065,.070)];
 function nearestWeights(p,filter){
  let best=[];for(const q of samples){if(!filter(q.p))continue;const d=dot(sub(p,q.p),sub(p,q.p));if(best.length===4&&d>=best[3].d)continue;best.push({q,d});best.sort((a,b)=>a.d-b.d);if(best.length>4)best.pop();}
  if(!best.length)throw Error('No weight transfer samples');
  const sums=new Map();for(const {q,d} of best){const factor=1/(d+.00008);q.j.forEach((n,i)=>{if(q.w[i]>0)sums.set(n,(sums.get(n)||0)+q.w[i]*factor);});}
  const sorted=[...sums].sort((a,b)=>b[1]-a[1]).slice(0,4),total=sorted.reduce((s,x)=>s+x[1],0);if(!(total>0))throw Error('Invalid weights');
  while(sorted.length<4)sorted.push([0,0]);const w=sorted.map(x=>x[1]/total);report.maxWeightError=Math.max(report.maxWeightError,Math.abs(w.reduce((a,b)=>a+b,0)-1));report.weightVertices++;return {j:sorted.map(x=>x[0]),w};
 }
 const torsoFilter=p=>p[1]>.02&&p[1]<.83&&Math.abs(p[0])<.29,legFilter=s=>p=>p[1]<.24&&p[0]*s>.015,sleeveFilter=s=>p=>p[1]>.24&&p[1]<.79&&p[0]*s>.13,footFilter=s=>p=>p[1]<-.62&&p[0]*s>.05;
 function makeMesh(name,mat,positions,faces,weights,uv){
  if(positions.length>=65536||positions.length!==weights.length||uv.length!==positions.length)throw Error('Mesh limits '+name);
  const normals=positions.map(()=>[0,0,0]);for(let k=0;k<faces.length;k+=3){const ids=faces.slice(k,k+3),[a,b,c]=ids.map(i=>positions[i]);if(!a||!b||!c)throw Error('Bad triangle');const n=cross(sub(b,a),sub(c,a));for(const i of ids)normals[i]=add(normals[i],n);}
  const attrs={POSITION:pushAccessor(positions.flat(),3,5126,true),NORMAL:pushAccessor(normals.map(unit).flat(),3),TEXCOORD_0:pushAccessor(uv.flat(),2),JOINTS_0:pushAccessor(weights.flatMap(x=>x.j),4,5121),WEIGHTS_0:pushAccessor(weights.flatMap(x=>x.w),4)};
  const m=j.meshes.push({name,primitives:[{attributes:attrs,indices:pushAccessor(faces,1,5123),material:mat}]})-1;
  const n=nodes.push({name,mesh:m,skin:body.skin})-1;rig.children.push(n);report.independentMeshes++;report.garmentTriangles+=faces.length/3;
 }
 function loft(name,mat,specs,filter,{fold=.003,thickness=.002,segments=lod?20:32}={}){
  const P=[],F=[],W=[],UV=[],rings=specs.length;
  function emit(p,u,v){P.push(p);W.push(nearestWeights(p,filter));UV.push([u,v]);}
  for(let i=0;i<rings;i++){const r=specs[i],axis=unit(sub(specs[Math.min(i+1,rings-1)].c,specs[Math.max(0,i-1)].c)),front=unit(sub([0,0,1],scale(axis,dot(axis,[0,0,1])))),side=unit(cross(axis,front));
   for(let k=0;k<segments;k++){const a=k/segments*Math.PI*2,crease=fold*Math.sin(a*5+i*1.7)*Math.sin(Math.PI*i/(rings-1)),v=add(scale(side,Math.cos(a)*(r.rx+crease)),scale(front,Math.sin(a)*(r.rz+crease)));emit(add(r.c,v),k/segments,i/(rings-1));}}
  for(let i=0;i<rings-1;i++)for(let k=0;k<segments;k++){const a=i*segments+k,b=i*segments+(k+1)%segments,c=a+segments,d=b+segments;F.push(a,c,b,b,c,d);}
  // Return edges are real geometry, with a small inner lip at each open hem.
  for(const end of [0,rings-1]){const start=P.length,r=specs[end];for(let k=0;k<segments;k++){const index=end*segments+k,rad=sub(P[index],r.c);emit(sub(P[index],scale(unit(rad),thickness)),k/segments,end?1:0);}
   for(let k=0;k<segments;k++){const a=end*segments+k,b=end*segments+(k+1)%segments,c=start+k,d=start+(k+1)%segments;if(end)F.push(a,b,c,b,d,c);else F.push(a,c,b,b,c,d);}}
  makeMesh(name,mat,P,F,W,UV);
 }
 function band(name,mat,a,b,filter){loft(name,mat,[a,b],filter,{fold:0,thickness:.0015});}
 loft('AntonTailoredShirt',fabric,torso,torsoFilter,{fold:.0045});
 const collarY=historical?.824:.807;
 loft('AntonCollar',trim,[ring(0,.776,.018,.102,.077),ring(0,.792,.018,.091,.073),ring(0,collarY,.017,.083,.066)],torsoFilter,{fold:0});
 band('AntonShirtHem',trim,ring(0,.078,.018,.223,.134),ring(0,.095,.018,.224,.142),torsoFilter);
 loft('AntonTrouserWaist',trouser,pelvis,p=>p[1]<.25&&p[1]>-.16,{fold:.002});
 band('AntonWaistband',trim,ring(0,.125,.019,.243,.139),ring(0,.158,.018,.233,.137),p=>p[1]<.25&&p[1]>-.1);
 for(const s of [-1,1]){
  const suffix=s<0?'R':'L',sl=sleeve(s),le=leg(s),bo=boot(s);
  loft('AntonSleeve'+suffix,fabric,sl,sleeveFilter(s),{fold:.0038});
  band('AntonCuff'+suffix,trim,ring(s*.492,.392,.175,.062,.060),ring(s*.518,.369,.210,.056,.055),sleeveFilter(s));
  loft('AntonTrouserLeg'+suffix,trouser,le,legFilter(s),{fold:.004});
  loft('AntonBoot'+suffix,leather,bo,footFilter(s),{fold:.0018});
  loft('AntonSole'+suffix,sole,[ring(s*.211,-.831,.083,.074,.166),ring(s*.211,-.811,.083,.076,.168),ring(s*.211,-.801,.083,.074,.164)],footFilter(s),{fold:0,thickness:.004});
 }
 // Narrow raised placket and actual round buttons, bound to the torso.
 const placket=torso.slice(1,-1).map(r=>ring(0,r.c[1],r.c[2]+r.rz+.003,.017,.003));
 loft('AntonPlacket',trim,placket,torsoFilter,{segments:12,fold:0,thickness:.001});
 for(let i=0;i<6;i++){const r=torso[i+2],y=r.c[1],z=r.c[2]+r.rz+.007;loft('AntonButton'+i,button,[ring(0,y-.006,z,.003,.002),ring(0,y,z,.008,.004),ring(0,y+.006,z,.003,.002)],torsoFilter,{segments:12,fold:0,thickness:.001});}
 // Remove only body triangles wholly within the intended clothing region.
 // This hides the anatomical underlayer rather than recoloring it.
 function tubeInterior(p,rings,margin=.0){
  for(let i=0;i<rings.length-1;i++){const a=rings[i],b=rings[i+1],delta=sub(b.c,a.c),d2=dot(delta,delta),t=dot(sub(p,a.c),delta)/d2;if(t<-.025||t>1.025)continue;
   const q=clamp(t),c=add(a.c,scale(delta,q)),axis=unit(delta),front=unit(sub([0,0,1],scale(axis,dot(axis,[0,0,1])))),side=unit(cross(axis,front)),v=sub(p,c),rx=mix(a.rx,b.rx,q)+margin,rz=mix(a.rz,b.rz,q)+margin;
   if(rx>0&&rz>0&&(dot(v,side)/rx)**2+(dot(v,front)/rz)**2<1)return true;
  }return false;
 }
 const cover=[torso,pelvis,sleeve(-1),sleeve(1),leg(-1),leg(1),boot(-1),boot(1)];
 function covered(p){const [x,y]=p;if(y>.815||Math.abs(x)>.54&&y>.1)return false;return cover.some(r=>tubeInterior(p,r,.004));}
 const kept=[];
 for(const item of prims){if(item.keep){kept.push(item.p);continue;}const {p,pts,ix}=item,indices=[];
  for(let i=0;i<ix.a.count;i+=3){const tri=[ix.get(i)[0],ix.get(i+1)[0],ix.get(i+2)[0]];if(tri.some(k=>!pts[k]))throw Error('Invalid body index');report.sourceBodyTriangles++;
   if(tri.every(k=>covered(pts[k].p))){report.maskedBodyTriangles++;continue;}indices.push(...tri);report.remainingBodyTriangles++;}
  if(indices.length){const normals=pts.flatMap(q=>q.p[1]>.82?unit(normalMap.get(key(q.p))||q.n):q.n);kept.push({...p,material:skin,indices:pushAccessor(indices,1,5123),attributes:{...p.attributes,NORMAL:pushAccessor(normals,3)}});}
 }
 mesh.primitives=kept;
 for(const n of nodes){if(/^HumanV2(Top|Trousers)$/.test(n.name)){delete n.mesh;delete n.skin;report.removedShells++;}
  if(/^HumanV2(Iris|Pupil|Cornea)[LR]$/.test(n.name)){n.scale=(n.scale||[1,1,1]).map((v,i)=>i<2?v*1.26:v);if(n.translation)n.translation[2]+=.0008;}}
 const eye=matId('mh_eye_sclera');j.materials[eye].pbrMetallicRoughness.baseColorFactor=[.64,.61,.56,1];
 for(const m of j.materials)if(m.name==='human_v2_cornea'){delete m.extensions?.KHR_materials_transmission;m.pbrMetallicRoughness.baseColorFactor=[.12,.13,.14,.025];}
 // Add independent fine scalp ridges over the authored hair cap; use the
 // cap's actual surface and skin weights. The cap itself remains intact.
 const hair=nodes.find(n=>n.name==='HumanV2Hair'),hp=j.meshes[hair.mesh].primitives[0],hpos=access(hp.attributes.POSITION),hn=access(hp.attributes.NORMAL),hj=access(hp.attributes.JOINTS_0),hw=access(hp.attributes.WEIGHTS_0),hi=access(hp.indices);
 const hairMat=material('Anton_hair_fine_ridges',[.045,.023,.010],.58),HP=[],HF=[],HW=[],HU=[];
 for(let i=0;i<hi.a.count;i+=3){if(lod&&i%6)continue;const ids=[hi.get(i)[0],hi.get(i+1)[0],hi.get(i+2)[0]],q=ids.map(k=>hpos.get(k)),normal=unit(ids.map(k=>hn.get(k)).reduce(add,[0,0,0]));if(norm(cross(sub(q[1],q[0]),sub(q[2],q[0])))<1e-8)continue;
  const center=scale(q.reduce(add,[0,0,0]),1/3),a=add(center,scale(sub(q[0],center),.76)),b=add(center,scale(sub(q[1],center),.76)),c=add(center,scale(sub(q[2],center),.76)),k=HP.length;
  [a,b,c].forEach((p,n)=>{HP.push(add(p,scale(normal,.0008+.0005*Math.sin(center[0]*155+center[2]*81))));HW.push({j:hj.get(ids[n]),w:hw.get(ids[n])});HU.push([n===1?1:0,n===2?1:0]);});HF.push(k,k+1,k+2);
 }
 if(HF.length){makeMesh('AntonHairDetail',hairMat,HP,HF,HW,HU);report.hairTriangles=HF.length/3;}
 if(report.removedShells!==2||report.maskedBodyTriangles<100||report.remainingBodyTriangles<100||report.sourceBodyTriangles!==report.maskedBodyTriangles+report.remainingBodyTriangles||report.independentMeshes<15||report.maxWeightError>1e-6)throw Error('Tailoring geometry regression '+JSON.stringify(report));
 const out=new Uint8Array(length);let offset=0;for(const c of chunks){out.set(c,offset);offset+=c.length;}j.buffers[0].byteLength=out.length;
 return {json:j,bin:out,report};
}

function decodeGLB(bytes){
 if(bytes.toString('ascii',0,4)!=='glTF'||bytes.readUInt32LE(4)!==2||bytes.readUInt32LE(8)!==bytes.length)throw Error('Invalid Anton GLB header');
 const l=bytes.readUInt32LE(12),end=20+l;if(bytes.readUInt32LE(16)!==0x4e4f534a||bytes.readUInt32LE(end+4)!==0x004e4942||end+8+bytes.readUInt32LE(end)!==bytes.length)throw Error('Invalid GLB chunks');
 return {json:JSON.parse(bytes.toString('utf8',20,end)),bin:bytes.subarray(end+8)};
}
function encodeGLB(json,bin){const raw=Buffer.from(JSON.stringify(json)),pad=(4-raw.length%4)%4,jsonChunk=Buffer.concat([raw,Buffer.alloc(pad,32)]),binary=Buffer.concat([Buffer.from(bin),Buffer.alloc((4-bin.length%4)%4)]),header=Buffer.alloc(12),jh=Buffer.alloc(8),bh=Buffer.alloc(8);header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(12+8+jsonChunk.length+8+binary.length,8);jh.writeUInt32LE(jsonChunk.length,0);jh.writeUInt32LE(0x4e4f534a,4);bh.writeUInt32LE(binary.length,0);bh.writeUInt32LE(0x004e4942,4);return Buffer.concat([header,jh,jsonChunk,bh,binary]);}
const hash=b=>createHash('sha256').update(b).digest('hex');

export async function buildAntonQa(root='dist/client/human-v2-assets'){
 const reports=[];
 for(const lod of [0,1]){
  const source=await readFile(root+'/anton-lod'+lod+'.glb'),parsed=decodeGLB(source);
  for(const style of ['modern','historical']){
   const result=tailorAnton(parsed.json,parsed.bin,{style,lod}),out=encodeGLB(result.json,result.bin),verified=decodeGLB(out);
   if(!Buffer.from(result.bin.subarray(0,parsed.bin.length)).equals(parsed.bin)||JSON.stringify(verified.json.skins)!==JSON.stringify(parsed.json.skins)||JSON.stringify(verified.json.animations)!==JSON.stringify(parsed.json.animations)||result.report.morphChannels!==(lod===0?7:0))throw Error('Anton rig regression');
   const filename='anton-qa-'+(style==='historical'?'historical-':'')+'lod'+lod+'.glb';
   await writeFile(root+'/'+filename,out);reports.push({filename,sourceSha256:hash(source),sha256:hash(out),bytes:out.length,...result.report});
  }
 }
 await writeFile(root+'/anton-qa-report.json',JSON.stringify(reports,null,2)+'\n');console.log('Anton independent garment QA:',JSON.stringify(reports));return reports;
}
