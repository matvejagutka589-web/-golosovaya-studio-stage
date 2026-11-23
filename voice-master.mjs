// Non-generative, offline FFmpeg voice mastering.
// Keeps the original speech file intact and never changes narration speed.
// "balanced" uses restrained FFT denoising; "gentle" only corrects volume/rumble;
// "off" is a transparent pass-through except resampling and trimming.
export const VOICE_MASTER_MODES=Object.freeze(['balanced','gentle','off']);
export const DEFAULT_VOICE_MASTER_MODE='balanced';
export function voiceMasterMode(value){
 return VOICE_MASTER_MODES.includes(value)?value:DEFAULT_VOICE_MASTER_MODE;
}
export function buildVoiceMasterFilter({mode=DEFAULT_VOICE_MASTER_MODE,duration,tailSeconds=0}){
 const selected=voiceMasterMode(mode);
 const seconds=Number(duration),tail=Number(tailSeconds);
 if(!Number.isFinite(seconds)||seconds<.5||seconds>66)
  throw Error('Некорректная длительность аудиофрагмента');
 if(!Number.isFinite(tail)||tail<0||tail>.5)throw Error('Некорректная пауза в конце аудио');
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
  // Loudnorm can output an unspecified channel layout on FFmpeg 5.1, making
  // complex filtergraphs fail with "Cannot select channel layout". Force an
  // explicit stereo float output before atrim/amix.
  chain.push('aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo');
 }
 // A short silence after the final word prevents Android/TikTok players from
 // cutting off the last syllable. This does NOT alter the original voice file.
 if(tail>0.001)chain.push('apad=pad_dur='+tail.toFixed(3));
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
