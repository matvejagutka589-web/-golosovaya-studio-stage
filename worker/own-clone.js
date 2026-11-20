// The browser never receives the private inference token or the server URL.
export async function ownClone(request,env){
  if(!env.OWN_CLONE_URL||!env.OWN_CLONE_TOKEN)return Response.json({error:'Собственный движок пока не подключён.'},{status:503});
  let url;
  try{url=new URL(env.OWN_CLONE_URL);}catch{return Response.json({error:'Адрес собственного движка настроен неверно.'},{status:503});}
  if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash)return Response.json({error:'Для собственного движка нужен HTTPS-адрес.'},{status:503});
  url.pathname='/synthesize';
  const signal=AbortSignal.any([request.signal,AbortSignal.timeout(180000)]);
  try{
    const response=await fetch(url,{method:'POST',headers:{'X-Inference-Token':env.OWN_CLONE_TOKEN,'Content-Type':request.headers.get('content-type')||''},body:request.body,signal,redirect:'error'});
    if(!response.ok){
      if(response.status===429)return Response.json({error:'Собственная модель занята. Повтори запрос после завершения текущего фрагмента.'},{status:429});
      if(response.status===400)return Response.json({error:'Проверь WAV-образец и точный русский текст записи.'},{status:400});
      return Response.json({error:'Собственный движок не завершил синтез. Баланс не списан.'},{status:502});
    }
    if(!response.body||!/^audio\/wav(?:;|$)/i.test(response.headers.get('content-type')||''))return Response.json({error:'Модель не вернула WAV. Баланс не списан.'},{status:502});
    return new Response(response.body,{headers:{'Content-Type':'audio/wav','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
  }catch(error){return Response.json({error:signal.aborted?'Время ожидания собственного движка истекло. Баланс не списан.':'Не удалось связаться с собственным движком. Баланс не списан.'},{status:504});}
}
