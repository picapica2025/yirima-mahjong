import {mkdir,cp,copyFile,readFile,writeFile} from "node:fs/promises";
import {execFileSync} from "node:child_process";
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
import {once} from "node:events";
if(!process.env.MAHJONG_QA_DIR) throw Error("Use the preflighted local QA runner.");
const base=resolve(process.env.MAHJONG_QA_DIR);
const out=resolve(base,"preview"), web=resolve(out,"web");
const bundle=(entry,params)=>execFileSync(resolve(base,"node_modules/@esbuild/win32-x64/esbuild.exe"),[entry,"--bundle","--external:/parlor/*","--minify","--target=es2022","--format=esm",...params],{stdio:"inherit",env:{...process.env,GOMAXPROCS:"1",NODE_PATH:resolve(base,"node_modules")},windowsHide:true});
await mkdir(web,{recursive:true});
bundle("portable/main.tsx",["--platform=browser","--jsx=automatic","--outfile="+resolve(web,"assets/main.js")]);
bundle("lib/game.ts",["--platform=node","--outfile="+resolve(out,"engine.mjs")]);
for(const name of ["favicon.svg","mahjong-hall.jpg","og.png"]) await copyFile("public/"+name,resolve(web,name));
await cp("public/parlor",resolve(web,"parlor"),{recursive:true});
await copyFile("portable/server.mjs",resolve(out,"server.mjs"));
const html=(await readFile("portable/index.html","utf8")).replace("/main.tsx","/assets/main.js").replace("</head>",'<link rel="stylesheet" href="/assets/main.css" /></head>');
await writeFile(resolve(web,"index.html"),html);
if(process.argv.includes("--serve")){
  process.env.MAHJONG_DATA_DIR=resolve(base,"preview-rooms");
  process.env.HOST="127.0.0.1";
  process.env.PORT="0";
  const {server,stop}=await import(pathToFileURL(resolve(out,"server.mjs")).href);
  process.stdin.setEncoding("utf8");
  process.stdin.on("data",msg=>{if(msg.trim()==="stop")void stop();});
  await once(server,"close");
  process.stdin.pause();
}
