import {readFile} from "node:fs/promises";
export async function serverSource(){
  const files=["web/cast.js","server/provider.js","server/router.js","server/voice.js","server/connections.js","server/arithmetic.js","server/quality.js","server/call-format.js","server/call.js","server/worker.js"];
  const sections=await Promise.all(files.map(name=>readFile(new URL("../"+name,import.meta.url),"utf8")));
  sections[0]=sections[0].replace("export const roster","const roster");
  return sections.join("\n");
}
