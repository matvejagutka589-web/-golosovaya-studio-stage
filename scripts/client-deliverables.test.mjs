import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {
 createClientDeliverables,validateVideoBytes,validateVideoMedia,DeliveryError
} from '../client-deliverables.mjs';

const order='ord_'+'c'.repeat(24);
function mp4(){
 const bytes=Buffer.alloc(10500);
 bytes.writeUInt32BE(24,0);
 bytes.write('ftyp',4,'ascii');
 bytes.write('isom',8,'ascii');
 bytes.writeUInt32BE(0,12);
 bytes.write('isom',16,'ascii');
 bytes.write('mp41',20,'ascii');
 return bytes;
}
const good=()=>({
 width:720,height:1280,codec:'h264',
 hasAudio:true,durationSeconds:35.5,fps:30
});
async function service(t,overrides={}){
 const root=await mkdtemp(path.join(tmpdir(),'studio-delivery-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 const probe=async()=>({...good(),...overrides});
 return {root,service:await createClientDeliverables({root,probe})};
}
const publish=(svc,opts={})=>svc.publish({
 orderId:order,buffer:mp4(),expectedSeconds:35,
 preflight:async()=>{},onCommitted:async info=>({ok:true,...info}),
 ...opts
});
test('untrusted byte payload must have MP4 ftyp and strict memory cap',()=>{
 assert.equal(validateVideoBytes(mp4()),true);
 assert.throws(()=>validateVideoBytes(Buffer.alloc(6000)),{statusCode:415});
 assert.throws(()=>validateVideoBytes(Buffer.alloc(100)),{statusCode:413});
 assert.throws(()=>validateVideoBytes(Buffer.alloc(40*1024*1024+1)),{statusCode:413});
});
test('checked media must have vertical 720p H264/audio and appropriate duration',()=>{
 assert.deepEqual(validateVideoMedia(good(),35),good());
 for(const change of [
  {width:1080},{height:720},{codec:'vp9'},{hasAudio:false},
  {durationSeconds:80},{fps:10},{fps:120}
 ]){
  assert.throws(()=>validateVideoMedia({...good(),...change},35),DeliveryError);
 }
});
test('verified owner upload is an immutable private file with stable SHA-256',async t=>{
 const {service:svc,root}=await service(t);
 const bytes=mp4();
 const output=await publish(svc);
 assert.equal(output.orderId,order);
 assert.equal(output.bytes,bytes.length);
 assert.equal(output.sha256,createHash('sha256').update(bytes).digest('hex'));
 assert.equal(output.verified.codec,'h264');
 const found=await svc.verifiedFile({
  orderId:order,expectedHash:output.sha256,expectedBytes:bytes.length
 });
 assert.deepEqual(await readFile(found.file),bytes);
 assert.equal((await stat(found.file)).mode&0o077,0);
 assert.match(found.file,/customer-deliveries/);
 assert.equal(output.result.bytes,bytes.length);
 await assert.rejects(()=>svc.verifiedFile({orderId:'../secret'}),/Неверный ID/);
});
test('duplicate uploads never overwrite or alter previously delivered video',async t=>{
 const {service:svc}=await service(t);
 const done=await publish(svc);
 await assert.rejects(()=>publish(svc),{statusCode:409});
 const file=await svc.verifiedFile({
  orderId:order,expectedHash:done.sha256,expectedBytes:mp4().length
 });
 assert.deepEqual(await readFile(file.file),mp4());
});
test('preflight failure stops storage writes',async t=>{
 const {service:svc,root}=await service(t);
 await assert.rejects(()=>publish(svc,{preflight:async()=>{throw Error('Refund was issued');}}),/Refund/);
 const file=path.join(root,'customer-deliveries','golosovaya-'+order+'.mp4');
 await assert.rejects(()=>stat(file),{code:'ENOENT'});
});
test('failed ledger commit leaves no downloadable MP4 or temporary file',async t=>{
 const {service:svc,root}=await service(t);
 await assert.rejects(()=>publish(svc,{
  onCommitted:async()=>{throw Error('Payment disputed during file processing');}
 }),/Payment disputed/);
 const folder=path.join(root,'customer-deliveries');
 await assert.rejects(()=>stat(path.join(folder,'golosovaya-'+order+'.mp4')),{code:'ENOENT'});
 const {readdir}=await import('node:fs/promises');
 assert.deepEqual(await readdir(folder),[]);
});
test('simultaneous uploads are serialized for one order',async t=>{
 let release;
 const gate=new Promise(r=>{release=r;});
 const root=await mkdtemp(path.join(tmpdir(),'studio-delivery-race-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 const svc=await createClientDeliverables({root,probe:async()=>{await gate;return good();}});
 const first=publish(svc);
 await assert.rejects(()=>publish(svc),{statusCode:409});
 release();
 const result=await first;assert.equal(result.bytes,mp4().length);
});
test('no speculative client download without SHA match or file record',async t=>{
 const {service:svc}=await service(t);
 await assert.rejects(()=>svc.verifiedFile({
  orderId:order,expectedHash:'abc',expectedBytes:5000
 }),{statusCode:404});
 await assert.rejects(()=>svc.verifiedFile({
  orderId:order,expectedHash:'0'.repeat(64),expectedBytes:5000
 }),{statusCode:404});
 const delivered=await publish(svc);
 await assert.rejects(()=>svc.verifiedFile({
  orderId:order,expectedHash:'f'.repeat(64),expectedBytes:delivered.bytes
 }),{statusCode:409});
});
