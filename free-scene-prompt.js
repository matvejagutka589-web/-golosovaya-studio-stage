// Deterministic short, image-first scene direction for a small on-device
// 384x384 Janus model. Does NOT fact-check history or synthesize extra detail.
// No API requests or LLM dependency; every parameter is local project data.
(function(global){
'use strict';
const LIMIT=375;
const compact=(v,max=160)=>String(v||'')
 .replace(/<[^>]*>/g,' ')
 .replace(/\b(?:1[5-9]\d{2}|20\d{2})\b/g,' ')
 .replace(/(?:^|\s)(?:9:16|16:9|4K|8K|1080p|720p)(?=\s|$)/gi,' ')
 .replace(/\s+/g,' ').trim().slice(0,max);
const angles=[
 'Expressive close-up on one defining detail',
 'Medium composition with a clear human action',
 'Wide establishing shot with foreground depth',
 'Over-the-shoulder view with natural body language',
 'Low-angle view showing the surroundings',
 'Reaction shot with readable emotion'
];
const styles=Object.freeze({
 cinematic:'cinematic natural-light film still, real materials and restrained contrast',
 realistic:'photorealistic documentary illustration, natural anatomy and believable daylight',
 archive:'historical film reconstruction, subtle film grain and period-appropriate objects',
 pixel:'meticulous coherent pixel art with crisp edges and readable silhouettes',
 anime:'detailed hand-drawn anime scene with consistent character design',
 threeD:'polished coherent 3D scene with physically plausible materials'
});
function compose({scene,topic='',index=0,style='cinematic'}={}){
 if(!scene||typeof scene!=='object')throw Error('Для AI-кадра нужна сцена раскадровки');
 const n=Number(index);
 if(!Number.isInteger(n)||n<0||n>11)throw Error('Недопустимый номер сцены');
 // The director's English shot is the most visual and distinct content.
 // Avoid stuffing all the Russian narration into a small image model prompt.
 const shot=compact(scene.shot,160);
 const detailed=compact(scene.prompt,160);
 const place=compact(scene.archiveQuery,85);
 const fallback=compact(topic,100);
 const primary=shot.length>=20?shot:detailed.length>=20?detailed:fallback;
 const actual=primary||'A human performing a clear action in a believable environment';
 const setting=place&& !actual.toLowerCase().includes(place.toLowerCase())?', setting: '+place:'';
 const look=styles[style]||styles.cinematic;
 // One scene, one action. Slightly different compositions help reduce
 // repetitive visuals. No automatic claims about depicted events.
 const composed=actual+setting+'. '+angles[n%angles.length]+'. '+look+'. One coherent frame, clear subject, realistic depth, no words, no lettering, no watermark, no collage.';
 return compact(composed,LIMIT).replace(/[,. ]+$/,'')+'.';
}
global.__studioScenePrompt=Object.freeze({compose,styles});
})(window);
