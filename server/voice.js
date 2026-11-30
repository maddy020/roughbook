const voiceApi = "https://api.elevenlabs.io/v1";
const maxRecording = 8 * 1024 * 1024;
async function voiceRequest(request, env, action) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return json({error:"Open voice settings in Roughbook."},403);
  const sessionKey = request.headers.get("x-voice-key");
  const key = sessionKey || (action === "clone" ? "" : env.ELEVENLABS_API_KEY);
  if (!key) return json({error:"Add your ElevenLabs key in tutor settings."},428);
  const headers = {"xi-api-key":key};
  let url,body,backupUrl;
  try {
    if (action === "speak") {
      const input = await request.json();
      const tutor=Object.hasOwn(roster,input.character)?roster[input.character]:roster.doraemon;
      const voiceId=input.voice||env.ELEVENLABS_VOICE_ID||tutor.hindiVoice;
      if (!/^[a-zA-Z0-9_-]{3,100}$/.test(voiceId || "") || !small(input.text,1200)) return json({error:"Choose a voice ID and a short line to read."},400);
      url = voiceApi+"/text-to-speech/"+voiceId;
      headers["content-type"]="application/json";
      const speed=input.pace==="slower"?tutor.speed-0.1:input.pace==="faster"?Math.min(1.13,tutor.speed+0.08):tutor.speed;
      if(input.call)url+="/stream";
      if(input.preset&&voiceId===tutor.hindiVoice&&/^[a-zA-Z0-9_-]{3,100}$/.test(input.backupVoice||"")&&input.backupVoice!==voiceId)
        backupUrl=voiceApi+"/text-to-speech/"+input.backupVoice+(input.call?"/stream":"");
      body=JSON.stringify(input.call?{text:input.text,model_id:"eleven_flash_v2_5",language_code:input.language==="english"?"en":"hi",voice_settings:{stability:tutor.stability,similarity_boost:0.78,speed}}:{text:input.text,model_id:"eleven_v3"});
    } else {
      if (Number(request.headers.get("content-length")||0)>maxRecording+65536) return json({error:"Choose an audio file under 8 MB."},413);
      const incoming=await request.formData();
      const clip=incoming.get("audio");
      if (!clip || typeof clip === "string" || !clip.size || clip.size>maxRecording) return json({error:"Choose a nonempty audio file under 8 MB."},400);
      body=new FormData();
      if (action === "clone") {
        if(incoming.get("consent")!=="yes") return json({error:"Confirm permission from the speaker first."},400);
        url=voiceApi+"/voices/add";
        body.append("name","Roughbook · Buddy voice");
        body.append("files",clip,clip.name || "voice.wav");
      } else {
        url=voiceApi+"/speech-to-text";
        body.append("model_id","scribe_v2");
        body.append("file",clip,clip.type.includes("mpeg")?"question.mp3":"question.wav");
        body.append("tag_audio_events","false");
      }
    }
    const options={method:"POST",headers,body,signal:AbortSignal.timeout(action==="clone"?90000:35000)};
    let res=await fetchProvider(url,options);
    if(backupUrl&&[400,401,403,404].includes(res.status)){
      const detail=(await res.clone().json().catch(()=>null))?.detail;
      if(res.status===404||["voice_not_found","invalid_voice_id","library_voice_unavailable","paid_plan_required","voice_not_available"].includes(detail?.status))
        res=await fetchProvider(backupUrl,options);
    }
    if(!res.ok){
      const operation={speak:"narration",transcribe:"transcription",clone:"voice cloning"}[action];
      return json({error:await elevenError(res,operation)},res.status>=400&&res.status<500?res.status:502);
    }
    if(action==="speak"&&!/audio\/|octet-stream/i.test(res.headers.get("content-type")||""))return json({error:"ElevenLabs returned an unreadable audio clip."},502);
    if(action==="speak")return new Response(res.body,{headers:{"content-type":"audio/mpeg","cache-control":"no-store","x-voice-provider":"ElevenLabs"}});
    const value=await res.json();
    if(action==="clone")return json({voice:value.voice_id,verification:Boolean(value.requires_verification)});
    const reply=json({text:String(value.text||"").trim().slice(0,900)});reply.headers.set("x-voice-provider","ElevenLabs");return reply;
  } catch {return json({error:"Voice service unavailable. You can retry or use the device voice."},503)}
}

async function elevenError(response, operation) {
 const payload=await response.json().catch(()=>null);
 const detail=payload?.detail||payload?.error;
 const code=detail?.status||detail?.code||detail?.type;
 if(code==="invalid_api_key")return "ElevenLabs rejected the API key. Re-enter it in Connections.";
 if(code==="quota_exceeded"||response.status===402)return "ElevenLabs reports insufficient credits for "+operation+". Check your account balance or key limit.";
 if(code==="missing_permissions"&&operation==="voice list")return "Your ElevenLabs key lacks Voices Read permission. Narration will try the preset, or you can enter a voice ID in Buddy settings.";
 if(code==="missing_permissions")return "Your ElevenLabs key needs permission for "+operation+". Check its permissions in ElevenLabs.";
 if(code==="voice_not_found"||code==="invalid_voice_id")return "ElevenLabs couldn’t find the selected voice. Choose an available voice in Buddy settings.";
 if(response.status===429)return "ElevenLabs rate-limited the "+operation+" request. Wait a moment and retry.";
 if(response.status===401||response.status===403)return "ElevenLabs denied access to "+operation+" (HTTP "+response.status+"). Check the key’s permissions and account restrictions.";
 return "ElevenLabs couldn’t complete the "+operation+" request (HTTP "+response.status+").";
}

async function scribeToken(request,env){
 if(!sameSite(request))return json({error:"Open the call from Roughbook."},403);
 const key=request.headers.get("x-voice-key")||env.ELEVENLABS_API_KEY;
 if(!key)return json({error:"ElevenLabs is not connected."},428);
 try{
  const response=await fetchProvider(voiceApi+"/single-use-token/realtime_scribe",{method:"POST",headers:{"xi-api-key":key},signal:AbortSignal.timeout(3500)});
  if(!response.ok)return json({error:"Realtime transcription is unavailable for this connection."},502);
  const value=await response.json();
  return small(value.token,4096)?json({token:value.token}):json({error:"Could not open the live microphone."},502);
 }catch{return json({error:"Could not open the live microphone."},503)}
}
