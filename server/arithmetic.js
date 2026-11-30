// Check exact, standalone equations on the board using rational arithmetic.
function rationalDecimal(s){
 const sign=s.startsWith("-")?-1n:1n;
 const [whole,fraction=""]=s.replace(/^[+-]/,"").split(".");
 return [sign*BigInt(whole+fraction),10n**BigInt(fraction.length)];
}
function boardValue(s){
 const m=/^([+-]?\d{1,12}(?:\.\d{1,8})?)(?:\s*([+*/-])\s*([+-]?\d{1,12}(?:\.\d{1,8})?))?$/.exec(s.trim());
 if(!m)return null;
 const [n,d]=rationalDecimal(m[1]);if(!m[2])return [n,d];
 const [a,b]=rationalDecimal(m[3]);
 switch(m[2]){
  case "+":return [n*b+a*d,d*b];
  case "-":return [n*b-a*d,d*b];
  case "*":return [n*a,d*b];
  case "/":return [n*b,d*a];
 }
}
function exactBoardOK(lesson){
 return lesson.steps.every(step=>step.objects.every(o=>{
  if(o.kind!=="text")return true;
  const parts=o.label.replaceAll("×","*").replaceAll("÷","/").replaceAll("−","-").split("=");
  if(parts.length<2)return true;
  const values=parts.map(boardValue);if(values.some(v=>v===null))return true;
  const [n,d]=values[0];return d!==0n&&values.every(([a,b])=>b!==0n&&n*b===a*d);
 }));
}
