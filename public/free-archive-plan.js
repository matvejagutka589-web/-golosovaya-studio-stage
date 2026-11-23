// Deterministic scene-to-archive matching. Search results are UNVERIFIED
// historical media: filename similarity is not proof of identity/authenticity.
// A person with the same surname must never silently pass a named-subject check.
(()=>{
'use strict';
const STOP=new Set(('a an the and or with from into across near around over under by of at to on in for is are was were '+
'shot close up camera cinematic documentary view photograph photo image film russian russia soviet history historic historical archival archive scene frame people person someone something important key detail dramatic lighting motion perspective tracking opening closing low high angle time original old version collection jpg jpeg png file '+
'и в во на по за это этот этой для его её их был была было есть как уже ещё когда который от но над под что кто из не '+
'кадр сцена кадры фото фотография фотографии архив архивный исторический история документальный кинематографический первый').split(/\s+/));
const ALIASES=[
 ['gagarin','gagarina','gagarine','гагарин','гагарина','гагариным'],
 ['yuri','yury','yuriy','yurij','iuri','юрий','юрии','юрием','юрия'],
 ['vostok','восток','востока','востоком'],
 ['stalin','сталина','сталин'],
 ['moscow','москва','москвы','москве'],
 ['ussr','ссср','sovietunion'],
 ['space','космос','космосе','космический'],
 ['funeral','похороны','похорон'],
 ['red','красная','красной','красный'],
 ['square','площадь','площади']
];
const alias=new Map(ALIASES.flatMap(group=>group.map(term=>[term,group[0]])));
const normalize=value=>String(value??'').normalize('NFKC').toLowerCase().replace(/ё/g,'е')
 .replace(/[^\p{L}\p{N}\s-]/gu,' ').replace(/\s+/g,' ').trim();
const words=value=>[...new Set(normalize(value).split(/[\s-]+/).filter(t=>t.length>=3&&!STOP.has(t)).map(t=>alias.get(t)||t))];
const contains=(text,token)=>words(text).includes(token);
function queryFor(scene,topic){
 const manual=String(scene?.archiveQuery||'').replace(/[\r\n\t]+/g,' ').replace(/\s+/g,' ').trim().slice(0,120);
 if(manual.length>=3&&words(manual).length)return manual;
 // For a clearly identified Yuri Gagarin story, use the English archive
 // name rather than a whole Russian sentence with unrelated verbs.
 const subject=words(topic);
 if(subject.includes('yuri')&&subject.includes('gagarin'))return 'Yuri Gagarin';
 return String(topic||'').replace(/[\r\n\t]+/g,' ').replace(/\s+/g,' ').trim().slice(0,100);
}
const BAD_GAGARINS=/\b(grigory|grigoriy|grigori|gregory|gregori|georgy|georgiy|fyodor|fedor|fedorovich|grigoriyevich|g g gagarin|s i gagarin|fedor|sokolov|rokotov|kreutzinger)\b|григор|федор|георги|князь|княгин/i;
const BAD_MEDIA=/\b(stamp|postal|coin|medal|postcard|meme|cartoon|sketch|painting|illustration|diagram|schematic|blueprint|insignia|puzzle|toy|replica|vector)\b|марка|монета|медаль|карикатура|схема|чертеж|рисунок|игрушка/i;
function evaluate(item,query,topic){
 const title=String(item?.title||'');
 if(!/^File:[^<>?#]{3,185}\.(?:jpe?g|png)$/i.test(title))
  return {matched:false,score:0,reason:'Нет подходящего файла JPEG/PNG'};
 // Validate the exact Commons host without relying on a browser URL global.
 // The same code is exercised inside isolated server-side JS tests.
 const archiveLink=String(item.pageUrl||'');
 if(!/^https:\/\/commons\.wikimedia\.org\/wiki\/File:[^/?#]{5,450}$/i.test(archiveLink))
  return {matched:false,score:0,reason:'Неподтверждённый URL архива'};
 const q=words(query),t=words(topic),h=words(title.replace(/^File:/i,'').replace(/\.[a-z0-9]+$/i,''));
 if(!q.length||!h.length)return {matched:false,score:0,reason:'Недостаточно признаков темы'};
 const hs=new Set(h),topicSet=new Set(t),matches=q.filter(x=>hs.has(x));
 // Require ALL terms for two- or three-word scene descriptions; for longer
 // descriptions allow one omission but never match on a single generic word.
 const need=q.length===1?1:q.length<=3?q.length:Math.max(2,Math.ceil(q.length*.7));
 if(matches.length<need)return {matched:false,score:0,reason:'Название не описывает выбранную сцену'};
 // A precise scene-specific query may intentionally describe a different
 // location or object than the general project topic. Do not reject it merely
 // because its terms differ; named-person identity checks still apply below.
 // Famous surnames can refer to other individuals (e.g. Grigory Gagarin).
 // A Yuri-Gagarin story permits spacecraft titles when the scene query names
 // Vostok, but NEVER permits an unrelated Gagarin or surname-only portrait.
 const subject=[...t,...q];
 const yuri=subject.includes('yuri')&&subject.includes('gagarin');
 if(yuri&&hs.has('gagarin')){
  if(BAD_GAGARINS.test(normalize(title)))
   return {matched:false,score:0,reason:'Это может быть другой человек с фамилией Гагарин'};
  if(!hs.has('yuri'))
   return {matched:false,score:0,reason:'У фотографии не подтверждено имя Юрия Гагарина'};
 }
 const subjectNamed=subject.includes('gagarin')&&subject.includes('yuri');
 if(subjectNamed&&hs.has('gagarin')&&BAD_GAGARINS.test(normalize(title)))
  return {matched:false,score:0,reason:'Найден другой носитель фамилии'};
 // Diagrams, stamps and drawings are not a substitute for historical
 // photographs. Only consider them when the editor explicitly requests one.
 const requestedDiagram=/\b(diagram|drawing|schematic|blueprint|illustration|cutaway|stamp|insignia|vector)\b|схема|чертеж|рисунок|марка/i.test(query);
 const isDiagram=/\b(diagram|drawing|schematic|blueprint|illustration|cutaway|stamp|insignia|vector)\b|схема|чертеж|рисунок|марка/i.test(normalize(title));
 if(isDiagram&&!requestedDiagram)
  return {matched:false,score:0,reason:'Техническая схема или иллюстрация вместо реальной фотографии'};
 const score=Number((8*matches.length+4*matches.length/q.length+
   1.5*t.filter(x=>hs.has(x)).length-(BAD_MEDIA.test(normalize(title))?7:0)).toFixed(2));
 return {matched:score>=9,score:Math.max(0,score),reason:BAD_MEDIA.test(normalize(title))?
  'Возможно рисунок или схема: проверь, что подходит для сцены':
  'Название совпадает с запросом, но содержимое фото нужно проверить вручную',
  matchedTokens:matches};
}
function score(item,query,topic){return evaluate(item,query,topic).score;}
function suggestForScenes({scenes=[],topic='',resultsByQuery={},existingTitles=[]}={}){
 const used=new Set(existingTitles.map(x=>String(x).toLowerCase()));
 const suggestions=[];
 for(const [index,scene] of scenes.entries()){
  const query=queryFor(scene,topic),pool=resultsByQuery[query]||[];
  let pick=null,best=-1,quality=null;
  for(const item of pool){
   if(!item||used.has(String(item.title).toLowerCase()))continue;
   const detail=evaluate(item,query,topic);
   if(!detail.matched)continue;
   if(detail.score>best){best=detail.score;pick=item;quality=detail;}
  }
  if(!pick)suggestions.push({index,query,match:null,score:0,accepted:false,reason:'Нет достаточно точного архивного совпадения'});
  else{
   used.add(String(pick.title).toLowerCase());
   suggestions.push({index,query,match:pick,score:best,accepted:false,
    reason:quality.reason,matchedTokens:quality.matchedTokens,requiresManualReview:true});
  }
 }
 return suggestions;
}
window.__studioArchivePlan=Object.freeze({queryFor,score,evaluate,suggestForScenes});
})();