const clamp=(n,a,b)=>Math.max(a,Math.min(b,Number(n)||0));

export function softwareRenderer(renderer=''){
 return /swiftshader|llvmpipe|software|lavapipe/i.test(String(renderer));
}

export function qualityProfile({requested='auto',renderer='',width=720,deviceMemory=0,offline=false}={}){
 const memory=Number(deviceMemory)||0,software=softwareRenderer(renderer);
 let name=requested;
 if(!['cinematic','balanced','software'].includes(name))name=!offline?'cinematic':software?'software':width>=1080&&memory>0&&memory<=4?'balanced':'cinematic';
 const profiles={
  cinematic:{name:'cinematic',renderScale:1,shadowSize:1024,shadowEvery:1,shadows:true,postprocessing:true,textureAnisotropy:2},
  balanced:{name:'balanced',renderScale:.75,shadowSize:512,shadowEvery:2,shadows:true,postprocessing:true,textureAnisotropy:2},
  software:{name:'software',renderScale:.3,shadowSize:256,shadowEvery:0,shadows:false,postprocessing:false,textureAnisotropy:1}
 };
 const profile={...profiles[name],softwareRenderer:software};
 profile.renderWidth=Math.max(144,Math.round(clamp(width*profile.renderScale,144,width)/2)*2);
 return Object.freeze(profile);
}
