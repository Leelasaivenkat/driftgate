#!/usr/bin/env node
"use strict";
const fs=require("node:fs"),crypto=require("node:crypto"),api=require("./engine.js");
function die(message){process.stderr.write("DriftGate: "+message+"\n");process.exitCode=2;}
function limitedRead(path,limit){
  const fd=fs.openSync(path,"r");
  try {
    const stat=fs.fstatSync(fd); if(!stat.isFile())throw Error("Expected a regular input file.");
    if(stat.size>limit)throw Error("Input exceeds size limit.");
    const content=Buffer.allocUnsafe(limit+1); let size=0;
    while(size<content.length){const n=fs.readSync(fd,content,size,content.length-size,null);if(!n)break;size+=n;}
    if(size>limit)throw Error("Input exceeds size limit.");
    return content.subarray(0,size);
  }finally{fs.closeSync(fd);}
}
if(process.argv.length===3&&["--help","-h"].includes(process.argv[2])){
  console.log("Usage: node cli.js <contract.json> <input.csv>\nWrites JSON evidence to stdout. Exit codes: 0 PASS, 1 BLOCK, 2 invalid input, 3 REVIEW.");
}else if(process.argv.length!==4)die("Usage: node cli.js <contract.json> <input.csv>");
else {
  try{
    const rawContract=limitedRead(process.argv[2],256000);
    const rawCSV=limitedRead(process.argv[3],api.limits.MAX_BYTES);
    const c=api.parseContract(api.decode(rawContract));
    const report=api.inspect(api.decode(rawCSV),c);
    report.sha256={contract:crypto.createHash("sha256").update(rawContract).digest("hex"),csv:crypto.createHash("sha256").update(rawCSV).digest("hex")};
    process.stdout.write(JSON.stringify(report,null,2)+"\n");
    process.exitCode={PASS:0,BLOCK:1,REVIEW:3}[report.decision];
  }catch(e){die(e.message);}
}
