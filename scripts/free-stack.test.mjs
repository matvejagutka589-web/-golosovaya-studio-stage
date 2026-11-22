import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {paidAIAllowed,freeStackCapabilities,normalizeNarration,offlineVoiceAvailable,synthesizeOfflineVoice} from '../free-stack.mjs';

test('legacy enabled Cloudflare toggles cannot authorize metered AI',()=>{
 const env={STUDIO_TEXT_GENERATION_ENABLED:'1',STUDIO_IMAGE_GENERATION_ENABLED:'1',
 STUDIO_VIDEO_GENERATION_ENABLED:'1',CLOUDFLARE_ACCOUNT_ID:'some-id',
 CLOUDFLARE_API_TOKEN:'should-never-be-used'};
 assert.equal(paidAIAllowed(env),false);
 assert.equal(paidAIAllowed({...env,STUDIO_ALLOW_METERED_AI:'0'}),false);
 assert.equal(paidAIAllowed({STUDIO_ALLOW_METERED_AI:'1'}),false);
 assert.equal(paidAIAllowed({STUDIO_FREE_ONLY:'1',STUDIO_ALLOW_METERED_AI:'1'}),false);
 assert.equal(paidAIAllowed({STUDIO_FREE_ONLY:'0',STUDIO_ALLOW_METERED_AI:'1'}),true);
 assert.equal(paidAIAllowed({STUDIO_FREE_ONLY:'0',STUDIO_ALLOW_METERED_AI:'0'}),false);
 const registry=freeStackCapabilities({whisper:true,render:true,env});
 assert.equal(registry.freeOnly,true);
 assert.equal(registry.providerApiKeysRequired,false);
 assert.equal(registry.engines.script.status,'not_installed');
 assert.equal(registry.engines.montage.status,'ready');
 assert.equal(registry.engines.captions.status,'ready');
});
test('narration is cleaned into a single safe Russian paragraph',()=>{
 const s=normalizeNarration('   История была совсем другой.\n\n<whisper>Это произошло однажды</whisper> — но кто рассказал правду?    ');
 assert.equal(s,'История была совсем другой. Это произошло однажды — но кто рассказал правду?');
 assert.throws(()=>normalizeNarration('короткий'),/40/);
 assert.throws(()=>normalizeNarration('а'.repeat(1401)),/1400/);
 assert.throws(()=>normalizeNarration('An English narration without Russian words should fail, as this is a Russian prototype.'),/русский/);
});
test('CPU-only Russian TTS returns actual WAV without external API calls', {skip:!offlineVoiceAvailable()}, async()=>{
 const folder=await mkdtemp(path.join(os.tmpdir(),'studio-free-voice-test-'));
 try{
  const output=path.join(folder,'demo.wav');
  const value=await synthesizeOfflineVoice({text:'За закрытыми дверями города раздался тихий звук. Люди ожидали ответа, но никто не решался говорить.',output});
  const wave=await readFile(output);
  assert.equal(wave.toString('ascii',0,4),'RIFF');
  assert.equal(wave.toString('ascii',8,12),'WAVE');
  assert.ok(wave.length>10000);
  assert.equal(value.engine,'espeak-ng');
  assert.equal(value.externalCalls,0);
 }finally{await rm(folder,{recursive:true,force:true});}
});
