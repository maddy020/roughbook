import {roster} from "./cast.js";
const $=id=>document.getElementById(id);
export function installStudio({room,state,live,play,stop,screen,settings,startCall}){
 let activeId="doraemon", pending=null, check=null, version=0;
 const tutor=()=>roster[activeId];
 const buttons=new Map();
 function updateKey(){
   $("connectKey").textContent=state.mistralKey||state.serverMistral||room.routerKey||room.serverRouter||state.key||state.configured?"Connections":"Connect keys";
   $("connectKey").classList.toggle("connected",!!(state.mistralKey||state.serverMistral||room.routerKey||room.serverRouter||state.key||state.configured));
 }
 function showVoiceNotice(message=""){
   const note=$("voiceNotice");note.textContent=message;note.hidden=!message;
 }
 function portrait(){
   const t=tutor();
   const head=document.createElement("span");
   head.className="tara-sprite character-"+activeId;
   const img=new Image();img.src=t.image;img.alt="";head.append(img);
   if(activeId==="tara"){const mouth=document.createElement("i");mouth.className="tara-mouth";head.append(mouth)}
   return head;
 }
 function select(id){
   if(id!==activeId){room.end();stop();$("homeFeedback").textContent=""}
   activeId=id;const t=tutor();document.body.dataset.buddy=id;
   $("haruPuzzle").hidden=id!=="haru";
   room.character=id;room.voiceId=room.savedVoices[id]||"";room.coachName=t.name;document.body.dataset.room=t.room;
   $("coverArt").replaceChildren(portrait());$("miniNib").replaceChildren(portrait());
   $("coverName").textContent=t.name+" · "+t.role;
   $("characterCover").setAttribute("aria-label",t.name+"’s maths room");
   $("teacherName").textContent=t.name;$("teacherRole").textContent=t.role;
   $("startVoice").lastElementChild.textContent="Call "+t.name;
   $("introText").textContent=t.greeting;
   for(const [key,b] of buttons)b.setAttribute("aria-pressed",String(key===id));
   $("tryLesson").title="Play a two-turn challenge with "+t.name;
 }
 for(const [id,t] of Object.entries(roster)){
   const b=document.createElement("button");b.type="button";b.className="cast-choice "+id;const img=new Image();img.src=t.image;img.alt="";const label=document.createElement("span");label.textContent=t.name;b.append(img,label);b.onclick=()=>select(id);
   buttons.set(id,b);$("castChoices").append(b);
 }
 function toggleRouterField(){
   const enabled=$("useRouter").checked;
   $("routerFields").hidden=!enabled;$("routerKey").disabled=!enabled;
 }
 $("useRouter").onchange=toggleRouterField;
 function connect(action=null,message=""){
   if($("onboard").open)return;
   room.end();pending=action;
   $("connectionMessage").textContent=message||"Use Mistral Studio for DeepSeek maths lessons and ElevenLabs for your buddy’s voice.";
   $("mistralKey").value="";$("routerKey").value="";$("directKey").value="";$("elevenKey").value="";
   $("mistralKey").placeholder=state.mistralKey?"Connected in this tab":"DeepSeek through Mistral";
   $("useRouter").checked=Boolean(room.routerKey||room.serverRouter);toggleRouterField();
   $("routerKey").placeholder=room.serverRouter?"Site key connected":room.routerKey?"Connected in this tab":"sk-or-…";
   $("directKey").placeholder=state.key?"Connected in this tab":"Lesson generation";
   $("elevenKey").placeholder=room.audioKey?"Connected in this tab":"Voice and transcription";
   $("connectStatus").textContent="";
   $("disconnectRouter").hidden=!(state.mistralKey||room.routerKey||state.key||room.audioKey);$("launch").textContent="Connect & continue";
   $("onboard").showModal();$("mistralKey").focus();
 }
 $("connectKey").onclick=()=>connect(null,room.routerKey?"Your key is connected. You can replace or disconnect it here.":"");
 $("onboard").addEventListener("close",()=>{check?.abort();check=null;pending=null;$("mistralKey").value="";$("routerKey").value="";$("elevenKey").value="";$("directKey").value="";$("launch").disabled=false});
 $("disconnectRouter").onclick=()=>{room.end();stop();room.routerKey="";room.routerOff=true;state.key="";state.mistralKey="";room.audioKey="";room.voiceId="";room.savedVoices={};room.voices=[];room.references={};showVoiceNotice();updateKey();$("onboard").close()};
 $("routerForm").onsubmit=async e=>{
   e.preventDefault();
   const useRouter=$("useRouter").checked;
   const key=useRouter?($("routerKey").value.trim()||room.routerKey):"";
   const mistral=$("mistralKey").value.trim()||state.mistralKey;
   const direct=$("directKey").value.trim()||state.key;
   const voice=$("elevenKey").value.trim()||room.audioKey;
   if(useRouter&&!key&&!room.routerConfigured){
     $("connectStatus").textContent="Enter an OpenRouter API key or turn off Use OpenRouter.";$("routerKey").focus();return;
   }
   if(!(mistral||state.serverMistral||key||direct||(useRouter&&room.routerConfigured)||state.configured)){$("connectStatus").textContent="Add Mistral, OpenRouter or direct DeepSeek for live lessons.";return}
   const headers=useRouter?{}:{"x-router-mode":"off"};if(mistral)headers["x-mistral-key"]=mistral;if(key)headers["x-router-key"]=key;if(direct)headers["x-tutor-key"]=direct;if(voice)headers["x-voice-key"]=voice;
   const control=new AbortController();check?.abort();check=control;$("launch").disabled=true;$("connectStatus").textContent="Checking your key…";
   try{
     const response=await fetch("/api/connect",{method:"POST",headers,signal:control.signal});
     const reply=await response.json();if(!response.ok||!reply.connected)throw Error(reply.error||"Couldn’t verify this key.");
     if(control.signal.aborted)return;
     state.mistralKey=mistral;state.key=direct;
     room.routerOff=!useRouter||Boolean(reply.routerDisabled);
     if(room.routerOff||room.routerKey!==key)room.references={};
     room.routerKey=room.routerOff?"":key;
     if(voice!==room.audioKey){room.voiceId="";room.savedVoices={}}
     room.audioKey=voice;room.voices=reply.voices||[];showVoiceNotice([reply.routerNotice,reply.voiceNotice].filter(Boolean).join(" "));updateKey();
     const action=pending||(()=>{if(screen()==="study"){room.status("Live questions are connected.");return}return startCall()});
     pending=null;$("onboard").close();await action();
   }catch(err){if(!control.signal.aborted)$("connectStatus").textContent=err.message||"Couldn’t connect. Please retry."}
   finally{if(check===control){check=null;$("launch").disabled=false}}
 };
 $("tryLesson").onclick=play;
 $("haruPuzzle").onclick=()=>{
   const frame=document.createElement("iframe");
   frame.title="Mithai ka dabba with Haru";frame.src="/haru-room/index.html";frame.allow="microphone";
   $("puzzleHost").replaceChildren(frame);$("puzzleDialog").showModal();$("closePuzzle").focus();
 };
 $("closePuzzle").onclick=()=>$("puzzleDialog").close();
 $("puzzleDialog").addEventListener("close",()=>{$("puzzleHost").replaceChildren();$("haruPuzzle").focus()});
 function refreshReference(){
   const ref=room.references[activeId];$("refResult").textContent=ref?"Custom voice active for "+tutor().name+".":"Using "+tutor().name+"’s synthetic tutor voice.";
   $("removeVoice").hidden=!ref;$("referenceFile").value="";$("referenceText").value="";$("refConsent").checked=false;
 }
 $("settings").onclick=()=>{refreshReference();settings()};
 $("removeVoice").onclick=()=>{version++;delete room.references[activeId];refreshReference()};
 $("attachVoice").onclick=async()=>{
   const file=$("referenceFile").files[0], id=activeId, ticket=++version;
   const notice=t=>$("refResult").textContent=t;
   if(!room.routerKey&&!room.serverRouter){notice("Connect OpenRouter using Connect key first.");return}
   if(!file||!$("refConsent").checked){notice("Select a recording and confirm the speaker’s permission.");return}
   const kind=/\.wav$/i.test(file.name)?"wav":/\.mp3$/i.test(file.name)?"mpeg":"";
   if(!kind||!file.size||file.size>4*1024*1024){notice("Choose a WAV or MP3 file up to 4 MB.");return}
   const transcript=$("referenceText").value.trim();
   try{
     const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=reject;reader.readAsDataURL(file)});
     if(version!==ticket||activeId!==id||!$("config").open)return;
     room.references[id]={consent:true,data:"data:audio/"+kind+";base64,"+data.split(",")[1],transcript};refreshReference();
   }catch{notice("Couldn’t read that recording. Choose it again.")}
 };
 $("config").addEventListener("close",()=>{version++;$("referenceFile").value="";$("referenceText").value="";$("refConsent").checked=false});
 select(activeId);updateKey();
 return {tutor,select,portrait,connect,updateKey,showVoiceNotice};
}
