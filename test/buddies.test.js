import test from "node:test";
import assert from "node:assert/strict";
import {challenges,challengeLesson,challengeAnswer} from "../web/challenges.js";
import {roster} from "../web/cast.js";
import {serverSource} from "../scripts/server-source.mjs";
import {samples} from "../web/samples.js";

const source=await serverSource();
const {default:app}=await import("data:text/javascript;base64,"+Buffer.from("const assets={};\n"+source).toString("base64"));
function call(path,body,headers){
 if(body&&!(body instanceof FormData)){body=JSON.stringify(body);headers={...headers,"content-type":"application/json"}}
 return app.fetch(new Request("https://math.example/api/"+path,{method:"POST",headers,body}));
}
const keys={"x-tutor-key":"test-d","x-router-key":"test-r","x-voice-key":"test-e"};
const completion=v=>Response.json({choices:[{message:{content:JSON.stringify(v)}}]});
test("each buddy has two solvable turns with individual clues and a redrawn answer",()=>{
 assert.deepEqual(Object.keys(challenges),Object.keys(roster));
 for(const [id,challenge] of Object.entries(challenges)){
  assert.equal(challengeLesson(id).steps.length,2);
  for(const turn of challenge.turns){
   assert.deepEqual(turn.choices.map(c=>challengeAnswer(turn,c)),[0,1,2]);assert.ok(turn.after.length);
   assert.equal(turn.wrong[turn.answer],"");assert.ok(turn.wrong.every((s,i)=>i===turn.answer||s.length>10));
   assert.equal(challengeAnswer(turn,"mujhe nahi pata"),-1);
  }
 }
 assert.equal(challengeAnswer(challenges.goku.turns[0],"छह laps"),2);
 assert.equal(challengeAnswer(challenges.kiteretsu.turns[1],"९० डिग्री"),1);
 assert.equal(challengeAnswer(challenges.tara.turns[0],"0.05 rupees"),0);
});
test("uses direct draft and independent reviewer and only returns the corrected drawing",async t=>{
 let calls=0;t.mock.method(globalThis,"fetch",async(url,o)=>{
  calls++;const p=JSON.parse(o.body);
  if(calls===1){assert.equal(url,"https://api.deepseek.com/chat/completions");assert.equal(o.headers.Authorization,"Bearer test-d");return completion(samples.angle)}
  assert.equal(o.headers.Authorization,"Bearer test-r");assert.equal(p.model,"anthropic/claude-sonnet-4.6");
  assert.deepEqual(JSON.parse(p.messages[1].content).draft,samples.angle);
  return completion({verdict:"correct",lesson:samples.fraction});
 });
 const res=await call("lesson",{mode:"ask",character:"doraemon",message:"Ek chhota hint?"},keys);
 assert.equal(res.headers.get("x-review-model"),"anthropic/claude-sonnet-4.6");assert.deepEqual(await res.json(),samples.fraction);assert.equal(calls,2);
});
test("moves a rate-limited draft to the configured backup without exposing secrets to the other provider",async t=>{
 const ids=[];t.mock.method(globalThis,"fetch",async(url,o)=>{
  const p=JSON.parse(o.body);ids.push(p.model);assert.ok(!JSON.stringify(p).includes("test-d"));
  if(url.includes("api.deepseek.com"))return new Response("",{status:429});
  assert.equal(o.headers.Authorization,"Bearer test-r");return completion(p.model.includes("sonnet")?{verdict:"pass"}:samples.angle);
 });
 const res=await call("lesson",{mode:"start",message:"Explain angles"},keys);assert.equal(res.status,200);assert.deepEqual(ids,["deepseek-v4-pro","deepseek/deepseek-v4-pro-0813","anthropic/claude-sonnet-4.6"]);
});
test("rejects the draft if the reviewer fails or returns an invalid correction",async t=>{
 let calls=0;t.mock.method(globalThis,"fetch",async()=>completion(++calls===1?samples.angle:{verdict:"correct",lesson:{steps:[]}}));
 const res=await call("lesson",{mode:"start",message:"Explain angles"},{"x-tutor-key":"fake"});assert.equal(res.status,502);assert.equal((await res.json()).steps,undefined);assert.equal(calls,3);
});
test("verifies multiple service keys at their respective origins and discovers available voices",async t=>{
 t.mock.method(globalThis,"fetch",async(url,o)=>{
  if(url.includes("elevenlabs.io")){assert.deepEqual(o.headers,{"xi-api-key":"test-e"});return Response.json({voices:[{voice_id:"voice-one",name:"Studio"}]})}
  if(url.includes("api.deepseek.com")){assert.equal(o.headers.Authorization,"Bearer test-d");return Response.json({data:[]})}
  assert.equal(o.headers.Authorization,"Bearer test-r");return Response.json({data:{limit_remaining:10}});
 });
 const res=await call("connect",undefined,keys);assert.deepEqual(await res.json(),{connected:true,voices:[{id:"voice-one",name:"Studio"}]});
});
test("recovers ElevenLabs audio and transcription outages using OpenRouter with the correct format",async t=>{
 const seen=[];t.mock.method(globalThis,"fetch",async(url,o)=>{
  seen.push(new URL(url).hostname);if(url.includes("elevenlabs.io"))return new Response("",{status:503});
  assert.equal(o.headers.Authorization,"Bearer test-r");assert.equal(o.headers["xi-api-key"],undefined);
  if(url.endsWith("/audio/speech"))return new Response("voice",{headers:{"content-type":"audio/mpeg"}});
  assert.equal(JSON.parse(o.body).input_audio.format,"mp3");return Response.json({text:"दो और तीन पाँच"});
 });
 const reply=await call("voice/speak",{character:"goku",text:"दो और तीन पाँच"},keys);assert.equal(await reply.text(),"voice");
 const form=new FormData();form.append("audio",new Blob(["voice"],{type:"audio/mpeg"}),"check.mp3");
 assert.deepEqual(await (await call("voice/transcribe",form,keys)).json(),{text:"दो और तीन पाँच"});
 assert.deepEqual(seen,["api.elevenlabs.io","openrouter.ai","api.elevenlabs.io","openrouter.ai"]);
});
test("speaker reference stays on its chosen provider even with an ElevenLabs key",async t=>{
 let count=0;t.mock.method(globalThis,"fetch",async(url,o)=>{count++;assert.ok(url.startsWith("https://openrouter.ai/"));assert.equal(JSON.parse(o.body).model,"fish-audio/s2.1-pro");return new Response("voice",{headers:{"content-type":"audio/mpeg"}})});
 const data={text:"नमस्ते",character:"tara",reference:{data:"data:audio/wav;base64,d2F2",consent:true}};
 assert.equal((await call("voice/speak",data,keys)).status,200);assert.equal(count,1);
});
test("a reviewer pass cannot release a false exact equation or a division by zero",async t=>{
 let label="1/2 = 2/4";
 t.mock.method(globalThis,"fetch",async(url,o)=>{
  const ctx=JSON.parse(JSON.parse(o.body).messages[1].content);
  const base=structuredClone(samples.angle);
  base.steps[0].objects=[{id:"sum",kind:"text",label,values:[],color:"blue"}];
  return completion(ctx.draft?{verdict:"pass"}:base);
 });
 const probe=async()=>call("lesson",{mode:"ask",message:"Test this equation"},{"x-tutor-key":"fixture"});
 for(const good of ["1/2 = 2/4","0.10 + 0.20 = 0.30","-2 × 3 = -6","1/2 = 0.50 = 2/4"]){label=good;assert.equal((await probe()).status,200)}
 for(const bad of ["2 + 2 = 5","1/0 = 2/0","1/2 = 2/3","0.1 + 0.2 = 4"]){label=bad;assert.equal((await probe()).status,502)}
});
test("Mistral Studio verifies DeepSeek access and performs a draft and review using only its own key",async t=>{
 const model="deepseek-v4-1-flash-1017",headers={"x-mistral-key":"mistral-fixture"},seen=[];
 t.mock.method(globalThis,"fetch",async(url,o)=>{
  assert.equal(o.headers.Authorization,"Bearer mistral-fixture");
  assert.equal(new URL(url).origin,"https://api.mistral.ai");
  seen.push(new URL(url).pathname);
  if(url.endsWith("/models"))return Response.json({data:[{id:model,capabilities:{completion_chat:true}}]});
  const p=JSON.parse(o.body);assert.equal(p.model,model);assert.equal(p.thinking,undefined);assert.equal(p.reasoning,undefined);assert.equal(p.response_format.type,"json_object");
  const value=JSON.parse(p.messages[1].content).draft?{verdict:"pass"}:samples.angle;
  return Response.json({choices:[{message:{content:[{type:"thinking",thinking:""},{type:"text",text:JSON.stringify(value)}]}}]});
 });
 assert.equal((await call("connect",undefined,headers)).status,200);
 const reply=await call("lesson",{mode:"start",message:"Explain angles"},headers);
 assert.equal(reply.status,200);assert.deepEqual(await reply.json(),samples.angle);assert.equal(reply.headers.get("x-lesson-model"),model);
 assert.deepEqual(seen,["/v1/models","/v1/chat/completions","/v1/chat/completions"]);
});
test("valid Mistral credentials without the DeepSeek model explain the workspace mismatch",async t=>{
 t.mock.method(globalThis,"fetch",async()=>Response.json({data:[{id:"mistral-small-latest"}]}));
 const res=await call("connect",undefined,{"x-mistral-key":"fixture"});assert.equal(res.status,422);assert.match((await res.json()).error,/Mistral workspace.*deepseek-v4-1-flash-1017/);
});
test("mixed Mistral and OpenRouter credentials stay with their own providers for drafting and review",async t=>{
 const hosts=[];t.mock.method(globalThis,"fetch",async(url,o)=>{
  const host=new URL(url).hostname;hosts.push(host);const writing=host==="api.mistral.ai";
  assert.equal(o.headers.Authorization,writing?"Bearer session-m":"Bearer session-r");
  return completion(writing?samples.fraction:{verdict:"pass"});
 });
 const res=await call("lesson",{mode:"ask",message:"Fractions?"},{"x-mistral-key":"session-m","x-router-key":"session-r"});
 assert.equal(res.status,200);assert.deepEqual(hosts,["api.mistral.ai","openrouter.ai"]);assert.match(res.headers.get("x-review-model"),/sonnet/);
});

