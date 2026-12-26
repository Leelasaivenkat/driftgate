/* DriftGate v1: dependency-free pre-refresh checks. Works in Node and browsers. */
(function(root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.DriftGate = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function() {
  "use strict";
  const MAX_BYTES = 5 * 1024 * 1024, MAX_ROWS = 100000, MAX_FIELD = 4096, MAX_COLUMNS = 120, SAMPLE_LIMIT = 5;
  const NAME = /^[A-Za-z_][A-Za-z0-9_. -]{0,79}$/;
  const owns = (obj, key) => Object.prototype.hasOwnProperty.call(obj,key);
  const isObject = x => !!x && typeof x === "object" && !Array.isArray(x);
  function fail(msg) { throw new Error(msg); }
  function decode(bytes) {
    if (bytes.byteLength > MAX_BYTES) fail("CSV exceeds 5 MiB limit.");
    try { return new TextDecoder("utf-8", {fatal: true}).decode(bytes); }
    catch (_) { fail("CSV must be valid UTF-8."); }
  }
  function parseCSV(raw) {
    if (typeof raw !== "string") fail("CSV must be text.");
    if (new TextEncoder().encode(raw).length > MAX_BYTES) fail("CSV exceeds 5 MiB limit.");
    if (raw.startsWith("\ufeff")) raw=raw.slice(1);
    const records=[]; let row=[], field="", state="start", touched=false;
    function endField(){
      if (field.length>MAX_FIELD) fail("Field exceeds 4096 characters.");
      row.push(field); if(row.length>MAX_COLUMNS) fail("CSV exceeds 120 columns.");
      field=""; state="start"; touched=true;
    }
    function endRow(){
      endField(); records.push(row); row=[]; touched=false;
      if(records.length>MAX_ROWS+1) fail("CSV exceeds 100000 data rows.");
    }
    for (let i=0;i<raw.length;i++) {
      const c=raw[i];
      if(c==="\0") fail("CSV contains NUL.");
      if(state==="quoted"){
        if(c==='"') {
          if(raw[i+1]==='"'){field+='"';i++;} else state="closed";
        } else field+=c;
      } else if(c===",") endField();
      else if(c==="\n"||c==="\r"){
        if(c==="\r"){if(raw[i+1]!=="\n") fail("Bare CR record delimiter is unsupported."); i++;}
        endRow();
      } else if(state==="closed") fail("Unexpected character after closing quote.");
      else if(c==='"'){
        if(state!=="start") fail("Quote in unquoted field.");
        state="quoted"; touched=true;
      } else {field+=c; state="bare"; touched=true;}
      if(field.length>MAX_FIELD) fail("Field exceeds 4096 characters.");
    }
    if(state==="quoted") fail("Unclosed quoted field.");
    if(touched||row.length||field.length) endRow();
    if(!records.length) fail("CSV is empty.");
    return records;
  }
  function keysOnly(obj, allowed, label) {
    if(!isObject(obj)) fail(label+" must be an object.");
    for(const k of Object.keys(obj)) if(!allowed.includes(k)) fail(label+" has an unsupported property.");
  }
  function parseUnits(value, scale) {
    if(typeof value!=="string" || !/^[+-]?(?:0|[1-9]\d{0,14})(?:\.\d+)?$/.test(value)) return null;
    let neg=value[0]==="-"; if(value[0]==="+"||neg)value=value.slice(1);
    const [whole, fraction=""]=value.split(".");
    if(fraction.length>scale) return null;
    return (neg?-1n:1n)*BigInt(whole+fraction.padEnd(scale,"0"));
  }
  function formatUnits(units,scale){
    const negative=units<0n;
    let s=(negative?-units:units).toString().padStart(scale+1,"0");
    if(scale)s=s.slice(0,-scale)+"."+s.slice(-scale);
    return (negative?"-":"")+s;
  }
  function validDate(s) {
    if(!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    const [y,m,d]=s.split("-").map(Number);
    if(y===0||m<1||m>12||d<1) return false;
    const leap=y%4===0&&(y%100!==0||y%400===0);
    return d<=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31][m-1];
  }
  function validateContract(c) {
    keysOnly(c,["version","name","columns","primaryKey","allowExtra","strictOrder","rowCount","metrics"],"Contract");
    if(c.version!==1||typeof c.name!=="string"||c.name.length<1||c.name.length>100) fail("Contract requires version 1 and a 1–100 character name.");
    if(!Array.isArray(c.columns)||!c.columns.length||c.columns.length>MAX_COLUMNS) fail("Contract requires 1–120 columns.");
    if(typeof c.allowExtra!=="boolean"||typeof c.strictOrder!=="boolean") fail("allowExtra and strictOrder require booleans.");
    const names=new Set();
    const colMap=new Map();
    for(const f of c.columns){
      keysOnly(f,["name","type","required","scale","allowed","min","max"],"Column");
      if(typeof f.name!=="string"||!NAME.test(f.name)||names.has(f.name))fail("Invalid or duplicate contract column name.");
      names.add(f.name);colMap.set(f.name,f);
      if(!["string","integer","decimal","date","enum"].includes(f.type)||typeof f.required!=="boolean")fail("Invalid type or required flag.");
      if(f.type==="decimal"&&(!Number.isInteger(f.scale)||f.scale<0||f.scale>6))fail("Decimal scale must be 0–6.");
      if(f.type!=="decimal"&&owns(f,"scale"))fail("scale applies only to decimal.");
      if(f.type==="enum"){
        if(!Array.isArray(f.allowed)||!f.allowed.length||f.allowed.length>100||f.allowed.some(x=>typeof x!=="string"||!x.length||x.length>MAX_FIELD||!x.trim())||new Set(f.allowed).size!==f.allowed.length) fail("Enum requires 1–100 unique, nonblank strings.");
      } else if(owns(f,"allowed"))fail("allowed applies only to enum.");
      for(const k of ["min","max"]) if(owns(f,k)){
        if(!["decimal","integer"].includes(f.type)||parseUnits(f[k],f.scale||0)===null)fail("Column bounds require fixed-point numeric strings.");
      }
      if(owns(f,"min")&&owns(f,"max")&&parseUnits(f.min,f.scale||0)>parseUnits(f.max,f.scale||0))fail("Column min exceeds max.");
    }
    if(!Array.isArray(c.primaryKey)||!c.primaryKey.length||new Set(c.primaryKey).size!==c.primaryKey.length||c.primaryKey.some(x=>!names.has(x)||!colMap.get(x).required))fail("primaryKey must reference unique required columns.");
    if(owns(c,"rowCount")){
      keysOnly(c.rowCount,["min","max"],"rowCount");
      if(!Number.isInteger(c.rowCount.min)||!Number.isInteger(c.rowCount.max)||c.rowCount.min<0||c.rowCount.max>MAX_ROWS||c.rowCount.min>c.rowCount.max)fail("Invalid row count range.");
    }
    if(!Array.isArray(c.metrics)||c.metrics.length>20)fail("metrics must contain up to 20 definitions.");
    const metricNames=new Set();
    for(const m of c.metrics){
      keysOnly(m,["name","column","min","max"],"Metric");
      if(typeof m.name!=="string"||!NAME.test(m.name)||metricNames.has(m.name))fail("Invalid or duplicate metric name.");
      metricNames.add(m.name);
      const f=colMap.get(m.column);
      if(!f||!["integer","decimal"].includes(f.type)||!f.required)fail("Metric must reference a required numeric column.");
      const a=parseUnits(m.min,f.scale||0),b=parseUnits(m.max,f.scale||0);
      if(a===null||b===null||a>b)fail("Metric requires valid fixed-point bounds.");
    }
    return c;
  }
  function inspect(csv, contract) {
    const c=validateContract(contract), records=parseCSV(csv), header=records[0], rows=records.slice(1);
    const patterns=new Map(), indexes=new Map(), seen=new Set(), invalidNumeric=new Set();
    const report={format:"driftgate-report-v1",contract:c.name,decision:"PASS",rows:rows.length,columns:header.length,issues:[],metrics:[],checks:{rowCount:owns(c,"rowCount"),primaryKey:true,strictOrder:c.strictOrder},note:"Samples contain CSV record numbers, not cell values."};
    function issue(code,severity,field=null,row=null){
      const key=JSON.stringify([code,field]);
      if(!patterns.has(key))patterns.set(key,{code,severity,field,count:0,records:[]});
      const p=patterns.get(key);p.count++; if(row!==null&&p.records.length<SAMPLE_LIMIT)p.records.push(row);
    }
    for(let i=0;i<header.length;i++){
      const h=header[i];
      if(!h.trim())issue("BLANK_HEADER","BLOCK",null,1);
      if(indexes.has(h))issue("DUPLICATE_HEADER","BLOCK",c.columns.some(f=>f.name===h)?h:null,1);
      indexes.set(h,i);
    }
    const expected=c.columns.map(f=>f.name);
    for(const f of expected)if(!indexes.has(f))issue("MISSING_COLUMN","BLOCK",f,1);
    const extras=header.filter(x=>!expected.includes(x));
    for(const _ of extras)issue("EXTRA_COLUMN",c.allowExtra?"REVIEW":"BLOCK",null,1);
    if(c.strictOrder&&expected.some((x,i)=>header[i]!==x))issue("COLUMN_ORDER","BLOCK",null,1);
    if(owns(c,"rowCount")&&(rows.length<c.rowCount.min||rows.length>c.rowCount.max))issue("ROW_COUNT","BLOCK");
    if(!rows.length)issue("NO_DATA","BLOCK");
    const headerBad=[...patterns.values()].some(p=>["BLANK_HEADER","DUPLICATE_HEADER","MISSING_COLUMN"].includes(p.code));
    const sums=new Map(c.metrics.map(m=>[m.name,0n]));
    let eligible=0;
    if(!headerBad){
      for(let r=0;r<rows.length;r++){
        const row=rows[r], record=r+2;
        if(row.length!==header.length){issue("ROW_WIDTH","BLOCK",null,record);for(const m of c.metrics)invalidNumeric.add(m.column);continue;}
        eligible++;
        for(const f of c.columns){
          const value=row[indexes.get(f.name)];
          if(!value.trim()){
            if(f.required){issue("REQUIRED_BLANK","BLOCK",f.name,record);invalidNumeric.add(f.name);}
            continue;
          }
          let units=null;
          if(f.type==="integer"||f.type==="decimal"){
            units=parseUnits(value,f.scale||0);
            if(units===null){issue("TYPE","BLOCK",f.name,record);invalidNumeric.add(f.name);continue;}
          }else if(f.type==="date"&&!validDate(value)){issue("TYPE","BLOCK",f.name,record);continue;}
          else if(f.type==="enum"&&!f.allowed.includes(value)){issue("ENUM","BLOCK",f.name,record);continue;}
          if(units!==null){
            if((owns(f,"min")&&units<parseUnits(f.min,f.scale||0))||(owns(f,"max")&&units>parseUnits(f.max,f.scale||0)))issue("VALUE_RANGE","BLOCK",f.name,record);
            for(const m of c.metrics)if(m.column===f.name)sums.set(m.name,sums.get(m.name)+units);
          }
          if((f.type==="string"||f.type==="enum")&&/^[\s]*[=+@-]/.test(value)) issue("FORMULA_LIKE_TEXT","REVIEW",f.name,record);
        }
        const values=c.primaryKey.map(k=>row[indexes.get(k)]);
        if(values.every(s=>s.trim())){
          // Numeric identities use their exact fixed-point value; textual identifiers retain spelling.
          const normalized=values.map((v,i)=>{
            const f=c.columns.find(x=>x.name===c.primaryKey[i]);
            const n=["integer","decimal"].includes(f.type)?parseUnits(v,f.scale||0):null;
            return n===null?v:n.toString();
          });
          const key=JSON.stringify(normalized);
          if(seen.has(key))issue("DUPLICATE_KEY","BLOCK",null,record);
          seen.add(key);
        }
      }
    }
    for(const m of c.metrics){
      const f=c.columns.find(x=>x.name===m.column), scale=f.scale||0, sum=sums.get(m.name);
      const incomplete=headerBad||!rows.length||invalidNumeric.has(m.column)||eligible!==rows.length;
      const status=incomplete?"UNAVAILABLE":sum<parseUnits(m.min,scale)||sum>parseUnits(m.max,scale)?"OUT_OF_RANGE":"IN_RANGE";
      report.metrics.push({name:m.name,column:m.column,status,total:incomplete?null:formatUnits(sum,scale),min:m.min,max:m.max});
      if(status==="OUT_OF_RANGE")issue("METRIC_RANGE","BLOCK",m.column);
      if(status==="UNAVAILABLE")issue("METRIC_UNAVAILABLE","BLOCK",m.column);
    }
    report.checks.rowsInspected=eligible;
    report.issues=[...patterns.values()];
    report.decision=report.issues.some(x=>x.severity==="BLOCK")?"BLOCK":report.issues.length?"REVIEW":"PASS";
    return report;
  }
  function parseContract(raw) {
    if(typeof raw!=="string"||new TextEncoder().encode(raw).length>256000)fail("Contract text exceeds 256000 UTF-8 bytes.");
    let c;try{c=JSON.parse(raw);}catch(_){fail("Contract must be valid JSON.");}
    return validateContract(c);
  }
  return {inspect,parseCSV,parseContract,decode,parseUnits,formatUnits,validDate,limits:{MAX_BYTES,MAX_ROWS,MAX_FIELD,MAX_COLUMNS}};
});
