import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
// Anton only: reconstruct fitted clothing from the verified anatomical surface.
// Source vertex topology, skin weights and facial morph accessors are retained.
// This is a fitted mesh experiment, not a tailored outfit or cloth simulation.
export function fitAntonGeometry(input, originalBin){
 const j=JSON.parse(JSON.stringify(input)),bin=new Uint8Array(originalBin),nodes=j.nodes,body=nodes.find(n=>n.name==='HumanV2Body');
 if(!body||j.skins[body.skin]?.joints.length!==53||j.buffers.length!==1)throw Error('Unexpected Anton rig');
 const mesh=j.meshes[body.mesh],material=name=>j.materials.findIndex(m=>m.name.startsWith(name)),skin=material('mh_skin'),shirt=material('human_v2_shirt'),pants=material('human_v2_trousers'),eye=material('mh_eye_sclera');
 if([skin,shirt,pants,eye].some(i=>i<0)||mesh.primitives.length!==5)throw Error('Unexpected Anton material layout');
 const report={sourceTriangles:0,outputTriangles:0,regions:{skin:0,shirt:0,trousers:0,shoes:0,sole:0},offsetVertices:0,removedShells:0,morphChannels:mesh.primitives[0].targets?.length||0};
 const shoe=j.materials.push({name:'anton_qa_shoes',pbrMetallicRoughness:{baseColorFactor:[.025,.031,.038,1],metallicFactor:0,roughnessFactor:.77}})-1;
 const sole=j.materials.push({name:'anton_qa_sole',pbrMetallicRoughness:{baseColorFactor:[.012,.015,.018,1],metallicFactor:0,roughnessFactor:.92}})-1;
 j.materials[shirt].pbrMetallicRoughness.baseColorFactor=[.046,.085,.125,1];
 j.materials[pants].pbrMetallicRoughness.baseColorFactor=[.041,.047,.054,1];
 j.materials[eye].pbrMetallicRoughness.baseColorFactor=[.65,.63,.58,1];
 const chunks=[bin];let length=bin.length;
 function append(bytes,target){const padding=(4-length%4)%4;if(padding){chunks.push(new Uint8Array(padding));length+=padding;}const i=j.bufferViews.push({buffer:0,byteOffset:length,byteLength:bytes.length,target})-1;chunks.push(bytes);length+=bytes.length;return i;}
 function access(index,kind){const a=j.accessors[index],v=j.bufferViews[a.bufferView],components=kind==='VEC3'?3:1,bsize={5121:1,5123:2,5125:4,5126:4}[a.componentType],stride=v.byteStride||components*bsize,offset=(v.byteOffset||0)+(a.byteOffset||0);
  if(a.type!==kind||!bsize||a.sparse||v.buffer!==0||offset+(a.count-1)*stride+components*bsize>bin.length)throw Error('Unsupported accessor '+index);
  const d=new DataView(bin.buffer,bin.byteOffset,bin.byteLength);
  const value=(i,k=0)=>{const o=offset+i*stride+k*bsize;return a.componentType===5126?d.getFloat32(o,true):a.componentType===5125?d.getUint32(o,true):a.componentType===5123?d.getUint16(o,true):d.getUint8(o);};
  return {a,value};
 }
 function classify(x,y,z){x=Math.abs(x);if(y<-.775)return sole;if(y<-.685)return shoe;if(y<.085)return pants;if((y<.735&&x<.18)||(y<.78&&x>=.105&&x<.46&&z<.235)||(y<.64&&x<.46&&z<.235))return shirt;return skin;}
 const names=new Map([[skin,'skin'],[shirt,'shirt'],[pants,'trousers'],[shoe,'shoes'],[sole,'sole']]),parts=[],seams=new Map();
 const key=p=>p.map(x=>Math.round(x*100000)).join(',');
 for(const p of mesh.primitives){
  if(![skin,shirt,pants].includes(p.material)){parts.push({p,keep:true});continue;}
  if((p.mode??4)!==4||p.indices===undefined||p.attributes.JOINTS_0===undefined||p.attributes.WEIGHTS_0===undefined)throw Error('Unsupported body primitive');
  const pos=access(p.attributes.POSITION,'VEC3'),normal=access(p.attributes.NORMAL,'VEC3'),idx=access(p.indices,'SCALAR');
  if(pos.a.componentType!==5126||normal.a.componentType!==5126||normal.a.count!==pos.a.count||idx.a.count%3)throw Error('Invalid body geometry');
  const xyz=Array.from({length:pos.a.count},(_,i)=>[pos.value(i,0),pos.value(i,1),pos.value(i,2)]);const groups=new Map(),used=new Map();
  for(let i=0;i<idx.a.count;i+=3){const ids=[idx.value(i),idx.value(i+1),idx.value(i+2)];if(ids.some(n=>!Number.isInteger(n)||n<0||n>=xyz.length))throw Error('Invalid triangle index');
   const center=[0,1,2].map(k=>ids.reduce((s,n)=>s+xyz[n][k],0)/3),mat=classify(...center);
   if(!groups.has(mat))groups.set(mat,[]);groups.get(mat).push(...ids);
   for(const n of ids){const k=key(xyz[n]);if(!seams.has(k))seams.set(k,new Set());seams.get(k).add(mat);if(!used.has(n))used.set(n,new Set());used.get(n).add(mat);}
   report.sourceTriangles++;report.regions[names.get(mat)]++;
  }
  parts.push({p,xyz,normal,groups,used});
 }
 const output=[];
 for(const part of parts){const {p,xyz,normal,groups,used}=part;if(part.keep){output.push(p);continue;}
  const vertices=new Uint8Array(xyz.length*12),d=new DataView(vertices.buffer),min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<xyz.length;i++){const q=xyz[i].slice(),materials=seams.get(key(q)),mat=materials?.size===1?[...materials][0]:skin;
   if(used.has(i)&&mat!==skin){const n=[normal.value(i,0),normal.value(i,1),normal.value(i,2)],norm=Math.hypot(...n);if(norm>1e-6){const offset=mat===sole?.007:mat===shoe?.010:.0055+.0012*Math.sin(q[1]*62+Math.abs(q[0])*19);for(let k=0;k<3;k++)q[k]+=offset*n[k]/norm;report.offsetVertices++;}}
   for(let k=0;k<3;k++){d.setFloat32(i*12+k*4,q[k],true);const f=d.getFloat32(i*12+k*4,true);if(!Number.isFinite(f))throw Error('Nonfinite geometry');min[k]=Math.min(min[k],f);max[k]=Math.max(max[k],f);}
  }
  const position=j.accessors.push({bufferView:append(vertices,34962),componentType:5126,count:xyz.length,type:'VEC3',min,max})-1;
  for(const [mat,ids] of groups){const short=xyz.length<=65536,bytes=new Uint8Array(ids.length*(short?2:4)),view=new DataView(bytes.buffer);ids.forEach((n,i)=>short?view.setUint16(i*2,n,true):view.setUint32(i*4,n,true));
   const indices=j.accessors.push({bufferView:append(bytes,34963),componentType:short?5123:5125,count:ids.length,type:'SCALAR'})-1;
   output.push({...p,material:mat,indices,attributes:{...p.attributes,POSITION:position}});report.outputTriangles+=ids.length/3;
  }
 }
 if(report.sourceTriangles!==report.outputTriangles||Object.values(report.regions).some(n=>n===0)||report.offsetVertices<100)throw Error('Garment topology validation failed');
 mesh.primitives=output;
 for(const n of nodes){if(/^HumanV2(Top|Trousers)$/.test(n.name)){delete n.mesh;delete n.skin;report.removedShells++;}
  if(/^HumanV2(Iris|Pupil|Cornea)[LR]$/.test(n.name)){n.scale=(n.scale||[1,1,1]).map((v,i)=>i<2?v*1.24:v);if(n.translation)n.translation[2]+=.0008;}
 }
 if(report.removedShells!==2)throw Error('Expected two obsolete garment shells');
 for(const m of j.materials){if(m.name==='human_v2_cornea'){delete m.extensions?.KHR_materials_transmission;m.pbrMetallicRoughness.baseColorFactor=[.12,.13,.14,.025];} }
 // Preserve original BIN bytes and append only new position and index buffers.
 const out=new Uint8Array(length);let offset=0;for(const chunk of chunks){out.set(chunk,offset);offset+=chunk.length;}j.buffers[0].byteLength=out.length;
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
 for(const lod of [0,1]){const source=await readFile(root+'/anton-lod'+lod+'.glb'),parsed=decodeGLB(source),result=fitAntonGeometry(parsed.json,parsed.bin),out=encodeGLB(result.json,result.bin),verified=decodeGLB(out);
  if(!Buffer.from(result.bin.subarray(0,parsed.bin.length)).equals(parsed.bin)||JSON.stringify(verified.json.skins)!==JSON.stringify(parsed.json.skins)||JSON.stringify(verified.json.animations)!==JSON.stringify(parsed.json.animations)||result.report.morphChannels!==(lod===0?7:0))throw Error('Anton rig regression');
  await writeFile(root+'/anton-qa-lod'+lod+'.glb',out);reports.push({lod,sourceSha256:hash(source),sha256:hash(out),bytes:out.length,...result.report});
 }
 await writeFile(root+'/anton-qa-report.json',JSON.stringify(reports,null,2)+'\n');console.log('Anton fitted geometry QA:',JSON.stringify(reports));return reports;
}
