import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,relative,isAbsolute} from 'node:path';
import {fileURLToPath} from 'node:url';
export function inspectGLB(b){
 if(b.length<28||b.readUInt32LE(0)!==0x46546c67||b.readUInt32LE(4)!==2||b.readUInt32LE(8)!==b.length)throw Error('Invalid GLB header');
 const n=b.readUInt32LE(12),end=20+n;
 if(n%4||end+8>b.length||b.readUInt32LE(16)!==0x4e4f534a||b.readUInt32LE(end+4)!==0x004e4942||end+8+b.readUInt32LE(end)!==b.length)throw Error('Invalid GLB chunks');
 const j=JSON.parse(b.toString('utf8',20,end)),binLength=b.readUInt32LE(end);
 if(j.buffers?.length!==1||j.buffers[0].uri||j.buffers[0].byteLength>binLength)throw Error('External or invalid buffer');
 for(const v of j.bufferViews||[])if(v.buffer!==0||!Number.isInteger(v.byteLength)||v.byteLength<0||!Number.isInteger(v.byteOffset||0)||(v.byteOffset||0)<0||(v.byteOffset||0)+v.byteLength>binLength)throw Error('Invalid bufferView');
 if((j.images||[]).some(i=>i.uri||i.bufferView==null))throw Error('External image');
 return j;
}
export async function verifyExternalCatalog(root='.',manifestPath='vendor/external-assets/catalog.json'){
 const m=JSON.parse(await readFile(resolve(root,manifestPath),'utf8')),report=[],ids=new Set(),paths=new Set();
 if(m.version!==1||!Array.isArray(m.sources))throw Error('Invalid catalog');
 for(const s of m.sources){
  if(s.license!=='CC0-1.0'||!/^https:\/\//.test(s.licenseEvidence)||!/^https:\/\//.test(s.source)||!(/^[a-f0-9]{40}$/).test(s.commit))throw Error('Unverified license or revision');
  for(const a of s.assets){
   const key=s.id+':'+a.id,p=resolve(root,a.path),rel=relative(resolve(root,'vendor'),p);
   if(!a.path.startsWith('vendor/')||!rel||rel.startsWith('..')||isAbsolute(rel)||paths.has(p)||ids.has(key)||!['quarantine','pilot-only'].includes(a.status))throw Error('Invalid asset record '+key);
   paths.add(p);ids.add(key);
   const b=await readFile(p),sha=createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
   if(b.length!==a.size||sha!==a.sha)throw Error('Source integrity failure '+key);
   const j=inspectGLB(b),clips=(j.animations||[]).map(x=>x.name);
   if(s.kind==='wardrobe'){
    if(!j.skins?.some(x=>x.joints.length===53)||!j.meshes?.length)throw Error('Wardrobe rig missing '+key);
   }else if(s.kind==='animation'){
    if(clips.length!==a.clipCount||clips.some(x=>!x)||new Set(clips).size!==clips.length||!j.animations.every(x=>x.channels?.length&&x.samplers?.length))throw Error('Animation metadata mismatch '+key);
   }else throw Error('Unsupported asset type');
   report.push({id:key,kind:s.kind,status:a.status,bytes:b.length,sha256:createHash('sha256').update(b).digest('hex'),clips});
  }
 }
 return report;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){const r=await verifyExternalCatalog();console.log(JSON.stringify(r,null,2));}
