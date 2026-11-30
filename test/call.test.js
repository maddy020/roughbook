import test from "node:test";
import assert from "node:assert/strict";
import {serverSource} from "../scripts/server-source.mjs";
import {hearCue} from "../web/call-cues.js";
import {LiveScribe} from "../web/live-audio.js";
import {VoiceRoom} from "../web/voice.js";
import {roster} from "../web/cast.js";

const code=await serverSource();
const app=(await import("data:text/javascript;base64,"+Buffer.from("const assets={};\n"+code).toString("base64"))).default;
const call=(path,payload,headers={})=>app.fetch(new Request("https://math.example/api/"+path,{method:"POST",headers:{"content-type":"application/json",...headers},body:payload?JSON.stringify(payload):undefined}));
const model={"x-mistral-key":"fixture-m"};
const opening={heading:"Do barabar rotis",say:"Do barabar rotis dekho. Chaar tukdon wali roti se ek tukda lo. Aath wali se ek lo. Kaunsa bada hai?",voice:"दो बराबर रोटियाँ देखो। चार टुकड़ों वाली रोटी से एक टुकड़ा लो। आठ वाली से एक लो। कौन सा बड़ा है?",objects:[{id:"quarter",kind:"fraction",label:"Ek chauthai",values:[1,4,1],color:"orange"},{id:"eighth",kind:"fraction",label:"Ek aathvaan",values:[1,8,1],color:"teal"}]};
const simpler={heading:"Ek tukda kaato",say:"Ek tukda lo. Ab usi ko beech se kaato. Tumhare haath wala tukda bada hua ya chhota?",voice:"एक टुकड़ा लो। अब उसी को बीच से काटो। तुम्हारे हाथ वाला टुकड़ा बड़ा हुआ या छोटा?",objects:[{id:"before",kind:"grid",label:"Pehle",values:[2,1,2],color:"orange"},{id:"after",kind:"grid",label:"Kaatne ke baad",values:[2,1,1],color:"teal"}]};
const completion=data=>Response.json({choices:[{message:{content:JSON.stringify(data)}}]});
test("a short call can change representation on a confused interruption without waiting for a full lesson",async t=>{
 const contexts=[];
 t.mock.method(globalThis,"fetch",async(url,options)=>{
  assert.equal(url,"https://api.mistral.ai/v1/chat/completions");const p=JSON.parse(options.body);
  assert.equal(p.response_format.type,"json_schema");assert.equal(p.max_tokens,2048);const ctx=JSON.parse(p.messages[1].content);contexts.push(ctx);
  return completion(ctx.cues.move==="simplify"?simpler:opening);
 });
 const first=await call("lesson",{call:true,mode:"start",character:"doraemon",message:"Why is a quarter bigger than an eighth?"},model);
 assert.equal(first.status,200);assert.deepEqual(await first.json(),opening);
 const next=await call("lesson",{call:true,mode:"ask",message:"Samajh nahi aaya. Dheere bolo.",character:"doraemon",board:opening,selected:"quarter",history:[{role:"tutor",text:opening.say}],cues:{...hearCue("Samajh nahi aaya. Dheere bolo."),interrupted:true}},model);
 assert.deepEqual(await next.json(),simpler);assert.equal(contexts.length,2);
 assert.equal(contexts[1].cues.pace,"slower");assert.equal(contexts[1].cues.interrupted,true);assert.equal(contexts[1].selectedObjectId,"quarter");assert.equal(contexts[1].visibleBoard.objects.length,2);assert.equal(contexts[1].recentTurns[0].text,opening.say);
});
test("a multi-operation call gets a separate maths check and erroneous board arithmetic is rejected",async t=>{
 let count=0;
 const spy=t.mock.method(globalThis,"fetch",async()=>completion(++count===1?opening:{pass:true}));
 const res=await call("lesson",{call:true,mode:"start",message:"12+3-4?"},model);
 assert.equal(res.status,200);assert.ok(res.headers.get("x-review-model"));assert.equal(count,2);
 spy.mock.mockImplementation(async()=>completion({...opening,objects:[{id:"wrong",kind:"text",values:[],color:"blue",label:"3 + 4 = 6"}]}));
 assert.equal((await call("lesson",{call:true,mode:"start",message:"3+4?"},model)).status,502);
});
test("pacing and language survive follow-ups; confusion and hints are distinct",()=>{
 const a=hearCue("हिंदी में धीरे बोलो");assert.equal(a.language,"hindi");assert.equal(a.pace,"slower");
 const b=hearCue("समझ नहीं आया",a);assert.equal(b.clarifications,1);
 assert.equal(hearCue("still confused",b).clarifications,2);
 const c=hearCue("hint please",b);assert.equal(c.language,"hindi");assert.equal(c.move,"hint");assert.equal(c.clarifications,0);
 assert.equal(hearCue("in English",c).language,"english");
});
test("call presets use distinct voices for every buddy, honour a custom voice, and request Hindi streaming speech",async t=>{
 const ids=new Set();const room=new VoiceRoom({});room.voices=[{id:"z",name:"English narrator"},{id:"a",name:"Hindi friend",traits:"playful Indian"}];
 for(const c of Object.keys(roster)){room.character=c;ids.add(room.selectedVoice())}
 assert.equal(ids.size,Object.keys(roster).length);room.character="doraemon";assert.equal(room.backupVoice(),"a");
 room.voiceId="custom123";assert.equal(room.selectedVoice(),"custom123");
 t.mock.method(globalThis,"fetch",async(url,o)=>{
  assert.equal(url,"https://api.elevenlabs.io/v1/text-to-speech/custom123/stream");const p=JSON.parse(o.body);
  assert.equal(p.language_code,"hi");assert.equal(p.model_id,"eleven_flash_v2_5");assert.ok(p.voice_settings.speed<1);assert.equal(o.headers["xi-api-key"],"fixture-e");
  return new Response("bytes",{headers:{"content-type":"audio/mpeg"}});
 });
 assert.equal((await call("voice/speak",{call:true,character:"doraemon",voice:room.selectedVoice(),text:"एक रोटी",pace:"slower"},{"x-voice-key":"fixture-e"})).status,200);
});
test("only a short-lived Scribe credential reaches the call; closed sessions ignore late transcripts",async t=>{
 const setup=t.mock.method(globalThis,"fetch",async(url,o)=>{
  assert.equal(url,"https://api.elevenlabs.io/v1/single-use-token/realtime_scribe");assert.deepEqual(o.headers,{"xi-api-key":"fixture-e"});
  return Response.json({token:"single-use"});
 });
 const res=await call("voice/live-token",null,{"x-voice-key":"fixture-e","x-mistral-key":"m"});assert.deepEqual(await res.json(),{token:"single-use"});
 setup.mock.mockImplementation(async()=>Response.json({token:"single-use"}));
 let ws;const old=globalThis.WebSocket;
 globalThis.WebSocket=class {constructor(url){this.url=url;this.readyState=1;ws=this}send(s){this.data=JSON.parse(s)}close(){this.readyState=3}};
 try{
  const live=[],done=[];const s=new LiveScribe({},v=>live.push(v),v=>done.push(v));await s.open(48000);
  assert.match(ws.url,/token=single-use/);assert.doesNotMatch(ws.url,/fixture-e/);
  const event=(message_type,text)=>ws.onmessage({data:JSON.stringify({message_type,text})});
  event("session_started");assert.equal(s.send(new Float32Array([0,.5]),true),true);assert.equal(ws.data.commit,true);assert.equal(ws.data.sample_rate,48000);
  event("partial_transcript","आ");event("committed_transcript","आठ");s.close();event("committed_transcript","late");
  assert.deepEqual(live,["आ"]);assert.deepEqual(done,["आठ"]);
 }finally{globalThis.WebSocket=old}
});