test("Mistral and spoken lessons work on a runtime that rejects the Fetch error redirect mode",async t=>{
 const paths=[];
 t.mock.method(globalThis,"fetch",async(url,options)=>{
  if(options.redirect==="error")throw new TypeError("Invalid redirect value");
  assert.equal(options.redirect,"manual");
  const path=new URL(url).pathname;paths.push(path);
  if(path==="/v1/models")return Response.json({data:[{id:"deepseek-v4-1-flash-1017"}]});
  if(path==="/v2/voices")return Response.json({voices:[{voice_id:"test-voice",name:"Test"}]});
  if(path==="/v1/chat/completions"){
   const context=JSON.parse(JSON.parse(options.body).messages[1].content);
   return completion(context.draft?{verdict:"pass"}:samples.angle);
  }
  if(path==="/v1/text-to-speech/test-voice")return new Response("audio",{headers:{"content-type":"audio/mpeg"}});
  if(path==="/v1/speech-to-text")return Response.json({text:"पाँच"});
  throw Error("Unexpected request");
 });
 const headers={"x-mistral-key":"test-m","x-voice-key":"test-e"};
 assert.deepEqual(await (await call("connect",undefined,headers)).json(),{connected:true,voices:[{id:"test-voice",name:"Test"}]});
 assert.equal((await call("lesson",{mode:"start",message:"What is an angle?"},headers)).status,200);
 assert.equal(await (await call("voice/speak",{voice:"test-voice",text:"कोण"},headers)).text(),"audio");
 const form=new FormData();form.append("audio",new Blob(["sample"]),"sample.wav");
 assert.deepEqual(await (await call("voice/transcribe",form,headers)).json(),{text:"पाँच"});
 assert.deepEqual(paths,["/v1/models","/v2/voices","/v1/chat/completions","/v1/chat/completions","/v1/text-to-speech/test-voice","/v1/speech-to-text"]);
});

