// Pinned Rocketbox assets. Each carries its own native body animation.
export const realisticCast=[
 ['daniel_formal','8ef0dab613030fef266fc6a19521298e6f4f246e','m','formal'],
 ['sophia_formal','6301b282f68fd1f95f2e461313666647db3cd56a','f','formal'],
 ['ethan_casual','c91c29eb512d6b459547432de81937d42ef1132c','m','casual'],
 ['emma_casual','17f922a84643c38dee8771f9613d6c883672f539','f','casual'],
 ['arjun_smart','ff072e481798bc84a8e4b5f95cac23c9e86e3f68','m','smart'],
 ['mia_smart','3fb31dc5e5bb4535fb75ee5d888a60c524811685','f','smart']
];
export function pickRealistic(variant,location,pose){
 const female=[9,13,19,24,27,29].includes(variant),gender=female?'f':'m',n=Math.abs(Math.floor(Number(variant)||0));
 // Identity is stable across shots. Wardrobe can change independently.
 const options=realisticCast.filter(x=>x[2]===gender);
 return options[n%options.length][0];
}
// Prefer the normal casting. When two roles share a rig, assign the
// second an unused face of the same gender for the entire storyboard.
export function castDialogue(scenes){
 const partners=new Map();
 for(const scene of scenes){
  const mode=scene.semantic?.mode||scene.mode;
  if(mode!=='pair'&&mode!=='dialogue'&&mode!=='chase')continue;
  const a=scene.variant,b=scene.secondaryVariant;
  if(a===b||!Number.isInteger(a)||!Number.isInteger(b))continue;
  if(!partners.has(a))partners.set(a,new Set());
  if(!partners.has(b))partners.set(b,new Set());
  partners.get(a).add(b);
  partners.get(b).add(a);
 }
 const assigned=new Map();
 for(const [variant,neighbors] of partners){
  const original=pickRealistic(variant);
  const gender=realisticCast.find(([id])=>id===original)[2];
  const used=new Set([...neighbors].map(n=>assigned.get(n)).filter(Boolean));
  const alternative=realisticCast.find(([id,,g])=>g===gender&&!used.has(id))?.[0];
  assigned.set(variant,used.has(original)&&alternative?alternative:original);
 }
 return assigned;
}
export function realisticWardrobe(location){
 if(['archive','office','school','laboratory','server-room'].includes(location))return 'formal';
 return 'original';
}

// Multiply only the imported clothing's albedo, not skin or hair.
// Values are linear-light multipliers; no texture downloads or extra rig assets.
const palettes={
 original:[[1,1,1],[.82,.94,1],[.97,.84,.69],[.74,.91,.77],[.65,.74,.84],[.91,.71,.67],[.86,.82,.96],[.69,.67,.61],[.57,.75,.72]],
 formal:[[1,1,1],[.72,.82,.96],[.88,.78,.63],[.68,.79,.72],[.59,.65,.76],[.83,.69,.67],[.77,.75,.88],[.65,.62,.58],[.53,.69,.69]],
 work:[[.91,.88,.81],[.75,.85,.95],[.98,.83,.65],[.72,.86,.70],[.57,.67,.81],[.83,.70,.64],[.78,.77,.84],[.64,.63,.57],[.58,.73,.68]],
 outdoor:[[.94,.91,.83],[.79,.89,.98],[.95,.84,.66],[.71,.88,.68],[.62,.71,.82],[.90,.72,.65],[.81,.79,.91],[.73,.66,.58],[.60,.77,.71]]
};
export function realisticAppearance(variant,location){
 const n=((Math.floor(Number(variant)||0)%32)+32)%32,id=pickRealistic(n,location,'idle'),female=realisticCast.find(x=>x[0]===id)[2]==='f';
 const peers=Array.from({length:32},(_,i)=>i).filter(i=>pickRealistic(i,location,'idle')===id),rank=peers.indexOf(n);
 const family=['archive','office','school','laboratory','server-room','library'].includes(location)?'formal':['factory','garage','warehouse','workshop'].includes(location)?'work':['forest','mountain','park','beach','bridge','river','station'].includes(location)?'outdoor':'original';
 const palette=rank%palettes[family].length,cycle=Math.floor(rank/palettes[family].length);
 // Keep the previous measured rig heights for the six proof characters.
 const height=[0,1,2,9,13,29].includes(n)?1.73+(n%5-2)*.035:(female?1.60:1.66)+((n*7)%13)*.015;
 return {id,variant:n,wardrobe:family==='formal'?'formal':'original',family,palette,cycle,height,clothingTint:palettes[family][palette].map(x=>x*(cycle?.91:1))};
}
export function isClothingMesh(name){
 return /^(Outfit_(original|formal)|Top_(shirt|tee)|Trousers|Shoes)$/i.test(String(name||'').replace(/\.\d+$/,''));
}

