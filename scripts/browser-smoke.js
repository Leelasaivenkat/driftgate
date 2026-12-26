/* Optional developer smoke test. Requires Playwright + a locally installed Chromium. */
"use strict";
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict"),{pathToFileURL}=require("node:url");
const {chromium}=require("playwright");
(async()=>{
  const root=path.resolve(__dirname,".."),browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true});
  const page=await browser.newPage({viewport:{width:1440,height:1100},deviceScaleFactor:1,acceptDownloads:true});
  const outbound=[];const errors=[];page.on("request",r=>{if(/^https?:/i.test(r.url()))outbound.push(r.url());});page.on("pageerror",e=>errors.push(e.message));
  let checks=0;
  const inspect=async(name,status)=>{
    await page.selectOption("#scenario",name);await page.click("#run");
    await page.waitForFunction(s=>document.querySelector("#decision").textContent===s,status);
    checks++;
  };
  try{
    await page.goto(pathToFileURL(path.join(root,"index.html")).href);
    await page.waitForSelector("#result[data-state=BLOCK]");
    assert.equal(await page.locator("#decision").textContent(),"BLOCK");assert.match(await page.locator("#metrics").textContent(),/47\.99/);checks++;
    const shot=process.env.DRIFTGATE_SCREENSHOT;
    if(shot)await page.screenshot({path:shot,fullPage:true});
    await inspect("healthy","PASS");assert.match(await page.locator("#metrics").textContent(),/480\.00/);
    await inspect("schemaBreak","BLOCK");assert.match(await page.locator("#issues").textContent(),/Required schema column absent/);
    await inspect("badValues","BLOCK");assert.match(await page.locator("#issues").textContent(),/Duplicate primary-key/);
    await inspect("extra","REVIEW");assert.match(await page.locator("#issues").textContent(),/Unexpected source column/);
    await page.fill("#csv","bad");assert.equal(await page.locator("#decision").textContent(),"READY");assert.ok(await page.locator("#download").isDisabled());checks++;
    await page.click("#run");await page.waitForSelector("#result[data-state=BLOCK]");checks++;
    await page.fill("#contract","{");await page.click("#run");await page.waitForSelector("#result[data-state=INVALID]");assert.ok(await page.locator("#download").isDisabled());checks++;
    await page.click("#reset");await page.waitForSelector("#result[data-state=BLOCK]");checks++;
    await page.setInputFiles("#csvFile",path.join(root,"examples/healthy.csv"));await page.waitForFunction(()=>document.querySelector("#summary").textContent.startsWith("File imported"));await page.click("#run");await page.waitForSelector("#result[data-state=PASS]");checks++;
    const [d]=await Promise.all([page.waitForEvent("download"),page.click("#download")]);
    const report=JSON.parse(fs.readFileSync(await d.path(),"utf8"));assert.equal(report.decision,"PASS");assert.equal(report.metrics[0].total,"480.00");checks++;
    await page.setInputFiles("#contractFile",{name:"invalid.json",mimeType:"application/json",buffer:Buffer.from([0xc0,0xaf])});await page.waitForSelector("#result[data-state=INVALID]");assert.equal(await page.locator("#contract").inputValue(),"");assert.ok(await page.locator("#download").isDisabled());checks++;
    // Untrusted contract text is rendered as text, never as markup.
    await page.click("#reset");await page.waitForSelector("#result[data-state=BLOCK]");
    const c=JSON.parse(await page.locator("#contract").inputValue());c.name='<img src="https://example.invalid/test" onerror="window.__dg=1">';
    await page.fill("#contract",JSON.stringify(c));await page.click("#run");await page.waitForSelector("#result[data-state=BLOCK]");assert.equal(await page.evaluate(()=>window.__dg),undefined);checks++;
    await page.setViewportSize({width:390,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));checks++;
    assert.deepEqual(outbound,[]);assert.deepEqual(errors,[]);checks++;
    console.log(JSON.stringify({checks,errors,outbound,engine:"Chromium",version:browser.version(),fixture:"local file:// index.html"}));
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
