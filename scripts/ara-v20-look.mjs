export function araMaterialKind(name){
 const n=String(name||'').toLowerCase().trim();
 if(n==='skin')return 'skin';
 if(n==='skin details'||n==='eyebrows'||n==='eyelashes')return 'overlay';
 if(n==='eyes')return 'eye';
 if(n==='teeth'||n==='tongue')return 'mouth';
 if(/^(hair(?: spikes)?|beard|braids)$/.test(n))return 'hair';
 if(/(?:metal|steel|gold|silver|badge|buckle|watch|lens|visor|button|rivets|hardware|leather|rubber|sole|polymer|armor|pauldron|helmet|glass|reflective|silk|chain|jewel|pearls|cowries|beads)/.test(n))return 'original';
 if(/(?:shirt|trouser|jeans|fabric|cotton|knit|apron|shorts|jacket|dress|gown|skirt|uniform|pants|tunic|thobe|overcoat|waistband|scrub|jersey|socks|stitch|collar|sleeves|lining|blouse|tee\b|tank top|jumpsuit|briefs|waist sash|scarf|woven|balaclava|outfit|loincloth|pocket flap|drawstring)/.test(n))return 'cloth';
 return 'original';
}

export function araLightBudget(p,indoor){
 const clamp=(x,l,h)=>Math.max(l,Math.min(h,Number.isFinite(x)?x:l));
 return {exposure:clamp(p.renderer.toneMappingExposure*(indoor?.83:.88),.66,1.02),environment:clamp(p.environment.intensity*.67,.18,.58),hemisphere:clamp(p.lights.hemisphere.intensity*.60,.12,.40),key:clamp(p.lights.key.intensity*.72,.45,1.65),rim:clamp(p.lights.rim.intensity*.58,.10,.50),fill:indoor?.40:.22};
}

export function araMicroNormalBytes(size=64,type='skin'){
 const heights=new Float32Array(size*size),out=new Uint8Array(size*size*4);
 const rnd=(x,y)=>{let n=Math.imul(x+17,374761393)^Math.imul(y+37,668265263);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295;};
 for(let y=0;y<size;y++)for(let x=0;x<size;x++)heights[y*size+x]=type==='cloth'?(.32*Math.sin(x*Math.PI/2)*Math.cos(y*Math.PI/2)+.23*Math.cos(y*Math.PI/2)+.08*rnd(x,y)):(.12*rnd(x,y)+.055*Math.sin(x*2*Math.PI/size*9)*Math.cos(y*2*Math.PI/size*7));
 const h=(x,y)=>heights[((y+size)%size)*size+(x+size)%size];
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){const a=(h(x-1,y)-h(x+1,y))*.5,b=(h(x,y-1)-h(x,y+1))*.5,n=Math.hypot(a,b,1),i=(y*size+x)*4;out[i]=Math.round(127.5*(a/n+1));out[i+1]=Math.round(127.5*(b/n+1));out[i+2]=Math.round(127.5*(1/n+1));out[i+3]=255;}
 return out;
}

export function tuneAraMaterial(m,kind,detail){
 if(!m?.isMeshStandardMaterial)return false;
 if(kind==='skin'){m.metalness=0;m.roughness=.88;m.envMapIntensity=.38;if(!m.normalMap&&detail){m.normalMap=detail;m.normalScale.set(.28,.28);}}
 else if(kind==='cloth'){m.metalness=0;m.roughness=Math.max(.76,m.roughness);m.envMapIntensity=.38;if(!m.normalMap&&detail){m.normalMap=detail;m.normalScale.set(.24,.24);}}
 else if(kind==='eye'){m.metalness=0;m.roughness=.24;m.envMapIntensity=.42;}
 else if(kind==='hair'){m.metalness=0;m.roughness=Math.max(.72,m.roughness);m.envMapIntensity=.32;}
 else if(kind==='mouth'){m.metalness=0;m.roughness=Math.max(.42,m.roughness);m.envMapIntensity=.30;}
 else if(kind==='overlay'){if(m.transparent){m.depthWrite=false;m.polygonOffset=true;m.polygonOffsetFactor=-.4;m.polygonOffsetUnits=-1;}m.envMapIntensity=.30;}
 else return false;
 m.needsUpdate=true;return true;
}

