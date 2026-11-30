import {installCall} from "./call-room.js";
import {icon,thumb} from "./art.js";
import {renderBoard,clearBoard,freezeBoard,saveBoard,visibleObjects} from "./board.js";
import {samples,largerRoti,checkSample,generalizeQuestion} from "./samples.js";
import {bootSceneEngine} from "./scene.js";
import {installStudio} from "./setup.js";
import {challenges,challengeLesson,challengeAnswer} from "./challenges.js";
import {installChecks} from "./checks.js";
import {VoiceRoom} from "./voice.js";
const $=id=>document.getElementById(id);
document.querySelectorAll("[data-icon]").forEach(el=>el.innerHTML=icon(el.dataset.icon));
document.querySelectorAll("[data-with]").forEach(el=>el.insertAdjacentHTML("afterbegin",icon(el.dataset.with)));
bootSceneEngine();
const state={key:"",mistralKey:"",serverMistral:false,configured:false,micLang:"hi-IN",sound:true,lesson:null,index:0,quiz:false,selected:"",sample:"",isLive:false,stack:[],history:[],topic:"",pending:null,busy:false};
let call;
let controller=null,serial=0,advanceTimer=null;
let theme="notebook", releaseInk=()=>{};
const ready=()=>Boolean(state.mistralKey||state.serverMistral||room.routerKey||room.serverRouter||state.key||state.configured);
const hint=(where,message,error=false)=>{const el=$(where+"Hint");el.textContent=message;el.classList.toggle("error",error)};
const screen=()=>$("study").hidden?"home":"study";
const spokenText=()=>screen()==="home"?$("topic"):$("ask");
function cancelAdvance(){clearTimeout(advanceTimer);advanceTimer=null}
const room=new VoiceRoom({
 status(message){if($("config").open&&room.audition){$("voicePreviewResult").textContent=room.talking?(room.speechSource+" · "+room.coachName):message;return}if(call?.current()){call.status(message);return}$(screen()+"Feedback").textContent=message;if(/unavailable|failed|retry|couldn.t|read along|tap the speaker/i.test(message))releaseInk()},
 session(active){
  $("startVoice").classList.toggle("active",active);$("startVoice").lastElementChild.textContent=active?"End voice session":"Call "+(room.coachName||"Doraemon");
  $("roomVoice").classList.toggle("active",active);$("roomVoice").textContent=active?"End voice":"Start voice";
  if(!active)cancelAdvance();
 },
 speaking(active){
  if(active)releaseInk();
  $("miniNib").classList.toggle("speaking",active);$("coverArt").classList.toggle("speaking",active);
  $("read").innerHTML=icon(active?"stop":"sound");$("read").setAttribute("aria-label",active?"Stop reading":"Read aloud");
 },
 level(value){call?.level(value)},
 interrupt(){if(call?.current()){call.interrupt();return}cancelAdvance();clearBusy();freezeBoard();},
 transcript(words){if(call?.current())call.partial(words);else spokenText().value=words;},
 submit(words){if(call?.current())call.submit(words);else handleSpoken(words);}
});
document.addEventListener("click",event=>{if(event.target.closest("#launch,#startVoice,#read,#tryLesson,#roomVoice,#homeMic,#studyMic,#next,#cards button,.go"))room.prime()},{capture:true});
window.speechSynthesis?.getVoices();
fetch("/api/status",{cache:"no-store"}).then(r=>r.json()).then(v=>{
 state.configured=Boolean(v.configured);state.serverMistral=Boolean(v.mistralConfigured);room.routerConfigured=Boolean(v.routerConfigured);studio.updateKey();room.serverKey=Boolean(v.voiceConfigured);room.serverVoice=Boolean(v.serverVoice);
}).catch(()=>{});
function stopMedia(){cancelAdvance();room.stopSpeech()}
function clearBusy(){for(const id of ["homeRetry","studyRetry"])$(id).hidden=true;serial++;controller?.abort();controller=null;state.busy=false}
function note(role,text){
 if(!text)return;
 state.history.push({role,text});state.history=state.history.slice(-18);
 $("turnHistory").replaceChildren(...state.history.map(line=>{
  const el=document.createElement("li"),who=document.createElement("strong");
  who.textContent=(line.role==="student"?"You":room.coachName)+" ";el.append(who,document.createTextNode(line.text));return el;
 }));
}
function settings(message,action=null){room.end();stopMedia();state.pending=action;$("configMessage").textContent=message||"Choose how "+room.coachName+" sounds and where you learn together.";$("key").value="";$("key").placeholder=state.key?"A session key is already set":"Enter your DeepSeek key";$("voiceOn").checked=state.sound;$("roomTheme").value=document.body.dataset.room||theme;$("voiceId").value=room.voiceId;$("voiceKey").value="";$("voiceKey").placeholder=room.audioKey?"A session key is already set":"Session key";$("micLang").value=state.micLang;$("forget").hidden=!(state.key||room.audioKey);$("keyHint").textContent=state.configured?"A server key is configured. You can optionally override it for this tab.":"Your key stays in this tab’s memory and goes through the private tutor to DeepSeek. Refreshing clears it.";$("voiceChoice").replaceChildren(new Option("Buddy preset",""),...room.voices.map(v=>new Option(v.name,v.id)));$("voiceChoice").value=room.voiceId||"";$("voiceChoice").onchange=()=>{$("voiceId").value=$("voiceChoice").value};$("config").showModal()}
const studio=installStudio({room,state,live,play:playChallenge,stop:()=>{clearBusy();stopMedia()},screen,settings,startCall:()=>call.start()});
call=installCall({room,ready,connect:studio.connect,tutor:studio.tutor,headers:lessonHeaders,returnHome:home});
$("hearBuddy").onclick=()=>{
 if(room.audition){room.stopSpeech();room.callMode=false;room.audition=false;$("hearBuddy").textContent="Hear buddy voice";return}
 room.prime();room.audition=true;room.callMode=true;$("hearBuddy").textContent="Stop preview";
 room.speak(studio.tutor().greeting,studio.tutor().intro,()=>{room.callMode=false;room.audition=false;$("hearBuddy").textContent="Hear buddy voice";$("voicePreviewResult").textContent=room.speechSource+" · "+room.coachName});
};
$("config").addEventListener("close",()=>{if(room.audition){room.stopSpeech();room.audition=false;room.callMode=false} $("hearBuddy").textContent="Hear buddy voice";$("voicePreviewResult").textContent="";state.pending=null;$("key").value="";$("voiceKey").value="";$("cloneFile").value="";$("permission").checked=false});
$("forget").onclick=()=>{state.key="";room.audioKey="";room.voiceId="";room.savedVoices={};room.voices=[];studio.showVoiceNotice();studio.updateKey();$("voiceId").value="";$("voiceKey").value="";$("forget").hidden=true;$("key").value="";$("key").placeholder="Enter your DeepSeek key";$("configMessage").textContent="Session key disconnected."};
$("connectForm").onsubmit=e=>{e.preventDefault();const k=$("key").value.trim();if(k)state.key=k;applyVoiceSettings();studio.updateKey();state.sound=$("voiceOn").checked;state.micLang=$("micLang").value;const action=state.pending;if(action&&!ready()){$("configMessage").textContent="Enter a DeepSeek key to continue this live question.";$("key").focus();return}state.pending=null;$("config").close();studio.updateKey();if(action)action()};
function applyVoiceSettings(){
 const key=$("voiceKey").value.trim();if(key&&key!==room.audioKey){room.audioKey=key;room.voices=[];room.savedVoices={};studio.showVoiceNotice()}
 room.voiceId=$("voiceId").value.trim();room.savedVoices[room.character]=room.voiceId;room.lang=$("micLang").value;
 theme=$("roomTheme").value;document.body.dataset.room=theme;
}
$("cloneVoice").onclick=async()=>{
 const file=$("cloneFile").files[0],key=$("voiceKey").value.trim()||room.audioKey;
 const notice=text=>$("cloneResult").textContent=text;
 if(!key||!file||!$("permission").checked){notice("Choose a recording, add the ElevenLabs key, and confirm the speaker’s permission.");return}
 if(file.size>8*1024*1024){notice("Choose a recording under 8 MB.");return}
 const form=new FormData();form.append("audio",file);form.append("consent","yes");$("cloneVoice").disabled=true;notice("Creating this voice in your ElevenLabs account…");
 try{
  const res=await fetch("/api/voice/clone",{method:"POST",headers:{"x-voice-key":key},body:form});const reply=await res.json();if(!res.ok)throw Error(reply.error);
  $("voiceId").value=reply.voice||"";room.audioKey=key;
  notice(reply.verification?"Voice created. Complete voice verification in ElevenLabs before playback.":"Voice created. Save settings to use it for narration.");
 }catch(e){notice(e.message||"Voice creation failed. Try again.")}finally{$("cloneVoice").disabled=false}
};
async function toggleRoom(){
 if(room.active){room.end();$(screen()+"Feedback").textContent="Voice session ended.";return}
 if(!ready()&&!activeChallenge()){studio.connect(toggleRoom,"Connect your keys to start a spoken Hinglish conversation.");return}
 if(!await room.start())return;
 if(screen()==="home"&&state.sound)room.speak(studio.tutor().greeting,studio.tutor().intro);
 else if(screen()==="study"&&state.sound)say();
}
$("startVoice").onclick=()=>call.start();$("roomVoice").onclick=toggleRoom;
async function takeMic(){
 if(!ready()&&!activeChallenge()){studio.connect(takeMic,"Connect your keys to ask a question aloud.");return}
 if(!room.active){if(!await room.start())return}
 room.interrupt();spokenText().value="";
}
$("homeMic").onclick=takeMic;$("studyMic").onclick=takeMic;
function say(){
 cancelAdvance();const step=state.lesson?.steps[state.index];if(!step)return;
 const caption=state.quiz?state.lesson.quiz:step.say;
 if(activeChallenge()&&state.solved){room.speak(activeChallenge().yes,activeChallenge().yes);return}
 room.speak(caption,state.quiz?caption:step.voice,()=>{
  if(room.active)room.status("Tumhari baari. Take your time.");

 });
}
$("read").onclick=()=>{if(room.talking){stopMedia();room.status("Paused")}else say()};
$("exportBoard").onclick=()=>saveBoard(state.lesson?.title);
function handleSpoken(words){
 const command=words.trim().toLowerCase().replace(/[.!?।]+$/u,"");
 if(/^(end session|stop session|bye(?: tara| goku| doraemon| kiteretsu)?|goodbye|बाय(?: तारा| गोकू| डोरेमोन| कितेरेत्सु)?)$/u.test(command)){room.end();room.status("Voice session ended.");return}
 if(screen()==="study"){
  if(/^(hint|ek hint|hint please|इशारा|हिंट|एक हिंट)$/u.test(command)){$("buddyHint").click();return}
  if(/^(next( step)?|continue|aage|आगे|आगे चलो)$/u.test(command)){if(!state.quiz)move(1);return}
  if(/^(repeat|phir se|फिर से|दोबारा)$/u.test(command)){say();return}
  if(state.stack.length&&/^(resume|wapas|वापस)$/u.test(command)){$("resume").click();return}
  $("ask").value=words;$("askForm").requestSubmit();return;
 }
 if(!ready()){
  const sample=/angle|kon|कोण|एंगल/iu.test(words)?"angle":/fraction|भिन्न|फ्रैक्शन/iu.test(words)?"fraction":/pattern|पैटर्न/iu.test(words)?"pattern":"";
  if(sample){document.querySelector(".thumb."+sample)?.closest("button")?.click();return}
 }
 $("topic").value=words;$("topicForm").requestSubmit();
}
function home(){if(call?.current()){call.finish();return}room.end();clearBoard();clearBusy();stopMedia();$("homeFeedback").textContent="";state.lesson=null;state.stack=[];state.history=[];state.pending=null;state.selected="";$("study").hidden=true;$("home").hidden=false;hint("home","");window.scrollTo(0,0)}
$("homeLink").onclick=home;$("back").onclick=home;
function draw(autoplay=false){
 const lesson=state.lesson;if(!lesson)return;const step=lesson.steps[state.index];
 $("home").hidden=true;$("study").hidden=false;$("lessonTitle").textContent=lesson.title;$("boardTitle").textContent=step.heading;$("stepNumber").textContent="Step "+(state.index+1)+" of "+lesson.steps.length;$("mode").textContent=state.isLive?"Live · "+room.coachName:"Sample lesson";
 let narrationStart=Promise.resolve();
 if(autoplay&&state.sound&&!state.quiz){
  releaseInk();
  narrationStart=new Promise(resolve=>{
    const timer=setTimeout(resolve,5000);
    releaseInk=()=>{clearTimeout(timer);resolve()};
  });
 }
 const turn=activeChallenge();
 const shownObjects=turn&&state.solved?turn.after:step.objects;
 renderBoard($("board"),shownObjects,state.selected,id=>{if(state.busy){clearBusy();hint("study","");}stopMedia();freezeBoard();state.selected=state.selected===id?"":id;draw();$("ask").focus({preventScroll:true})},narrationStart,autoplay);
 const selected=shownObjects.find(o=>o.id===state.selected);$("selectionRow").hidden=!selected;$("selectionName").textContent=selected?"Asking about "+selected.label:"";
 $("narration").textContent=step.say;$("quizBox").hidden=!state.quiz;$("quizText").textContent=lesson.quiz;
 $("next").disabled=false;$("prev").disabled=state.index===0&&!state.quiz;$("next").hidden=state.quiz;$("next").textContent=state.index<lesson.steps.length-1?"Next step":lesson.quiz?"Try a question":"Finish";
 $("askLabel").textContent=state.quiz?"Your answer":"Ask "+room.coachName;$("ask").placeholder=selected?"Ask about "+selected.label+"…":state.quiz?"Type or speak your answer…":"Ask about this step…";
 $("resume").hidden=!state.stack.length;
 $("boardHint").textContent=selected?"Selected: "+selected.label:"Tap a drawing to ask about it.";
 renderMove();showFractionPrompt();
 if(autoplay&&state.sound)say();
}
function current(){return {lesson:state.lesson,index:state.index,selected:state.selected,quiz:state.quiz,sample:state.sample,isLive:state.isLive,solved:state.solved,moveFeedback:state.moveFeedback}}
function startLesson(lesson,sample="",live=false){
 const from=$("study").hidden?$("coverArt").getBoundingClientRect():null;
 if(from)clearBoard();
 state.solved=false;state.moveFeedback="";state.lesson=lesson;state.index=0;state.quiz=false;state.selected="";state.sample=sample;state.isLive=live;
 $("ask").value="";draw(true);note("tutor",lesson.steps[0].say);hint("study","");window.scrollTo({top:0,behavior:"instant"});
 if(from&&!matchMedia("(prefers-reduced-motion: reduce)").matches){
  const to=$("miniNib").getBoundingClientRect(),fly=document.createElement("span");fly.className="tutor-flight";fly.append(studio.portrait());
  const size=Math.min(from.width,from.height);
  Object.assign(fly.style,{width:size+"px",height:size+"px",left:from.x+(from.width-size)/2+"px",top:from.y+"px"});
  document.body.append(fly);const animation=fly.animate([{transform:"translate(0,0) scale(1)",opacity:.9},{transform:"translate("+(to.x-parseFloat(fly.style.left))+"px,"+(to.y-from.y)+"px) scale("+to.width/size+")",opacity:.25}],{duration:520,easing:"ease-out"});animation.onfinish=()=>fly.remove();
 }
}
function follow(lesson,sample="",live=false){if(state.stack.length>=8)state.stack.splice(1,1);state.stack.push(current());startLesson(lesson,sample,live)}
$("clearSelection").onclick=()=>{state.selected="";draw()};
$("resume").onclick=()=>{clearBusy();stopMedia();const s=state.stack.pop();if(s){Object.assign(state,s);$("ask").value="";hint("study","");draw(true)}};
function move(direction){
 if(direction>0&&activeChallenge()&&!state.solved){room.status("Pehle apni guess try karo, ya ek hint lo.");return}
 state.solved=false;state.moveFeedback="";
 clearBusy();stopMedia();state.selected="";hint("study","");
 if(direction<0&&state.quiz)state.quiz=false;
 else if(direction>0&&state.index===state.lesson.steps.length-1){
   if(!state.lesson.quiz){home();return}
   state.quiz=true;note("tutor",state.lesson.quiz);
 }else{state.index+=direction;note("tutor",state.lesson.steps[state.index].say)}
 draw(true);
}
$("prev").onclick=()=>move(-1);$("next").onclick=()=>move(1);
async function live(message,mode){
 const where=mode==="start"?"home":"study";if(!ready()){studio.connect(()=>live(message,mode),"Connect your key and "+room.coachName+" will draw the answer to your question.");return}
 clearBusy();stopMedia();const token=serial;const abort=new AbortController();controller=abort;state.busy=true;
 hint(where,room.coachName+(mode==="start"?" is drawing your lesson…":" is updating your whiteboard…"));
 const retryButton=()=>{const b=$(where+"Retry");b.hidden=false;b.onclick=()=>live(message,mode)};
 const payload={message,mode,character:room.character};if(mode!=="start")Object.assign(payload,{topic:state.topic,board:{...state.lesson.steps[state.index],objects:visibleObjects(state.lesson.steps[state.index].objects)},selected:state.selected,quiz:state.quiz?state.lesson.quiz:"",history:state.history});
 try{
  const r=await fetch("/api/lesson",{method:"POST",headers:{"Content-Type":"application/json",...lessonHeaders()},body:JSON.stringify(payload),signal:abort.signal});if(token!==serial)return;const value=await r.json();if(token!==serial)return;
  if(!r.ok){if(value.code!=="key"&&value.code!=="connect")retryButton();hint(where,value.error||"Couldn’t load the lesson. Try again.",true);if(value.code==="key"||value.code==="connect")studio.connect(()=>live(message,mode),value.error);return}
  if(mode==="start"){state.stack=[];state.history=[];state.topic=message;note("student",message);startLesson(value,"",true)}else{note("student",message);follow(value,"",true)}
 }catch{if(token===serial){retryButton();hint(where,"Couldn’t reach "+room.coachName+". Your question is still here.",true)}}finally{if(token===serial){controller=null;state.busy=false}}
}
$("topicForm").onsubmit=e=>{e.preventDefault();const question=$("topic").value.trim();if(!question){$("topic").focus();hint("home","Type a maths question, or tap the mic.");return}live(question,"start")};
for(const [id,s] of Object.entries(samples)){const card=document.createElement("button");card.className="card";card.innerHTML='<div class="thumb '+id+'">'+thumb(id)+'</div><div class="card-foot"><small>'+s.tag+'</small><strong>'+s.question+'</strong></div>';card.onclick=()=>{clearBusy();stopMedia();state.stack=[];state.history=[];state.topic=s.title;note("student",s.question);startLesson(s,id,false)};$("cards").append(card)}
function showFractionPrompt(){const el=$("samplePrompt");el.hidden=state.isLive||!["fraction","angle"].includes(state.sample)||state.quiz||state.selected==="third";if(el.hidden)return;const btn=document.createElement("button");btn.type="button";btn.className="example";const suggestion=state.sample==="angle"?"Yeh line lambi kar doon toh angle badlega?":generalizeQuestion;btn.textContent=suggestion;btn.onclick=()=>{$("ask").value=suggestion;$("askForm").requestSubmit()};el.replaceChildren(document.createTextNode("Try asking: "),btn)}
$("askForm").onsubmit=e=>{e.preventDefault();const message=$("ask").value.trim();if(!message){$("ask").focus();return}stopMedia();if(activeChallenge()&&playAnswer(message))return;
 if(state.sample==="angle"&&!state.quiz&&/(line|ray|लाइन|रेखा|किरण)/iu.test(message)&&/(long|lamb|लंब|लम्ब|लंबी|लम्बी)/iu.test(message)){
  const base=state.lesson.steps[state.index],chosen=base.objects.find(o=>o.id===state.selected)||base.objects[0];
  const scene={heading:"Lengthen one ray",say:"Dekho, maine sirf ray lambi ki. Dono rays ki directions wahi hain, toh angle ab bhi "+chosen.values[0]+" degrees hai.",voice:"देखो, मैंने सिर्फ़ ray लम्बी की। दोनों rays की direction वही है, तो angle अब भी "+chosen.values[0]+" degrees है।",objects:base.objects.map(o=>o.id===chosen.id?{...o,values:[o.values[0],1.3]}:o)};
  note("student",message);follow({title:"Does ray length change an angle?",steps:[scene],quiz:"Agar ray ko chhota karein aur uski direction wahi rahe, toh angle badlega?"},"angle-length");return;
 }
 if(ready()){live(message,state.quiz?"answer":"ask");return}
 if(state.sample==="fraction"&&/(badi|badii|bigger|larger|बड़ी|बड़ी|बडा|बड़ा|bada)/iu.test(message)&&/(roti|whole|रोटी|quarter|¼|1\/4|yeh|this|ये|यह)/iu.test(message)&&(state.selected==="quarter"||(!state.selected&&/(¼|quarter|1\/4|चौथाई)/iu.test(message)))&&!state.quiz){note("student",message);follow(largerRoti(),"resized");return}
 const graded=state.quiz?checkSample(state.sample,message):null;
 if(graded && state.sample==="angle-length"){graded.steps[0].objects=state.lesson.steps[state.index].objects;}if(graded){note("student",message);follow(graded);return}
 live(message,state.quiz?"answer":"ask");
};
window.addEventListener("pagehide",()=>{clearBusy();room.end();state.key="";state.mistralKey="";room.routerKey="";room.audioKey="";room.references={};room.voices=[];room.savedVoices={};studio.showVoiceNotice();studio.updateKey()});

