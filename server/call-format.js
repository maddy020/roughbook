// The same wire shape is used for a first answer and a reviewer's corrected answer.
const callObjectSchema={
 type:"object",additionalProperties:false,required:["id","kind","label","values","color"],
 properties:{
  id:{type:"string"},kind:{type:"string",enum:["dots","fraction","angle","grid","numberline","bars","polygon","text"]},
  label:{type:"string"},values:{type:"array",items:{type:"number"}},
  color:{type:"string",enum:["teal","orange","violet","blue"]}
 }
};
const callResponseFormat={
 type:"json_schema",json_schema:{name:"roughbook_spoken_turn",strict:true,schema:{
  type:"object",additionalProperties:false,required:["heading","say","voice","objects","review"],
  properties:{heading:{type:"string"},say:{type:"string"},voice:{type:"string"},
   objects:{type:"array",items:callObjectSchema},review:{type:"boolean"}}
 }}
};
const turnProblems={
 truncated:["The maths model ran out of output space before finishing the turn.","Give the complete compact JSON object. Keep the spoken reply short."],
 empty:["The maths model returned no final answer.","Write the final JSON object in the answer, including the spoken words and drawing."],
 json:["The maths model returned an unreadable answer.","Return a single valid JSON object with no prose or Markdown outside it."],
 speech:["The maths reply was missing a usable caption or spoken line.","Include a short heading, Roman Hinglish in say, and the same words for speech in voice."],
 drawing:["The maths model returned a drawing the board could not display.","Use one or two supported objects with labels and numeric values. For dots use values:[count], an integer from 1 to 36."],
 equation:["The maths model put an incorrect equation on the board.","Recalculate every displayed equation, then return the complete corrected turn."]
};
class TurnOutputFailure extends StageFailure{
 constructor(reason){super(502,turnProblems[reason][0],"turn_"+reason);this.repair=turnProblems[reason][1]}
}
function spokenTurn(raw){
 if(!raw||typeof raw!=="object")throw new TurnOutputFailure("json");
 // Some JSON-mode providers wrap a single turn. Never drop additional lesson steps.
 const value=raw.heading?raw:raw.step||(raw.steps?.length===1?raw.steps[0]:raw);
 const {heading,say,voice}=value;
 if(!small(heading,110)||!small(say,900)||!small(voice,1000)||say.trim().split(/\s+/u).length>72)throw new TurnOutputFailure("speech");
 if(!Array.isArray(value.objects)||!value.objects.length||value.objects.length>4)throw new TurnOutputFailure("drawing");
 const objects=value.objects.map((o,i)=>{
  if(!o||typeof o!=="object")throw new TurnOutputFailure("drawing");
  const values=o.values??(o.kind==="dots"&&Number.isInteger(o.count)?[o.count]:o.kind==="text"?[]:undefined);
  const item={id:o.id??("item-"+(i+1)),kind:o.kind,label:o.label,values,color:o.color??["teal","orange","violet","blue"][i]};
  if(!objectOK(item))throw new TurnOutputFailure("drawing");
  return item;
 });
 if(new Set(objects.map(o=>o.id)).size!==objects.length)throw new TurnOutputFailure("drawing");
 const step={heading,say,voice,objects};
 if(!exactBoardOK({steps:[step]}))throw new TurnOutputFailure("equation");
 return step;
}
