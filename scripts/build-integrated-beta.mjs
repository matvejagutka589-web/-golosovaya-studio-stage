// Assemble only reviewed renderer assets into the unchanged production application.
import {spawnSync} from 'node:child_process';
import {lstat,readdir,readFile,writeFile,mkdir,cp,rm,rename,realpath} from 'node:fs/promises';
import {join,resolve,relative,extname} from 'node:path';
import {createHash} from 'node:crypto';
import {withAssembledHumanSources} from './with-assembled-human-sources.mjs';
export const PREVIEW_SHA='f7a49f5d9409481d3f5d76ead2e47d552216ceb9';
export const roots=['video-editor','human-v2-assets','env-library','integrated-pilot'];
export const styles=['studio.css','workspace.css'];
export function rebaseStaticUrls(text){
 // Match root-relative static URLs, including the bare Ara base used in runtime options.
 return text.replace(/(^|["'\x60(=\s])\/(video-editor\/|human-v2-assets\/|env-library\/|integrated-pilot(?=\/|["'\x60])|studio\.css\b|workspace\.css\b)/gm,'$1/video-beta/$2');
}
export const araCatalogs=[["cast/catalog.json","characters"],["motion-v12/catalog.json","clips"],["environments-v13/catalog.json","environments"]];
function validateAraCatalog(path,key,catalog){
 if(!Array.isArray(catalog?.[key])||catalog[key].length===0)throw Error('Missing or empty Ara catalog: '+path);
}
export function validateArtifact(shell,ui,exporter,bundle){
 if(!shell.includes('ara-pilot-46-camera2')||!ui.includes('ARA CINE V46 · исправление камеры 2')||!exporter.includes('version:57,checkpointVersion')||!bundle.includes('outdoor-mesh-verified')||!bundle.includes('ara-pilot-v45-visual-comparison'))throw Error('Wrong or incomplete V46 camera2 artifact');
 if(!ui.includes('golosovaya-ara-pilot-')||!ui.includes('video-import')||!ui.includes('video-ready'))throw Error('Missing isolated draft or voice transfer');
}
export function fixtures(){
 let n=0;const ok=(x,l)=>{if(!x)throw Error(l);n++;};
 const x='fetch("/video-editor/ara-pilot/catalog.json");fetch("/api/tts");load("/human-v2-assets/a.glb");url(/env-library/a.jpg);href="/studio.css";const y="https://other.example/video-editor/a";';
 const y=rebaseStaticUrls(x);
 ok(y.includes('"/video-beta/video-editor/ara-pilot/catalog.json"'),'editor root');
 ok(y.includes('"/video-beta/human-v2-assets/a.glb"'),'models');
 ok(y.includes('(/video-beta/env-library/a.jpg)'),'environments');
 ok(y.includes('"/video-beta/studio.css"'),'css');
 ok(y.includes('"/api/tts"'),'API unchanged');
 ok(y.includes('"https://other.example/video-editor/a"'),'external URL unchanged');
 ok(rebaseStaticUrls(y)===y,'idempotent');
 const a=['ara-pilot-46-camera2','ARA CINE V46 · исправление камеры 2 golosovaya-ara-pilot- video-import video-ready','version:57,checkpointVersion','outdoor-mesh-verified ara-pilot-v45-visual-comparison'];
 validateArtifact(...a);n++;
 for(let i=0;i<a.length;i++){let rejected=false;try{validateArtifact(...a.map((v,j)=>j===i?'legacy':v));}catch{rejected=true;}ok(rejected,'wrong artifact rejected');}
 for(const [a,b] of [["fetch('/integrated-pilot/cast/catalog.json')","fetch('/video-beta/integrated-pilot/cast/catalog.json')"],["base=\"/integrated-pilot\"","base=\"/video-beta/integrated-pilot\""],["base='/integrated-pilot'","base='/video-beta/integrated-pilot'"],["fetch(`/integrated-pilot/motion-v12/catalog.json`)","fetch(`/video-beta/integrated-pilot/motion-v12/catalog.json`)"],["\"/integrated-pilot/environments-v13/catalog.json\"","\"/video-beta/integrated-pilot/environments-v13/catalog.json\""],["\"https://other.example/integrated-pilot/cast/catalog.json\"","\"https://other.example/integrated-pilot/cast/catalog.json\""],["\"/api/tts\"","\"/api/tts\""],["\"/video-beta/integrated-pilot/cast/catalog.json\"","\"/video-beta/integrated-pilot/cast/catalog.json\""],["\"/integrated-pilot-backup/catalog.json\"","\"/integrated-pilot-backup/catalog.json\""]]){ok(rebaseStaticUrls(a)===b,'Ara URL: '+a);ok(rebaseStaticUrls(b)===b,'Ara URL idempotence: '+b);}
 ok(roots.includes('integrated-pilot'),'Ara root packaged');
 for(const [p,k] of araCatalogs){validateAraCatalog(p,k,{[k]:[{}]});n++;let rejected=false;try{validateAraCatalog(p,k,{[k]:[]});}catch{rejected=true;}ok(rejected,'Empty Ara catalog rejected: '+p);}
 // Stage 1: solo vs duo cast selection fixtures (pure parsing/logic).
 const testRoles=[[/врач|доктор/iu,'the-doctor'],[/медсестр/iu,'the-nurse'],[/женщин|девушк/iu,'businesswoman'],[/мужчин|парен/iu,'athletic-man']];
 const ctrlScript='Антон стоит в офисе у окна. Он поворачивается к камере, поднимает правую руку и говорит: “Сегодня всё изменится”. Затем делает шаг вперёд. Камера плавно приближается к его лицу.';
 ok(!analyzeCastMode(ctrlScript,[],testRoles).hasSecond,'Stage 1: solo Anton does not add second actor');
 ok(!analyzeCastMode('Мужчина стоял в офисе. Он говорит: «Она придёт завтра».',[],testRoles).hasSecond,'Stage 1: quoted female pronoun does not add actor');
 const soloWoman=analyzeCastMode('Анна стоит в офисе. Она улыбнулась.',[],testRoles);
 ok(!soloWoman.hasSecond&&soloWoman.defaultActor==='businesswoman','Stage 1: solo woman default actor');
 ok(analyzeCastMode('Мужчина задумался. Женщина посмотрела на него и спросила: «Ты готов?»',[],testRoles).hasSecond,'Stage 1: duo dialogue keeps second actor');
 ok(analyzeCastMode('В больнице врач объяснял лечение медсестре. Он кивнул.',[],testRoles).hasSecond,'Stage 1: two distinct roles keep second actor');
 ok(analyzeCastMode('Антон и Сергей стоят в офисе.',[],testRoles).hasSecond,'Stage 1: named pair keeps second actor');
 // Stage 2: real environment object resolution fixtures (pure catalog/parsing).
 const sampleIndex={env_office:extractEnvObjects({surfaces:[{id:'office_window',name:'OfficeWindow',position:[0,1.7,-3.06],size:[3.2,1.7],materialId:'mat_glass_architectural'}],heroProps:[{propId:'prop_metal_office_desk',position:[0,0,-1.1]}],instancedProps:[]}),env_basement:extractEnvObjects({surfaces:[],heroProps:[],instancedProps:[]})};
 const nearWin=resolveSpatialTarget(spatialCue('Антон стоит в офисе у окна.'),'env_office',sampleIndex);
 ok(nearWin?.status==='resolved'&&nearWin.mode==='stand_near'&&nearWin.objectId==='office_window','Stage 2: stand near office_window resolved');
 const goWin=resolveSpatialTarget(spatialCue('Затем он подходит к окну.'),'env_office',sampleIndex);
 ok(goWin?.status==='resolved'&&goWin.mode==='approach'&&goWin.objectId==='office_window','Stage 2: approach window resolved');
 ok(resolveSpatialTarget(spatialCue('Антон стоит в подвале у окна.'),'env_basement',sampleIndex)?.status==='missing','Stage 2: missing window in basement');
 ok(resolveSpatialTarget(spatialCue('Антон стоит в офисе у камина.'),'env_office',sampleIndex)?.status==='missing','Stage 2: missing fireplace in office');
 ok(resolveSpatialTarget(spatialCue('Антон стоит в офисе у окна.'),'env_office',sampleIndex,{envManifests:{env_office:{surfaces:[],heroProps:[],instancedProps:[]}}})?.status==='missing','Stage 2: missing window when office manifest lacks it');
 ok(spatialCue('Она сказала: «Он стоял у окна».')===null&&spatialCue('Он не подходит к окну.')===null,'Stage 2: quoted and negated spatial cues ignored');
 // Stage 3: camera-world turn and arm-raise parsing/math fixtures (does not inspect visual rig).
 ok(Math.abs(pivotGoal(0,'camera',[0,0],[3,0])-Math.PI/2)<1e-6,'Stage 3: pivotGoal faces world camera +X');
 let prevYaw=null,maxYawStep=0;
 for(let i=0;i<=45;i++){
  const q=pivotSample(0,Math.PI,1.5*i/45,1.5);
  ok(Math.abs(q.angularSpeed)<=2.4001,'Stage 3: pivotSample bounded angular speed');
  if(prevYaw!==null)maxYawStep=Math.max(maxYawStep,Math.abs(q.yaw-prevYaw));
  prevYaw=q.yaw;
 }
 ok(maxYawStep<=2.4/30+.001,'Stage 3: no yaw jump between adjacent 30fps frames');
 ok(pivotSample(0,Math.PI,.4,.4).rateLimited,'Stage 3: short turn rate-limited instead of snapping');
 const rNormal=actionRepair('Он поднимает правую руку и говорит: “Сегодня всё изменится”.');
 ok(rNormal.raise==='right'&&rNormal.raiseHeight==='normal'&&rNormal.speech==='speak','Stage 3: normal right arm + curly-quote speech');
 const rOver=actionRepair('Он поднимает правую руку над головой.');
 ok(rOver.raise==='right'&&rOver.raiseHeight==='overhead','Stage 3: explicit overhead right arm');
 // Stage 4: calculated camera & composition fixtures (mathematical geometry only; not rendered frames).
 const bRoom={min:[-3.8,0,-3.2],max:[3.8,3,3.2]};
 const mkSubj=(x,z,yaw=0,hy=1.53)=>({head:[x,1.6,z],front:[Math.sin(yaw),0,Math.cos(yaw)],hip:[x,.94,z],foot:[x,.07,z],feet:[[x-.1,.07,z],[x+.1,.07,z]],crown:[x,1.74,z],chin:[x,1.48,z],chest:[x,1.16,z],hands:[[x+.28,1.08,z+.12],[x-.31,hy,z+.30]],anchor:[x,z]});
 const sPush=[mkSubj(-1.5,-1.71,0,1.08)];
 const pOk=planPushTrack([sPush,sPush,sPush,sPush,sPush],0,9/16,bRoom,[],[-1.5,1.55,.9]);
 ok(pOk?.mode==='continuous-push'&&pOk.travel>=.72,'Stage 4: continuous push planned in clear office');
 let prevP=null,prevF=null,maxPosStep=0,maxDirStep=0,fovSet=new Set();
 for(let i=0;i<=60;i++){
  const fr=samplePushTrack(pOk,sPush,i/60,9/16,bRoom,[]);
  ok(fr&&fr.accepted&&fr.extent<=.88,'Stage 4: push frame '+i+' valid');
  fovSet.add(fr.fov);
  const fDir=fr.target.map((v,k)=>v-fr.position[k]),fn=Math.hypot(...fDir),fNorm=fDir.map(v=>v/fn);
  if(prevP){
   maxPosStep=Math.max(maxPosStep,Math.hypot(...fr.position.map((v,k)=>v-prevP[k])));
   maxDirStep=Math.max(maxDirStep,Math.acos(Math.max(-1,Math.min(1,fNorm.reduce((s,v,k)=>s+v*prevF[k],0)))));
  }
  prevP=fr.position;prevF=fNorm;
 }
 ok(fovSet.size===1&&maxPosStep<.06&&maxDirStep<.03,'Stage 4: constant FOV and continuous push trajectory');
 const wallObs=[{min:[-3.8,0,-.65],max:[3.8,2.9,.35]}];
 ok(planPushTrack([sPush,sPush,sPush],0,9/16,bRoom,wallObs)===null,'Stage 4: blocked push rejected');
 const pCut=planMotivatedCut([sPush,sPush,sPush],0,9/16,bRoom,wallObs);
 ok(pCut?.mode==='motivated-cut'&&pCut.fallback===true&&pCut.cuts.length>=1,'Stage 4: impossible push falls back to motivated cut');
 const sEst=[mkSubj(-1.5,-2.36,-.45,1.08)];
 const est=planEstablishing(sEst,9/16,bRoom,[],[[0,.78,-1.1],[0,1.7,-3.06],[-3,1,-2.5]]);
 ok(est&&est.accepted&&est.bodyCoverage>=.62&&est.bodyCoverage<=1.32&&est.contextVisible>=2,'Stage 4: establishing shot shows office context and readable hero');
 const sRaise=[mkSubj(-1.5,-2.36,0,1.53)];
 const gPlan=planGestureShot([sEst,sRaise,sRaise,sRaise,sEst],0,9/16,bRoom,[],0);
 ok(gPlan&&gPlan.maxHandNDC<=.80,'Stage 4: gesture-safe shot keeps hand inside untouched critic limit');
 // Camera/Montage Step 1: formalized motives & 180-degree dialogue axis (calculated/pure math only; not WebGL).
 const dA=mkSubj(-1.3,.4,.45,1.08),dB=mkSubj(1.3,.4,-.45,1.08);
 const ax0=computeDialogueAxis([dA,dB],['athletic-man','businesswoman']);
 const ax1=computeDialogueAxis([dB,dA],['businesswoman','athletic-man'],ax0.normal);
 ok(ax0&&ax1&&Math.abs(ax0.normal[0]-ax1.normal[0])<1e-6&&Math.abs(ax0.normal[1]-ax1.normal[1])<1e-6,'Montage: canonical 180-deg axis invariant to cast swap');
 const st0=resolveDialogueAxisState(null,'env_office:athletic-man|businesswoman:0',[dA,dB],['athletic-man','businesswoman'],[0,1.5,2.6]);
 const st1=resolveDialogueAxisState(st0,'env_office:athletic-man|businesswoman:0',[dB,dA],['businesswoman','athletic-man'],[-1,1.5,-2.0]);
 ok(st0?.side===1&&st1?.side===1&&st1.locked===true,'Montage: axis side stays locked across linked group beats');
 ok(computeDialogueAxis([dA],['athletic-man'])===null,'Montage: single actor has no dialogue axis');
 const angA=axisPreferredAngle([dA,dB],0,st0),angB=axisPreferredAngle([dB,dA],0,st1);
 ok(Number.isFinite(angA)&&Number.isFinite(angB)&&Math.sign(angA)!==Math.sign(angB),'Montage: complementary reverse-shot angles on locked side');
 ok(classifyShotMotive('establish setting','hold','wide',0,false,true)==='establishing','Montage: establishing motive');
 ok(classifyShotMotive('follow locomotion','track','wide',0,false,false)==='action-track','Montage: action-track motive');
 ok(classifyShotMotive('show complete gesture','hold','medium',0,true,false)==='gesture-emphasis','Montage: gesture-emphasis motive');
 ok(classifyShotMotive('speaker coverage','hold','medium',0,false,true)==='dialogue-reverse','Montage: 2-actor dialogue-reverse motive');
 ok(classifyShotMotive('speaker coverage','hold','medium',0,false,false)!=='dialogue-reverse','Montage: solo speaker never labeled dialogue-reverse');
 ok(classifyShotMotive('listener after reply','hold','portrait',1,false,true)==='reaction','Montage: 2-actor listener reaction motive');
 ok(classifyShotMotive('explicit camera push','push','portrait',0,false,false)==='motivated-push','Montage: motivated-push motive');
 ok(classifyShotMotive('speaker coverage fallback','hold','medium',0,false,true)==='safe-fallback','Montage: safe-fallback motive');
 ok(planObjectReveal([dA],null,9/16,bRoom,[])===null,'Montage: missing object never creates object-reveal');
 const revWin={id:'office_window',kind:'window',center:[0,-3.06],y:1.7,normal:[0,1],width:3.2,halfDepth:0};
 const revOk=planObjectReveal([mkSubj(-1.5,-2.36,-.45,1.08)],revWin,9/16,bRoom,[]);
 ok(revOk&&revOk.accepted&&revOk.objectId==='office_window','Montage: object-reveal resolves when real object is loaded and clear');
// A full-width wall sits between the subject (z=-2.36) and the real window (z=-3.06). This fixture rejects every camera that would reveal the object through the wall.
 ok(planObjectReveal([mkSubj(-1.5,-2.36,-.45,1.08)],revWin,9/16,bRoom,[{min:[-3.8,0,-2.92],max:[3.8,3.0,-2.78]}])===null,'Montage: blocked object-reveal returns null');
 return n;
}
const exec=(cmd,args,cwd,env=process.env)=>{
 const r=spawnSync(cmd,args,{cwd,env,stdio:'inherit'});if(r.error||r.status!==0)throw Error(cmd+' failed: '+(r.error?.message||r.status));
};
const git=(args,cwd)=>{const r=spawnSync('git',args,{cwd,encoding:'utf8'});if(r.status!==0)throw Error('git '+args.join(' ')+' failed');return r.stdout.trim();};
const sha=b=>createHash('sha256').update(b).digest('hex');
async function walk(dir){
 const rootStat=await lstat(dir);if(!rootStat.isDirectory()||rootStat.isSymbolicLink())throw Error('Invalid asset directory: '+dir);
 const out=[];for(const name of (await readdir(dir)).sort()){
  const p=join(dir,name),s=await lstat(p);if(s.isSymbolicLink())throw Error('Symlink rejected: '+p);
  if(s.isDirectory())out.push(...await walk(p));else if(s.isFile())out.push(p);else throw Error('Unexpected asset: '+p);
 }return out;
}
async function exists(p){try{await lstat(p);return true;}catch(e){if(e.code==='ENOENT')return false;throw e;}}
// A Cloudflare checkout can have no usable .git metadata. Verify the original
// 1012 Git blob IDs and reconstruct the pinned tree directly from file bytes.
export async function verifyEmbeddedTree(preview,root){
 const expected='63895a72615fca7ecb2df1d65fb778da950ba9c2';
 const manifest=JSON.parse(await readFile(join(root,'scripts/v46-embedded-tree.json'),'utf8'));
 if(manifest.tree!==expected||manifest.files.length!==1012)throw Error('Incorrect embedded manifest');
 const trie=new Map(),seen=new Set();
 const gitHash=(kind,b)=>createHash('sha1').update(kind+' '+b.length+'\0').update(b).digest('hex');
 for(const e of manifest.files){
  const parts=e.path.split('/');
  if(parts.some(x=>!x||x==='.'||x==='..'||x.includes('\\')||x.includes('\0'))||seen.has(e.path)||!Number.isSafeInteger(e.bytes)||e.bytes<0||!/^[0-9a-f]{40}$/.test(e.sha))throw Error('Bad manifest entry '+e.path);
  seen.add(e.path);
  let dir=trie;
  for(const part of parts.slice(0,-1)){
   if(!dir.has(part))dir.set(part,new Map());
   dir=dir.get(part);if(!(dir instanceof Map))throw Error('Manifest path collision');
  }
  const name=parts.at(-1);
  if(dir.has(name))throw Error('Manifest path collision '+e.path);
  dir.set(name,e.sha);
 }
 function treeHash(dir){
  const rows=[...dir].map(([name,v])=>({name,tree:v instanceof Map,sha:v instanceof Map?treeHash(v):v}));
  rows.sort((a,b)=>Buffer.compare(Buffer.from(a.name+(a.tree?'/':'')),Buffer.from(b.name+(b.tree?'/':''))));
  return gitHash('tree',Buffer.concat(rows.flatMap(r=>[Buffer.from((r.tree?'40000':'100644')+' '+r.name+'\0'),Buffer.from(r.sha,'hex')])));
 }
 if(treeHash(trie)!==expected)throw Error('Manifest tree hash differs from reviewed V46');
 // Check every path, including parent directories, and reject unexpected sources.
 async function verify(dir,expectedDir){
  const stat=await lstat(dir);if(!stat.isDirectory()||stat.isSymbolicLink())throw Error('Invalid directory '+dir);
  const entries=await readdir(dir,{withFileTypes:true});
  for(const ent of entries){
   if(expectedDir.has(ent.name))continue;
   if(['node_modules','dist','.wrangler','.golosovaya-dev'].includes(ent.name)&&dir===preview&&ent.isDirectory()&&!ent.isSymbolicLink())continue;
   throw Error('Unexpected embedded path '+join(dir,ent.name));
  }
  for(const [name,v] of expectedDir){
   const p=join(dir,name);
   if(v instanceof Map){await verify(p,v);continue;}
   const s=await lstat(p);if(!s.isFile()||s.isSymbolicLink())throw Error('Invalid embedded file '+p);
   const bytes=await readFile(p);if(gitHash('blob',bytes)!==v)throw Error('Embedded V46 hash mismatch '+relative(preview,p));
  }
 }
 await verify(preview,trie);
 console.log('[V46] verified 1012 embedded source blobs and exact Git tree '+expected);
}

function replaceExact(s,a,b,label='patch'){
 if(s.split(a).length!==2)throw Error('V46 R1 '+label+' anchor mismatch: '+a.slice(0,140));
 return s.replace(a,b);
}

function analyzeCastMode(fullText,beats,roleRules){
 const plain=String(fullText||'').replace(/«[^»]*»|“[^”]*”|"[^"]*"/g,' ');
 const distinctRoles=new Set();
 for(const [rx,id] of roleRules){if(rx.test(plain))distinctRoles.add(id);}
 const male=/(?:^|[^а-яё])(?:он|мужчин[а-яё]*|парен[ьа-яё]*|бизнесмен[а-яё]*|школьник[а-яё]*|ученик[а-яё]*|спортсмен(?![к])[а-яё]*|старик[а-яё]*|антон[а-яё]*)(?![а-яё])/iu.test(plain);
 const female=/(?:^|[^а-яё])(?:она|женщин[а-яё]*|девушк[а-яё]*|сотрудниц[а-яё]*|медсестр[а-яё]*|школьниц[а-яё]*|стюардесс[а-яё]*|спортсменк[а-яё]*)(?![а-яё])/iu.test(plain);
 const multi=/(?:^|[^а-яё])(?:собеседник[а-яё]*|друг\s+друг[ауеом]?|вдво[её]м|оба|обе|они|им|ими|них|ними|двое|двух|напарник[а-яё]*|коллег[ауеиой][а-яё]*|незнаком(?:ец|ц[ауеом]|к[ауиой])|пожали\s+руки|пожал[аи]?\s+руку|встретил(?:ся|ась|ись)?\s+с|встретились|(?:с|к|за|перед|рядом\s+с|напротив)\s+(?:ним|ней|ними)|посмотрел[аи]?\s+на\s+(?:него|не[её])|взглянул[аи]?\s+на\s+(?:него|не[её])|(?:сказал|спросил|ответил|объяснил|передал|вручил|отдал|подош[её]л|подошла)[аи]?\s+(?:к\s+)?(?:ему|ей|нему|ней|у\s+него|у\s+не[её]))(?![а-яё])/iu.test(plain);
 const namedPair=/(?:^|[^а-яё])[А-ЯЁ][а-яё]{2,}\s+и\s+[А-ЯЁ][а-яё]{2,}(?![а-яё])/u.test(plain);
 const semanticMulti=Array.isArray(beats)&&beats.some(b=>{const sem=b?.source?.semantic||b?.semantic||{};return Boolean(sem.group||sem.pair||sem.dialogue==='reply');});
 const hasSecond=distinctRoles.size>=2||(male&&female)||multi||namedPair||semanticMulti;
 return {hasSecond,defaultActor:!hasSecond&&female&&!male?'businesswoman':'athletic-man'};
}

function spatialCue(text){
 const plain=String(text||'').replace(/«[^»]*»|“[^”]*”|"[^"]*"/g,m=>' '.repeat(m.length));
 const neg=/(?:^|[^а-яё])(?:не|хотел[аи]?|хочет|решил[аи]?|собирал(?:ся|ась|ись)?|собирается|может|должен|должна)\s+(?:[а-яё]+\s+){0,2}$/iu;
 const positive=rx=>{for(const m of plain.matchAll(rx)){const pre=plain.slice(Math.max(0,m.index-45),m.index);if(!neg.test(pre))return m;}return null;};
 const approachVerb='(?:направил(?:ся|ась|ись)|направля(?:ется|ются)|подош[её]л|подошла|подошли|подходит|подходят|пош[её]л|пошла|пошли|приблизил(?:ся|ась|ись)|приближа(?:ется|ются)|ид[её]т|идут|ш[её]л|шла|шли|шагнул[аи]?|шагает|шагают)';
 const targets=[
  ['window','окно',/(?:^|(?<=[^а-яё]))(?:у|рядом\s+с|возле|около|перед)\s+окн(?:а|ом|о|е)(?![а-яё])/giu,new RegExp('(?:^|(?<=[^а-яё]))'+approachVerb+'\\s+(?:[а-яё-]+\\s+){0,4}(?:к|до)\\s+окн(?:у|а)(?![а-яё])','giu')],
  ['door','дверь',/(?:^|(?<=[^а-яё]))(?:у|рядом\s+с|возле|около|перед)\s+двер(?:и|ью)(?![а-яё])/giu,new RegExp('(?:^|(?<=[^а-яё]))'+approachVerb+'\\s+(?:[а-яё-]+\\s+){0,4}(?:к|до)\\s+двер(?:и)(?![а-яё])','giu')],
  ['desk','стол',/(?:^|(?<=[^а-яё]))(?:у|рядом\s+с|возле|около|перед|за)\s+стол(?:а|ом)(?![а-яё])/giu,new RegExp('(?:^|(?<=[^а-яё]))'+approachVerb+'\\s+(?:[а-яё-]+\\s+){0,4}(?:к|до)\\s+стол(?:у|а)(?![а-яё])','giu')],
  ['bookshelf','шкаф',/(?:^|(?<=[^а-яё]))(?:у|рядом\s+с|возле|около|перед)\s+(?:шкаф(?:а|ом)|стеллаж(?:а|ом))(?![а-яё])/giu,new RegExp('(?:^|(?<=[^а-яё]))'+approachVerb+'\\s+(?:[а-яё-]+\\s+){0,4}(?:к|до)\\s+(?:шкаф(?:у|а)|стеллаж(?:у|а))(?![а-яё])','giu')],
  ['sofa','диван',/(?:^|(?<=[^а-яё]))(?:у|рядом\s+с|возле|около|перед)\s+диван(?:а|ом)(?![а-яё])/giu,new RegExp('(?:^|(?<=[^а-яё]))'+approachVerb+'\\s+(?:[а-яё-]+\\s+){0,4}(?:к|до)\\s+диван(?:у|а)(?![а-яё])','giu')],
  ['bed','кровать',/(?:^|(?<=[^а-яё]))(?:у|рядом\s+с|возле|около|перед)\s+кроват(?:и|ью)(?![а-яё])/giu,new RegExp('(?:^|(?<=[^а-яё]))'+approachVerb+'\\s+(?:[а-яё-]+\\s+){0,4}(?:к|до)\\s+кроват(?:и)(?![а-яё])','giu')],
  ['bench','скамейка',/(?:^|(?<=[^а-яё]))(?:у|рядом\s+с|возле|около|перед)\s+(?:скам(?:ейк[иой]|ь[иёй])|лавк(?:и|ой))(?![а-яё])/giu,new RegExp('(?:^|(?<=[^а-яё]))'+approachVerb+'\\s+(?:[а-яё-]+\\s+){0,4}(?:к|до)\\s+(?:скам(?:ейк[еи]|ь[еи])|лавк(?:е|и))(?![а-яё])','giu')],
  ['fireplace','камин',/(?:^|(?<=[^а-яё]))(?:у|рядом\s+с|возле|около|перед)\s+камин(?:а|ом)(?![а-яё])/giu,new RegExp('(?:^|(?<=[^а-яё]))'+approachVerb+'\\s+(?:[а-яё-]+\\s+){0,4}(?:к|до)\\s+камин(?:у|а)(?![а-яё])','giu')]
 ];
 const lookWin=positive(/(?:^|(?<=[^а-яё]))(?:смотр(?:ит|ят|ел[аи]?)|посмотрел[аи]?|гляд(?:ит|ят|ел[аи]?)|выгляд(?:ыва(?:ет|ют)|ывал[аи]?))\s+(?:в|на)\s+окн[оа](?![а-яё])/giu);
 for(const [kind,label,,approachRx] of targets){
  if(positive(approachRx))return {kind,mode:'approach',label,lookAtTarget:kind==='window'&&!!lookWin};
 }
 for(const [kind,label,nearRx] of targets){
  if(positive(nearRx))return {kind,mode:'stand_near',label,lookAtTarget:kind==='window'&&!!lookWin};
 }
 return null;
}

function extractEnvObjects(manifest){
 const out={};
 if(!manifest||typeof manifest!=='object')return out;
 const surfaces=Array.isArray(manifest.surfaces)?manifest.surfaces:[];
 const win=surfaces.find(s=>/(?:^|[_ .-])window(?:$|[_ .-])|window|окн/i.test((s.id||'')+' '+(s.name||''))||s.materialId==='mat_glass_architectural');
 if(win&&Array.isArray(win.position))out.window={id:win.id,name:win.name||win.id,position:win.position.slice(),size:Array.isArray(win.size)?win.size.slice():null,rotation:Array.isArray(win.rotation)?win.rotation.slice():[0,0,0],source:'surface'};
 const props=[...(Array.isArray(manifest.heroProps)?manifest.heroProps:[]),...(Array.isArray(manifest.instancedProps)?manifest.instancedProps.flatMap(p=>(p.instances||[]).map(i=>({...i,propId:p.propId}))):[])];
 const matchProp=(kind,rx)=>{if(out[kind])return;const hit=props.find(p=>rx.test(String(p.propId||'')));if(hit&&Array.isArray(hit.position))out[kind]={id:hit.propId,name:hit.propId,position:hit.position.slice(),size:null,rotation:Array.isArray(hit.rotation)?hit.rotation.slice():[0,0,0],source:'prop'};};
 matchProp('door',/(?:^|[_ .-])door(?:$|[_ .-])|двер/i);
 matchProp('desk',/desk|table/i);
 matchProp('bookshelf',/bookshelf|cabinet|shelves/i);
 matchProp('sofa',/sofa/i);
 matchProp('bed',/bed/i);
 matchProp('bench',/bench/i);
 matchProp('fireplace',/fireplace|камин/i);
 return out;
}

function resolveSpatialTarget(cue,environmentId,envObjectIndex,catalogs){
 if(!cue)return null;
 const override=catalogs?.envManifests?.[environmentId];
 const objects=override?extractEnvObjects(override):(envObjectIndex?.[environmentId]||{});
 const found=objects[cue.kind]||null;
 if(found)return {kind:cue.kind,mode:cue.mode,label:cue.label,status:'resolved',objectId:found.id,position:found.position.slice(),size:found.size?found.size.slice():null,lookAtTarget:!!cue.lookAtTarget};
 return {kind:cue.kind,mode:cue.mode,label:cue.label,status:'missing',objectId:null,reason:'object-not-in-environment',lookAtTarget:!!cue.lookAtTarget};
}

function patchDirector(s,envObjectIndex){
 const p=(a,b)=>{s=replaceExact(s,a,b,'director');};
 p(' function plan(text,duration,catalogs,director){', '\nconst ENV_OBJECT_INDEX='+JSON.stringify(envObjectIndex)+';\n'+actionRepair.toString()+'\n'+splitRepairClauses.toString()+'\n'+analyzeCastMode.toString()+'\n'+spatialCue.toString()+'\n'+extractEnvObjects.toString()+'\n'+resolveSpatialTarget.toString()+'\n function plan(text,duration,catalogs,director){');
 p('const protectedText=protectSpeech(text);','const protectedText=protectSpeech(splitRepairClauses(text));');
 p('const identities=new Map();let prev=null;','const castMode=analyzeCastMode(text,beats,roleRules);const identities=new Map();let prev=null;');
 p("let first=explicit||identities.get(actorKey)||(sem.dialogue==='reply'&&prev?.dialogue==='question'?prev.cast[1]:prev?.cast[0])||'athletic-man';\n   let second=explicitPartner||identities.get(partnerKey)||prev?.cast.find(id=>id!==first)||(first==='businesswoman'?'athletic-man':'businesswoman');\n   if(first===second)second=first==='businesswoman'?'athletic-man':'businesswoman';\n   if(!castSet.has(first)||!castSet.has(second))throw Error('Недоступный персонаж');\n   if(actorKey!==undefined)identities.set(actorKey,first);if(partnerKey!==undefined&&partnerKey!==actorKey)identities.set(partnerKey,second);",
   "let first=castMode.hasSecond?(explicit||identities.get(actorKey)||(sem.dialogue==='reply'&&prev?.dialogue==='question'?prev.cast[1]:prev?.cast[0])||'athletic-man'):(explicit||prev?.cast[0]||identities.get(actorKey)||castMode.defaultActor);\n   let second=null;\n   if(castMode.hasSecond){\n    second=explicitPartner||identities.get(partnerKey)||prev?.cast.find(id=>id!==first)||(first==='businesswoman'?'athletic-man':'businesswoman');\n    if(first===second)second=first==='businesswoman'?'athletic-man':'businesswoman';\n   }\n   if(!castSet.has(first)||(second!==null&&!castSet.has(second)))throw Error('Недоступный персонаж');\n   if(actorKey!==undefined)identities.set(actorKey,first);if(second!==null&&partnerKey!==undefined&&partnerKey!==actorKey)identities.set(partnerKey,second);");
 p("const pose=explicitMovement(t)||(['walk','run'].includes(fallbackPose)?'idle':fallbackPose),dialogue=sem.dialogue||null;let motion=actionClips[pose];",
   "const repair=actionRepair(t);const spatial=resolveSpatialTarget(spatialCue(t),environment,ENV_OBJECT_INDEX,catalogs);if(spatial&&spatial.status==='missing'&&!(spatial.kind==='door'&&environment==='env_apartment')){const envRu=envs.find(e=>e.id===environment)?.ruName||environment;warnings.push('В окружении «'+envRu+'» нет объекта «'+spatial.label+'»: использовано безопасное размещение.');}const pose=repair.turn?'turn':repair.raise?'gesture':repair.push?'idle':spatial?.mode==='approach'?'walk':explicitMovement(t)||(['walk','run'].includes(fallbackPose)?'idle':fallbackPose),dialogue=repair.speech||sem.dialogue||null;let motion=repair.turn?'quaternius_ual1_walk_loop':actionClips[pose];");
 p("const item={index,beat:b.beat,start:b.start,end:b.end,text:t,cast:[first,second],motions:[motion,partnerMotion],",
   "const item={repairTurn:repair.turn,repairRaise:repair.raise,repairRaiseHeight:repair.raiseHeight,repairPush:repair.push,repairForward:repair.forward,repairStep:repair.oneStep,spatialTarget:spatial,index,beat:b.beat,start:b.start,end:b.end,text:t,cast:second!==null?[first,second]:[first],motions:second!==null?[motion,partnerMotion]:[motion],");
 p('return {version:14,duration:source.duration,text,beats:result};',"if(result.some(b=>b.repairTurn==='camera')&&result[0])result[0].cameraTurnSetup=true;return {version:14,duration:source.duration,text,beats:result};");
 // A merged turn and another primary action would otherwise silently discard the latter.
 p("const repair=actionRepair(t);const spatial=", "const repair=actionRepair(t);if(repair.turn&&(repair.raise||repair.forward||repair.push||repair.speech))throw Error('V46: слишком мало времени для последовательного поворота и следующего действия. Увеличь длительность сцены.');const spatial=");
 return s;
}

function patchMovementContinuity(s){
 const old=String.raw` const movement=/побежал|бежал|убежал|погон|преслед/i.test(str)?'run':/\\bwalk\\b|(?:^|[^а-яё])(?:ш[её]л|шла|ид[её]т|пош[её]л|ходил|прогуливал)(?![а-яё])/i.test(str)?'walk':null;`;
 const next=String.raw` const movement=/побежал|бежал|убежал|погон|преслед/i.test(str)?'run':/\\bwalk\\b|(?:^|[^а-яё])(?:ш[её]л|шла|шли|ид[её]т|идут|пош[её]л|пошла|ходил|ходила|ходили|прогуливал|шага(?:ет|ют|л|ла|ли)|продолжа(?:ет|ют|л|ла|ли)\\s+идти|дела(?:ет|ют|л|ла|ли)\\s+(?:ещ[её]\\s+)?(?:несколько\\s+)?шаг(?:а|ов))(?![а-яё])/i.test(str)?'walk':null;`;
 return replaceExact(s,old,next,'continued walking verbs');
}

function resolveCameraWorld(T,camera,actorPos){
 if(!camera)return null;
 let x=NaN,z=NaN;
 if(typeof camera.getWorldPosition==='function'&&T?.Vector3){const v=camera.getWorldPosition(new T.Vector3());x=v.x;z=v.z;}
 else if(Array.isArray(camera)&&camera.length>=3){x=camera[0];z=camera[2];}
 else if(Array.isArray(camera)&&camera.length===2){x=camera[0];z=camera[1];}
 else if(typeof camera==='object'&&Number.isFinite(camera.x)&&Number.isFinite(camera.z)){x=camera.x;z=camera.z;}
 if(!Number.isFinite(x)||!Number.isFinite(z))return null;
 if(Array.isArray(actorPos)&&Math.hypot(x-actorPos[0],z-actorPos[1])<=.05)return null;
 return [x,z];
}

function patchDestination(s){
 const p=(a,b)=>{s=replaceExact(s,a,b,'destination');};
 p("export function destinationRoute(start,door,bounds,obstacles,speed,limit=4){",
   "export function windowIntent(beat){\n const t=String(beat?.text||'').replace(/«[^»]*»|“[^”]*”|\"[^\"]*\"/g,' ');\n if(beat?.spatialTarget?.mode==='approach'&&beat.spatialTarget.kind==='window')return true;\n return /(?:направил(?:ся|ась|ись)|направля(?:ется|ются)|подош[её]л|подошла|подошли|подходит|подходят|пош[её]л|пошла|пошли|приблизил(?:ся|ась|ись)|приближа(?:ется|ются)|ид[её]т|идут|ш[её]л|шла|шли|шагнул[аи]?|шагает|шагают)\s+(?:[а-яё-]+\s+){0,4}(?:к|до)\s+окн(?:у|а)/iu.test(t);\n}\nexport function targetIntent(beat){\n if(beat?.spatialTarget?.mode==='approach'&&beat.spatialTarget.kind)return beat.spatialTarget.kind;\n if(doorIntent(beat))return 'door';\n if(windowIntent(beat))return 'window';\n return null;\n}\nexport function destinationRoute(start,door,bounds,obstacles,speed,limit=4,kind='door'){");
 p("const zero={start:start.slice(),direction:[0,1],length:0,speed,blocked:true,source:'v40-door',destination:{kind:'door',status:'blocked',goal:null}};",
   "const targetKind=door?.kind||kind||'door';const zero={start:start.slice(),direction:[0,1],length:0,speed,blocked:true,source:'v40-'+targetKind,destination:{kind:targetKind,status:'blocked',objectId:door?.id||null,goal:null}};");
 p("const goals=[];\n for(const sign of [1,-1])for(const d of [.78,.98,1.18])for(const side of [0,.24,-.24]){\n  const p=door.center.map((v,i)=>v+sign*dir[i]*d+tangent[i]*side);\n  if(inside(p)&&clear(p,p))goals.push({p,penalty:Math.abs(side)*.5+(d-.78)*.6});\n }",
   "const halfDepth=Number.isFinite(door.halfDepth)?door.halfDepth:0;\n const wideTarget=Number.isFinite(door.width)&&door.width>1.0;\n const sideOffsets=wideTarget?[0]:[0,.24,-.24];\n if(wideTarget){const halfSpan=Math.min(1.55,Math.max(.25,door.width*.5-.1));for(let k=1;k*.25<=halfSpan+.01;k++)sideOffsets.push(k*.25,-k*.25);}\n const standoffs=wideTarget?[.55,.72,.90,1.10]:[.78,.98,1.18];\n const goals=[];\n for(const sign of [1,-1])for(const d of standoffs)for(const side of sideOffsets){\n  const p=door.center.map((v,i)=>v+sign*dir[i]*(halfDepth+d)+tangent[i]*side);\n  if(inside(p)&&clear(p,p))goals.push({p,penalty:Math.abs(side)*(wideTarget?.22:.5)+(d-standoffs[0])*.6+(sign===1?0:.45)});\n }\n goals.sort((a,b)=>a.penalty-b.penalty);if(goals.length>28)goals.length=28;");
 p("if(near)return {...zero,blocked:false,destination:{kind:'door',status:'already-near',goal:near.p},source:'v40-door-near'};",
   "if(near)return {...zero,blocked:false,destination:{kind:targetKind,status:'already-near',objectId:door.id||null,goal:near.p},source:'v40-'+targetKind+'-near'};");
 p("return {start:start.slice(),direction:pathAt(points,.001).direction,length:Math.min(len,limit),speed,blocked:false,points,source:'v40-door',destination:{kind:'door',status:'planned',goal:points.at(-1),fullLength:len}};",
   "return {start:start.slice(),direction:pathAt(points,.001).direction,length:Math.min(len,limit),speed,blocked:false,points,source:'v40-'+targetKind,destination:{kind:targetKind,status:'planned',objectId:door.id||null,goal:points.at(-1),fullLength:len}};");
 p("return {center:[p.x,p.z],normal:s.x<s.z?[1,0]:[0,1]};\n}",
   "return {id:found.name||'door',kind:'door',center:[p.x,p.z],normal:s.x<s.z?[1,0]:[0,1],width:Math.max(s.x,s.z),halfDepth:Math.min(s.x,s.z)*.5};\n}\nfunction roomInterior(env){\n const floor=env?.manifest?.surfaces?.find(s=>s.id===(env.manifest.indoor?'floor':'terrain'));\n if(floor&&Array.isArray(floor.position))return [floor.position[0],floor.position[2]];\n const slots=env?.manifest?.characterSlots||[];\n if(slots.length)return [slots.reduce((a,s)=>a+s.position[0],0)/slots.length,slots.reduce((a,s)=>a+s.position[2],0)/slots.length];\n return [0,0];\n}\nfunction describeObject(T,env,obj,kind){\n if(!obj||obj.visible===false)return null;\n obj.updateMatrixWorld?.(true);\n const box=new T.Box3().setFromObject(obj);\n if(box.isEmpty()||!box.min.toArray().concat(box.max.toArray()).every(Number.isFinite))return null;\n const p=box.getCenter(new T.Vector3()),s=box.getSize(new T.Vector3()),center=[p.x,p.z],interior=roomInterior(env);\n const alongX=s.x>=s.z;\n let normal=alongX?[0,1]:[1,0];\n const toRoom=[interior[0]-center[0],interior[1]-center[1]];\n if(normal[0]*toRoom[0]+normal[1]*toRoom[1]<0)normal=[-normal[0],-normal[1]];\n return {id:obj.name||kind,kind,center,y:p.y,normal,width:alongX?s.x:s.z,halfDepth:(alongX?s.z:s.x)*.5};\n}\nexport function actualWindow(T,env){\n if(!env?.group)return null;\n const glassIds=new Set((env.manifest?.surfaces||[]).filter(s=>s.materialId==='mat_glass_architectural').map(s=>s.id));\n let found=null;\n env.group.traverse(o=>{if(!found&&o.visible&&(glassIds.has(o.name)||/(?:^|[_ .-])window(?:$|[_ .-])|window|окн/i.test(o.name||'')))found=o;});\n return describeObject(T,env,found,'window');\n}\nexport function actualSceneTarget(T,env,kind){\n if(!kind||!env?.group)return null;\n if(kind==='window')return actualWindow(T,env);\n if(kind==='door')return actualDoor(T,env);\n const patterns={desk:/desk|table/i,bookshelf:/bookshelf|cabinet|shelves/i,sofa:/sofa/i,bed:/bed/i,bench:/bench/i,fireplace:/fireplace|камин/i};\n const rx=patterns[kind];if(!rx)return null;\n let found=null;\n env.group.traverse(o=>{if(!found&&o.visible&&o.name&&rx.test(o.name))found=o;});\n return describeObject(T,env,found,kind);\n}");
 return s;
}

function patchTravel(s){
 const p=(a,b)=>{s=replaceExact(s,a,b,'travel');};
 p("import {doorIntent,destinationRoute,actualDoor} from './destination-v40.mjs';","import {doorIntent,windowIntent,targetIntent,destinationRoute,actualDoor,actualWindow,actualSceneTarget} from './destination-v40.mjs';");
 p("import {chooseBakedRoute,pathAt} from './path-v24.mjs';","import {chooseBakedRoute,pathAt,routeClear} from './path-v24.mjs';\nexport "+resolveCameraWorld.toString()+"\nexport "+pivotGoal.toString()+"\nexport "+pivotSample.toString()+"\nexport "+stageSlots.toString());
 p("export function createAraTravel(T,actors,env,motions,beat=null){","export function createAraTravel(T,actors,env,motions,beat=null,options=null){");
 p("maxDistance=7,radius=.36){","maxDistance=7,radius=.36,angles=null){");
 p("for(const angle of [0,.35,-.35,.7,-.7,1.05,-1.05,1.57,-1.57,2.1,-2.1,Math.PI]){","for(const angle of angles||[0,.35,-.35,.7,-.7,1.05,-1.05,1.57,-1.57,2.1,-2.1,Math.PI]){");
 p("const b=new T.Box3().setFromObject(o);if(b.isEmpty()||b.max.y<ground.position[1]+.15||b.min.y>ground.position[1]+1.65||!b.min.toArray().concat(b.max.toArray()).every(Number.isFinite))continue;\n  obstacles.push({min:[b.min.x,b.min.z],max:[b.max.x,b.max.z]});",
   "const parts=[];if(o.name.startsWith('prop_'))o.traverse(m=>{if(m.isMesh){for(let q=m;q;q=q.parent){if(q.visible===false)return;if(q===o)break;}parts.push(m);}});if(!parts.length)parts.push(o);\n  for(const part of parts){const b=new T.Box3().setFromObject(part,true);if(b.isEmpty()||b.max.y<ground.position[1]+.15||b.min.y>ground.position[1]+1.65||!b.min.toArray().concat(b.max.toArray()).every(Number.isFinite))continue;obstacles.push({min:[b.min.x,b.min.z],max:[b.max.x,b.max.z]});}");
 p("const route=i===0&&speed>0&&doorIntent(beat)?destinationRoute(starts[i],actualDoor(T,env),bounds,blockers,speed,limit):chooseBakedRoute(baked.environments?.[env.environmentId]?.[i],starts[i],front,bounds,blockers,speed,limit)||planAraTravel(starts[i],front,bounds,blockers,speed,limit,.36);",
   "const turn=i===0&&beat?.repairTurn,destKind=i===0&&speed>0?targetIntent(beat):null;const camWorld=turn==='camera'?resolveCameraWorld(T,options?.cameraPosition??beat?.cameraPosition??null,starts[i]):null;const route=turn?{start:starts[i].slice(),direction:front.slice(),length:0,speed:0,blocked:false,turn,cameraWorld:camWorld,goal:pivotGoal(yaw,turn,starts[i],camWorld)+(root.rotation.y-yaw),source:camWorld?'v46-r2-camera-pivot':'v46-r1-step-pivot'}:destKind?destinationRoute(starts[i],actualSceneTarget(T,env,destKind),bounds,blockers,speed,limit,destKind):i===0&&speed>0&&beat?.repairForward?planAraTravel(starts[i],front,bounds,blockers,speed,beat.repairStep?.65:limit,.36,[0,.12,-.12,.24,-.24]):chooseBakedRoute(baked.environments?.[env.environmentId]?.[i],starts[i],front,bounds,blockers,speed,limit)||planAraTravel(starts[i],front,bounds,blockers,speed,limit,.36);");
 p("if(!route.speed)return null;","if(route.turn){const q=pivotSample(rest.yaw,route.goal,t,span);root.rotation.y=q.yaw;root.updateMatrixWorld(true);return {distance:0,weight:q.weight,position:route.start.slice(),clipTime:q.clipTime,velocity:0,angularSpeed:q.angularSpeed,rateLimited:q.rateLimited,targetYaw:route.goal-bindOffset,cameraWorld:route.cameraWorld||null,blocked:false,turn:route.turn,clip:motions[i],navigation:route.source,waypoints:1};}if(!route.speed)return null;");
 return s;
}

function patchActing(s){
 const p=(a,b)=>{s=replaceExact(s,a,b,'acting');};
 const old="(?:сказал[аи]?|спросил[аи]?|ответил[аи]?|прошептал[аи]?|произн[её]с(?:ла|ли)?|крикнул[аи]?|воскликнул[аи]?|заявил[аи]?)";
 const newer=old.slice(0,-1)+"|говорит|говорят|спрашивает|отвечает|шепчет|произносит|кричит|восклицает|заявляет)";
 if(s.split(old).length!==4)throw Error('V46 speech verb anchors changed');
 s=s.split(old).join(newer);
 p("(?:сказал[аи]?|спросил[аи]?|ответил[аи]?)\\s*,?\\s+(?:что|чтобы)","(?:сказал[аи]?|спросил[аи]?|ответил[аи]?|говорит|спрашивает|отвечает)\\s*,?\\s+(?:что|чтобы)");
 p("export function gestureAt(beat,at,span){","export function gestureAt(beat,at,span){");
 p("const text=String(beat?.text||''),events=rules.flatMap","const text=String(beat?.text||'').replace(/«[^»]*»|“[^”]*”|\"[^\"]*\"/g,m=>' '.repeat(m.length));if(beat?.repairRaise){const over=beat.repairRaiseHeight==='overhead'||/(?:над\\s+головой|выше\\s+головы)/iu.test(text);return {kind:'raise-'+beat.repairRaise+(over?'-overhead':''),local:at,span};}const events=rules.flatMap");
 p("if(w<.001)return null;","const isRaise=kind==='raise-right'||kind==='raise-left'||kind==='raise-right-overhead'||kind==='raise-left-overhead';\n if(isRaise){\n  const root=actor?.root,side=kind.startsWith('raise-left')?'Left':'Right',overhead=kind.endsWith('-overhead'),bone=n=>root?.getObjectByName?.(n);\n  const required=[side+'Arm',side+'ForeArm',side+'Hand','LeftArm','RightArm','Head'];\n  const missing=required.filter(n=>!bone(n)?.isBone);\n  if(missing.length)return {kind,side:side.toLowerCase(),height:overhead?'overhead':'normal',applied:false,status:'rig-missing',reason:'missing bones: '+missing.join(', '),missingBones:missing};\n  if(w<.001)return null;\n  const a=bone(side+'Arm'),b=bone(side+'ForeArm'),c=bone(side+'Hand'),l=bone('LeftArm'),r=bone('RightArm'),head=bone('Head');\n  root.updateMatrixWorld(true);\n  const p=n=>n.getWorldPosition(new T.Vector3()),up=new T.Vector3(0,1,0),left=p(l).sub(p(r));left.y=0;\n  if(left.lengthSq()<1e-8)return {kind,side:side.toLowerCase(),height:overhead?'overhead':'normal',applied:false,status:'rig-missing',reason:'body basis',missingBones:[]};\n  left.normalize();const forward=left.clone().cross(up).normalize(),out=left.clone().multiplyScalar(side==='Left'?1:-1);\n  const upperDesired=overhead?up.clone().multiplyScalar(.74).addScaledVector(forward,.40).addScaledVector(out,.34):up.clone().multiplyScalar(-.18).addScaledVector(forward,.78).addScaledVector(out,.50);\n  const foreDesired=overhead?up.clone().multiplyScalar(.94).addScaledVector(forward,.26).addScaledVector(out,-.10):up.clone().multiplyScalar(.80).addScaledVector(forward,.55).addScaledVector(out,-.15);\n  aim(T,a,p(b).sub(p(a)),upperDesired,w*(overhead?.93:.88));\n  aim(T,b,p(c).sub(p(b)),foreDesired,w*(overhead?.95:.92));\n  root.updateMatrixWorld(true);\n  const shPos=p(a),elPos=p(b),haPos=p(c),hdPos=p(head);\n  const uDir=elPos.clone().sub(shPos).normalize(),fDir=haPos.clone().sub(elPos).normalize();\n  const elbowAngleDeg=Math.acos(Math.max(-1,Math.min(1,uDir.dot(fDir))))*180/Math.PI;\n  return {kind,side:side.toLowerCase(),height:overhead?'overhead':'normal',applied:true,status:'applied',weight:w,elbowAngleDeg,handAboveHead:haPos.y-hdPos.y,handAboveShoulder:haPos.y-shPos.y};\n }\n if(w<.001)return null;");
 return s;
}

function trackSubjects(T,actors){
 return cameraSubjects(T,actors).map((a,i)=>({...a,anchor:[actors[i].root.position.x,actors[i].root.position.z]}));
}

function trackHit(a,b,box,pad=.06){
 let lo=0,hi=1;
 for(let i=0;i<3;i++){
  const d=b[i]-a[i],min=box.min[i]-pad,max=box.max[i]+pad;
  if(Math.abs(d)<1e-8){if(a[i]<min||a[i]>max)return false;}
  else{let u=(min-a[i])/d,v=(max-a[i])/d;if(u>v)[u,v]=[v,u];lo=Math.max(lo,u);hi=Math.min(hi,v);if(lo>hi)return false;}
 }
 return true;
}

function trackFrame(subjects,c,aspect,bounds,obstacles){
 const a=subjects[c.focus],anchor=a.anchor||[a.hip[0],a.hip[2]],base=c.fixed||anchor;
 const position=[base[0]+c.offset[0],c.height,base[1]+c.offset[1]],target=[anchor[0],c.targetY,anchor[1]];
 const sub=(x,y)=>x.map((v,i)=>v-y[i]),dot=(x,y)=>x.reduce((n,v,i)=>n+v*y[i],0),norm=x=>{const n=Math.hypot(...x);return n>1e-8?x.map(v=>v/n):[0,0,0]},cross=(x,y)=>[x[1]*y[2]-x[2]*y[1],x[2]*y[0]-x[0]*y[2],x[0]*y[1]-x[1]*y[0]];
 const forward=norm(sub(target,position)),right=norm(cross(forward,[0,1,0])),up=cross(right,forward),tan=Math.tan(c.fov*Math.PI/360);
 const crown=a.crown||[a.head[0],a.head[1]+.14,a.head[2]];
 const feet=a.feet||[a.foot],hands=a.hands||[],hip=a.hip;
 const points=[crown,a.head,hip,...feet,...hands,[hip[0]-.20,hip[1],hip[2]],[hip[0]+.20,hip[1],hip[2]]];
 let extent=0,top=-Infinity,bottom=Infinity;
 for(const p of points){
  const v=sub(p,position),depth=dot(v,forward);if(depth<=.15)return null;
  const x=dot(v,right)/(depth*tan*aspect),y=dot(v,up)/(depth*tan);
  extent=Math.max(extent,Math.abs(x),Math.abs(y));top=Math.max(top,y);bottom=Math.min(bottom,y);
 }
 if(!Number.isFinite(extent)||extent>.91||top-bottom<.66)return null;
 if(bounds&&position.some((v,i)=>v<bounds.min[i]+.18||v>bounds.max[i]-.18))return null;
 if(obstacles.some(o=>trackHit(position,position,o,.18)||[a.head,hip,...feet].some(p=>trackHit(position,p,o,.025))))return null;
 // Reject a partner standing in front of the active subject. Rear/side coverage is legitimate when walking away.
 const face=dot(norm([a.front[0],0,a.front[2]]),norm([position[0]-a.head[0],0,position[2]-a.head[2]]));
 const result={position,target,fov:c.fov,shot:'wide',requested:'wide',focus:c.focus,soloTravel:true,accepted:true,blocked:0,face,extent,distance:Math.hypot(...sub(position,target)),angle:c.angle};
 if(typeof frameCritique==='function'&&frameCritique(subjects,result,aspect,false).penalty>0)return null;
 return {...result,bodyCoverage:top-bottom};
}

function selectTrack(samples,focus,aspect,bounds,obstacles){
 if(!samples.length)return null;
 const subject=samples[Math.floor(samples.length/2)][focus],yaw=Math.atan2(subject.front[0],subject.front[2]);
 const mid=subject.anchor||[subject.hip[0],subject.hip[2]],targetY=(subject.head[1]+subject.foot[1])*.5+.07;
 let best=null,score=-Infinity;
 for(const fixed of [null,mid.slice()])for(const angle of [0,.45,-.45,.9,-.9,1.35,-1.35,1.8,-1.8,2.4,-2.4,Math.PI])
 for(const distance of [1.8,2.2,2.6,3.1,3.7,4.4])for(const fov of [42,48,54,60,68,76])for(const heightDelta of [.35,.65]){
  const c={focus,fixed,offset:[Math.sin(yaw+angle)*distance,Math.cos(yaw+angle)*distance],height:targetY+heightDelta,targetY,fov,angle};
  let sum=0,previous=null,valid=true;
  for(const sample of samples){
   const p=trackFrame(sample,c,aspect,bounds,obstacles);
   if(!p||previous&&obstacles.some(o=>trackHit(previous,p.position,o,.18))){valid=false;break;}
   previous=p.position;
   sum+=Math.abs(p.bodyCoverage-1.42)*-25+Math.max(-.4,p.face)*12-Math.abs(p.extent-.76)*9;
  }
  if(!valid)continue;
  const value=sum/samples.length-(fixed?2:0)-Math.abs(angle)*1.5-Math.abs(fov-54)*.12;
  if(value>score){score=value;best={...c,samples:samples.length,score};}
 }
 return best;
}

function planTrack(samples,focus,aspect,bounds,obstacles){
 const whole=selectTrack(samples.map(x=>x.subjects),focus,aspect,bounds,obstacles);
 if(whole)return [{start:samples[0].t,end:samples.at(-1).t,candidate:whole}];
 // At most three planned cuts; never let a per-frame change of lens become the normal camera strategy.
 for(const count of [2,3]){
  const parts=[];
  for(let i=0;i<count;i++){
   const from=Math.floor(i*(samples.length-1)/count),to=Math.floor((i+1)*(samples.length-1)/count);
   const part=samples.slice(from,to+1),candidate=selectTrack(part.map(x=>x.subjects),focus,aspect,bounds,obstacles);
   if(!candidate)break;
   parts.push({start:part[0].t,end:part.at(-1).t,candidate});
  }
  if(parts.length===count)return parts;
 }
 return null;
}

function smootherstep(u){
 const x=Math.max(0,Math.min(1,u));
 return x*x*x*(10-15*x+6*x*x);
}

function envContextPoints(T,env){
 const out=[];
 if(!env?.group||!T?.Box3)return out;
 env.group.updateMatrixWorld?.(true);
 for(const o of env.group.children){
  if(!o||o.visible===false)continue;
  const n=String(o.name||'');
  if(!n.startsWith('prop_')&&!/window|окн/i.test(n))continue;
  const b=new T.Box3().setFromObject(o);
  if(b.isEmpty())continue;
  const c=b.getCenter(new T.Vector3());
  if([c.x,c.y,c.z].every(Number.isFinite))out.push([c.x,c.y,c.z]);
  if(out.length>=16)break;
 }
 return out;
}

function establishingFrame(subjects,position,target,fov,aspect,bounds,obstacles,contextPoints=[]){
 const a=subjects[0];
 if(!a?.head||!a?.hip||!a?.foot)return null;
 if(bounds&&position.some((v,i)=>v<bounds.min[i]+.18||v>bounds.max[i]-.18))return null;
 if(obstacles.some(o=>trackHit(position,position,o,.18)||[a.head,a.hip].some(p=>trackHit(position,p,o,.025))))return null;
 const sub=(x,y)=>x.map((v,i)=>v-y[i]),dot=(x,y)=>x.reduce((n,v,i)=>n+v*y[i],0),norm=x=>{const n=Math.hypot(...x);return n>1e-8?x.map(v=>v/n):[0,0,0]},cross=(x,y)=>[x[1]*y[2]-x[2]*y[1],x[2]*y[0]-x[0]*y[2],x[0]*y[1]-x[1]*y[0]];
 const forward=norm(sub(target,position)),right=norm(cross(forward,[0,1,0])),up=cross(right,forward),tan=Math.tan(fov*Math.PI/360);
 const face=dot(norm([a.front[0],0,a.front[2]]),norm([position[0]-a.head[0],0,position[2]-a.head[2]]));
 if(face<.36)return null;
 const crown=a.crown||[a.head[0],a.head[1]+.14,a.head[2]];
 const pts=[crown,a.head,a.hip,a.foot,[a.hip[0]-.22,a.hip[1],a.hip[2]],[a.hip[0]+.22,a.hip[1],a.hip[2]]];
 let extent=0,top=-Infinity,bottom=Infinity;
 for(const p of pts){
  const v=sub(p,position),z=dot(v,forward);if(z<=.15)return null;
  const x=dot(v,right)/(z*tan*aspect),y=dot(v,up)/(z*tan);
  extent=Math.max(extent,Math.abs(x),Math.abs(y));top=Math.max(top,y);bottom=Math.min(bottom,y);
 }
 const bodyCoverage=top-bottom;
 if(!Number.isFinite(extent)||extent>.88||bodyCoverage<.62||bodyCoverage>1.32)return null;
 const result={position,target,fov,shot:'medium',requested:'wide',focus:0,accepted:true,blocked:0,face,extent,distance:Math.hypot(...sub(position,target)),bodyCoverage};
 if(typeof frameCritique==='function'&&frameCritique(subjects,result,aspect,false).penalty>0)return null;
 let contextVisible=0;
 for(const cp of contextPoints){
  const v=sub(cp,position),z=dot(v,forward);if(z<=.2)continue;
  const x=dot(v,right)/(z*tan*aspect),y=dot(v,up)/(z*tan);
  if(Math.abs(x)<=.95&&Math.abs(y)<=.95)contextVisible++;
 }
 return {...result,contextVisible};
}

function planEstablishing(subjects,aspect,bounds,obstacles,contextPoints=[],cameraTurnSetup=false){
 const a=subjects?.[0];if(!a?.head||!a?.hip)return null;
 const yaw=Math.atan2(a.front[0],a.front[2]);
 const rcx=bounds?(bounds.min[0]+bounds.max[0])*.5:a.hip[0],rcz=bounds?(bounds.min[2]+bounds.max[2])*.5:a.hip[2];
 let best=null,score=-Infinity;
 for(const mix of [0,.25,.42]){
  const target=[a.head[0]*(1-mix)+rcx*mix,(a.head[1]+a.hip[1])*.5-.08,a.head[2]*(1-mix)+rcz*mix];
  for(const angle of cameraTurnSetup?[-.72]:[0,.25,-.25,.5,-.5,.78,-.78,1.02,-1.02]){
   const d=[Math.sin(yaw+angle),Math.cos(yaw+angle)];
   for(const dist of [2.3,2.7,3.1,3.5,4.0])for(const fov of [54,60,66])for(const height of [1.48,1.64]){
    const pos=[target[0]+d[0]*dist,height,target[2]+d[1]*dist];
    const res=establishingFrame(subjects,pos,target,fov,aspect,bounds,obstacles,contextPoints);
    if(!res)continue;
    const val=res.contextVisible*15-Math.abs(res.bodyCoverage-.95)*24+res.face*16-Math.abs(angle)*6-Math.abs(fov-60)*.3-Math.abs(res.extent-.72)*8;
    if(val>score){score=val;best={...res,mix,angle,height,score};}
   }
  }
 }
 return best;
}

function gestureFrame(subjects,c,aspect,bounds,obstacles){
 const focus=Math.max(0,Math.min(subjects.length-1,c.focus||0)),a=subjects[focus];if(!a?.head)return null;
 const target=[a.head[0],a.head[1]+c.targetDy,a.head[2]];
 const position=[target[0]+c.offset[0],target[1]+.22,target[2]+c.offset[1]];
 if(bounds&&position.some((v,i)=>v<bounds.min[i]+.18||v>bounds.max[i]-.18))return null;
 if(obstacles.some(o=>trackHit(position,position,o,.18)||trackHit(position,a.head,o,.025)))return null;
 const sub=(x,y)=>x.map((v,i)=>v-y[i]),dot=(x,y)=>x.reduce((n,v,i)=>n+v*y[i],0),norm=x=>{const n=Math.hypot(...x);return n>1e-8?x.map(v=>v/n):[0,0,0]},cross=(x,y)=>[x[1]*y[2]-x[2]*y[1],x[2]*y[0]-x[0]*y[2],x[0]*y[1]-x[1]*y[0]];
 const forward=norm(sub(target,position)),right=norm(cross(forward,[0,1,0])),up=cross(right,forward),tan=Math.tan(c.fov*Math.PI/360);
 const face=dot(norm([a.front[0],0,a.front[2]]),norm([position[0]-a.head[0],0,position[2]-a.head[2]]));
 if(face<.40)return null;
 const project=p=>{const v=sub(p,position),z=dot(v,forward);return z>.15?{x:dot(v,right)/(z*tan*aspect),y:dot(v,up)/(z*tan),z}:null;};
 let maxHandNDC=0,maxFaceNDC=0;
 const crown=a.crown||[a.head[0],a.head[1]+.14,a.head[2]],chin=a.chin||[a.head[0],a.head[1]-.12,a.head[2]];
 for(const p of [crown,a.head,chin]){const pr=project(p);if(!pr)return null;maxFaceNDC=Math.max(maxFaceNDC,Math.abs(pr.x),Math.abs(pr.y));}
 for(const p of (a.hands||[])){const pr=project(p);if(!pr)return null;maxHandNDC=Math.max(maxHandNDC,Math.abs(pr.x),Math.abs(pr.y));}
 if(maxFaceNDC>.88||maxHandNDC>.90)return null;
 const result={position,target,fov:c.fov,shot:'medium',requested:'medium',focus,accepted:true,blocked:0,face,extent:Math.max(maxFaceNDC,maxHandNDC),distance:Math.hypot(...sub(position,target)),maxHandNDC,maxFaceNDC};
 if(typeof frameCritique==='function'&&frameCritique(subjects,result,aspect,true).penalty>0)return null;
 return result;
}

function planGestureShot(samples,focus,aspect,bounds,obstacles,preferredAngle=0){
 if(!samples.length)return null;
 const fIdx=Math.max(0,Math.min(samples[0].length-1,focus||0));
 const mid=samples[Math.floor(samples.length/2)][fIdx];if(!mid?.front)return null;
 const yaw=Math.atan2(mid.front[0],mid.front[2]);
 let best=null,score=-Infinity;
 for(const angle of [0,.25,-.25,.5,-.5,.78,-.78]){
  const d=[Math.sin(yaw+angle),Math.cos(yaw+angle)];
  for(const dist of [1.75,2.05,2.35,2.65,2.95])for(const fov of [46,52,58])for(const targetDy of [-.26,-.14]){
   const c={focus:fIdx,offset:[d[0]*dist,d[1]*dist],fov,targetDy,angle,dist};
   let valid=true,maxHand=0,maxFace=0,faceSum=0;
   for(const sample of samples){
    const fr=gestureFrame(sample,c,aspect,bounds,obstacles);
    if(!fr){valid=false;break;}
    maxHand=Math.max(maxHand,fr.maxHandNDC);maxFace=Math.max(maxFace,fr.maxFaceNDC);faceSum+=fr.face;
   }
   if(!valid)continue;
   const marginPen=Math.max(0,maxHand-.76)*220+Math.max(0,maxFace-.78)*150;
   const val=1000-marginPen-Math.abs(maxHand-.68)*25+(faceSum/samples.length)*14-Math.abs(angle-preferredAngle)*8-Math.abs(fov-50)*.4-dist*1.5;
   if(val>score){score=val;best={...c,maxHandNDC:maxHand,maxFaceNDC:maxFace,samples:samples.length,score};}
  }
 }
 return best;
}

function pushFrame(subjects,position,target,fov,aspect,bounds,obstacles,focus=0,shotKind='portrait'){
 const fIdx=Math.max(0,Math.min(subjects.length-1,focus||0)),a=subjects[fIdx];if(!a?.head)return null;
 if(bounds&&position.some((v,i)=>v<bounds.min[i]+.18||v>bounds.max[i]-.18))return null;
 const crown=a.crown||[a.head[0],a.head[1]+.14,a.head[2]],chin=a.chin||[a.head[0],a.head[1]-.12,a.head[2]];
 if(obstacles.some(o=>trackHit(position,position,o,.18)||[a.head,crown,chin].some(p=>trackHit(position,p,o,.025))))return null;
 const sub=(x,y)=>x.map((v,i)=>v-y[i]),dot=(x,y)=>x.reduce((n,v,i)=>n+v*y[i],0),norm=x=>{const n=Math.hypot(...x);return n>1e-8?x.map(v=>v/n):[0,0,0]},cross=(x,y)=>[x[1]*y[2]-x[2]*y[1],x[2]*y[0]-x[0]*y[2],x[0]*y[1]-x[1]*y[0]];
 const forward=norm(sub(target,position)),right=norm(cross(forward,[0,1,0])),up=cross(right,forward),tan=Math.tan(fov*Math.PI/360);
 const face=dot(norm([a.front[0],0,a.front[2]]),norm([position[0]-a.head[0],0,position[2]-a.head[2]]));
 if(face<.45)return null;
 const pts=[crown,a.head,chin,[a.head[0]-.14,a.head[1],a.head[2]],[a.head[0]+.14,a.head[1],a.head[2]]];
 let extent=0;
 for(const p of pts){
  const v=sub(p,position),z=dot(v,forward);if(z<=.25)return null;
  const x=dot(v,right)/(z*tan*aspect),y=dot(v,up)/(z*tan);
  extent=Math.max(extent,Math.abs(x),Math.abs(y));
 }
 const vCr=sub(crown,position),vCh=sub(chin,position),zCr=dot(vCr,forward),zCh=dot(vCh,forward);
 const headSpan=Math.abs(dot(vCr,up)/(zCr*tan)-dot(vCh,up)/(zCh*tan));
 if(!Number.isFinite(extent)||extent>.88)return null;
 const result={position,target,fov,shot:shotKind,requested:'portrait',focus:fIdx,accepted:true,blocked:0,face,extent,distance:Math.hypot(...sub(position,target)),headSpan};
 if(typeof frameCritique==='function'&&frameCritique(subjects,result,aspect,false).penalty>0)return null;
 return result;
}

function planPushTrack(samples,focus,aspect,bounds,obstacles,prevCamPos=null){
 if(!samples.length)return null;
 const fIdx=Math.max(0,Math.min(samples[0].length-1,focus||0));
 const mid=samples[Math.floor(samples.length/2)][fIdx];if(!mid?.head||!mid?.front)return null;
 const yaw=Math.atan2(mid.front[0],mid.front[2]);
 let prefAngle=0;
 if(Array.isArray(prevCamPos)&&prevCamPos.length>=3){
  const dx=prevCamPos[0]-mid.head[0],dz=prevCamPos[2]-mid.head[2];
  if(Math.hypot(dx,dz)>.2){const d=Math.atan2(dx,dz)-yaw;prefAngle=Math.max(-.85,Math.min(.85,Math.atan2(Math.sin(d),Math.cos(d))));}
 }
 const angles=[...new Set([Math.round(prefAngle*100)/100,0,.22,-.22,.45,-.45,.72,-.72])];
 let best=null,score=-Infinity;
 for(const angle of angles){
  const d=[Math.sin(yaw+angle),Math.cos(yaw+angle)];
  for(const fov of [42,46,50])for(const dStart of [2.35,2.05,1.80])for(const dEnd of [.92,1.05,1.18]){
   if(dStart-dEnd<.72)continue;
   const anchor=mid.head.slice();
   const startTarget=[anchor[0],anchor[1]-.30,anchor[2]],endTarget=[anchor[0],anchor[1]-.09,anchor[2]];
   const startPos=[anchor[0]+d[0]*dStart,anchor[1]-.04,anchor[2]+d[1]*dStart];
   const endPos=[anchor[0]+d[0]*dEnd,anchor[1]+.04,anchor[2]+d[1]*dEnd];
   let ok=true,prevP=null,faceSum=0,endSpan=0,startSpan=0;
   for(let k=0;k<=24;k++){
    const u=k/24,s=smootherstep(u),subjs=samples[Math.min(samples.length-1,Math.round(u*(samples.length-1)))];
    const pos=startPos.map((v,i)=>v+(endPos[i]-v)*s),tgt=startTarget.map((v,i)=>v+(endTarget[i]-v)*s);
    const fr=pushFrame(subjs,pos,tgt,fov,aspect,bounds,obstacles,fIdx,'portrait');
    if(!fr||(prevP&&obstacles.some(o=>trackHit(prevP,pos,o,.16)))){ok=false;break;}
    prevP=pos;faceSum+=fr.face;if(k===0)startSpan=fr.headSpan;if(k===24)endSpan=fr.headSpan;
   }
   if(!ok||endSpan<.34||endSpan>.78)continue;
   const val=(dStart-dEnd)*14+(faceSum/25)*12-Math.abs(angle-prefAngle)*8-Math.abs(fov-44)*.3-Math.abs(endSpan-.52)*15;
   if(val>score){score=val;best={mode:'continuous-push',focus:fIdx,angle,fov,dStart,dEnd,travel:dStart-dEnd,startPos,endPos,startTarget,endTarget,startSpan,endSpan,samples:25,score};}
  }
 }
 return best;
}

function samplePushTrack(plan,subjects,u,aspect,bounds,obstacles){
 if(!plan||plan.mode!=='continuous-push')return null;
 const s=smootherstep(u);
 const pos=plan.startPos.map((v,i)=>v+(plan.endPos[i]-v)*s);
 const tgt=plan.startTarget.map((v,i)=>v+(plan.endTarget[i]-v)*s);
 return pushFrame(subjects,pos,tgt,plan.fov,aspect,bounds,obstacles,plan.focus,'portrait');
}

function planMotivatedCut(samples,focus,aspect,bounds,obstacles){
 if(!samples.length)return null;
 const fIdx=Math.max(0,Math.min(samples[0].length-1,focus||0));
 const mid=samples[Math.floor(samples.length/2)][fIdx];if(!mid?.head||!mid?.front)return null;
 const yaw=Math.atan2(mid.front[0],mid.front[2]),anchor=mid.head.slice();
 const findHold=(shotKind,dists,fovs,dy,hy)=>{
  let best=null,score=-Infinity;
  for(const angle of [0,.32,-.32,.65,-.65,.95,-.95]){
   const d=[Math.sin(yaw+angle),Math.cos(yaw+angle)];
   for(const dist of dists)for(const fov of fovs){
    const tgt=[anchor[0],anchor[1]+dy,anchor[2]],pos=[anchor[0]+d[0]*dist,anchor[1]+hy,anchor[2]+d[1]*dist];
    if(samples.some(subjs=>!pushFrame(subjs,pos,tgt,fov,aspect,bounds,obstacles,fIdx,shotKind)))continue;
    const fr=pushFrame(samples[Math.floor(samples.length/2)],pos,tgt,fov,aspect,bounds,obstacles,fIdx,shotKind);
    const val=fr.face*15-Math.abs(angle)*6-Math.abs(fr.extent-.65)*12;
    if(val>score){score=val;best={shot:shotKind,position:pos,target:tgt,fov,angle,dist};}
   }
  }
  return best;
 };
 const holdA=findHold('medium',[2.2,1.85,1.55],[46,52],-.28,-.02);
 const holdB=findHold('portrait',[.95,1.10,1.28],[40,46],-.09,.04);
 const cuts=[];
 if(holdA&&holdB)cuts.push({start:0,end:.48,hold:holdA},{start:.48,end:1,hold:holdB});
 else if(holdB)cuts.push({start:0,end:1,hold:holdB});
 else if(holdA)cuts.push({start:0,end:1,hold:holdA});
 return cuts.length?{mode:'motivated-cut',fallback:true,reason:'continuous-push-blocked',focus:fIdx,cuts}:null;
}

function classifyShotMotive(why,move,shot,focus,hands,hasPartner){
 if(move==='track')return 'action-track';
 if(move==='push')return 'motivated-push';
 if(hands)return 'gesture-emphasis';
 const w=String(why||'');
 if(w==='establish setting')return 'establishing';
 if(w==='show stepped turn')return 'action-track';
 if(w==='object reveal')return 'object-reveal';
 if(w.includes('fallback'))return 'safe-fallback';
 if(w==='listener after reply'||w==='read emotional change'||w==='prepare reaction')return 'reaction';
 if(w==='speaker coverage'||w==='prepare dialogue')return hasPartner?'dialogue-reverse':(shot==='wide'?'establishing':'calm-hold');
 return 'calm-hold';
}

function stabilizeShotSequence(shots,span){
 const total=Number.isFinite(span)?Math.max(.001,span):.001;
 if(!Array.isArray(shots)||!shots.length)return [];
 const priority=s=>s?.motive==='safe-fallback'?5:['establishing','action-track','gesture-emphasis','motivated-push','object-reveal'].includes(s?.motive)?4:['dialogue-reverse','reaction'].includes(s?.motive)?3:1;
 let rows=shots.filter(s=>s&&Number.isFinite(s.start)&&Number.isFinite(s.end)&&s.end>s.start).slice().sort((a,b)=>a.start-b.start||a.index-b.index);
 if(!rows.length)return [];
 let cursor=0;
 rows=rows.map((s,i)=>{const end=Math.min(total,Math.max(cursor,s.end));const row={...s,start:cursor,end};cursor=end;return row;}).filter(s=>s.end>s.start);
 if(!rows.length)return [];
 rows[0].start=0;rows[rows.length-1].end=total;
 const minCalm=Math.max(.62,Math.min(1.05,total*.28));
 for(let i=0;i<rows.length;){
  const cur=rows[i],dur=cur.end-cur.start;
  if(i>0){
   const prev=rows[i-1];
   const same=prev.shot===cur.shot&&prev.focus===cur.focus&&prev.move===cur.move&&prev.motive===cur.motive;
   const reactionRun=prev.motive==='reaction'&&cur.motive==='reaction';
   if(same||reactionRun){prev.end=cur.end;rows.splice(i,1);continue;}
  }
  if(dur<minCalm&&priority(cur)<=1&&rows.length>1){
   if(i>0){rows[i-1].end=cur.end;rows.splice(i,1);continue;}
   rows[1].start=cur.start;rows.splice(0,1);continue;
  }
  i++;
 }
 if(rows.length){rows[0].start=0;for(let i=1;i<rows.length;i++)rows[i].start=rows[i-1].end;rows[rows.length-1].end=total;}
 return rows.map((s,i)=>({...s,index:i}));
}

function computeDialogueAxis(subjects,actorIds,fallbackNormal=null){
 if(!Array.isArray(subjects)||subjects.length!==2||!Array.isArray(actorIds)||actorIds.length!==2||!actorIds[0]||!actorIds[1]||actorIds[0]===actorIds[1])return null;
 const pair=[[actorIds[0],subjects[0]],[actorIds[1],subjects[1]]].sort((x,y)=>String(x[0]).localeCompare(String(y[0])));
 const a=pair[0][1],b=pair[1][1];
 if(!a?.head||!b?.head)return null;
 const ax=b.head[0]-a.head[0],az=b.head[2]-a.head[2],span=Math.hypot(ax,az);
 if(span<.25)return null;
 let nx=-az/span,nz=ax/span;
 const afx=(a.front?.[0]||0)+(b.front?.[0]||0),afz=(a.front?.[2]||0)+(b.front?.[2]||0);
 if(Math.hypot(afx,afz)>.1){if(nx*afx+nz*afz<0){nx=-nx;nz=-nz;}}
 else if(Array.isArray(fallbackNormal)&&fallbackNormal.length>=2){if(nx*fallbackNormal[0]+nz*fallbackNormal[1]<0){nx=-nx;nz=-nz;}}
 else if(nz<0){nx=-nx;nz=-nz;}
 return {ids:[pair[0][0],pair[1][0]],mid:[(a.head[0]+b.head[0])*.5,(a.head[2]+b.head[2])*.5],dir:[ax/span,az/span],normal:[nx,nz],span};
}

function cameraAxisSide(axis,position){
 if(!axis||!Array.isArray(position)||position.length<3)return 0;
 const d=(position[0]-axis.mid[0])*axis.normal[0]+(position[2]-axis.mid[1])*axis.normal[1];
 return Math.abs(d)<.12?0:(d>0?1:-1);
}

function resolveDialogueAxisState(prevState,groupKey,subjects,actorIds,cameraPos=null){
 const same=prevState&&prevState.groupKey===groupKey&&Array.isArray(prevState.normal);
 const axis=computeDialogueAxis(subjects,actorIds,same?prevState.normal:null);
 if(!axis)return null;
 if(same&&prevState.side)return {groupKey,axis,normal:axis.normal.slice(),side:prevState.side,locked:true};
 const fromCam=cameraPos?cameraAxisSide(axis,cameraPos):0;
 return {groupKey,axis,normal:axis.normal.slice(),side:fromCam||1,locked:true};
}

function axisPreferredAngle(subjects,focus,axisState){
 if(!axisState?.axis||!Array.isArray(subjects)||subjects.length!==2)return null;
 const idx=Math.max(0,Math.min(1,focus||0)),s=subjects[idx],other=subjects[1-idx];
 if(!s?.head||!other?.head||!s?.front)return null;
 const fn=Math.hypot(s.front[0],s.front[2]);if(fn<1e-8)return null;
 const fx=s.front[0]/fn,fz=s.front[2]/fn;
 const ox=other.head[0]-s.head[0],oz=other.head[2]-s.head[2],on=Math.hypot(ox,oz);
 if(on<.1)return null;
 let best=null,bestScore=-Infinity;
 for(const angle of [-.55,-.45,-.28,0,.28,.45,.55]){
  const dx=fx*Math.cos(angle)+fz*Math.sin(angle),dz=fz*Math.cos(angle)-fx*Math.sin(angle);
  const side=cameraAxisSide(axisState.axis,[s.head[0]+dx*1.8,s.head[1],s.head[2]+dz*1.8]);
  if(side!==axisState.side)continue;
  const toward=(dx*ox+dz*oz)/on;
  const score=-Math.abs(toward-.35)*10-Math.abs(Math.abs(angle)-.38)*4;
  if(score>bestScore){bestScore=score;best=angle;}
 }
 return best;
}

function planObjectReveal(subjects,targetObj,aspect,bounds,obstacles,axisState=null){
 if(!targetObj||!Array.isArray(targetObj.center)||!Array.isArray(subjects)||!subjects.length)return null;
 const a=subjects[0];if(!a?.head||!a?.front)return null;
 const objPos=[targetObj.center[0],Number.isFinite(targetObj.y)?targetObj.y:1.1,targetObj.center[1]];
 const yaw=Math.atan2(a.front[0],a.front[2]);
 const sub=(x,y)=>x.map((v,i)=>v-y[i]),dot=(x,y)=>x.reduce((n,v,i)=>n+v*y[i],0),norm=x=>{const n=Math.hypot(...x);return n>1e-8?x.map(v=>v/n):[0,0,0]},cross=(x,y)=>[x[1]*y[2]-x[2]*y[1],x[2]*y[0]-x[0]*y[2],x[0]*y[1]-x[1]*y[0]];
 const crown=a.crown||[a.head[0],a.head[1]+.14,a.head[2]],chin=a.chin||[a.head[0],a.head[1]-.12,a.head[2]];
 let best=null,score=-Infinity;
 for(const mix of [.25,.42]){
  const target=[a.head[0]*(1-mix)+objPos[0]*mix,(a.head[1]+objPos[1])*.5-.10,a.head[2]*(1-mix)+objPos[2]*mix];
  for(const angle of [0,.32,-.32,.62,-.62,.92,-.92]){
   const d=[Math.sin(yaw+angle),Math.cos(yaw+angle)];
   for(const dist of [2.1,2.6,3.1])for(const fov of [52,58,64]){
    const position=[target[0]+d[0]*dist,Math.max(1.35,a.head[1]-.05),target[2]+d[1]*dist];
    if(bounds&&position.some((v,i)=>v<bounds.min[i]+.18||v>bounds.max[i]-.18))continue;
    if(axisState?.axis&&subjects.length===2&&cameraAxisSide(axisState.axis,position)===-axisState.side)continue;
    if(obstacles.some(o=>trackHit(position,position,o,.18)||trackHit(position,a.head,o,.025)||trackHit(position,objPos,o,.025)))continue;
    const forward=norm(sub(target,position)),right=norm(cross(forward,[0,1,0])),up=cross(right,forward),tan=Math.tan(fov*Math.PI/360);
    const face=dot(norm([a.front[0],0,a.front[2]]),norm([position[0]-a.head[0],0,position[2]-a.head[2]]));
    if(face<.36)continue;
    const project=p=>{const v=sub(p,position),z=dot(v,forward);return z>.2?{x:dot(v,right)/(z*tan*aspect),y:dot(v,up)/(z*tan),z}:null;};
    const op=project(objPos);if(!op||Math.abs(op.x)>.88||Math.abs(op.y)>.88)continue;
    let extent=0,ok=true;
    for(const pt of [crown,a.head,chin]){const pr=project(pt);if(!pr){ok=false;break;}extent=Math.max(extent,Math.abs(pr.x),Math.abs(pr.y));}
    if(!ok||extent>.86)continue;
    const cand={position,target,fov,shot:'medium',requested:'medium',focus:0,accepted:true,blocked:0,face,extent,distance:Math.hypot(...sub(position,target)),objectId:targetObj.id||null};
    if(typeof frameCritique==='function'&&frameCritique(subjects,cand,aspect,false).penalty>0)continue;
    const val=face*16-(Math.abs(op.x)+Math.abs(op.y))*6-Math.abs(angle)*5-Math.abs(fov-56)*.25;
    if(val>score){score=val;best=cand;}
   }
  }
 }
 return best;
}

function patchR2Camera(code){
 code=replaceExact(code,"export function makeCineShots(span,mode,beat){","function makeCineShotsRaw(span,mode,beat){",'montage pacing raw planner');
 const helper=[trackSubjects,trackHit,trackFrame,selectTrack,planTrack,smootherstep,envContextPoints,establishingFrame,planEstablishing,gestureFrame,planGestureShot,pushFrame,planPushTrack,samplePushTrack,planMotivatedCut,classifyShotMotive,stabilizeShotSequence,computeDialogueAxis,cameraAxisSide,resolveDialogueAxisState,axisPreferredAngle,planObjectReveal].map(x=>x.toString()).join("\n\n");
 code=replaceExact(code,"import {emotionEvents} from './performance-v43.mjs';","import {emotionEvents} from './performance-v43.mjs';\nimport {actualSceneTarget} from './destination-v40.mjs';",'R2 montage imports');
 code=replaceExact(code,"export function frameCineV22(T,w,local,span,beat,poseAt,cacheKey){",helper+"\nexport function makeCineShots(span,mode,beat){return stabilizeShotSequence(makeCineShotsRaw(span,mode,beat),span,beat);}\nexport {trackSubjects,trackFrame,planTrack,establishingFrame,planEstablishing,gestureFrame,planGestureShot,pushFrame,planPushTrack,samplePushTrack,planMotivatedCut,classifyShotMotive,computeDialogueAxis,cameraAxisSide,resolveDialogueAxisState,axisPreferredAngle,planObjectReveal};\nexport function frameCineV22(T,w,local,span,beat,poseAt,cacheKey){",'R2 camera functions');
 const anchor="const key=JSON.stringify([cacheKey,span,camera.aspect,cameraMode,shot.index]);";
 const block=`${anchor}
 const actorIds=pilot.actors.map(a=>a.id);
 const axisGroupKey=actorIds.length===2?[env.environmentId||'',actorIds.slice().sort().join('|'),w.continuity?.proof?.groupStart??0].join(':'):null;
 const visualGroupKey=[env.environmentId||'',actorIds.slice().sort().join('|'),w.continuity?.proof?.groupStart??0].join(':');
 const previousScreenDirection=w.cameraContinuity?.groupKey===visualGroupKey?w.cameraContinuity.screenDirection:null;
 const previousShotKind=w.cameraContinuity?.groupKey===visualGroupKey?w.cameraContinuity.shotKind:null;
 const axisInfo=(pos)=>{
  if(!axisGroupKey||!w.dialogueAxis||w.dialogueAxis.groupKey!==axisGroupKey)return {axisSide:null,axisCrossed:false,axisReason:null};
  const s=cameraAxisSide(w.dialogueAxis.axis,pos);
  const crossed=s===-w.dialogueAxis.side;
  return {axisSide:s,axisCrossed:crossed,axisReason:crossed?'locked-side-blocked':'preserved'};
 };
 const rememberShot=(kind,screenDirection=undefined)=>{const prev=w.cameraContinuity?.groupKey===visualGroupKey?w.cameraContinuity:{};w.cameraContinuity={...prev,groupKey:visualGroupKey,screenDirection:screenDirection===undefined?(prev.screenDirection??null):screenDirection,shotKind:kind??prev.shotKind??null};};
 const screenTravelDirection=(frames,focus,position,target)=>{const first=frames[0]?.subjects||frames[0],last=frames.at(-1)?.subjects||frames.at(-1),a=first?.[focus]?.head,b=last?.[focus]?.head;if(!a||!b||!position||!target)return null;const dx=b[0]-a[0],dz=b[2]-a[2],fwx=target[0]-position[0],fwz=target[2]-position[2],n=Math.hypot(fwx,fwz),travel=Math.hypot(dx,dz);if(n<1e-8||travel<=.1)return null;const sx=dx*(fwz/n)+dz*(-fwx/n);return Math.abs(sx)>.02?(sx>0?1:-1):null;};
 if(bounds&&shot.move==='track'&&!beat?.repairTurn){
  const trackKey='r2:'+key;
  if(w.r2Track?.key!==trackKey||w.r2Track.beat!==beat){
   const count=Math.max(9,Math.min(49,Math.ceil(span*12)+1)),samples=[];
   for(let i=0;i<count;i++){const t=shot.start+(shot.end-shot.start)*i/(count-1);poseAt(Math.min(t,Math.max(0,span-.00001)));samples.push({t,subjects:trackSubjects(T,pilot.actors)});}
   w.r2Track={key:trackKey,beat,parts:planTrack(samples,0,camera.aspect,bounds,obstacles)};
  }
  const parts=w.r2Track.parts;
  if(parts){
   const part=parts.find(x=>local<x.end)||parts.at(-1);
   poseAt(local);const subjects=trackSubjects(T,pilot.actors),result=trackFrame(subjects,part.candidate,camera.aspect,bounds,obstacles);
   if(result){
    camera.fov=result.fov;camera.position.fromArray(result.position);camera.lookAt(...result.target);camera.updateProjectionMatrix();
    w.lastCameraPos=result.position.slice();const screenDirection=screenTravelDirection(samples,0,result.position,result.target);rememberShot('wide',screenDirection);
    return {...result,critic:{...frameCritique(subjects,result,camera.aspect,false),poseWarnings:poseCritique(subjects,beat),selectionPenalty:0},cine:{shot:parts.indexOf(part),shotSize:'wide',why:'full-body collision-checked follow',motive:'action-track',move:'track',focus:0,screenDirection,samples:part.candidate.samples,passed:part.candidate.samples,fallback:false,fallbackReason:null,...axisInfo(result.position),repair:'v46-r2-camera'}};
   }
  }
  // Existing guarded fallback stays visible in the QA report if no continuous camera is possible.
 }
 if(beat?.repairPush){
  const pushKey='r2push:'+key;
  if(w.r2Push?.key!==pushKey||w.r2Push.beat!==beat){
   const samples=[];
   for(let i=0;i<=8;i++){const t=shot.start+(shot.end-shot.start)*i/8;poseAt(Math.min(t,Math.max(0,span-.00001)));samples.push(trackSubjects(T,pilot.actors));}
   const continuous=planPushTrack(samples,0,camera.aspect,bounds,obstacles,w.lastCameraPos||w.cameraWorld||null);
   const plan=continuous||planMotivatedCut(samples,0,camera.aspect,bounds,obstacles);
   w.r2Push={key:pushKey,beat,plan};
  }
  const plan=w.r2Push.plan;
  if(plan){
   poseAt(local);const subjects=trackSubjects(T,pilot.actors);
   const u=Math.max(0,Math.min(1,(local-shot.start)/Math.max(.001,shot.end-shot.start)));
   if(plan.mode==='continuous-push'){
    const result=samplePushTrack(plan,subjects,u,camera.aspect,bounds,obstacles);
    if(result){
     camera.fov=result.fov;camera.position.fromArray(result.position);camera.lookAt(...result.target);camera.updateProjectionMatrix();
     w.lastCameraPos=result.position.slice();const screenDirection=screenTravelDirection(samples,0,result.position,result.target);rememberShot('portrait',screenDirection);
     return {...result,critic:{...frameCritique(subjects,result,camera.aspect,false),poseWarnings:poseCritique(subjects,beat),selectionPenalty:0},cine:{shot:shot.index,shotSize:'portrait',why:'continuous collision-checked face push-in',motive:'motivated-push',move:'push',pushMode:'continuous-push',pushFallback:false,pushTravel:plan.travel,focus:0,screenDirection,samples:plan.samples,passed:plan.samples,fallback:false,fallbackReason:null,...axisInfo(result.position),repair:'v46-r2-camera-push'}};
    }
   }else if(plan.mode==='motivated-cut'){
    const cut=plan.cuts.find(c=>u<c.end)||plan.cuts.at(-1),h=cut.hold;
    const result=pushFrame(subjects,h.position,h.target,h.fov,camera.aspect,bounds,obstacles,plan.focus,h.shot);
    if(result){
     camera.fov=result.fov;camera.position.fromArray(result.position);camera.lookAt(...result.target);camera.updateProjectionMatrix();
     w.lastCameraPos=result.position.slice();rememberShot(h.shot||'medium');
     return {...result,critic:{...frameCritique(subjects,result,camera.aspect,false),poseWarnings:poseCritique(subjects,beat),selectionPenalty:0},cine:{shot:plan.cuts.indexOf(cut),shotSize:h.shot||'medium',why:'motivated editorial cut (continuous push unsafe)',motive:'safe-fallback',move:'motivated-cut',pushMode:'motivated-cut',pushFallback:true,pushReason:plan.reason,focus:0,samples:plan.cuts.length,passed:plan.cuts.length,fallback:true,fallbackReason:plan.reason,...axisInfo(result.position),repair:'v46-r2-camera-push'}};
    }
   }
  }
 }
 if(beat?.index===0&&shot.index===0&&shot.why==='establish setting'&&!beat?.repairTurn){
  const estKey='r2est:'+key;
  if(w.r2Est?.key!==estKey||w.r2Est.beat!==beat){
   poseAt(shot.start+(shot.end-shot.start)*.5);
   const subjects=trackSubjects(T,pilot.actors),ctxPts=envContextPoints(T,env);
   w.r2Est={key:estKey,beat,plan:planEstablishing(subjects,camera.aspect,bounds,obstacles,c
txPts,beat?.cameraTurnSetup===true)};
  }
  const ep=w.r2Est.plan;
  if(ep){
   poseAt(local);const subjects=trackSubjects(T,pilot.actors);
   const result=establishingFrame(subjects,ep.position,ep.target,ep.fov,camera.aspect,bounds,obstacles);
   if(result){
    if(axisGroupKey)w.dialogueAxis=resolveDialogueAxisState(w.dialogueAxis,axisGroupKey,subjects,actorIds,result.position);
    camera.fov=result.fov;camera.position.fromArray(result.position);camera.lookAt(...result.target);camera.updateProjectionMatrix();
    w.lastCameraPos=result.position.slice();rememberShot('wide');
    return {...result,critic:{...frameCritique(subjects,result,camera.aspect,false),poseWarnings:poseCritique(subjects,beat),selectionPenalty:0},cine:{shot:shot.index,shotSize:'wide',why:'office-context establishing shot',motive:'establishing',move:'hold',focus:0,contextVisible:ep.contextVisible,samples:1,passed:1,fallback:false,fallbackReason:null,...axisInfo(result.position),repair:'v46-r2-camera-est'}};
   }
  }
 }
 if(shot.motive==='object-reveal'&&beat?.spatialTarget?.status==='resolved'&&beat.spatialTarget.kind){
  const objKey='r2obj:'+key;
  if(w.r2Obj?.key!==objKey||w.r2Obj.beat!==beat){
   poseAt(shot.start+(shot.end-shot.start)*.5);
   const subjects=trackSubjects(T,pilot.actors);
   if(axisGroupKey)w.dialogueAxis=resolveDialogueAxisState(w.dialogueAxis,axisGroupKey,subjects,actorIds,w.lastCameraPos||null);
   const realObj=actualSceneTarget(T,env,beat.spatialTarget.kind);
   const validObj=realObj&&(!beat.spatialTarget.objectId||realObj.id===beat.spatialTarget.objectId)?realObj:null;
   w.r2Obj={key:objKey,beat,plan:validObj?planObjectReveal(subjects,validObj,camera.aspect,bounds,obstacles,axisGroupKey?w.dialogueAxis:null):null,reason:validObj?'framing-unsafe':'object-not-loaded'};
  }
  const op=w.r2Obj.plan;
  if(op){
   poseAt(local);const subjects=trackSubjects(T,pilot.actors);
   const result=pushFrame(subjects,op.position,op.target,op.fov,camera.aspect,bounds,obstacles,0,'medium');
   if(result){
    camera.fov=result.fov;camera.position.fromArray(result.position);camera.lookAt(...result.target);camera.updateProjectionMatrix();
    w.lastCameraPos=result.position.slice();rememberShot('medium');
    return {...result,critic:{...frameCritique(subjects,result,camera.aspect,false),poseWarnings:poseCritique(subjects,beat),selectionPenalty:0},cine:{shot:shot.index,shotSize:'medium',why:'real scene object reveal',motive:'object-reveal',objectId:op.objectId,move:'hold',focus:0,samples:1,passed:1,fallback:false,fallbackReason:null,...axisInfo(result.position),repair:'v46-r2-camera-obj'}};
   }
  }
  shot.motive='safe-fallback';shot.fallbackReason='object-reveal-'+(w.r2Obj.reason||'unavailable');
 }
 if(shot.hands){
  const gKey='r2gesture:'+key;
  if(w.r2Gesture?.key!==gKey||w.r2Gesture.beat!==beat){
   const samples=[];
   for(let i=0;i<=8;i++){const t=shot.start+(shot.end-shot.start)*i/8;poseAt(Math.min(t,Math.max(0,span-.00001)));samples.push(trackSubjects(T,pilot.actors));}
   if(axisGroupKey)w.dialogueAxis=resolveDialogueAxisState(w.dialogueAxis,axisGroupKey,samples[4],actorIds,w.lastCameraPos||null);
   const axisPref=axisGroupKey?axisPreferredAngle(samples[4],shot.focus,w.dialogueAxis):null;
   w.r2Gesture={key:gKey,beat,plan:planGestureShot(samples,shot.focus,camera.aspect,bounds,obstacles,axisPref??(shot.preferredAngle||0))};
  }
  const gp=w.r2Gesture.plan;
  if(gp){
   poseAt(local);const subjects=trackSubjects(T,pilot.actors);
   const result=gestureFrame(subjects,gp,camera.aspect,bounds,obstacles);
   if(result){
    camera.fov=result.fov;camera.position.fromArray(result.position);camera.lookAt(...result.target);camera.updateProjectionMatrix();
    w.lastCameraPos=result.position.slice();rememberShot('medium');
    return {...result,critic:{...frameCritique(subjects,result,camera.aspect,true),poseWarnings:poseCritique(subjects,beat),selectionPenalty:0},cine:{shot:shot.index,shotSize:'medium',why:'gesture-safe composition coverage',motive:'gesture-emphasis',move:'hold',focus:shot.focus,maxHandNDC:gp.maxHandNDC,samples:gp.samples,passed:gp.samples,fallback:false,fallbackReason:null,...axisInfo(result.position),repair:'v46-r2-camera-gesture'}};
   }
  }
 }`;
 code=replaceExact(code,anchor,block,'R2 tracking');
 code=replaceExact(code,`camera.fov=result.fov;camera.position.fromArray(result.position);camera.lookAt(...result.target);camera.updateProjectionMatrix();
 const critic=`,`camera.fov=result.fov;camera.position.fromArray(result.position);camera.lookAt(...result.target);camera.updateProjectionMatrix();
 w.lastCameraPos=result.position.slice();
 const critic=`,`R2 record lastCameraPos`);
 return replaceExact(code,
  "return {...result,critic,cine:{shot:shot.index,why:shot.why,move:shot.move,focus:shot.focus,samples:selected?.samples||0,passed:selected?.passed||0,fallback}};",
  "const axMeta=axisInfo(result.position),crossed=!!(selected?.axisCrossed||axMeta.axisCrossed),finalFallback=!!(fallback||crossed||shot.motive==='safe-fallback');\n if(selected)rememberShot(selected.kind,selected.screenDirection);\n const finalMotive=finalFallback?'safe-fallback':(selected?.motive||shot.motive||'calm-hold');\n const fbReason=crossed?(selected?.axisReason||'locked-side-blocked'):fallback?(shot.fallbackReason||'camera-rescue'):(shot.fallbackReason||null);\n return {...result,critic,cine:{shot:shot.index,why:shot.why,motive:finalMotive,move:shot.move,focus:shot.focus,samples:selected?.samples||0,passed:selected?.passed||0,fallback:finalFallback,fallbackReason:fbReason,cameraTransition:fallback?'safe-cut':(selected?.cameraTransition||'initial'),cameraDeltaMeters:Number.isFinite(selected?.cameraDelta)?selected.cameraDelta:null,screenDirection:selected?.screenDirection??null,shotSize:selected?.kind??null,scaleJump:selected?.scaleJump??0,scaleChangeMotivated:!!selected?.scaleChangeMotivated,axisSide:axMeta.axisSide,axisCrossed:crossed,axisReason:crossed?(selected?.axisReason||'locked-side-blocked'):axMeta.axisReason}};",
  'R2 cine motive and axis proof');
}

function patchR2Light(code){
 return replaceExact(code,"hemi.intensity=plan.hemisphere;lights[2].intensity=plan.fill;",
 `hemi.intensity=plan.hemisphere;lights[2].intensity=plan.fill;
 // Scene-local only, constant throughout the shot. Balance the existing directional pair instead of relighting from the camera.
 if(indoor){
  const key=lights[0],fill=lights[2],target=key.target.position,d=key.position.clone().sub(target);
  fill.position.set(target.x-d.x,target.y+Math.max(1.8,d.y*.55),target.z-d.z);
  fill.target.position.copy(target);fill.updateMatrixWorld(true);fill.target.updateMatrixWorld(true);
  key.intensity=plan.key=Math.max(.45,plan.key*.90);fill.intensity=plan.fill=Math.min(.59,plan.fill*1.22);
 }`,'R2 scene light');
}

function patchSoloTimeline(s){
 return replaceExact(s,
  "!Array.isArray(b.cast)||b.cast.length!==2||!Array.isArray(b.motions)||b.motions.length!==2||",
  "!Array.isArray(b.cast)||b.cast.length<1||b.cast.length>2||new Set(b.cast).size!==b.cast.length||!Array.isArray(b.motions)||b.motions.length!==b.cast.length||",
  'solo timeline');
}

function patchSoloPilotRuntime(s){
 return replaceExact(s,
  "actors[0].sample('Talk',t,{from:'Idle',time:t,weight:weights.talk});actors[1].sample('Nod',Math.max(0,phase-3.5),{from:'Idle',time:t,weight:weights.nod});travelProof=travel.apply(t,span);for(let i=0;i<2;i++)if(motionData[i]){const p=travelProof[i];if(p){actors[i].sample('Selected',p.clipTime,{from:'Idle',time:t,weight:p.weight});}else actors[i].sample('Selected',t,{from:'Idle',time:t,weight:Math.min(1,t/.25)});}actors[0].hands(t,speechEnergy);actors[1].hands(t,0);for(let i=0;i<2;i++){",
  "actors[0].sample('Talk',t,{from:'Idle',time:t,weight:weights.talk});if(actors[1])actors[1].sample('Nod',Math.max(0,phase-3.5),{from:'Idle',time:t,weight:weights.nod});travelProof=travel.apply(t,span);for(let i=0;i<actors.length;i++)if(motionData[i]){const p=travelProof[i];if(p){actors[i].sample('Selected',p.clipTime,{from:'Idle',time:t,weight:p.weight});}else actors[i].sample('Selected',t,{from:'Idle',time:t,weight:Math.min(1,t/.25)});}actors[0].hands(t,speechEnergy);if(actors[1])actors[1].hands(t,0);for(let i=0;i<actors.length;i++){",
  'solo pilot-runtime');
}

function patchSoloStudioBridge(s){
 s=replaceExact(s,
  "function manualSelection(){\n const q=new URLSearchParams(location.search);\n return {cast:[q.get('actor1')||'athletic-man',q.get('actor2')||'businesswoman'],motions:[q.get('motion1')||'auto',q.get('motion2')||'auto'],environment:q.get('environment')||'env_apartment',camera:q.get('camera')||'auto'};\n}",
  "function manualSelection(){\n const q=new URLSearchParams(location.search),a1=q.get('actor1')||'athletic-man',a2=q.get('actor2'),m1=q.get('motion1')||'auto',m2=q.get('motion2')||'auto',solo=a2==='none'||a2==='';\n return {cast:solo?[a1]:[a1,a2||'businesswoman'],motions:solo?[m1]:[m1,m2],environment:q.get('environment')||'env_apartment',camera:q.get('camera')||'auto'};\n}",
  'solo manualSelection');
 s=replaceExact(s,
  "if(spec.cast.some(id=>!castCatalog.has(id))||!['auto','wide','medium','portrait'].includes(spec.camera))throw Error('Ara invalid cast or camera');",
  "if(!Array.isArray(spec.cast)||spec.cast.length<1||spec.cast.length>2||!Array.isArray(spec.motions)||spec.motions.length!==spec.cast.length||spec.cast.some(id=>!castCatalog.has(id))||!['auto','wide','medium','portrait'].includes(spec.camera))throw Error('Ara invalid cast or camera');",
  'solo prepareAraPilot');
 return replaceExact(s,
  "const shot=frameCineV22(T,w,local,span,beat||{motions},poseAt,beat?.index??-1);",
  "const shot=frameCineV22(T,w,local,span,beat||{motions},poseAt,beat?.index??-1);if(shot?.position?.every?.(Number.isFinite))w.cameraWorld=shot.position.slice();",
  'bridge track camera world');
}

function patchSoloPhysical(s){
 s=replaceExact(s,"const partner=worldPoint(T,actors[1].root,'Head');","const partner=actors[1]?worldPoint(T,actors[1].root,'Head'):null;",'solo physical partner');
 return replaceExact(s,
  "if(/посмотрел[аи]?\\s+на\\s+(?:него|не[её]|мужчину|женщину|собеседника)|взглянул[аи]?\\s+на\\s+(?:него|не[её]|мужчину|женщину)|сказал[аи]?\\s+(?:ему|ей)/i.test(text)){",
  "if(partner&&/посмотрел[аи]?\\s+на\\s+(?:него|не[её]|мужчину|женщину|собеседника)|взглянул[аи]?\\s+на\\s+(?:него|не[её]|мужчину|женщину)|сказал[аи]?\\s+(?:ему|ей)/i.test(text)){",
  'solo physical gaze');
}

function patchSoloCamera(s){
 s=replaceExact(s,"const idx=opts.focus??(mode==='auto'&&phase>=4.4?1:0);","const rawIdx=opts.focus??(mode==='auto'&&phase>=4.4&&subjects.length>1?1:0),idx=Math.max(0,Math.min(subjects.length-1,rawIdx));",'solo camera focus');
 s=replaceExact(s,"const shot=modes[rank],pair=shot==='wide';","const shot=modes[rank],wide=shot==='wide',pair=wide&&subjects.length>1;",'solo camera pair');
 s=replaceExact(s,
  "const target=pair?[h[0],Math.max(.75,(h[1]+hip[1])*.5-.13),h[2]]:[h[0],h[1]-(shot==='medium'?.30:.11),h[2]];\n  const points=pair?subjects.flatMap(a=>[add(a.head,[0,.14,0]),add(a.hip,[-.23,0,0]),add(a.hip,[.23,0,0]),a.foot]):shot==='medium'?[add(h,[0,.12,0]),add(h,[-.30,-.4,0]),add(h,[.30,-.4,0]),hip]:[add(h,[0,.12,0]),add(h,[-.17,-.12,0]),add(h,[.17,-.12,0]),add(h,[0,-.32,0])];\n  const angles=opts.rescue?Array.from({length:24},(_,i)=>i*Math.PI/12-Math.PI):opts.angle!==undefined?[opts.angle]:[0,.28,-.28,.55,-.55,.83,-.83,1.08,-1.08];\n  const fs=opts.rescue?[48,60,72,84]:opts.fov!==undefined?[opts.fov]:pair?[58,66]:shot==='medium'?[44,52]:[35,43];\n  const ds=opts.rescue?[.42,.60,.80,1.05,1.35,1.8,2.4,3.2,4.2]:opts.distance!==undefined?[opts.distance]:pair?[3.0,3.55,4.1,4.65]:shot==='medium'?[1.55,1.95,2.35,2.75]:[1.05,1.32,1.60,1.90];",
  "const target=wide?[h[0],Math.max(.75,(h[1]+hip[1])*.5-.13),h[2]]:[h[0],h[1]-(shot==='medium'?.30:.11),h[2]];\n  const points=wide?subjects.flatMap(a=>[add(a.head,[0,.14,0]),add(a.hip,[-.23,0,0]),add(a.hip,[.23,0,0]),a.foot]):shot==='medium'?[add(h,[0,.12,0]),add(h,[-.30,-.4,0]),add(h,[.30,-.4,0]),hip]:[add(h,[0,.12,0]),add(h,[-.17,-.12,0]),add(h,[.17,-.12,0]),add(h,[0,-.32,0])];\n  const angles=opts.rescue?Array.from({length:24},(_,i)=>i*Math.PI/12-Math.PI):opts.angle!==undefined?[opts.angle]:[0,.28,-.28,.55,-.55,.83,-.83,1.08,-1.08];\n  const fs=opts.rescue?[48,60,72,84]:opts.fov!==undefined?[opts.fov]:wide?[58,66]:shot==='medium'?[44,52]:[35,43];\n  const ds=opts.rescue?[.42,.60,.80,1.05,1.35,1.8,2.4,3.2,4.2]:opts.distance!==undefined?[opts.distance]:wide?[3.0,3.55,4.1,4.65]:shot==='medium'?[1.55,1.95,2.35,2.75]:[1.05,1.32,1.60,1.90];",
  'solo camera wide framing');
 return replaceExact(s,"const visible=pair?subjects:[s];","const visible=wide?subjects:[s];",'solo camera visible');
}

function patchSoloUi(s){
 s=replaceExact(s,
  "const araCast=[araCastQuery.get('actor1')||'athletic-man',araCastQuery.get('actor2')||'businesswoman'];const araMotions=[araCastQuery.get('motion1')||'auto',araCastQuery.get('motion2')||'auto'];",
  "const araActor1=araCastQuery.get('actor1')||'athletic-man',araActor2Raw=araCastQuery.get('actor2'),araSolo=araActor2Raw==='none'||araActor2Raw==='';const araCast=araSolo?[araActor1]:[araActor1,araActor2Raw||'businesswoman'];const araMotions=araSolo?[araCastQuery.get('motion1')||'auto']:[araCastQuery.get('motion1')||'auto',araCastQuery.get('motion2')||'auto'];",
  'solo ui query');
 s=replaceExact(s,
  "const picks=araCast.map((id,i)=>{const label=document.createElement('label');label.textContent=i?'Собеседник':'Говорящий персонаж';const select=document.createElement('select');select.setAttribute('aria-label',label.textContent);for(const a of catalog.characters){const opt=document.createElement('option');opt.value=a.id;opt.textContent=a.name;select.append(opt);}select.value=id;label.append(select);castPanel.append(label);return select;});",
  "const picks=[araCast[0],araCast[1]||'none'].map((id,i)=>{const label=document.createElement('label');label.textContent=i?'Собеседник':'Говорящий персонаж';const select=document.createElement('select');select.setAttribute('aria-label',label.textContent);if(i){const none=document.createElement('option');none.value='none';none.textContent='Нет (один герой)';select.append(none);}for(const a of catalog.characters){const opt=document.createElement('option');opt.value=a.id;opt.textContent=a.name;select.append(opt);}select.value=id;label.append(select);castPanel.append(label);return select;});picks[1].onchange=()=>{if(motionPicks[1])motionPicks[1].disabled=picks[1].value==='none';};",
  'solo ui picks');
 s=replaceExact(s,
  "select.value=araMotions[i];label.append(select);motionPanel.append(label);motionPicks.push(select);}",
  "select.value=araMotions[i]||'auto';if(i&&picks[1]?.value==='none')select.disabled=true;label.append(select);motionPanel.append(label);motionPicks.push(select);}",
  'solo ui motionPicks');
 s=replaceExact(s,
  "url.searchParams.set('actor1',picks[0].value);url.searchParams.set('actor2',picks[1].value);if(motionPicks.length===2){url.searchParams.set('motion1',motionPicks[0].value);url.searchParams.set('motion2',motionPicks[1].value);}",
  "url.searchParams.set('actor1',picks[0].value);url.searchParams.set('actor2',picks[1].value);if(motionPicks.length===2){url.searchParams.set('motion1',motionPicks[0].value);if(picks[1].value==='none')url.searchParams.delete('motion2');else url.searchParams.set('motion2',motionPicks[1].value);}",
  'solo ui apply url');
 s=replaceExact(s,
  "picks.forEach((p,i)=>p.value=b.cast[i]);motionPicks.forEach((p,i)=>p.value=b.motions[i]);",
  "picks[0].value=b.cast[0];picks[1].value=b.cast[1]||'none';motionPicks[0].value=b.motions[0];motionPicks[1].value=b.motions[1]||'auto';motionPicks[1].disabled=picks[1].value==='none';",
  'solo ui director fill');
 return s;
}

async function buildEnvObjectIndex(root){
 const dir=join(root,'vendor/ara-pilot/pilot/environments-v13/environments');
 const index={};
 for(const name of (await readdir(dir)).sort()){
  if(!name.endsWith('.json'))continue;
  const m=JSON.parse(await readFile(join(dir,name),'utf8'));
  if(m?.id)index[m.id]=extractEnvObjects(m);
 }
 return index;
}

async function applyV46Repair(root){
 const runtime=join(root,'vendor/ara-pilot/runtime'),web=join(root,'web/video-editor');
 const envObjectIndex=await buildEnvObjectIndex(root);
 const edit=async(file,fn)=>{const s=await readFile(file,'utf8'),after=fn(s);if(s===after)throw Error('Empty repair '+file);await writeFile(file,after);};
 await edit(join(web,'ara-director-v14.js'),s=>patchDirector(s,envObjectIndex));
 await edit(join(web,'motion-director.js'),patchMovementContinuity);
 await edit(join(runtime,'timeline-v15.mjs'),patchSoloTimeline);
 await edit(join(runtime,'pilot-runtime.mjs'),patchSoloPilotRuntime);
 await edit(join(runtime,'studio-bridge.mjs'),patchSoloStudioBridge);
 await edit(join(runtime,'physical-v30.mjs'),patchSoloPhysical);
 await edit(join(runtime,'destination-v40.mjs'),patchDestination);
 await edit(join(runtime,'travel-v18.mjs'),patchTravel);
 await edit(join(runtime,'acting-v25.mjs'),patchActing);
 await edit(join(runtime,'continuity-v37.mjs'),s=>{
  s=replaceExact(s,"import {createAraTravel} from './travel-v18.mjs';","import {createAraTravel,travelGeometry,stageSlots,resolveCameraWorld} from './travel-v18.mjs';\nimport {actualSceneTarget} from './destination-v40.mjs';\nimport {cameraConstraints,cameraSubjects,chooseAraCamera} from './camera-v17.mjs';",'continuity imports');
  s=replaceExact(s,"return !!a&&!!b&&a.environment===b.environment&&a.cast.length===2&&b.cast.length===2&&new Set(a.cast).size===2&&a.cast.every(id=>b.cast.includes(id));",
   "return !!a&&!!b&&a.environment===b.environment&&a.cast.length>=1&&a.cast.length<=2&&a.cast.length===b.cast.length&&new Set(a.cast).size===a.cast.length&&a.cast.every(id=>b.cast.includes(id));",'solo continuity sameGroup');
  s=replaceExact(s,"if(new Set(beat.cast).size!==2)return null;","if(beat.cast.length<1||beat.cast.length>2||new Set(beat.cast).size!==beat.cast.length)return null;",'solo continuity size');
  s=replaceExact(s,"const pos=new Map(first.cast.map((id,i)=>[id,{x:slots[i].position[0],z:slots[i].position[2],yaw:slots[i].facingYawRad}]));",
   "if(w.turnCamerasFilm!==film){w.turnCamerasFilm=film;w.turnCameras=new Map();}let end=start+1;while(end<film.beats.length&&sameGroup(first,film.beats[end]))end++;const geometry=travelGeometry(T,pilot.env);const target=first.spatialTarget?.mode==='stand_near'?actualSceneTarget(T,pilot.env,first.spatialTarget.kind):null;const staging=stageSlots(geometry.bounds,geometry.obstacles,slots,first,film.beats.slice(start,end),target);const pos=new Map(first.cast.map((id,i)=>[id,{x:staging.positions[i][0],z:staging.positions[i][1],yaw:staging.yaws?.[i]??slots[i].facingYawRad}]));",'continuity staging');
  s=replaceExact(s,"route=createAraTravel(T,ordered,pilot.env,b.motions,b);",
   "let turnCam=null;if(b.repairTurn==='camera'){turnCam=w.turnCameras.get(i)||null;if(!turnCam){const aPos=[ordered[0].root.position.x,ordered[0].root.position.z];const live=resolveCameraWorld(T,w.cameraWorld||null,aPos);if(live)turnCam=w.cameraWorld.slice();else{if(!pilot.env.cameraConstraintsV17)pilot.env.cameraConstraintsV17=cameraConstraints(T,pilot.env);const {bounds:cb,obstacles:co}=pilot.env.cameraConstraintsV17;try{turnCam=chooseAraCamera(cameraSubjects(T,ordered),'wide',0,w.camera?.aspect||9/16,cb,co).position.slice();}catch{const cp=pilot.env.manifest?.cameraPoints?.find(c=>resolveCameraWorld(T,c.position,aPos));turnCam=cp?cp.position.slice():null;}}if(turnCam)w.turnCameras.set(i,turnCam);}}route=createAraTravel(T,ordered,pilot.env,b.motions,b,turnCam?{cameraPosition:turnCam}:null);",'continuity camera turn target');
  return replaceExact(s,"const proof={groupStart:start,priorBeats:beat.index-start,","const proof={staging:staging.status,stagingTarget:staging.target||null,groupStart:start,priorBeats:beat.index-start,",'continuity proof');
 });
 await edit(join(runtime,'cine-v22.mjs'),s=>{
  s=replaceExact(s,"hands=handAction({...beat,text});","hands=handAction({...beat,text})||!!beat?.repairRaise;",'camera hands');
  s=replaceExact(s,
   "const index=Number.isInteger(beat?.index)?beat.index:0,side=index%2===0?1:-1,list=[];\n function push(end,shot,focus,why,move,h=false){\n  const start=list.at(-1)?.end||0;end=Math.min(span,end);\n  if(end-start<.00001)return;\n  list.push({index:list.length,start,end,shot,focus,hands:h,why,move,preferredAngle:side*(shot==='wide'?.28:shot==='medium'?.45:.55)});\n }",
   "const index=Number.isInteger(beat?.index)?beat.index:0,hasPartner=(beat?.cast?.length??2)>1,side=1,list=[];\n function push(end,shot,focus,why,move,h=false,motive=null){\n  const start=list.at(-1)?.end||0;end=Math.min(span,end);\n  if(end-start<.00001)return;\n  const safeFocus=hasPartner?Math.max(0,Math.min(1,focus||0)):0;\n  list.push({index:list.length,start,end,shot,focus:safeFocus,hands:h,why,motive:motive||classifyShotMotive(why,move,shot,safeFocus,h,hasPartner),move,preferredAngle:side*(shot==='wide'?.28:shot==='medium'?.45:.55)});\n }",
   'montage stable side and motive');
  s=replaceExact(s,"const reaction=span-dialogue.end>=1.35&&dialogue.end-(list.at(-1)?.end||0)>=.8;","const reaction=hasPartner&&span-dialogue.end>=1.05&&dialogue.end-(list.at(-1)?.end||0)>=.8;",'solo cine no listener cut');
  s=replaceExact(s,
   "if(index===0&&span>=3.2){push(Math.min(1.8,span*.42),'wide',0,'establish setting','hold');push(span,'medium',0,'follow main actor','push');}\n else if(index===0)push(span,'wide',0,'establish setting','hold');\n else push(span,index%3===2?'portrait':'medium',0,'narrative coverage','hold');",
   "if(index===0){push(span,'wide',0,'establish setting','hold',false,'establishing');}\n else if(beat?.spatialTarget?.status==='resolved'&&beat.spatialTarget.lookAtTarget){push(span,'medium',0,'object reveal','hold',false,'object-reveal');}\n else push(span,'medium',0,'narrative coverage','hold',false,'calm-hold');",
   'montage calm establishing and no random portrait cut');
  s=replaceExact(s,
   "export function selectCineCandidate(choose,samples,shot,aspect,bounds,obstacles){\n const front=samples[Math.floor(samples.length/2)][shot.focus].front.slice();\n let best=null,score=-Infinity;\n const requested=shot.shot;\n const kinds=requested==='wide'?['wide','medium','portrait']:requested==='medium'?['medium','portrait']:['portrait','medium'];\n for(let rank=0;rank<kinds.length;rank++){\n  const kind=kinds[rank],opts={focus:shot.focus,front,fixedShot:true,allowEmpty:true};\n  for(const angle of [0,.28,-.28,.55,-.55,.83,-.83,1.08,-1.08]){\n   const mid=choose(samples[Math.floor(samples.length/2)],kind,0,aspect,bounds,obstacles,{...opts,angle});\n   if(!mid)continue;\n   for(const distance of shot.hands?[mid.distance,mid.distance*1.18,mid.distance*1.35]:[mid.distance]){\n   const fixed={...opts,angle,fov:mid.fov,distance};\n   let passed=0,worst=0,face=0,extent=0,missing=0,criticCost=0;\n   for(const subjects of samples){\n    const p=choose(subjects,kind,0,aspect,bounds,obstacles,fixed);\n    if(!p){missing++;worst+=100;continue;}\n    passed+=Number(p.accepted);face+=p.face;extent+=Math.abs(p.extent-.72);criticCost+=frameCritique(subjects,p,aspect,shot.hands).penalty;\n    worst+=p.blocked*40+Math.max(0,p.extent-.90)*30+Math.max(0,.36-p.face)*25;\n   }\n   const value=passed*1000-missing*2000-worst-rank*120+face*8-extent*6-Math.abs(angle-(shot.preferredAngle||0))*12-criticCost;\n   if(value>score){score=value;best={kind,options:fixed,samples:samples.length,passed,missing,reason:shot.why,criticCost};}\n   }\n  }\n }\n return best;\n}",
   "export function selectCineCandidate(choose,samples,shot,aspect,bounds,obstacles,axisState=null,previousPosition=null,previousScreenDirection=null,previousShotKind=null){\n const focus=Math.max(0,Math.min(samples[0].length-1,shot.focus||0)),midSample=samples[Math.floor(samples.length/2)],front=midSample[focus].front.slice();\n const lockedSide=axisState?.axis&&samples[0].length===2?axisState.side:0;\n const axisAng=lockedSide?axisPreferredAngle(midSample,focus,axisState):null;\n const prefAngle=axisAng!==null?axisAng:(shot.preferredAngle||0);\n const hasPrevious=Array.isArray(previousPosition)&&previousPosition.length===3&&previousPosition.every(Number.isFinite);\n let bestSame=null,scoreSame=-Infinity,bestCross=null,scoreCross=-Infinity;\n const requested=shot.shot;\n const kinds=requested==='wide'?['wide','medium','portrait']:requested==='medium'?['medium','portrait']:['portrait','medium'];\n for(let rank=0;rank<kinds.length;rank++){\n  const kind=kinds[rank],opts={focus,front,fixedShot:true,allowEmpty:true};\n  for(const angle of [0,.28,-.28,.55,-.55,.83,-.83,1.08,-1.08]){\n   const mid=choose(midSample,kind,0,aspect,bounds,obstacles,{...opts,angle});\n   if(!mid)continue;\n   for(const distance of shot.hands?[mid.distance,mid.distance*1.18,mid.distance*1.35]:[mid.distance]){\n    const fixed={...opts,angle,fov:mid.fov,distance};\n    let passed=0,worst=0,face=0,extent=0,missing=0,criticCost=0,crosses=false,lastSide=0;\n    for(const subjects of samples){\n     const p=choose(subjects,kind,0,aspect,bounds,obstacles,fixed);\n     if(!p){missing++;worst+=100;continue;}\n     if(lockedSide){const sd=cameraAxisSide(axisState.axis,p.position);lastSide=sd;if(sd===-lockedSide)crosses=true;}\n     passed+=Number(p.accepted);face+=p.face;extent+=Math.abs(p.extent-.72);criticCost+=frameCritique(subjects,p,aspect,shot.hands).penalty;\n     worst+=p.blocked*40+Math.max(0,p.extent-.90)*30+Math.max(0,.36-p.face)*25;\n    }\n    const cameraDelta=hasPrevious&&mid.position?Math.hypot(mid.position[0]-previousPosition[0],mid.position[1]-previousPosition[1],mid.position[2]-previousPosition[2]):null;\n    const a0=samples[0][focus]?.head,a1=samples[samples.length-1]?.[focus]?.head,dx=(a1?.[0]??0)-(a0?.[0]??0),dz=(a1?.[2]??0)-(a0?.[2]??0),travel=Math.hypot(dx,dz);\n    const fw=mid.target&&mid.position?[mid.target[0]-mid.position[0],mid.target[2]-mid.position[2]]:[0,0],fn=Math.hypot(fw[0],fw[1]),rx=fn>1e-8?fw[1]/fn:0,rz=fn>1e-8?-fw[0]/fn:0,sx=dx*rx+dz*rz;\n    const screenDirection=travel>.1&&Math.abs(sx)>.02?(sx>0?1:-1):null;\n    const directionPenalty=screenDirection&&previousScreenDirection&&screenDirection!==previousScreenDirection?80:0;\n    const shotRanks={wide:0,medium:1,portrait:2},scaleJump=previousShotKind&&shotRanks[kind]!==undefined?Math.abs(shotRanks[kind]-shotRanks[previousShotKind]||0):0;\n    const scaleChangeMotivated=['establishing','action-track','gesture-emphasis','motivated-push','object-reveal','dialogue-reverse','reaction','safe-fallback'].includes(shot.motive);\n    const scaleJumpPenalty=scaleJump>1&&!scaleChangeMotivated?72:0;\n    const continuityPenalty=cameraDelta===null?0:Math.max(0,cameraDelta-.75)*24;\n    const value=passed*1000-missing*2000-worst-rank*120+face*8-extent*6-Math.abs(angle-prefAngle)*12-criticCost-continuityPenalty-directionPenalty-scaleJumpPenalty;\n    const rec={kind,options:fixed,samples:samples.length,passed,missing,reason:shot.why,motive:shot.motive||null,criticCost,cameraDelta,continuityPenalty,screenDirection,directionPenalty,scaleJump,scaleJumpPenalty,scaleChangeMotivated,cameraTransition:cameraDelta===null?'initial':cameraDelta<=.75?'near-match':'cut',axisSide:lastSide,axisCrossed:crosses,axisReason:crosses?'locked-side-blocked':(lockedSide?'preserved':null)};\n    if(!crosses){if(value>scoreSame){scoreSame=value;bestSame=rec;}}\n    else if(value>scoreCross){scoreCross=value;bestCross=rec;}\n   }\n  }\n }\n if(bestSame&&(bestSame.passed>0||!bestCross||bestCross.passed===0))return bestSame;\n return bestCross?{...bestCross,motive:'safe-fallback',axisCrossed:true,axisReason:'locked-side-blocked'}:bestSame;\n}",
   'montage axis-aware selectCineCandidate');
  s=replaceExact(s,"if(!result?.accepted){fallback=true;result=chooseAraCamera(subjects,shot.shot,0,camera.aspect,bounds,obstacles,{focus:shot.focus});}","if(!result?.accepted){fallback=true;result=chooseAraCamera(subjects,shot.shot,0,camera.aspect,bounds,obstacles,{focus:Math.max(0,Math.min(subjects.length-1,shot.focus||0))});}",'solo cine fallback focus');
  s=replaceExact(s,"w.cinePlan={key,selected:selectCineCandidate(chooseAraCamera,samples,shot,camera.aspect,bounds,obstacles)};",
   "if(axisGroupKey)w.dialogueAxis=resolveDialogueAxisState(w.dialogueAxis,axisGroupKey,samples[Math.floor(samples.length/2)],actorIds,w.lastCameraPos||null);\n  if(beat?.repairTurn==='camera'){const tc=w.turnCameras?.get?.(beat.index)||w.cameraWorld;const mid=samples[Math.floor(samples.length/2)]?.[0];if(tc&&mid){const dx=tc[0]-mid.head[0],dz=tc[2]-mid.head[2],fYaw=Math.atan2(mid.front[0],mid.front[2]);if(Math.hypot(dx,dz)>.15){const d=Math.atan2(dx,dz)-fYaw;shot.preferredAngle=Math.max(-1.08,Math.min(1.08,Math.atan2(Math.sin(d),Math.cos(d))));}}}w.cinePlan={key,selected:selectCineCandidate(chooseAraCamera,samples,shot,camera.aspect,bounds,obstacles,axisGroupKey?w.dialogueAxis:null,w.lastCameraPos||w.cameraWorld||null,previousScreenDirection,previousShotKind)};",
   'cine align turn camera and axis');
  return replaceExact(s,"if(travel){push(span,'wide',0,'follow locomotion','track');return list;}","if(beat?.repairPush){push(span,'portrait',0,'explicit camera push','push',false,'motivated-push');return list;}\n if(beat?.repairTurn){push(span,'wide',0,'show stepped turn','hold',false,'action-track');return list;}\n if(travel){push(span,'wide',0,'follow locomotion','track',false,'action-track');return list;}",'camera movement');
 });
 await edit(join(runtime,'cine-v22.mjs'),patchR2Camera);
 await edit(join(runtime,'camera-v17.mjs'),s=>patchSoloCamera(replaceExact(s,"hands:[p('LeftHand').toArray(),p('RightHand').toArray()]","hands:[p('LeftHand').toArray(),p('RightHand').toArray()],feet:[p('LeftFoot').toArray(),p('RightFoot').toArray()]",'R2 individual feet')));
 await edit(join(runtime,'critic-v29.mjs'),s=>replaceExact(s,"camera.shot==='wide'?subjects:[subjects[camera.focus??0]]","camera.shot==='wide'&&!camera.soloTravel?subjects:[subjects[camera.focus??0]]",'R2 active subject critique'));
 await edit(join(runtime,'visual-v45.mjs'),patchR2Light);
 await edit(join(web,'motion-lab-ui.js'),s=>patchSoloUi(s).replaceAll('ARA CINE V46 · исправление камеры 2','ARA CINE V46 · исправление камеры 2 · R2 камера · продолжение ходьбы').replaceAll('golosovaya-ara-v46-','golosovaya-ara-v46-r2-').replaceAll('ara-v46-qa-','ara-v46-r2-qa-'));
 await edit(join(web,'index.html'),s=>s.replaceAll('ara-pilot-46-camera2','ara-pilot-46-camera2-r2-walk1').replace(/(ara-director-v14\.js\?v=)[^"']+/g,'$1v46-r2-walk1'));
 await edit(join(web,'motion-offline-export.js'),s=>{
  s=replaceExact(s,"pixelWarningSamples:0,","pixelWarningSamples:0,criticWarningCounts:{},pushMode:null,pushFallbackFrames:0,pushReason:null,shotMotives:{},axisSide:null,axisCrossFrames:0,cameraFallbackFrames:0,cameraFallbackReasons:[],cameraTransitionFrames:{},maxCameraDeltaMeters:0,shotSizeFrames:{},shotScaleTransitions:0,unmotivatedShotScaleJumps:0,lastShotSize:null,",'QA camera composition fields');
  s=replaceExact(s,"pointRigMissingFrames:0,","pointRigMissingFrames:0,gestureRigMissingFrames:0,gestureIssues:[],",'QA gesture rig fields');
  s=replaceExact(s,"b.visual45=a.visual45??null;",
   "const grm=a.gestureRigMissingFrames??0;if(!Number.isInteger(grm)||grm<0||grm>n)throw Error('Ara audit invalid gesture rig count');b.gestureRigMissingFrames=grm;b.gestureIssues=Array.isArray(a.gestureIssues)?a.gestureIssues.slice(0,8):[];b.criticWarningCounts=a.criticWarningCounts&&typeof a.criticWarningCounts==='object'?{...a.criticWarningCounts}:{};b.pushMode=a.pushMode??null;b.pushFallbackFrames=Number.isInteger(a.pushFallbackFrames)?a.pushFallbackFrames:0;b.pushReason=a.pushReason??null;b.shotMotives=a.shotMotives&&typeof a.shotMotives==='object'?{...a.shotMotives}:{};b.axisSide=a.axisSide??null;const acf=a.axisCrossFrames??0,cff=a.cameraFallbackFrames??0;if(!Number.isInteger(acf)||acf<0||acf>n||!Number.isInteger(cff)||cff<0||cff>n)throw Error('Ara audit invalid montage counters');b.axisCrossFrames=acf;b.cameraFallbackFrames=cff;b.cameraFallbackReasons=Array.isArray(a.cameraFallbackReasons)?a.cameraFallbackReasons.slice(0,8):[];b.cameraTransitionFrames=a.cameraTransitionFrames&&typeof a.cameraTransitionFrames==='object'?{...a.cameraTransitionFrames}:{};b.maxCameraDeltaMeters=Number.isFinite(a.maxCameraDeltaMeters)&&a.maxCameraDeltaMeters>=0&&a.maxCameraDeltaMeters<=100?a.maxCameraDeltaMeters:0;b.shotSizeFrames=a.shotSizeFrames&&typeof a.shotSizeFrames==='object'?{...a.shotSizeFrames}:{};b.shotScaleTransitions=Number.isInteger(a.shotScaleTransitions)&&a.shotScaleTransitions>=0?a.shotScaleTransitions:0;b.unmotivatedShotScaleJumps=Number.isInteger(a.unmotivatedShotScaleJumps)&&a.unmotivatedShotScaleJumps>=0?a.unmotivatedShotScaleJumps:0;b.lastShotSize=a.lastShotSize??null;b.visual45=a.visual45??null;",
   'QA unified checkpoint');
  s=replaceExact(s,"if(Array.isArray(p.physical)){",
   "if(p.procedural&&p.procedural.applied===false){b.gestureRigMissingFrames++;const msg=String(p.procedural.reason||p.procedural.status||'gesture-rig-missing');if(b.gestureIssues.length<8&&!b.gestureIssues.includes(msg))b.gestureIssues.push(msg);}if(Array.isArray(p.physical)){",
   'QA gesture record');
  s=replaceExact(s,"if(p.critic.warnings?.length)b.criticWarningFrames++;",
   "if(p.critic.warnings?.length){b.criticWarningFrames++;for(const w of p.critic.warnings)b.criticWarningCounts[w]=(b.criticWarningCounts[w]||0)+1;}if(p.cine){if(p.cine.shotSize){const ss=p.cine.shotSize;b.shotSizeFrames[ss]=(b.shotSizeFrames[ss]||0)+1;if(b.lastShotSize&&b.lastShotSize!==ss){b.shotScaleTransitions++;if((p.cine.scaleJump||0)>1&&!p.cine.scaleChangeMotivated)b.unmotivatedShotScaleJumps++;}b.lastShotSize=ss;}if(p.cine.motive)b.shotMotives[p.cine.motive]=(b.shotMotives[p.cine.motive]||0)+1;if(p.cine.axisSide===1||p.cine.axisSide===-1)b.axisSide=p.cine.axisSide;if(p.cine.axisCrossed)b.axisCrossFrames++;if(p.cine.fallback||p.cine.motive==='safe-fallback'){b.cameraFallbackFrames++;const fr=String(p.cine.fallbackReason||p.cine.axisReason||p.cine.pushReason||'safe-fallback');if(b.cameraFallbackReasons.length<8&&!b.cameraFallbackReasons.includes(fr))b.cameraFallbackReasons.push(fr);}if(p.cine.pushMode){b.pushMode=p.cine.pushMode;if(p.cine.pushFallback){b.pushFallbackFrames++;if(p.cine.pushReason)b.pushReason=p.cine.pushReason;}}if(p.cine.cameraTransition)b.cameraTransitionFrames[p.cine.cameraTransition]=(b.cameraTransitionFrames[p.cine.cameraTransition]||0)+1;if(Number.isFinite(p.cine.cameraDeltaMeters))b.maxCameraDeltaMeters=Math.max(b.maxCameraDeltaMeters,p.cine.cameraDeltaMeters);}",
   'QA camera record');
  return replaceExact(s,"return {version:46,visualProfile:","return {version:46,repair:'v46-r2-walk-continuity-1',gestureRigMissingFrames:rows.reduce((s,b)=>s+b.gestureRigMissingFrames,0),axisCrossFrames:rows.reduce((s,b)=>s+b.axisCrossFrames,0),cameraFallbackFrames:rows.reduce((s,b)=>s+b.cameraFallbackFrames,0),cameraTransitionFrames:rows.reduce((out,b)=>{for(const [k,v] of Object.entries(b.cameraTransitionFrames||{}))out[k]=(out[k]||0)+v;return out;},{}),shotSizeFrames:rows.reduce((out,b)=>{for(const [k,v] of Object.entries(b.shotSizeFrames||{}))out[k]=(out[k]||0)+v;return out;},{}),shotScaleTransitions:rows.reduce((n,b)=>n+(b.shotScaleTransitions||0),0),unmotivatedShotScaleJumps:rows.reduce((n,b)=>n+(b.unmotivatedShotScaleJumps||0),0),maxCameraDeltaMeters:Math.max(0,...rows.map(b=>b.maxCameraDeltaMeters||0)),visualProfile:",'QA repair marker');
 });
 // Build-time tests exercise the patched runtime and the real environment GLBs, not copied geometry.
 const test=String.raw`
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {loadAraEnvironment} from './vendor/ara-pilot/runtime/environment-v13.mjs';
import {travelGeometry,stageSlots,createAraTravel,pivotGoal} from './vendor/ara-pilot/runtime/travel-v18.mjs';
import {actualWindow,actualSceneTarget,destinationRoute} from './vendor/ara-pilot/runtime/destination-v40.mjs';
import {routeClear} from './vendor/ara-pilot/runtime/path-v24.mjs';
import {speechWindow,actingVoice,gestureAt,performGesture} from './vendor/ara-pilot/runtime/acting-v25.mjs';
import {makeCineShots,selectCineCandidate,trackSubjects,trackFrame,planTrack,planEstablishing,gestureFrame,planGestureShot,planPushTrack,samplePushTrack,planMotivatedCut,computeDialogueAxis,cameraAxisSide,resolveDialogueAxisState,planObjectReveal} from './vendor/ara-pilot/runtime/cine-v22.mjs';
import {cameraConstraints,cameraSubjects,chooseAraCamera} from './vendor/ara-pilot/runtime/camera-v17.mjs';
import {frameCritique} from './vendor/ara-pilot/runtime/critic-v29.mjs';
import {validateAraFilm} from './vendor/ara-pilot/runtime/timeline-v15.mjs';
import {sameGroup} from './vendor/ara-pilot/runtime/continuity-v37.mjs';
import {createPhysicalV30} from './vendor/ara-pilot/runtime/physical-v30.mjs';
import {visualPlan} from './vendor/ara-pilot/runtime/visual-v45.mjs';
const json=async p=>JSON.parse(await readFile(p,'utf8')),base='vendor/ara-pilot/pilot';
const catalogs={cast:await json(base+'/cast/catalog.json'),motion:await json(base+'/motion-v12/catalog.json'),env:await json(base+'/environments-v13/catalog.json')};
const ctx={window:{}};for(const p of ['motion-director.js','ara-director-v14.js'])vm.runInNewContext(await readFile('web/video-editor/'+p,'utf8'),ctx);
const plan=(t,d=16.5)=>ctx.window.AraDirectorV14.plan(t,d,catalogs,ctx.window.MotionDirector);
const control='Антон стоит в офисе у окна. Он поворачивается к камере, поднимает правую руку и говорит: “Сегодня всё изменится”. Затем делает шаг вперёд. Камера плавно приближается к его лицу.';
const past='Мужчина стоял в офисе. Он развернулся. Мужчина сказал: «Сегодня всё изменится». Затем он пошёл вперёд.';
const duoText='Мужчина стоял в офисе. Женщина посмотрела на него и спросила: «Ты готов?» Мужчина ответил: «Да».';
const a=plan(control),b=plan(past,11.4),duo=plan(duoText,12);
const continuation=plan('Мужчина идёт по офисному коридору. Тот же мужчина продолжает идти по тому же коридору. Мужчина делает ещё несколько шагов вперёд.',12);
const continued=continuation.beats.find(x=>/продолжает идти/i.test(x.text)),extraSteps=continuation.beats.find(x=>/делает ещё несколько шагов/i.test(x.text));
assert.ok(continued&&extraSteps,'continued walk beats parsed');
assert.equal(continued.motions[0],'quaternius_ual1_walk_loop','continued infinitive remains walking');
assert.equal(extraSteps.motions[0],'quaternius_ual1_walk_loop','step-count phrase remains walking');
assert.ok(sameGroup(continuation.beats[0],continued)&&sameGroup(continued,extraSteps),'continued walks retain one scene group');
const words=t=>(t.match(/[а-яёa-z0-9]+/giu)||[]).join(' ').toLowerCase();
assert.equal(words(a.beats.map(x=>x.text).join(' ')),words(control),'no loss/repetition of spoken words');
assert.equal(words(b.beats.map(x=>x.text).join(' ')),words(past),'past tense text');
// 1. Solo cast stays 1 actor; duo stays 2 distinct actors
assert.ok(a.beats.every(x=>x.cast.length===1&&x.cast[0]==='athletic-man'&&x.motions.length===1),'control Anton stays single actor');
assert.ok(b.beats.every(x=>x.cast.length===1&&x.cast[0]==='athletic-man'&&x.motions
.length===1),'solo past stays single actor');
assert.ok(duo.beats.every(x=>x.cast.length===2&&x.motions.length===2&&new Set(x.cast).size===2),'duo preserves 2 distinct actors');
assert.ok(duo.beats.some(x=>x.cast[0]==='businesswoman')&&duo.beats.some(x=>x.cast[0]==='athletic-man'),'duo speaker attribution');
validateAraFilm(a,16.5);validateAraFilm(b,11.4);validateAraFilm(duo,12);
assert.ok(sameGroup(a.beats[0],a.beats[1])&&sameGroup(duo.beats[0],duo.beats[1]),'continuity sameGroup for 1 and 2 actors');
// 2. Action order, direct speech gating (mouth moves ONLY during quote on speaker 0), and non-conflict
const turn=a.beats.find(x=>x.repairTurn),raise=a.beats.find(x=>x.repairRaise),walk=a.beats.find(x=>x.repairStep),push=a.beats.find(x=>x.repairPush);
assert.equal(turn?.repairTurn,'camera');assert.equal(raise?.repairRaise,'right');assert.equal(raise?.repairRaiseHeight,'normal');
assert.ok(turn.index<raise.index&&raise.index<walk.index&&walk.index<push.index,'sequential non-conflicting order');
const sw=speechWindow(raise,raise.end-raise.start);
assert.ok(sw&&sw.speaker===0&&sw.text==='Сегодня всё изменится','direct speech belongs to hero 0');
assert.equal(actingVoice(raise,Math.max(0,sw.start-.05),raise.end-raise.start,.85).energy,0,'mouth closed before quote');
assert.ok(actingVoice(raise,(sw.start+sw.end)/2,raise.end-raise.start,.85).speech.active,'mouth moves during quote');
assert.equal(actingVoice(raise,Math.min(raise.end-raise.start-.001,sw.end+.05),raise.end-raise.start,.85).energy,0,'mouth closed after quote');
for(const silentBeat of a.beats.filter(x=>x!==raise)){
 const v=actingVoice(silentBeat,(silentBeat.end-silentBeat.start)*.5,silentBeat.end-silentBeat.start,.9);
 assert.equal(v.energy,0,'non-speech beat '+silentBeat.index+' keeps mouth closed');assert.equal(v.speaker,null);
}
assert.equal(gestureAt(raise,.4,raise.end-raise.start)?.kind,'raise-right');
assert.ok(makeCineShots(5,'auto',{...raise,index:1,text:'Антон говорит: “Да”.',motions:['quaternius_ual1_idle_loop'],cast:['athletic-man'],audioWords:[{start:0,end:.3},{start:.4,end:.8},{start:1.2,end:2.0}]}).every(s=>s.focus===0),'solo speech never cuts to listener');
assert.ok(makeCineShots(push.end-push.start,'auto',push).every(s=>s.move==='push'));
assert.equal(speechWindow({text:'Он говорит, что увидел вывеску «Вход».'},4),null);
const negative=plan('Мужчина стоял в офисе. Он не поднимает руку. Он говорит: «Я повернулся».',9);
assert.ok(negative.beats.every(x=>!x.repairRaise&&!x.repairTurn&&x.cast.length===1));
// 3. Lighting stability check (deterministic constant scene-local plan)
const baseLight={exposure:.88,environment:.42,hemisphere:.30,key:1.1,rim:.45,fill:.38};
assert.equal(JSON.stringify(visualPlan(baseLight,true)),JSON.stringify(visualPlan(baseLight,true)),'indoor lighting plan is deterministic and stable');
// 4. Real office & basement GLB geometry + actor skeleton checks (static GLB rig; no GPU render)
globalThis.self=globalThis;globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});
const loader=new GLTFLoader(),load=async p=>{const x=await readFile(p);return loader.parseAsync(x.buffer.slice(x.byteOffset,x.byteOffset+x.byteLength),'');};
const env=await loadAraEnvironment(T,{loadAsync:load},base+'/environments-v13','env_office',{fetchJson:json,textureLoader:{loadAsync:async p=>{await readFile(p);return new T.Texture();}}});
const geo=travelGeometry(T,env),slots=env.manifest.characterSlots,officeWin=actualWindow(T,env);
assert.equal(officeWin?.id,'office_window','real office_window discovered');
assert.equal(a.beats[0].spatialTarget?.status,'resolved');assert.equal(a.beats[0].spatialTarget?.objectId,'office_window');
const {bounds:camBounds,obstacles:camObstacles}=cameraConstraints(T,env);
const ctxPts=[];for(const o of env.group.children){if(!o.visible)continue;if(!o.name.startsWith('prop_')&&!/window/i.test(o.name))continue;const bx=new T.Box3().setFromObject(o);if(!bx.isEmpty()){const c=bx.getCenter(new T.Vector3());ctxPts.push([c.x,c.y,c.z]);}}
for(const film of [a,b,duo]){
 const first=film.beats[0],target=first.spatialTarget?.mode==='stand_near'?actualSceneTarget(T,env,first.spatialTarget.kind):null;
 const staging=stageSlots(geo.bounds,geo.obstacles,slots,first,film.beats,target);
 assert.notEqual(staging.status,'blocked','real office staging');
 assert.equal(staging.positions.length,first.cast.length,'staging matches cast size');
 assert.ok(staging.positions.every(p=>routeClear([p,p],geo.bounds,geo.obstacles)));
 const actors=await Promise.all(first.cast.map(async(id,i)=>{
  const row=catalogs.cast.characters.find(c=>c.id===id),path=['athletic-man','businesswoman'].includes(id)?base+'/'+id+'-lod1.glb':base+'/cast/'+id+'-lod1.glb';
  assert.ok(row);const root=(await load(path)).scene;root.position.set(staging.positions[i][0],slots[i].position[1],staging.positions[i][1]);root.rotation.y=staging.yaws?.[i]??slots[i].facingYawRad;root.updateMatrixWorld(true);return {id,root,sample(){}};
 }));
 const physical=createPhysicalV30(T,{actors,env});
 for(const mode of ['auto','wide','medium','portrait']){
  const sh=chooseAraCamera(cameraSubjects(T,actors),mode,5.0,9/16,camBounds,camObstacles);
  assert.ok(sh&&sh.focus>=0&&sh.focus<actors.length,'camera safe for '+actors.length+' actor(s)');
 }
 let moved=false,turned=false,lastCam=null;
 for(const beat of film.beats){
  const ordered=beat.cast.map(id=>actors.find(x=>x.id===id));assert.ok(ordered.every(Boolean));
  const span=beat.end-beat.start;
  if(film===a&&beat.index===0){
   assert.equal(staging.status,'target-staged','Anton staged at office_window');
   const p0=staging.positions[0],y0=staging.yaws[0];
   assert.ok(Math.abs(p0[1]-officeWin.center[1])<=1.15&&Math.abs(p0[0]-officeWin.center[0])<=officeWin.width*.5+.15,'Anton positioned near office_window');
   assert.ok(routeClear([p0,[p0[0]+Math.sin(y0)*.75,p0[1]+Math.cos(y0)*.75]],geo.bounds,geo.obstacles),'free space ahead of gaze');
   const subjs=trackSubjects(T,ordered),est=planEstablishing(subjs,9/16,camBounds,camObstacles,ctxPts,film===a&&beat.cameraTurnSetup===true);
   assert.ok(est&&est.accepted&&est.bodyCoverage>=.62&&est.bodyCoverage<=1.32&&est.contextVisible>=2,'establishing shot readable + office context');
   assert.equal(frameCritique(subjs,est,9/16,false).warnings.length,0,'establishing shot 0 critic warnings');
   lastCam=est.position.slice();
  }
  const start=ordered[0].root.position.clone(),yaw=ordered[0].root.rotation.y;
  const route=createAraTravel(T,ordered,env,beat.motions,beat,beat.repairTurn==='camera'&&lastCam?{cameraPosition:lastCam}:null);
  if(beat.repairTurn){
   const cameraYaw=pivotGoal(yaw,'camera',[start.x,start.z],lastCam);
   const minTurn=film===a ? .55 : .2;
   assert.ok(Math.abs(Math.atan2(Math.sin(cameraYaw-yaw),Math.cos(cameraYaw-yaw)))>minTurn,'camera turn starts visibly off-axis');
   let prevY=yaw,maxStep=0;const turnFrames=Math.max(1,Math.ceil(span*30));
   for(let f=0;f<=turnFrames;f++){
    const t=span*f/turnFrames,out=route.apply(t,span);
    assert.ok(out[0]?.turn&&Math.abs(out[0].angularSpeed)<=2.401,'bounded turn rate');
    if(f>0)maxStep=Math.max(maxStep,Math.abs(ordered[0].root.rotation.y-prevY));
    prevY=ordered[0].root.rotation.y;
    const pc=physical.apply(beat,t,span,null);
    assert.ok(pc[0].residual===null||Math.abs(pc[0].residual)<=.035,'floor contact during turn');
   }
   assert.ok(maxStep<=2.4/30+.01,'smooth turn without frame jump');
   route.apply(span,span);
   if(film===a)assert.ok(Math.abs(Math.atan2(Math.sin(ordered[0].root.rotation.y-cameraYaw),Math.cos(ordered[0].root.rotation.y-cameraYaw)))<.04,'turn ends facing the actual camera');
   else assert.ok(Math.abs(ordered[0].root.rotation.y-yaw)>.2,'legacy past-tense turn remains visible');
   turned=true;
  }else{
   const end=route.apply(span,span);
   assert.equal(physical.apply(beat,span*.5,span,null).length,ordered.length,'physical proof matches cast');
   if(beat.repairForward){
    assert.ok(!end[0]?.blocked,'forward route unblocked');assert.ok(ordered[0].root.position.distanceTo(start)>.2,'position changes');moved=true;
    const samples=[];
    for(let i=0;i<=24;i++){const t=span*i/24;route.apply(t,span);samples.push({t,subjects:trackSubjects(T,ordered)});}
    const parts=planTrack(samples,0,9/16,camBounds,camObstacles);
    assert.ok(parts?.length,'R2 full-body walking camera coverage');
    for(let i=0;i<=60;i++){const t=span*i/60;route.apply(t,span);const part=parts.find(x=>t<x.end)||parts.at(-1);const fr=trackFrame(trackSubjects(T,ordered),part.candidate,9/16,camBounds,camObstacles);assert.ok(fr,'walking frame '+i);if(i===60)lastCam=fr.position.slice();}
    route.apply(span,span);
   }
  }
  if(film===a&&beat.repairRaise){
   const samples=[];
   for(let i=0;i<=8;i++){
    const t=span*i/8,copy=(await load(base+'/athletic-man-lod1.glb')).scene;
    copy.position.copy(ordered[0].root.position);copy.rotation.copy(ordered[0].root.rotation);copy.updateMatrixWorld(true);
    const g=performGesture(T,{
root:copy},beat,t,span);
    if(i===4){
     assert.equal(g?.applied,true);assert.equal(g?.side,'right');assert.equal(g?.height,'normal');
     assert.ok(g.elbowAngleDeg>=45&&g.elbowAngleDeg<=125,'bent elbow');
     assert.ok(g.handAboveShoulder>.05&&g.handAboveHead<=.08,'natural shoulder/head height');
    }
    samples.push(trackSubjects(T,[{id:'athletic-man',root:copy}]));
   }
   const gp=planGestureShot(samples,0,9/16,camBounds,camObstacles,0);
   assert.ok(gp&&gp.maxHandNDC<=.84,'gesture-safe speech camera');
   for(const s of samples){const fr=gestureFrame(s,gp,9/16,camBounds,camObstacles);assert.ok(fr);assert.equal(frameCritique(s,fr,9/16,true).warnings.length,0,'0 untouched-critic warnings on speech+arm beat');}
  }
  if(film===a&&beat.repairPush){
   const subjs=trackSubjects(T,ordered),pPlan=planPushTrack([subjs,subjs,subjs,subjs,subjs],0,9/16,camBounds,camObstacles,lastCam);
   assert.ok(pPlan?.mode==='continuous-push'&&pPlan.travel>=.72,'continuous smooth push-in planned');
   let prevP=null,prevD=null,maxStep=0,maxAng=0;const fovs=new Set();
   for(let i=0;i<=60;i++){
    const fr=samplePushTrack(pPlan,subjs,i/60,9/16,camBounds,camObstacles);
    assert.ok(fr&&fr.accepted);assert.equal(frameCritique(subjs,fr,9/16,false).warnings.length,0,'0 critic warnings on push frame '+i);
    fovs.add(fr.fov);
    const dv=fr.target.map((v,k)=>v-fr.position[k]),dn=Math.hypot(...dv),dir=dv.map(v=>v/dn);
    if(prevP){maxStep=Math.max(maxStep,Math.hypot(...fr.position.map((v,k)=>v-prevP[k])));maxAng=Math.max(maxAng,Math.acos(Math.max(-1,Math.min(1,dir.reduce((acc,v,k)=>acc+v*prevD[k],0)))));}
    prevP=fr.position;prevD=dir;
   }
   assert.ok(fovs.size===1&&maxStep<.06&&maxAng<.03,'constant FOV + smooth position/direction');
   const blockedObs=[...camObstacles,{min:pPlan.startPos.map(v=>v-.18),max:pPlan.startPos.map(v=>v+.18)}];
   assert.equal(samplePushTrack(pPlan,subjs,0,9/16,camBounds,blockedObs),null,'camera obstacle rejects the blocked push path');
   const rerouted=planPushTrack([subjs,subjs,subjs],0,9/16,camBounds,blockedObs);
   if(rerouted){for(let i=0;i<=24;i++)assert.ok(samplePushTrack(rerouted,subjs,i/24,9/16,camBounds,blockedObs),'rerouted push frame '+i+' remains clear');}
   else assert.equal(planMotivatedCut([subjs,subjs,subjs],0,9/16,camBounds,blockedObs)?.mode,'motivated-cut','blocked push uses motivated-cut fallback');
  }
 }
 if(film!==duo)assert.ok(moved&&turned,'office actual geometry and GLB bone root checks');
}
// 5. Approach window detour, missing window in basement, explicit overhead arm, and missing-bone honest QA reporting
const approachPlan=plan('Антон стоит в офисе. Затем он подходит к окну.',10);
assert.equal(approachPlan.beats.find(x=>x.spatialTarget?.mode==='approach')?.spatialTarget?.objectId,'office_window');
const detour=destinationRoute([0,.8],officeWin,geo.bounds,geo.obstacles,1.3,5.5,'window');
assert.ok(!detour.blocked&&detour.points.length>2&&routeClear(detour.points,geo.bounds,geo.obstacles,.36),'approach window detours around desk');
const basementEnv=await loadAraEnvironment(T,{loadAsync:load},base+'/environments-v13','env_basement',{fetchJson:json,textureLoader:{loadAsync:async p=>{await readFile(p);return new T.Texture();}}});
assert.equal(actualWindow(T,basementEnv),null,'no fake window in basement');
const bPlan=plan('Антон стоит в подвале у окна.',6);
assert.equal(bPlan.beats[0].spatialTarget?.status,'missing');assert.ok(bPlan.beats[0].warnings.some(w=>/окно/i.test(w)));
const overCopy=(await load(base+'/athletic-man-lod1.glb')).scene;overCopy.updateMatrixWorld(true);
const overRes=performGesture(T,{root:overCopy},{repairRaise:'right',repairRaiseHeight:'overhead',text:'Он поднимает правую руку над головой.',motions:['auto']},1,2);
assert.ok(overRes?.applied&&overRes.height==='overhead'&&overRes.handAboveHead>.14,'explicit overhead right arm raises above head');
const brokenCopy=(await load(base+'/athletic-man-lod1.glb')).scene;brokenCopy.getObjectByName('RightForeArm').name='MissingForeArm';
const brokenRes=performGesture(T,{root:brokenCopy},{repairRaise:'right',repairRaiseHeight:'normal',text:'Он поднимает правую руку.',motions:['auto']},1,2);
assert.ok(brokenRes?.applied===false&&brokenRes.status==='rig-missing'&&brokenRes.missingBones.includes('RightForeArm'),'missing target bone honestly reported');
// 6. Camera & Montage Step 1 regressions: 3+ dialogue beats axis lock, no random side flip, solo safety, motives, blocked-side fallback, determinism
{
 const dlgText='В офисе мужчина спросил: «Ты готов?» Женщина ответила: «Да, начинаем». Мужчина сказал: «Отлично». Женщина ответила: «Идём дальше».';
 const dlg1=plan(dlgText,18),dlg2=plan(dlgText,18);
 assert.equal(JSON.stringify(dlg1),JSON.stringify(dlg2),'montage plan is deterministic across repeated runs');
 assert.ok(dlg1.beats.length>=3,'3+ dialogue beats generated');
 assert.ok(dlg1.beats.every(x=>x.cast.length===2&&new Set(x.cast).size===2),'dialogue stays 2 distinct actors');
 const dActors=await Promise.all(dlg1.beats[0].cast.map(async(id,i)=>{
  const root=(await load(base+'/'+id+'-lod1.glb')).scene;
  root.position.set(i?1.3:-1.3,slots[i].position[1],.4);root.rotation.y=i?-.45:.45;root.updateMatrixWorld(true);
  return {id,root};
 }));
 const runDialoguePass=()=>{
  let st=null;const trace=[];
  for(const b of dlg1.beats){
   const ordered=b.cast.map(id=>dActors.find(x=>x.id===id));
   const subjs=cameraSubjects(T,ordered);
   const gKey='env_office:'+b.cast.slice().sort().join('|')+':0';
   st=resolveDialogueAxisState(st,gKey,subjs,b.cast);
   assert.ok(st&&st.side===1,'dialogue axis initialized and locked on side +1');
   const shots=makeCineShots(b.end-b.start,b.camera,b);
   assert.ok(shots.length>=1&&shots.length<=3,'bounded shot count without rapid cuts');
   for(const sh of shots){
    assert.ok(['establishing','action-track','dialogue-reverse','reaction','gesture-emphasis','object-reveal','motivated-push','safe-fallback','calm-hold'].includes(sh.motive),'formal shot motive: '+sh.motive);
    const sel=selectCineCandidate(chooseAraCamera,[subjs,subjs,subjs,subjs,subjs],sh,9/16,camBounds,camObstacles,st);
    assert.ok(sel&&sel.passed===5,'dialogue candidate passes all 5 poses');
    assert.equal(sel.axisCrossed,false,'no axis jump on dialogue beat '+b.index+' shot '+sh.index);
    assert.equal(sel.axisSide,st.side,'camera stays on locked 180-deg side');
    trace.push({beat:b.index,shot:sh.index,motive:sh.motive,angle:sel.options.angle,axisSide:sel.axisSide});
   }
  }
  return trace;
 };
 const t1=runDialoguePass(),t2=runDialoguePass();
 assert.deepEqual(t1,t2,'axis-aware dialogue camera selection is 100% deterministic');
 assert.ok(t1.length>=3&&t1.every(x=>x.axisSide===1),'3+ dialogue shots preserve exact same 180-deg side');
 assert.ok(t1.some(x=>x.motive==='dialogue-reverse'),'dialogue-reverse motive present in 2-actor dialogue');
 // Solo actor safety: never OTS/reverse/listener focus=1, no random side flip between calm beats
 const soloShots=a.beats.flatMap(b=>makeCineShots(b.end-b.start,b.camera,b));
 assert.ok(soloShots.every(sh=>sh.focus===0&&sh.motive!=='dialogue-reverse'),'solo actor never receives focus=1 or dialogue-reverse');
 const calmSolo=plan('Антон стоит в офисе. Он ждёт. Он спокоен. Он думает.',16);
 const calmAngles=calmSolo.beats.slice(1).map(b=>makeCineShots(b.end-b.start,'auto',b)[0]);
 assert.ok(calmAngles.every(sh=>sh.move==='hold'&&Math.sign(sh.preferredAngle)===1),'no random side flip or unmotivated push on calm solo beats');
 // Blocked locked side forces explicit honest safe-fallback axis crossing
 const fA=(await load(base+'/athletic-man-lod1.glb')).scene,fB=(await load(base+'/businesswoman-lod1.glb')).scene;
 fA.position.set(-1,0,0);fA.rotation.y=1.25;fA.updateMatrixWorld(true);
 fB.position.set(1,0,0);fB.rotation.y=-1.25;fB.updateMatrixWorld(true);
 const fSubjs=cameraSubjects(T,[{id:'athletic-man',root:fA},{id:'businesswoman',root:fB}]);
 const fAxis=resolveDialogueAxisState(null,'g',[fSubjs[0],fSubjs[1]],['athletic-man','businesswoman'],[0,1.5,2.0]);
 const blockLocked=[{min:[-3.8,0,.05],max:[3.8,3.0,3.2]}];
 const fbSel=selectCineCandidate(chooseAraCamera,[fSubjs,fSubjs,fSubjs,fSubjs,fSubjs],{shot:'medium',focus:0,hands:false,why:'speaker coverage',motive:'dialogue-reverse',preferredAngle:0},9/16,camBounds,blockLocked,fAxis);
 assert.ok(fbSel&&fbSel.axisCrossed===true&&fbSel.motive==='safe-fallback'&&fbSel.axisReason==='locked-side-blocked','blocked locked axis side produces explicit honest safe-fallback');
 // Object reveal requires real loaded object and valid unobstructed framing
 assert.equal(planObjectReveal([fSubjs[0]],null,9/16,camBounds,camObstacles),null,'object-reveal rejected when object not loaded');
}
console.log('PASS V46 R2 unified Stages 1-4 + Camera/Montage Step 1 calculated/static-GLB verification (no GPU/WebGL render claimed)');
`;
 const r=spawnSync(process.execPath,['--input-type=module','-e',test],{cwd:root,stdio:'inherit'});
 if(r.error||r.status!==0)throw Error('V46 R1 acceptance blocked: '+(r.error?.message||r.status));
 // Refresh the reviewed vendor payload manifest for changed runtime files before final bundling.
 const manifest=join(root,'vendor/ara-pilot/PAYLOAD-SHA256.txt'),rows=(await readFile(manifest,'utf8')).trimEnd().split('\n'),changed=new Set(['runtime/timeline-v15.mjs','runtime/pilot-runtime.mjs','runtime/studio-bridge.mjs','runtime/physical-v30.mjs','runtime/destination-v40.mjs','runtime/travel-v18.mjs','runtime/acting-v25.mjs','runtime/continuity-v37.mjs','runtime/cine-v22.mjs','runtime/camera-v17.mjs','runtime/critic-v29.mjs','runtime/visual-v45.mjs']);
 const updated=[];for(const line of rows){const [hash,path]=line.split('  payload/');if(changed.has(path)){updated.push(sha(await readFile(join(root,'vendor/ara-pilot',path)))+'  payload/'+path);changed.delete(path);}else updated.push(line);}
 if(changed.size)throw Error('V46 R1 missing payload hash records: '+[...changed].join(','));
 await writeFile(manifest,updated.join('\n')+'\n');
}

async function buildPinnedWithRepair(preview,root,env){
 const installer=join(preview,'scripts/install-ara-build.py'),original=await readFile(installer,'utf8'),anchor="        run('node','scripts/build.mjs')";
 const patched=replaceExact(original,anchor,"        run('node',os.environ['ARA_REPAIR_ENTRY'],'--apply-v46-repair')\n"+anchor,'temporary installer hook');
 try{await writeFile(installer,patched);exec('npm',['run','build'],preview,{...env,ARA_REPAIR_ENTRY:join(root,'scripts/build-integrated-beta.mjs')});}
 finally{await writeFile(installer,original);}
}

function actionRepair(text){
 const plain=String(text||'').replace(/«[^»]*»|“[^”]*”|"[^"]*"/g,m=>' '.repeat(m.length));
 const positive=rx=>{for(const m of plain.matchAll(rx)){const pre=plain.slice(Math.max(0,m.index-45),m.index);if(!/(?:^|[^а-яё])(?:не|хотел[аи]?|хочет|решил[аи]?|собирался|собирается|может|должен|должна)\s+(?:[а-яё]+\s+){0,2}$/iu.test(pre))return m;}return null;};
 const turn=positive(/(?:^|(?<=[^а-яё]))(?:поворачива(?:ется|ются|лся|лась)|повернул(?:ся|ась|ись)|разворачива(?:ется|ются|лся|лась)|развернул(?:ся|ась|ись))(?![а-яё])/giu);
 const raise=positive(/(?:^|(?<=[^а-яё]))(?:(?:высоко\s+)?(?:поднима(?:ет|ют|л|ла)|поднял[аи]?))\s+(?:(?:свою|одну)\s+)?(?:(?:правую|левую)\s+)?(?:руку|ладонь)(?:\s+(?:высоко|вверх|прямо))?(?:\s+(?:над\s+головой|выше\s+головы))?(?![а-яё])/giu);
 const raiseWindow=raise?plain.slice(Math.max(0,raise.index-25),raise.index+raise[0].length+28):'';
 const raiseOverhead=!!raise&&/(?:над\s+головой|выше\s+головы)/iu.test(raiseWindow);
 const speech=positive(/(?:^|(?<=[^а-яё]))(?:говорит|говорят|сказал[аи]?|произносит|произн[её]с(?:ла|ли)?|спрашивает|спросил[аи]?|отвечает|ответил[аи]?|шепчет|прошептал[аи]?|заявляет|заявил[аи]?)(?![а-яё])/giu);
 const push=positive(/(?:^|(?<=[^а-яё]))камера\s+(?:плавно\s+|медленно\s+)?(?:приближается|приблизилась|наезжает|подъезжает|движется\s+к)(?![а-яё])/giu);
 const forward=positive(/(?:^|(?<=[^а-яё]))(?:шаг(?:а|ов)?|шагнул[аи]?|шагает|пош[её]л|пошла|ид[её]т|ш[её]л|шла)\s+(?:прямо\s+)?впер[её]д(?![а-яё])/giu);
 const raiseSide=raise?(/левую/i.test(raise[0])?'left':'right'):null;
 return {turn:turn?(/(?:к|на)\s+камер/i.test(plain)?'camera':/налево|влево/i.test(plain)?'left':/направо|вправо/i.test(plain)?'right':'around'):null,raise:raiseSide,raiseHeight:raiseSide?(raiseOverhead?'overhead':'normal'):null,speech:speech&&/«[^»]+»|“[^”]+”|"[^"]+"/.test(text)?'speak':null,push:!!push,forward:!!forward,oneStep:!!forward&&/(?:делает|сделал[аи]?)\s+(?:один\s+)?шаг\s|шагнул[аи]?/i.test(plain)};
}

function splitRepairClauses(text){
 const masked=String(text).replace(/«[^»]*»|“[^”]*”|"[^"]*"/g,m=>' '.repeat(m.length));
 const rx=/(?:,\s*(?:и\s+|затем\s+|потом\s+)?|\s+(?:и|затем|потом)\s+)(?=(?:он\s+|она\s+)?(?:поворачива[а-яё]+|повернул[а-яё]+|разворачива[а-яё]+|развернул[а-яё]+|поднима(?:ет|ют|л|ла)\s+(?:(?:правую|левую|свою)\s+)*руку|поднял[аи]?\s+(?:(?:правую|левую|свою)\s+)*руку|говорит|сказал[аи]?|произносит|произн[её]с(?:ла|ли)?|делает\s+шаг|сделал[аи]?\s+шаг|шагнул[аи]?|подходит|подош[её]л|подошла|пош[её]л|ид[её]т|пошла|отвечает|спрашивает|кивает|кивнул[аи]?|помахал[аи]?|машет)(?![а-яё]))/giu;
 const matches=[...masked.matchAll(rx)];let out=String(text);
 for(const m of matches.reverse()){
  const preceding=masked.slice(0,m.index).trimEnd();
  if(/[.!?…;]$/.test(preceding))continue;
  const clause=preceding.split(/[.!?…;,]/).at(-1)||'';
  const next=masked.slice(m.index+m[0].length);
  // A raised hand may accompany the following direct speech, rather than reset before it.
  if(actionRepair(clause).raise&&/^(?:он\s+|она\s+)?(?:говорит|сказал[аи]?|произносит|произн[её]с(?:ла|ли)?|отвечает|спрашивает)/iu.test(next))continue;
  const original=out.slice(m.index,m.index+m[0].length);
  out=out.slice(0,m.index)+'. '+original.replace(/^,\s*/,'').trimStart()+out.slice(m.index+m[0].length);
 }
 return out;
}

function pivotGoal(yaw,kind,actorPos=null,cameraPos=null){
 let target=kind==='left'?yaw+Math.PI/2:kind==='right'?yaw-Math.PI/2:kind==='around'?yaw+Math.PI:0;
 if(kind==='camera'){
  const ax=Array.isArray(actorPos)?actorPos[0]:actorPos?.x;
  const az=Array.isArray(actorPos)?(actorPos.length>=3?actorPos[2]:actorPos[1]):actorPos?.z;
  const cx=Array.isArray(cameraPos)?cameraPos[0]:cameraPos?.x;
  const cz=Array.isArray(cameraPos)?(cameraPos.length>=3?cameraPos[2]:cameraPos[1]):cameraPos?.z;
  if([ax,az,cx,cz].every(Number.isFinite)&&Math.hypot(cx-ax,cz-az)>.05)target=Math.atan2(cx-ax,cz-az);
  else target=0;
 }
 return yaw+Math.atan2(Math.sin(target-yaw),Math.cos(target-yaw));
}

function pivotSample(from,to,t,span,maxRate=2.4){
 const duration=Math.max(.001,Number.isFinite(span)?span:.001);
 const u=Math.max(0,Math.min(1,t/duration)),smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
 const rawDelta=to-from,maxDelta=Math.max(.001,maxRate)*duration/1.5;
 const delta=Math.abs(rawDelta)>maxDelta?Math.sign(rawDelta)*maxDelta:rawDelta;
 const yaw=from+delta*smooth(u);
 const angularSpeed=(delta/duration)*6*u*(1-u);
 const turnScale=Math.min(1,Math.abs(delta)/1.05);
 const weight=Math.abs(delta)<.03?0:(.18+.44*turnScale)*smooth(u/.18)*smooth((1-u)/.18);
 return {yaw,targetYaw:to,angularSpeed,rateLimited:Math.abs(rawDelta)>maxDelta+1e-6,weight,clipTime:u*Math.min(1.25,Math.max(.5,duration))};
}

function stageSlots(bounds,obstacles,slots,first,beats,target=null){
 const count=Math.min(2,Math.max(1,first.cast.length));
 const positions=slots.slice(0,count).map(s=>[s.position[0],s.position[2]]);
 const cameraTurnActor=beats.some((b,i)=>i>0&&b.repairTurn==='camera'&&b.cast?.[0]===first.cast[0]);
 const yaws=slots.slice(0,count).map((s,i)=>s.facingYawRad+(i===0&&cameraTurnActor ? .72 : 0));
 const reqFor=(i,initialYaw)=>{
  const id=first.cast[i];let yaw=initialYaw;
  for(const beat of beats){
   const a=beat.cast.indexOf(id);
   if(a<0)continue;
   if(a===0&&beat.repairTurn){yaw=pivotGoal(yaw,beat.repairTurn);continue;}
   if(araTravelSpeed(beat.motions[a])>0)return {yaw,speed:araTravelSpeed(beat.motions[a]),forward:a===0&&beat.repairForward,step:a===0&&beat.repairStep};
  }
  return null;
 };
 const boxes=p=>({min:p.map(v=>v-.36),max:p.map(v=>v+.36)});
 const valid=(p,i,other,yaw=yaws[i])=>{
  const blocker=other?[...obstacles,boxes(other)]:obstacles;
  if(!routeClear([p,p],bounds,blocker))return false;
  const r=reqFor(i,yaw);if(!r)return true;
  const front=[Math.sin(r.yaw),Math.cos(r.yaw)],route=planAraTravel(p,front,bounds,blocker,r.speed,r.step?.65:4,.36,r.forward?[0,.12,-.12,.24,-.24]:null);
  return !route.blocked&&route.length>=(r.step?.5:.65);
 };
 const nearSlotChoices=base=>{
  const out=[];
  for(let x=-15;x<=15;x++)for(let z=-15;z<=15;z++){
   const p=[base[0]+x*.2,base[1]+z*.2];
   if(routeClear([p,p],bounds,obstacles))out.push({p,cost:(x*x+z*z)*.04});
  }
  return out.sort((a,b)=>a.cost-b.cost).slice(0,96);
 };
 const safeFallback=(statusOverride=null,targetInfo=null)=>{
  if(count===1){
   if(valid(positions[0],0,null,yaws[0]))return {positions,yaws,status:statusOverride||'authored',target:targetInfo};
   for(const a of nearSlotChoices(positions[0]))if(valid(a.p,0,null,yaws[0]))return {positions:[a.p],yaws,status:statusOverride||'collision-checked-restaging',cost:a.cost,target:targetInfo};
   return {positions,yaws,status:'blocked',target:targetInfo};
  }
  if(valid(positions[0],0,positions[1],yaws[0])&&valid(positions[1],1,positions[0],yaws[1]))return {positions,yaws,status:statusOverride||'authored',target:targetInfo};
  const choices=positions.map(nearSlotChoices);
  let best=null,score=Infinity;
  for(const a of choices[0])for(const b of choices[1]){
   const cost=a.cost+b.cost;
   if(cost>=score||!valid(a.p,0,b.p,yaws[0])||!valid(b.p,1,a.p,yaws[1]))continue;
   best=[a.p,b.p];score=cost;
  }
  return best?{positions:best,yaws,status:statusOverride||'collision-checked-restaging',cost:score,target:targetInfo}:{positions,yaws,status:'blocked',target:targetInfo};
 };
 if(first?.spatialTarget?.mode==='stand_near'){
  if(!target||!Array.isArray(target.center)||!Array.isArray(target.normal)){
   return safeFallback('target-missing-safe-fallback',{kind:first.spatialTarget.kind,status:'missing',objectId:null});
  }
  const nLen=Math.hypot(target.normal[0],target.normal[1])||1;
  const nx=target.normal[0]/nLen,nz=target.normal[1]/nLen;
  const rx=nz,rz=-nx,inwardYaw=Math.atan2(nx,nz);
  const halfDepth=Number.isFinite(target.halfDepth)?target.halfDepth:0;
  const halfSpan=Math.min(1.55,Math.max(.25,(Number.isFinite(target.width)?target.width:1.2)*.5-.1));
  const sides=[0];for(let k=1;k*.25<=halfSpan+.01;k++)sides.push(-k*.25,k*.25);
  const targetChoices=[];
  for(const d of [.55,.70,.85,1.05])for(const side of sides){
   const p=[target.center[0]+nx*(halfDepth+d)+rx*side,target.center[1]+nz*(halfDepth+d)+rz*side];
   if(!routeClear([p,p],bounds,obstacles))continue;
   const offsetYaw=side<-.15?-.45:side>.15?.45:-.35;
   const baseYaw=Math.atan2(Math.sin(inwardYaw+offsetYaw),Math.cos(inwardYaw+offsetYaw));
   const yaw=baseYaw+(cameraTurnActor ? .72 : 0);
   const gazeClear=routeClear([p,[p[0]+Math.sin(yaw)*.75,p[1]+Math.cos(yaw)*.75]],bounds,obstacles);
   const inwardClear=routeClear([p,[p[0]+nx*.75,p[1]+nz*.75]],bounds,obstacles);
   const distSlot=Math.hypot(p[0]-positions[0][0],p[1]-positions[0][1]);
   const cost=(gazeClear?0:40)+(inwardClear?0:25)+Math.abs(d-.70)*4+Math.abs(side)*.4+distSlot*.12;
   targetChoices.push({p,yaw,d,gazeClear,inwardClear,cost});
  }
  targetChoices.sort((a,b)=>a.cost-b.cost);
  if(count===1){
   for(const a of targetChoices){
    if(!valid(a.p,0,null,a.yaw))continue;
    return {positions:[a.p],yaws:[a.yaw],status:'target-staged',cost:a.cost,target:{kind:target.kind,status:'staged',objectId:target.id||null,distance:a.d,frontClear:a.gazeClear&&a.inwardClear}};
   }
   return safeFallback('target-blocked-safe-fallback',{kind:target.kind,status:'blocked',objectId:target.id||null});
  }
  const partnerChoices=nearSlotChoices(positions[1]);
  let best=null,bestScore=Infinity;
  for(const a of targetChoices.slice(0,48))for(const b of partnerChoices){
   if(Math.hypot(a.p[0]-b.p[0],a.p[1]-b.p[1])<1.0)continue;
   const score=a.cost+b.cost;
   if(score>=bestScore||!valid(a.p,0,b.p,a.yaw)||!valid(b.p,1,a.p,yaws[1]))continue;
   best={positions:[a.p,b.p],yaws:[a.yaw,yaws[1]],status:'target-staged',cost:score,target:{kind:target.kind,status:'staged',objectId:target.id||null,distance:a.d,frontClear:a.gazeClear&&a.inwardClear}};
   bestScore=score;
  }
  if(best)return best;
  return safeFallback('target-blocked-safe-fallback',{kind:target.kind,status:'blocked',objectId:target.id||null});
 }
 return safeFallback();
}

async function main(){
 const root=await realpath(process.cwd());
 const embedded=!process.env.ARA_PREVIEW_CHECKOUT;
 const preview=await realpath(resolve(process.env.ARA_PREVIEW_CHECKOUT||join(root,'renderer-v46')));
 if(embedded){
  if(preview!==join(root,'renderer-v46'))throw Error('Unexpected embedded renderer path');
  await verifyEmbeddedTree(preview,root);
  if(!((await readFile(join(preview,'package-lock.json'))).equals(await readFile(join(root,'package-lock.json')))))throw Error('Embedded dependency lock differs');
 }else{
  if(preview===root||preview.startsWith(root+'/')||root.startsWith(preview+'/'))throw Error('Separate checkout required');
  if(git(['rev-parse','HEAD'],preview)!==PREVIEW_SHA||git(['status','--porcelain'],preview))throw Error('Preview checkout must match pinned SHA and be clean');
 }
 const env={...process.env,WORKERS_CI_BRANCH:'fix/human-v2-android-pilot',CF_PAGES_BRANCH:'fix/human-v2-android-pilot'};
 await withAssembledHumanSources(preview,()=>buildPinnedWithRepair(preview,root,env));
 const source=join(preview,'dist/client'),ed=join(source,'video-editor');
 const read=name=>readFile(join(ed,name),'utf8');
 validateArtifact(...await Promise.all(['motion-shell.asset','motion-lab-ui.js','motion-offline-export.js','motion-assets.bundle.js'].map(read)));
 if(embedded)await verifyEmbeddedTree(preview,root);
 else if(git(['status','--porcelain'],preview))throw Error('Preview installer did not restore sources');
 // The production server, app, account and payment bundles are built exclusively from this checkout.
 exec('node',['scripts/build.mjs'],root);
 const target=join(root,'dist/client'),stage=join(root,'dist/.video-beta-stage'),dest=join(target,'video-beta');
 if(await exists(dest))throw Error('Existing beta path; refusing to overwrite');
 await mkdir(stage,{recursive:false});
 try{
  for(const d of roots){const p=join(source,d);if(!await exists(p)){if(d==='video-editor'||d==='integrated-pilot')throw Error('Required V46 assets missing: '+d);continue;}await walk(p);await cp(p,join(stage,d),{recursive:true,errorOnExist:true,force:false});}
  for(const f of styles){const p=join(source,f),s=await lstat(p);if(!s.isFile()||s.isSymbolicLink())throw Error('Invalid stylesheet');await cp(p,join(stage,f),{errorOnExist:true,force:false});}
  // Fail closed on the exact catalogs requested by the Ara runtime.
  for(const [path,key] of araCatalogs)validateAraCatalog(path,key,JSON.parse(await readFile(join(stage,'integrated-pilot',path),'utf8')));
  const files=await walk(stage),inventory=[];
  for(const p of files){
   let b=await readFile(p);
   if(['.js','.mjs','.css','.asset','.html','.json','.gltf'].includes(extname(p))){const before=b.toString('utf8'),after=rebaseStaticUrls(before);if(after!==before){await writeFile(p,after);b=Buffer.from(after);}}
   if(b.length>25*1024*1024)throw Error('Cloudflare static file exceeds 25 MiB: '+p);
   inventory.push({path:relative(stage,p),bytes:b.length,sha256:sha(b)});
  }
  const count=(await walk(target)).length+files.length+2;
  if(count>20000)throw Error('Cloudflare Free static asset count exceeded: '+count);
  const manifest=JSON.stringify({version:46,source:PREVIEW_SHA,files:inventory});
  await writeFile(join(stage,'inventory.json'),manifest);
  await writeFile(join(stage,'availability.json'),JSON.stringify({version:46,source:PREVIEW_SHA,profile:'experimental',inventorySha256:sha(manifest)}));
  // Atomic directory rename: no availability marker until every asset passes.
  const shellPath=join(target,'studio-shell.asset'),shell=await readFile(shellPath,'utf8'),anchor='id="video-beta-link"';
  if(shell.split(anchor).length!==2)throw Error('Missing beta entry anchor');
  await rename(stage,dest);
  await writeFile(shellPath,shell.replace(anchor,anchor+' data-beta-source="'+PREVIEW_SHA+'"'));
  console.log('PASS staged V46 renderer assets:',files.length,'total static files:',count);
 }finally{await rm(stage,{recursive:true,force:true});}
}
if(process.argv.includes('--self-test'))console.log('PASS '+fixtures()+' integration packaging assertions');
else if(process.argv.includes('--apply-v46-repair'))await applyV46Repair(process.cwd());
else await main();

