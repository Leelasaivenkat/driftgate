const fs=require("node:fs"),path=require("node:path");
const root=path.resolve(__dirname,"..");
const read=p=>fs.readFileSync(path.join(root,p),"utf8");
const names={healthy:"healthy.csv",schemaBreak:"schema-break.csv",badValues:"duplicate-and-invalid.csv",silentDrift:"silent-revenue-drift.csv",extra:"extra-column.csv"};
const scenarios=Object.fromEntries(Object.entries(names).map(([k,v])=>[k,{contract:read("examples/contract.json"),csv:read("examples/"+v)}]));
const code=read("engine.js").replace(/<\/script/gi,"<\\/script");
const data="const scenarios="+JSON.stringify(scenarios).replace(/</g,"\\u003c")+";";
fs.writeFileSync(path.join(root,"index.html"),read("scripts/demo-template.html").replace("/*__ENGINE__*/",()=>code).replace("/*__EXAMPLES__*/",()=>data));
