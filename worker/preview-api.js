// Preview-only backend: never pass production bindings or secrets into shared handlers.
import {handleAccount} from './accounts.js';
import {metered,accountAudio} from './usage.js';
import {cloudFiles} from './cloud-files.js';
import {assets} from './assets.js';
import {jobs} from './jobs.js';
import {bindObjectStorage} from './object-storage.js';
import {data,fail,json,sameOrigin} from './http.js';

export function isolatedQaEnv(request,env){
 const origin=new URL(request.url).origin;
 if(env.STUDIO_RENDER_PREVIEW!=='true'||env.STUDIO_QA_BACKEND!=='true'||env.STUDIO_QA_ORIGIN!==origin||
    !env.QA_DB||!env.QA_FILES_KV||env.QA_DB===env.DB||env.QA_FILES_KV===env.FILES_KV||
    !origin.startsWith('https://')||origin==='https://golosovaya.matvejagutka589.workers.dev')return null;
 const oauth=env.QA_GOOGLE_OAUTH_CLIENT_ID&&env.QA_GOOGLE_OAUTH_CLIENT_SECRET?{
  GOOGLE_OAUTH_CLIENT_ID:env.QA_GOOGLE_OAUTH_CLIENT_ID,GOOGLE_OAUTH_CLIENT_SECRET:env.QA_GOOGLE_OAUTH_CLIENT_SECRET,
  GOOGLE_OAUTH_REDIRECT_URI:origin+'/api/account/google/callback'
 }:{};
 return bindObjectStorage({DB:env.QA_DB,FILES_KV:env.QA_FILES_KV,...oauth,DAILY_TTS_CHARACTER_LIMIT:'10000',GLOBAL_TTS_CONCURRENCY:'2',SALES_ENABLED:'false'});
}
export async function isolatedQaApi(request,env,handlers){
 const url=new URL(request.url),path=url.pathname,method=request.method;
 const qa=isolatedQaEnv(request,env);
 if(!qa)return null;
 try{
  if(path==='/api/account/me'&&method==='GET'){
   const result=await handleAccount(request,qa,url);
   return json({...await result.json(),preview:true,qaBackend:true});
  }
  if(['/api/account/google/start','/api/account/google/callback'].includes(path)&&method==='GET'){
   if(!qa.GOOGLE_OAUTH_CLIENT_ID)return json({error:'Тестовый Google OAuth ещё не настроен.'},503);
   return await handleAccount(request,qa,url);
  }
  if(path==='/api/account/logout'&&method==='POST')return await handleAccount(request,qa,url);
  if(path==='/api/tts'&&method==='POST'){
   sameOrigin(request);
   const input=await data(request.clone(),4096);
   if(input?.provider!=='edge-free'||request.headers.has('authorization'))fail('В тестовой версии доступен только бесплатный Edge-движок.',403);
   return await metered(request,qa,prepared=>handlers.neuralTts(prepared,url,qa));
  }
  if(path==='/api/demo'&&method==='GET')return await handlers.demoTts(request,qa,url);
  if(/^\/api\/jobs(?:\/[a-zA-Z0-9_-]{8,100})?$/.test(path))return await jobs(request,qa,url);
  if(/^\/api\/files(?:\/[a-zA-Z0-9_-]{8,110})?$/.test(path))return await cloudFiles(request,qa,url);
  if(/^\/api\/assets\/[a-f0-9]{64}$/.test(path))return await assets(request,qa,url);
  if(/^\/api\/account\/audio\/[a-zA-Z0-9_-]{8,100}$/.test(path)&&method==='GET')return await accountAudio(request,qa,url);
  return null; // The preview shell denies every other API, including payments/admin/clones.
 }catch(error){return json({error:error.status?error.message:'Тестовый сервер временно недоступен.'},error.status||503);}
}
