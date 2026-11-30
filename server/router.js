const routerBase = "https://openrouter.ai/api/v1";
const routerHeaders = key => ({Authorization:"Bearer "+key,"X-Title":"Roughbook"});
function requestRouterKey(request, env) {
  if(request.headers.get("x-router-mode")==="off")return "";
  const value=request.headers.get("x-router-key")||env.OPENROUTER_API_KEY||"";
  return value.trim().replace(/^Bearer\s+/i,"").trim();
}
function routerFailure(status, operation) {
  const messages = {
    400:"The provider couldn’t process this "+operation+". Try a shorter question or a different recording.",
    401:"OpenRouter returned 401. Check that the OpenRouter field contains the full API key from your OpenRouter account.",
    402:"This OpenRouter key needs credits or a higher spending limit.",
    403:"This key’s account settings block the selected model. Check the model and privacy settings in OpenRouter.",
    429:"The provider is busy or rate-limited. Give it a moment and retry."
  };
  return json({code:status===401?"key":"provider",error:messages[status]||"OpenRouter could not complete the "+operation+". Try again."},status>=400&&status<500?status:502);
}
function sameSite(request) {
  const origin=request.headers.get("origin");
  return !origin || origin===new URL(request.url).origin;
}
async function checkConnection(request,env) {
  if(!sameSite(request))return json({error:"Connect from Roughbook."},403);
  const key=requestRouterKey(request,env);
  if(!key)return json({error:"Enter your OpenRouter API key."},400);
  try {
    const res=await fetchProvider(routerBase+"/key",{headers:routerHeaders(key),signal:AbortSignal.timeout(12000)});
    if(!res.ok)return routerFailure(res.status,"connection");
    const data=(await res.json()).data;
    if(!data || typeof data!=="object")return json({error:"OpenRouter returned an unexpected key response."},502);
    if(data.limit_remaining!=null&&Number(data.limit_remaining)<=0)return routerFailure(402,"connection");
    return json({connected:true});
  } catch{return json({error:"Couldn’t reach OpenRouter. Check your connection and retry."},503)}
}
function validReference(ref) {
  return ref && ref.consent===true && typeof ref.data==="string" && ref.data.length<5_600_000 &&
    /^data:audio\/(?:wav|mpeg);base64,[A-Za-z0-9+/]+=*$/u.test(ref.data);
}
async function routerAudio(request,env,action) {
  if(!sameSite(request))return json({error:"Open this request from Roughbook."},403);
  const key=requestRouterKey(request,env);
  if(!key)return json({error:"Connect your OpenRouter key to enable voice."},428);
  const headers=routerHeaders(key);
  let path,body;
  try {
    if(action==="speak"){
      if(Number(request.headers.get("content-length")||0)>5_630_000)return json({error:"The voice recording is too large."},413);
      const p=await request.json();
      if(!small(p.text,1200))return json({error:"Enter a short line to read aloud."},400);
      const tutor=Object.hasOwn(roster,p.character)?roster[p.character]:roster.doraemon;
      let speech;
      if(p.reference){
        if(!validReference(p.reference))return json({error:"Select a permitted WAV or MP3 recording under 4 MB."},400);
        speech={model:"fish-audio/s2.1-pro",input:p.text,response_format:"mp3",input_references:[{type:"input_audio",input_audio:{data:p.reference.data}}]};
        if(p.reference.transcript)speech.input_references.push({type:"text",text:String(p.reference.transcript).slice(0,1000)});
      }else{
        speech={model:"openai/gpt-4o-mini-tts-2025-12-15",input:p.text,voice:tutor.voice,instructions:tutor.delivery,response_format:"mp3"};
      }
      path="/audio/speech";headers["Content-Type"]="application/json";body=JSON.stringify(speech);
    }else{
      const incoming=await request.formData(),clip=incoming.get("audio");
      if(!clip || typeof clip==="string" || !clip.size || clip.size>4*1024*1024)return json({error:"Record a shorter question."},400);
      const bytes=new Uint8Array(await clip.arrayBuffer());
      let binary="";
      for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
      path="/audio/transcriptions";headers["Content-Type"]="application/json";
      body=JSON.stringify({model:"openai/whisper-1",input_audio:{data:btoa(binary),format:clip.type.includes("mpeg")?"mp3":"wav"}});
    }
    const res=await fetchProvider(routerBase+path,{method:"POST",headers,body,signal:AbortSignal.timeout(45000)});
    if(!res.ok)return routerFailure(res.status,action==="speak"?"narration":"transcription");
    if(action==="speak"){
      const type=res.headers.get("content-type")||"";
      if(!/audio\/|application\/octet-stream/i.test(type))return json({error:"OpenRouter returned no playable audio."},502);
      return new Response(res.body,{headers:{"content-type":"audio/mpeg","cache-control":"no-store","x-voice-provider":"OpenRouter"}});
    }
    const result=await res.json();
    const reply=json({text:typeof result.text==="string"?result.text.trim().slice(0,900):""});reply.headers.set("x-voice-provider","OpenRouter");return reply;
  }catch{return json({error:"The voice request didn’t finish. Retry or type your question."},503)}
}
