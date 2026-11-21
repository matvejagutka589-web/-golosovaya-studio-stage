// Subtitle cards use explicit ASS PlayRes 720x1280, avoiding huge scaled SRT captions.
// Keep a maximum of two short lines; long imported SRT cues split with estimated timing.
export function srtToAss(input,{position='bottom',fontSize=38}={}){
  if(!['top','bottom','document'].includes(position))throw Error('Invalid caption position');
  const size=Math.max(30,Math.min(42,Number(fontSize)||38));
  const source=String(input||'').replace(/^\uFEFF/,'').replace(/\r/g,'').trim();
  if(!source||source.length>200000)throw Error('Empty or oversized SRT');
  const blocks=source.split(/\n\s*\n/);if(blocks.length>350)throw Error('Too many caption cues');
  const cues=[];let previous=0;
  function seconds(s){const v=s.replace('.',',').split(/[:,]/).map(Number);if(v.length!==4||v.some(x=>!Number.isFinite(x)))throw Error('Bad SRT timestamp');return v[0]*3600+v[1]*60+v[2]+v[3]/1000;}
  function assTime(v){const n=Math.round(v*100);return Math.floor(n/360000)+':'+String(Math.floor(n/6000)%60).padStart(2,'0')+':'+String(Math.floor(n/100)%60).padStart(2,'0')+'.'+String(n%100).padStart(2,'0');}
  function clean(t){return String(t).replace(/<[^>]*>/g,'').replace(/\{[^}]*\}/g,'').replace(/[\\\r\n\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim();}
  function cards(text){
    const lines=[];let line='';
    for(let word of clean(text).split(/\s+/).filter(Boolean)){
      while(word.length>23){if(line){lines.push(line);line='';}lines.push(word.slice(0,23));word=word.slice(23);}
      if(!word)continue;
      const joined=line?line+' '+word:word;
      if(joined.length>23&&line){lines.push(line);line=word;}else line=joined;
    }
    if(line)lines.push(line);
    const output=[];for(let i=0;i<lines.length;i+=2)output.push(lines.slice(i,i+2).join('\\N'));
    return output;
  }
  for(const block of blocks){
    const lines=block.split('\n').map(x=>x.trim()).filter(Boolean);
    const index=lines.findIndex(x=>x.includes('-->'));if(index<0)continue;
    const match=lines[index].match(/^(\d{2}:\d{2}:\d{2}[,.]\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2}[,.]\d{3})/);
    if(!match)throw Error('Bad SRT timing line');
    const start=seconds(match[1]),end=seconds(match[2]);
    if(start<previous-.05||end<=start||start<0||end>70.5)throw Error('Invalid SRT timing order');
    previous=end;
    const chunks=cards(lines.slice(index+1).join(' '));if(!chunks.length)continue;
    const lengths=chunks.map(x=>x.replace('\\N',' ').length);
    const total=lengths.reduce((a,b)=>a+b,0);
    let at=start,used=0;
    for(let i=0;i<chunks.length;i++){
      used+=lengths[i];
      const next=i===chunks.length-1?end:start+(end-start)*used/total;
      if(next<=at+.02)continue;
      cues.push({start:at,end:next,text:chunks[i]});at=next;
    }
  }
  if(!cues.length)throw Error('No subtitle cues');
  const align=position==='top'?8:2,margin=position==='top'?155:position==='document'?165:225;
  const bg='&H920A1118';
  const header=[
    '[Script Info]','Title: Golosovaya Studio compact captions','ScriptType: v4.00+',
    'PlayResX: 720','PlayResY: 1280','ScaledBorderAndShadow: yes','WrapStyle: 2','',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    'Style: Studio,DejaVu Sans,'+size+',&H00FFFFFF,&H00FFFFFF,'+bg+','+bg+',-1,0,0,0,100,100,0,0,3,1,0,'+align+',72,72,'+margin+',1',
    '','[Events]','Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text'
  ];
  return header.concat(cues.map(c=>'Dialogue: 0,'+assTime(c.start)+','+assTime(c.end)+',Studio,,0,0,0,,'+c.text)).join('\n')+'\n';
}
