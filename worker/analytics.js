import {account,requireAccount} from './accounts.js';
import {json,fail,data,sameOrigin,throttle,ipKey} from './http.js';
export async function recordProduct(request,env){if(request.method!=='POST')fail('Используй POST.',405);sameOrigin(request);const input=await data(request,1024);if(!['visit','start','ready','download','register','demo','pricing'].includes(input.event)||!/^[a-zA-Z0-9_-]{8,100}$/.test(input.id||''))fail('Некорректное событие.');await throttle(env,'events:'+await ipKey(request),300,3600);const user=await account(request,env);const campaign=String(input.campaign||'direct').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,80);await env.DB.prepare('INSERT OR IGNORE INTO product_events (id,user_id,event,campaign,created,visitor) VALUES (?,?,?,?,?,?)').bind(input.id,user?.id||null,input.event,campaign,Date.now(),/^[a-zA-Z0-9_-]{8,100}$/.test(input.visitor||'')?input.visitor:'').run();return json({ok:true});}
export async function dashboard(request,env){
 const user=await requireAccount(request,env);if(!env.ADMIN_USER_ID||user.id!==env.ADMIN_USER_ID)fail('Нет доступа.',403);if(request.method!=='GET')fail('Используй GET.',405);
 const days=Number(new URL(request.url).searchParams.get('days')||7);if(![7,30].includes(days))fail('Период не найден.',400);
 const since=Date.now()-days*86400000;
 const rows=await env.DB.prepare('SELECT provider,state,COUNT(*) AS total,SUM(tokens) AS tokens,SUM(estimated_cost) AS cost,AVG(elapsed) AS mean_ms FROM generation_usage WHERE created>? GROUP BY provider,state').bind(since).all();
 const times=await env.DB.prepare("SELECT elapsed FROM generation_usage WHERE created>? AND state='ready' AND elapsed>0 ORDER BY created DESC LIMIT 3000").bind(since).all();
 const events=await env.DB.prepare('SELECT campaign,event,COUNT(*) AS total FROM product_events WHERE created>? GROUP BY campaign,event').bind(since).all();
 const funnelEvents=await env.DB.prepare("SELECT campaign,event,COUNT(DISTINCT CASE WHEN visitor<>'' THEN visitor ELSE 'event:'||id END) AS total FROM product_events WHERE created>? GROUP BY campaign,event").bind(since).all();
 const signups=await env.DB.prepare('SELECT campaign,COUNT(*) AS total FROM accounts WHERE created>? GROUP BY campaign').bind(since).all();
 const leads=await env.DB.prepare('SELECT campaign,COUNT(*) AS total FROM studio_waitlist WHERE created>? GROUP BY campaign').bind(since).all();
 const buyers=await env.DB.prepare("SELECT a.campaign,COUNT(DISTINCT g.user_id) AS total FROM billing_grants g JOIN accounts a ON a.id=g.user_id WHERE g.period_start>? AND g.state='paid' GROUP BY a.campaign").bind(since).all();
 const funnel=new Map();for(const row of funnelEvents.results){if(!funnel.has(row.campaign))funnel.set(row.campaign,{campaign:row.campaign});funnel.get(row.campaign)[row.event]=row.total;}
 for(const [group,key] of [[signups.results,'register'],[leads.results,'lead'],[buyers.results,'purchase']])for(const row of group){if(!funnel.has(row.campaign))funnel.set(row.campaign,{campaign:row.campaign});funnel.get(row.campaign)[key]=row.total;}
 const accounts=await env.DB.prepare('SELECT COUNT(*) AS total,SUM(verified) AS verified FROM accounts').first();
 const visitors=await env.DB.prepare("SELECT event,COUNT(DISTINCT CASE WHEN visitor<>'' THEN visitor ELSE 'event:'||id END) AS total FROM product_events WHERE created>? AND event IN ('visit','ready') GROUP BY event").bind(since).all();
 const overview={visits:visitors.results.find(row=>row.event==='visit')?.total||0,tried:visitors.results.find(row=>row.event==='ready')?.total||0,signups:signups.results.reduce((n,row)=>n+row.total,0),leads:leads.results.reduce((n,row)=>n+row.total,0)};
 const values=times.results.map(row=>row.elapsed).sort((a,b)=>a-b);const quantile=p=>values.length?values[Math.min(values.length-1,Math.floor(values.length*p))]:null;
 return json({overview,days,funnel:[...funnel.values()],since,providers:rows.results,events:events.results,accounts,latency:{p50:quantile(.5),p95:quantile(.95),sample:values.length},costNotice:'Оценка по настроенным ставкам провайдеров, не фактический счёт. Прибыль требует учёта комиссий и налогов.'});
}

export async function cspReport(request,env){if(request.method!=='POST')fail('Используй POST.',405);const input=await data(request,8192);await throttle(env,'csp:'+await ipKey(request),60,3600);const report=input['csp-report']||input.body||input;const directive=String(report['effective-directive']||report.effectiveDirective||'unknown').replace(/[^a-z-]/g,'').slice(0,40);await env.DB.prepare('INSERT INTO product_events (id,event,campaign,created) VALUES (?,?,?,?)').bind(crypto.randomUUID(),'csp:'+directive,'security',Date.now()).run();return json({ok:true});}
