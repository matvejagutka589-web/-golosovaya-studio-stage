import {CatalogRegistry} from '../vendor/gemini/director-src/catalog-registry.mjs';
import {AutomaticCinematicDirector} from '../vendor/gemini/director-src/storyboard-compiler.mjs';
import {compileEventPlan} from '../vendor/gemini/adapter/adapter.mjs';
import mapping from '../vendor/gemini/adapter/integration-map.json' with {type:'json'};
import catalogs from '../vendor/gemini/adapter/catalog-snapshot.json' with {type:'json'};
import environments from '../vendor/gemini/director-manifests/environments.manifest.json' with {type:'json'};
import humans from '../vendor/gemini/director-manifests/humans-v2.manifest.json' with {type:'json'};
import motions from '../vendor/gemini/director-manifests/motions.manifest.json' with {type:'json'};
import emotions from '../vendor/gemini/director-manifests/emotions.manifest.json' with {type:'json'};
import propManifest from '../vendor/gemini/director-manifests/props.manifest.json' with {type:'json'};
import interactions from '../vendor/gemini/director-manifests/interactions.manifest.json' with {type:'json'};

export const PILOT_SCRIPT='Человек поднял голову, посмотрел прямо в камеру, моргнул, произнёс несколько слов и поднял правую руку. Затем он повернул плечи и сделал шаг вперёд.';
export const SIX_SECOND_SCRIPT='Человек поднял голову, посмотрел прямо в камеру, моргнул и поднял правую руку. Затем повернул плечи и сделал шаг вперёд.';
const ease=(x,a,b)=>{x=Math.max(0,Math.min(1,(x-a)/(b-a)));return x*x*(3-2*x);};
export function sixSecondPilotAt(timeSec){
 const t=Math.max(0,Math.min(6,Number(timeSec)||0));
 const head=ease(t,.25,1.15),look=ease(t,.75,1.55),blinkIn=ease(t,1.55,1.72),blinkOut=1-ease(t,1.72,1.91),hand=ease(t,2.05,3.15)*(1-ease(t,3.65,4.15)),shoulders=ease(t,3.55,4.55),step=ease(t,4.35,5.8);
 return {timeSec:t,identity:'anton',environment:'cozy-apartment',headPitch:-.16*head,gazeCamera:look,blink:Math.min(blinkIn,blinkOut),rightHand:hand,shoulderYaw:.30*shoulders,walkDistance:.62*step,pose:step>0?'walk':'idle',props:[]};
}
const selections={'motions:act_idle_stand':'idle_neutral_breath','motions:act_speak_gesture':'speech_talk_open','motions:act_turn_look':'hh_look_around_scan','motions:act_walk_steady':'loco_walk_casual','emotions:emo_calm_focused':'neutral','environments:env_domestic_living':'cozy-apartment'};

function commandsFor(plan){
 const out=[];
 for(const scene of plan.scenes||[])for(const event of scene.events||[]){
  const command={sceneId:scene.sceneId,actorId:event.actorId,type:event.event,startSec:event.startSec,endSec:event.endSec,resourceId:event.resource?.selected||null};
  if(event.event==='raise_head')Object.assign(command,{channel:'head',pitch:-0.18});
  else if(event.event==='look_at')Object.assign(command,{channel:'gaze',target:'camera'});
  else if(event.event==='blink')Object.assign(command,{channel:'face',morph:'blink',peak:1});
  else if(event.event==='speak')Object.assign(command,{channel:'speech',requiresMeasuredAudio:true});
  else if(event.event==='raise_hand')Object.assign(command,{channel:'upper_body',side:'right',gesture:'raise_hand'});
  else if(event.event==='turn_shoulders')Object.assign(command,{channel:'upper_body',yaw:0.34});
  else if(event.event==='walk')Object.assign(command,{channel:'root_motion',distanceMeters:0.62,footLock:true});
  else command.blocked='unsupported_intent';
  out.push(command);
 }
 return out;
}

export async function compileHumanV2Storyboard(script,{durationSec=null,wordTimingsByScene={}}={}){
 const registry=new CatalogRegistry();for(const manifest of [environments,humans,motions,emotions,propManifest,interactions])registry.registerManifest(manifest,{source:'bundled-verified'});
 const director=new AutomaticCinematicDirector({registry});
 const storyboard=director.compile(String(script||''),{aspectRatio:'9:16',preset:'tiktok_vertical'});
 const plan=compileEventPlan(storyboard,mapping,catalogs,{choices:selections,wordTimingsByScene});
 const commands=commandsFor(plan),props=(plan.scenes||[]).flatMap(scene=>scene.props||[]);
 return {schemaVersion:'human-v2-gemini-pilot-1',storyboard,plan,commands,character:{characterId:'char_01',identity:'anton'},environment:'cozy-apartment',requestedDurationSec:durationSec,naturalDurationSec:storyboard.metadata?.durationSec||plan.sourceDurationSec,semantic:{expected:['raise_head','look_at','blink','speak','raise_hand','turn_shoulders','walk'],actual:commands.map(x=>x.type),props:props.map(x=>x.id)},renderReady:false,physicalQa:'NOT TESTED'};
}

export function samplePilotState(compiled,timeSec){const active=compiled.commands.filter(x=>timeSec>=x.startSec&&timeSec<=x.endSec);return {timeSec,identity:compiled.character.identity,environment:compiled.environment,active,hasUnexpectedProp:compiled.semantic.props.length>0};}
