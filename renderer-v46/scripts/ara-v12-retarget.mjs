// World-space source deltas computed offline from the common Mixamo bind rig.
export function retargetAraMotion(T,root,meta,buffer,name){
 if(!meta||!Number.isFinite(meta.duration)||meta.duration<=0||meta.frames<2||meta.frames>2000||new Set(meta.bones).size!==meta.bones.length||buffer.byteLength!==meta.frames*meta.bones.length*16)throw Error('Invalid Ara motion data');
 const v=new DataView(buffer),bones=[],byName=new Map();root.updateMatrixWorld(true);
 root.traverse(o=>{if(o.isBone){if(byName.has(o.name))throw Error('Duplicate target bone');byName.set(o.name,bones.length);bones.push({o,local:o.quaternion.clone(),world:o.getWorldQuaternion(new T.Quaternion())});}});
 const mapping=new Map();meta.bones.forEach((n,i)=>{const target=byName.get(n);if(target!==undefined)mapping.set(target,i);});
 if(mapping.size<18||['Hips','Head','LeftArm','RightArm','LeftUpLeg','RightUpLeg'].some(n=>!mapping.has(byName.get(n))))throw Error('Incompatible Ara motion skeleton');
 for(const b of bones){b.parent=byName.get(b.o.parent?.name);if(b.parent===undefined)b.parentWorld=b.o.parent?.getWorldQuaternion(new T.Quaternion())||new T.Quaternion();}
 const tracks=new Map([...mapping].map(([i])=>[i,new Float32Array(meta.frames*4)]));
 const times=Float32Array.from({length:meta.frames},(_,f)=>f*meta.duration/(meta.frames-1));
 const delta=new T.Quaternion(),local=new T.Quaternion(),world=bones.map(()=>new T.Quaternion());
 for(let f=0;f<meta.frames;f++)for(let i=0;i<bones.length;i++){
  const b=bones[i],parent=b.parent===undefined?b.parentWorld:world[b.parent],j=mapping.get(i);
  if(j!==undefined){const off=(f*meta.bones.length+j)*16;delta.set(v.getFloat32(off,true),v.getFloat32(off+4,true),v.getFloat32(off+8,true),v.getFloat32(off+12,true));if(!Number.isFinite(delta.lengthSq())||Math.abs(delta.lengthSq()-1)>.001)throw Error('Invalid motion quaternion');world[i].copy(delta).multiply(b.world).normalize();local.copy(parent).invert().multiply(world[i]).normalize();const a=tracks.get(i);if(f&&local.x*a[(f-1)*4]+local.y*a[(f-1)*4+1]+local.z*a[(f-1)*4+2]+local.w*a[(f-1)*4+3]<0)local.set(-local.x,-local.y,-local.z,-local.w);local.toArray(a,f*4);}
  else world[i].copy(parent).multiply(b.local);
 }
 const clip=new T.AnimationClip(name,meta.duration,[...tracks].map(([i,a])=>new T.QuaternionKeyframeTrack(bones[i].o.name+'.quaternion',times,a)));
 clip.userData={loop:!!meta.loop,source:meta.id};return clip;
}
export async function loadAraMotionCatalog(base,ids){
 if(ids.every(id=>id==='auto'))return ids.map(()=>null);
 const r=await fetch(base+'/motion-v12/catalog.json');if(!r.ok)throw Error('Ara motion catalog HTTP '+r.status);const c=await r.json();
 if(c.version!==12||c.clips.length!==113)throw Error('Invalid Ara motion catalog');
 const cached=new Map();return Promise.all(ids.map(id=>{if(id==='auto')return null;if(!cached.has(id)){const meta=c.clips.find(x=>x.id===id);if(!meta||meta.path!==id+'.bin'||!/^[a-z0-9_]+$/.test(id))throw Error('Unknown Ara motion');cached.set(id,(async()=>{const resp=await fetch(base+'/motion-v12/'+meta.path);if(!resp.ok)throw Error('Ara motion HTTP '+resp.status);const buffer=await resp.arrayBuffer();if(buffer.byteLength!==meta.size)throw Error('Ara motion size mismatch');return {meta,buffer};})());}return cached.get(id);}));
}
