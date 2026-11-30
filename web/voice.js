import {LiveScribe,canStreamSpeech,streamSpeech} from "./live-audio.js";
import {roster} from "./cast.js";
function wav(samples,rate){
 const buffer=new ArrayBuffer(44+samples.length*2), view=new DataView(buffer);
 const ascii=(at,text)=>[...text].forEach((v,i)=>view.setUint8(at+i,v.charCodeAt(0)));
 ascii(0,"RIFF");view.setUint32(4,36+samples.length*2,true);ascii(8,"WAVE");ascii(12,"fmt ");
 view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);
 view.setUint32(24,rate,true);view.setUint32(28,rate*2,true);view.setUint16(32,2,true);view.setUint16(34,16,true);
 ascii(36,"data");view.setUint32(40,samples.length*2,true);
 samples.forEach((v,i)=>view.setInt16(44+i*2,Math.max(-1,Math.min(1,v))*32767,true));
 return new Blob([buffer],{type:"audio/wav"});
}
export class VoiceRoom{
 constructor(callbacks){this.ui=callbacks;this.active=false;this.routerKey="";this.routerOff=false;this.references={};this.voices=[];this.savedVoices={};this.coachName="Doraemon";this.audioKey="";this.voiceId="";this.version=0;this.speechTurn=0;this.lang="hi-IN";this.spoken="";this.talking=false;}
 get serverRouter(){return Boolean(this.routerConfigured&&!this.routerOff)}
 routerHeaders(){
  if(this.routerOff)return {"x-router-mode":"off"};
  return this.routerKey?{"x-router-key":this.routerKey}:{};
 }
 headers(){return {...this.routerHeaders(),...(this.audioKey?{"x-voice-key":this.audioKey}:{})}}
 selectedVoice(){
  const tutor=roster[this.character]||roster.doraemon;
  return this.voiceId||(this.serverVoice&&!this.audioKey?"":tutor.hindiVoice);
 }
 backupVoice(){
  const tutor=roster[this.character]||roster.doraemon;
  const match={doraemon:/playful|character|funny|animated/i,goku:/energetic|coach|powerful|confident/i,kiteretsu:/young|curious|gentle|conversational/i,haru:/soft|gentle|storytell|female/i,tara:/female|friendly|warm/i}[this.character];
  const candidates=this.voices.filter(v=>v.id!==tutor.hindiVoice).map(v=>{
   const description=(v.name+" "+(v.traits||"")).toLowerCase();
   return {id:v.id,score:(/hindi|indian|hinglish|हिन्दी|हिंदी/.test(description)?8:0)+(match?.test(description)?3:0)};
  }).sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id));
  return candidates[0]?.id;
 }
 hasAudioProvider(){return Boolean(this.routerKey||this.serverRouter||this.audioKey||this.serverKey)}
 hasCustomVoice(){return this.hasAudioProvider()}
 prime(){
  if(this.unlocked||this.unlocking||typeof Audio==="undefined")return;
  const player=this.playback||(this.playback=new Audio());
  this.unlocking=true;const clip=URL.createObjectURL(wav(new Float32Array(320),16000));player.src=clip;
  player.play().then(()=>{this.unlocked=true}).catch(()=>{}).finally(()=>{this.unlocking=false;URL.revokeObjectURL(clip)});
 }
 status(message){this.ui.status(message)}
 async start(){
  if(this.active)return true;
  const version=++this.version;
  this.active=true;this.ui.session(true);
  try{
   if(this.hasAudioProvider()){await this.openMic(version)}
   else if(window.SpeechRecognition||window.webkitSpeechRecognition){this.openRecognition(version)}
   else throw Error("This browser needs a connected OpenRouter key for voice input. You can also type.");
   if(version!==this.version)return false;
   this.status("Listening");return true;
  }catch(e){if(version===this.version){this.end();this.status(e.name==="NotAllowedError"?"Microphone access is off. Allow it in your browser or type a question.":e.message)}return false}
 }
 setMuted(muted){
  this.muted=Boolean(muted);
  this.stream?.getAudioTracks().forEach(t=>{t.enabled=!this.muted});
  if(this.muted){this.resetCapture?.();this.abortTranscription?.abort();if(this.rec){this.rec.onend=null;try{this.rec.abort()}catch{}this.rec=null}clearTimeout(this.restart)}
  else if(this.active&&!this.stream&&!this.hasAudioProvider())this.openRecognition(this.version);
 }
 end(){
  this.muted=false;this.scribe?.close();this.scribe=null;this.resetCapture?.();this.resetCapture=null;
  this.active=false;this.version++;clearTimeout(this.restart);this.abortTranscription?.abort();this.abortTranscription=null;
  if(this.rec){this.rec.onend=null;this.rec.onerror=null;try{this.rec.abort()}catch{}this.rec=null}
  this.stream?.getTracks().forEach(t=>t.stop());this.stream=null;
  this.worklet?.disconnect();this.source?.disconnect();this.context?.close().catch(()=>{});this.context=null;
  this.stopSpeech();this.ui.session(false);
 }
 meter(audio){
  if(!this.callMode||!this.context||!audio.captureStream||!this.ui.level)return;
  try{
   const stream=audio.captureStream();
   if(!stream.getAudioTracks().length)return;
   const source=this.context.createMediaStreamSource(stream),analyser=this.context.createAnalyser();
   analyser.fftSize=256;source.connect(analyser);
   const data=new Uint8Array(analyser.fftSize);let frame;
   const tick=()=>{analyser.getByteTimeDomainData(data);let sum=0;for(const x of data)sum+=((x-128)/128)**2;
    this.ui.level(Math.min(1,Math.sqrt(sum/data.length)*4.5));frame=requestAnimationFrame(tick)};
   tick();this.endMeter=()=>{cancelAnimationFrame(frame);source.disconnect();analyser.disconnect();this.ui.level(0)};
  }catch{}
 }
 stopSpeech(){
  this.endMeter?.();this.endMeter=null;
  this.speechTurn++;this.speechFetch?.abort();this.speechFetch=null;
  if(this.player){this.player.onplaying=null;this.player.onended=null;this.player.onerror=null;this.player.pause();this.player=null}
  if(this.audioUrl){URL.revokeObjectURL(this.audioUrl);this.audioUrl=null}
  window.speechSynthesis?.cancel();this.talking=false;this.spoken="";this.ui.speaking(false);
 }
 async speak(display,spoken,onEnd){
  this.stopSpeech();const turn=this.speechTurn;
  const start=()=>{if(turn!==this.speechTurn)return;this.talking=true;this.spoken=display+" "+spoken;this.ui.speaking(true);this.status(this.coachName+" is speaking");};
  const end=()=>{if(turn!==this.speechTurn)return;this.stopSpeech();this.status(this.active?"Listening":"");onEnd?.()};
  const fail=message=>{if(turn!==this.speechTurn)return;this.stopSpeech();this.status(message)};
  if(this.hasCustomVoice()){
   this.speechFetch=new AbortController();this.status("Preparing "+this.coachName+"’s voice…");
   try{
    const res=await fetch("/api/voice/speak",{method:"POST",headers:{"Content-Type":"application/json",...this.headers()},body:JSON.stringify({voice:this.selectedVoice(),text:spoken||display,call:Boolean(this.callMode),pace:this.pace,language:this.language,preset:!this.voiceId,backupVoice:this.voiceId?undefined:this.backupVoice(),character:this.character,reference:(this.routerKey||this.serverRouter)?this.references[this.character]:undefined}),signal:this.speechFetch.signal});
    if(!res.ok)throw Error((await res.json()).error);
    if(turn!==this.speechTurn)return;this.speechSource=res.headers.get("x-voice-provider")||"Buddy voice";
    if(this.callMode&&res.body&&canStreamSpeech()&&res.headers.get("content-type")?.includes("audio/mpeg"))
     this.audioUrl=streamSpeech(res,this.speechFetch.signal);
    else{const blob=await res.blob();if(turn!==this.speechTurn)return;this.audioUrl=URL.createObjectURL(blob)}
    const audio=this.playback||(this.playback=new Audio());audio.src=this.audioUrl;this.player=audio;audio.onplaying=()=>{start();if(!this.endMeter)this.meter(audio)};audio.onended=end;audio.onerror=()=>fail("Audio playback failed. Tap read aloud to retry.");await audio.play();return;
   }catch(e){if(turn!==this.speechTurn)return;if(e.name==="NotAllowedError"){fail("Tap the speaker button to play narration.");return}this.status("Voice service unavailable. Trying the device voice…");}
  }
  this.speechSource="Device voice";
  const synth=window.speechSynthesis;if(!synth||!window.SpeechSynthesisUtterance){fail("Read along on the board, or use Connect keys for a spoken buddy voice.");return}
  const voices=synth.getVoices(),hi=voices.find(v=>/^hi/i.test(v.lang)),en=voices.find(v=>/^en[-_]IN/i.test(v.lang))||voices.find(v=>/^en/i.test(v.lang));
  const utterance=new SpeechSynthesisUtterance(hi||!voices.length?spoken:display);this.utterance=utterance;
  utterance.lang=hi?.lang||en?.lang||"hi-IN";if(hi||en)utterance.voice=hi||en;
  utterance.rate=.96;utterance.onstart=start;utterance.onend=end;utterance.onerror=e=>{if(!["interrupted","canceled"].includes(e.error))fail("Read along on the board, or use Connect keys for a spoken buddy voice.")};synth.speak(utterance);
 }
 interrupt(){this.stopSpeech();this.ui.interrupt();this.status("Listening")}
 openRecognition(version){
  const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
  const rec=new Recognition();this.rec=rec;rec.lang=this.lang;rec.interimResults=true;rec.continuous=false;
  let final="",ignored=false;
  rec.onresult=e=>{
   if(version!==this.version||this.muted)return;
   const results=Array.from(e.results),text=results.map(r=>r[0].transcript).join(" ").trim();
   if(!text)return;
   if(this.talking){
    const normalize=v=>v.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu,"").replace(/\s+/g," ").trim();
    const clip=normalize(text), spoken=normalize(this.spoken);
    if(clip.length<3||spoken.includes(clip)){ignored=true;return}
   }
   ignored=false;if(!final)this.interrupt();
   this.ui.transcript(text);if(results.at(-1).isFinal)final=text;
  };
  rec.onerror=e=>{if(version!==this.version)return;
   if(["no-speech","aborted"].includes(e.error))return;
   this.end();this.status(e.error==="not-allowed"?"Microphone access is off. Allow it in your browser or type.":"Browser speech input is unavailable. Try connecting OpenRouter or type your question.");
  };
  rec.onend=()=>{if(version!==this.version||!this.active)return;
   if(final&&!ignored)this.ui.submit(final);
   this.restart=setTimeout(()=>{if(this.active&&version===this.version)this.openRecognition(version)},220);
  };
  try{rec.start()}catch{this.end();this.status("Couldn’t open the microphone. You can type your question.")}
 }
 async openMic(version){
  const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true,channelCount:1}});
  if(version!==this.version){stream.getTracks().forEach(t=>t.stop());return}
  this.stream=stream;stream.getAudioTracks().forEach(t=>{t.enabled=!this.muted});const context=new AudioContext();this.context=context;
  await context.audioWorklet.addModule("/voice-worklet.js");if(version!==this.version)return;
  await context.resume();if(version!==this.version)return;
  const worklet=new AudioWorkletNode(context,"voice-frames");this.worklet=worklet;this.source=context.createMediaStreamSource(stream);this.source.connect(worklet);worklet.connect(context.destination);
  const rate=context.sampleRate,pre=[],frameSize=2048;
  let chunks=null,quiet=0,loud=0,ambient=.004,streaming=false,pending=null,waitTimer=null;
  const abandonPending=()=>{clearTimeout(waitTimer);pending=null};
  this.resetCapture=()=>{
   if(streaming||pending)this.scribe?.close();
   abandonPending();chunks=null;streaming=false;pre.length=0;quiet=0;loud=0;
  };
  if(this.callMode&&(this.audioKey||this.serverKey)){
   this.scribe=new LiveScribe(this.audioKey?{"x-voice-key":this.audioKey}:{},
    text=>{if(version===this.version&&!this.muted&&(streaming||pending))this.ui.transcript(text)},
    text=>{
     if(!pending||version!==this.version||this.muted)return;
     const clip=pending;abandonPending();
     if(text){this.ui.transcript(text);this.ui.submit(text)}else this.transcribe(clip,version);
    });
   this.scribe.open(rate);
  }
  worklet.port.onmessage=({data})=>{
   if(version!==this.version||this.muted)return;
   let sum=0;for(const v of data)sum+=v*v;
   const rms=Math.sqrt(sum/data.length),threshold=Math.max(this.talking?.032:.015,ambient*3.5);
   const voiced=rms>threshold;
   if(!voiced&&!chunks)ambient=.96*ambient+.04*Math.min(rms,.018);
   if(!chunks){
    pre.push(data);if(pre.length>Math.ceil(rate*.28/frameSize))pre.shift();
    loud=voiced?loud+1:0;
    if(loud>=Math.ceil(rate*.10/frameSize)){
     if(pending){this.scribe?.close();abandonPending()}
     chunks=pre.splice(0);quiet=0;loud=0;this.abortTranscription?.abort();this.interrupt();
     streaming=Boolean(this.scribe?.ready)&&chunks.every(chunk=>this.scribe.send(chunk));
    }
    return;
   }
   chunks.push(data);quiet=voiced?0:quiet+data.length;
   const finished=quiet>=rate*(this.callMode?.60:.78)||chunks.length*frameSize>=rate*22;
   if(streaming)streaming=this.scribe.send(data,finished);
   if(!finished)return;
   const n=chunks.reduce((a,v)=>a+v.length,0);const pcm=new Float32Array(n);let i=0;
   for(const chunk of chunks){pcm.set(chunk,i);i+=chunk.length}
   const clip=wav(pcm,rate);chunks=null;quiet=0;
   if(streaming){
    streaming=false;pending=clip;
    waitTimer=setTimeout(()=>{if(pending&&version===this.version&&!this.muted){abandonPending();this.scribe?.close();this.transcribe(clip,version)}},1800);
   }else this.transcribe(clip,version);
  };
 }
 async transcribe(blob,version){
  this.abortTranscription?.abort();const abort=new AbortController();this.abortTranscription=abort;
  const form=new FormData();form.append("audio",blob,"question.wav");this.status("Hearing your question…");
  try{
   const res=await fetch("/api/voice/transcribe",{method:"POST",headers:this.headers(),body:form,signal:abort.signal});
   const value=await res.json();if(abort.signal.aborted||version!==this.version)return;
   if(!res.ok)throw Error(value.error);
   if(value.text){this.ui.transcript(value.text);this.ui.submit(value.text)}else this.status("Listening");
  }catch(e){if(!abort.signal.aborted&&version===this.version)this.status(e.message||"Couldn’t hear that. Try again.")}
 }
}
