export const fishModels=['s2.1-pro-free','s2.1-pro','drama-3'];
export function fishModel(value){if(value===undefined||value===null||value==='')return fishModels[0];if(!fishModels.includes(value))throw Object.assign(new Error('Неизвестная модель Fish Audio.'),{status:400});return value;}
export const fishReferenceId=value=>typeof value==='string'&&/^[a-zA-Z0-9_-]{8,100}$/.test(value);
export function fishDirection(style){return ({whisper:'[whisper] ',emphasis:'[emphasis] ',calm:'[calm] ',dramatic:'[dramatic tone] ',energetic:'[excited] ',fast:'[speaking quickly] ',slow:'[speaking slowly] '})[style]||'';}
