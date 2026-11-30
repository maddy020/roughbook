const obj=(id,kind,label,values,color)=>({id,kind,label,values,color});
const step=(heading,say,voice,objects)=>({heading,say,voice,objects});
const third=obj("third","fraction","⅓ of a roti",[1,3,1],"orange"),quarter=obj("quarter","fraction","¼ of a roti",[1,4,1],"violet");
const angle=(n,color)=>obj("angle"+n,"angle",n+"°",[n],color),dots=(n,color)=>obj("dots"+n,"dots",n+" dots",[n],color);
export const samples={
 fraction:{tag:"Fractions",question:"Which is bigger, ⅓ or ¼?",title:"Comparing fractions",steps:[
 step("Start with two equal rotis","Dono rotis same size ki hain. Pehli ko 3 equal pieces mein baanto aur doosri ko 4 mein. Har roti ka ek piece coloured hai.","दोनों रोटियाँ same size की हैं। पहली को तीन equal pieces में बाँटो और दूसरी को चार में। हर रोटी का एक piece coloured है।",[third,quarter]),
 step("Compare one piece from each","Same size ki roti ko zyada pieces mein kaatoge, toh har piece chhota hoga. Isliye yahaan ⅓ ka piece, ¼ ke piece se bada hai.","Same size की रोटी को ज़्यादा pieces में काटोगे, तो हर piece छोटा होगा। इसलिए यहाँ एक तिहाई का piece, एक चौथाई के piece से बड़ा है।",[third,quarter])],quiz:"Same size ki do rotis mein kaunsa piece bada hoga, ⅕ ya ⅛?"},
 angle:{tag:"Geometry",question:"How do angles work?",title:"Getting to know angles",steps:[
 step("An angle is a turn","Do rays ek point par milti hain. Neeche wali ray se doosri ray tak ka turn dekho. Ye angle 45 degrees ka hai.","दो rays एक point पर मिलती हैं। नीचे वाली ray से दूसरी ray तक का turn देखो। ये angle पैंतालीस degrees का है।",[angle(45,"violet")]),
 step("Compare the openings","90° ek square ke corner jitna turn hai. 120° ka opening usse bhi bada hai. Ray ki length badalne se angle same rehta hai.","नब्बे degrees एक square के corner जितना turn है। एक सौ बीस degrees का opening उससे भी बड़ा है। Ray की length बदलने से angle same रहता है।",[angle(90,"violet"),angle(120,"teal")])],quiz:"60° aur 100° mein, kaunsa angle ek right angle se bada hai?"},
 pattern:{tag:"Number patterns",question:"What comes next in a pattern?",title:"Spot the number pattern",steps:[
 step("Look at the groups","Pehle group mein 2 dots hain, phir 4, phir 6. Har baar kitne dots add hue?","पहले group में दो dots हैं, फिर चार, फिर छह। हर बार कितने dots add हुए?",[dots(2,"orange"),dots(4,"violet"),dots(6,"teal")]),
 step("Use the rule","Har baar 2 add karo. Toh 6 ke baad 8 dots aayenge. Ek baar phir 2 add karoge toh 10.","हर बार दो add करो। तो छह के बाद आठ dots आएँगे। एक बार फिर दो add करोगे तो दस।",[dots(6,"teal"),dots(8,"violet"),dots(10,"orange")])],quiz:"Ab naya pattern dekho: 3, 6, 9. Har baar 3 badhe toh agla number kya hoga?"}
};
export const generalizeQuestion="Agar ¼ wali roti badi hoti toh?";
export function largerRoti(){
 return {title:"Changing the whole",steps:[step("Change the size of the whole","Ab baingani roti ka diameter pehli roti ka 1.5 guna hai. Is drawing mein uska ¼ piece narangi roti ke ⅓ se bada ho gaya! Alag size ki rotis mein sirf denominator dekhna kaafi nahi hai.","अब बैंगनी रोटी का diameter पहली रोटी का डेढ़ गुना है। इस drawing में उसका चौथाई piece नारंगी रोटी के एक तिहाई से बड़ा हो गया! अलग size की रोटियों में सिर्फ denominator देखना काफ़ी नहीं है।",[third,{...quarter,values:[1,4,1.5]}])],quiz:"Agar dono rotis phir se same size ho jaayein, toh kaunsa tukda bada hoga, ⅓ ya ¼?"};
}
const answers={"angle-length":{right:["no","nahi","nahin","नहीं","नही","same","same rahega"],wrong:["yes","haan","हाँ","हां"],explain:"Ray ki direction wahi hai, isliye angle bhi wahi hai. Sirf length badli.",voice:"Ray की direction वही है, इसलिए angle भी वही है। सिर्फ़ length बदली।",board:[angle(45,"violet")]},fraction:{right:["⅕","1/5","one fifth","one-fifth","एक बटा पाँच","एक बटा पांच","एक पंचमांश"],wrong:["⅛","1/8","one eighth","one-eighth","एक बटा आठ"],explain:"Same whole ko 5 pieces mein baantne par har piece, 8 mein baantne se bada hota hai.",voice:"Same whole को पाँच pieces में बाँटने पर हर piece, आठ में बाँटने से बड़ा होता है।",board:[obj("fifth","fraction","⅕",[1,5,1],"orange"),obj("eighth","fraction","⅛",[1,8,1],"violet")]},
 angle:{right:["100","hundred","सौ"],wrong:["60","sixty","साठ"],explain:"100° ka turn, right angle ke 90° se bada hai.",voice:"सौ degrees का turn, right angle के नब्बे degrees से बड़ा है।",board:[angle(90,"violet"),angle(100,"teal")]},
 pattern:{right:["12","twelve","बारह"],wrong:["10","11","13","15"],explain:"9 mein 3 aur jodo. Naya group 12 dots ka hai.",voice:"नौ में तीन और जोड़ो। नया group बारह dots का है।",board:[dots(9,"teal"),dots(12,"orange")]},
 resized:{right:["⅓","1/3","one third","one-third","एक तिहाई"],wrong:["¼","1/4","one quarter","one fourth","एक चौथाई"],explain:"Dono rotis same size ki hain, isliye ek tihai bada hai.",voice:"दोनों रोटियाँ same size की हैं, इसलिए एक तिहाई बड़ा है।",board:[third,quarter]}};
export function checkSample(id,message){
 const a=answers[id]; if(!a)return null;
 const value=message.toLowerCase().trim().replace(/[.!?°।]+$/u,"");
 const match=list=>list.some(x=>value===x||value===x+"°"||value==="it is "+x||value===x+" degrees"||value===x+" bada hai");
 const ok=match(a.right);if(!ok&&!match(a.wrong))return null;
 const lead=ok?"Bilkul! ":"Ek baar phir dekho. ";
 return {title:"Check your answer",steps:[step(ok?"You got it!":"Try it on the board",lead+a.explain,(ok?"बिलकुल! ":"एक बार फिर देखो। ")+a.voice,a.board)],quiz:""};
}
