// Pre-connect with a one-use Scribe token. The normal upload path stays available.
export class LiveScribe{
 constructor(headers,onPartial,onCommit){
  this.closed=false;this.ready=false;this.headers=headers;this.onPartial=onPartial;this.onCommit=onCommit;
  this.controller=new AbortController();
 }
 async open(rate){
  if(![8000,16000,22050,24000,44100,48000].includes(rate)||typeof WebSocket==="undefined")return;
  try{
   const res=await fetch("/api/voice/live-token",{method:"POST",headers:this.headers,signal:this.controller.signal});
   if(!res.ok||this.closed)return;
   const {token}=await res.json();if(this.closed||!token)return;
   const query=new URLSearchParams({model_id:"scribe_v2_realtime",token,audio_format:"pcm_"+rate,commit_strategy:"manual"});
   const socket=new WebSocket("wss://api.elevenlabs.io/v1/speech-to-text/realtime?"+query);
   this.socket=socket;this.rate=rate;
   socket.onmessage=event=>{
    if(this.closed)return;
    let m;try{m=JSON.parse(event.data)}catch{return}
    if(m.message_type==="session_started"){this.ready=true;return}
    if(m.message_type==="partial_transcript"&&m.text)this.onPartial(m.text);
    if(m.message_type==="committed_transcript")this.onCommit(String(m.text||"").trim());
    if(/error|expired|exceeded|rate_limited/i.test(m.message_type))this.close();
   };
   socket.onerror=()=>this.close();
   socket.onclose=()=>{this.ready=false};
  }catch{this.ready=false}
 }
 send(frame,commit=false){
  if(!this.ready||this.socket.readyState!==1)return false;
  try{
   const bytes=new Uint8Array(frame.length*2),pcm=new DataView(bytes.buffer);
   for(let i=0;i<frame.length;i++)pcm.setInt16(i*2,Math.round(Math.max(-1,Math.min(1,frame[i]))*32767),true);
   this.socket.send(JSON.stringify({message_type:"input_audio_chunk",audio_base_64:btoa(String.fromCharCode(...bytes)),sample_rate:this.rate,commit}));
   return true;
  }catch{this.close();return false}
 }
 close(){this.ready=false;this.closed=true;this.controller.abort();if(this.socket&&this.socket.readyState<2)this.socket.close()}
}
export function canStreamSpeech(){
 return typeof MediaSource!=="undefined"&&MediaSource.isTypeSupported("audio/mpeg");
}
// Append one chunk at a time. Playback and download overlap, and barge-in cancels both.
export function streamSpeech(response,signal){
 const media=new MediaSource(),url=URL.createObjectURL(media);
 const reader=response.body.getReader();
 const cancel=()=>{reader.cancel().catch(()=>{})};
 signal.addEventListener("abort",cancel,{once:true});
 media.addEventListener("sourceopen",async()=>{
  try{
   signal.throwIfAborted();
   const source=media.addSourceBuffer("audio/mpeg");
   const append=bytes=>new Promise((resolve,reject)=>{
    const clear=()=>{source.removeEventListener("updateend",done);source.removeEventListener("error",failed);signal.removeEventListener("abort",failed)};
    const done=()=>{clear();resolve()};
    const failed=()=>{clear();reject(Error("Playback interrupted"))};
    source.addEventListener("updateend",done);source.addEventListener("error",failed);signal.addEventListener("abort",failed,{once:true});
    try{signal.throwIfAborted();source.appendBuffer(bytes)}catch{failed()}
   });
   while(!signal.aborted){const part=await reader.read();if(part.done)break;await append(part.value)}
   if(media.readyState==="open"&&!signal.aborted)media.endOfStream();
  }catch{if(media.readyState==="open"&&!signal.aborted){try{media.endOfStream("decode")}catch{}}}
  finally{signal.removeEventListener("abort",cancel);cancel()}
 },{once:true});
 return url;
}
