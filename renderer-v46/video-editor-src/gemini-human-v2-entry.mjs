import {compileHumanV2Storyboard,PILOT_SCRIPT,SIX_SECOND_SCRIPT,samplePilotState,sixSecondPilotAt} from './gemini-human-v2-runtime.mjs';
const api={version:'1.1-live-pilot',PILOT_SCRIPT,SIX_SECOND_SCRIPT,compile:compileHumanV2Storyboard,sample:samplePilotState,sixSecondPilotAt};
globalThis.GeminiHumanV2=api;
export {compileHumanV2Storyboard,PILOT_SCRIPT,SIX_SECOND_SCRIPT,samplePilotState,sixSecondPilotAt};
