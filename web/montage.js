import {makeWav} from './wav.js';

const cue = /\[(?:[AB]|long pause|pause|calm|emphasis|dramatic|energetic|whisper|whispering|normal)\]|<\/?(?:calm|emphasis|dramatic|energetic|whisper|whispering|normal)>/gi;

export function readableText(text) {
  return text.replace(cue,' ').replace(/\s+/g,' ').replace(/\s+([,.!?…:;])/g,'$1').trim();
}

export function fragmentGap(take,part) {
  return part.gapAfter ?? take.gap ?? 0;
}

export function timeline(take) {
  const rate = take.parts[0].rate;
  let cursor = 0;
  return take.parts.map((part,index) => {
    const start = cursor / rate;
    cursor += part.samples.length;
    const end = cursor / rate;
    if (index < take.parts.length-1) cursor += Math.round(rate * fragmentGap(take,part) / 1000);
    return {start,end,part};
  });
}

function srtTime(seconds) {
  const ms = Math.round(seconds * 1000);
  const units = [Math.floor(ms/3_600_000),Math.floor(ms/60_000)%60,Math.floor(ms/1000)%60];
  return units.map(unit => String(unit).padStart(2,'0')).join(':') + ',' + String(ms%1000).padStart(3,'0');
}

function captionGroups(text) {
  const lines = [];
  let current = '';
  for (const word of text.split(' ')) {
    if (current && current.length + word.length + 1 > 40) {
      lines.push(current);
      current = '';
    }
    current += (current ? ' ' : '') + word;
  }
  if (current) lines.push(current);
  const captions = [];
  for (let i=0;i<lines.length;i+=2) captions.push(lines.slice(i,i+2).join('\r\n'));
  return captions;
}

export function makeSubtitles(take) {
  const captions = timeline(take).flatMap(({start,end,part}) => {
    const text = readableText(part.text);
    if (!text || end <= start) return [];
    const groups = captionGroups(text);
    const weights = groups.map(group => group.replace(/\s/g,'').length);
    const total = weights.reduce((sum,value) => sum+value,0);
    let used = 0;
    return groups.map((group,index) => {
      const from = start + (end-start)*used/total;
      used += weights[index];
      const to = start + (end-start)*used/total;
      return {from,to,group};
    });
  });
  const srt = captions.filter(({from,to}) => Math.round(to*1000) > Math.round(from*1000))
    .map(({from,to,group},index) => (index+1) + '\r\n' + srtTime(from) + ' --> ' + srtTime(to) + '\r\n' + group)
    .join('\r\n\r\n');
  return new Blob(['\ufeff',srt,'\r\n'],{type:'application/x-subrip;charset=utf-8'});
}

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
