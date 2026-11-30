class VoiceFrames extends AudioWorkletProcessor {
 constructor(){super();this.buffer=new Float32Array(2048);this.at=0}
 process(inputs,outputs){
  const channel=inputs[0]?.[0];
  if(channel)for(const value of channel){
    this.buffer[this.at++]=value;
    if(this.at===this.buffer.length){this.port.postMessage(this.buffer,[this.buffer.buffer]);this.buffer=new Float32Array(2048);this.at=0}
  }
  for(const channel of outputs[0]||[])channel.fill(0);
  return true;
 }
}
registerProcessor("voice-frames",VoiceFrames);
