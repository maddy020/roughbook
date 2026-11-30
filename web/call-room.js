import {buddyAnimator} from "./buddy-animation.js";
import {haruAnimator} from "./haru-call.js";
import {hearCue} from "./call-cues.js";
import {renderBoard,clearBoard,freezeBoard,visibleObjects} from "./board.js";

const el=id=>document.getElementById(id);
export function installCall({room,ready,connect,tutor,headers,returnHome}){
 let open=false,session=0,sequence=0,turnRequest=null,silence=null,started=0,timer=null,board=null,selected="",history=[],cues={},cutIn=false,lastWords="",nudged=false,phase="idle";
 const legacyPuppet=buddyAnimator(el("faceCanvas"),el("callPortrait"));
 const haru=haruAnimator(el("callPortrait"));let puppet=legacyPuppet;
 const listenLabel=()=>room.character==="haru"?"Sun rahi hoon…":"Sun raha hoon…";
 const current=()=>open;
 function countdown(){const seconds=Math.floor((Date.now()-started)/1000);el("callClock").textContent=Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0")}
 function stage(value,label){
  phase=value;puppet.phase(value);el("callRoom").dataset.phase=value;el("callState").textContent=label;
 }
 function caption(who,words){el("captionSpeaker").textContent=who;el("callCaption").textContent=words}
 function remember(role,text){history.push({role,text});history=history.slice(-14)}
 function clearWait(){clearTimeout(silence);silence=null}
 function waiting(){
  if(!open)return;
  stage("listening",room.muted?"Mic off":room.active?"Tumhari baari":"Type to talk");
  clearWait();if(nudged||!board||!room.active||room.muted||el("callKeyboard").open)return;
  silence=setTimeout(()=>{
   if(!open||room.muted||room.talking||turnRequest||phase!=="listening"||el("callKeyboard").open)return;
   nudged=true;const english=cues.language==="english";
   speak(english?"Want a little hint, or a moment to think?":"Ek hint doon, ya thoda time chahiye?",english?"Want a little hint, or a moment to think?":"एक हिंट दूँ, या थोड़ा टाइम चाहिए?");
  },15000);
 }
 function speak(display,voice){
  caption(room.coachName,display);remember("tutor",display);
  room.pace=cues.pace;room.language=cues.language;
  room.speak(display,voice,waiting);
 }
 function cancel(){sequence++;turnRequest?.abort();turnRequest=null;clearWait()}
 function interrupt(){
  if(!open)return;
  if(phase==="speaking"||phase==="thinking")cutIn=true;
  cancel();if(board)freezeBoard();stage("listening",listenLabel());
 }
 function status(text){
  if(!open||!text)return;
  if(text.includes("is speaking"))stage("speaking",(room.speechSource==="Device voice"?"Device voice · ":"")+room.coachName+" is speaking");
  else if(text==="Listening"){if(phase!=="thinking")stage("listening",room.muted?"Mic off":listenLabel())}
  else if(text.startsWith("Preparing"))stage("thinking","Ek second…");
  else if(/Hearing/.test(text))stage("listening",listenLabel());
  else{stage("listening",text);if(/microphone|read along|couldn.t open|needs a connected|speech input is unavailable/i.test(text))el("callKeyboard").open=true}
 }
 function draw(objects){
  renderBoard(el("callBoard"),objects,selected,id=>{
   selected=selected===id?"":id;draw(objects);
   if(selected)el("callBoardHeading").textContent=objects.find(o=>o.id===id)?.label||board.heading;
   else el("callBoardHeading").textContent=board.heading;
  },Promise.resolve(),true);
 }
 async function submit(words){
  if(!open||!words.trim())return;
  const text=words.trim().slice(0,900);
  if(/^(bye( buddy)?|goodbye|end (the )?call|call band karo|कॉल बंद करो|बाय)[.!?। ]*$/iu.test(text)){finish();return}
  cancel();room.stopSpeech();lastWords=text;nudged=false;el("callRetry").hidden=true;
  caption("Tum",text);
  if(/^(ek (minute|minut)|एक मिनट|wait|one minute|let me think|sochne do|सोचने दो)[.!?। ]*$/iu.test(text)){
   nudged=true;stage("listening","Aaraam se socho");return;
  }
  const ticket=sequence,control=new AbortController();turnRequest=control;
  const nextCues=hearCue(text,cues);stage("thinking","Sochte hain…");
  const payload={mode:board?"ask":"start",call:true,character:room.character,message:text,topic:board?.heading||"",board:board?{...board,objects:visibleObjects(board.objects)}:null,selected,history,cues:{...nextCues,interrupted:cutIn}};
  try{
   const r=await fetch("/api/lesson",{method:"POST",headers:{"Content-Type":"application/json",...headers()},body:JSON.stringify(payload),signal:control.signal});
   const step=await r.json();if(ticket!==sequence||!open)return;
   if(!r.ok)throw Error(step.error||"Couldn’t finish that turn.");
   turnRequest=null;remember("student",text);cues=nextCues;cutIn=false;board=step;selected="";
   el("callBoardHeading").textContent=step.heading;el("callBoardSheet").hidden=false;el("callRoom").classList.add("has-board");draw(step.objects);
   speak(step.say,step.voice);
  }catch(e){if(open&&ticket===sequence){turnRequest=null;stage("listening",e.message||"Dobara try karein?");el("callRetry").hidden=false}}
 }
 async function start(){
  if(open)return;
  if(!ready()){connect(start,"Connect Mistral for maths and ElevenLabs for your buddy’s voice.");return}
  room.end();cancel();clearBoard();open=true;session++;room.callMode=true;room.pace="normal";room.language="hinglish";
  board=null;selected="";history=[];cues={};cutIn=false;lastWords="";nudged=false;
  el("callRoom").classList.remove("has-board");el("callBoardSheet").hidden=true;el("callBoard").replaceChildren();
  el("callKeyboard").open=false;el("callText").value="";el("callRetry").hidden=true;
  el("callMute").disabled=true;el("callMute").setAttribute("aria-pressed","false");el("muteLabel").textContent="Mute";
  el("callName").textContent=room.coachName;el("callPortrait").src=tutor().image;el("callPortrait").alt=room.coachName;el("callRoom").dataset.buddy=room.character;
  document.body.classList.add("in-call");el("home").hidden=true;el("study").hidden=true;el("callRoom").hidden=false;puppet=room.character==="haru"?haru:legacyPuppet;puppet.start(room.character);
  started=Date.now();countdown();timer=setInterval(countdown,1000);stage("joining","Mic connect ho raha hai…");
  caption(room.coachName,tutor().greeting);el("callHangup").focus({preventScroll:true});
  const opened=session,firstTurn=sequence;const ok=await room.start();
  if(!open||opened!==session)return;
  if(ok){el("callMute").disabled=false;if(firstTurn===sequence)speak(tutor().greeting,tutor().intro)}
  else{el("callKeyboard").open=true;el("callText").focus();remember("tutor",tutor().greeting)}
 }
 function finish(){
  if(!open)return;open=false;puppet.stop();cancel();clearInterval(timer);room.callMode=false;room.pace="normal";room.language="hinglish";room.end();clearBoard();
  document.body.classList.remove("in-call");el("callRoom").hidden=true;el("callRoom").style.removeProperty("--volume");history=[];board=null;lastWords="";el("callBoard").replaceChildren();el("callText").value="";
  returnHome();el("startVoice").focus({preventScroll:true});
 }
 el("callHangup").onclick=finish;
 el("callMute").onclick=()=>{clearWait();room.setMuted(!room.muted);el("callMute").setAttribute("aria-pressed",String(room.muted));el("muteLabel").textContent=room.muted?"Unmute":"Mute";if(!room.talking&&!turnRequest)waiting()};
 el("callFallback").onsubmit=e=>{e.preventDefault();const t=el("callText").value.trim();if(t){el("callText").value="";submit(t)}};
 el("callRetry").onclick=()=>submit(lastWords);
 el("callKeyboard").addEventListener("toggle",()=>{if(el("callKeyboard").open){clearWait();el("callText").focus()}});
 window.addEventListener("pagehide",finish);
 return {start,finish,current,interrupt,status,submit,partial:words=>{if(open){clearWait();caption("Tum",words)}},level:v=>{if(open){puppet.level(v);el("callRoom").style.setProperty("--volume",v.toFixed(2))}}};
}
