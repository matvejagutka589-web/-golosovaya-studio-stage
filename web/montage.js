import {makeWav} from './wav.js';

import {stripSpeechTags} from './speech-effects.js';

export function readableText(text) {
  return stripSpeechTags(text).replace(/^\s*\[[AB]\]/i,' ').replace(/\s+/g,' ').replace(/\s+([,.!?…:;])/g,'$1').trim();
}

export function fragmentGap(take,part,next) {
  const sameParagraph = part.paragraph !== undefined && part.paragraph === next?.paragraph;
  return part.gapAfter ?? (sameParagraph ? 0 : (take.gap ?? 0));
}

export function timeline(take) {
  const rate = take.parts[0].rate;
  let cursor = 0;
  return take.parts.map((part,index) => {
    const start = cursor / rate;
    cursor += part.samples.length;
    const end = cursor / rate;
    if (index < take.parts.length-1) cursor += Math.round(rate * fragmentGap(take,part,take.parts[index+1]) / 1000);
    return {start,end,part};
  });
}

function srtTime(seconds) {
  const ms = Math.round(seconds * 1000);
  const units = [Math.floor(ms/3_600_000),Math.floor(ms/60_000)%60,Math.floor(ms/1000)%60];
  return units.map(unit => String(unit).padStart(2,'0')).join(':') + ',' + String(ms%1000).padStart(3,'0');
}

export function captionCues(take){
 if(take.subtitleCues)return take.subtitleCues;
 return timeline(take).flatMap(({start,end,part})=>{
  const slices=part.cues?.length?part.cues.map(cue=>({...cue,start:start+cue.start,end:start+cue.end})):[{start,end,text:part.text}];
  return slices.flatMap(slice=>{const words=readableText(slice.text).split(' ').filter(Boolean),groups=[];for(let offset=0;offset<words.length;){let size=Math.min(6,words.length-offset);while(size>1&&words.slice(offset,offset+size).join(' ').length>58)size--;const from=slice.start+(slice.end-slice.start)*offset/words.length,text=words.slice(offset,offset+size).join(' ');offset+=size;const to=slice.start+(slice.end-slice.start)*offset/words.length;if(to>from)groups.push({from,to,text});}return groups;});
 });
}
export function makeSubtitles(take){const lines=captionCues(take).map((cue,index)=>(index+1)+'\r\n'+srtTime(cue.from)+' --> '+srtTime(cue.to)+'\r\n'+cue.text);return new Blob(['\ufeff',lines.join('\r\n\r\n'),'\r\n'],{type:'application/x-subrip;charset=utf-8'});}
export function makeAss(take,style='dynamic'){const styles={dynamic:{font:82,color:'&H0085FFCA',border:5},minimal:{font:64,color:'&H00FFFFFF',border:2},cinema:{font:68,color:'&H00E4D6F5',border:3}},s=styles[style]||styles.dynamic;const time=value=>{const cent=Math.round(value*100);return Math.floor(cent/360000)+':'+String(Math.floor(cent/6000)%60).padStart(2,'0')+':'+String(Math.floor(cent/100)%60).padStart(2,'0')+'.'+String(cent%100).padStart(2,'0');};return new Blob(['[Script Info]\nScriptType: v4.00+\nPlayResX: 1080\nPlayResY: 1920\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, OutlineColour, Bold, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV\nStyle: Default,Arial,'+s.font+','+s.color+',&H00101210,-1,1,'+s.border+',1,2,80,80,350\n[Events]\nFormat: Layer, Start, End, Style, Text\n'+captionCues(take).map(cue=>'Dialogue: 0,'+time(cue.from)+','+time(cue.to)+',Default,'+cue.text.replace(/[{}]/g,'').replace(/\r?\n/g,'\\N')).join('\n')],{type:'text/plain;charset=utf-8'});}

export function makeScript(take) {
  return new Blob(['\ufeff',take.parts.map(part => readableText(part.text)).join('\r\n')],{type:'text/plain;charset=utf-8'});
}

const crcTable = Uint32Array.from({length:256},(_,index) => {
  let value = index;
  for (let bit=0;bit<8;bit++) value = (value>>>1) ^ ((value&1) ? 0xedb88320 : 0);
  return value;
});

function crc32(bytes) {
  let value = 0xffffffff;
  for (const byte of bytes) value = (value>>>8) ^ crcTable[(value^byte)&255];
  return (value ^ 0xffffffff) >>> 0;
}

async function makeZip(entries) {
  const chunks = [];
  const directory = [];
  let offset = 0;
  let directorySize = 0;
  const encode = new TextEncoder();
  for (const [name,blob] of entries) {
    const label = encode.encode(name);
    const data = new Uint8Array(await blob.arrayBuffer());
    const checksum = crc32(data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0,0x04034b50,true);
    local.setUint16(4,20,true);
    local.setUint16(12,33,true); // DOS date 1980-01-01.
    local.setUint32(14,checksum,true);
    local.setUint32(18,data.length,true);
    local.setUint32(22,data.length,true);
    local.setUint16(26,label.length,true);
    chunks.push(local,label,blob);

    const entry = new DataView(new ArrayBuffer(46));
    entry.setUint32(0,0x02014b50,true);
    entry.setUint16(4,20,true);
    entry.setUint16(6,20,true);
    entry.setUint16(14,33,true);
    entry.setUint32(16,checksum,true);
    entry.setUint32(20,data.length,true);
    entry.setUint32(24,data.length,true);
    entry.setUint16(28,label.length,true);
    entry.setUint32(42,offset,true);
    directory.push(entry,label);
    offset += local.byteLength + label.length + data.length;
    directorySize += entry.byteLength + label.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0,0x06054b50,true);
  end.setUint16(8,entries.length,true);
  end.setUint16(10,entries.length,true);
  end.setUint32(12,directorySize,true);
  end.setUint32(16,offset,true);
  return new Blob([...chunks,...directory,end],{type:'application/zip'});
}

export function buildMontageZip(take,audio) {
  return makeZip([
    ['track.wav',makeWav(audio)],
    ['subtitles.srt',makeSubtitles(take)],
    ['script.txt',makeScript(take)],
    ['README.txt',new Blob(['track.wav — итоговая дорожка с обработкой.\r\nfragments/ — отдельные реплики до общего мастеринга.\r\nsubtitles.srt — текст и таймкоды для монтажа.'],{type:'text/plain;charset=utf-8'})],
    ...take.parts.map((part,index) => ['fragments/' + String(index+1).padStart(2,'0') + '.wav',makeWav(part)])
  ]);
}

export function pronunciationRules(source) {
  const rules = new Map();
  for (const line of source.split('\n')) {
    const separator = line.indexOf('=');
    if (separator < 0) continue;
    const original = line.slice(0,separator).trim();
    const replacement = line.slice(separator+1).trim();
    if (original && replacement && /[\p{L}\p{N}]/u.test(original)) rules.set(original.toLowerCase(),replacement);
  }
  return rules;
}

export function speakerText(text,rules) {
  if (!rules.size) return text;
  const words = Array.from(rules.keys()).sort((a,b) => b.length-a.length);
  const pattern = words.map(word => word.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|');
  const regex = new RegExp('(?<![\\p{L}\\p{N}])(?:' + pattern + ')(?![\\p{L}\\p{N}])','giu');
  return text.replace(regex,word => rules.get(word.toLowerCase()) ?? word);
}
