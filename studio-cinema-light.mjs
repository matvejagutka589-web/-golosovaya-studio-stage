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
export function actorMaterialProfile(label,location,hasNormal=false,hasUV=true){
 const n=String(label||'').replace(/\.\d+$/,'');
 if(/^(Outfit_(original|formal)|Top_(shirt|tee)|Trousers)$/i.test(n))return {kind:'cloth',roughness:.79,metalness:0,bump:!hasNormal&&hasUV?filmFinish(location,'clear').clothBump:0};
 if(/^Skin_(original|formal|shirt|tee)$/i.test(n))return {kind:'skin',roughness:.62,metalness:0,bump:0};
 return null;
}
