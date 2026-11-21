export async function transcribeReference(wav,signal){
 const data=new FormData();data.append('audio',wav,'reference.wav');
 const response=await fetch('/api/transcribe-reference',{method:'POST',body:data,signal,cache:'no-store'});
 const result=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(result.error||'Автоматическая расшифровка сейчас недоступна.');
 return result.text;
}
