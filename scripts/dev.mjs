import http from "node:http";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
await import("./build.mjs");
const worker=(await import(pathToFileURL(resolve("dist/server/index.js")))).default;
const portIndex = process.argv.indexOf("--port");
const port=Number(process.env.PORT || (portIndex>=0 && process.argv[portIndex+1]) || 5173);
http.createServer(async(req,res)=>{
  try {
    const chunks=[]; for await(const chunk of req) chunks.push(chunk);
    const body=Buffer.concat(chunks);
    const protocol=req.headers["x-forwarded-proto"]?.split(",")[0] || "http";
    const request=new Request(protocol+"://"+req.headers.host+req.url,{method:req.method,headers:req.headers,body:body.length?body:undefined});
    const reply=await worker.fetch(request,process.env);
    res.writeHead(reply.status,Object.fromEntries(reply.headers));res.end(Buffer.from(await reply.arrayBuffer()));
  } catch {res.writeHead(500);res.end("Preview error");}
}).listen(port,"0.0.0.0",()=>console.log("Roughbook ready on",port));
