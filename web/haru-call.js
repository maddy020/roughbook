// A separate browsing context releases the rig, motion loop and textures on hang-up.
export function haruAnimator(portrait){
 let frame,phase='joining';
 function send(data){frame?.contentWindow?.postMessage(data,location.origin)}
 function received(event){
  if(!frame||event.source!==frame.contentWindow||event.origin!==location.origin)return;
  if(event.data?.type==='haru-ready'){
   portrait.style.visibility='hidden';send({type:'haru-turn',phase});
  }
 }
 function stop(){
  window.removeEventListener('message',received);frame?.remove();frame=null;portrait.style.visibility='';
 }
 return {
  start(){
   stop();phase='joining';
   if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
   frame=document.createElement('iframe');frame.title='Animated Haru';frame.className='haru-stage';frame.tabIndex=-1;
   window.addEventListener('message',received);frame.src='/haru-room/actor.html';portrait.parentNode.append(frame);
  },
  stop,
  phase(value){phase=value;send({type:'haru-turn',phase})},
  level(value){send({type:'haru-level',level:value})}
 };
}
