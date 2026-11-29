// Mobile scene loader: only resources referenced by the selected scene.
export async function loadAraEnvironment(T,loader,base,id,{fetchJson=async url=>{const r=await fetch(url);if(!r.ok)throw Error('Ara environment HTTP '+r.status+': '+url);return r.json();},textureLoader=new T.TextureLoader()}={}){
 const catalog=await fetchJson(base+'/catalog.json');if(catalog.version!==13||catalog.environments.length!==15||catalog.props.length!==42)throw Error('Invalid environment catalog');
 const entry=catalog.environments.find(e=>e.id===id);if(!entry)throw Error('Unknown environment '+id);
 const e=await fetchJson(base+'/'+entry.metadataPath),group=new T.Group();group.name=id;
 const props=new Map(catalog.props.map(p=>[p.id,p])),materials=new Map(catalog.materials.map(m=>[m.id,m]));
 const materialCache=new Map(),modelCache=new Map();
 const getMat=async surface=>{const key=surface.materialId+':'+(surface.repeat||[1,1]).join(',');if(!materialCache.has(key))materialCache.set(key,(async()=>{
  const item=materials.get(surface.materialId);if(!item)throw Error('Unknown material '+surface.materialId);const m=await fetchJson(base+'/'+item.metadataPath),d=m.defaults||{};
  const mat=new T.MeshStandardMaterial({color:d.color||'#ffffff',roughness:d.roughness??.8,metalness:d.metalness??0});
  if(m.materialType==='MeshPhysicalMaterial'){mat.transparent=true;mat.opacity=.28;mat.depthWrite=false;}
  await Promise.all([['baseColor','map'],['normal','normalMap'],['roughness','roughnessMap'],['metallic','metalnessMap']].map(async([k,prop])=>{if(!m.maps?.[k]?.path)return;const tx=await textureLoader.loadAsync(base+'/'+m.maps[k].path);if(k==='baseColor')tx.colorSpace=T.SRGBColorSpace;tx.wrapS=tx.wrapT=1000;tx.repeat.set(...(surface.repeat||[1,1]));mat[prop]=tx;}));if(mat.normalMap)mat.normalScale.set(.65,.65);return mat;
 })());return materialCache.get(key);};
 const add=async spec=>{const p=props.get(spec.propId);if(!p)throw Error('Unknown prop '+spec.propId);if(!modelCache.has(p.id))modelCache.set(p.id,loader.loadAsync(base+'/'+p.runtimePath));const model=await modelCache.get(p.id);const o=model.scene.clone(true);o.name=p.id;o.position.fromArray(spec.position);o.rotation.fromArray(spec.rotation||[0,0,0]);if(Array.isArray(spec.scale))o.scale.fromArray(spec.scale);else if(Number.isFinite(spec.scale))o.scale.setScalar(spec.scale);o.traverse(m=>{if(m.isMesh){m.castShadow=true;m.receiveShadow=true;}});return o;};
 const surfaces=e.surfaces.filter(s=>s.id!=='ceiling');
 const meshes=await Promise.all(surfaces.map(async s=>{const mat=await getMat(s);const obj=new T.Mesh(s.shape==='plane'?new T.PlaneGeometry(...s.size):new T.BoxGeometry(...s.size),mat);obj.name=s.id;obj.position.fromArray(s.position);obj.rotation.fromArray(s.rotation||[0,0,0]);obj.receiveShadow=true;return obj;}));
 const specs=[...e.heroProps,...e.instancedProps.flatMap(p=>p.instances.map(i=>({...i,propId:p.propId})))];const objects=await Promise.all(specs.map(add));group.add(...meshes,...objects);group.updateMatrixWorld(true);
 const hdr=catalog.hdris.find(h=>h.id===e.recommendedHdriId),lighting=catalog.lighting.find(l=>l.id===e.recommendedLightingPreset);if(!hdr||!lighting||e.characterSlots.length<2)throw Error('Missing environment lighting or slots');
 return {group,manifest:e,environmentId:id,hdrPath:base+'/'+hdr.files.mobile1kHdr.path,lighting,props:specs.map(s=>s.propId),loadedModels:modelCache.size};
}
export function applyAraEnvironmentLighting(T,renderer,scene,env,hdr){
 const p=env.lighting;hdr.mapping=T.EquirectangularReflectionMapping;scene.environment=hdr;scene.environmentIntensity=Math.min(.72,p.environment.intensity);renderer.toneMappingExposure=p.renderer.toneMappingExposure;
 if(!env.manifest.indoor&&p.environment.useAsBackground){scene.background=hdr;scene.backgroundBlurriness=p.environment.backgroundBlurriness;scene.backgroundIntensity=p.environment.backgroundIntensity;}else scene.background=new T.Color(p.environment.backgroundColor);
 if(!env.manifest.indoor&&p.fog.enabled)scene.fog=new T.FogExp2(p.fog.color,p.fog.density);
 const h=p.lights.hemisphere;scene.add(new T.HemisphereLight(h.skyColor,h.groundColor,Math.min(.65,h.intensity)));
 for(const [name,l] of [['key',p.lights.key],['rim',p.lights.rim]]){const light=new T.DirectionalLight(l.color,Math.min(name==='key'?2:.65,l.intensity));light.position.fromArray(l.position);if(name==='key'&&l.castShadow){light.castShadow=true;light.shadow.mapSize.set(1024,1024);const extent=env.manifest.indoor?4:6;Object.assign(light.shadow.camera,{left:-extent,right:extent,top:extent,bottom:-extent,near:.1,far:100});light.shadow.normalBias=.025;light.shadow.bias=-.0002;light.shadow.camera.updateProjectionMatrix();}scene.add(light);}
}
export function frameAraEnvironment(T,camera,actors,phase){
 const heads=actors.map(a=>a.root.getObjectByName('Head').getWorldPosition(new T.Vector3()));const center=heads[0].clone().add(heads[1]).multiplyScalar(.5);
 if(phase<2.65){camera.fov=47;const spread=Math.abs(heads[0].x-heads[1].x);const distance=Math.max(4.8,(spread+.95)/(2*Math.tan(47*Math.PI/360)*camera.aspect));camera.position.set(center.x,1.48,center.z+distance);camera.lookAt(center.x,Math.max(.8,center.y*.57),center.z);}
 else{const i=phase<4.4?0:1,h=heads[i];camera.fov=36;camera.position.set(h.x+(i?.25:-.25),h.y+.04,h.z+2.05);camera.lookAt(h.x,h.y-.15,h.z);}
 camera.updateProjectionMatrix();
}
