// Portable Z-Image-Turbo GPU kit. No AI API calls or owner-funded GPU.
(function(global){
'use strict';
const SCHEMA='studio-gpu-kit-v1',MODEL='Tongyi-MAI/Z-Image-Turbo';
const enc=new TextEncoder();
const clean=(v,max)=>String(v||'').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,max);
function crc32(data){
 let v=0xffffffff;
 for(const b of data){v^=b;for(let i=0;i<8;i++)v=(v>>>1)^((v&1)?0xedb88320:0);}
 return (v^0xffffffff)>>>0;
}
// The first-frame QUALITY determines the ceiling for all later video animation.
// Prompts specify physical subjects, photo-real surface detail, composition,
// historical props and coherent visual direction rather than generic "4k".
const photoLanguage=Object.freeze([
 '85mm tight emotional close-up. Keep the primary face or key object fully readable in the first second.',
 '50mm dynamic medium shot, one visible subject action with hands and objects, room for physical motion.',
 '28mm cinematic environmental shot with deep foreground, middle distance and historically credible background.',
 '65mm detail shot with selective depth of field, important physical evidence or expressive emotion.',
 '35mm decisive documentary moment. Keep the moving subject within the safe center of a 9:16 frame.'
]);
function scrubNames(value){
 return clean(value,1100)
  .replace(/\b(?:yuri|yuriy|yury|iuri)\s+gagarin\b/gi,'a Soviet cosmonaut in the depicted era')
  .replace(/\b(?:joseph|iosif|josef)\s+stalin\b/gi,'a Soviet statesman in the depicted era')
  .replace(/(?:юрий|юрия)\s+гагарин(?:а|ым)?/gi,'советский космонавт в эпохе сюжета')
  .replace(/(?:иосиф|иосифа)\s+сталин(?:а|ым)?/gi,'советский государственный деятель')
  .replace(/\b(?:18|19|20)\d{2}\b/g,'the historical era depicted');
}
function makePrompt(scene,topic,world,index,style){
 const shot=scrubNames(scene?.shot),visual=scrubNames(scene?.prompt);
 if(shot.length<15&&visual.length<15)throw Error('Сцене '+(index+1)+' нужен подробный промпт.');
 const subject=visual||shot;
 const pose=photoLanguage[index%photoLanguage.length];
 return clean([
  'CINEMATIC PHOTOREALISTIC HISTORICAL FILM STILL, not a drawing or graphic design, single vertical 9:16 image.',
  'Practical set, documentary credibility, expressive human action in a believable physical environment.',
  'Shot: '+pose,
  'Story context: '+scrubNames(topic)+'.',
  'Consistent production design across adjacent scenes: '+scrubNames(world)+'.',
  'Art direction: '+scrubNames(style)+'.',
  'Specific visible action and subject: '+subject+'.',
  shot&&shot!==visual?'Action and camera blocking: '+shot+'.':'',
  'Analog cinema realism: fine skin pores, natural wrinkles and hair strands, believable cloth stitching and folds, scratched period-correct metal and glass, atmospheric depth.',
  'Physically motivated light with controlled highlight rolloff, deep but detailed shadows, restrained complementary color palette, subtle realistic 35mm film grain. Preserve fine natural detail; no plastic skin.',
  'The exact historical time period must be coherent in clothing, technology, architecture and vehicles; avoid generic fantasy or contemporary artifacts.',
  'Place clear foreground, middle distance and background; maintain a clean silhouette, correct perspective, hands with five fingers and realistic eyes, no limbs cropped or deformed.',
  'Premium dramatic visual hierarchy. Frame the main face or key action in the central safe region for vertical video. One single still, not a poster, montage or collage.',
  'No extra people, captions, dates, titles, signatures, watermarks, text or logos.',
  'It is an illustrative reconstruction, not an authenticated historical photograph.'
 ].filter(Boolean).join(' '),2300);
}

function manifest(model){
 if(!model||!/^[\w-]{10,80}$/.test(model.id||''))
  throw Error('Выбери действующий проект Studio.');
 const concept=Number(model.director),sceneList=model.concepts?.[concept]?.scenes;
 if(!Number.isInteger(concept)||concept<0||concept>2||!Array.isArray(sceneList)||sceneList.length<1||sceneList.length>10)
  throw Error('GPU-пакет принимает 1–10 сцен из выбранной раскадровки.');
 const topic=clean(model.topic,180),style=clean(model.style||'cinematic',35);
 const world=clean(model.concepts?.[concept]?.world||'',450);
 const base=crc32(enc.encode(model.id+'|'+concept+'|'+topic))%1_700_000_000+100000;
 return {
  schema:SCHEMA,model:MODEL,license:'Apache-2.0',
  engine:'bring-your-own-GPU',noPaidApi:true,ownerGpuChargesAuthorized:false,
  projectId:model.id,conceptIndex:concept,topic,style,world,
  width:720,height:1280,numInferenceSteps:9,guidanceScale:0,
  scenes:sceneList.map((scene,index)=>({
   index,file:'scene_'+String(index+1).padStart(2,'0')+'.png',
   prompt:makePrompt(scene,topic,world,index,style),
   seed:(base+index*7919)%2147483646+1
  })),
  notice:'AI illustrations, not archival photos. Verify history and usage rights.'
 };
}
function encode(text){return enc.encode(text);}
function join(parts){
 const length=parts.reduce((n,p)=>n+p.length,0),bytes=new Uint8Array(length);
 let at=0;for(const chunk of parts){bytes.set(chunk,at);at+=chunk.length;}
 return bytes;
}
function zipFiles(files,{batch=false}={}){
 if(!Array.isArray(files)||files.length<1||files.length>(batch?32:6))throw Error('Неверный список файлов для ZIP.');
 let offset=0;const locals=[],directories=[];
 for(const [name,content] of files){
  if(!/^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/.test(name))throw Error('Неверное имя файла в ZIP.');
  const filename=encode(name),data=content instanceof Uint8Array?content:encode(String(content));
  if(data.length>2_000_000)throw Error('Слишком большой файл GPU-пакета.');
  const crc=crc32(data);
  const header=new Uint8Array(30+filename.length),h=new DataView(header.buffer);
  h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,0x0800,true);
  h.setUint32(14,crc,true);h.setUint32(18,data.length,true);h.setUint32(22,data.length,true);
  h.setUint16(26,filename.length,true);header.set(filename,30);
  locals.push(header,data);
  const dir=new Uint8Array(46+filename.length),d=new DataView(dir.buffer);
  d.setUint32(0,0x02014b50,true);d.setUint16(4,20,true);d.setUint16(6,20,true);
  d.setUint16(8,0x0800,true);d.setUint32(16,crc,true);
  d.setUint32(20,data.length,true);d.setUint32(24,data.length,true);
  d.setUint16(28,filename.length,true);d.setUint32(42,offset,true);
  dir.set(filename,46);directories.push(dir);
  offset+=header.length+data.length;
  if(offset>24*1024*1024)throw Error('GPU-пакет превышает 24 МБ.');
 }
 const center=join(directories),end=new Uint8Array(22),e=new DataView(end.buffer);
 e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);
 e.setUint32(12,center.length,true);e.setUint32(16,offset,true);
 return join([...locals,center,end]);
}
const readme=[
 'STUDIO Z-IMAGE-TURBO GPU KIT',
 '================================',
 'Optional bring-your-own-GPU mode. NOT a free GPU service.',
 'Your own Nvidia CUDA device with about 16GB VRAM is recommended.',
 'Studio Railway does not run this script or pay any GPU bills.',
 'Z-Image-Turbo model license: Apache-2.0.',
 'Official source: https://huggingface.co/Tongyi-MAI/Z-Image-Turbo',
 '',
 '1. Extract the three included files on your GPU machine.',
 '2. Install Python 3.11+, a compatible Nvidia driver and CUDA PyTorch.',
 '3. Run: pip install git+https://github.com/huggingface/diffusers transformers accelerate safetensors pillow',
 '4. Run: python gpu-zimage-runner.py --dry-run (validate without GPU calls).',
 '5. Run: python gpu-zimage-runner.py --candidates 1 (one GPU attempt per scene, safest for free compute).',
 '   Optionally set --candidates 2 or 3 ONLY if you explicitly authorize more GPU work for technical reranking.',
 '6. Inspect scene_XX.png files plus studio-image-quality.json in studio-gpu-outputs/.',
 '   Technical scoring rejects blank and near-duplicate images; it does NOT verify faces or beauty.',
 '7. In Studio, select studio-gpu-manifest.json plus selected scene_01.png etc.',
 '8. Approve each image. Studio also filters empty or duplicated photos and fills only vacant scenes.',
 '',
 'First run downloads model weights from official sources.',
 'The included runner intentionally refuses GPUs below 14GB VRAM.',
 'AI illustrations are not authentic historical archival images.',
 'No Studio access secret, token or payment information is in the ZIP.'
].join('\n')+'\n';
function packageKit(model,runner){
 if(typeof runner!=='string'||runner.length<1300||runner.length>30000||
    !runner.includes('Tongyi-MAI/Z-Image-Turbo')||!runner.includes('ZImagePipeline'))
  throw Error('Не удалось получить проверенный GPU-скрипт.');
 const m=manifest(model);
 const bytes=zipFiles([
  ['studio-gpu-manifest.json',JSON.stringify(m,null,2)+'\n'],
  ['gpu-zimage-runner.py',runner],
  ['README.txt',readme]
 ]);
 return {bytes,manifest:m,filename:'studio-zimage-kit.zip',costsOwner:false};
}
global.__studioGpuKit=Object.freeze({schema:SCHEMA,manifest,makePrompt,packageKit,zipFiles,crc32});
})(window);
