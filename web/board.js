import {nativeElements, withBounds, sdkPicture, downloadScene, localSketch} from "./scene.js";
import {freezeMarker,traceBoard} from "./marker.js";
const colors={orange:"#efa466",violet:"#b4a3d7",teal:"#95c6ae",blue:"#a0b7d9"};
const ink="#34392d";
const svg=(body)=>'<svg viewBox="0 0 180 147" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><g stroke="'+ink+'" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">'+body+'</g></svg>';
const circle=(x,y,r,fill)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+fill+'"/>';
const line=(x,y,a,b)=>'<path d="M'+x+' '+y+'L'+a+' '+b+'" fill="none"/>';
const text=(x,y,n)=>'<text x="'+x+'" y="'+y+'" text-anchor="middle" fill="'+ink+'" stroke="none" font-family="system-ui" font-size="14">'+Number(n)+'</text>';
function art(o){
 const [a,b,c]=o.values,color=colors[o.color]||colors.teal;
 if(o.kind==="fraction"){
 const r=43*(c||1),cx=90,cy=74,point=t=>[cx+r*Math.sin(t),cy-r*Math.cos(t)];
 let d=circle(cx,cy,r,"#fbf3db");
 for(let i=0;i<b;i++){if(b===1){if(a===1)d=circle(cx,cy,r,color);break}const s=point(i*2*Math.PI/b),e=point((i+1)*2*Math.PI/b);
 d+='<path d="M'+cx+' '+cy+'L'+s.join(" ")+'A'+r+' '+r+' 0 0 1 '+e.join(" ")+'Z" fill="'+(i<a?color:"#fbf3db")+'"/>'}
 return svg(d);
 }
 if(o.kind==="angle"){
 const ox=a>90?95:38,oy=108,r=67,t=a*Math.PI/180,x=ox+r*(b||1)*Math.cos(t),y=oy-r*(b||1)*Math.sin(t),ex=ox+29*Math.cos(t),ey=oy-29*Math.sin(t);
 return svg('<path d="M'+ox+' '+oy+' h29 A29 29 0 0 0 '+ex+' '+ey+'Z" fill="'+color+'"/>'+line(ox,oy,ox+r,oy)+line(ox,oy,x,y)+circle(ox,oy,3,ink));
 }
 if(o.kind==="dots"){let d="";const cols=Math.ceil(Math.sqrt(a)),rows=Math.ceil(a/cols),s=Math.min(22,112/cols,100/rows);for(let i=0;i<a;i++)d+=circle(90-((cols-1)*s)/2+i%cols*s,71-((rows-1)*s)/2+Math.floor(i/cols)*s,s*.35,color);return svg(d)}
 if(o.kind==="polygon"){const pts=Array.from({length:a},(_,i)=>[90+52*Math.sin(i*2*Math.PI/a),72-52*Math.cos(i*2*Math.PI/a)].join(",")).join(" ");return svg('<polygon fill="'+color+'" points="'+pts+'"/>')}
 if(o.kind==="grid"){let d="";const s=Math.min(120/a,96/b,26);for(let i=0;i<a*b;i++)d+='<rect x="'+(90-a*s/2+i%a*s)+'" y="'+(72-b*s/2+Math.floor(i/a)*s)+'" width="'+s+'" height="'+s+'" fill="'+(i<c?color:"#fcf9ed")+'"/>';return svg(d)}
 if(o.kind==="bars"){const max=Math.max(...o.values),s=Math.min(35,140/o.values.length),start=90-o.values.length*s/2;let d=line(start,117,180-start,117);o.values.forEach((n,i)=>{const h=80*n/max;d+='<rect x="'+(start+i*s+3)+'" y="'+(117-h)+'" width="'+(s-6)+'" height="'+h+'" fill="'+color+'"/>'+text(start+(i+.5)*s,111-h,n)});return svg(d)}
 if(o.kind==="numberline"){const x=18+144*(c-a)/(b-a);return svg(line(18,77,162,77)+line(18,70,18,84)+line(162,70,162,84)+circle(x,77,5,color)+text(18,105,a)+text(162,105,b)+text(x,57,c))}
 return "";
}

