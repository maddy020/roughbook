export function hearCue(words,previous={}){
 const text=words.toLowerCase();
 const simpler=/samajh.{0,9}(nahi|nahin|ni aay)|समझ.{0,7}(नहीं|नही)|confus|didn.?t (get|understand)|don.?t (get|understand)|मुझे नहीं पता|pata nahi|simpler|easier|आसान|aasaan|asaan|lost me|no idea/.test(text);
 const slow=/धीरे|dheere|dhire|slow(er)?/.test(text);
 const fast=/jaldi|जल्दी|faster|speed up/.test(text);
 let language=previous.language||"hinglish";
 if(/hinglish|हिंग्लिश/.test(text))language="hinglish";
 else if(/(?:in |use |more |speak )english|english (please|mein|me\b)|इंग्लिश में|अंग्रेज़ी में/.test(text))language="english";
 else if(/(?:in |use |more |speak )hindi|hindi (please|mein|me\b)|हिंदी में|हिन्दी में/.test(text))language="hindi";
 return {move:simpler?"simplify":/hint|हिंट|इशारा|ishaara/.test(text)?"hint":slow?"slower":fast?"faster":"explore",
  pace:slow?"slower":fast?"faster":previous.pace||"normal",language,clarifications:simpler?(previous.clarifications||0)+1:0};
}
