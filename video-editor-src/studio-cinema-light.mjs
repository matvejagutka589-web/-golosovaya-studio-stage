// Location-motivated light and restrained, depth-aware film grading.
// Multipliers operate on the validated legacy lighting rig.
export function cinemaLighting(id,weather='clear'){
 const dark=['basement','alley','garage','server-room','warehouse'].includes(id),
 warm=['archive','library','cafe'].includes(id),
 day=['station','bridge','mountain','beach','square','river','forest','park'].includes(id),
 overcast=['rain','storm','fog'].includes(weather),sunset=weather==='sunset';
 let p=dark?{key:1.15,hemi:.50,fill:.47,rim:1.24,env:.78,exposure:.95,contrast:1.12,background:.78,edge:.16,keyPos:[-2.5,3.8,1.4],rimPos:[2.1,2.8,-3.8],shadow:[.92,.98,1.06],highlight:[1.04,1.01,.97]}:
 warm?{key:1.07,hemi:.65,fill:.59,rim:1.18,env:.85,exposure:.99,contrast:1.08,background:.86,edge:.13,keyPos:[-3.7,3.2,1.7],rimPos:[2.8,2.8,-3.9],shadow:[.94,.99,1.04],highlight:[1.035,1.005,.96]}:
 day?{key:1.04,hemi:.82,fill:.70,rim:1.10,env:.94,exposure:1.00,contrast:1.055,background:.94,edge:.10,keyPos:[-5.8,6.8,1.8],rimPos:[2.5,3.7,-5.2],shadow:[.96,1.0,1.035],highlight:[1.02,1.005,.98]}:
 {key:1.10,hemi:.68,fill:.58,rim:1.20,env:.87,exposure:.99,contrast:1.08,background:.87,edge:.13,keyPos:[-3.9,3.6,1.8],rimPos:[2.1,3.1,-4.1],shadow:[.94,.99,1.045],highlight:[1.03,1.01,.97]};
 if(overcast){p.key*=.88;p.hemi*=1.14;p.contrast=1+(p.contrast-1)*.60;p.background=Math.min(1,p.background+.07);}
 if(sunset){p.keyPos=[-5.7,2.9,2.2];p.shadow=[.93,.98,1.05];p.highlight=[1.06,1.02,.91];}
 return p;
}

// Resolution-independent lens footprint. Keep blur and texture detail
// comparable between preview and export without increasing sample count.
export function filmFinish(id,weather,height=768,hdr=true){
 const dark=['basement','alley','garage','server-room','warehouse'].includes(id),warm=['archive','library','cafe'].includes(id),out=['station','bridge','mountain','beach','square','river','forest','park'].includes(id);
 const h=Number.isFinite(height)?height:768;
 return {blurScale:Math.max(.65,Math.min(2.5,h/768)),grain:dark?.012:warm?.009:.006,shoulder:hdr?(dark?.08:warm?.10:.075):0,shadowLift:dark?.009:.004,weather:weather==='fog'||weather==='snow'?.90:1,clothBump:out?.0018:.0014};
}
export function actorMaterialProfile(label,location,hasNormal=false,hasUV=true,materialName=''){
 const n=String(label||'').replace(/\.\d+$/,''),m=String(materialName||'').replace(/\.\d+$/,'');
 if(/^(Outfit_(original|formal)|Top_(shirt|tee)|Trousers)$/i.test(n)||/shirt|tee|trouser|suit|outfit|cloth|fabric/i.test(m))return {kind:'cloth',roughness:.79,metalness:0,bump:!hasNormal&&hasUV?filmFinish(location,'clear').clothBump:0,env:.18};
 // Rocketbox packs the textured head and body into Body-labelled skinned
 // meshes. Classify the authored material as well as the node label so the
 // actual face receives the skin response rather than only wardrobe proxies.
 if(/head|face/i.test(m))return {kind:'skin-head',roughness:.52,metalness:0,bump:0,env:.30,micro:.00055};
 if(/body|skin/i.test(m)||/^Skin_(original|formal|shirt|tee)$/i.test(n))return {kind:'skin-body',roughness:.59,metalness:0,bump:0,env:.23,micro:.00038};
 if(/hair|opacity|eyebrow|beard|moustache|mustache/i.test(n+' '+m))return {kind:'hair',roughness:.46,metalness:0,bump:0,env:.42,alphaHash:true};
 if(/eye|cornea|iris/i.test(n+' '+m))return {kind:'eye',roughness:.20,metalness:0,bump:0,env:.85};
 if(/teeth|tongue|mouth/i.test(n+' '+m))return {kind:'mouth',roughness:.36,metalness:0,bump:0,env:.22};
 return null;
}

// Small environment probes represent the sky, not live scene reflections.
// Weather affects reflections and ground roughness independently of exposure.
const exterior=new Set(['station','bridge','mountain','beach','square','river','forest','park','alley','village','harbor','market','desert','snow','rain','airport']);
export function reflectionProfile(id,weather='clear'){
 const out=exterior.has(id),wet=out&&['rain','storm'].includes(weather);
 const probe=!out?'room':weather==='sunset'?'sunset':['rain','storm','fog','snow','smoke'].includes(weather)?'overcast':'day';
 return {probe,wetness:wet?(weather==='storm'?.86:.65):0,environment:out?(probe==='sunset'?.91:probe==='overcast'?.82:1):1,contact:out&&weather==='snow'?.12:.19,shadowBias:out?.024:.018,shadowExtent:out?6:4.8};
}
export function probeColors(kind){
 if(kind==='sunset')return {sky:[.58,.43,.32],ground:[.23,.19,.15],source:[3.2,1.8,.8],position:[-8,3,2],size:4};
 if(kind==='overcast')return {sky:[.54,.62,.70],ground:[.23,.25,.26],source:[1.35,1.45,1.6],position:[-3,8,2],size:12};
 return {sky:[.40,.65,.95],ground:[.22,.24,.20],source:[3.4,3.25,2.85],position:[-5,8,3],size:4.5};
}
// Feet near ground have compact contact shadows; lift fades them smoothly.
export function footContact(position,restY,strength=.19){
 if(!Array.isArray(position)||position.length!==3||!position.every(Number.isFinite)||!Number.isFinite(restY))return null;
 const height=Math.max(0,position[1]-restY),fade=Math.max(0,1-height/.24);
 if(fade<.12||position[1]<-.08)return null;
 return {x:position[0],z:position[2],width:.24+height*.6,length:.36+height*.8,opacity:Math.max(0,Math.min(.3,strength*fade*fade))};
}
