// Repeatable offline technical + editorial review of the FULL historical movie.
// The contact sheet is a visual review aid, not proof of historical authenticity.
import {readFile,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {join,resolve} from 'node:path';
const root=resolve(process.env.DEMO_OUTPUT||'demo-output');
const source=join(root,'gagarin-studio-full.mp4');
const run=(bin,args,buffer=false)=>execFileSync(bin,args,{
 encoding:buffer?undefined:'utf8',timeout:60000,maxBuffer:10*1024*1024
});
const p=JSON.parse(run('ffprobe',['-v','error','-show_format','-show_streams','-of','json',source]));
const vid=p.streams.find(x=>x.codec_type==='video'),aud=p.streams.find(x=>x.codec_type==='audio');
const seconds=Number(p.format.duration);
if(!vid||vid.codec_name!=='h264'||vid.width!==720||vid.height!==1280||
 !aud||aud.codec_name!=='aac'||!Number.isFinite(seconds)||seconds<25||seconds>38)
 throw Error('Not a verified 25–38 second vertical H.264/AAC film');
const fps=vid.avg_frame_rate.split('/').map(Number).reduce((a,b)=>a/b);
if(Math.abs(fps-30)>.1)throw Error('Film FPS is not 30: '+fps);
const samples=[.4,1.6,3.15,5,7.5,10,12.5,15,17.5,20,23,Math.min(27,seconds-1)];
const paths=[],thumb=[];
for(let i=0;i<samples.length;i++){
 const t=samples[i].toFixed(3),file=join(root,'review-'+String(i+1).padStart(2,'0')+'.png');
 run('ffmpeg',['-hide_banner','-loglevel','error','-y','-ss',t,'-i',source,
 '-frames:v','1','-update','1',file]);
 paths.push(file);
 thumb.push(run('ffmpeg',['-hide_banner','-loglevel','error','-ss',t,'-i',source,
  '-frames:v','1','-vf','scale=24:24:flags=bilinear',
  '-pix_fmt','rgb24','-f','rawvideo','-'],true));
}
const distance=(a,b)=>{
 if(a.length!==b.length||a.length!==24*24*3)throw Error('Invalid sampled frame');
 let total=0;for(let i=0;i<a.length;i++)total+=Math.abs(a[i]-b[i]);
 return Number((total/a.length).toFixed(2));
};
const openingDistances=[distance(thumb[0],thumb[1]),distance(thumb[1],thumb[2])];
const fullDiffs=thumb.slice(1).map((v,i)=>distance(thumb[i],v));
const repeats=fullDiffs.map((x,i)=>x<4.8?{betweenSample:[i+1,i+2],distance:x}:null).filter(Boolean);
// 4-column contact sheet, 3 rows. Keep unaltered source pictures in their own
// 9:16 panels. Never present a reconstructed scene as a historical photograph.
const graph=paths.map((_,i)=>'['+i+':v]scale=180:320,setsar=1[f'+i+']').join(';')+';'+
 paths.map((_,i)=>'[f'+i+']').join('')+
 'xstack=inputs=12:layout='+Array.from({length:12},(_,i)=>
 (i%4===0?'0':String(i%4*180))+'_'+String(Math.floor(i/4)*320)).join('|')+
 ':fill=black[out]';
run('ffmpeg',['-hide_banner','-loglevel','error','-y',
 ...paths.flatMap(f=>['-i',f]),'-filter_complex',graph,
 '-map','[out]','-frames:v','1','-update','1',join(root,'story-contact-sheet.png')]);
run('ffmpeg',['-hide_banner','-loglevel','error','-y','-i',source,'-t','3.2',
 '-c:v','libx264','-preset','veryfast','-crf','22','-c:a','aac','-b:a','160k',
 '-movflags','+faststart',join(root,'opening-3-seconds.mp4')]);
const credits=JSON.parse(await readFile(join(root,'source-credits.json'),'utf8'));
const total=credits.length,archiveCount=credits.filter(x=>x.title).length;
const audit={
 technicalPass:true,duration:seconds,resolution:'720x1280',fps,
 videoCodec:vid.codec_name,audioCodec:aud.codec_name,
 secondsExamined:samples,sampleCount:samples.length,
 openingVisualDifferences:openingDistances,
 openingCutWarning:openingDistances.some(x=>x<5.5),
 nearRepeatedAdjacentSamples:repeats,
 archivedPhotoSources:archiveCount,originalArtSources:total-archiveCount,
 archivalImagesLicensedPerSource:credits.filter(x=>x.title).every(x=>x.license&&x.source),
 originalArtNotAuthenticArchive:true,
 visualAestheticsVerified:false,androidPerformanceVerified:false,
 warnings:[
  ...repeats.map(x=>'Possibly repeated visuals in sample '+x.betweenSample.join('-')),
  ...(openingDistances.some(x=>x<5.5)?['Opening sampled images appear similar. Inspect first 3 seconds.']:[]),
  ...(archiveCount<total?['Some scenes use explicitly labelled original illustrations, not archival photos.']:[])
 ],
 contactSheet:'story-contact-sheet.png',hookPreview:'opening-3-seconds.mp4'
};
await writeFile(join(root,'historical-visual-audit.json'),JSON.stringify(audit,null,2)+'\n');
console.log('HISTORICAL E2E REVIEW '+JSON.stringify(audit));
