let model, phase='joining', active='', mouth=0, level=0, lastLevel=0;
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
function haruVolume(){
 if(phase!=='speaking')return 0;
 if(performance.now()-lastLevel<260)return level;
 return reduced?0:.16+.11*Math.sin(performance.now()*.015);
}
function setTurn(next){
 if(next===phase)return;
 phase=next;
 active=phase==='speaking'?'hint':'';
 if(!reduced && model)model.motion(phase==='speaking'?'TapBody':'Idle',phase==='speaking'?2:0,3).catch(()=>{});
}
window.addEventListener('message',event=>{
 if(event.source!==parent||event.origin!==location.origin)return;
 const data=event.data;
 if(data?.type==='haru-turn')setTurn(data.phase);
 if(data?.type==='haru-level'&&Number.isFinite(data.level)){
  level=Math.max(0,Math.min(1,data.level));lastLevel=performance.now();
 }
});
loadHaru().then(rig=>{
 model=rig;
 parent.postMessage({type:'haru-ready'},location.origin);
}).catch(()=>parent.postMessage({type:'haru-unavailable'},location.origin));