test("voice discovery failures keep verified maths access and explain what happened",async t=>{
 let fault;
 t.mock.method(globalThis,"fetch",async url=>{
  if(new URL(url).hostname==="api.deepseek.com")return Response.json({data:[]});
  if(fault instanceof Error)throw fault;
  return fault;
 });
 const error=(status,code)=>Response.json({detail:{status:code,message:"private upstream message"}},{status});
 for(const [failure,explanation] of [
  [new TypeError("fetch failed"),/couldn’t load.*voice list/],
  [error(401,"missing_permissions"),/Voices Read/],
  [error(401,"invalid_api_key"),/rejected the API key/],
  [error(401,"quota_exceeded"),/credits/],
  [error(429,"rate_limit_exceeded"),/rate-limited/],
  [Response.json({voices:[]}),/listed no voices/]
 ]){
  fault=failure;
  const res=await call("connect",undefined,{"x-tutor-key":"test-d","x-voice-key":"test-e"});
  const data=await res.json();assert.equal(res.status,200);assert.equal(data.connected,true);
  assert.match(data.voiceNotice,explanation);assert.doesNotMatch(data.voiceNotice,/private upstream message/);
 }
});

test("a provider redirect is never followed and cannot turn into a browser redirect",async t=>{
 const hosts=[];
 t.mock.method(globalThis,"fetch",async(url,options)=>{
  assert.equal(options.redirect,"manual");hosts.push(new URL(url).hostname);
  return Response.redirect("https://other.example/never-contact",307);
 });
 const connect=await call("connect",undefined,{"x-tutor-key":"test-d"});
 assert.equal(connect.status,502);
 const speak=await call("voice/speak",{text:"नमस्ते"},{"x-voice-key":"test-e"});
 assert.equal(speak.status,502);assert.equal(speak.headers.get("location"),null);
 assert.deepEqual(hosts,["api.deepseek.com","api.elevenlabs.io"]);
});