function detailTexture(T,type){
 const t=new T.DataTexture(araMicroNormalBytes(64,type),64,64,T.RGBAFormat);
 t.colorSpace=T.NoColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;
 t.repeat.set(type==='skin'?18:12,type==='skin'?18:12);
 t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.needsUpdate=true;return t;
}
export function improveAraLook(T,renderer,scene,pilot){
 const skin=detailTexture(T,'skin'),cloth=detailTexture(T,'cloth'),used=new Set(),seen=new Set(),counts={skin:0,cloth:0,eye:0,hair:0,mouth:0,overlay:0};
 for(const {root} of pilot.actors)root.traverse(o=>{
  if(!o.isMesh)return;
  const materials=Array.isArray(o.material)?o.material:[o.material];
  for(const m of materials){
   if(!m?.isMeshStandardMaterial||seen.has(m))continue;seen.add(m);
   const kind=araMaterialKind(m.name);
   const detail=o.geometry?.attributes?.uv?(kind==='skin'?skin:kind==='cloth'?cloth:null):null;
   if(tuneAraMaterial(m,kind,detail)){counts[kind]++;if(detail&&m.normalMap===detail)used.add(detail);}
  }
 });
 for(const t of [skin,cloth])if(!used.has(t))t.dispose();
 const env=pilot.env,p=env.lighting,indoor=env.manifest.indoor,b=araLightBudget(p,indoor);
 renderer.toneMappingExposure=b.exposure;scene.environmentIntensity=b.environment;
 const lights=scene.children.filter(o=>o.isDirectionalLight),hemi=scene.children.find(o=>o.isHemisphereLight);
 if(hemi)hemi.intensity=b.hemisphere;
 if(lights[0])lights[0].intensity=b.key;
 if(lights[1])lights[1].intensity=b.rim;
 const center=new T.Vector3();for(const a of pilot.actors)center.add(a.root.position);center.multiplyScalar(1/pilot.actors.length);center.y+=1;
 for(const l of lights){l.position.add(center);l.target.position.copy(center);scene.add(l.target);}
 const fill=new T.DirectionalLight(indoor?0xd7e4f4:0xffead4,b.fill);
 const dir=lights[0]?lights[0].position.clone().sub(center):new T.Vector3(2,4,3);
 fill.position.copy(center).add(new T.Vector3(-dir.x*.8,Math.max(1.8,dir.y*.45),-dir.z*.25));fill.target.position.copy(center);scene.add(fill,fill.target);
 if(lights[0]?.castShadow){const s=lights[0].shadow,extent=indoor?4.2:8.5;Object.assign(s.camera,{left:-extent,right:extent,top:extent,bottom:-extent});s.normalBias=.015;s.bias=-.00012;s.camera.updateProjectionMatrix();}
 // Add continuous ground below the original outdoor patch, using its own material
 // and proportional UVs. Keep this out of the movement/collision surface list.
 if(!indoor){
  const ground=env.group.getObjectByName('terrain');
  if(ground?.isMesh&&ground.geometry.attributes.uv){
   const g=ground.geometry.clone();g.scale(3,3,1);const uv=g.attributes.uv;
   for(let i=0;i<uv.count;i++)uv.setXY(i,(uv.getX(i)-.5)*3+.5,(uv.getY(i)-.5)*3+.5);uv.needsUpdate=true;
   const m=new T.Mesh(g,ground.material);m.name='v20_terrain_extension';m.position.copy(ground.position);m.position.y-=.018;m.rotation.copy(ground.rotation);m.scale.copy(ground.scale);m.receiveShadow=true;env.group.add(m);
  }
 }
 return {counts,lighting:b};
}
