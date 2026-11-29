// Existing skin UVs and authored albedo retained. Textures are shared by both LODs.
export function applyAraMaterials(root,T,{skin,eyes}){
 if(!skin?.isTexture||!eyes?.isTexture)throw Error('Ara V9 missing textures');
 skin.flipY=false;skin.colorSpace=T.NoColorSpace;skin.needsUpdate=true;
 eyes.flipY=false;eyes.colorSpace=T.SRGBColorSpace;eyes.needsUpdate=true;
 const counts={skin:0,eyes:0};
 root.traverse(o=>{if(!o.isMesh)return;for(const m of Array.isArray(o.material)?o.material:[o.material]){
  if(m?.name==='Skin'){m.normalMap=skin;m.normalScale.set(.16,.16);m.roughness=.88;m.envMapIntensity=.38;m.needsUpdate=true;counts.skin++;}
  if(m?.name==='Eyes'){m.map=eyes;m.roughness=.22;m.envMapIntensity=.38;m.needsUpdate=true;counts.eyes++;}
 }});
 if(!counts.skin||!counts.eyes)throw Error('Ara V9 skin/eye material missing');
 return counts;
}
// Absolute-time gaze accents. Body sampler resets bones before each invocation.
export function applyAraGaze(root,t,phase,index){
 const yaw=(index===0?.035:-.065)+.032*Math.sin(t*1.31+index*1.7)+.02*Math.sin(phase*1.1);
 const pitch=.018*Math.sin(t*.91+index);
 root.updateMatrixWorld(true);
 for(const side of ['Left','Right']){
  const eye=root.getObjectByName(side+'Eye');if(!eye?.isBone)throw Error('Ara V9 missing eye bone');
  const parent=eye.parent.getWorldQuaternion(eye.quaternion.clone());
  const v=eye.position.clone();
  const q=eye.quaternion.clone().setFromAxisAngle(v.set(0,1,0),yaw);
  q.multiply(eye.quaternion.clone().setFromAxisAngle(v.set(1,0,0),pitch));
  eye.quaternion.premultiply(parent.clone().invert().multiply(q).multiply(parent)).normalize();
 }
 root.updateMatrixWorld(true);
}
export function refineAraSpeech(channels,energy,speaking){
 const e=Math.max(0,Math.min(1,Number(energy)||0)),c={...channels};
 c.jawOpen=speaking?Math.pow(e,.86)*.60:0;
 // Avoid extreme permanent smile and mouth opening in silent listener.
 for(const k of ['mouthSmileLeft','mouthSmileRight','mouthSmile'])if(Number.isFinite(c[k]))c[k]*=speaking?.68:.8;
 return c;
}
