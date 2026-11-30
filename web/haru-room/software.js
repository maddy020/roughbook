// Software rendering of the same Cubism meshes on devices without WebGL.
async function softwareHaru(canvas) {
 const file=p=>fetch('haru/'+p).then(r=>{if(!r.ok)throw Error('Missing Haru asset');return r});
 const config=(await (await file('Haru.model3.json')).json()).FileReferences;
 const texture=async path=>{
  const img=await createImageBitmap(await (await file(path)).blob());
  const c=document.createElement('canvas');c.width=img.width;c.height=img.height;
  const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(img,0,0);
  return {w:c.width,h:c.height,p:g.getImageData(0,0,c.width,c.height).data};
 };
 const [bytes,textures,motions]=await Promise.all([
  file(config.Moc).then(r=>r.arrayBuffer()),Promise.all(config.Textures.map(texture)),
  Promise.all(Object.entries(config.Motions).map(async ([group,entries])=>[group,await Promise.all(entries.map(async entry=>(await file(entry.File)).json()))]))
 ]);
 const moc=Live2DCubismCore.Moc.fromArrayBuffer(bytes);
 const rig=Live2DCubismCore.Model.fromMoc(moc),d=rig.drawables,p=rig.parameters,parts=rig.parts;
 const ctx=canvas.getContext('2d'), names=Object.fromEntries(motions);
 const param=new Map(p.ids.map((id,i)=>[id,i])),part=new Map(parts.ids.map((id,i)=>[id,i]));
 function segments(a){
  const out=[];let i=2,t=a[0],v=a[1];
  while(i<a.length){const kind=a[i++],v0=v,t0=t;
   if(kind===1){const x1=a[i++],y1=a[i++],x2=a[i++],y2=a[i++];t=a[i++];v=a[i++];out.push({kind,t0,v0,x1,y1,x2,y2,t,v});}
   else{t=a[i++];v=a[i++];out.push({kind,t0,v0,t,v});}
  }return out;
 }
 function at(c,t){
  const s=c.find(v=>t<=v.t)||c[c.length-1];if(!s)return 0;
  const f=Math.max(0,Math.min(1,(t-s.t0)/(s.t-s.t0||1))),b=1-f;
  return s.kind===1?b*b*b*s.v0+3*b*b*f*s.y1+3*b*f*f*s.y2+f*f*f*s.v:s.kind===2?s.v0:s.kind===3?s.v:s.v0+(s.v-s.v0)*f;
 }
 for(const list of Object.values(names))for(const clip of list){
  clip.tracks=clip.Curves.filter(c=>c.Target==='PartOpacity'||c.Target==='Parameter').map(c=>({part:c.Target==='PartOpacity',i:(c.Target==='PartOpacity'?part:param).get(c.Id),s:segments(c.Segments)})).filter(c=>c.i!==undefined&&c.s.length);
 }
 let clip=names.Idle[0],beg=performance.now(),prev=beg,group='Idle',from=null,mixSince=0;
 const start=(g,i)=>{from=[p.values.slice(),parts.opacities.slice()];clip=names[g][i];group=g;beg=mixSince=performance.now();};
 function cv(id,value,blend=1){let i=param.get(id);if(i!==undefined)p.values[i]+=(value-p.values[i])*blend;}
 const parameterDefaults=p.defaultValues.slice();
 function update(now,dt){
  let time=(now-beg)/1000;
  if(group!=='Idle'&&time>clip.Meta.Duration){start('Idle',0);time=0;}
  time%=clip.Meta.Duration;p.values.set(parameterDefaults);parts.opacities.fill(1);
  for(const t of clip.tracks)(t.part?parts.opacities:p.values)[t.i]=at(t.s,time);
  if(from){let f=Math.min(1,(now-mixSince)/410);f=f*f*(3-2*f);
   for(const [i,a] of [p.values,parts.opacities].entries())for(let j=0;j<a.length;j++)a[j]=from[i][j]+f*(a[j]-from[i][j]);
   if(f>=1)from=null;
  }
  const target=phase==='speaking'&&['hint','count','open'].includes(active)?1:0;
  gaze+=(target-gaze)*(1-Math.exp(-dt*7));cv('ParamEyeBallX',gaze*.85,.9);cv('ParamAngleX',gaze*19,phase==='listening'?.8:.46);
  const blink=Math.max(0,1-Math.abs((now/1000%4.6)-3.6)/.105);
  if(blink>0){cv('ParamEyeLOpen',0,blink);cv('ParamEyeROpen',0,blink);}
  const loudness=haruVolume();
  mouth+=(loudness-mouth)*(1-Math.exp(-dt*(loudness>mouth?24:13)));cv('ParamMouthOpenY',mouth);rig.update();
 }
 let gaze=0;update(prev,0);
 let minx=Infinity,miny=Infinity,maxx=-Infinity,maxy=-Infinity;
 for(let i=0;i<d.count;i++)if(d.opacities[i]>.05){let v=d.vertexPositions[i];for(let k=0;k<v.length;k+=2){minx=Math.min(minx,v[k]);maxx=Math.max(maxx,v[k]);miny=Math.min(miny,v[k+1]);maxy=Math.max(maxy,v[k+1]);}}
 const ids=Array.from({length:d.count},(_,i)=>i);
 let img,uv=d.vertexUvs,xy=d.vertexPositions,indices=d.indices;
 function render(){
  const bounds=canvas.parentNode.getBoundingClientRect(),h=Math.round(Math.min(470,bounds.height)),w=Math.round(h*bounds.width/bounds.height);
  if(!img||w!==img.width||h!==img.height){canvas.width=w;canvas.height=h;img=ctx.createImageData(w,h);}
  const out=img.data;out.fill(0);const scale=Math.min(w*.89/(maxx-minx),h*.965/(maxy-miny)),cx=w*.52-(maxx+minx)*scale*.5,cy=h*.99+miny*scale;
  const maskCache=new Map();
  function draw(id,maskTarget=null,clipMask=null){
   const v=xy[id],u=uv[id],t=textures[d.textureIndices[id]],ind=indices[id],opacity=d.opacities[id];if(opacity<=.005&&!maskTarget)return;
   for(let i=0;i<ind.length;i+=3){
    const a=ind[i]*2,b=ind[i+1]*2,c=ind[i+2]*2;
    const ax=cx+v[a]*scale,ay=cy-v[a+1]*scale, bx=cx+v[b]*scale,by=cy-v[b+1]*scale, cx1=cx+v[c]*scale,cy1=cy-v[c+1]*scale;
    const dx1=bx-ax,dy1=by-ay,dx2=cx1-ax,dy2=cy1-ay,det=dx1*dy2-dy1*dx2;if(Math.abs(det)<.001)continue;
    const left=Math.max(0,Math.ceil(Math.min(ax,bx,cx1)-.5)),right=Math.min(w-1,Math.floor(Math.max(ax,bx,cx1)-.5)),top=Math.max(0,Math.ceil(Math.min(ay,by,cy1)-.5)),bottom=Math.min(h-1,Math.floor(Math.max(ay,by,cy1)-.5));
    for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){
     const xx=x+.5-ax,yy=y+.5-ay,f=(xx*dy2-yy*dx2)/det,g=(dx1*yy-dy1*xx)/det;if(f<0||g<0||f+g>1)continue;
     const mx=u[a]+f*(u[b]-u[a])+g*(u[c]-u[a]),my=u[a+1]+f*(u[b+1]-u[a+1])+g*(u[c+1]-u[a+1]);
     const ti=(Math.min(t.w-1,Math.max(0,Math.floor(mx*t.w)))+Math.min(t.h-1,Math.max(0,Math.floor((1-my)*t.h)))*t.w)*4,px=y*w+x;
     let alpha=t.p[ti+3]/255;if(!alpha)continue;if(maskTarget){maskTarget[px]=Math.max(maskTarget[px],Math.round(alpha*255));continue;}
     alpha*=opacity;if(clipMask)alpha*=clipMask[px]/255;if(alpha<.002)continue;
     const o=px*4,old=(out[o+3]/255)*(1-alpha),sum=alpha+old;
     for(let j=0;j<3;j++)out[o+j]=(t.p[ti+j]*alpha+out[o+j]*old)/sum;out[o+3]=255*sum;
    }
   }
  }
  ids.sort((a,b)=>d.renderOrders[a]-d.renderOrders[b]);
  for(const id of ids){if(d.opacities[id]<.005)continue;let mask=null;
   if(d.maskCounts[id]){let set=d.masks[id],key=set.join(',');if(!maskCache.has(key)){mask=new Uint8Array(w*h);for(const mi of set)draw(mi,mask);maskCache.set(key,mask);}mask=maskCache.get(key);}
   draw(id,null,mask);
  }
  ctx.putImageData(img,0,0);
 }
 function loop(now){if(!document.hidden&&now-prev>=31){update(now,Math.min(.09,(now-prev)/1000));render();prev=now;}requestAnimationFrame(loop);}
 render();requestAnimationFrame(loop);
 return {motion:(group,i)=>{start(group,i);return Promise.resolve();}};
}
