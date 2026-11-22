// Lightweight, deterministic archive shot planning. The browser never calls AI
// services for this: queries come from editable storyboards or topic fallback.
(()=>{
'use strict';
const STOP=new Set('a an the and or with from into across near around over under by of at to on in for is are was were shot close up camera cinematic documentary view photograph photo image film russian russia soviet history historic historical archival archive scene frame people person someone something important key detail dramatic lighting motion perspective tracking opening closing low high angle time'.split(' '));
const normalize=value=>String(value??'').normalize('NFKC').replace(/[^\p{L}\p{N}\s-]/gu,' ').replace(/\s+/g,' ').trim().toLowerCase();
const words=value=>normalize(value).split(' ').filter(token=>token.length>=3&&!STOP.has(token));
function queryFor(scene,topic){
 const manual=String(scene?.archiveQuery||'').replace(/[\r\n\t]+/g,' ').replace(/\s+/g,' ').trim().slice(0,120);
 if(manual.length>=3&&words(manual).length>=1)return manual;
 // A topical search is safer than claiming that generic movie-shot words
 // describe authentic historical content.
 return String(topic||'').replace(/[\r\n\t]+/g,' ').replace(/\s+/g,' ').trim().slice(0,100);
}
function score(item,query,topic){
 const tokens=[...new Set([...words(query),...words(topic)])];
 const hay=normalize(item?.title?.replace(/^File:/i,'').replace(/\.[a-z0-9]{2,5}$/i,''));
 if(!tokens.length||!hay)return 0;
 const matched=tokens.filter(t=>hay.includes(t));
 const queryTokens=words(query);
 const mainMatched=queryTokens.filter(t=>hay.includes(t));
 const coverage=matched.length/Math.max(1,tokens.length);
 const base=matched.length*3 + mainMatched.length*4 + coverage*5;
 const preferred=/(histor|archiv|museum|collection|фото|архив)/i.test(hay)?0.5:0;
 return Number((base+preferred).toFixed(2));
}
function suggestForScenes({scenes=[],topic='',resultsByQuery={},existingTitles=[]}={}){
 const used=new Set(existingTitles.map(x=>String(x).toLowerCase()));
 const suggestions=[];
 for(const [index,scene] of scenes.entries()){
  const query=queryFor(scene,topic),pool=resultsByQuery[query]||[];
  let pick=null,best=-1;
  for(const item of pool){
   if(!item||used.has(String(item.title).toLowerCase())||!/^https:\/\/commons\.wikimedia\.org\//.test(item.pageUrl||''))continue;
   const ranking=score(item,query,topic);
   if(ranking>best){best=ranking;pick=item;}
  }
  // Without at least one meaningful search-token overlap, never label an
  // archive photo as a matching scene. Suggest manual verification instead.
  if(best<=0||!pick)suggestions.push({index,query,match:null,score:0});
  else{
   used.add(String(pick.title).toLowerCase());
   suggestions.push({index,query,match:pick,score:best});
  }
 }
 return suggestions;
}
window.__studioArchivePlan=Object.freeze({queryFor,score,suggestForScenes});
})();