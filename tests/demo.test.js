/* Minimal DOM harness to execute the exact standalone document's scripts.
   Tests state, click handlers, report export and safe text rendering; not a browser layout engine. */
"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm"),crypto=require("node:crypto");
const root=path.resolve(__dirname,"..");
const html=fs.readFileSync(path.join(root,"index.html"),"utf8");
const example=name=>fs.readFileSync(path.join(root,"examples",name),"utf8");
class El {
  constructor(tag="div"){this.tag=tag;this.dataset={};this.children=[];this.events={};this.value="";this.disabled=false;this.files=[];this._text="";}
  addEventListener(kind,fn){this.events[kind]=fn;}
  append(...nodes){this.children.push(...nodes);}
  replaceChildren(...nodes){this.children=nodes;this._text="";}
  get textContent(){return this._text+this.children.map(n=>n.textContent||"").join("");}
  set textContent(v){this._text=String(v);this.children=[];}
  async fire(kind){return await this.events[kind]?.({target:this});}
  click(){if(this.tag==="a")this.clicked=true;else return this.fire("click");}
}
async function harness() {
  const ids=[...html.matchAll(/\bid="([a-zA-Z]+)"/g)].map(m=>m[1]);
  const elements=Object.fromEntries(ids.map(id=>[id,new El()]));
  let blob,download;
  const document={getElementById:id=>elements[id],createElement:tag=>{const el=new El(tag);if(tag==="a")el.click=()=>{download=el.download;};return el;}};
  const ctx=vm.createContext({document,TextEncoder,TextDecoder,Blob,URL:{createObjectURL:b=>{blob=b;return "blob:local";},revokeObjectURL:()=>{}},setTimeout:()=>{},crypto:crypto.webcrypto});
  for(const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g))vm.runInContext(m[1],ctx);
  // The standalone app computes a digest asynchronously on load.
  for(let i=0;i<100&&elements.decision.textContent==="READY";i++)await new Promise(r=>setTimeout(r,1));
  return {el:elements,ctx,download:()=>download,report:async()=>JSON.parse(await blob.text()),select:async name=>{elements.scenario.value=name;await elements.scenario.fire("change");await elements.run.fire("click");}};
}
test("standalone document has no external scripts or network connections enabled",()=>{assert.match(html,/connect-src 'none'/);assert.ok(!/<script[^>]+src=/.test(html));assert.equal((html.match(/<script>/g)||[]).length,3);});
test("default scenario evaluates real shared engine",async()=>{const h=await harness();assert.equal(h.el.decision.textContent,"BLOCK");assert.match(h.el.metrics.textContent,/47\.99/);assert.equal(h.el.download.disabled,false);});
test("all selectors invoke actual standalone engine",async()=>{const h=await harness();for(const [n,d] of [["healthy","PASS"],["schemaBreak","BLOCK"],["badValues","BLOCK"],["silentDrift","BLOCK"],["extra","REVIEW"]]){await h.select(n);assert.equal(h.el.decision.textContent,d,n);}});
test("editing invalidates previous export; click produces fresh report",async()=>{const h=await harness();await h.select("healthy");h.el.csv.value=example("silent-revenue-drift.csv");await h.el.csv.fire("input");assert.equal(h.el.decision.textContent,"READY");assert.equal(h.el.download.disabled,true);await h.el.run.fire("click");assert.equal(h.el.decision.textContent,"BLOCK");});
test("invalid contract does not expose stale JSON",async()=>{const h=await harness();h.el.contract.value="{";await h.el.contract.fire("input");await h.el.run.fire("click");assert.equal(h.el.decision.textContent,"INVALID");assert.equal(h.el.download.disabled,true);assert.match(h.el.summary.textContent,/valid JSON/);});
test("local import is read-only, accepted value and fresh report",async()=>{const h=await harness();const b=Buffer.from(example("healthy.csv"));h.el.csvFile.files=[{size:b.length,arrayBuffer:async()=>b}];await h.el.csvFile.fire("change");assert.equal(h.el.csv.value,example("healthy.csv"));assert.equal(h.el.download.disabled,true);await h.el.run.fire("click");assert.equal(h.el.decision.textContent,"PASS");});
test("invalid encoding clears input, invalidates earlier result",async()=>{const h=await harness();const b=Uint8Array.of(0xc0,0xaf);h.el.csvFile.files=[{size:b.length,arrayBuffer:async()=>b}];await h.el.csvFile.fire("change");assert.equal(h.el.csv.value,"");assert.equal(h.el.decision.textContent,"INVALID");assert.equal(h.el.download.disabled,true);await h.el.run.fire("click");assert.equal(h.el.decision.textContent,"INVALID");});
test("oversize attachment is rejected before reading it",async()=>{const h=await harness();let read=false;h.el.csvFile.files=[{size:7e6,arrayBuffer:async()=>{read=true;return new ArrayBuffer(0);}}];await h.el.csvFile.fire("change");assert.equal(read,false);assert.equal(h.el.download.disabled,true);assert.equal(h.el.decision.textContent,"INVALID");});
test("report download uses exact decision and aggregate; no input records",async()=>{const h=await harness();await h.select("healthy");await h.el.download.fire("click");assert.equal(h.download(),"driftgate-report.json");const report=await h.report();assert.equal(report.decision,"PASS");assert.equal(report.metrics[0].total,"480.00");assert.match(report.sha256.csv,/^[a-f0-9]{64}$/);assert.equal(report.sha256.representation,"UTF-8 editor text");assert.ok(!JSON.stringify(report).includes("ORD-001"));});
test("reset re-runs default drift example",async()=>{const h=await harness();await h.select("healthy");await h.el.reset.fire("click");assert.equal(h.el.scenario.value,"silentDrift");assert.equal(h.el.decision.textContent,"BLOCK");});
test("DOM text rendering avoids injecting dynamic markup",async()=>{const h=await harness();const c=JSON.parse(h.el.contract.value);c.metrics[0].name="Metric";h.el.contract.value=JSON.stringify(c);h.el.csv.value=example("healthy.csv").replace("Partner","<img src=x onerror=alert(1)>");await h.el.run.fire("click");assert.equal(h.el.decision.textContent,"BLOCK");assert.ok(!h.el.issues.textContent.includes("<img"));});
test("pending imports cannot overwrite a newly selected scenario",async()=>{const h=await harness();let resolve;const b=Buffer.from(example("healthy.csv"));h.el.csvFile.files=[{size:b.length,arrayBuffer:()=>new Promise(r=>{resolve=r;})}];const pending=h.el.csvFile.fire("change");h.el.scenario.value="schemaBreak";await h.el.scenario.fire("change");resolve(b);await pending;assert.equal(h.el.csv.value,example("schema-break.csv"));await h.el.run.fire("click");assert.equal(h.el.decision.textContent,"BLOCK");});
