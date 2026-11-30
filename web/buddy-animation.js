// Facial landmarks are measured against each uncropped portrait.
const faces={doraemon:[.57,.219,.453,.30],goku:[.555,.291,.35,.089],kiteretsu:[.533,.441,.632,.199],tara:[.506,.354,.445,.14]};
export function buddyAnimator(canvas,img){
 let animation=0,power=0,phase="joining",generation=0;
 function stop(){generation++;cancelAnimationFrame(animation);canvas.hidden=true;img.style.visibility="";power=0}
 async function start(id){
  stop();const ticket=generation;phase="joining";
  if(matchMedia("(prefers-reduced-motion: reduce)").matches)return;
  try{
   await img.decode();if(ticket!==generation)return;
   const ctx=canvas.getContext("2d",{willReadFrequently:true});if(!ctx)return;
   const width=canvas.width=Math.min(340,img.naturalWidth);
   const height=canvas.height=Math.round(width*img.naturalHeight/img.naturalWidth);
   ctx.drawImage(img,0,0,width,height);
   const art=ctx.getImageData(0,0,width,height).data;
   const [faceX,eyesY,mouthY,faceWidth]=faces[id]||faces.tara;
   const left=Math.max(0,Math.floor((faceX-faceWidth*1.3)*width));
   const top=Math.max(0,Math.floor((eyesY-.125)*height));
   const right=Math.min(width,Math.ceil((faceX+faceWidth*1.3)*width));
   const bottom=Math.min(height,Math.ceil((mouthY+.125)*height));
   const w=right-left,h=bottom-top;
   const region=ctx.createImageData(w,h),eyeWeight=new Float32Array(w*h),mouthWeight=new Float32Array(w*h);
   for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const dx=((left+x)/width-faceX)/faceWidth;
    const dy=(top+y)/height-eyesY,dm=(top+y)/height-mouthY;
    eyeWeight[y*w+x]=height*dy*2.4*Math.exp(-2*(dx*dx+(dy/.067)**2));
    mouthWeight[y*w+x]=-height*(dm+.013)*.75*Math.exp(-1.8*(dx*dx+(dm/.065)**2));
   }
   let last=0,previousBlink=-1,previousJaw=-1;
   const begun=performance.now();
   function frame(now){
    if(ticket!==generation)return;
    if(now-last>=40&&!document.hidden){
     last=now;const t=(now-begun)/1000;
     const blink=Math.max(0,1-Math.abs(t%4.7-2.7)/.13);
     const jaw=phase==="speaking"?Math.max(power,(.5+.5*Math.sin(t*16))*.50):0;
     if(blink!==previousBlink||Math.abs(jaw-previousJaw)>.008){
      // Sample only the face. Interpolation preserves fine ink lines on small mouths.
      for(let y=0;y<h;y++)for(let x=0;x<w;x++){
       const i=y*w+x,sy=Math.max(0,Math.min(height-1.001,top+y+blink*eyeWeight[i]+jaw*mouthWeight[i]));
       const row=Math.floor(sy),fraction=sy-row,source=(row*width+left+x)*4;
       for(let channel=0;channel<4;channel++){
        const a=art[source+channel];region.data[i*4+channel]=a+(art[source+width*4+channel]-a)*fraction;
       }
      }
      ctx.putImageData(region,left,top);previousBlink=blink;previousJaw=jaw;
     }
    }
    animation=requestAnimationFrame(frame);
   }
   canvas.hidden=false;img.style.visibility="hidden";frame(begun);
  }catch{if(ticket===generation)stop()}
 }
 return {start,stop,phase:value=>{phase=value},level:value=>{power=value}};
}
