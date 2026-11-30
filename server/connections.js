async function inspectConnections(request,env){
 if(!sameSite(request))return json({error:"Open Connections from Roughbook."},403);
 const mistral=mistralRoute(request,env);
 const direct=request.headers.get("x-tutor-key")||env.DEEPSEEK_API_KEY;
 const eleven=request.headers.get("x-voice-key")||env.ELEVENLABS_API_KEY;
 const router=requestRouterKey(request,env);
 if(!mistral.key&&!direct&&!router)return json({error:"Add a Mistral, DeepSeek or OpenRouter key for lessons."},400);
 async function inspect(url,headers,label){
  const response=await fetchProvider(url,{headers,signal:AbortSignal.timeout(12000)});
  if(!response.ok)throw modelFailure(response.status,{provider:label});
  return response.json();
 }
 const misplaced=[[mistral.key,"Mistral Studio"],[direct,"direct DeepSeek"],[eleven,"ElevenLabs"]]
  .find(([value])=>/^sk-or-/i.test(value||""));
 if(misplaced)return json({error:"An OpenRouter key is in the "+misplaced[1]+" field. Move it to Use OpenRouter."},400);
 const tasks=[];
 if(mistral.key)tasks.push(inspect(mistralBase+"/models",{Authorization:"Bearer "+mistral.key},"Mistral").then(catalog=>{
  const access=catalog?.data?.some(card=>(card.id===mistral.model||card.aliases?.includes(mistral.model))&&card.capabilities?.completion_chat!==false);
  if(!access)throw new StageFailure(422,"This Mistral workspace does not list "+mistral.model+" for chat. Use a Studio key from the workspace with DeepSeek access.");
 }));
 if(direct)tasks.push(inspect("https://api.deepseek.com/models",{Authorization:"Bearer "+direct},"DeepSeek"));
 try{
  const duplicate=router&&[mistral.key,direct,eleven].includes(router);
  const checkRouter=!router?null:duplicate
   ?json({error:"The OpenRouter field repeats another provider’s key. Use a separate OpenRouter key."},400)
   :checkConnection(request,env);
  const [,catalog,routerResult]=await Promise.all([Promise.all(tasks),eleven?discoverElevenVoices(eleven):{},checkRouter]);
  if(routerResult&&!routerResult.ok){
   if(!tasks.length)return routerResult;
   const {error}=await routerResult.json();
   const primary=mistral.key?"Mistral":"DeepSeek";
   return json({connected:true,...catalog,routerDisabled:true,routerNotice:error+" OpenRouter is off. "+primary+" will generate and review this lesson."});
  }
  return json({connected:true,...catalog});
 }catch(e){return json({code:e.code||"provider",error:e instanceof StageFailure?e.message:"A provider could not be reached. Retry Connections."},e instanceof StageFailure?e.status:503)}
}
async function discoverElevenVoices(key) {
 const operation="voice list";
 try {
  const res=await fetchProvider("https://api.elevenlabs.io/v2/voices?page_size=100",{
   headers:{"xi-api-key":key},signal:AbortSignal.timeout(4500)
  });
  if(!res.ok)return {voiceNotice:await elevenError(res,operation)};
  const data=await res.json();
  if(!Array.isArray(data.voices))throw new Error("Unexpected catalogue format");
  const voices=data.voices.filter(v=>typeof v?.voice_id==="string")
   .map(v=>{const traits=[v.labels?.accent,v.labels?.gender,v.labels?.description,v.labels?.age,v.labels?.language,...(Array.isArray(v.verified_languages)?v.verified_languages.map(l=>l.language==="hi"?"Hindi":"") : [])].filter(Boolean).join(" ").slice(0,180);return {id:v.voice_id,name:String(v.name||"Voice").slice(0,100),...(traits?{traits}:{})}}).slice(0,100);
  return voices.length?{voices}:{voiceNotice:"ElevenLabs listed no voices. Narration will try the preset. You can enter a voice ID in Buddy settings."};
 }catch{
  return {voiceNotice:"Roughbook couldn’t load the ElevenLabs voice list. Narration will try the preset. You can test speech in Buddy settings."};
 }
}
async function routeSpeech(request,env,action){
 if(!sameSite(request))return json({error:"Open voice from Roughbook."},403);
 const router=requestRouterKey(request,env);
 const eleven=request.headers.get("x-voice-key")||env.ELEVENLABS_API_KEY;
 if(action==="clone"||!router)return voiceRequest(request,env,action);
 if(!eleven)return routerAudio(request,env,action);
 // A supplied reference belongs to the selected cloning route only.
 if(action==="speak"){
  let input;try{input=await request.clone().json()}catch{return json({error:"Send a narration request."},400)}
  if(input?.reference)return routerAudio(request,env,action);
 }
 const primary=await voiceRequest(request.clone(),env,action);
 if(primary.ok||request.signal.aborted||![401,402,403,404,408,422,429,500,502,503,504].includes(primary.status))return primary;
 return routerAudio(request,env,action);
}
