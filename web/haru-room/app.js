'use strict';
const el=id=>document.getElementById(id);
const lines={
 hello:'अरे, एक पहेली सुनोगे? इस डिब्बे में कुछ लड्डू छुपे हैं।',
 count:'बाहर तीन लड्डू हैं। डिब्बे वाले मिलाकर, कुल आठ हैं।',
 guess:'तो अन्दर कितने होंगे? खोल के देखें?',
 hint:'ये देखो। ये तीन तो यहीं बाहर हैं। आठ में से इन तीन को हटा दो। कितने बचे?',
 open:'देखो, पाँच! अन्दर पाँच थे, और बाहर तीन। मिलाकर आठ।',
 wrap:'अब तुम्हारी बारी। तुम कोई नंबर छुपाना, मैं बूझूँगी।'
};
let app,model,phase='loading',ctx,voice,analyser,active='',serial=0,last='hello',disclosed=false;
let stream,micLoop=0,micPending=false,micEpoch=0,meter,noise=.012,voicedAt=0,mouth=0,grace=0;
let expectedAnswer=false;
const buffers=new Map(),seq=['hello','count','guess'];
const props=el('props'),choices=el('choices'),help=el('help'),action=el('action');
const tips='Tap “Ruko” while Haru speaks, or switch on your mic and say it.';
el('props').querySelector('.inside').append(...Array.from({length:5},()=>document.createElement('i')));
function status(p,badge,button){
 phase=p;el('state').textContent=badge;action.textContent=button;action.disabled=p==='loading';
 el('guesses').hidden=true;choices.hidden=p!=='listening';el('again').hidden=['loading','ready','done','error'].includes(p);
 el('open').disabled=disclosed;el('hint').disabled=disclosed;
}
function soundContext(){
 if(!ctx){ctx=new AudioContext();analyser=ctx.createAnalyser();analyser.fftSize=256;analyser.connect(ctx.destination);}
 return ctx;
}
async function sample(k){
 if(!buffers.has(k)){
  const promise=fetch('audio/'+k+'.mp3').then(r=>{if(!r.ok)throw Error('audio');return r.arrayBuffer()}).then(b=>soundContext().decodeAudioData(b)).catch(e=>{buffers.delete(k);throw e});
  buffers.set(k,promise);
 }
 return buffers.get(k);
}
function silence(){
 ++serial;
 if(voice){voice.onended=null;try{voice.stop()}catch{}voice.disconnect();voice=null;}
}
function pose(group,index){if(model)model.motion(group,index,3).catch(()=>{});}
function board(k){
 if(k==='hello'){props.className='';el('equation').textContent='अन्दर कितने हैं?';}
 if(k==='count'||k==='guess'||k==='hint'){props.className=k==='hint'?'hint':'';el('equation').textContent='? + 3 = 8';}
 if(k==='open'||k==='wrap'){disclosed=true;props.className='revealed';el('equation').textContent='5 + 3 = 8';}
}
function listen(interrupted){
 const was=active;
 silence();active='';pose('Idle',0);status('listening','Listening','Resume');
 expectedAnswer=!interrupted&&['guess','hint'].includes(was);el('guesses').hidden=!expectedAnswer;
 el('caption').textContent=interrupted?'हाँ, बोलो।':expectedAnswer?'क्या लगता है?':'अब डिब्बा खोलें?';
 el('resume').hidden=true;help.textContent='Choose what Haru does next, or resume the scene.';
}
function finish(){
 silence();active='';status('done','Finished','Play again');el('caption').textContent='अगली पहेली तुम्हारी!';help.textContent='Replay and interrupt at a different moment.';
}
async function say(k){
 silence();const token=serial;last=k;active=k;expectedAnswer=false;
 status('speaking','Haru is explaining','Ruko · interrupt');board(k);
 el('caption').textContent=lines[k];help.textContent=tips;
 if(['hello','hint','open'].includes(k))pose('TapBody',k==='hello'?1:k==='hint'?2:0);
 try{
  const ac=soundContext();await ac.resume();const buf=await sample(k);if(token!==serial)return;
  voice=ac.createBufferSource();voice.buffer=buf;voice.connect(analyser);grace=performance.now()+250;
  voice.onended=()=>{if(token!==serial)return;voice.disconnect();voice=null;
   if(k==='guess'||k==='hint'){listen(false);return;}
   if(k==='wrap'){finish();return;}
   const next=k==='open'?'wrap':seq[seq.indexOf(k)+1];setTimeout(()=>{if(token===serial)say(next)},340);
  };voice.start();
 }catch{if(token!==serial)return;listen(true);help.textContent='Audio could not start. Tap Resume to try again.';}
}
function restart(){disclosed=false;expectedAnswer=false;last='hello';say('hello');}
action.onclick=()=>{
 if(phase==='error'){location.reload();return;}
 if(phase==='speaking'){listen(true);return;}
 if(phase==='listening'){say(expectedAnswer?'guess':last);return;}
 restart();
};
el('guesses').onclick=e=>{
 const guess=e.target.dataset.guess;
 if(!guess||!expectedAnswer)return;
 if(guess==='5'){say('open');return;}
 say('hint');
};
el('hint').onclick=()=>say('hint');el('open').onclick=()=>say('open');el('again').onclick=restart;
document.addEventListener('keydown',e=>{if(e.code==='Space'&&phase==='speaking'&&!e.repeat&&e.target.tagName!=='BUTTON'){e.preventDefault();listen(true)}});
function stopMic(){
 micEpoch++;cancelAnimationFrame(micLoop);stream?.getTracks().forEach(t=>t.stop());stream=null;
 meter?.disconnect();meter=null;voicedAt=0;el('mic').setAttribute('aria-pressed','false');el('mic').textContent='Mic off';
}
el('mic').onclick=async()=>{
 if(stream){stopMic();help.textContent=tips;return;}
 if(micPending)return;micPending=true;const epoch=micEpoch;
 try{
  const ac=soundContext();await ac.resume();const s=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
  if(epoch!==micEpoch){s.getTracks().forEach(t=>t.stop());return;}
  stream=s;meter=ac.createAnalyser();meter.fftSize=512;ac.createMediaStreamSource(stream).connect(meter);
  el('mic').setAttribute('aria-pressed','true');el('mic').textContent='Mic on';help.textContent='Speak to pause Haru. Mic audio is processed on this device.';
  const samples=new Float32Array(meter.fftSize);
  function check(now){
   if(!meter)return;meter.getFloatTimeDomainData(samples);
   const power=Math.sqrt(samples.reduce((sum,s)=>sum+s*s,0)/samples.length);
   if(phase!=='speaking'&&power<.04)noise=.96*noise+.04*power;
   if(phase==='speaking'&&now>grace&&power>Math.max(.027,3.5*noise)){
    if(!voicedAt)voicedAt=now;if(now-voicedAt>130){voicedAt=0;listen(true);}
   }else voicedAt=0;micLoop=requestAnimationFrame(check);
  }micLoop=requestAnimationFrame(check);
 }catch{help.textContent='Mic unavailable. You can still interrupt with Ruko.';}
 finally{micPending=false;}
};
document.addEventListener('visibilitychange',()=>{if(document.hidden){stopMic();if(phase==='speaking')listen(true);}});
const voiceSamples=new Uint8Array(256);
function haruVolume(){
 if(!voice||!analyser)return 0;
 analyser.getByteTimeDomainData(voiceSamples);
 let sum=0;
 for(const v of voiceSamples)sum+=((v-128)/128)**2;
 return Math.min(1,Math.sqrt(sum/voiceSamples.length)*4);
}
async function init(){
 try{
  model=await loadHaru();el('loading').hidden=true;status('ready','Ready','Start with Haru');
 }catch{
  el('loading').textContent='Haru couldn’t load.';status('error','Model unavailable','Retry');help.textContent='Tap Retry to reload the puzzle.';
 }
}
window.addEventListener('pagehide',()=>{silence();stopMic();ctx?.close()});
init();
