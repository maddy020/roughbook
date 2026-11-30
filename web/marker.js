let animation=0, freezeCurrent=null;
const marker=document.createElement("div");
marker.className="board-marker";
marker.setAttribute("aria-hidden","true");
marker.innerHTML='<svg viewBox="0 0 45 45" width="43" height="43"><g stroke="#25362e" stroke-width="1.8" stroke-linejoin="round"><path d="m2 41 3-9 4 4z" fill="#24352d"/><path d="m5 32 22-26 7 6L9 37z" fill="#fff3d2"/><path d="m24 9 5-6q2-2 5 1l3 2q2 2 0 5l-4 5z" fill="#4cae9d"/><path d="m7 31 3 3m1-6 15-17" fill="none"/></g></svg>';
export function freezeMarker(){
 cancelAnimationFrame(animation);animation=0;
 if(freezeCurrent){freezeCurrent();freezeCurrent=null}
 marker.remove();
}
export function traceBoard(parent,buttons,onVisible){
 freezeMarker();
 const actions=[];
 const reduced=document.body.dataset.buddy==="haru"||window.matchMedia("(prefers-reduced-motion: reduce)").matches;
 for(const button of buttons){
   const extension=button.querySelector("[data-new-ink]");
   if(extension)extension.style.visibility="";
   const strokes=[...button.querySelectorAll(extension?"[data-new-ink]":"svg path,svg circle,svg rect,svg ellipse,svg polygon,svg polyline,svg line")].filter(el=> {
     try{return !el.closest('[opacity="0"]')&&el.getTotalLength()>.5}catch{return false}
   });
   if(!strokes.length||reduced){button.style.visibility="";button.dataset.unfinished="false";onVisible(button.dataset.objectId);continue}
   if(!extension)button.style.visibility="hidden";
   for(const shape of strokes){
     const length=shape.getTotalLength();
     const fill=getComputedStyle(shape).fill;
     const prev={dash:shape.style.strokeDasharray,offset:shape.style.strokeDashoffset,fill:shape.style.fillOpacity};
     shape.style.strokeDasharray=length+" "+length;shape.style.strokeDashoffset=String(length);
     if(fill!=="none")shape.style.fillOpacity="0";
     actions.push({button,shape,length,fill,prev});
   }
 }
 if(!actions.length)return;
 parent.append(marker);
 const total=actions.reduce((n,a)=>n+a.length,0);
 const duration=Math.max(1400,Math.min(5500,total*1.9));
 let started=null,cursor=0,past=0;
 const restore=a=>{a.shape.style.strokeDasharray=a.prev.dash;a.shape.style.strokeDashoffset=a.prev.offset;a.shape.style.fillOpacity=a.prev.fill};
 const finish=()=>{for(const a of actions){restore(a);a.button.dataset.unfinished="false"}};
 freezeCurrent=()=>{for(const a of actions.slice(0,cursor))restore(a)};
 function tick(now){
   if(started===null)started=now;
   const distance=Math.min(1,(now-started)/duration)*total;
   while(cursor<actions.length && past+actions[cursor].length<=distance){
     const a=actions[cursor++];a.button.style.visibility="";onVisible(a.button.dataset.objectId);restore(a);past+=a.length;
   }
   if(cursor===actions.length){finish();marker.remove();freezeCurrent=null;return}
   const a=actions[cursor],along=distance-past;
   a.button.style.visibility="";onVisible(a.button.dataset.objectId);
   a.shape.style.strokeDashoffset=String(a.length-along);
   if(a.fill!=="none")a.shape.style.fillOpacity=String(Math.min(1,Math.max(0,(along/a.length-.55)*2.2)));
   const pos=a.shape.getPointAtLength(Math.min(a.length,along)),m=a.shape.getScreenCTM();
   if(m){const pt=new DOMPoint(pos.x,pos.y).matrixTransform(m),box=parent.getBoundingClientRect();marker.style.transform="translate("+(pt.x-box.left-2)+"px,"+(pt.y-box.top-40)+"px)"}
   animation=requestAnimationFrame(tick);
 }
 animation=requestAnimationFrame(tick);
}
