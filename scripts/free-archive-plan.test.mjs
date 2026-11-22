import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const source=await readFile(new URL('../free-archive-plan.js',import.meta.url),'utf8');
function createPlanner(){
 const window={};
 runInNewContext(source,{window});
 return window.__studioArchivePlan;
}
const archive=(title)=>({
 title:'File:'+title,
 pageUrl:'https://commons.wikimedia.org/wiki/File:'+encodeURIComponent(title),
 thumbUrl:'https://upload.wikimedia.org/wikipedia/commons/0/01/'+encodeURIComponent(title),
 license:'CC0 1.0'
});
test('per-scene custom search terms override generic topic, with safe fallback',()=>{
 const p=createPlanner();
 assert.equal(p.queryFor({archiveQuery:'  Soviet railway station  '},'История СССР'),'Soviet railway station');
 assert.equal(p.queryFor({archiveQuery:''},'Похороны Сталина'),'Похороны Сталина');
 assert.equal(p.queryFor({archiveQuery:'a\nb'},'Soviet cities'),'Soviet cities');
});
test('irrelevant archive filenames cannot silently populate a historical scene',()=>{
 const p=createPlanner();
 const scenes=[{archiveQuery:'Soviet railway station'},{archiveQuery:'Red Square Moscow'}];
 const resultsByQuery={
  'Soviet railway station':[archive('wild-flowers.jpg'),archive('old-Soviet-railway-station.jpg')],
  'Red Square Moscow':[archive('fluffy-cats.jpg'),archive('Moscow-Red-Square.jpg')]
 };
 const result=p.suggestForScenes({scenes,topic:'historical documentary',resultsByQuery});
 assert.equal(result[0].match.title,'File:old-Soviet-railway-station.jpg');
 assert.equal(result[1].match.title,'File:Moscow-Red-Square.jpg');
 assert.ok(result[0].score>0);
});
test('avoid duplicate images across different scenes and preserve unmatched scenes',()=>{
 const p=createPlanner();
 const scenes=[{archiveQuery:'Soviet railway station'},{archiveQuery:'Soviet railway station'},{archiveQuery:'Soviet railway station'}];
 const query='Soviet railway station';
 const result=p.suggestForScenes({scenes,topic:query,resultsByQuery:{[query]:[
  archive('Soviet-railway-station-A.jpg'),archive('Soviet-railway-station-B.jpg')
 ]}});
 assert.equal(result.filter(x=>x.match).length,2);
 assert.equal(result.filter(x=>!x.match).length,1);
 assert.notEqual(result[0].match.title,result[1].match.title);
});
test('do not reselect previously imported Commons photos or hostile source links',()=>{
 const p=createPlanner();
 const photo=archive('Stalin-funeral.jpg');
 const alt=archive('Moscow-funeral.jpg');
 const evil={...archive('Stalin-archives.jpg'),pageUrl:'https://evil.test/?to=commons.wikimedia.org'};
 const q='Stalin funeral';
 const suggestions=p.suggestForScenes({
  topic:q,scenes:[{archiveQuery:q}],
  resultsByQuery:{[q]:[photo,evil,alt]},existingTitles:[photo.title]
 });
 assert.equal(suggestions[0].match,null);
});
