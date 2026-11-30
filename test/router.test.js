import test from "node:test";
import assert from "node:assert/strict";
import {serverSource} from "../scripts/server-source.mjs";
import {samples} from "../web/samples.js";
import {roster} from "../web/cast.js";

const code=await serverSource();
const {default:app}=await import("data:text/javascript;base64,"+Buffer.from("const assets={};\n"+code).toString("base64"));
function call(path,payload,extra={}){
 const headers={"x-router-key":"test-only",...extra};
 let body=payload;
 if(payload&&!(payload instanceof FormData)){headers["content-type"]="application/json";body=JSON.stringify(payload)}
 return app.fetch(new Request("https://roughbook.example/api/"+path,{method:"POST",headers,body}));
}
test("one key verifies, transcribes Hinglish, generates a character lesson, and narrates it",async t=>{
 const seen=[];
 t.mock.method(globalThis,"fetch",async(url,options)=>{
   assert.equal(options.headers.Authorization,"Bearer test-only");
   assert.equal(new URL(url).origin,"https://openrouter.ai");
   const route=new URL(url).pathname.slice(7);seen.push(route);
   const payload=options.body?JSON.parse(options.body):null;
   if(route==="/key")return Response.json({data:{limit_remaining:5}});
   if(route==="/audio/transcriptions"){
     assert.equal(payload.model,"openai/whisper-1");assert.deepEqual(payload.input_audio,{data:"d2F2",format:"wav"});
     return Response.json({text:"Do round aur teen round ka ratio?"});
   }
   if(route==="/chat/completions"){
     if(payload.model==="anthropic/claude-sonnet-4.6"){assert.ok(JSON.parse(payload.messages[1].content).draft);return Response.json({choices:[{message:{content:JSON.stringify({verdict:"pass"})}}]})}
     assert.equal(payload.model,"deepseek/deepseek-v4-pro-0813");assert.ok(payload.messages[0].content.includes(roster.goku.style));
     assert.equal(JSON.parse(payload.messages[1].content).message,"Do round aur teen round ka ratio?");
     return Response.json({choices:[{message:{content:JSON.stringify(samples.angle)}}]});
   }
   assert.equal(route,"/audio/speech");assert.equal(payload.voice,roster.goku.voice);assert.equal(payload.instructions,roster.goku.delivery);
   return new Response("MP3",{headers:{"content-type":"audio/mpeg"}});
 });
 assert.deepEqual(await (await call("connect")).json(),{connected:true});
 const form=new FormData();form.append("audio",new Blob(["wav"],{type:"audio/wav"}),"turn.wav");
 const {text}=await (await call("voice/transcribe",form)).json();
 const lesson=await (await call("lesson",{mode:"start",message:text,character:"goku"})).json();
 assert.equal(lesson.title,samples.angle.title);
 const speech=await call("voice/speak",{character:"goku",text:lesson.steps[0].voice});assert.equal(speech.status,200);assert.equal(await speech.text(),"MP3");
 assert.deepEqual(seen,["/key","/audio/transcriptions","/chat/completions","/chat/completions","/audio/speech"]);
});
test("each tutor selects a distinct preset, and authorized reference audio selects the cloning model",async t=>{
 const seen=[];t.mock.method(globalThis,"fetch",async(url,o)=>{seen.push(JSON.parse(o.body));return new Response("audio",{headers:{"content-type":"audio/mpeg"}})});
 for(const character of Object.keys(roster))assert.equal((await call("voice/speak",{character,text:"एक सवाल"})).status,200);
 assert.equal(new Set(seen.map(x=>x.voice)).size,Object.keys(roster).length);
 const reference={data:"data:audio/wav;base64,d2F2",transcript:"नमस्ते",consent:false};
 assert.equal((await call("voice/speak",{character:"tara",text:"ठीक है",reference})).status,400);
 assert.equal(seen.length,Object.keys(roster).length);reference.consent=true;
 assert.equal((await call("voice/speak",{character:"tara",text:"ठीक है",reference})).status,200);
 assert.equal(seen.at(-1).model,"fish-audio/s2.1-pro");assert.deepEqual(seen.at(-1).input_references,[{type:"input_audio",input_audio:{data:reference.data}},{type:"text",text:"नमस्ते"}]);
});
test("explains insufficient credit, invalid keys and blocked connections without echoing credentials",async t=>{
 const spy=t.mock.method(globalThis,"fetch",async()=>Response.json({data:{limit_remaining:0}}));
 const poor=await call("connect");assert.equal(poor.status,402);assert.match((await poor.json()).error,/credits/i);
 spy.mock.mockImplementation(async()=>new Response("",{status:401}));assert.equal((await (await call("connect")).json()).code,"key");
 const forbidden=await call("connect",null,{origin:"https://other.example"});assert.equal(forbidden.status,403);assert.equal(spy.mock.callCount(),2);
});

