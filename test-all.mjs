// Node 24. Test files resolve the build relative to their own URLs.
// Downloaded files, test snapshots and screenshots never land in the project.
import {mkdtempSync, readdirSync, rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {spawn,execFileSync} from "node:child_process";
const root=fileURLToPath(new URL(".", import.meta.url));
execFileSync(process.execPath,[join(root,"build.mjs")],{stdio:"inherit"});
const tests=readdirSync(join(root,"tests")).filter(n=>n.endsWith(".mjs"));
const selected=process.argv.slice(2);
const pending=selected.length?tests.filter(n=>selected.includes(n)||selected.includes(n.slice(0,-4))):tests;
if(!pending.length||selected.length&&pending.length!==selected.length)throw Error("Unknown test selection");
const total=pending.length;
const failures=[];
async function worker(){
  for(let name;(name=pending.shift());){
    const cwd=mkdtempSync(join(tmpdir(),"az-relief-"));
    try{
      const info=await new Promise((resolve,reject)=>{
        const child=spawn(process.execPath,[join(root,"tests",name)],{cwd,stdio:["ignore","pipe","pipe"],timeout:240000});
        let log="";
        for(const stream of [child.stdout,child.stderr])stream.on("data",data=>log+=data);
        child.on("error",reject);
        child.on("close",code=>resolve({code,log}));
      });
      if(info.code===0)console.log("PASS",name);
      else {failures.push(name);console.error("FAIL",name,"\n"+info.log);}
    }finally{rmSync(cwd,{recursive:true,force:true,maxRetries:4,retryDelay:250});}
  }
}
await Promise.all([worker(),worker()]);
console.log(total-failures.length+"/"+total,"passed");
if(failures.length)process.exitCode=1;

