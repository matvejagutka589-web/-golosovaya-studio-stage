// Generated AI motion is a reconstruction, not archival footage. The video
// must be a real independently verified portrait MP4; preserve the still
// source so the owner can safely revert if generated motion looks wrong.
export const WAN_MOTION_SOURCES=Object.freeze([
 'original-illustration','user-declared-ai-illustration'
]);
export function wanSourceGate(clip,{manualDeclaration=false}={}){
 if(!clip||clip.format==='mp4'||!['jpg','png'].includes(clip.format))
  throw Error('AI animation needs an original JPG/PNG, not an existing video');
 if(!WAN_MOTION_SOURCES.includes(clip.source)&&
    !(clip.source==='uploaded'&&manualDeclaration===true))
  throw Error('Archive and unknown photos cannot silently be converted into fake historical newsreel');
 return {source:clip.source,format:clip.format,requiresReconstructionLabel:true};
}
export function validateWanMotionMedia(media){
 if(!media||media.codec!=='h264'||media.width!==720||media.height!==1280||
   media.hasAudio!==false||
   !Number.isFinite(media.durationSeconds)||media.durationSeconds<2||
    media.durationSeconds>7||
   !Number.isFinite(media.fps)||media.fps<23||media.fps>31)
  throw Error('Require silent H.264 MP4, portrait 720x1280, 23–30 FPS, 2–7 seconds');
 return {width:720,height:1280,codec:'h264',durationSeconds:media.durationSeconds,
  fps:media.fps,originalAudioRemoved:true,aiReconstruction:true};
}
export function wanSourceMetadata(clip,{sourcePath,motionPath,seconds,engine='wan2.2-ti2v-5b'}={}){
 wanSourceGate(clip,{manualDeclaration:clip.source==='uploaded'});
 if(typeof sourcePath!=='string'||typeof motionPath!=='string'||
    !sourcePath.startsWith('/')||!motionPath.startsWith('/')||sourcePath===motionPath||
    !Number.isFinite(seconds)||seconds<2||seconds>7)
  throw Error('Invalid motion source data');
 return {
  ...clip,source:'wan-image-to-video',originSource:clip.source,
  originalImagePath:sourcePath,originalImageFormat:clip.format,
  path:motionPath,format:'mp4',seconds,
  isAiReconstruction:true,animationEngine:engine,
  sourceHistoricallyAuthenticVideo:false
 };
}
