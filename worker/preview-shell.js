import {plans,topup} from './plans.js';
import {isolatedQaEnv,isolatedQaApi} from './preview-api.js';
const notice='Тестовая версия V46. Авторизация, серверная озвучка, облачное хранение и платежи отключены. Можно проверять интерфейс, локальные функции, загрузку аудиофайла и экспорт видео.';
const mainPages=new Set(['/','/index.html','/tiktok']);
export async function previewShell(request,env,isolatedAssets,handlers){
 const url=new URL(request.url);
 const qa=isolatedQaEnv(request,env);
 if(qa&&url.pathname.startsWith('/api/')){const response=await isolatedQaApi(request,env,handlers);if(response)return response;}
 const denied=()=>Response.json({error:'Тестовая версия: серверные операции отключены.',preview:true},{status:403,headers:{'Cache-Control':'no-store'}});
 if(!['GET','HEAD'].includes(request.method))return denied();
 if(url.pathname==='/api/account/me'&&request.method==='GET')return Response.json({user:null,plans,topup,preview:true,googleReady:false,billingReady:false,cryptoReady:false,bepaidReady:false,hdReady:false,ownCloneReady:false,officialReady:false,mailReady:false,alignmentReady:false,turnstileSiteKey:null},{headers:{'Cache-Control':'no-store'}});
 if(url.pathname==='/api/health'&&request.method==='GET')return Response.json({status:'beta',preview:true,qaBackend:Boolean(qa),qaGoogle:Boolean(qa?.GOOGLE_OAUTH_CLIENT_ID)},{headers:{'Cache-Control':'no-store'}});
 if(url.pathname==='/api'||url.pathname.startsWith('/api/'))return denied();
 if(url.pathname==='/tiktok/')return Response.redirect(new URL('/tiktok'+url.search,url),308);
 if(mainPages.has(url.pathname)&&!url.searchParams.has('videoBeta')){url.searchParams.set('videoBeta','1');return Response.redirect(url,302);}
 if(url.pathname==='/video-editor/'&&url.searchParams.get('araPilot')==='1'){url.pathname='/video-beta/video-editor/';return Response.redirect(url,302);}
 const route=isolatedAssets[url.pathname];
 if(!route)return env.ASSETS.fetch(request);
 const main=mainPages.has(url.pathname);
 url.pathname=route[0];
 const res=await env.ASSETS.fetch(new Request(url,request));
 if(!res.ok)return res;
 const headers=new Headers(res.headers);
 headers.set('Content-Type',route[1]);headers.set('Cross-Origin-Opener-Policy','same-origin');headers.set('Cross-Origin-Embedder-Policy','credentialless');
 if(route[1].startsWith('text/html'))headers.set('Permissions-Policy','microphone=(self)');
 if(!main)return new Response(res.body,{status:res.status,headers});
 headers.set('Cache-Control','no-store');
 for(const name of ['Content-Length','Content-Encoding','ETag'])headers.delete(name);
 if(request.method==='HEAD')return new Response(null,{status:res.status,headers});
 const shell=await res.text();
 if(!shell.includes('<body>'))return new Response('Preview shell unavailable',{status:503});
 return new Response(shell.replace('<body>','<body><p role="status" class="section-status">'+(qa?'Изолированная тестовая версия V46. Бесплатный Edge, тестовые аккаунты и хранилище; платежи отключены.':notice)+'</p>'),{status:res.status,headers});
}
