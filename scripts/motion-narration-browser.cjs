const { chromium }=require('playwright-core');
const {execFileSync}=require('node:child_process');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const path=require('node:path');
const base=process.env.STUDIO_QA_URL;
const key=process.env.STUDIO_QA_ACCESS_CODE;
const out=process.env.STUDIO_QA_OUT||'motion-narration-proof';
const timeout=Number(process.env.STUDIO_QA_TIMEOUT_MS)||2700000;
if(!base||!key)throw Error('Set STUDIO_QA_URL and STUDIO_QA_ACCESS_CODE for an isolated Studio.');
fs.mkdirSync(out,{recursive:true});
const cases=[
 ['dialogue',6,'legacy','dialogue','Инженер спросил о моторе. Механик ответил. Они открыли дверь.'],
 ['history',6,'archival','ru','В 1882 году историк вошёл в архив. Он нашёл письмо. Он прочитал его.'],
 ['action',6,'legacy','ru+m3','На мосту спортсмен побежал. Он прыгнул через ящик. Потом остановился.'],
 ['documentary',30,'editorial','ru','С утра на вокзале слышны шаги. Дежурный смотрит на часы и записывает время отправления. Путешественник открывает карту и ищет пересадку. В зале ожидания женщина читает книгу. Механик осматривает оборудование перед первым рейсом. Поезд уходит, скамейки пустеют. Через несколько минут на площади снова слышны шаги. Так станция начинает новый день.'],
 ['science',60,'editorial','ru+f3','Почему кажется, что ложка в стакане сломалась? В лаборатории учёный поставил стакан на стол и налил воду. Он показал ложку рядом со стаканом. Когда ложку опустили в воду, её нижняя часть на вид сместилась. Дело в том, что в воде свет движется медленнее, чем в воздухе. Если луч пересекает границу под углом, его направление меняется. Это называется преломлением. Глаз воспринимает луч так, будто он продолжал идти прямо. Поэтому погружённая часть ложки кажется расположенной выше. Учёный посмотрел на стакан с другой стороны. Видимое смещение изменилось вместе с углом. Если вынуть ложку, сразу видно, что с ней ничего не произошло. Этот опыт можно повторить дома с водой и прозрачным стаканом.'],
 ['advert',6,'editorial','ru+f3','Налей горячий чай. Закрой крышку. Возьми термос Маяк с собой.']
];
(async()=>{
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-accelerated-2d-canvas']});
const reports=[];
try {
for(const [id,duration,style,voice,script] of cases.filter(c=>!process.argv[2]||process.argv.slice(2).includes(c[0]))){
 const width=duration>=30?1080:720;
 const page=await browser.newPage({acceptDownloads:true,viewport:{width:430,height:850}});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('response',async r=>{if(r.url().includes('/motion-lab/narrate')||r.url().includes('/motion-lab/convert')) console.log(id,r.status(),r.url(),r.ok()?'':await r.text().catch(()=>''));});
 const started=Date.now();
 const statusTimer=setInterval(async()=>console.log(id,await page.locator('#status').innerText().catch(()=>'')),15000);
 try{
 await page.goto(new URL('/motion-lab.html',base).href,{waitUntil:'load'});
 await page.waitForFunction(()=>document.querySelector('#draftStatus').textContent.includes('проекта пока нет'));
 await page.selectOption('#characterStyle',style);
 await page.locator('#script').fill(script);
 await page.locator('#dur').fill(String(duration));
 await page.selectOption('#quality',String(width));
 await page.selectOption('#cinemaGrade','off');
 await page.selectOption('#narrationVoice',voice);
 await page.locator('#access').fill(key);
 await page.locator('#narrateMP4').click();
 const link=page.locator('#result a[download$=".mp4"]');
 await page.waitForFunction(()=>document.querySelector('#result a[download$=".mp4"]')||/^(Озвучка:|Конвертация не выполнена|Ошибка покадрового|Экспорт остановлен)/.test(document.querySelector('#status').textContent),null,{timeout});
 assert.equal(await link.count(),1,await page.locator('#status').innerText());
 const download=page.waitForEvent('download');await link.click();
 const file=path.join(out,id+'.mp4');await (await download).saveAs(file);
 const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames','-show_streams','-show_entries','format=duration','-of','json',file],{encoding:'utf8'}));
 const [v,a]=probe.streams;
 assert.equal(v.codec_name,'h264');assert.equal(a.codec_name,'aac');assert.equal(v.width,width);assert.equal(v.height,width===1080?1920:1280);
 assert.equal(+v.nb_read_frames,duration*30);assert.equal(v.avg_frame_rate,'30/1');assert.ok(Math.abs(+probe.format.duration-duration)<.1);
 const pixels=execFileSync('ffmpeg',['-v','error','-threads','2','-i',file,'-map','0:v:0','-an','-vf','scale=128:228','-f','framemd5','-'],{encoding:'utf8',maxBuffer:4000000});
 const hashes=pixels.split('\n').filter(x=>/^\d/.test(x)).map(x=>x.split(',').at(-1).trim());
 assert.equal(hashes.length,duration*30);const duplicates=hashes.filter((x,i)=>x===hashes[i-1]).length;
 assert.ok(duplicates<hashes.length*.01,'Adjacent duplicate frames: '+duplicates);
 assert.deepEqual(errors,[]);
 await page.locator('#result video').waitFor();
 await page.waitForFunction(()=>document.querySelector('#result video').readyState>=1);
 const qa=await page.locator('#qaReport').innerText();
 if(id==='dialogue'){
  await page.reload();
  await page.locator('#result video').waitFor({timeout:30000});
  assert.equal(await page.locator('#script').inputValue(),script);
  assert.equal(await page.locator('#narrationVoice').inputValue(),voice);
 }
 console.log(id,'PASS',Date.now()-started,duplicates,qa);
 reports.push({id,duration,style,voice,width,frames:hashes.length,duplicates,wallSeconds:(Date.now()-started)/1000,qa});
 }catch(e){console.error(id,'FAIL',e.message,await page.locator('#status').innerText().catch(()=>''),errors);process.exitCode=1;}
 finally{clearInterval(statusTimer);await page.close();}
 fs.writeFileSync(path.join(out,'report'+(process.argv[2]?'-'+process.argv[2]:'')+'.json'),JSON.stringify(reports,null,2));
}
}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
