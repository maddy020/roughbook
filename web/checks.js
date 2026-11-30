const $=id=>document.getElementById(id);
export function installChecks({room,lessonHeaders,ready}){
 let run=null;
 $("config").addEventListener("close",()=>{run?.abort();run=null;$("runChecks").disabled=false});
 $("runChecks").onclick=async()=>{
  if(run)return;
  const list=$("checkResults");list.replaceChildren();
  const row=text=>{const el=document.createElement("li");el.textContent=text;list.append(el);return el};
  if(!ready()){row("Connect a lesson provider first using Connect keys.");return}
  const controller=new AbortController();run=controller;$("runChecks").disabled=true;
  async function check(title,work){
   const item=row(title+" …"),start=performance.now();
   try{const detail=await work();controller.signal.throwIfAborted();item.textContent=title+" ✓ · "+Math.max(.1,(performance.now()-start)/1000).toFixed(1)+" s"+(detail?" · "+detail:"");item.dataset.result="pass";return true}
   catch(e){item.textContent=controller.signal.aborted?title+" · cancelled":title+" · "+e.message;item.dataset.result="fail";return false}
  }
  async function post(path,headers,body){
   const response=await fetch(path,{method:"POST",headers,body,signal:controller.signal});
   if(!response.ok){const info=await response.json().catch(()=>({}));const details=info.model&&info.stage?(" ("+info.model+" · "+info.stage+")"):"";throw Error((info.error||"Request failed.")+details)}
   return response;
  }
  const validateLesson=()=>check("First spoken maths turn",async()=>{
   const res=await post("/api/lesson",{"Content-Type":"application/json",...lessonHeaders()},JSON.stringify({mode:"start",call:true,message:"Show why 2 + 3 = 5 using two groups of dots.",character:room.character}));
   const lesson=await res.json();if(!lesson.objects?.length||!lesson.voice)throw Error("Missing spoken turn or drawing.");
   return [res.headers.get("x-lesson-model"),res.headers.get("x-review-model")].filter(Boolean).join(" / ");
  });
  const validateVoice=async()=>{
   if(!room.hasAudioProvider()){row("Voice · connect ElevenLabs or OpenRouter to test speech.");return}
   let clip;
   const spoken=await check("Hinglish narration",async()=>{
    const res=await post("/api/voice/speak",{"Content-Type":"application/json",...room.headers()},JSON.stringify({call:true,character:room.character,preset:!room.voiceId,backupVoice:room.voiceId?undefined:room.backupVoice(),voice:room.selectedVoice(),text:"नमस्ते दोस्त। दो और तीन मिलकर पाँच होते हैं।",reference:room.references[room.character]}));
    clip=await res.blob();if(!clip.size||!clip.type.startsWith("audio/"))throw Error("No audio returned.");return res.headers.get("x-voice-provider");
   });
   if(!spoken||controller.signal.aborted)return;
   await check("Speech recognition",async()=>{
    const form=new FormData();form.append("audio",clip,"check.mp3");
    const res=await post("/api/voice/transcribe",room.headers(),form);const data=await res.json();
    if(!data.text||!/(पांच|पाँच|पाच|p[aā]n?ch|five|5)/iu.test(data.text))throw Error("Couldn’t confirm ‘five’ in the returned phrase"+(data.text?" · "+data.text:"."));
    return (res.headers.get("x-voice-provider")||"Speech")+" · "+data.text;
   });
  };
  try{await Promise.all([validateLesson(),validateVoice()])}finally{if(run===controller){run=null;$("runChecks").disabled=false}}
 };
}