// Period-inspired civilian/work wardrobe overlays, not exact uniforms.
// Stable identity and height are inherited from the original skinned model.
export function periodWardrobe(variant,location,era='default',castId=null){
 const a=realisticAppearance(variant,location),n=a.variant;
 const worker=['factory','garage','warehouse','workshop','bunker'].includes(location),outdoor=['station','forest','mountain','bridge','park','alley','square','river','village','harbor'].includes(location),formal=['palace','castle','court','archive','office','library','theatre','museum'].includes(location);
 let hat=null,neck=null,tint=[1,1,1],role='civilian';
 if(location==='hospital'||location==='laboratory'){role='medical';neck='badge';if(n%3===0)hat='medical';tint=[.96,.98,1];}
 else if(worker){role='worker';hat=era==='historic'?'flat-cap':era==='soviet'?'work-cap':'helmet';tint=[.84,.88,.82];}
 else if(era==='soviet'){role=formal?'formal':'civilian';hat=outdoor?(n%2?'flat-cap':'work-cap'):null;neck=formal&&n%3===0?'tie':null;tint=[.83,.88,.79];}
 else if(era==='historic'||['palace','castle'].includes(location)){role=formal?'formal':'civilian';hat=outdoor?'flat-cap':null;neck=formal?'cravat':null;tint=[.86,.80,.72];}
 else if(outdoor&&n%4===0){hat='beanie';}
 return {...a,id:castId||a.id,wardrobe:location==='forest'?'outdoor':a.wardrobe,era,role,hat,neck,clothingTint:a.clothingTint.map((x,i)=>x*tint[i])};
}
export function accessoryParts(style,variant=0){
 const c=['#4f5549','#665b4c','#53616a','#786a56'][((variant%4)+4)%4];
 const p=(shape,offset,size,color)=>({shape,offset,size,color});
 if(style==='flat-cap')return [p('sphere',[0,-.021,0],[.177,.089,.205],c),p('box',[0,-.048,.090],[.145,.021,.095],c)];
 if(style==='work-cap')return [p('cylinder',[0,-.020,0],[.174,.070,.190],c),p('box',[0,-.045,.090],[.147,.020,.10],c)];
 if(style==='helmet')return [p('sphere',[0,.005,0],[.205,.12,.22],'#b79b56'),p('cylinder',[0,-.038,.007],[.221,.026,.235],'#b79b56')];
 if(style==='medical')return [p('cylinder',[0,-.018,0],[.174,.077,.188],'#e0e3da')];
 if(style==='beanie')return [p('sphere',[0,-.014,0],[.179,.108,.197],c),p('cylinder',[0,-.051,0],[.180,.026,.193],c)];
 if(style==='tie')return [p('box',[0,-.065,.023],[.043,.044,.015],'#54433e'),p('box',[0,-.163,.026],[.035,.16,.013],'#54433e')];
 if(style==='cravat')return [p('box',[0,-.060,.026],[.126,.075,.024],'#d5c9ad'),p('box',[0,-.112,.029],[.067,.060,.019],'#d5c9ad')];
 if(style==='badge')return [p('box',[.085,-.10,.031],[.060,.037,.009],'#d8ded5'),p('box',[.085,-.10,.037],[.033,.008,.004],'#677c84')];
 return [];
}

// Select complete mutually exclusive garment/skin combinations.
const garmentSets={
 original:['Outfit_original','Skin_original'],formal:['Outfit_formal','Skin_formal'],
 shirt:['Top_shirt','Skin_shirt','Trousers','Shoes'],tee:['Top_tee','Skin_tee','Trousers','Shoes']
};
export const garmentLabels=[...new Set(Object.values(garmentSets).flat())];
export function selectGarments(labels,wardrobe='original',variant=0){
 const present=new Set(labels),available=Object.keys(garmentSets).filter(k=>garmentSets[k].every(n=>present.has(n)));
 if(!available.length)return {style:'authored',visible:null,available};
 const n=((Math.floor(Number(variant)||0)%32)+32)%32;
 const order=wardrobe==='formal'?['formal','shirt','original','tee']:wardrobe==='outdoor'?['shirt','tee','original','formal']:n%3===1?['shirt','original','tee','formal']:n%3===2?['tee','original','shirt','formal']:['original','shirt','tee','formal'];
 const style=order.find(k=>available.includes(k)),visible=garmentSets[style].slice();
 return {style,visible,available};
}
export function hairTint(variant){
 const n=((Math.floor(Number(variant)||0)%32)+32)%32;
 const tones=[[1,1,1],[.82,.78,.72],[.93,.82,.70],[.73,.70,.66],[.98,.96,.92],[.86,.90,.95]];
 return tones[Math.floor(n/3)%tones.length].slice();
}
export function isHairMesh(name){return /^(Hair|Hair_.*|Scalp_Hair|Eyebrows|Beard|Moustache|Mustache)(?:\.\d+)?$/i.test(String(name||''));}