let groups=new Map(),visible=new Set(),version=0;
export function clearBoard(){
  freezeMarker();version++; groups=new Map();visible=new Set();
}
export function visibleObjects(objects){return objects.filter(o=>visible.has(o.id))}
export function saveBoard(title){downloadScene([...groups.values()].filter(g=>visible.has(g.id)),title)}
export function freezeBoard(){version++;freezeMarker()}
export async function renderBoard(parent,objects,selection,choose,narrationStart=Promise.resolve(),resume=false){
 const signature=JSON.stringify(objects);
 const same=parent.dataset.scene===signature&&groups.size>0;
 const pending=[];
 const next=new Map();
 for(const o of objects){
   let group=groups.get(o.id);
   const previous=group;
   if(!group||group.signature!==JSON.stringify(o)||(resume&&group.button.dataset.unfinished==="true")){
     const button=document.createElement("button");button.type="button";button.className="draw";button.dataset.objectId=o.id;
     button.innerHTML=art(o);
     const label=document.createElement("span");label.textContent=o.label;if(o.kind==="text")label.className="math-text";button.append(label);
     parent.append(button);
     group={id:o.id,object:o,button,label:o.label,native:nativeElements(button.querySelector("svg"),o.id),signature:JSON.stringify(o)};
     if(previous&&previous.button.dataset.unfinished==="false"&&o.kind==="angle"&&previous.object.kind==="angle"&&o.values[0]===previous.object.values[0]&&(o.values[1]||1)>(previous.object.values[1]||1)){
       const oldSvg=previous.button.querySelector("svg").cloneNode(true);
       oldSvg.querySelectorAll("[data-new-ink]").forEach(el=>el.removeAttribute("data-new-ink"));
       const axis=o.values[0]*Math.PI/180, origin=o.values[0]>90?95:38;
       const endpoint=scale=>[origin+67*scale*Math.cos(axis),108-67*scale*Math.sin(axis)].join(" ");
       const extension=document.createElementNS("http://www.w3.org/2000/svg","path");
       extension.setAttribute("d","M"+endpoint(previous.object.values[1]||1)+" L"+endpoint(o.values[1]||1));
       extension.setAttribute("stroke",ink);extension.setAttribute("stroke-width","1.9");extension.setAttribute("stroke-linecap","round");extension.setAttribute("fill","none");extension.setAttribute("data-new-ink","");
       oldSvg.append(extension);button.querySelector("svg").replaceWith(oldSvg);group.extension=true;
       button.dataset.renderer=previous.button.dataset.renderer||"local";
     }
     pending.push(group);button.dataset.unfinished="true";visible.delete(o.id);
   }
   group.button.classList.toggle("chosen",o.id===selection);
   group.button.setAttribute("aria-label","Ask about "+o.label);
   group.button.setAttribute("aria-pressed",String(o.id===selection));group.button.onclick=()=>choose(o.id);
   next.set(o.id,group);
 }
 if(same&&!pending.length)return;
 freezeBoard();const token=version;
 parent.dataset.scene=signature;
 parent.replaceChildren(...[...next.values()].map(g=>g.button));groups=next;
 for(const group of pending){if(group.extension){visible.add(group.id);group.button.querySelector("[data-new-ink]").style.visibility="hidden"}else group.button.style.visibility="hidden"}
 await Promise.all(pending.map(async g=>{
   if(!g.native.length||g.extension)return;
   const svg=await sdkPicture(withBounds(g.native,g.id));
   if(version!==token)return;
   if(!svg){localSketch(g.button.querySelector("svg"));g.button.dataset.renderer="local";return}
   g.button.dataset.renderer="excalidraw";
   svg.setAttribute("preserveAspectRatio","xMidYMid meet");svg.setAttribute("aria-hidden","true");
   g.button.querySelector("svg")?.replaceWith(svg);
 }));
 await narrationStart;
 if(token===version)traceBoard(parent,pending.map(g=>g.button),id=>visible.add(id));
}