function lessonHeaders(){return {...(state.mistralKey?{"x-mistral-key":state.mistralKey}:{}),...room.routerHeaders(),...(state.key?{"x-tutor-key":state.key}:{})}}
function activeChallenge(){return state.lesson&&state.sample.startsWith("buddy/")?challenges[state.sample.slice(6)]?.turns[state.index]:null}
function playChallenge(){
 clearBusy();stopMedia();state.history=[];state.stack=[];
 const lesson=challengeLesson(room.character);state.topic=lesson.title;startLesson(lesson,"buddy/"+room.character);
}
function renderMove(){
 const turn=activeChallenge();$("buddyMove").hidden=!turn;$("buddyHint").hidden=!!turn&&state.solved;
 if(!turn)return;
 $("mode").textContent="Buddy challenge";
 $("moveLabel").textContent=state.solved?"You figured it out":"Your move";
 $("moveOptions").replaceChildren();
 for(const choice of turn.choices){const button=document.createElement("button");button.type="button";button.textContent=choice;button.disabled=state.solved;button.onclick=()=>playAnswer(choice);$("moveOptions").append(button)}
 $("moveFeedback").textContent=state.moveFeedback||"";
 $("next").disabled=!state.solved;$("next").textContent=state.index===state.lesson.steps.length-1?"Finish challenge":"Next move";
 $("askLabel").textContent=state.solved?"Ask "+room.coachName:"Say or type your guess";
}
function playAnswer(message){
 const turn=activeChallenge();if(!turn)return false;
 if(/^(hint|hint please|ek hint|एक हिंट|हिंट)[?.! ]*$/iu.test(message)){$("buddyHint").click();return true}
 if(state.solved)return false;
 const choice=challengeAnswer(turn,message);
 if(choice<0){if(ready())return false;state.moveFeedback="Kaunsa option choose karoge? Tap it or say the number.";renderMove();return true}
 stopMedia();note("student",message);state.solved=choice===turn.answer;
 state.moveFeedback=state.solved?turn.yes:turn.wrong[choice];note("tutor",state.moveFeedback);$("ask").value="";
 draw(false);if(state.sound)room.speak(state.moveFeedback,state.moveFeedback);
 return true;
}
$("buddyHint").onclick=()=>{
 const turn=activeChallenge();
 if(turn){stopMedia();note("student","Ek hint?");note("tutor",turn.hint);state.moveFeedback=turn.hint;renderMove();if(state.sound)room.speak(turn.hint,turn.hint);return}
 const m="Ek chhota hint do. Answer abhi mat batana.";live(m,"ask");
};
installChecks({room,lessonHeaders,ready});
