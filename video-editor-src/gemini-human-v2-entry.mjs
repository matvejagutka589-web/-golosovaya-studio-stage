import {compileHumanV2Storyboard,PILOT_SCRIPT,samplePilotState} from './gemini-human-v2-runtime.mjs';
const api={version:'1.0-pilot',PILOT_SCRIPT,compile:compileHumanV2Storyboard,sample:samplePilotState};
globalThis.GeminiHumanV2=api;
export {compileHumanV2Storyboard,PILOT_SCRIPT,samplePilotState};
