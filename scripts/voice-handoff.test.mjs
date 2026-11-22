import test from 'node:test';
import assert from 'node:assert/strict';
import {createVoiceHandoffRegistry,studioVoiceOriginAllowed,VOICE_HANDOFF_TTL_MS} from '../voice-handoff.mjs';

const make=()=>{let time=1000,number=0;
 const registry=createVoiceHandoffRegistry({clock:()=>time,
  random:()=>String(++number).padStart(64,'0'),maxTickets:2});
 return {registry,advance:n=>time+=n};
};
test('one-time ticket cannot be reused or reserved in parallel',()=>{
 const {registry}=make();
 const ticket=registry.issue('project-abcdef1234');
 assert.equal(ticket.expiresInSeconds,1800);
 const first=registry.reserve(ticket.token);
 assert.equal(first.projectId,'project-abcdef1234');
 assert.equal(registry.reserve(ticket.token),null);
 assert.equal(registry.finish(ticket.token),true);
 assert.equal(registry.reserve(ticket.token),null);
});
test('failed upload may release the ticket to retry, still one at a time',()=>{
 const {registry}=make();
 const ticket=registry.issue('project-abcdef1234');
 assert.equal(registry.reserve(ticket.token).projectId,'project-abcdef1234');
 assert.equal(registry.release(ticket.token),true);
 assert.equal(registry.reserve(ticket.token).projectId,'project-abcdef1234');
 assert.equal(registry.finish(ticket.token),true);
});
test('expired and revoked tickets cannot authorize audio',()=>{
 const {registry,advance}=make();
 const first=registry.issue('project-abcdef1234');
 advance(VOICE_HANDOFF_TTL_MS+1);
 assert.equal(registry.reserve(first.token),null);
 const second=registry.issue('project-abcdef1234');
 const third=registry.issue('project-abcdef1234');
 assert.equal(registry.reserve(second.token),null);
 assert.equal(registry.reserve(third.token).projectId,'project-abcdef1234');
});
test('bounded in-memory ticket slots and safe project names',()=>{
 const {registry}=make();
 registry.issue('project-abcdef1234');
 registry.issue('another-project-1234');
 assert.throws(()=>registry.issue('third-project-abc'),/Слишком много/);
 assert.throws(()=>registry.issue('../unsafe'),/Недопустимый/);
});
test('CORS allows only exact original Golosovaya or Studio domain',()=>{
 const studio='https://studio-ffmpeg-production.up.railway.app';
 assert.equal(studioVoiceOriginAllowed(studio,studio),true);
 assert.equal(studioVoiceOriginAllowed('https://golosovaya-studio.radiantplover16.chatgpt.site',studio),true);
 for(const origin of ['https://fake-golosovaya-studio.radiantplover16.chatgpt.site',
  'https://studio-ffmpeg-production.up.railway.app.evil.com','null','http://golosovaya-studio.radiantplover16.chatgpt.site']){
  assert.equal(studioVoiceOriginAllowed(origin,studio),false);
 }
});
