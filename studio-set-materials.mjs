// Metric-scale material detail. No external textures or API calls.
// Coordinates are anchored to the set, including instanced geometry.
export const setClock={value:0};
export const setWetness={value:0};
export const photoMaterials=new Map();
export const photoKinds=["wood-floor","concrete-floor","masonry","plaster"];
export function setSurface(id,p,s,type){
 if(type!=='box')return null;
 const shore=id==='beach'||id==='river';
 if(shore&&p[2]<-5&&s[0]>30&&s[2]>10&&s[1]<.06)return 'water';
 if(shore&&p[2]<-1.8&&s[0]<.8&&s[1]<.02&&s[2]<.15)return 'foam';
 if(id==='station'&&s[1]<.04&&s[2]>10&&s[0]<.25)return 'tactile';
 if(id==='bridge'&&s[1]<.3&&s[0]>4&&s[2]>15&&p[1]<0)return 'asphalt';
 if(id==='square'&&s[0]>=30&&s[2]>=30&&s[1]<.4)return 'pavers';
 if(s[0]>=30&&s[2]>=30&&s[1]<.4)return ['archive','office','library','cafe'].includes(id)?'wood-floor':id==='beach'?'sand':id==='mountain'?'stone':['forest','park'].includes(id)?'soil':'concrete-floor';
 if(s[1]>2.5&&Math.min(s[0],s[2])<.35)return ['basement','alley'].includes(id)?'masonry':'plaster';
 if(['archive','office','library','cafe'].includes(id)&&s[1]<.12&&s[0]>.3&&s[2]>.3)return 'wood';
 return null;
}
const fields={
 water:'vec2 uv=studioPos.xz;float t=studioTime;float a=sin(dot(uv,vec2(3.7,5.8))-t*1.6+1.8*sn(uv*.65));float b=sin(dot(uv,vec2(-7.1,2.9))+t*2.1+sn(uv*1.3));float c=sin(dot(uv,vec2(12.8,8.4))-t*2.7);float ripple=a*.48+b*.31+c*.12;float shade=.91+.15*ripple+.12*sn(uv*1.2);',
 foam:'vec2 uv=studioPos.xz;float shade=.76+.30*sn(uv*vec2(23.,8.)+vec2(studioTime*.35,0.))+.10*sin(uv.x*19.-studioTime*2.);',
 asphalt:'vec2 uv=studioPos.xz;float shade=.79+.19*sn(uv*3.)+.17*sn(uv*48.)+.09*sn(uv*110.);',
 tactile:'vec2 uv=studioPos.xz;vec2 q=fract(uv/.045)-.5;float dotShape=1.-smoothstep(.22,.40,length(q));float shade=.87+.21*dotShape+.07*sn(uv*65.);',
 pavers:'vec2 uv=studioPos.xz;float row=floor(uv.y/.28);vec2 tile=fract(vec2((uv.x+row*.18)/.36,uv.y/.28));float grout=1.-smoothstep(.015,.045,min(min(tile.x,1.-tile.x),min(tile.y,1.-tile.y)));float shade=.87+.20*sn(vec2(floor((uv.x+row*.18)/.36),row))+.11*sn(uv*32.)-.28*grout;',
 'wood-floor': 'vec2 uv=studioPos.xz;float row=floor(uv.x/.20);float z=uv.y+row*.47;float seam=1.-smoothstep(.003,.012,min(fract(uv.x/.20)*.20,(1.-fract(uv.x/.20))*.20));float end=1.-smoothstep(.003,.012,min(fract(z/1.65)*1.65,(1.-fract(z/1.65))*1.65));float grain=sin(uv.x*185.+7.*sn(uv*vec2(8.,1.8)));float board=sn(vec2(row,floor(z/1.65)));float shade=.82+.23*board+.11*grain+.18*sn(uv*8.)-.22*max(seam,end);',
 wood:'vec2 uv=studioPos.xz;float shade=.86+.12*sin(uv.x*135.+sn(uv*9.)*6.)+.17*sn(uv*6.);',
 'concrete-floor':'vec2 uv=studioPos.xz;float shade=.83+.22*sn(uv*1.7)+.12*sn(uv*19.)+.08*sn(uv*82.);float hair=abs(sin(uv.x*2.4+uv.y*1.8+sn(uv*2.)*2.));shade-=.10*(1.-smoothstep(.005,.025,hair));',
 masonry:'vec2 uv=vec2(studioPos.x+studioPos.z,studioPos.y);float row=floor(uv.y/.23);vec2 tile=fract(vec2((uv.x+row*.18)/.36,uv.y/.23));float grout=1.-smoothstep(.015,.052,min(min(tile.x,1.-tile.x),min(tile.y,1.-tile.y)));float shade=.79+.30*sn(uv*3.)+.16*sn(uv*34.)-.22*grout;',
 plaster:'vec2 uv=vec2(studioPos.x+studioPos.z,studioPos.y);float shade=.87+.18*sn(uv*2.)+.07*sn(uv*35.);',
 sand:'vec2 uv=studioPos.xz;float shade=.87+.16*sn(uv*3.)+.07*sn(uv*75.)+.08*sin(uv.y*23.+sn(uv*2.)*4.);',
 soil:'vec2 uv=studioPos.xz;float shade=.77+.26*sn(uv*2.)+.16*sn(uv*17.)+.10*sn(uv*69.);',
 stone:'vec2 uv=studioPos.xz;float shade=.77+.27*sn(uv*3.)+.16*sn(uv*20.)+.08*sn(uv*65.);'
};
export function applySetMaterial(material,kind){
 if(!fields[kind])return material;
 material.roughness=kind==='water'?.25:kind==='wood-floor'?.54:kind==='wood'?.65:kind==='plaster'?.84:.91;
 if(kind==='water'){material.metalness=.08;material.envMapIntensity=.75;}
 material.map=null;material.bumpMap=null;
 const photo=photoMaterials.get(kind);const usePhoto=!!(photo?.diff&&photo?.rough);
 material.onBeforeCompile=shader=>{
  shader.uniforms.studioTime=setClock;shader.uniforms.studioWetness=setWetness;
  if(usePhoto){shader.uniforms.studioPhotoDiff={value:photo.diff};shader.uniforms.studioPhotoRough={value:photo.rough};shader.uniforms.studioPhotoMeters={value:photo.meters};}
  shader.vertexShader='varying vec3 studioPos;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvec4 studioP=vec4(transformed,1.0);\n#ifdef USE_INSTANCING\n studioP=instanceMatrix*studioP;\n#endif\nstudioPos=(modelMatrix*studioP).xyz;');
  shader.fragmentShader='uniform float studioTime,studioWetness;\nvarying vec3 studioPos;\nfloat sh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}\nfloat sn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(sh(i),sh(i+vec2(1.,0.)),f.x),mix(sh(i+vec2(0.,1.)),sh(i+vec2(1.,1.)),f.x),f.y);}\n'+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n'+fields[kind]+'\ndiffuseColor.rgb*=clamp(shade,.46,1.2);');
  if(usePhoto){
   shader.fragmentShader='uniform sampler2D studioPhotoDiff,studioPhotoRough; uniform float studioPhotoMeters;\n'+shader.fragmentShader;
   const projection=kind==='masonry'||kind==='plaster'?'vec2(studioPos.x+studioPos.z,studioPos.y)':'studioPos.xz';
   // Keep the scene's period-specific tint; add photographed grain and wear.
   shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\nvec2 studioUV=('+projection+')/studioPhotoMeters; vec3 studioPhoto=texture2D(studioPhotoDiff,studioUV).rgb; float studioLum=dot(studioPhoto,vec3(.2126,.7152,.0722)); diffuseColor.rgb*=mix(1.,clamp(studioLum*1.7+.35,.40,1.25),.75);');
   shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=clamp(mix(roughnessFactor,texture2D(studioPhotoRough,studioUV).r,.58),.25,1.);');
  }
  if(['asphalt','pavers','concrete-floor','stone'].includes(kind)){
   shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\nfloat studioWet=studioWetness*smoothstep(.25,.78,sn(studioPos.xz*1.65)); diffuseColor.rgb*=1.-.24*studioWet;');
   shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.24,studioWet*.88);');
  }
  if(usePhoto){
   shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\nfloat studioRelief=.004*(studioLum-.5); vec3 studioDx=dFdx(-vViewPosition),studioDy=dFdy(-vViewPosition); vec3 studioRx=cross(studioDy,normal),studioRy=cross(normal,studioDx); float studioDet=dot(studioDx,studioRx); if(abs(studioDet)>1.e-8){normal=normalize(abs(studioDet)*normal-sign(studioDet)*(dFdx(studioRelief)*studioRx+dFdy(studioRelief)*studioRy));}');
  }
  if(kind==='water'){
   shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nvec2 wuv=studioPos.xz;float wt=studioTime;float wh=.012*sin(dot(wuv,vec2(3.7,5.8))-wt*1.6)+.006*sin(dot(wuv,vec2(-7.1,2.9))+wt*2.1);vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);vec3 rx=cross(sy,normal),ry=cross(normal,sx);float det=dot(sx,rx);if(abs(det)>1.e-8){normal=normalize(abs(det)*normal-sign(det)*(dFdx(wh)*rx+dFdy(wh)*ry));}');
  }
 };
 material.customProgramCacheKey=()=> 'studio-metric-'+kind+(usePhoto?'-photo-v1':'-procedural');
 return material;
}
