import {readFile, writeFile, mkdir, copyFile, readdir} from "node:fs/promises";
import {serverSource} from "./server-source.mjs";

const assets = {};
async function collect(directory, prefix = "") {
  for (const entry of await readdir(directory, {withFileTypes: true})) {
    const path = directory + "/" + entry.name;
    const route = prefix + "/" + entry.name;
    if (entry.isDirectory()) {
      await collect(path, route);
    } else {
      const binary = /\.(?:webp|moc3|mp3)$/.test(route);
      assets[route] = await readFile(path, binary ? "base64" : "utf8");
    }
  }
}
await collect("web");
await mkdir("dist/server", {recursive: true});
await mkdir("dist/.openai", {recursive: true});
await writeFile("dist/server/index.js", "const assets="+JSON.stringify(assets)+";\n"+await serverSource());
await copyFile(".openai/hosting.json","dist/.openai/hosting.json");
