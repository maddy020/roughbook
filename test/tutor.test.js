import test from 'node:test';
import assert from 'node:assert/strict';
import {samples,largerRoti,checkSample} from '../web/samples.js';

import {serverSource} from "../scripts/server-source.mjs";
const source=await serverSource();
const {default: worker}=await import("data:text/javascript;base64,"+Buffer.from("const assets={};\n"+source).toString("base64"));
function request(body,headers={}){
  return new Request('https://roughbook.example/api/lesson',{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body)});
}
function complete(lesson){
  return Response.json({choices:[{message:{content:JSON.stringify(lesson)}}]});
}
test('keeps live requests separate from samples when no key is connected',async()=>{
  const res=await worker.fetch(request({mode:'start',message:'What are factors?'}));
  assert.equal(res.status,428);
  assert.equal((await res.json()).code,'connect');
});
test('a spoken follow-up carries the visible board and selected object',async(t)=>{
  const board=samples.fraction.steps[0],reply=largerRoti();
  const spy=t.mock.method(globalThis,'fetch',async(url,options)=>{
    assert.equal(url,'https://api.deepseek.com/chat/completions');
    const input=JSON.parse(options.body);
    const context=JSON.parse(input.messages[1].content);
    if(context.draft){assert.deepEqual(context.draft,reply);return complete({verdict:"pass"})}
    assert.deepEqual(context.visibleBoard,board);assert.equal(context.selectedObjectId,'quarter');
    assert.equal(input.model,'deepseek-v4-pro');
    return complete(reply);
  });
  const res=await worker.fetch(request({mode:'ask',message:'Agar yeh badi hoti toh?',selected:'quarter',board,topic:samples.fraction.title},{'x-tutor-key':'test-fixture'}));
  assert.equal(spy.mock.callCount(),2);assert.equal(res.status,200);
  assert.deepEqual((await res.json()).steps[0].objects, reply.steps[0].objects);
});
test('arbitrary topics use provider output and malformed drawings get one retry',async(t)=>{
  const topic='Reading a bar graph';
  const lesson={title:topic,steps:[{heading:'Read the heights',say:'Bars dekho.',voice:'Bars देखो।',objects:[{id:'bars',kind:'bars',label:'Mangoes sold',values:[4,7,9],color:'teal'}]}],quiz:'Second bar mein kitne hain?'};
  let calls=0;t.mock.method(globalThis,'fetch',async(url,options)=>{calls++;return complete(JSON.parse(JSON.parse(options.body).messages[1].content).draft?{verdict:"pass"}:calls===1?{...lesson,steps:[]}:lesson)});
  const res=await worker.fetch(request({mode:'start',message:topic}),{DEEPSEEK_API_KEY:'test-fixture'});
  assert.equal(calls,3);assert.deepEqual(await res.json(),lesson);
});
test('rejects invalid drawings after retry and preserves provider payment errors',async(t)=>{
  const spy=t.mock.method(globalThis,'fetch',async()=>complete({steps:[]}));
  assert.equal((await worker.fetch(request({mode:'start',message:'Angles'}),{DEEPSEEK_API_KEY:'test'})).status,502);
  assert.equal(spy.mock.callCount(),2);
  spy.mock.mockImplementation(async()=>new Response('',{status:402}));
  assert.equal((await worker.fetch(request({mode:'start',message:'Angles'}),{DEEPSEEK_API_KEY:'test'})).status,402);
});
test('sample follow-up scales only the selected whole and checks the transfer question',()=>{
  const original=samples.fraction.steps[0].objects,changed=largerRoti().steps[0].objects;
  assert.deepEqual(changed[0],original[0]);assert.equal(changed[1].id,original[1].id);
  assert.equal(changed[1].values[2],1.5);assert.equal(original[1].values[2],1);
  assert.equal(checkSample('fraction','1/5').steps[0].heading,'You got it!');
  assert.equal(checkSample('fraction','1/8').steps[0].heading,'Try it on the board');
  assert.equal(checkSample('fraction','something unexpected'),null);
});
