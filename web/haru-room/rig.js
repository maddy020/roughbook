async function loadHaru() {
 const host=document.getElementById('actor');
 let canvas=document.getElementById('model');
 if(window.PIXI && PIXI.utils.isWebGLSupported()){
  try {
  const app=new PIXI.Application({view:canvas,width:host.clientWidth,height:host.clientHeight,backgroundAlpha:0,antialias:true,autoDensity:true,resolution:Math.min(devicePixelRatio,2)});
  const model=await PIXI.live2d.Live2DModel.from('haru/Haru.model3.json',{autoInteract:false});
  app.stage.addChild(model);const bounds=model.getLocalBounds();model.anchor.set(.5,1);
  function size(){const w=host.clientWidth,h=host.clientHeight;app.renderer.resize(w,h);model.scale.set(Math.min(h*.99/bounds.height,w*1.18/bounds.width));model.position.set(w*.52,h*.995);}
  new ResizeObserver(size).observe(host);size();
  let gaze=0,lastTime=performance.now();
  model.internalModel.on('beforeModelUpdate',()=>{
   const now=performance.now(),dt=Math.min(.07,(now-lastTime)/1000);lastTime=now;
   const boardFacing=phase==='speaking'&&['count','hint','open'].includes(active);
   gaze+=((boardFacing?1:0)-gaze)*(1-Math.exp(-dt*6));
   const volume=haruVolume();
   mouth+=(volume-mouth)*(1-Math.exp(-dt*(volume>mouth?22:13)));
   const core=model.internalModel.coreModel;
   core.setParameterValueById('ParamMouthOpenY',mouth);
   core.setParameterValueById('ParamEyeBallX',.8*gaze,.85);
   core.setParameterValueById('ParamAngleX',19*gaze,phase==='listening'?.85:.46);
  });
   return model;
  } catch {
   // A restricted graphics driver can fail after acquiring the WebGL context.
   const replacement=canvas.cloneNode(false);canvas.replaceWith(replacement);canvas=replacement;
  }
 }
 return softwareHaru(canvas);
}
