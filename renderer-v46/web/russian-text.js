const ones = ['ноль','один','два','три','четыре','пять','шесть','семь','восемь','девять'];
const teens = ['десять','одиннадцать','двенадцать','тринадцать','четырнадцать','пятнадцать','шестнадцать','семнадцать','восемнадцать','девятнадцать'];
const tens = ['','','двадцать','тридцать','сорок','пятьдесят','шестьдесят','семьдесят','восемьдесят','девяносто'];
const hundreds = ['','сто','двести','триста','четыреста','пятьсот','шестьсот','семьсот','восемьсот','девятьсот'];
const ordinals = {1:'перв',2:'втор',3:'трет',4:'четвёрт',5:'пят',6:'шест',7:'седьм',8:'восьм',9:'девят',10:'десят',20:'двадцат',30:'тридцат',40:'сороков',50:'пятидесят',60:'шестидесят',70:'семидесят',80:'восьмидесят',90:'девяност',100:'сот',200:'двухсот',300:'трёхсот',400:'четырёхсот',500:'пятисот',600:'шестисот',700:'семисот',800:'восьмисот',900:'девятисот',1000:'тысячн',2000:'двухтысячн'};
const months = ['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
const units = {
  '%':['процент','процента','процентов'],
  'руб':['рубль','рубля','рублей'],
  'млн':['миллион','миллиона','миллионов'],
  'тыс':['тысяча','тысячи','тысяч']
};
const brands = {tiktok:'ТикТок',ai:'ИИ',vpn:'ВиПиЭн',vip:'вип',youtube:'Ютуб',telegram:'Телеграм',chatgpt:'Чат Джи-Пи-Ти',capcut:'КапКат',google:'Гугл',apple:'Эпл',iphone:'Айфон',instagram:'Инстаграм',android:'Андроид',windows:'Виндоус',microsoft:'Майкрософт',openai:'Опен Эй-Ай',usb:'Ю-Эс-Би',mp3:'эм-пэ-три',wifi:'вай-фай','wi-fi':'вай-фай'};

function form(number,words) {
  const value = Math.abs(number)%100;
  if (value>=11 && value<=14) return words[2];
  return value%10===1 ? words[0] : value%10>=2 && value%10<=4 ? words[1] : words[2];
}

function cardinal(number,feminine = false) {
  if (!number) return ones[0];
  const groups = [
    [[]], [['тысяча','тысячи','тысяч']],
    [['миллион','миллиона','миллионов']], [['миллиард','миллиарда','миллиардов']],
    [['триллион','триллиона','триллионов']]
  ];
  function triple(value,female) {
    const low = value%100;
    const single = low%10;
    const unit = female && single<3 ? ['','одна','две'][single] : ones[single];
    return [hundreds[Math.floor(value/100)],...(low>=10 && low<20 ? [teens[low-10]] : [tens[Math.floor(low/10)],single ? unit : ''])].filter(Boolean).join(' ');
  }
  const output = [];
  for (let index=0;number>0;index++,number=Math.floor(number/1000)) {
    const chunk = number%1000;
    if (!chunk) continue;
    const suffix = index ? form(chunk,groups[index][0]) : '';
    output.unshift(index===1 && chunk===1 ? suffix : triple(chunk,index===1 || index===0 && feminine) + (suffix ? ' '+suffix : ''));
  }
  return output.join(' ');
}

function ordinal(number,type) {
  const remainder = number%100;
  const tail = remainder>=11 && remainder<=19 ? remainder
    : number%10 || remainder || number%1000 || number;
  const base = ordinals[tail] || (tail>=11 && tail<=19 ? teens[tail-10].replace(/ь$/,'') : '');
  if (!base) return cardinal(number);
  const endings = type==='genitive' ? ['ого','его'] : type==='prepositional' ? ['ом','ем'] : type==='neuter' ? ['ое','ье'] : ['ый','ий'];
  const ending = tail===3 ? endings[1] : type==='masculine' && [2,6,7,8,40].includes(tail) ? 'ой' : endings[0];
  const stem = tail===3 && ['genitive','prepositional'].includes(type) ? 'треть' : base;
  return (number>tail ? cardinal(number-tail)+' ' : '') + stem + ending;
}

function readNumber(raw,feminine = false) {
  const cleaned = raw.replace(/[ \u00a0\u202f]/g,'');
  const negative = cleaned.startsWith('-') || cleaned.startsWith('−');
  const [whole,fraction] = cleaned.replace(/^[+−-]/,'').split(/[.,]/);
  const sign = negative ? 'минус ' : cleaned.startsWith('+') ? 'плюс ' : '';
  if (whole.length>15) return sign + Array.from(whole,digit=>ones[Number(digit)]).join(' ');
  if (!fraction) return sign+cardinal(Number(whole),feminine);
  const decimalForms = [['десятая','десятых','десятых'],['сотая','сотых','сотых'],['тысячная','тысячных','тысячных']];
  if (fraction.length>decimalForms.length) return sign+cardinal(Number(whole))+' запятая '+Array.from(fraction,digit=>ones[Number(digit)]).join(' ');
  return sign+cardinal(Number(whole),true)+' '+form(Number(whole),['целая','целых','целых'])+' '+cardinal(Number(fraction),true)+' '+form(Number(fraction),decimalForms[fraction.length-1]);
}

export function normalizeRussian(text) {
  const number = '[+−-]?(?:\\d{1,3}(?:[ \\u00a0\\u202f]\\d{3})+|\\d+)(?:[.,]\\d+)?';
  const identifier = '[\\p{L}\\p{N}]';
  const pattern = new RegExp(
    '(?<!'+identifier+')(?:(?<date>\\d{1,2}[./-]\\d{1,2}[./-]\\d{4})(?!'+identifier+')|'+
    '(?<year>\\d{4})[ \\u00a0]+(?<yearUnit>года|году|год|г\\.)(?!'+identifier+')|'+
    '(?<num>'+number+')(?:(?<unit>\\s*%|[ \\u00a0]*(?:руб|млн|тыс)(?!'+identifier+')\\.?(?=\\s|$|[,.!?;:]))|(?!'+identifier+'))|'+
    '(?<abbr>и\\s+т\\.\\s*д\\.|и\\s+т\\.\\s*п\\.|руб\\.|млн\\.?|тыс\\.?)(?!'+identifier+')|'+
    '(?<brand>[a-z]+(?:[0-9]+|-[a-z]+)?)(?!'+identifier+'))','giu');
  return text.replace(pattern,(match,...args) => {
    const {date,year,yearUnit,num,unit,abbr,brand} = args.at(-1);
    if (date) {
      const [day,month,dateYear] = date.split(/[./-]/).map(Number);
      if (day>=1 && day<=31 && months[month-1] && dateYear>=1000) {
        return ordinal(day,'neuter')+' '+months[month-1]+' '+ordinal(dateYear,'genitive')+' года';
      }
      return date;
    }
    if (year) {
      const kind = yearUnit.toLowerCase();
      const grammar = kind==='года' ? 'genitive' : kind==='году' ? 'prepositional' : 'masculine';
      return ordinal(Number(year),grammar)+' '+(kind==='г.' ? 'год' : kind);
    }
    if (num) {
      const numeric = Number(num.replace(/[ \u00a0\u202f]/g,'').replace(',','.'));
      if (unit) {
        const key = unit.toLowerCase().trim().replace(/\.$/,'');
        const label = Number.isInteger(numeric) ? form(numeric,units[key]) : units[key][1];
        return readNumber(num,key==='тыс')+' '+label;
      }
      return /^(19|20)\d{2}$/.test(num) ? ordinal(Number(num),'masculine') : readNumber(num);
    }
    if (abbr) {
      const key = abbr.toLowerCase().replace(/[\s.]/g,'');
      return ({итд:'и так далее',итп:'и тому подобное',руб:'рублей',млн:'миллионов',тыс:'тысяч'})[key] || abbr;
    }
    const key = brand?.toLowerCase();
    return Object.hasOwn(brands,key) ? brands[key] : match;
  });
}
