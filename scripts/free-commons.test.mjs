import test from 'node:test';
import assert from 'node:assert/strict';
import {
 selectCommonsMedia,searchCommons,resolveCommonsPhoto,downloadCommonsPhoto,
 validateImageBytes,commonsCredits
} from '../free-commons.mjs';

const metadata=(license)=>({
 LicenseShortName:{value:license},Artist:{value:'<b>Archive</b> photograph'},
 LicenseUrl:{value:'https://creativecommons.org/publicdomain/zero/1.0/'}
});
const file=(title,license='CC0 1.0',url='https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Railway_station.jpg/900px-Railway_station.jpg')=>({
 title,imageinfo:[{mime:'image/jpeg',width:1600,height:1200,thumburl:url,extmetadata:metadata(license)}]
});
test('only machine-readable public domain, CC0, CC BY JPEG/PNG pass; exclude sharealike',()=>{
 const res=selectCommonsMedia({query:{pages:[
  file('File:Railway_station.jpg'),
  file('File:Station_2.png','Public domain'),
  file('File:Commercial_credit.jpg','CC BY 4.0'),
  file('File:German_by_credit.jpg','CC BY 3.0 de'),
  file('File:Copyrighted.jpg','CC BY-SA 4.0'),
  file('File:Unknown.jpg','Unknown'),
  file('File:Evil.jpg','CC0 1.0','http://127.0.0.1/internal'),
  file('File:vector.svg','CC0 1.0')
 ]}});
 assert.equal(res.length,4);
 assert.equal(res[3].license,'CC BY 3.0 de');
 assert.equal(res[3].attributionRequired,true);
 assert.equal(res[2].license,'CC BY 4.0');
 assert.equal(res[2].attributionRequired,true);
 assert.equal(res[0].attributionRequired,false);
 assert.equal(res[0].license,'CC0 1.0');
 assert.match(res[0].pageUrl,/commons\.wikimedia\.org/);
 assert.equal(res[0].creator,'Archive photograph');
});
test('metadata search stays on allowed Wikimedia endpoint with bounded query',async()=>{
 let calls=0;
 const fetchImpl=async(url,init)=>{
  calls++;
  const target=new URL(url);
  assert.equal(target.host,'commons.wikimedia.org');
  assert.equal(target.searchParams.get('gsrnamespace'),'6');
  assert.equal(target.searchParams.get('iiprop'),'url|mime|size|extmetadata');
  assert.match(init.headers['User-Agent'],/GolosovayaStudio/);
  assert.equal(init.redirect,'error');
  return new Response(JSON.stringify({query:{pages:[file('File:Railway_station.jpg')]}}),{
   status:200,headers:{'content-type':'application/json'}
  });
 };
 const list=await searchCommons('Railway history unique test phrase',{fetchImpl});
 assert.equal(list.length,1);
 assert.equal(calls,1);
 assert.equal((await searchCommons('Railway history unique test phrase',{fetchImpl})).length,1);
 assert.equal(calls,1,'Repeated queries must be cached, not flood Wikimedia');
});
test('resolve exact media and reject copyrighted or hostile title',async()=>{
 const fetchImpl=async()=>new Response(JSON.stringify({query:{pages:[file('File:Railway_station.jpg')]}}),{status:200});
 assert.equal((await resolveCommonsPhoto('File:Railway_station.jpg',{fetchImpl})).license,'CC0 1.0');
 await assert.rejects(resolveCommonsPhoto('File:../../etc/passwd.jpg',{fetchImpl}),/Недопустимое/);
 await assert.rejects(resolveCommonsPhoto('https://upload.wikimedia.org/wikipedia/commons/a.jpg',{fetchImpl}),/Недопустимое/);
});
test('Wikimedia images must be real bounded JPEG/PNG and cannot trigger arbitrary network hosts',async()=>{
 const jpeg=Buffer.concat([Buffer.from([255,216,255,224]),Buffer.alloc(800,0)]);
 assert.equal(validateImageBytes(jpeg),'jpg');
 assert.throws(()=>validateImageBytes(Buffer.alloc(600,0)),/JPEG\/PNG/);
 const good={thumbUrl:'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Railway_station.jpg/900px-Railway_station.jpg'};
 const download=await downloadCommonsPhoto(good,{fetchImpl:async url=>{
  assert.ok(url.startsWith('https://upload.wikimedia.org/'));
  return new Response(jpeg,{status:200,headers:{'content-type':'image/jpeg'}});
 }});
 assert.equal(download.extension,'jpg');
 assert.equal(download.bytes.length,jpeg.length);
 await assert.rejects(downloadCommonsPhoto({thumbUrl:'https://127.0.0.1/private'},{fetchImpl:async()=>{throw Error('network called');}}),/Недопустимый/);
});
test('credits preserve provenance per scene while excluding user-uploaded clips',()=>{
 const credits=commonsCredits({'0-1':{source:'commons',sourceTitle:'File:Railway_station.jpg',sourcePage:'https://commons.wikimedia.org/wiki/File:Railway_station.jpg',license:'CC0 1.0',creator:'Archive'},'0-2':{source:'uploaded',format:'mp4'}});
 assert.equal(credits.length,1);
 assert.equal(credits[0].scene,'0-1');
 assert.equal(credits[0].license,'CC0 1.0');
});


test('search one extra page when first results contain no eligible reusable media',async()=>{
 let calls=0;
 const fetchImpl=async(url)=>{
  calls++;
  const query=new URL(url);
  const offset=query.searchParams.get('gsroffset');
  const json=offset?{query:{pages:[file('File:Attribution_only.jpg','CC BY 4.0')]}}:
   {continue:{gsroffset:25,continue:'-||'},query:{pages:[file('File:Share_alike_only.jpg','CC BY-SA 4.0')]}};
  return new Response(JSON.stringify(json),{status:200});
 };
 const items=await searchCommons('niche image pagination unique query 2026',{fetchImpl});
 assert.equal(calls,2);
 assert.equal(items.length,1);
 assert.equal(items[0].license,'CC BY 4.0');
});


test('Wikimedia 2026 thumbnail CDN is valid, but lookalike host, non-Wikimedia path and nonstandard port are rejected',async()=>{
 const thumb='https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5c/Gagarin_before_start.jpg/900px-Gagarin_before_start.jpg';
 const pages=[
  file('File:Gagarin_before_start.jpg','CC BY 4.0',thumb),
  file('File:Host_spoof.jpg','Public domain','https://thumb.wikimedia.org.evil.example/wikipedia/commons/thumb/a.jpg'),
  file('File:Port_attack.jpg','Public domain','https://thumb.wikimedia.org:8443/wikipedia/commons/thumb/a.jpg'),
  file('File:Other_path.jpg','Public domain','https://thumb.wikimedia.org/private/asset.jpg')
 ];
 const approved=selectCommonsMedia({query:{pages}});
 assert.deepEqual(approved.map(x=>x.title),['File:Gagarin_before_start.jpg']);
 let calls=0;
 const img=Buffer.concat([Buffer.from([255,216,255,224]),Buffer.alloc(820)]);
 const result=await downloadCommonsPhoto(approved[0],{fetchImpl:async(url)=>{
  calls++;assert.equal(new URL(url).hostname,'thumb.wikimedia.org');
  return new Response(img,{status:200});
 }});
 assert.equal(calls,1);
 assert.equal(result.extension,'jpg');
 await assert.rejects(downloadCommonsPhoto({thumbUrl:'https://thumb.wikimedia.org.attacker.invalid/wikipedia/commons/evil.jpg'},{fetchImpl:()=>{throw Error('SSRF called');}}),/Недопустимый/);
});