test("Mistral and ElevenLabs keep working when optional OpenRouter rejects a key", async t => {
 const calls=[];
 t.mock.method(globalThis,"fetch",async(url,options)=>{
  calls.push(new URL(url).hostname);
  if(url.endsWith("/key"))return Response.json({error:{message:"private account error"}},{status:401});
  if(url.endsWith("/models"))return Response.json({data:[{id:"deepseek-v4-1-flash-1017"}]});
  if(url.includes("/v2/voices"))return Response.json({voices:[{voice_id:"voice1",name:"Tutor"}]});
  if(url.endsWith("/chat/completions")){
   const ctx=JSON.parse(JSON.parse(options.body).messages[1].content);
   return Response.json({choices:[{message:{content:JSON.stringify(ctx.draft?{verdict:"pass"}:samples.angle)}}]});
  }
  if(url.includes("/text-to-speech/"))return new Response("voice",{headers:{"content-type":"audio/mpeg"}});
  throw Error("Unexpected route");
 });
 const env={OPENROUTER_API_KEY:"site-router"};
 const headers={"x-mistral-key":"test-m","x-voice-key":"test-e","x-router-key":"rejected"};
 const request=(path,headers,body)=>app.fetch(new Request("https://roughbook.example/api/"+path,{
  method:"POST",headers:{"content-type":"application/json",...headers},body:body&&JSON.stringify(body)
 }),env);
 const result=await request("connect",headers);
 const status=await result.json();
 assert.equal(result.status,200);assert.equal(status.routerDisabled,true);
 assert.match(status.routerNotice,/401.*Mistral/);assert.doesNotMatch(status.routerNotice,/private account/);
 assert.equal(status.voices[0].id,"voice1");
 const after={...headers,"x-router-mode":"off"};
 const connected=await request("connect",after);
 assert.equal(connected.status,200);assert.equal((await connected.json()).routerDisabled,undefined);
 const lesson=await request("lesson",after,{mode:"start",message:"angles"});
 assert.equal(lesson.headers.get("x-review-model"),"deepseek-v4-1-flash-1017");
 assert.equal(await (await request("voice/speak",after,{text:"दो",voice:"voice1"})).text(),"voice");
 assert.equal(calls.filter(host=>host==="openrouter.ai").length,1);
});

test("pasted Bearer tokens work for OpenRouter, and duplicated keys never go to OpenRouter", async t => {
 const calls=[];
 t.mock.method(globalThis,"fetch",async(url,options)=>{
  calls.push(new URL(url).hostname);
  if(url.endsWith("/key")){
   assert.equal(options.headers.Authorization,"Bearer test-only");
   return Response.json({data:{limit_remaining:7}});
  }
  return Response.json({data:[]});
 });
 assert.deepEqual(await (await call("connect",null,{"x-router-key":"Bearer test-only"})).json(),{connected:true});
 const result=await call("connect",null,{"x-router-key":"Bearer direct-key","x-tutor-key":"direct-key"});
 const value=await result.json();assert.equal(value.routerDisabled,true);assert.match(value.routerNotice,/repeats/);
 assert.deepEqual(calls,["openrouter.ai","api.deepseek.com"]);
 const wrongField=await call("connect",null,{"x-mistral-key":"sk-or-fixture"});
 assert.equal(wrongField.status,400);assert.match((await wrongField.json()).error,/Mistral Studio field/);
 assert.equal(calls.length,2);
});
