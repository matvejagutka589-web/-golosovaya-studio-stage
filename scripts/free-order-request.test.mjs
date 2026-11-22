import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {
 normalizeOrderDraft,buildClientRequest,formatRequestText,requestFileName,
 REQUEST_SCHEMA,SERVICES
} from '../free-start/order-request.mjs';

const voice={
 service:'voice',title:'История одного события',contact:'@client',
 brief:'Нужно озвучить короткий русский документальный ролик.',
 script:'Привет, это тест.',voice:'denis',durationSeconds:'30',sceneCount:'7',
 subtitles:false,music:false,consent:true
};
const vid={...voice,service:'edit',script:'',durationSeconds:'45',sceneCount:'8',subtitles:true,music:true};
const id='req_0123456789abcdef01234567';
test('valid WAV enquiry normalizes text and has no fake paid/received status',()=>{
 const draft=normalizeOrderDraft({...voice,script:'Привет,\n  это тест.'});
 assert.equal(draft.script,'Привет, это тест.');
 assert.equal(draft.durationSeconds,null);
 assert.equal(draft.sceneCount,null);
 const req=buildClientRequest(voice,{id,createdAt:'2026-11-22T12:00:00Z'});
 assert.equal(req.schema,REQUEST_SCHEMA);
 assert.equal(req.status,'NOT_SUBMITTED');
 assert.deepEqual(req.price,{state:'NOT_QUOTED',amount:null,currency:null});
 assert.equal(req.delivery.state,'NOT_STARTED');
 assert.equal(req.voice,'denis');
 assert.equal(Object.hasOwn(req,'paymentReference'),false);
 const str=formatRequestText(req);
 assert.match(str,/ручной отправки/);
 assert.match(str,/Стоимость не рассчитана/);
 assert.match(str,/Привет, это тест/);
 assert.equal(requestFileName(req),'golosovaya-'+id+'.json');
});
test('montage enquiry limits scope and hides unneeded voice text',()=>{
 const d=normalizeOrderDraft(vid);
 assert.equal(d.service,'edit');
 assert.equal(d.script,'');
 assert.equal(d.voice,null);
 assert.equal(d.durationSeconds,45);
 assert.equal(d.sceneCount,8);
 assert.equal(d.subtitles,true);
 assert.equal(d.music,true);
 const req=buildClientRequest(vid,{id,createdAt:'2026-11-22T12:00:00Z'});
 const txt=formatRequestText(req);
 assert.match(txt,/Количество кадров: 8/);
 assert.doesNotMatch(txt,/Текст озвучки:/);
});
test('full video request requires Russian script and valid duration',()=>{
 const d=normalizeOrderDraft({...vid,service:'full',script:'Нужно озвучить этот текст',voice:'dmitri'});
 assert.equal(d.voice,'dmitri');
 assert.equal(d.script,'Нужно озвучить этот текст');
 assert.throws(()=>normalizeOrderDraft({...vid,service:'full'}),/Добавь текст/);
 assert.throws(()=>normalizeOrderDraft({...vid,durationSeconds:90}),/длительность/);
 assert.throws(()=>normalizeOrderDraft({...vid,sceneCount:11}),/длительность/);
});
test('consent, contact, sensitive malformed values rejected',()=>{
 assert.throws(()=>normalizeOrderDraft({...voice,consent:false}),/подтвердить/);
 assert.throws(()=>normalizeOrderDraft({...voice,contact:''}),/связаться/);
 assert.throws(()=>normalizeOrderDraft({...voice,contact:'<script>alert(1)</script>'}),/контакте/);
 assert.throws(()=>normalizeOrderDraft({...voice,brief:'мало'}),/12 символах/);
 assert.throws(()=>normalizeOrderDraft({...voice,script:'я'.repeat(2501)}),/2500/);
 assert.throws(()=>normalizeOrderDraft({...voice,service:'unknown'}),/тип услуги/);
 assert.throws(()=>buildClientRequest(voice,{id:'weak-id',createdAt:'2026-11-22T12:00:00Z'}),/идентификатор/);
 assert.throws(()=>buildClientRequest(voice,{id,createdAt:'not-a-date'}),/дата/);
});
test('static order UI and share controls wired without server submission',async()=>{
 const html=await readFile(new URL('../free-start/order.html',import.meta.url),'utf8');
 const client=await readFile(new URL('../free-start/order-client.js',import.meta.url),'utf8');
 const index=await readFile(new URL('../free-start/index.html',import.meta.url),'utf8');
 const voiceHtml=await readFile(new URL('../free-start/voice.html',import.meta.url),'utf8');
 for(const elem of ['request-form','service','contact','brief','consent','share','copy','download-request','request-preview']){
  assert.ok(html.includes('id="'+elem+'"'),elem+' missing');
 }
 assert.match(client,/navigator\.share/);
 assert.match(client,/navigator\.clipboard/);
 assert.match(client,/buildClientRequest\(formData\(\)/);
 // Server submission is now an explicit, separate button after consent.
 assert.match(client,/fetch\('\/api\/orders'/);
 assert.match(client,/storageConsent:true/);
 assert.match(client,/\$\('submit-server'\)\.addEventListener\('click'/);
 assert.match(index,/href="\.\/order\.html"/);
 assert.match(voiceHtml,/href="\.\/order\.html"/);
 assert.ok(SERVICES.voice&&SERVICES.edit&&SERVICES.full);
});
