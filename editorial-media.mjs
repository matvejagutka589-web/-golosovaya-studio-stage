// Editorial signals only: metadata cannot establish historical truth or beauty.
// A technically playable MP4 may still be unsuitable for a public video.
const ART_RE=/\b(diagram|drawing|schematic|blueprint|cutaway|vector|illustration|draft|chart|map|stamp|insignia)\b|схем|чертеж|рисун|эскиз|плакат|марка/i;
export function reviewClipSources(clips=[]){
 if(!Array.isArray(clips)||clips.length>30)throw Error('Expected up to 30 scene assets');
 const diagrams=[],duplicateScenes=[],originalArtScenes=[],wanMotionScenes=[];
 const titles=new Map();
 let archivalCount=0;
 for(let i=0;i<clips.length;i++){
  const clip=clips[i]||{};
  if(clip.source==='original-illustration')originalArtScenes.push(i+1);
  if(clip.source==='wan-image-to-video')wanMotionScenes.push(i+1);
  const archive=clip.source==='commons'||clip.source==='commons-video'||clip.source==='parallax'&&clip.originSource==='commons';
  if(!archive)continue;
  archivalCount++;
  const title=String(clip.sourceTitle||'').trim();
  if(ART_RE.test(title))diagrams.push(i+1);
  if(title){
   const canonical=title.toLowerCase().replace(/[\s_]+/g,' ');
   if(titles.has(canonical))duplicateScenes.push(i+1);
   else titles.set(canonical,i+1);
  }
 }
 const warnings=[];
 if(diagrams.some(n=>n<=3))
  warnings.push('В первых трёх сценах обнаружены схемы: для сильного старта нужны реальные лица или выразительные движения');
 if(originalArtScenes.length)
  warnings.push('Сцены '+originalArtScenes.join(', ')+': использованы оригинальные художественные иллюстрации — они не являются историческими фотодокументами');
 if(wanMotionScenes.length)
  warnings.push('AI-анимация Wan в сценах '+wanMotionScenes.join(', ')+': это нейросетевая реконструкция, не подлинная историческая кинохроника; проверь людей, движения и факты');
 if(clips.length>=4&&diagrams.length>=2)
  warnings.push('Сцены '+diagrams.join(', ')+': схемы или рисунки могут выглядеть статично; замени часть настоящими кадрами либо анимируй осознанно');
 if(duplicateScenes.length)
  warnings.push('Повторяются источники кадров в сценах '+duplicateScenes.join(', ')+': проверь разнообразие монтажа');
 if(clips.length>=6&&archivalCount>=4&&titles.size<=Math.floor(archivalCount/2))
  warnings.push('Слишком мало уникальных архивных фотографий для динамичного видеоряда');
 return {verifiedHistorically:false,verifiedAesthetically:false,
  archivalCount,originalArtCount:originalArtScenes.length,
  wanReconstructionCount:wanMotionScenes.length,wanReconstructionSceneNumbers:wanMotionScenes,
  originalArtSceneNumbers:originalArtScenes,diagramCount:diagrams.length,diagramSceneNumbers:diagrams,
  duplicateSceneNumbers:duplicateScenes,warnings};
}
