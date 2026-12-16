import {build} from "esbuild";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {createHash} from "node:crypto";

// Автономная версия журнала для каталога ormr на GitHub Pages.
const dir="..";
await mkdir(dir,{recursive:true});
const result=await build({entryPoints:["app/team-start.tsx"],write:false,bundle:true,minify:true,jsx:"automatic",
  target:["safari15.4","es2020"],define:{"process.env.NODE_ENV":'"production"'}});
const bundle=`/*! qrcode-generator, Copyright (c) 2009 Kazuhiko Arase
Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:
The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.
THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE. */
`+result.outputFiles[0].text;
const styles=await readFile("app/journal.css","utf8");
const html=`<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex,nofollow">
<meta name="referrer" content="no-referrer">
<meta name="theme-color" content="#074e49">
<meta name="apple-mobile-web-app-capable" content="yes">
<link rel="manifest" href="./manifest.webmanifest">
<link rel="apple-touch-icon" href="./runner-180.png?v=23">
<link rel="icon" href="./runner-192.png?v=23">
<link rel="stylesheet" href="./journal-v10.css">
<title>Журнал ОРМР</title>
</head>
<body class="team-page">
<div id="journal"><main class="access-screen">Открываем журнал ОРМР…</main></div>
<script src="./journal-v10.js"></script>
</body>
</html>`;
const manifest=JSON.parse(await readFile("public/journal.webmanifest","utf8"));
manifest.scope=manifest.id="./";
manifest.start_url="./home.html";
for(const icon of manifest.icons)icon.src="."+icon.src;
const files={"journal-v10.js":bundle,"enter.html":html,"home.html":html,"phone.html":html,"open.html":html,"index.html":html,"journal-v10.css":styles,"manifest.webmanifest":JSON.stringify(manifest,null,2)};
const digest=createHash("sha256");
for(const [file,data] of Object.entries(files)){
  await writeFile(dir+"/"+file,data);
  digest.update(data);
}
for(const size of [180,192,512]){
  const file="runner-"+size+".png";
  
  digest.update(await readFile(dir+"/"+file));
}
const template=await readFile("scripts/team-worker.js","utf8");
const version=digest.update(template).digest("hex").slice(0,16);
await writeFile(dir+"/sw.js",template.replace("BUILD_VERSION",version));

