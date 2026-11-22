// Transparent, offline dialogue-aware music mix for FFmpeg 5.1+.
// Only an already-uploaded music file is used; no paid music generation.
export const DEFAULT_MUSIC_DUCKING='auto';
export function musicDuckingMode(value){
 return value==='off'?'off':'auto';
}
export function buildMusicMixFilter({musicIndex,duration,musicVolume=0.16,duckingMode=DEFAULT_MUSIC_DUCKING}){
 const index=Number(musicIndex),seconds=Number(duration),amount=Number(musicVolume);
 if(!Number.isInteger(index)||index<1||index>18)throw Error('Недопустимый номер музыкальной дорожки');
 if(!Number.isFinite(seconds)||seconds<.5||seconds>66)throw Error('Неверная длительность музыкального сведения');
 if(!Number.isFinite(amount)||amount<0||amount>.4)throw Error('Уровень музыки должен находиться между 0 и 40%');
 const ducking=musicDuckingMode(duckingMode);
 const output='aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo';
 const music='['+index+':a]aresample=48000,'+output+',volume='+Math.min(.35,amount).toFixed(3)
  +',atrim=duration='+seconds.toFixed(3)+',asetpts=PTS-STARTPTS'
  +',afade=t=out:st='+Math.max(0,seconds-.16).toFixed(3)+':d=0.15[musicBed];';
 const voice='[voice]'+output+(ducking==='auto'?',asplit=2[voiceMain][voiceKey];':'[voiceMain];');
 const key=ducking==='auto'
  ?'[musicBed][voiceKey]sidechaincompress=threshold=0.018:ratio=10:attack=15:release=350:detection=rms:level_sc=1:mix=1[duckedMusic];'
  :'[musicBed]anull[duckedMusic];';
 // Final limiter protects against the combined voice+music peaks.
 const mix='[voiceMain][duckedMusic]amix=inputs=2:duration=first:dropout_transition=0:normalize=0'
  +',alimiter=limit=0.94:level=false[aout]';
 return voice+music+key+mix;
}
