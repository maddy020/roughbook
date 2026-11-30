// Native Excalidraw scene data is also the editable download when the SDK is offline.
const NS="http://www.w3.org/2000/svg";
const tags=new Set(["svg","g","path","line","polyline","polygon","circle","ellipse","rect","text","tspan"]);
const attrs=new Set(["viewBox","d","x","y","cx","cy","r","rx","ry","x1","y1","x2","y2","points","width","height","transform","stroke","stroke-width","stroke-linecap","stroke-linejoin","fill","fill-rule","opacity","fill-opacity","stroke-opacity","font-size","text-anchor","dominant-baseline","direction"]);
let ticket=0,ready=false,frame;
const pending=new Map();
export function bootSceneEngine(){
  frame=document.createElement("iframe");
  frame.title="Excalidraw renderer";
  frame.hidden=true;
  frame.setAttribute("sandbox","allow-scripts");
  window.addEventListener("message", e=>{
    if(e.source!==frame.contentWindow)return;
    if(e.data?.type==="board-engine-ready"){ready=true;return}
    const task=pending.get(e.data?.ticket);
    if(!task)return;
    pending.delete(e.data.ticket);
    clearTimeout(task.timeout);
    if(e.data.type!=="scene-svg"||typeof e.data.svg!=="string"||e.data.svg.length>2e6){task.done(null);return}
    const source=new DOMParser().parseFromString(e.data.svg,"image/svg+xml").documentElement;
    task.done(source.localName==="svg"?clean(source):null);
  });
  frame.src="/engine.html";
  document.body.append(frame);
}
function clean(node){
  if(!tags.has(node.localName))return null;
  const output=document.createElementNS(NS,node.localName);
  for(const a of node.attributes){
    if(attrs.has(a.name)&&!/(?:url\s*\(|javascript:|[<>])/i.test(a.value))output.setAttribute(a.name,a.value);
  }
  for(const child of node.childNodes){
    if(child.nodeType===3){output.append(document.createTextNode(child.textContent));continue}
    if(child.nodeType===1){const safe=clean(child);if(safe)output.append(safe)}
  }
  return output;
}
export function sdkPicture(elements){
  if(!ready)return Promise.resolve(null);
  return new Promise(resolve=>{
    const id=++ticket;
    const timeout=setTimeout(()=>{pending.delete(id);resolve(null)},650);
    pending.set(id,{done:resolve,timeout});
    frame.contentWindow.postMessage({type:"draw-scene",elements,ticket:id},"*");
  });
}
function seed(id){let h=19;for(const c of id)h=(Math.imul(h,31)+c.codePointAt(0))>>>0;return h%2000000000+1}
function base(id,type,x,y,width,height){
  return {id,type,x,y,width,height,angle:0,strokeColor:"#34392d",backgroundColor:"transparent",fillStyle:"hachure",strokeWidth:1.6,strokeStyle:"solid",roughness:.7,opacity:100,groupIds:[],frameId:null,roundness:null,seed:seed(id),version:1,versionNonce:seed(id+"v"),isDeleted:false,boundElements:null,updated:1,link:null,locked:false};
}
function writing(id,value,x,y,size=15){
 return {...base(id,"text",x,y,Math.max(12,[...value].length*size*.59),size*1.25),text:value,originalText:value,fontSize:size,fontFamily:1,textAlign:"left",verticalAlign:"top",containerId:null,autoResize:true,lineHeight:1.25,baseline:size};
}
export function nativeElements(svg,group){
  if(!svg)return [];
  const elements=[];
  for(const shape of svg.querySelectorAll("path,circle,ellipse,rect,polygon,line,text")){
    const id=group+"-"+elements.length;
    if(shape.localName==="text"){
      const label=shape.textContent;
      const b=shape.getBBox();
      elements.push(writing(id,label,b.x,b.y,14));continue;
    }
    const b=shape.getBBox(), name=shape.localName;
    let el;
    if(["ellipse","circle","rect"].includes(name)){
      el=base(id,name==="rect"?"rectangle":"ellipse",b.x,b.y,b.width,b.height);
    }else{
      const length=shape.getTotalLength();if(!(length>0))continue;
      const count=Math.max(1,Math.ceil(length/3)),pts=[];
      const origin=shape.getPointAtLength(0);
      for(let i=0;i<=count;i++){const p=shape.getPointAtLength(length*i/count);pts.push([p.x-origin.x,p.y-origin.y])}
      el={...base(id,"line",origin.x,origin.y,b.width,b.height),points:pts,lastCommittedPoint:null,startBinding:null,endBinding:null,startArrowhead:null,endArrowhead:null};
    }
    const fill=shape.getAttribute("fill");
    if(fill&&fill!=="none"){el.backgroundColor=fill;el.fillStyle=["#fbf3db","#fcf9ed"].includes(fill)?"solid":"hachure"}
    el.groupIds=[group];elements.push(el);
  }
  return elements;
}
export function withBounds(elements,id){
  return [{...base(id+"-bounds","rectangle",0,0,180,147),strokeColor:"transparent",opacity:0,strokeWidth:0},...elements];
}
export function downloadScene(groups,title){
  const elements=[];
  groups.forEach(({native,label},i)=>{
    const offset=i*212;
    for(const el of native)elements.push({...el,x:el.x+offset});
    const labelEl=writing("caption-"+i,label,offset+(native.length?12:0),native.length?157:65,native.length?16:24);
    elements.push(labelEl);
  });
  const json=JSON.stringify({type:"excalidraw",version:2,source:"Roughbook",elements,appState:{viewBackgroundColor:"#fffef8",gridSize:null},files:{}});
  const url=URL.createObjectURL(new Blob([json],{type:"application/json"}));
  const a=document.createElement("a");a.href=url;a.download=(title||"maths-board").replace(/[^\p{L}\p{N}\s-]/gu,"").slice(0,60)+".excalidraw";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}

export function localSketch(svg){
 if(!svg)return;
 for(const [index,shape] of [...svg.querySelectorAll("path,circle,ellipse,rect,line,polygon")].entries()){
  const length=shape.getTotalLength();
  if(length<4)continue;
  const count=Math.max(3,Math.ceil(length/3)),points=[];
  for(let i=0;i<=count;i++){
   const pos=shape.getPointAtLength(length*i/count);
   const wave=Math.sin(Math.PI*i/count);
   const x=pos.x+wave*.52*Math.sin(i*.35+index*1.3);
   const y=pos.y+wave*.45*Math.sin(i*.28+index*.7);
   points.push((i?"L":"M")+x.toFixed(2)+" "+y.toFixed(2));
  }
  const path=document.createElementNS(NS,"path");
  for(const key of ["stroke","stroke-width","fill","opacity"])if(shape.hasAttribute(key))path.setAttribute(key,shape.getAttribute(key));
  path.setAttribute("d",points.join(" "));shape.replaceWith(path);
 }
}
