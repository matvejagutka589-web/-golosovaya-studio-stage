// Read-only preflight for the no-metered-AI pipeline.
// Never starts inference, never mutates project state, and never charges money.
import {stat} from 'node:fs/promises';
import {reviewClipSources} from './editorial-media.mjs';
const busyStatuses=new Set(['SUBMITTING','SPEAKING','QUEUED','PROCESSING','CHECKING','TRANSCRIBING','UPLOADING']);
const validProject=id=>typeof id==='string'&&/^[\w-]{10,80}$/.test(id);
const validIndex=i=>Number.isInteger(i)&&i>=0&&i<=2;
const validCount=n=>Number.isInteger(n)&&n>=1&&n<=10;
async function fileAvailable(filename,{checkFile=stat}={}){
 if(typeof filename!=='string'||!filename.startsWith('/'))return false;
 try{const record=await checkFile(filename);return record.isFile()&&record.size>=80;}
 catch{return false;}
}
export async function inspectProjectForRender({project,conceptIndex,sceneCount,asrInstalled=false,
 renderBusy=false,subtitles=true,allowRobotVoice=false,checkFile=stat}={}){
 if(!validProject(project?.id)||!validIndex(conceptIndex)||!validCount(sceneCount))
  throw Error('Неверный идентификатор проекта или параметры сцен');
 const entries=[];
 const voiceExists=await fileAvailable(project.files?.voice,{checkFile});
 const robotic=voiceExists&&project.voiceSource==='espeak-ng';
 const voiceReady=voiceExists&&(!robotic||allowRobotVoice);
 entries.push({
  id:'voice',ready:voiceReady,
  detail:!voiceExists?'Передай качественную озвучку из основной «Голосовой»':
   robotic&&!allowRobotVoice?'Озвучка тестовая. Для неё требуется явное разрешение; лучше использовать «Голосовую».':
   robotic?'Тестовый роботизированный голос разрешён':'Озвучка из «Голосовой» или свой голос готовы'
 });
 const indices=Array.from({length:sceneCount},(_,i)=>conceptIndex+'-'+i);
 const statuses=await Promise.all(indices.map(async key=>({
  key,present:await fileAvailable(project.clips?.[key]?.path,{checkFile})
 })));
 const missing=statuses.filter(x=>!x.present).map(x=>Number(x.key.split('-')[1])+1);
 entries.push({id:'scenes',ready:missing.length===0,
  detail:missing.length?'Нет кадров для сцен: '+missing.join(', '):'Все '+sceneCount+' сцен готовы',
  missingSceneNumbers:missing});
 const captionsReady=!subtitles||Boolean(project.files?.subtitle&&await fileAvailable(project.files.subtitle,{checkFile}))||
  Boolean(asrInstalled&&(Number(project.asrJob?.attempts)||0)<2);
 entries.push({
  id:'subtitles',ready:captionsReady,
  detail:!subtitles?'Субтитры выключены':project.files?.subtitle&&await fileAvailable(project.files.subtitle,{checkFile})?
   'Субтитры уже загружены':!asrInstalled?'Whisper не установлен на сервере':
   (Number(project.asrJob?.attempts)||0)>=2?'Лимит распознаваний исчерпан':'Whisper создаст субтитры автоматически'
 });
 const attempts=Number(project.job?.attempts)||0;
 const idle=!renderBusy&&!busyStatuses.has(project.job?.status)&&attempts<3;
 entries.push({
  id:'montage',ready:idle,
  detail:renderBusy||busyStatuses.has(project.job?.status)?'Сервер занят обработкой':
   attempts>=3?'Лимит монтажей исчерпан — 3 попытки на проект':'FFmpeg готов, осталось попыток: '+(3-attempts)
 });
 const archives=indices.map(x=>project.clips?.[x]).filter(x=>x?.source==='commons'||x?.source==='commons-video'||x?.source==='parallax'&&x?.originSource==='commons');
 const attribution=archives.filter(x=>x?.attributionRequired||/^CC BY\b/i.test(x?.license||''));
 const illustrations=indices.map(x=>project.clips?.[x]).filter(x=>x?.source==='user-declared-ai-illustration');
 entries.push({
  id:'rights',ready:true,
  detail:(attribution.length?'Использованы CC BY изображения: добавь авторов и ссылки из списка источников. ':archives.length?'Проверь достоверность архивных материалов. ':'')+
    (illustrations.length?'AI-иллюстрации ('+illustrations.length+'): не выдавай за подлинные фото. Проверь визуальные ошибки и права модели. ':'')+
    (!archives.length&&!illustrations.length?'Учитывай права на все добавленные изображения':''),
  requiresAttribution:attribution.length>0,
  aiIllustrationCount:illustrations.length
 });
 // V30 distinguishes validated media from independently verified diffusion.
 const motion={accepted:[],needsReview:[],stillIllustrations:[],ordinaryVideos:[],missing:missing.slice()};
 for(const {key,present} of statuses){
  if(!present)continue;
  const clip=project.clips[key],number=Number(key.split('-')[1])+1;
  if(clip.source==='wan-image-to-video'){
   motion.accepted.push(number);
   if(clip.motionQuality?.status!=='PASS')motion.needsReview.push(number);
  }else if(clip.format==='mp4')motion.ordinaryVideos.push(number);
  else if(['original-illustration','user-declared-ai-illustration'].includes(clip.source))motion.stillIllustrations.push(number);
 }
 entries.push({id:'motion',ready:true,requiresReview:motion.needsReview.length>0||motion.stillIllustrations.length>0,
  detail:'Импортировано AI-видео: '+motion.accepted.length+'; неподвижных иллюстраций: '+motion.stillIllustrations.length+
   (motion.needsReview.length?'; требуют внимания: '+motion.needsReview.join(', '):'')+
   '. Исполнение нейросети и художественное качество не подтверждаются автоматически.',
  ...motion});
 const editorial=reviewClipSources(indices.map(key=>project.clips?.[key]));
 entries.push({id:'editorial',ready:true,requiresReview:editorial.warnings.length>0,
  detail:editorial.warnings.length?editorial.warnings.join('. '):
   'Технических признаков повторяющихся архивных кадров и схем не обнаружено; достоверность проверяется отдельно',
  diagramSceneNumbers:editorial.diagramSceneNumbers,
  originalArtSceneNumbers:editorial.originalArtSceneNumbers,
  duplicateSceneNumbers:editorial.duplicateSceneNumbers
 });
 const ready=entries.every(x=>x.ready);
 const blocker=entries.find(x=>!x.ready);
 return {
  ready,projectId:project.id,conceptIndex,sceneCount,stages:entries,
  missingSceneNumbers:missing,
  motionReadiness:motion,
  nextAction:blocker?.id||'render',
  nextInstruction:blocker?.detail||'Можно запускать Whisper и FFmpeg для готового MP4.',
  renderAttemptsRemaining:Math.max(0,3-attempts),
  externalAIRequestsRequired:0,
  paidAIRequired:false,
  note:'Готовность означает техническую возможность сборки, а не проверку достоверности истории или творческого качества.'
 };
}
