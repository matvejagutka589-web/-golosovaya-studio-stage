/* Motion Director V16: deterministic offline scene planning from a Russian script.
 * No model calls. This is a rule-based storyboard, not natural-language understanding.
 * Scene plans are plain JSON and always validated before rendering. */
(()=>{'use strict';
const W=432,H=768;
const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n));
const smooth=x=>{x=clamp(x,0,1);return x*x*(3-2*x)};
const hash=s=>{let h=2166136261;for(const c of s){h=Math.imul(h^c.charCodeAt(0),16777619)}return h>>>0};
const MOTIFS=[
 {id:'mystery',rx:/тайн|загад|неизвест|исчез|скры|страш|подозр|секрет|почему|вдруг|вопрос|тайно|ужас|неожидан|загадк/i},
 {id:'history',rx:/истори|архив|войн|ссср|совет|солдат|прошл|импер|сталин|царь|год|век|револю|секретн|документ/i},
 {id:'studio',rx:/компьютер|сайт|технолог|программ|код|робот|нейросет|анимаци|телефон|экран|нажим|созда|монтаж|видео|интернет/i},
 {id:'people',rx:/человек|люди|друз|мужчин|женщин|парен|девуш|семья|разговор|встреч|сказал|говор|слышал|поссор|решил/i},
 {id:'travel',rx:/беж|идёт|улиц|город|дорог|уход|пошёл|поехал|машин|путешест|бежать|движ|шёл|путь/i},
 {id:'numbers',rx:/\d|рубл|доллар|процент|миллион|тысяч|стоим|цена|выгод|прибыл|заказ|доход|плат|продаж/i},
 {id:'emotion',rx:/радос|счаст|смея|плач|испуг|страх|гнев|удив|невероят|восторг|улыб|эмоци|любов/i}
];
const ACTION_RULES=[["stretch","размялся|разминался|разминалась|потянулся после сна"],["shrug","пожал плечами|пожала плечами"],["cross-arms","скрестил руки|скрестила руки"],["clap","хлопал|хлопнул"],["salute","отдал честь|салютовал"],["stop","остановил жестом|поднял ладонь"],["reach","потянулся|потянулась"],["push","толкнул|толкала"],["pull","потянул за|тянул верёвку"],["lift","поднял[аи]? (?:ящик|груз|коробку|чемодан)"],["carry","н[её]с |несла |несли |переносил"],["cup","держал чашку|держала чашку"],["write","(?:^|[^а-яё])писал[аи]? |написал[аи]?"],["draw","рисовал|нарисовал"],["camera","фотографировал|снимал на камеру"],["search","осматривал|высматривал"],["open-door","открыл[аи]? дверь|открывал[аи]? дверь"],["knock","постучал|стучал"],["cover-face","закрыл лицо|закрыла лицо"],["wipe-tears","вытер сл[её]зы|вытерла сл[её]зы"],["whisper","прошептал|шептал"],["explain","объяснял|объяснила"],["argue","спорил|спорила"],["plead","умолял|умоляла"],["offer","предложил предмет"],["receive","принял коробку|принял подарок"],["inspect","рассматривал|осмотрел предмет"],["point-down","указал вниз"],["point-up","указал вверх"],["dance","танцевал"],["balance","балансировал|держал равновесие"],["shovel","копал"],["hammer","забивал[аи]? гвозд|работал[аи]? молотком"],["sweep","подметал"],["play-music","играл[аи]? на гитаре"],["book","читал книгу|читала книгу|показал[аи]? книгу|показывал[аи]? книгу"],["check-watch","посмотрел[аи]? на часы|проверил[аи]? время"],["type-phone","печатал в телефоне|набрал сообщение"],["take-note","делал[аи]? заметки|записывал|записал[аи]? (?:результат|заметк)"],["eat","обедал[аи]?|завтракал[аи]?|ужинал[аи]?|ел[аи]? (?:обед|еду|завтрак)"],["drink","пил[аи]? (?:чай|воду|кофе|сок)|выпил[аи]?"],["applaud","аплодировал"],["conduct","дирижировал"],["shield","закрылся руками|прикрылся руками"],["hands-hips","руки на пояс|уп[её]р руки в бока"],["bow","поклонился|поклонилась"],["stand-up","встал со стула|встала со стула|поднялся со стула|поднялась со стула|встал с места|встала с места"],["sit","сел на|села на|сидел|сидела|сидели"],["crouch","присел|пригнулся"],["jump","прыгнул|прыгал"],["march","маршировал"],["sneak","крался|прокрался"],["turn","развернулся|развернулась"]].map(([id,rx])=>[id,new RegExp(rx,'i')]);
const PLACE_RULES=[["palace","во дворце|в царских покоях|дворцовом зале"],["castle","в замке|в крепости"],["library","библиотек"],["school","(?:в|из|около)\\s+(?:школ[еуы]|класс[еа]|аудитори[июи])|на уроке|школьный класс"],["hospital","больниц|госпитал"],["kitchen","кухн"],["restaurant","ресторан"],["hotel","отел|гостиниц"],["court","в суде|зал суда"],["museum","музе"],["theatre","театр|на сцене"],["factory","завод|фабрик"],["warehouse","склад"],["laboratory","лаборатори"],["server-room","серверн"],["bunker","бункер"],["basement","подвал"],["newsroom","редакци"],["post-office","на почте|почтов"],["gym","спортзал|тренаж[её]р"],["garage","гараж"],["train","в вагоне|в поезде"],["airport","аэропорт|аэродром"],["metro","метро"],["bridge","мосту|на мосте"],["river","набережн|у реки"],["forest","в лесу|лесная"],["mountain","в горах|на горе"],["desert","пустын"],["beach","пляж"],["square","площадь|площади"],["market","рынке|базар"],["village","деревн"],["harbor","в порту|гаван"],["snow","снег|зимняя улица"],["rain","дожд|ливень"]].map(([id,rx])=>[id,new RegExp(rx,'i')]);
const explicitAction=s=>ACTION_RULES.find(([,rx])=>rx.test(s))?.[0]||null;
const GROUP_RULES=[['march',/маршировал[аи]|маршируют|парад|строй солдат|колонна солдат/i],['audience',/зрител|аудитория|публик[аиу]|аплодировал[аи]|зал аплодировал/i],['queue',/очередь|в очереди|очереди стоял/i],['meeting',/совещани|собрани[еяию]|собрались сотрудники|группа коллег/i],['dance',/танцевали|группа танц|танцоры/i],['workers',/рабочие трудились|бригада рабочих|рабочие работали/i],['classroom',/ученики|школьники|студенты|группа студентов/i],['crowd',/толпа|толпе|множество людей|прохожие|люди собрались|сотни людей/i]];
const ROLE_RULES=[[/историк|архивист/i,20],[/инженер/i,14],[/программист/i,8],[/механик/i,17],[/исследовательниц/i,27],[/врач|доктор/i,15],[/девушк|она\b/i,29],[/офицер/i,23],[/детектив/i,30],[/репорт[её]р/i,16],[/уч[её]ный/i,10],[/повар/i,25],[/музыкант/i,26],[/школьник/i,28]];
const roleFrom=s=>ROLE_RULES.find(([rx])=>rx.test(s))?.[1]??null;
// Graphic storyboard: distinguish a named acting subject from a recipient.
 // Russian nominative forms only; preserve the active actor on pronoun beats.
