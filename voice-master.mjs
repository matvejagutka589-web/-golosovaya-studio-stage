// Non-generative, offline FFmpeg voice mastering.
// Keeps the original speech file intact and never changes narration speed.
// "balanced" uses restrained FFT denoising; "gentle" only corrects volume/rumble;
// "off" is a transparent pass-through except resampling and trimming.
export const VOICE_MASTER_MODES=Object.freeze(['balanced','gentle','off']);
export const DEFAULT_VOICE_MASTER_MODE='balanced';
export function voiceMasterMode(value){
 return VOICE_MASTER_MODES.includes(value)?value:DEFAULT_VOICE_MASTER_MODE;
}
export function buildVoiceMasterFilter({mode=DEFAULT_VOICE_MASTER_MODE,duration}){
 const selected=voiceMasterMode(mode);
 const seconds=Number(duration);
 if(!Number.isFinite(seconds)||seconds<.5||seconds>66)
  throw Error('Некорректная длительность аудиофрагмента');
 const chain=['aresample=48000'];
 if(selected!=='off'){
  // 75 Hz rumble removal: speech fundamentals remain largely intact.
  chain.push('highpass=f=75');
  if(selected==='balanced'){
   // Gentle stationary-noise reduction avoids metallic voice artifacts from
   // aggressive FFT filtering. Silence is not forcibly gated.
   chain.push('afftdn=nr=6:nf=-52');
  }
  // EBU R128 normalization, with a 2 dBTP ceiling. Dual-mono prevents
  // unexpectedly quiet normalization of single-channel narrations.
  chain.push('loudnorm=I=-16:TP=-2:LRA=9:dual_mono=true');
  chain.push('alimiter=limit=0.94:level=false');
  chain.push('aresample=48000');
 }
 // Preserve the exact project timing and remove any filter startup offset.
 chain.push('atrim=duration='+seconds.toFixed(3),'asetpts=PTS-STARTPTS');
 return chain.join(',');
}
export function voiceModeDescription(mode){
 switch(voiceMasterMode(mode)){
  case 'off':return 'Оригинальный звук';
  case 'gentle':return 'Выравнивание голоса без шумоподавления';
  default:return 'Мягкая очистка шума и выравнивание громкости';
 }
}
