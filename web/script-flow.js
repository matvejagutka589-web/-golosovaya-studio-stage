export function singleVoiceScript(text,voice){
 if(/^\s*\[[AB]\]/im.test(text))throw new Error('Включи «Два голоса», чтобы использовать реплики A и B.');
 const continuous=text.trim().replace(/\s*\n+\s*/g,' ').replace(/ {2,}/g,' ');
 return continuous?[{text:continuous,voice,speaker:'A',paragraph:0}]:[];
}