const dotsPrompt={mode:"start",call:true,character:"doraemon",message:"Show why 2 + 3 = 5 using two groups of dots."};
const dots={heading:"Do aur teen",say:"Do bindu idhar aur teen udhar. Ab milkar gino: ek, do, teen, chaar, paanch!",voice:"दो बिंदु इधर और तीन उधर। अब मिलकर गिनो: एक, दो, तीन, चार, पाँच!",objects:[
 {id:"left",kind:"dots",label:"Do",values:[2],color:"teal"},
 {id:"right",kind:"dots",label:"Teen",values:[3],color:"orange"}
],review:false};

test("the live settings question recovers a truncated completion using a larger budget and an explicit repair",async t=>{
 const calls=[];
 t.mock.method(globalThis,"fetch",async(url,opts)=>{
  const p=JSON.parse(opts.body);calls.push(p);
  assert.equal(url,"https://api.mistral.ai/v1/chat/completions");
  assert.equal(p.response_format.json_schema.schema.properties.objects.items.properties.values.items.type,"number");
  assert.equal(JSON.parse(p.messages[1].content).message,dotsPrompt.message);
  if(calls.length===1)return Response.json({choices:[{finish_reason:"length",message:{content:[{type:"thinking",thinking:"private budget"},{type:"text",text:'{"heading":"Do'}]}}]});
  return Response.json({choices:[{finish_reason:"stop",message:{content:[{type:"thinking",thinking:"remove this"},{type:"text",text:JSON.stringify(dots)}]}}]});
 });
 const res=await call("lesson",dotsPrompt,model),reply=await res.json();
 assert.equal(res.status,200);assert.deepEqual(reply.objects.map(o=>o.values),[[2],[3]]);
 assert.equal(calls.length,2);assert.ok(calls[1].max_tokens>calls[0].max_tokens);
 assert.match(calls[1].messages[0].content,/previous attempt.*complete compact JSON/s);
 assert.doesNotMatch(JSON.stringify(reply),/private budget|remove this/);
});
test("a provider without schema support gets JSON mode, preserving drawable counts and a valid third object",async t=>{
 const formats=[];
 t.mock.method(globalThis,"fetch",async(url,opts)=>{
  const p=JSON.parse(opts.body);formats.push(p.response_format.type);
  if(formats.length===1)return new Response("",{status:422});
  return completion({step:{...dots,objects:[{kind:"dots",label:"Do",count:2},{kind:"dots",label:"Teen",count:3},{kind:"text",label:"2 + 3 = 5"}]}});
 });
 const res=await call("lesson",dotsPrompt,model);assert.equal(res.status,200);
 assert.deepEqual(formats,["json_schema","json_object"]);
 assert.deepEqual((await res.json()).objects.map(o=>o.values),[[2],[3],[]]);
});
test("invalid turns produce specific diagnostics without leaking model content or passing as a successful live test",async t=>{
 let payload;const calls=[];
 t.mock.method(globalThis,"fetch",async(_,opts)=>{calls.push(JSON.parse(opts.body));return Response.json(payload)});
 const response=content=>({choices:[{message:{content}}]});
 for(const [upstream,code] of [
  [response([{type:"thinking",thinking:"private-text"}]),"turn_empty"],
  [response("private-text"),"turn_json"],
  [response(JSON.stringify({...dots,voice:""})),"turn_speech"],
  [response(JSON.stringify({...dots,objects:[{id:"dots",kind:"dots",label:"private-text",color:"teal",values:[-2]}]})),"turn_drawing"],
  [response(JSON.stringify({...dots,objects:[{id:"sum",kind:"text",label:"2 + 3 = 6",values:[],color:"blue"}]})),"turn_equation"]
 ]){
  payload=upstream;calls.length=0;
  const res=await call("lesson",dotsPrompt,model);const data=await res.json();
  assert.equal(res.status,502);assert.equal(data.code,code);assert.equal(data.stage,"draft");assert.equal(data.model,"deepseek-v4-1-flash-1017");
  assert.equal(calls.length,2);assert.notEqual(calls[0].messages[0].content,calls[1].messages[0].content);assert.doesNotMatch(JSON.stringify(data),/private-text/);
 }
});
