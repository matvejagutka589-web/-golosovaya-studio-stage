// Find a visually meaningful 4-second excerpt in the accurately credited
// Universal Newsreel, instead of selecting a static airport wide shot.
// Generates a contact sheet sampled every 3s; no face recognition, no AI.
import {writeFile,mkdir} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {resolve} from 'node:path';
import {resolveCommonsVideo,downloadCommonsVideo} from '../free-commons-video.mjs';
const out=resolve(process.env.ARCHIVE_VIDEO_QA_OUT||'newsreel-qa');
await mkdir(out,{recursive:true});
const title='File:1961-04-19 First Pictures-Yuri Gagarin-selection.ogv';
const source=await resolveCommonsVideo(title);
const bytes=await downloadCommonsVideo(source);
await writeFile(out+'/source.ogv',bytes);
const cmd=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-i',out+'/source.ogv',
 '-vf','fps=1/3,scale=180:135,tile=6x4','-frames:v','1','-update','1',
 out+'/source-timeline-contact-sheet.png'],{timeout:80000,encoding:'utf8'});
if(cmd.status!==0)throw Error('Timeline sampling failed: '+String(cmd.stderr).slice(-900));
const candidates=[3,12,21,27,33,39,45,51,57];
for(const second of candidates){
 const p=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-ss',
  String(second),'-i',out+'/source.ogv','-t','3.8','-an','-vf',
  'fps=24,scale=-2:480','-c:v','libx264','-preset','ultrafast',
  '-crf','25','-pix_fmt','yuv420p',out+'/clip-'+String(second)+'.mp4'
 ],{timeout:45000,encoding:'utf8'});
 if(p.status!==0)throw Error('Clip '+second+': '+String(p.stderr).slice(-300));
}
const manifest={title,sourceUrl:source.sourceUrl,license:source.license,
 description:source.description,bytes:bytes.length,
 samples:'Contact sheet runs left-to-right 0,3,6,..69 seconds. '+
  'Clips are from exact time in filename; must verify that the segment shows Gagarin, '+
  'not a generic plane or non-landing ceremony.',
 clips:candidates};
await writeFile(out+'/sources.json',JSON.stringify(manifest,null,2));
console.log('NEWSREEL timeline:',JSON.stringify(manifest));
