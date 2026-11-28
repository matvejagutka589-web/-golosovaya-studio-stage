const PARTS=["/env-library/showcase.parts/00.js.part","/env-library/showcase.parts/01.js.part","/env-library/showcase.parts/02.js.part","/env-library/showcase.parts/03.js.part","/env-library/showcase.parts/04.js.part","/env-library/showcase.parts/05.js.part","/env-library/showcase.parts/06.js.part","/env-library/showcase.parts/07.js.part","/env-library/showcase.parts/08.js.part","/env-library/showcase.parts/09.js.part","/env-library/showcase.parts/10.js.part","/env-library/showcase.parts/11.js.part","/env-library/showcase.parts/12.js.part","/env-library/showcase.parts/13.js.part","/env-library/showcase.parts/14.js.part","/env-library/showcase.parts/15.js.part","/env-library/showcase.parts/16.js.part","/env-library/showcase.parts/17.js.part"];
const EXPECTED_SHA256="fb34d3ed743979104552f2d2a7298df0422cbbbfe84a0e1b07a7dc30dfa4229e";
async function boot(){
  const hud=document.getElementById("hud-stats");
  try{
    const responses=await Promise.all(PARTS.map(async url=>{
      const r=await fetch(url,{cache:"no-cache"});
      if(!r.ok) throw new Error(url+" HTTP "+r.status);
      return new Uint8Array(await r.arrayBuffer());
    }));
    const length=responses.reduce((n,p)=>n+p.byteLength,0);
    const joined=new Uint8Array(length);
    let offset=0;
    for(const part of responses){joined.set(part,offset);offset+=part.byteLength;}
    const digest=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",joined)),b=>b.toString(16).padStart(2,"0")).join("");
    if(digest!==EXPECTED_SHA256) throw new Error("SHA-256 mismatch: "+digest);
    const source=new TextDecoder("utf-8",{fatal:true}).decode(joined);
    const blobUrl=URL.createObjectURL(new Blob([source],{type:"text/javascript"}));
    const script=document.createElement("script");
    script.type="module";
    script.src=blobUrl;
    script.onload=()=>URL.revokeObjectURL(blobUrl);
    script.onerror=()=>{URL.revokeObjectURL(blobUrl);console.error("[environment-showcase-loader] assembled module execution failed");};
    document.head.appendChild(script);
  }catch(error){
    console.error("[environment-showcase-loader]",error);
    if(hud) hud.textContent="Ошибка загрузки 3D: "+error.message;
  }
}
boot();