const SUBJECTS=[[/историк|архивист/,20],[/программист/,12],[/инженер/,14],[/механик/,17],[/врач|доктор/,15],[/детектив|незнакомец/,30],[/уч[её]ный/,10],[/учитель|преподаватель/,20],[/студентка/,9],[/студент/,8],[/фотограф|путешественник/,18],[/спортсменка/,19],[/спортсмен/,2],[/офицер/,23],[/рабочий/,22],[/репорт[её]р/,16],[/исследовательница/,27],[/повар/,25],[/музыкант/,26],[/школьник/,28],[/девушка|женщина/,29]];
function subjectRoles(str){
 const matches=[];
 for(const [rx,id] of SUBJECTS){const m=new RegExp('(?:^|[^а-яё])('+rx.source+')(?![а-яё])','ig').exec(str);if(m)matches.push({id,index:m.index});}
 return matches.sort((a,b)=>a.index-b.index).map(x=>x.id);
}
// Narrative state follows the complete source beat, not subtitle fragments.
const femaleRoles=new Set([9,13,19,24,27,29]);
function storyEmotion(s){
 if(/испуг|страх|ужас|вздрог|отшат|погон|преслед/i.test(s))return 'fear';
 if(/груст|печал|плач|расстро|горев/i.test(s))return 'sad';
 if(/гнев|разозл|сердит|возмут|крич/i.test(s))return 'angry';
 if(/удив|неожидан|внезап|потряс/i.test(s))return 'surprise';
 if(/улыб|радост|обрад|счаст|сме[яё]/i.test(s))return 'happy';
 return null;
}
function dialogueCue(s){
 if(/ответил|ответила|возразил|возразила|переспросил/i.test(s))return 'reply';
 if(/спросил|спросила|поинтересовал/i.test(s))return 'question';
 if(/слушал|слушала|выслушал|молчал|молчала|кивнул|кивнула/i.test(s))return 'listen';
 if(/сказал|сказала|прошептал|говорил|говорила|объяснил|объяснила/i.test(s))return 'speak';
 return null;
}
function storyActor(str,roles,prior,fallback){
 if(roles.length)return roles[0];
 const pronoun=/(?:^|[.!?]\s*|^затем\s+|^потом\s+)(он|она)\s/i.exec(str.trim());
 const pair=[prior?.actor,prior?.partner].filter(Number.isInteger);
 if(pronoun){const female=pronoun[1].toLowerCase()==='она',matching=pair.filter(v=>femaleRoles.has(v)===female);if(matching.length===1)return matching[0];}
 if(prior?.dialogue==='question'&&dialogueCue(str)==='reply'&&Number.isInteger(prior.partner))return prior.partner;
 return fallback;
}
function addressedRole(s){
 if(!dialogueCue(s))return null;
 const m=/(?:спросил[аи]?|ответил[аи]?|сказал[аи]?|объяснил[аи]?|слушал[аи]?)\s+(?:у\s+)?(девушк[уеии]|женщин[уеы]|механик[ау]|инженер[ау]|врач[ау]|историк[ау]|студентк[уеии]|студент[ау]|программист[ау]|детектив[ау])/i.exec(s);
 if(!m)return null;
 const roles=[[/девушк|женщин/,29],[/механик/,17],[/инженер/,14],[/врач/,15],[/историк/,20],[/студентк/,9],[/студент/,8],[/программист/,12],[/детектив/,30]];
 return roles.find(([rx])=>rx.test(m[1].toLowerCase()))?.[1]??null;
}
function semanticBeat(str,prior,seed){
 const group=groupFrom(str)||(/рабочие.{0,35}(переносил|несли|поднимали)/i.test(str)?'workers':/люди ждали поезд/i.test(str)?'queue':/ученики|школьники/i.test(str)?'classroom':null);
 const pair=pairFrom(str);
 const roles=subjectRoles(str),encounter=/увидел[аи]? (?:незнакомца|незнакомку)|заметил[аи]? незнакомца/i.test(str);
 const groupLead=group==='workers'?22:group==='classroom'?(/студент/i.test(str)?8:28):null;
 const friendLead=/два друга|двое друзей|друзья встретились/i.test(str)?12:null;
 const actor=storyActor(str,roles,prior,groupLead??prior?.actor??friendLead??seed%32);
 const recipient=/передал[аи]?|вручил[аи]?|отдал[аи]?/i.test(str);
 const objectRole=recipient?(/механику/i.test(str)?17:/инженеру/i.test(str)?14:/историку|архивисту/i.test(str)?20:/врачу/i.test(str)?15:/программисту/i.test(str)?12:null):null;
 const partner=(encounter?30:null)??objectRole??addressedRole(str)??roles[1]??(prior&&actor===prior.partner&&actor!==prior.actor?prior.actor:null)??(actor===30&&prior?.actor!==30?prior?.actor:null)??prior?.partner??((actor+3)%32);
 const explicit=explicitAction(str);
 const movement=/побежал|бежал|убежал|погон|преслед/i.test(str)?'run':/\bwalk\b|(?:^|[^а-яё])(?:ш[её]л|шла|ид[её]т|пош[её]л|ходил|прогуливал)(?![а-яё])/i.test(str)?'walk':null;
 const document=/письм|конверт|записк|документ/i.test(str);
 const computer=/компьютер|ноутбук|клавиатур|программировал|за экраном/i.test(str);
 const phone=/телефон|позвонил|позвонила|звонок|смартфон/i.test(str);
 const cue=dialogueCue(str),talk=!!cue||/разговор|поговорил|обсуждал|встретил|пожали руки|пожал руку/i.test(str);
 const discovery=document&&/наш[её]л|нашла|обнаружил|отыскал/i.test(str);
 let mode=group?'group':pair?'pair':encounter?'dialogue':/погон|преслед/i.test(str)?'chase':discovery?'evidence':explicit?'action':movement?'action':document?'letter':phone?'phone':computer?'device':talk?'dialogue':'action';
 let pose=explicit||movement||(document?'read':phone?'phone':computer?'type':talk?'gesture':/задумал|размышлял/i.test(str)?'think':/испуг|вздрог/i.test(str)?'recoil':'idle');
 if(talk&&/пожали руки|пожал руку/i.test(str))pose='handshake';
 if(pair&&['key','gift','book-exchange','tool-exchange'].includes(pair))pose='handoff';
 if(encounter)pose='recoil';
 if(discovery)pose='reach';
 if(/показал[аи]? книгу|показывал[аи]? книгу/i.test(str))pose='book';
 if(!explicit&&!movement&&/осмотрел|осмотрела|изучал|изучала|рассматривал/i.test(str)){mode='action';pose='inspect';}
 if(/наступил закат|поднялся (?:туман|ветер)|начался (?:дождь|снег)|пош[её]л (?:снег|дождь)/i.test(str)&&!roles.length){mode='action';pose='idle';}
 if(!group&&!pair&&!movement&&!discovery&&!explicit&&cue){mode='dialogue';pose=cue==='listen'?'listen':'gesture';}
 const social=/друг|друз|подарок|пожали руки|дали пять|в кафе/i.test(str);
 const costume=social?'casual':actor===12?'business':actor===20?'period':actor===2||actor===19?'sport':prior?.costume==='casual'?'casual':null;
 const prop=/образец|пробирк/i.test(str)?'sample':null;
 const directMood=storyEmotion(str),priorMood=prior?.mood,continuation=!roles.length&&!group&&!movement&&!/спустя|на следующий|через год|позже/i.test(str);
 const mood=directMood||(continuation&&priorMood&&prior.moodAge===0?priorMood:null),moodAge=directMood?0:mood?1:2;
 return {actor,partner:partner===actor?(actor+3)%32:partner,mode,pose,group,pair,computer,phone,document,costume,prop,explicitActor:roles.length>0,dialogue:cue,mood,moodAge,beatText:str};
}
const groupFrom=s=>GROUP_RULES.find(([,rx])=>rx.test(s))?.[0]||null;
const PAIR_RULES=[['handshake',/пожали руки|пожал[аи]? руку|рукопожат/i],['high-five',/дали пять|дал пять|хлопнули ладонями/i],['fist-bump',/стукнулись кулаками|ударились кулаками/i],['gift',/подарил.{0,35}подарок|вручил.{0,35}подарок|передал[аи]?.{0,35}подарок|обменялись подарками/i],['key',/передал[аи]?.{0,35}ключ/i],['book-exchange',/передал[аи]?.{0,35}книгу/i],['tool-exchange',/передал[аи]?.{0,35}(?:молоток|инструмент)/i],['carry-together',/вдво[её]м.{0,35}(?:несли|подняли)|вместе несли|совместно подняли/i],['toast',/чокнулись|подняли бокалы/i],['tug',/тянули канат|перетягивали канат/i],['inspect-together',/вместе рассматривали|вдво[её]м изучали/i]];
const pairFrom=s=>PAIR_RULES.find(([,rx])=>rx.test(s))?.[0]||null;
const WEATHER_RULES=[['storm',/гроз[аыу]|гром|молни[яию]/i],['rain',/дожд|ливень|ливнем/i],['snow',/снег|снеж|метель/i],['fog',/туман|дымка/i],['smoke',/дым|задым/i],['wind',/ветер|ветра|ветром|порыв/i],['embers',/искры|угли|кост[её]р/i],['dust',/пыль|пыльн/i],['sunset',/закат|рассвет|золотой час/i],['moonlight',/лунный свет|под луной|лунная ночь/i],['neon',/неон|неонов/i],['spotlight',/прожектор|свет софитов/i],['emergency',/аварийное освещение|сигнальные огни/i]];
const atmosphereFrom=(text,location)=>WEATHER_RULES.find(([,rx])=>rx.test(text))?.[0]||(['rain','snow'].includes(location)?location:'clear');
const MODE_LABELS={pair:'Парное взаимодействие',group:'Массовая сцена',action:'Действие героя',letter:'Письмо / улика',phone:'Телефон / сообщение',chase:'Погоня / движение',room:'Комната / работа',street:'Город / движение',dialogue:'Разговор двух героев',portrait:'Эмоция / крупный план',evidence:'Тайна / улика',data:'Цифры / инфографика',history:'Архив / документ',device:'Экран / технология',reveal:'Финальное раскрытие'};
const MODE_POSE={pair:'handoff',group:'gesture',letter:'read',phone:'phone',chase:'run',room:'type',street:'walk',dialogue:'gesture',portrait:'gesture',evidence:'gesture',data:'point',history:'gesture',device:'type',reveal:'gesture'};
const MODE_EMOTION={pair:'focus',group:'focus',action:'focus',letter:'focus',phone:'surprise',chase:'surprise',room:'focus',street:'happy',dialogue:'speak',portrait:'surprise',evidence:'surprise',data:'speak',history:'focus',device:'focus',reveal:'happy'};
const ROUTES={mystery:['evidence','letter','street','history','portrait'],history:['history','letter','evidence','dialogue','portrait'],studio:['device','room','phone','data','portrait'],people:['dialogue','phone','portrait','room','street'],travel:['street','chase','dialogue','street','room'],numbers:['data','device','portrait','phone','data'],emotion:['portrait','dialogue','street','room','phone'],general:['room','dialogue','phone','street','portrait']};
function pieces(text,targetCount,parents=[]){
 const sentences=String(text||'').replace(/[\u0000-\u001f<>]/g,' ').trim()
  .split(/(?<=[.!?…])\s+|\s*[—–;:]\s*/).map(x=>x.trim()).filter(Boolean);
 if(!sentences.length){parents.push(...[0,1,2].map(i=>({id:i,text:''})));return ['Новая история','Продолжение истории','Итог истории'];}
 const count=Math.max(3,Math.min(18,targetCount)),out=[];
 // Join complete neighboring sentences if there are more sentences than available cuts.
 if(sentences.length>=count){
  let from=0;
  for(let i=0;i<count;i++){
   const n=Math.ceil((sentences.length-from)/(count-i));
   const beat=sentences.slice(from,from+n).join(' ');out.push(beat);parents.push({id:from,text:beat});from+=n;
  }
 }else{
  // Preserve short sentences as beats; split only longer beats to fill the timeline.
  const slots=sentences.map(()=>1);let assigned=slots.length;
  while(assigned<count){
   let best=-1,score=0;
   for(let i=0;i<sentences.length;i++){
    const words=sentences[i].split(/\s+/).filter(Boolean).length;
    const capacity=words/slots[i];
    if(words>=2*(slots[i]+1)&&capacity>score){best=i;score=capacity;}
   }
   if(best<0)break;slots[best]++;assigned++;
  }
  for(let i=0;i<sentences.length;i++){
   // Word joiner keeps two-word interaction cues (e.g. handshake) in the same beat.
   const safe=sentences[i].replace(/(пожали?|пожал)\s+(руки|руку)/ig,'$1\u2060$2')
    .replace(/(протянул)\s+(руку)/ig,'$1\u2060$2')
    // Preserve a complete verb-to-object handoff cue even if a sentence is split.
    .replace(/(?:передал|передала|передали|передаёт|передают|вручил|вручила|вручили|отдал|отдала|отдали|протянул|протянула|протянули)(?:\s+[^\s.!?]+){0,5}\s+(?:письмо|письма|конверт|документ|записку|пакет|ключ|предмет)/ig,
      phrase=>phrase.replace(/\s+/g,'\u2060'));
   const words=safe.split(/\s+/).filter(Boolean);let from=0;
   for(let n=0;n<slots[i];n++){
    if(from>=words.length)break;
    const length=Math.ceil((words.length-from)/(slots[i]-n));
    out.push(words.slice(from,from+length).join(' ').replace(/\u2060/g,' '));parents.push({id:i,text:sentences[i]});
    from+=length;
   }
  }
 }
 while(out.length<3){out.push(out[out.length-1]||'Продолжение истории');parents.push(parents.at(-1)||{id:0,text:''});}
 return out;
}
function theme(text){let best='general',score=0;for(const m of MOTIFS){const n=([...String(text).matchAll(new RegExp(m.rx.source,'ig'))]).length;if(n>score){score=n;best=m.id}}return best}
const YEAR=/(?:1[0-9]{3}|20[0-9]{2})\s*(?:год(?:у|а|ом)?|г\.)(?![а-яё])/i;
function chooseMode(fragment,base,index,total,seed,prev){
 let chosen=base;
 const route=ROUTES[base]||ROUTES.general;
 if(/(?:передал|передала|передали|передаёт|передают|вручил|вручила|вручили|отдал|отдала|отдали|протянул|протянула|протянули).{0,55}(?:письм|конверт|документ|записк|пакет|ключ|предмет)/i.test(fragment))chosen='dialogue';
 else if(/(?:рукопожат|пожал руку|пожали руки|взялись за руки|протянул руку)/i.test(fragment))chosen='dialogue';
 else if(/(?:наш[её]л|нашли|наход|обнаружил|отыскал|вскрыл).{0,65}(?:письм|конверт|документ|записк|улику)/i.test(fragment))chosen='evidence';
 else if(groupFrom(fragment))chosen='group';
 else if(explicitAction(fragment))chosen='action';
 else if(/(?:кивнул|кивнула|согласил|отшатнул|вздрог|прислушал|внимательно слушал)/i.test(fragment))chosen='portrait';
 else if(/(?:приветств|помахал|махал рукой|прощал)/i.test(fragment))chosen='portrait';
 else if(/(?:письмо|конверт|записк|телеграмм|бумаг|послани|запечат)/i.test(fragment))chosen='letter';
 else if(/(?:звон|телефон|смартфон|сообщени|переписк)/i.test(fragment))chosen='phone';
 else if(/(?:погон|преслед|догон|убежал|побеж|бежал|бежать)/i.test(fragment))chosen='chase';
 else if(metricFrom(fragment)||/(?:цена|сумм|млн|миллион|тысяч|доллар|рубл|процент|доход)/i.test(fragment))chosen='data';
 else if(YEAR.test(fragment))chosen='history';
 else if(/(?:архив|войн|СССР|Сталин|истори|документ|революц)/i.test(fragment))chosen='history';
 else if(/(?:тайн|скрыл|исчез|загад|тёмн|секрет|неизвест|ужас)/i.test(fragment))chosen='evidence';
 else if(/(?:разговор|сказал|встрет|друг|люди|семья|человек|спросил)/i.test(fragment))chosen='dialogue';
 else if(/(?:телефон|код|компьютер|программ|видео|экран|нейросет)/i.test(fragment))chosen='device';
 else if(/(?:бежал|улиц|город|поехал|дорог|двигал|пошёл|шёл)/i.test(fragment))chosen='street';
 else chosen=route[(index+seed%3)%route.length];
 if(index===total-1)chosen='reveal';
 if(index<total-1&&chosen==='reveal')chosen='portrait';
 // Never replace an explicit plot action with an unrelated shot just to avoid consecutive similar scenes.
 const semanticCue=/(?:рукопожат|пожал руку|пожали руки|взялись за руки|протянул руку|приветств|помахал|письмо|конверт|записк|звон|телефон|смартфон|сообщени|погон|преслед|догон|убежал|побеж|бежал|архив|войн|СССР|Сталин|тайн|секрет|исчез|сказал|спросил|ответил|ответила|рассказал|говорил|встрет|компьютер|программ|видео|улиц|город)/i.test(fragment);
 if(index<total-1&&chosen===prev&&!groupFrom(fragment)&&!explicitAction(fragment)&&!semanticCue&&!YEAR.test(fragment)&&!/(?:кивнул|кивнула|согласил|отшатнул|вздрог|прислушал|услышал)/i.test(fragment)){const alternatives=route.filter(x=>x!==prev&&x!=='reveal');chosen=alternatives[(seed+index)%alternatives.length]||'portrait'}
 return chosen;
}
function shotFor(mode,fragment,index,previous){
 if(mode==='evidence'&&/(?:наш[её]л|нашли|наход|обнаружил|отыскал|вскрыл)/i.test(fragment))return 'discovery';
 if(mode==='letter')return /(?:прочитал|читал|читает|развернул|изучал|прочёл|задумал)/i.test(fragment)?'reading':previous==='letter'?'reading':'insert';
 if(mode==='phone')return /(?:экран|сообщени|смс|переписк)/i.test(fragment)?'insert':'over-shoulder';
 if(mode==='dialogue'){
  // Physical exchange needs both hands in frame; speech turns may use
  // medium two-shots or opposing over-the-shoulder compositions.
  if(/(?:передал|передала|передали|передаёт|передают|вручил|вручила|вручили|отдал|отдала|отдали|протянул|протянула|протянули).{0,55}(?:письм|конверт|документ|записк|пакет|ключ|предмет)/i.test(fragment)||
    /(?:рукопожат|пожал руку|пожали руки)/i.test(fragment))return 'two-shot';
  if(/(?:спросил|вопрос|ответил|ответила|возразил|переспросил)/i.test(fragment))return 'reverse';
  if(/(?:слушал|прислушал|посмотрел|взглянул|молчал|выслушал)/i.test(fragment))return 'reaction';
  return ['two-shot','reaction','reverse'][index%3];
 }
 if(mode==='pair')return 'two-shot';
 if(mode==='group'||mode==='action')return 'wide';
 if(mode==='portrait')return 'close-up';
 if(mode==='chase'){
  if(/(?:оглянул|обернул|вздрог|испуг|заметил преслед)/i.test(fragment))return 'reaction';
  if(/(?:далек|пустынн|широк.*улиц|длинн.*улиц|впереди|на мосту)/i.test(fragment))return 'wide';
  return 'tracking';
 }
 if(mode==='history')return index%2?'insert':'wide';
 if(mode==='data'||mode==='device')return 'insert';
 if(mode==='reveal')return 'hero';
 return ['wide','medium','close-up'][index%3];
}
function setFor(fragment,overall,mode,previousLocation=''){
 const str=String(fragment||'');
 const specificPlace=PLACE_RULES.find(([,rx])=>rx.test(str));
 if(specificPlace)return specificPlace[0];
 // V16 continuity: a place mentioned in dialogue is not necessarily the current set.
 // Prefer explicit locative wording over incidental nouns and relationship cues.
 const locative=[
  ['station',/(?:на (?:станции|вокзале|перроне|платформе)|в метро|в поезде)/i],
  ['park',/(?:в (?:парке|саду|лесу|сквере))/i],
  ['alley',/(?:в переулке|на (?:тёмной |темной |ночной )?улице)/i],
  ['cafe',/(?:в (?:кафе|ресторане|кофейне))/i],
  ['archive',/(?:в (?:архиве|хранилище))/i],
  ['home',/(?:в (?:квартире|комнате|спальне)|дома)/i],
  ['office',/(?:в (?:офисе|банке|кабинете))/i],
  ['workshop',/(?:в (?:мастерской|лаборатории))/i]
 ];
 const explicit=locative.find(([,rx])=>rx.test(str));
 if(explicit)return explicit[0];
 const speech=/(?:сказал|спросил|ответил|рассказал|говорил|обсудил|поинтересовал|упомянул|слушал|кивнул)/i.test(str);
 const moved=/(?:приехал|приш[её]л|пришла|пришли|прибыл|вернул|переш[её]л|перешла|вош[её]л|вошла|выш[её]л|вышла|отправилс|отправилас|направилс|направилас|побежал|убежал|поехал)/i.test(str);
 if(previousLocation&&speech&&!moved)return previousLocation;
 // Prefer the location explicitly named in the current beat; global topic is fallback.
 if(/(?:станци|вокзал|метро|платформ|поезд|перрон)/i.test(str))return 'station';
 if(/(?:парке|парка|парк|сад|лес|дерев|природ|сквер)/i.test(str))return 'park';
 if(/(?:переул|погон|преслед|темн.*улиц|ночн.*улиц|бежал)/i.test(str))return 'alley';
 if(/(?:кафе|кофе|ресторан)/i.test(str))return 'cafe';
 if(mode==='dialogue'&&/(?:передал|передала|передали|передаёт|передают|вручил|вручила|вручили|отдал|отдала|отдали|протянул|протянула|протянули).{0,55}(?:письм|конверт|документ|записк|пакет|ключ|предмет)/i.test(str)&&previousLocation)return previousLocation;
 if(/(?:архив|письм|записк|документ|историч|секретн.*бумаг)/i.test(str))return 'archive';
 if(/(?:кафе|кофе|ресторан|встрет|друз|рукопожат|пожал руку)/i.test(str))return 'cafe';
 if(/(?:квартир|дом|комнат|спальн|семья|домой)/i.test(str))return 'home';
 if(/(?:офис|бизнес|компан|сотруд|менеджер|банк|сделк|доход)/i.test(str))return 'office';
 if(/(?:мастерск|робот|компьютер|программ|код|технолог|лаборатор)/i.test(str))return 'workshop';
 if(mode==='chase')return 'alley';
 if(mode==='history'||mode==='letter'||mode==='evidence'||overall==='history')return 'archive';
 if(overall==='people'||overall==='emotion')return 'cafe';
 if(overall==='numbers')return 'office';
 if(overall==='travel')return 'station';
 return 'workshop';
}
function actionFrom(text,mode){
 const s=String(text||'');
 const custom=explicitAction(s);if(custom)return custom;
 if(/(?:передал|передала|передали|передаёт|передают|вручил|вручила|вручили|отдал|отдала|отдали|протянул|протянула|протянули).{0,55}(?:письм|конверт|документ|записк|пакет|ключ|предмет)/i.test(s))return 'handoff';
 if(/(?:рукопожат|пожал руку|пожали руки|взялись за руки|протянул руку)/i.test(s))return 'handshake';
 if(/(?:отшатнул|вздрог|отпрянул|испугался|испугалась)/i.test(s))return 'recoil';
 if(/(?:кивнул|кивнула|кивнули|согласил|подтвердил)/i.test(s))return 'nod';
 if(/(?:прислушал|внимательно слушал|подслушал|услышал)/i.test(s))return 'listen';
 if(/(?:указал|показал|пальцем|указывает)/i.test(s))return 'point';
 if(/(?:телефон|звон|смартфон|сообщени|переписк)/i.test(s))return 'phone';
 if(/(?:письмо|конверт|прочитал|читать|записк|бумаг|документ)/i.test(s))return 'read';
 if(/(?:беж|погон|преслед|догон|убежал)/i.test(s))return 'run';
 if(/(?:привет|помахал|прощал|встречал)/i.test(s))return 'wave';
 if(/(?:думал|размышл|задум|вспомн|решил|сомнева)/i.test(s))return 'think';
 if(/(?:радост|побед|праздн|счастл|обрад)/i.test(s))return 'celebrate';
 return MODE_POSE[mode]||'gesture';
}
function metricFrom(text){const m=String(text).replace(new RegExp(YEAR.source,'ig'),'').match(/(?:\d[\d\s.,]*)(?:\s?(?:%|процент(?:а|ов)?|₽|рубл\w*|доллар\w*|\$|€))?/i);return m?m[0].trim().replace(/\s+/g,' ').slice(0,18):null}
// V12: deterministic scene composition. Keep actors in frame while varying visual
// framing of repeated shots; avoid semantic changes to actions, location and story.
const handsAction=action=>['book','write','take-note','camera','inspect','draw','hammer','read','phone','type-phone','check-watch','cup','drink','eat','shovel','open-door','knock'].includes(action);
function composeShots(scenes,seed){
 const positions=[-18,0,18,-10,12],cameras=['push','drift','track','pull'];
 for(let i=0;i<scenes.length;i++){
  const scene=scenes[i],previous=scenes[i-1];
  const repeated=Boolean(previous&&previous.mode===scene.mode&&previous.location===scene.location);
  let horizontal=positions[(i+seed%positions.length)%positions.length];
  if(repeated){
   horizontal=previous.composition?.horizontal>0?-20:20;
   // Stagger semantic close-ups and cutaways. The action is unchanged;
   // only its visual presentation alternates when a scene type repeats.
   if(scene.mode==='letter'&&scene.shot===previous.shot)
    scene.shot=previous.shot==='reading'?'insert':'reading';
   if(scene.mode==='chase')
    scene.shot=previous.shot==='tracking'?'wide':
      previous.shot==='wide'?'reaction':'tracking';
   if(scene.mode==='device'||scene.mode==='phone')
    scene.shot=previous.shot==='insert'?'over-shoulder':'insert';
   if(scene.mode==='dialogue'&&!['handshake','handoff'].includes(scene.pose)&&scene.shot===previous.shot)
    scene.shot=previous.shot==='two-shot'?'reaction':
      previous.shot==='reaction'?'reverse':'two-shot';
  }
  if(scene.mode==='portrait'||scene.mode==='reveal')horizontal=clamp(horizontal,-8,8);
  if(scene.mode==='dialogue')horizontal=clamp(horizontal,-12,12);
  if(scene.mode==='group'||scene.group||scene.mode==='pair'||scene.pair)horizontal=0;
  const zoom=scene.shot==='insert'?1.045:scene.shot==='close-up'?1.025:
    scene.mode==='portrait'?1.015:scene.mode==='chase'?1.025:
    scene.mode==='reveal'?1.015:1;
  const vertical=scene.mode==='portrait'?-7:
    scene.mode==='data'||scene.mode==='device'?3:0;
  const tilt=scene.mode==='chase'?.008:
    scene.mode==='portrait'||scene.mode==='dialogue'?0:(i%2===0?.003:-.003);
  if(previous&&previous.mode===scene.mode&&previous.camera===scene.camera)
   scene.camera=cameras[(cameras.indexOf(scene.camera)+1)%cameras.length];
  const lens=scene.group||scene.mode==='group'?'ensemble':scene.pair||scene.mode==='pair'?'interaction':scene.shot==='close-up'||scene.mode==='portrait'?'portrait':scene.shot==='insert'?'detail':scene.mode==='chase'?'motion':'standard';
  // A continuous event can be edited across multiple angles without
  // restarting the action at every cut. Preserve the wide shot first.
  const samePair=Boolean(scene.pair&&previous?.pair===scene.pair&&previous.beat===scene.beat&&previous.location===scene.location);
  const detailPair=samePair&&['key','gift','book-exchange','tool-exchange'].includes(scene.pair);
  const sameLocation=previous?.location===scene.location;
  const action=scene.pose,travel=['walk','run','march','sneak'].includes(action)||scene.mode==='chase'||scene.mode==='street';
  const reaction=['surprise','sad','angry','fear'].includes(scene.emotion)||['recoil','listen','think'].includes(action);
  const collective=Boolean(scene.group)||scene.mode==='group',interaction=Boolean(scene.pair)||['handoff','handshake'].includes(action);
  const quiet=['read','hold','write','inspect','take-note','book','idle','sit'].includes(action);
  // Graphic-specific shot intent. Existing modes and action timing remain unchanged.
  const intent=detailPair?'insert':collective?'establish':interaction?'two-shot':travel?'follow':reaction?'reaction':scene.mode==='letter'?'reading':scene.mode==='portrait'?'portrait':quiet?'observe':scene.mode==='dialogue'?'dialogue':!sameLocation?'establish':'medium';
  const edit=!previous?'cut':sameLocation?'cut':/прошло|спустя|на следующий|позже|тем временем|через некоторое/i.test(scene.text||'')?'dissolve':'cut';
  // The semantic storyboard uses purposeful coverage, not a random lens.
  // Only a plot-relevant close view is allowed to open a scene.
  let coverage=null;
  if(scene.semantic){
   const m=scene.semantic.mode,fullBody=['jump','dance','bow','crouch','sit','stand-up','lift','carry','stretch','march'].includes(action);
   const hands=['book','write','take-note','camera','inspect','draw','hammer','read','phone','type-phone','cup','drink','eat','shovel','open-door','knock'].includes(action);
   const sameAction=previous?.beat===scene.beat&&previous?.variant===scene.variant&&previous?.pose===action;
   coverage=collective||interaction||m==='dialogue'||fullBody?'wide':travel?(m==='action'?'follow':'wide'):
    m==='letter'?'letter':m==='device'?'workstation':m==='evidence'?'discovery':m==='phone'?'wide':hands?'hands':reaction?'face':'medium';
   // Establish the action before punching in. Same-beat cuts use distinct scale,
   // not random tilts or a repeated close-up of the same body.
   if(!sameAction&&hands&&i>0&&previous?.location!==scene.location)coverage='medium';
   if(sameAction&&(coverage==='hands'||coverage==='face')&&previous?.composition?.coverage===coverage)coverage='medium';
   else if(sameAction&&previous?.composition?.coverage==='medium'&&hands)coverage='hands';
   if(!sameAction&&i>0&&previous?.location!==scene.location&&coverage==='medium')coverage='wide';
  }
  const cinema=interaction?'interaction':travel?'follow':collective?'establish':reaction?'reaction':handsAction(action)?'detail':!sameLocation&&i>0?'establish':i===0?'hook':'observe';
  scene.composition={horizontal,vertical,zoom,tilt,hook:i===0,lens,detailPair,intent,edit,coverage,cinema};
 }
 for(let i=0;i<scenes.length;){
  const first=scenes[i];let j=i+1;
  if(first.pair||['action','evidence','device','street','chase','letter','phone','dialogue'].includes(first.semantic?.mode))while(j<scenes.length&&scenes[j].beat===first.beat&&scenes[j].location===first.location&&scenes[j].variant===first.variant&&scenes[j].pair===first.pair&&(first.pair||scenes[j].semantic?.mode===first.semantic?.mode&&scenes[j].pose===first.pose))j++;
  if(j-i>1){
   const start=first.start,end=scenes[j-1].end;
   for(let k=i;k<j;k++){scenes[k].composition.eventStart=start;scenes[k].composition.eventEnd=end;}
  }
  i=j;
 }
 return scenes;
}
function eraFor(text,previous='default'){
 const s=String(text||'');
 if(/ссср|советск|середин[аеы] двадцатого века|(?:19[3-8][0-9])\s*(?:год|г\.)/i.test(s))return 'soviet';
 if(/средневек|царск|императорск|дореволюцион|(?:18[0-9]{2})\s*(?:год|г\.)/i.test(s))return 'historic';
 if(/современн|наши дни|двадцать перв(?:ый|ого) век/i.test(s))return 'modern';
 return previous;
}
function create(text,duration=18,options={}){
 text=String(text||'').replace(/\s+/g,' ').trim().slice(0,1600);
 duration=clamp(Number(duration)||18,6,60);
 const sentences=text.split(/[.!?…]+/).map(x=>x.trim()).filter(Boolean);
 // Budget cuts against the minimum shot hold; long scripts use 14–18 shots.
 const limit=Math.min(18,Math.floor(duration/1.4));
 const planned=clamp(Math.max(Math.round(duration/2.3),Math.min(sentences.length,limit)),3,limit);
 const parents=[],parts=pieces(text,planned,parents),count=parts.length;
 const overall=theme(text),variation=Number.isInteger(options.variation)?options.variation:0;
 const seed=hash((text||'Golosovaya')+(variation?'|'+variation:''));
 const castSize=window.MotionEngine?.characterCount||32;
 const mainRole=roleFrom(text),hero=mainRole===null?seed%castSize:mainRole%castSize;
 const partner=(/незнакомец|детектив/i.test(text)?30:mainRole===20?21:mainRole===14?17:(hero+3)%castSize)%castSize;
 const weights=parts.map(x=>Math.max(20,x.length)),total=weights.reduce((a,b)=>a+b,0);
 const minimum=1.4,free=Math.max(0,duration-count*minimum);
 let position=0,prev='';const scenes=[];
 for(let i=0;i<count;i++){
  const end=i===count-1?duration:position+minimum+free*weights[i]/total;
  const parent=parents[i],beatText=parent?.text||parts[i],group=groupFrom(beatText),pair=pairFrom(beatText),explicit=explicitAction(beatText);
  let mode=chooseMode(parts[i],overall,i,count,seed,prev);
  if(i<count-1){
   if(pair)mode='pair';
   else if(group)mode='group';
   else if(explicit)mode='action';
   else if(/письм|конверт|записк/i.test(beatText))mode=chooseMode(beatText,overall,i,count,seed,prev);
   else if(/телефон|смартфон|звон|сообщени/i.test(beatText))mode='phone';
   else if(/компьютер|серверн|программ/i.test(beatText))mode='device';
   else if(mode==='phone'||mode==='device')mode='portrait';
  }
  const cam=['push','drift','track','pull'][(seed+i*3)%4];
  const shot=i===count-1?'hero':shotFor(mode,parts[i],i,prev);
  const previousScene=scenes[scenes.length-1];
  const sameBeat=i>0&&parents[i-1]?.id===parent?.id;
  // Keep the named set of the complete sentence even if a cut separates a location from its action.
  const namedPlace=PLACE_RULES.some(([,rx])=>rx.test(beatText))||/на вокзале|на станции|в кафе|в парке|в архиве|в офисе|в мастерской|в переулке|на улице|дома|в комнате|в квартире/i.test(beatText);
  const moved=/приехал|приш[её]л|пришла|переш[её]л|выш[её]л|вышла|уш[её]л|ушла|поехал|отправилс/i.test(beatText);
  const retain=previousScene&&!namedPlace&&!moved&&(pair||explicit||group||atmosphereFrom(beatText,'')!=='clear'||/увидел|увидела|удивил|задумал|улыбнул/i.test(beatText));
  const location=sameBeat||retain?previousScene.location:setFor(beatText,overall,mode,previousScene?.location||'');
  const transition=!previousScene?'cut':
   mode==='chase'||mode==='street'?'slide':
   previousScene.location===location?'dissolve':
   mode==='reveal'?'dissolve':i%3===0?'wipe':'dissolve';
  const item={index:i,start:Number(position.toFixed(4)),end:Number(end.toFixed(4)),mode,camera:cam,shot,transition,
   pose:explicit||actionFrom(mode==='letter'||mode==='phone'||mode==='device'?beatText:parts[i],mode),emotion:/плач|расстро|груст|печал|потеря/i.test(parts[i])?'sad':/испуг|ужас|удив|внезап|неожидан|вздрог|отшатнул|отпрянул/i.test(parts[i])?'surprise':/зл|крич|руга|сердит/i.test(parts[i])?'angry':/сме|радост|улыб|счастл/i.test(parts[i])?'happy':MODE_EMOTION[mode],variant:hero,secondaryVariant:partner===hero?(hero+3)%castSize:partner,metric:metricFrom(parts[i]),
   location,atmosphere:atmosphereFrom(parent?.text||parts[i],location),group:mode==='group'||mode==='reveal'?group:null,pair:mode==='pair'||mode==='reveal'?pair:null,beat:parent?.id??i,
   title:parts[i].split(' ').slice(0,7).join(' ').slice(0,55),label:MODE_LABELS[mode],text:parts[i]};
  if(/преломлен|(?:луч|свет).{0,70}(?:границ|направлен|угол)|(?:границ|направлен|угол).{0,70}(?:луч|свет)/i.test(beatText)&&
     /свет|луч|вод[ауеы]|воздух/i.test(beatText))item.diagram='refraction';
  if(item.pose==='jump'&&/через (?:деревянн[а-яё]+ )?(?:ящик|коробк)/i.test(beatText))item.obstacle='crate';
  if(/термос/i.test(text)&&/термос|(?:нал[еи]|нали[вл]).{0,28}(?:чай|кофе|напит)|(?:закр|откр).{0,20}крышк/i.test(beatText))
   item.productShot=/нал[еи]|нали[вл]/i.test(beatText)?'pour':/крышк/i.test(beatText)?'close':'hero';
  scenes.push(item);prev=mode;position=end;
 }
 if(options.graphic){
  let state=null,lastBeat=null,lastLocation=null;
  for(let i=0;i<scenes.length;i++){
   const scene=scenes[i],beat=parents[i]?.text||scene.text;
   if(scene.beat!==lastBeat){state=semanticBeat(beat,state,seed);lastBeat=scene.beat;}
   // Weather is atmosphere rather than an unrelated replacement location.
   const explicitPlace=PLACE_RULES.find(([id,rx])=>!['snow','rain'].includes(id)&&rx.test(beat));
   const outdoorCue=/на улице|под открытым небом/i.test(beat);
   const weatherOnly=!explicitPlace&&!outdoorCue&&atmosphereFrom(beat,'')!=='clear';
   if(outdoorCue&&!explicitPlace)scene.location='alley';
   else if(weatherOnly&&lastLocation)scene.location=lastLocation;
   else if(!explicitPlace&&!/на улице|в переулке|в кафе|в архиве|на вокзале|в офисе|в мастерской|дома|в комнате|на станции|прибыл|приехал|приш[её]л|пришла/i.test(beat)&&lastLocation)scene.location=lastLocation;
   lastLocation=scene.location;
   const mode=state.mode;
   scene.variant=state.actor;scene.secondaryVariant=state.partner;
   scene.pose=state.pose;scene.group=state.group;scene.pair=state.pair;
   scene.semantic={...state};if(state.mood)scene.emotion=state.mood;scene.label=MODE_LABELS[mode];
   scene.shot=shotFor(mode,beat,i,scenes[i-1]?.semantic?.mode);
   if(i<scenes.length-1)scene.mode=mode;
   else scene.mode='reveal'; // preserve public plan schema; render the actual final action.
  }
 }
 let era='default';for(let i=0;i<scenes.length;i++){era=eraFor(parents[i]?.text||scenes[i].text,era);scenes[i].era=era;}
 composeShots(scenes,seed);
 return {version:3,engine:options.graphic?'offline-semantic-v2':'offline-rules',theme:overall,duration,seed,scenes};
}
function validate(plan){if(!plan||plan.version!==3||!Array.isArray(plan.scenes)||plan.scenes.length<2||plan.scenes.length>20)return false;let last=0;for(const scene of plan.scenes){if(!Object.prototype.hasOwnProperty.call(MODE_LABELS,scene.mode)||(scene.transition&&!['cut','dissolve','slide','wipe'].includes(scene.transition))||!Number.isFinite(scene.start)||!Number.isFinite(scene.end)||scene.start<last-0.002||scene.end<=scene.start||scene.end>61)return false;last=scene.end}return Math.abs(last-plan.duration)<0.05&&plan.scenes.slice(0,-1).every(x=>x.mode!=='reveal')&&plan.scenes.at(-1).mode==='reveal'}
function colorHex(c,from,to,n){const v=c.createLinearGradient(0,from,0,to);v.addColorStop(0,n[0]);v.addColorStop(1,n[1]);return v}
function rect(c,x,y,w,h,color,r=0){c.fillStyle=color;if(r){c.beginPath();c.roundRect(x,y,w,h,r);c.fill()}else c.fillRect(x,y,w,h)}
function circle(c,x,y,r,color){c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill()}
function text(c,value,x,y,sz=16,color='#f8ecdc',width=365){c.fillStyle=color;c.font=`800 ${sz}px "DejaVu Sans",sans-serif`;c.textAlign='center';c.fillText(String(value||''),x,y,width);c.textAlign='start'}
let scenePanelsVisible=false;
function panel(c,top,heading,sub,P){
 if(!scenePanelsVisible)return;
 rect(c,35,top,362,89,'#0e1c2de8',11);c.lineWidth=2;c.strokeStyle=P.accent;c.strokeRect(35,top,362,89);
 text(c,heading,216,top+39,22,'#f3e8d5',327);text(c,sub,216,top+66,12,P.secondary,330);
}
// Deterministic blocking: depth rows are drawn back-to-front. Each actor has
// stable identity and phase, no per-frame randomness, and bounded travel.
function groupActors(kind,seed=0,t=0,hero=0,secondary=3,castSize=32){
 const specs={
  march:{rows:3,cols:4,pose:'march',spacing:102,shift:28},
  audience:{rows:3,cols:5,pose:'applaud',spacing:83,shift:0},
  queue:{rows:1,cols:5,pose:'idle',spacing:76,shift:4},
  meeting:{rows:2,cols:3,pose:'gesture',spacing:121,shift:0},
  dance:{rows:2,cols:4,pose:'dance',spacing:101,shift:10},
  workers:{rows:2,cols:4,pose:'carry',spacing:103,shift:12},
  classroom:{rows:3,cols:4,pose:'sit',spacing:101,shift:0},
  crowd:{rows:3,cols:4,pose:'walk',spacing:102,shift:19}
 };
 const q=specs[kind]||specs.crowd,actors=[],count=q.rows*q.cols;
 const used=new Set(),total=Math.max(16,castSize);
 for(let row=0;row<q.rows;row++){
  const depth=q.rows===1?.75:row/(q.rows-1),scale=.40+depth*.25;
  for(let col=0;col<q.cols;col++){
   const i=row*q.cols+col,phase=((seed+i*73)%97)/97;
   let variant=i===count-1?hero:i===count-2?secondary:(seed+i*7)%total;
   if(i<count-2){while(used.has(variant)||variant===hero||variant===secondary)variant=(variant+1)%total;used.add(variant);}
   let pose=q.pose;
   if(kind==='meeting')pose=['gesture','listen','nod','explain','idle','think'][i%6];
   if(kind==='queue')pose=['idle','check-watch','type-phone','idle','think'][i%5];
   if(kind==='workers')pose=['carry','lift','hammer','sweep','write','inspect','pull','push'][i%8];
   if(kind==='classroom')pose=['sit','write','book','listen'][i%4];
   if(kind==='audience'&&i%5===0)pose='listen';
   const sway=q.shift*Math.sin(t*.72+phase*6.28);
   let x=216+(col-(q.cols-1)/2)*q.spacing*(.79+depth*.21)+sway;
   let y=335+depth*155;
   // Keep parade formation deliberate; natural crowds stagger positions and
   // eyelines with deterministic spacing, without changing depth-row ordering.
   const informal=['crowd','dance','workers','meeting'].includes(kind);
   if(informal){x+=((i*41+seed)%29-14)+(row%2?9:-9);y+=((i*17+seed)%19-9);}
   if(kind==='queue'){x=64+col*76+sway;y=435+col*10;}
   actors.push({x:clamp(x,46,386),y,scale,pose,variant,facing:kind==='march'?1:kind==='audience'||kind==='classroom'?1:i%3===0?-1:1,walk:t*(1.3+phase*.4)+phase,actionStrength:.76+phase*.22,actionPhase:(t*.48+phase)%1,time:t+phase*.8,emotion:kind==='dance'||kind==='audience'?'happy':'focus'});
  }
 }
 return actors.sort((a,b)=>(a.y+a.scale*164)-(b.y+b.scale*164));
}
function drawGroup(engine,scene,t,P){
 const cast=groupActors(scene.group||'crowd',engine.options.plan.seed,t,scene.variant,scene.secondaryVariant,window.MotionEngine?.characterCount||32);
 // Match clothing to the scene rather than putting chefs, pilots and
 // laboratory staff in an unrelated historical crowd. Preserve individual
 // faces and body proportions in the rig via contextual costume overrides.
 const historical=engine.options.plan.theme==='history'||/историк|архив|старин|советск|импери|революц|прошлых век/i.test(engine.options.plan.scenes.map(s=>s.text).join(' '));
 const kind=scene.group||'crowd';
 for(let i=0;i<cast.length;i++){
  const {time,...options}=cast[i];
  if(kind==='workers'&&scene.pose==='carry')options.pose=i%3===0?'lift':'carry';
  if(kind==='classroom')options.variant=i%4===0?9:scene.variant===8?8:28;
  const costume=kind==='march'?'uniform':kind==='workers'?'workwear':kind==='classroom'?'casual':historical?'period':kind==='meeting'?'business':null;
  if(historical&&['type-phone','check-watch'].includes(options.pose))options.pose='idle';
  const viewAngle=kind==='classroom'?[-.5,.3,.65,-.32][i%4]:kind==='audience'?Math.PI-(i%3)*.16:kind==='march'?1.25:kind==='crowd'?[-1.25,.32,2.68,1.12][i%4]:kind==='workers'?[-.92,.65,1.35,2.9][i%4]:undefined;
  const seated=engine.options.characterStyle==='graphic'&&kind==='classroom';
  if(seated){
   const c=engine.c,x=options.x,y=options.y,k=options.scale;
   rect(c,x-36*k,y+72*k,72*k,66*k,'#5e4d3d',6*k);
   rect(c,x-34*k,y+133*k,68*k,10*k,'#83694f',2*k);
   for(const d of [-1,1])rect(c,x+d*27*k-3*k,y+138*k,6*k,62*k,'#473d37',2*k);
  }
  engine.human(time,{...options,costume,viewAngle,seated,P});
  if(seated){
   const c=engine.c,x=options.x,y=options.y,k=options.scale;
   rect(c,x-52*k,y+113*k,104*k,15*k,'#b28b65',3*k);
   rect(c,x-49*k,y+128*k,98*k,21*k,'#70523d',2*k);
   for(const d of [-1,1])rect(c,x+d*42*k-3*k,y+146*k,6*k,53*k,'#473d37',2*k);
  }
 }
}
// Shared scene-space wrist targets, phase-driven motion and object ownership.
function pairTargets(kind,phase){
 const p=clamp(phase),contact=smooth(clamp((p-.10)/.32))*smooth(clamp((.94-p)/.25));
 const y=kind==='high-five'?408:kind==='fist-bump'?482:kind==='toast'?470:kind==='carry-together'?548:kind==='tug'?530:kind==='handshake'?493:501;
 const spread=kind==='carry-together'?32:kind==='tug'?43:kind==='toast'?13:kind==='inspect-together'?17:kind==='high-five'?3:kind==='handshake'||kind==='fist-bump'?5:9;
 const sway=kind==='tug'?12*Math.sin(p*Math.PI*4):kind==='carry-together'?5*Math.sin(p*Math.PI*2):0;
 const pump=kind==='handshake'?Math.sin(p*Math.PI*6)*4*contact:0;
 return {strength:contact,a:{x:216-spread+sway,y:y+pump},b:{x:216+spread+sway,y:y+pump},acquired:smooth(clamp((p-.46)/.08))};
}
function eventPhase(scene,t,localTime,art){
 const {eventStart,eventEnd}=scene.composition||{};
 return art==='graphic'&&Number.isFinite(eventStart)&&eventEnd>eventStart?clamp((t-eventStart)/(eventEnd-eventStart)):localTime;
}
function drawPair(engine,scene,t,phase,P){
 const kind=scene.pair||'high-five',q=pairTargets(kind,phase),c=engine.c;
 const graphic=engine.options.characterStyle==='graphic';
 const exchange=['gift','key','book-exchange','tool-exchange'].includes(kind);
 const receiverHold=graphic&&exchange?smooth(clamp((phase-.54)/.24)):0;
 const base={scale:graphic?1.10:.96,pose:kind==='high-five'?'wave':kind==='handshake'?'handshake':'handoff',emotion:kind==='tug'?'focus':'happy',gazeX:.67,viewAngle:graphic?.68:1.10,actionStrength:q.strength,actionPhase:phase,costume:scene.semantic?.costume,P};
 const approach=graphic?12*q.strength:0;
 const a=engine.human(t,{...base,x:122+approach,y:graphic?412:432,variant:scene.variant,facing:1,contactTarget:{...q.a,strength:q.strength}});
 const b=engine.human(t,{...base,x:310-approach,y:graphic?412:432,variant:scene.secondaryVariant,facing:-1,actionStrength:Math.max(q.strength,receiverHold*.58),contactTarget:receiverHold>0?{x:q.b.x+receiverHold*48,y:q.b.y+receiverHold*20,strength:Math.max(q.strength,receiverHold)}:{...q.b,strength:q.strength}});
 const aw=a.wrist,bw=b.wrist;
 const x=aw.x+(bw.x-aw.x)*q.acquired,y=aw.y+(bw.y-aw.y)*q.acquired;
 if(['high-five','fist-bump','handshake'].includes(kind))return;
 c.save();
 if(kind==='tug'){c.beginPath();c.moveTo(aw.x-25,aw.y);c.lineTo(aw.x,aw.y);c.quadraticCurveTo(216,(aw.y+bw.y)/2+8,bw.x,bw.y);c.lineTo(bw.x+25,bw.y);c.strokeStyle='#c4a279';c.lineWidth=5;c.stroke();}
 else if(kind==='toast'){for(const w of [aw,bw]){rect(c,w.x-10,w.y-28,20,19,'#dcab62',5);rect(c,w.x-2,w.y-10,4,16,'#dbe5d9',1);rect(c,w.x-8,w.y+6,16,3,'#dbe5d9',1);}}
 else if(kind==='carry-together'||kind==='inspect-together'){
  c.translate((aw.x+bw.x)/2,(aw.y+bw.y)/2);
  c.rotate(Math.atan2(bw.y-aw.y,bw.x-aw.x));
  const width=Math.max(24,Math.hypot(bw.x-aw.x,bw.y-aw.y)+14);
  rect(c,-width/2,-22,width,39,kind==='carry-together'?'#a27b50':'#dbc6a0',4);
  rect(c,-width/2+6,-14,width-12,3,'#694c39',1);
 }else{
  c.translate(x,y-8);c.rotate(-.12+.23*q.acquired);
  if(kind==='gift'){rect(c,-23,-23,46,40,'#a75861',5);rect(c,-4,-23,8,40,'#f1cb8b',1);rect(c,-23,-7,46,7,'#f1cb8b',1);}
  if(kind==='key'){circle(c,-13,0,8,'#c9ad68');circle(c,-13,0,4,'#283749');rect(c,-5,-2,27,4,'#c9ad68',1);rect(c,15,1,6,8,'#c9ad68',1);}
  if(kind==='book-exchange'){rect(c,-20,-24,40,48,'#6d5a89',3);rect(c,-14,-19,30,38,'#e0cba6',2);rect(c,-18,-23,5,46,'#51446a',1);}
  if(kind==='tool-exchange'){rect(c,-4,-22,8,42,'#a47753',2);rect(c,-19,-26,38,12,'#aebac0',3);}
 }
 c.restore();
}
// Compute a camera transform from normalized shot time only, making seek,
// preview, render and offline export agree. Protected actions receive a wide lens.
// Fit a declared region of interest into the viewport while retaining the
// entire background. Bounds are conservative rig-space estimates, not image QA.
function fitCoverage(bounds,desiredScale,focusX=216,focusY=365){
 const [l,top,r,bottom]=bounds,pad=12;
 const scale=Math.max(1,Math.min(desiredScale,(W-2*pad)/Math.max(1,r-l),(H-2*pad)/Math.max(1,bottom-top)));
 const lowX=Math.max(W-W*scale,pad-l*scale),highX=Math.min(0,W-pad-r*scale);
 const lowY=Math.max(H-H*scale,pad-top*scale),highY=Math.min(0,H-pad-bottom*scale);
 const tx=lowX<=highX?clamp(focusX-(l+r)*scale/2,lowX,highX):clamp(focusX-(l+r)*scale/2,W-W*scale,0);
 const ty=lowY<=highY?clamp(focusY-(top+bottom)*scale/2,lowY,highY):clamp(focusY-(top+bottom)*scale/2,H-H*scale,0);
 return {scale,dx:tx+216*(scale-1),dy:ty+384*(scale-1),roll:0,pivotY:384,lens:scale>1.35?'detail':'standard'};
}
function cameraFrame(scene,localTime,art='editorial'){
 const u=clamp(localTime),p=smooth(u),f=scene.composition||{};
 const ensemble=scene.mode==='group'||Boolean(scene.group),pair=scene.mode==='pair'||Boolean(scene.pair);
 const protectedFrame=ensemble||pair||['handshake','handoff'].includes(scene.pose);
 const lens=ensemble?'ensemble':pair?'interaction':f.lens||(scene.mode==='portrait'?'portrait':'standard');
 const close=scene.shot==='close-up'&&!protectedFrame;
 const amplitude=protectedFrame?.025:scene.mode==='chase'?.095:.075;
 let scale=scene.camera==='push'?1+amplitude*p:scene.camera==='pull'?1+amplitude*(1-p):1+amplitude*.36;
 scale*=protectedFrame?1:close?1.11:scene.shot==='reading'?1.05:scene.shot==='insert'?1.035:1;
 scale*=protectedFrame?1:clamp(Number(f.zoom)||1,1,1.055);
 if(f.hook&&!protectedFrame)scale*=1+.026*smooth(clamp(u/.36));
 // Background art fills the viewport at scale 1. Limit camera translation
 // to the actual overscan so no black edge is revealed on wide shots.
 const offsetX=protectedFrame?0:clamp(Number(f.horizontal)||0,-24,24);
 const offsetY=clamp(Number(f.vertical)||0,-12,12);
 const travel=scene.camera==='track'?(p-.5)*(protectedFrame?8:28):scene.camera==='drift'?Math.sin((u-.5)*Math.PI)*(protectedFrame?3:8):0;
 const maxX=Math.max(0,(scale-1)*216-1),maxY=Math.max(0,(scale-1)*315-1);
 const dx=clamp(offsetX+travel,-maxX,maxX),dy=clamp(offsetY,-maxY,maxY);
 const roll=protectedFrame?0:clamp(Number(f.tilt)||0,-.014,.014)*Math.sin(Math.PI*u)*Math.min(1,(scale-1)*20);
 // Intentional insert: optical crop of the same animated hands and prop,
 // not a second oversized floating object. Never crop the first pair shot.
 if(art==='graphic'&&!scene.qaFallback&&scene.semantic&&f.coverage){
  const m=scene.semantic.mode;
  if(f.detailPair)return fitCoverage([134,435,298,565],1.48+.06*p,216,406);
  if(f.coverage==='workstation')return fitCoverage([76,299,397,672],1.08+.035*p,230,423);
  if(f.coverage==='discovery')return fitCoverage([22,310,339,671],1.08+.04*p,180,421);
  if(f.coverage==='follow'){
   const phase=Number.isFinite(f.eventStart)&&Number.isFinite(f.eventEnd)?clamp((scene.start+u*(scene.end-scene.start)-f.eventStart)/(f.eventEnd-f.eventStart)):u;
   const x=112+208*smooth(phase);
   return fitCoverage([x-91,302,x+91,646],1.07+.025*Math.sin(Math.PI*phase),216,402);
  }
  if(f.coverage==='wide'){
   if(ensemble||pair||m==='dialogue'||m==='chase'||['jump','stretch','dance','march','carry','lift'].includes(scene.pose))return {scale:1,dx:0,dy:0,roll:0,pivotY:384,lens:'standard'};
   return fitCoverage([42,220,390,683],1.035+.025*p,216,410);
  }
  if(f.coverage==='letter')return fitCoverage([112,270,320,550],(f.hook?1.40:1.23)+.04*p,216,368);
  if(f.coverage==='hands')return fitCoverage([88,310,344,623],(f.hook?1.38:1.32)+.065*p,216,411);
  if(f.coverage==='face')return fitCoverage([132,292,300,508],(f.hook?1.65:1.48)+.065*p,216,340);
  const reverse=scene.camera==='pull';
  return fitCoverage([88,280,344,680],1.10+.06*(reverse?1-p:p),216+(f.horizontal||0)*.35,408);
 }
 if(art==='graphic'&&!scene.qaFallback&&(f.detailPair||(scene.mode==='letter'&&scene.shot==='insert'))){
  const pairDetail=Boolean(f.detailPair),zoom=(pairDetail?1.66:1.86)+.06*p;
  return {scale:zoom,dx:0,dy:pairDetail?-106:-105,roll:0,pivotY:pairDetail?516:506,lens:'detail'};
 }
 if(art==='graphic'&&!scene.qaFallback){
  const intent=f.intent||'medium';
  // Avoid random rotations, keep the action visible and preserve screen direction.
  // All transforms are functions of absolute shot progress, so seeking is deterministic.
  if(intent==='establish'||intent==='two-shot')return {scale:1+.012*p,dx:0,dy:0,roll:0,pivotY:384,lens};
  if(intent==='follow'){
   const z=1.045+.025*p,margin=(z-1)*216-1;
   return {scale:z,dx:clamp((.5-p)*25,-margin,margin),dy:0,roll:0,pivotY:410,lens:'motion'};
  }
  if(intent==='reading')return {scale:1.07+.07*p,dx:0,dy:0,roll:0,pivotY:400,lens:'standard'};
  if(intent==='portrait'||intent==='reaction'){
   const closeUp=scene.mode==='portrait',z=closeUp?1.025+.035*p:1.10+.085*p;
   return {scale:z,dx:0,dy:0,roll:0,pivotY:380,lens:'portrait'};
  }
  if(intent==='dialogue')return {scale:1.02+.025*p,dx:0,dy:0,roll:0,pivotY:420,lens:'standard'};
  if(intent==='observe')return {scale:1.025+.055*p,dx:0,dy:0,roll:0,pivotY:430,lens:'standard'};
  return {scale:1.03+.035*p,dx:0,dy:0,roll:0,pivotY:384,lens:'standard'};
 }
 const pivotY=lens==='portrait'?367:lens==='detail'?340:315;
 return {scale,dx,dy,roll,pivotY,lens};
}
function drawRefraction(c,t){
 // The normal is vertical. In water the transmitted ray bends towards it.
 const x=216,y=364,index=1.333;
 const angle=.58+.16*Math.sin(t*1.2),transmitted=Math.asin(Math.sin(angle)/index);
 const start={x:x-Math.tan(angle)*132,y:y-132},end={x:x+Math.tan(transmitted)*132,y:y+132};
 const line=(a,b,color,width)=>{
  c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);c.stroke();
 };
 rect(c,39,161,354,414,'#101f33',18);
 c.save();c.beginPath();c.roundRect(39,161,354,414,18);c.clip();
 rect(c,39,y,354,211,'#154457');
 line({x:39,y},{x:393,y},'#74d9ed',2);
 c.setLineDash([7,6]);line({x,y:212},{x,y:532},'#b0c5d0',1.5);c.setLineDash([]);
 line(start,{x,y},'#ffdc80',4);line({x,y},end,'#ffdc80',4);
 const tip=(a,b)=>{
  const direction=Math.atan2(b.y-a.y,b.x-a.x);
  c.fillStyle='#ffdc80';c.beginPath();c.moveTo(b.x,b.y);
  for(const side of [-1,1])c.lineTo(b.x-13*Math.cos(direction+side*.48),b.y-13*Math.sin(direction+side*.48));
  c.closePath();c.fill();
 };
 tip(start,{x,y});tip({x,y},end);
 text(c,'ВОЗДУХ',313,199,13,'#d8e3e9');
 text(c,'ВОДА',319,551,13,'#b5edfa');
 c.restore();
 text(c,'ПРЕЛОМЛЕНИЕ СВЕТА',216,127,20,'#f6f1d9');
}
function drawDrinkware(c,t,phase,shot,P){
 // Keep the same vessel silhouette and finish across inserts.
 const rail=c.createLinearGradient(0,460,0,690);
 rail.addColorStop(0,'#2c3844');rail.addColorStop(1,'#0e1926');
 rect(c,0,477,432,230,rail);
 c.save();c.globalAlpha=.55;c.beginPath();c.ellipse(217,522,132,24,0,0,Math.PI*2);
 c.fillStyle='#060b13';c.fill();c.restore();
 const pour=shot==='pour',close=shot==='close';
 if(pour){
  const tea=c.createLinearGradient(235,435,315,489);
  tea.addColorStop(0,'#c17a3e');tea.addColorStop(1,'#4a2722');
  rect(c,244,430,69,95,'#b6c0b9',12);
  const surface=436+26*(1-phase);
  rect(c,252,surface,53,517-surface,tea,8);
 }
 c.save();
 c.translate(pour?183:216,pour?365:372);
 c.rotate(pour?1.15*Math.sin(Math.PI*phase):.025*Math.sin(t*1.7));
 const metal=c.createLinearGradient(-50,0,50,0);
 metal.addColorStop(0,'#152e3d');metal.addColorStop(.26,'#426975');
 metal.addColorStop(.47,'#94b9bb');metal.addColorStop(.64,'#50727c');metal.addColorStop(1,'#203943');
 rect(c,-50,-120,100,262,metal,28);
 rect(c,-44,-129,88,30,'#557987',8);
 rect(c,-48,93,96,25,'#243641',6);
 rect(c,-43,14,86,44,'#2e4856',7);
 rect(c,-31,32,62,3,P.accent,1);
 if(!pour){
  const lift=close?48*(1-phase):0;
  rect(c,-49,-152-lift,98,46,'#263c4c',13);
  for(let k=-34;k<=34;k+=8)rect(c,k,-138-lift,2,22,'#65818a',1);
 }
 c.restore();
 if(pour&&phase>.20&&phase<.80){
  const angle=1.15*Math.sin(Math.PI*phase),x=183+129*Math.sin(angle),y=365-129*Math.cos(angle);
  c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+20,y+52,279,451);
  c.strokeStyle='#d99450';c.lineWidth=3+Math.sin(t*11);c.stroke();
 }
}
function render(engine,seconds,transitionPass=false){
 const plan=engine.options.plan;
 if(!validate(plan))return false;
 const originalScene=plan.scenes.find(s=>seconds>=s.start&&seconds<s.end)||plan.scenes[plan.scenes.length-1];
 const scene=engine.options.characterStyle==='graphic'&&originalScene?.semantic?{...originalScene,mode:originalScene.semantic.mode}:originalScene;
 if(!scene||!MODE_LABELS[scene.mode])return false;
 const c=engine.c,style=engine.options.style||'amber';
 // Top-of-frame template labels are opt-in: captions and scene cards already
 // communicate the plot. Default-off also prevents double-exposed label boxes
 // during a cinematic dissolve.
 const previousPanelVisibility=scenePanelsVisible;
 scenePanelsVisible=engine.options.showSceneLabels===true;
 const P=(window.MotionPalettesObject&&window.MotionPalettesObject[style]) || {accent:style==='cyan'?'#5cebd2':style==='violet'?'#d9a8ff':'#ffb86c',secondary:'#61d6cc',sky:'#081831',base:'#201929',accentDark:'#e27942'};
 const localTime=clamp((seconds-scene.start)/(scene.end-scene.start),0,1);
 const p=smooth(localTime),t=seconds;
 // Acting fades in and out independently of the shot framing; individual arm
 // joints interpolate between neutral and story-specific poses.
 const acting=smooth(clamp((localTime-.07)/.20))*smooth(clamp((.98-localTime)/.20));
 c.setTransform(engine.canvas.width/W,0,0,engine.canvas.height/H,0,0);engine.clear(P.base);
 c.save();
 const camera=cameraFrame(scene,localTime,engine.options.characterStyle);
 c.translate(216+camera.dx,camera.pivotY+camera.dy);
 c.rotate(camera.roll);
 c.scale(camera.scale,camera.scale);
 c.translate(-216,-camera.pivotY);
 const grade=scene.qaFallback?'off':engine.options.cinemaGrade;
 const pose=scene.pose,emotion=scene.emotion,v=scene.variant,second=scene.secondaryVariant??((v+1)%4),mouth=engine.speechOpenAt(t);
 const location=scene.location||'workshop';
 if(engine.environment?.(t,P,location)){}
 else if(['station','park','alley'].includes(location))engine.exterior(t,P,location);
 else if(['archive','cafe','home','office','workshop'].includes(location))engine.interior(t,P,location);
 else engine.skyline(t,P);
 engine.comicDepth?.(t,P,location);
 engine.ambience(t,P,location,scene.mode==='reveal'?.55:1);
 const atmosphere=scene.qaFallback?'clear':scene.atmosphere||'clear';
 // World-space light anchor shared by all actors in a shot, including crowds.
 const baseMood=window.MotionCinema?.MOODS?.[location]||window.MotionCinema?.MOODS?.[window.MotionEngine?.environments?.[location]?.base];
 const key=atmosphere==='sunset'?[390,190]:atmosphere==='moonlight'?[72,96]:atmosphere==='spotlight'?[216,35]:atmosphere==='neon'?[42,180]:baseMood?.key||(['laboratory','server-room','factory','garage','bunker'].includes(location)?[88,165]:[322,125]);
 const lightPresets={sunset:{color:'#ffc17a',fill:'#8e93be',power:1.16,softness:.42,beam:true},moonlight:{color:'#a2c6ed',fill:'#556c95',power:.70,softness:.55,beam:true},spotlight:{color:'#ffe0b0',fill:'#53647c',power:1.24,softness:.22,beam:true},neon:{color:'#e6a1df',fill:'#61c8cf',power:1.0,softness:.48,beam:false},fog:{color:'#d2e1de',fill:'#a3b9c4',power:.85,softness:.95},rain:{color:'#b2ccdf',fill:'#647e9a',power:.82,softness:.85},storm:{color:'#aac3e7',fill:'#596c8f',power:.69,softness:.78},snow:{color:'#e5eff4',fill:'#a0b9cf',power:1.03,softness:.90},smoke:{color:'#e0bd91',fill:'#858383',power:.82,softness:.90},emergency:{color:Math.sin(t*2.2)>0?'#f1a49a':'#9abaf8',fill:'#66738d',power:1.06,softness:.4}};
 const interior=['archive','factory','library','office','workshop','theatre','bunker','basement','museum','church'].includes(location);
 engine._sceneLight={key,color:interior?'#f2cf9c':'#e9d9bd',fill:interior?'#728aab':'#8caab9',power:1,softness:interior?.45:.72,beam:interior,...lightPresets[atmosphere]};
 if(!scene.qaFallback)engine.comicLighting?.(t,P,'back');
 engine.weather?.(t,P,atmosphere,'back',1);
 if(scene.diagram==='refraction'&&['editorial','graphic'].includes(engine.options.characterStyle))drawRefraction(c,t);
 else if(scene.productShot&&['editorial','graphic'].includes(engine.options.characterStyle))drawDrinkware(c,t,p,scene.productShot,P);
 else switch(scene.mode){

 case 'letter':{
  if(engine.options.characterStyle==='graphic'){
   // No floating duplicate document. Stage a character and one prop in the actual archive.
   const insert=scene.shot==='insert';
   engine.human(t,{x:216,y:389,scale:1.57,pose:'read',emotion,variant:v,gazeY:.8,mouthOpen:mouth,actionStrength:1,actionPhase:localTime,P});
   break;
  }
  if(scene.shot==='reading'){
   // Reading is staged as a character action, not a duplicate floating parchment.
   rect(c,28,207,124,173,'#4b3b38',9);
   rect(c,39,215,102,150,'#bba17c',5);
   for(let j=0;j<5;j++)rect(c,51,237+j*23,78-(j%3)*9,4,'#6e5b4a',2);
   const glow=c.createRadialGradient(241,365,6,241,365,200);
   glow.addColorStop(0,'#f3b87332');glow.addColorStop(1,'#f3b87300');
   rect(c,0,90,432,500,glow);
   engine.human(t,{x:216,y:389,scale:1.57,pose:'read',emotion,variant:v,gazeY:.65,mouthOpen:mouth,P});
   panel(c,52,'ЧИТАЕТ ПИСЬМО',scene.title,P);
  }else{
   // Insert shot of a moving opened letter; hands and seal occupy foreground.
   c.save();c.translate(216,301);c.rotate(-.08+Math.sin(t*1.45)*.025);c.translate(-216,-301);
   rect(c,57,125,315,323,'#d5b88a',10);
   rect(c,75,141,279,290,'#f0dcaf',7);
   for(let j=0;j<8;j++)rect(c,98,188+j*26,235-(j%3)*25,5,'#92775e',2);
   circle(c,324,386,19,'#ae6156');circle(c,324,386,8,'#df9a83');c.restore();
   engine.human(t,{x:331,y:505,scale:.62,pose:'read',emotion:'focus',variant:v,P});
   panel(c,53,'ВАЖНАЯ УЛИКА',scene.title,P);
  }break;
 }
 case 'phone':{
  if(scene.shot==='insert'){
   // Insert: the screen occupies the frame; the actor becomes supporting context.
   // No generated or copied private chat text, only graphic UI lines.
   c.save();c.translate(216,307);
   c.rotate(-.055+.028*Math.sin(t*.56));c.translate(-216,-307);
   rect(c,91,62,253,508,'#0d1423',35);
   rect(c,102,73,231,482,'#536775',28);
   rect(c,111,85,213,459,'#1d3446',22);
   rect(c,166,96,100,17,'#0d1623',9);
   circle(c,216,104,4,'#849da7');
   rect(c,128,142,176,26,'#2b485b',9);
   for(let j=0;j<4;j++){
    const x=j%2?163:126,y=192+j*82,w=j%2?140:174;
    rect(c,x,y,w,66,j%2?'#32666e':'#304a63',14);
    rect(c,x+13,y+17,w-37,6,'#b6cccd',3);
    rect(c,x+13,y+32,w-54,5,'#84a6ad',3);
    rect(c,x+13,y+44,w-65,4,'#688594',2);
   }
   rect(c,139,512,151,4,'#8baab2',2);
   circle(c,291,501,13,P.accent);
   c.restore();
   engine.human(t,{x:359,y:553,scale:.64,pose:'phone',emotion:emotion,
    variant:v,mouthOpen:mouth,actionStrength:acting,actionPhase:localTime,P});
  }else{
   // Shoulder angle: protagonist and object share a coherent foreground.
   engine.human(t,{x:143,y:468,scale:1.30,pose:'phone',emotion:localTime>.62?'surprise':emotion,
    variant:v,mouthOpen:mouth,actionStrength:acting,actionPhase:localTime,gazeX:.60,P});
   c.save();c.translate(340,325);c.rotate(.09+Math.sin(t*.8)*.015);
   rect(c,-73,-146,146,282,'#14202d',23);
   rect(c,-65,-136,130,263,'#7795a1',19);
   rect(c,-57,-125,114,242,'#213f50',16);
   for(let i=0;i<3;i++){
    rect(c,-47,-81+i*64,92,44,i%2?'#467d7b':'#3a5a70',10);
    rect(c,-37,-69+i*64,64,5,'#bdd3d1',3);
    rect(c,-37,-57+i*64,50,4,'#8fb1b5',2);
   }
   circle(c,38,90,8,P.accent);c.restore();
  }
  panel(c,51,scene.shot==='insert'?'СООБЩЕНИЕ':'ЗВОНОК',scene.title,P);break;
 }
 case 'chase':{
  if(location!=='alley'&&location!=='station'&&location!=='park')rect(c,0,457,432,311,'#172239');
  for(let j=0;j<9;j++){const y=479+j*27,shift=(t*105+j*93)%460;
   rect(c,shift-65,y,48+(j%3)*5,2,j%2?'#bb8a77':'#596c82',1);}
  for(let j=0;j<5;j++)rect(c,35+j*90,530,48,7,'#7f7373',2);
  // Cinematic chase alternates pursuit, wide establishing, and character reaction.
  const actionShot=scene.shot||'tracking';
  if(actionShot==='wide'){
   engine.human(t,{x:106+214*p,y:460,scale:.88,pose:'run',emotion:'surprise',walk:t*2.1,gaitDistance:214*p,variant:v,P});
   if(/робот|дрон|механическ/i.test(scene.text||''))engine.human(t,{x:361-85*p,y:482,scale:.58,pose:'run',emotion:'focus',
     walk:t*1.91,variant:second,facing:-1,actionStrength:acting,actionPhase:localTime,P});
   else engine.human(t,{x:349-92*p,y:516,scale:.53,pose:'run',emotion:'angry',
     walk:t*2.08+.4,variant:second,P});
  }else if(actionShot==='reaction'){
   engine.human(t,{x:212+Math.sin(t*3)*14,y:500,scale:1.48,pose:'run',emotion:'surprise',
     walk:t*2.5,variant:v,P});
  }else{
   engine.human(t,{x:119+144*p,y:419,scale:1.25,pose:'run',emotion:'surprise',walk:t*2.3,gaitDistance:144*p,variant:v,P});
   if(/робот|дрон|механическ/i.test(scene.text||''))engine.human(t,{x:363-66*p,y:490,scale:.72,pose:'run',emotion:'focus',
     walk:t*2.07,variant:second,facing:-1,actionStrength:acting,actionPhase:localTime,P});
   else engine.human(t,{x:358-74*p,y:518,scale:.62,pose:'run',emotion:'angry',
     walk:t*2.22+.4,variant:second,P});
  }
  panel(c,69,'ПОГОНЯ',scene.title,P);break;
 }
 case 'pair':drawPair(engine,scene,t,eventPhase(scene,t,localTime,engine.options.characterStyle),P);break;
 case 'group':drawGroup(engine,scene,t,P);break;
 case 'action':{
  const moves=['walk','run','march','sneak'].includes(pose);
  const phase=eventPhase(scene,t,localTime,engine.options.characterStyle),progress=smooth(phase);
  // Make the opening readable immediately, without changing the scripted pose.
  const lead=scene.semantic&&scene.composition?.hook ? .30 : 0;
  const strength=(lead+(1-lead)*smooth(clamp((phase-.035)/.19)))*smooth(clamp((.99-phase)/.16));
  const graphic=engine.options.characterStyle==='graphic';
  const travel=moves&&graphic?208:220;
  const actorX=moves?(graphic?112:100)+travel*progress:216;
  if(pose==='jump'&&scene.obstacle==='crate'){
   const airborne=4*clamp((phase-.16)/.68,0,1)*(1-clamp((phase-.16)/.68,0,1));
   rect(c,188,592,56,37,'#8f6043',3);
   rect(c,194,597,44,26,'#b17a4d',2);
   c.strokeStyle='#6e4839';c.lineWidth=3;c.beginPath();
   c.moveTo(195,621);c.lineTo(237,599);c.stroke();
   engine.human(t,{x:109+214*phase,y:438-airborne*57,scale:1.10,pose,emotion,variant:v,
    actionStrength:strength,actionPhase:phase,mouthOpen:mouth,costume:scene.semantic?.costume,P});
   break;
  }
  if(graphic&&scene.semantic?.prop==='sample'){
   const h=484-32*smooth(phase),a=engine.human(t,{x:220,y:420,scale:1.35,pose:'inspect',emotion:'focus',variant:v,gazeY:.65,actionStrength:.9,actionPhase:phase,handTargets:{'-1':{x:196,y:h,strength:1},'1':{x:238,y:h-8,strength:1}},prop:'sample',P});
   break;
  }
  engine.human(t,{x:actorX,y:moves&&graphic?426:438,scale:moves&&graphic?.94:1.18,pose,emotion,variant:v,walk:t*1.6,gaitDistance:moves?travel*progress:null,actionStrength:strength,actionPhase:phase,mouthOpen:mouth,costume:scene.semantic?.costume,P});
  break;
 }
 case 'room':engine.human(t,{x:241,y:425,scale:1.15,pose,emotion,P,variant:v});if(engine.options.characterStyle!=='graphic'||scene.semantic?.computer)engine.desk(t,P);break;
 case 'device':{
  if(engine.options.characterStyle==='graphic'){
   // A workstation in the same physical world, with a seated operator and fingers on the keyboard.
   rect(c,128,493,91,117,'#374750',9);rect(c,150,603,47,11,'#253139',3);
   // Keyboard is drawn before the actor: fingers overlap keys, not vice versa.
   c.fillStyle='#809196';c.beginPath();c.moveTo(112,515);c.lineTo(345,515);c.lineTo(383,550);c.lineTo(93,550);c.closePath();c.fill();
   rect(c,194,523,73,13,'#293c46',3);for(let j=0;j<9;j++)for(let k=0;k<2;k++)rect(c,198+j*7,525+k*4,5,2,'#a0b3b4',.5);
   engine.human(t,{x:172,y:418,scale:1.10,pose:'type',seated:true,emotion:'focus',variant:v,viewAngle:.72,gazeX:.85,gazeY:.3,costume:'casual',handTargets:{'-1':{x:199+Math.sin(t*17)*4,y:519+Math.sin(t*17)*1.7,strength:1},'1':{x:239+Math.sin(t*21)*4,y:519+Math.sin(t*21)*1.7,strength:1}},actionStrength:1,P});
   // Front edge covers knees while keyboard and hands stay visible.
   rect(c,93,550,290,18,'#4f626b',2);rect(c,107,568,12,93,'#33464e',2);rect(c,355,568,12,93,'#33464e',2);
   rect(c,265,358,122,124,'#182b36',7);rect(c,273,366,106,104,'#35525d',4);rect(c,320,482,12,47,'#536a73',2);rect(c,298,527,55,5,'#31454d',2);
   for(let j=0;j<8;j++){const col=j%3===0?'#dfb88b':'#7ecab9';rect(c,282,378+j*10,21+(j*19)%57,3,col,1);}
   rect(c,285,458,90,4,'#668f9a',1);circle(c,326,475,2,'#91d4bd');
   break;
  }
  engine.liveMonitor(6.6+p*2,P);
  if(scene.shot==='over-shoulder')
   engine.human(t,{x:340,y:508,scale:.99,pose:'type',emotion:'focus',variant:v,P});
  else engine.human(t,{x:353,y:530,scale:.7,pose:'type',emotion:'focus',variant:v,P});
  panel(c,65,'НА ЭКРАНЕ',scene.title,P);break;
 }
 case 'dialogue':{
  const handshake=pose==='handshake',handoff=pose==='handoff';
  const interaction=handshake||handoff;
  const speaking=scene.semantic?.dialogue;
  const firstTalking=speaking?['question','reply','speak'].includes(speaking):localTime<.52;
  const contactTarget=interaction?{x:216,y:518+(handshake?Math.sin(t*7)*3*acting:0)}:null;
  const mainPose=interaction?pose:['wave','think','read','phone','celebrate','nod','recoil','listen','book'].includes(pose)?pose:'gesture';
  const partnerPose=interaction?pose:pose==='recoil'?'idle':firstTalking?'listen':'gesture';
  const listenerStrength=acting*.55;
  const actorSpeech=mouth===null?null:firstTalking?mouth:0;
  const partnerSpeech=mouth===null?null:firstTalking?0:mouth;
  const firstEmotion=interaction?'happy':['nod','recoil','listen'].includes(pose)?emotion:firstTalking?'speak':emotion;
  const secondEmotion=interaction?'focus':firstTalking?'focus':'speak';
  const coverage=interaction||pose==='recoil'?'two-shot':scene.shot||'two-shot';
  let giver,receiver;
  if(coverage==='reaction'){
   // Listen over the foreground partner's shoulder; hero remains visible.
   engine.human(t,{x:222,y:449,scale:1.21,pose:mainPose,emotion:firstEmotion,variant:v,
     facing:1,gazeX:.62,costume:scene.semantic?.costume,actionStrength:acting,actionPhase:localTime,mouthOpen:actorSpeech,P});
   engine.human(t,{x:366,y:511,scale:1.06,pose:partnerPose,emotion:secondEmotion,variant:second,
     facing:-1,gazeX:.60,costume:scene.semantic?.costume,actionStrength:firstTalking?listenerStrength:acting,actionPhase:localTime,mouthOpen:partnerSpeech,P});
  }else if(coverage==='reverse'){
   // Reverse angle gives the other character visual priority.
   engine.human(t,{x:66,y:511,scale:1.06,pose:mainPose,emotion:firstEmotion,variant:v,
     facing:1,gazeX:.70,actionStrength:firstTalking?acting:listenerStrength,actionPhase:localTime,mouthOpen:actorSpeech,P});
   engine.human(t,{x:220,y:448,scale:1.22,pose:partnerPose,emotion:secondEmotion,variant:second,
     facing:-1,gazeX:.62,actionStrength:acting,actionPhase:localTime,mouthOpen:partnerSpeech,P});
  }else{
   giver=engine.human(t,{x:129,y:464,scale:.91,pose:mainPose,emotion:firstEmotion,variant:v,
     facing:1,gazeX:.65,costume:scene.semantic?.costume,actionStrength:interaction||firstTalking?acting:listenerStrength,actionPhase:localTime,mouthOpen:actorSpeech,contactTarget,P});
   receiver=engine.human(t,{x:303,y:468,scale:.91,pose:partnerPose,emotion:secondEmotion,variant:second,
     facing:-1,gazeX:.65,costume:scene.semantic?.costume,actionStrength:interaction||!firstTalking?acting:listenerStrength,actionPhase:localTime,mouthOpen:partnerSpeech,contactTarget,P});
  }
  if(handoff){
   // The prop enters in the giver's hand, meets the receiver at the midpoint,
   // then remains attached near the receiver's chest as both arms retract.
   const acquired=smooth(clamp((localTime-.45)/.10));
   const a=giver?.wrist||{x:214,y:516},b=receiver?.wrist||{x:248,y:528};
   c.save();
   c.translate(a.x+(b.x-a.x)*acquired,a.y+(b.y-a.y)*acquired-8);
   c.rotate(-.15+.32*acquired);
   rect(c,-24,-13,48,29,'#dcbf91',3);rect(c,-20,-10,40,22,'#f4ddb0',2);
   c.lineWidth=2;c.strokeStyle='#9e785d';
   c.beginPath();c.moveTo(-20,-10);c.lineTo(0,4);c.lineTo(20,-10);c.stroke();
   circle(c,11,6,4,'#af6150');
   c.restore();
  }
  panel(c,78,handoff?'ПЕРЕДАЧА ПИСЬМА':handshake?'РУКОПОЖАТИЕ':'РАЗГОВОР',scene.title,P);
  break;
 }
 case 'portrait':{const comic=engine.options.characterStyle==='graphic';const closePose=['wave','think','celebrate','phone','read','point','nod','recoil','listen'].includes(pose)?pose:'gesture';engine.human(t,{x:220,y:comic?420:460,scale:comic?1.83:1.6,pose:closePose,emotion:mouth!==null&&emotion==='focus'?'speak':emotion,variant:v,gazeX:Math.sin(t*.28)*.3,gazeY:closePose==='read'?.5:0,mouthOpen:mouth,actionStrength:acting,actionPhase:localTime,P});panel(c,86,closePose==='wave'?'ПРИВЕТСТВИЕ':closePose==='think'?'РАЗМЫШЛЕНИЕ':scene.emotion==='surprise'?'УДИВЛЕНИЕ':'КРУПНЫЙ ПЛАН',scene.title,P);break;}
 case 'street':{const running=pose==='run';if(!['alley','station','park'].includes(location))rect(c,0,460,432,308,'#1b2639');for(let i=0;i<9;i++){rect(c,30+i*50,500,24,5,'#a28f74');}engine.human(t,{x:100+p*(running?210:160),y:440,scale:1.22,pose:running?'run':'walk',emotion,walk:t*(running?2.3:1.55),gaitDistance:p*(running?210:160),P,variant:v});if(/робот|дрон|механическ/i.test(scene.text||''))engine.bot(t,343-p*90,518,.55,P);
  else engine.human(t,{x:360-p*87,y:519,scale:.61,pose:running?'run':'walk',facing:-1,viewAngle:1.05,
   emotion:'focus',walk:t*1.5+.7,gaitDistance:p*87,variant:second,P});break;}
 case 'history':if(engine.options.characterStyle==='graphic'){
   // Historical cutaway is grounded in the set rather than a floating title card.
   engine.human(t,{x:226,y:415,scale:1.43,pose:pose==='read'?'read':pose==='think'?'think':'listen',emotion:'focus',variant:v,actionStrength:acting,actionPhase:localTime,P});
   break;
  }rect(c,40,76,354,400,'#cbb38c',13);rect(c,56,94,321,366,'#a89170',7);rect(c,72,114,284,108,'#23283b',5);text(c,'АРХИВ',216,159,28,'#f7d3a0');text(c,'ДОКУМЕНТЫ',216,198,15,'#e4c4a2');for(let i=0;i<6;i++)rect(c,77,251+i*27,240+i%3*13,7,'#67543c',2);engine.human(t,{x:303,y:497,scale:.78,pose:'gesture',emotion:'focus',variant:v,P});break;
 case 'evidence':{
  if(engine.options.characterStyle==='graphic'&&scene.semantic?.document){
   // Physical discovery: the same letter follows the hand, not an isolated floating panel.
   const q=smooth(clamp(eventPhase(scene,t,localTime,engine.options.characterStyle)/.7));
   rect(c,29,441,115,126,'#68503c',5);rect(c,37,448,99,33,'#a38662',3);rect(c,37,485,99,34,'#7b6049',3);rect(c,37,523,99,34,'#7b6049',3);for(let j=0;j<3;j++)rect(c,76,461+j*37,20,4,'#c1a278',1);
   engine.human(t,{x:231,y:420,scale:1.26,pose:'reach',emotion:'focus',variant:v,facing:-1,gazeX:.68,gazeY:.4,costume:scene.semantic?.costume,actionStrength:1,actionPhase:localTime,contactTarget:{x:105+q*70,y:481-q*40,strength:1},prop:'envelope',P});
   break;
  }
  if(scene.shot==='discovery'){
   // Discovery shot: envelope emerges from a lit archival drawer with the actor in foreground.
   rect(c,27,169,289,250,'#3b2e34',11);rect(c,40,183,266,190,'#745943',7);
   for(let j=0;j<3;j++){rect(c,50,205+j*59,246,46,'#5d463e',6);circle(c,173,228+j*59,8,'#c69d69');}
   c.save();c.translate(158,300+Math.sin(t*2.2)*4);c.rotate(-.12+.03*Math.sin(t*2.1));
   rect(c,-68,-64,137,95,'#e4c698',6);rect(c,-59,-53,119,76,'#eedab0',3);
   c.strokeStyle='#91765c';c.lineWidth=3;c.beginPath();c.moveTo(-59,-53);c.lineTo(0,-6);c.lineTo(60,-53);c.stroke();
   circle(c,35,2,9,'#af6454');c.restore();
   engine.human(t,{x:332,y:452,scale:.88,pose:'point',emotion:'surprise',P,variant:v});
   panel(c,57,'НАХОДКА',scene.title,P);
  }else{
   rect(c,44,99,342,414,'#19243b',14);rect(c,60,119,311,273,'#29394b',7);
   for(let i=0;i<6;i++){const xx=92+(i%3)*100,yy=151+Math.floor(i/3)*109;rect(c,xx,yy,72,83,i%2?'#957660':'#7d8b8b',4);rect(c,xx+10,yy+13,50,52,'#24354e');}
   c.strokeStyle=P.accent;c.lineWidth=4;c.beginPath();c.moveTo(102,220);c.lineTo(227,264);c.lineTo(329,174);c.stroke();
   engine.human(t,{x:247,y:496,scale:.76,pose:'point',emotion:'surprise',P,variant:v});
   panel(c,40,'В ПОИСКАХ ОТВЕТА',scene.title,P);
  }break;
 }
 case 'data':engine.stageCard(5.4+p*4,P,{title:'ЦИФРЫ И ФАКТЫ',subtitle:scene.title,value:scene.metric||'↗'});engine.human(t,{x:335,y:530,scale:.58,pose:'point',emotion:'speak',variant:v,P});break;
 case 'reveal':{if(scene.pair){drawPair(engine,scene,t,eventPhase(scene,t,localTime,engine.options.characterStyle),P);break;}if(scene.group){drawGroup(engine,scene,t,P);break;}const shade=c.createLinearGradient(0,400,0,768);shade.addColorStop(0,'#10172800');shade.addColorStop(1,'#101728a0');rect(c,0,400,432,368,shade);engine.human(t,{x:216,y:459,scale:1.22,pose:explicitAction(scene.text||'')|| (pose==='celebrate'?'celebrate':pose==='think'?'think':'gesture'),emotion:emotion==='focus'?'speak':emotion,P,variant:v,costume:scene.semantic?.costume});panel(c,100,'ГЛАВНОЕ',scene.title,P);break;}
 }
 const nearMotion=(scene.camera==='track'?(p-.5)*42:
  scene.camera==='drift'?Math.sin(t*.8)*15:(p-.5)*13)+
  (scene.composition?.horizontal||0)*.18;
 engine.foreground(t,P,location,nearMotion,!scene.qaFallback&&engine.options.depthMotion!==false);
 engine.weather?.(t,P,atmosphere,'front',.75);
 if(!scene.qaFallback)engine.comicLighting?.(t,P,'front');
 c.restore();
 // V16 grade belongs to each moving source shot, before blending / subtitles.
 // Rendering it once per shot prevents double-grading during a dissolve.
 if(window.MotionCinema?.apply&&grade!=='off'){
  window.MotionCinema.apply(c,t,{location,mode:scene.mode,emotion:scene.emotion,atmosphere,enableBeams:false,graphic:engine.options.characterStyle==='graphic'},
    grade||'cinema');
 }
 if(!scene.qaFallback)window.MotionCinema?.artStyle?.(engine,engine.options.characterStyle||'editorial');
 // Scene identification remains in the user-facing storyboard, not in exported frames.
 // Scene transitions render a moving slice of the previous scene to a reusable
 // low-res scratch canvas. No AI API, shader, network call or persistent memory growth.
 // Subtitles are applied after the dissolve so they do not appear twice.
 const sceneIndex=plan.scenes.indexOf(originalScene);
 const preferred=scene.qaFallback?'cut':engine.options.transitionStyle||'auto';
 const type=preferred==='auto'?(engine.options.characterStyle==='graphic'?(scene.composition?.edit||'cut'):(scene.transition||'cut')):preferred;
 const previous=sceneIndex>0?plan.scenes[sceneIndex-1]:null;
 const entryDuration=previous?Math.min(.30,(scene.end-scene.start)*.16,(previous.end-previous.start)*.16):0;
 const entryElapsed=Math.max(0,seconds-scene.start);
 let subtitleAlpha=1;
 if(!transitionPass&&previous&&type!=='cut'&&entryDuration>.01&&entryElapsed<entryDuration){
  const progress=smooth(entryElapsed/entryDuration);
  subtitleAlpha=progress;
  const sourceCanvas=engine.canvas,sourceCtx=engine.c;
  let buffer=engine._transitionBuffer;
  if(!buffer||buffer.width!==sourceCanvas.width||buffer.height!==sourceCanvas.height){
   // Match the output raster; avoid blurry upscaling of the outgoing shot.
   const width=sourceCanvas.width,height=sourceCanvas.height;
   if(typeof OffscreenCanvas!=='undefined')buffer=new OffscreenCanvas(width,height);
   else if(typeof document!=='undefined'&&document.createElement)buffer=document.createElement('canvas');
   if(buffer){buffer.width=width;buffer.height=height;engine._transitionBuffer=buffer}
  }
  if(buffer){
   try{
    engine.canvas=buffer;engine.c=buffer.getContext('2d',{alpha:false});
    const movingTime=Math.min(previous.end-.002,Math.max(previous.start,previous.end-entryDuration+entryElapsed));
    render(engine,movingTime,true);
   }finally{engine.canvas=sourceCanvas;engine.c=sourceCtx}
   c.save();c.setTransform(sourceCanvas.width/W,0,0,sourceCanvas.height/H,0,0);
   if(type==='wipe'){
    c.beginPath();c.rect(progress*W,0,(1-progress)*W,H);c.clip();
    c.drawImage(buffer,0,0,W,H);
   }else if(type==='slide'){
    c.globalAlpha=1-progress;c.drawImage(buffer,-progress*W*.23,0,W,H);
   }else{
    c.globalAlpha=1-progress;c.drawImage(buffer,0,0,W,H);
   }
   c.restore();
  }
 }else if(!transitionPass&&previous&&type==='cut'&&entryElapsed<.10&&engine.options.characterStyle!=='graphic'){
  c.save();c.globalAlpha=(1-entryElapsed/.10)*.10;c.fillStyle=P.accent;c.fillRect(0,0,W,H);c.restore();
 }
 // Older exports without the V16 module retain the original soft vignette.
 if(!window.MotionCinema?.apply||grade==='off'){
  const vignette=c.createRadialGradient(216,370,155,216,370,520);
  vignette.addColorStop(0,'#0000');vignette.addColorStop(1,'#030714a0');rect(c,0,0,W,H,vignette);
 }
 if(!transitionPass){
  if(subtitleAlpha<.999){c.save();c.globalAlpha=subtitleAlpha;engine.caption(seconds,P);c.restore()}
  else engine.caption(seconds,P);
  engine.grain(seconds);
 }
 scenePanelsVisible=previousPanelVisibility;
 return true;
}
const regressionCases=[["history","В архиве историк нашёл письмо. Он прочитал письмо. Он передал ключ механику.",["reach","read","handoff"]],["medicine","В больнице врач осмотрел пациента. Он записывал результаты. Врач объяснял лечение.",["inspect","take-note","explain"]],["home","В доме женщина сидела. Она встала со стула. Она пила чай. Она рисовала.",["sit","stand-up","drink","draw"]],["sport","В спортзале спортсмен разминался. Он прыгнул. На улице он побежал.",["stretch","jump","run"]],["music","В театре музыкант играл на гитаре. Зрители аплодировали. Он поклонился.",["play-music","applaud","bow"]],["travel","В лесу фотограф шёл по тропинке. Он посмотрел на часы. Он фотографировал.",["walk","check-watch","camera"]],["factory","На заводе рабочий поднял ящик. Он работал молотком. Он подметал.",["lift","hammer","sweep"]],["school","В школе ученики сидели. В библиотеке студентка читала книгу. Она делала заметки.",["sit","book","take-note"]],["friendship","В кафе друзья встретились. Они пожали руки. Они дали пять.",["gesture","handshake","idle"]],["expedition","В пустыне исследовательница шла по тропинке. Поднялся ветер. Она присела.",["walk","idle","crouch"]],["station","На вокзале человек посмотрел на часы. Он побежал. Он сел на скамейку.",["check-watch","run","sit"]],["door","В офисе инженер постучал. Он открыл дверь. Он задумался.",["knock","open-door","think"]],["archive","В архиве историк осмотрел предмет. Он записал результаты. Он прочитал письмо.",["inspect","take-note","read"]],["food","На кухне повар обедал. Он пил кофе. Он вытер слёзы.",["eat","drink","wipe-tears"]],["female","В парке девушка побежала. Она прыгнула. Она открывала дверь. Она танцевала.",["run","jump","open-door","dance"]],["office","В офисе инженер спросил механика. Механик ответил. Инженер кивнул.",["gesture","gesture","listen"]],["warehouse","На складе женщина подняла чемодан. Она несла коробку. Она присела.",["lift","carry","crouch"]],["art","В музее девушка рисовала. Она написала записку. Она показала книгу.",["draw","write","book"]],["watch","На площади студентка посмотрела на часы. Она позвонила другу. Она пила воду.",["check-watch","phone","drink"]],["emotion","В офисе девушка испугалась. Она задумалась. Она улыбнулась.",["recoil","think","idle"]],["craft","В мастерской механик работал молотком. Он потянул за верёвку. Он толкнул ящик.",["hammer","pull","push"]],["city","На улице человек шёл. Он остановился. Он развернулся.",["walk","idle","turn"]],["stage","На сцене музыкант играл на гитаре. Он танцевал. Он поклонился.",["play-music","dance","bow"]],["snow","В деревне школьник шёл по дороге. Начался снег. Он открыл дверь дома.",["walk","idle","open-door"]]];
function regression(){const results=[];for(const [id,script,expected] of regressionCases)for(const seconds of [12,18,30,60]){const plan=create(script,seconds,{graphic:true}),actual=[...new Map(plan.scenes.map(x=>[x.beat,x.pose])).values()];results.push({id,seconds,ok:validate(plan)&&JSON.stringify(expected)===JSON.stringify(actual),scenes:plan.scenes.length,expected,actual});}return {passed:results.filter(x=>x.ok).length,total:results.length,scenes:results.reduce((n,x)=>n+x.scenes,0),results};}
window.MotionDirector={regression,create,render,validate,semanticBeat,fitCoverage,groupActors,pairTargets,eraFor,atmosphereFrom,cameraFrame,eventPhase,composeShots,shotFor,MODE_LABELS,version:16,TRANSITIONS:['auto','cut','dissolve','slide','wipe'],SETS:Object.keys(window.MotionEngine?.environments||Object.fromEntries(['archive','cafe','workshop','office','home','alley','station','park',...PLACE_RULES.map(x=>x[0])].map(x=>[x,true])))};
})();
