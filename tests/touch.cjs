// Run with Node and playwright-core. Only launches this project's loopback demo.
const { chromium } = require('playwright-core');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { createInterface } = require('node:readline');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const out = process.env.QA_DIR || '.work';
fs.mkdirSync(out,{recursive:true});
const errors=[];
async function run(){
 const exe=process.argv[2]||'target/release/bridgeos.exe';
 const child=spawn(exe,['--no-open','--port','0'],{windowsHide:true});
 let browser;
 try {
  let link;
  for await (const line of createInterface({input:child.stdout})) {
    if(line.startsWith('http://127.0.0.1:')) {link=line;break;}
  }
  assert.ok(link);
  browser=await chromium.launch({headless:true});
  const page=await browser.newPage({viewport:{width:1440,height:900},hasTouch:true,locale:'de-DE'});
  page.setDefaultTimeout(4500);
  page.on('pageerror',e=>errors.push(String(e)));
  page.on('console',m=>{ if(m.type()==='error')errors.push(m.text()) });
  await page.goto(link,{waitUntil:'domcontentloaded'});
  const by=(name)=>page.getByRole('button',{name,exact:true});
  const tap=async name=>by(name).tap();
  const status=async text=>page.locator('#status').getByText(text,{exact:true}).waitFor();
  await status('Demo');
  assert.equal(await page.title(),'BridgeOS · Star Citizen');
  assert.equal(await page.locator('.brand').textContent(),'BridgeOS');
  await page.locator('.brand img').evaluate(img=>img.decode());
  assert.equal(await page.locator('#quit').textContent(),'BridgeOS beenden');
  assert.equal(await page.locator('#keys button').count(),10);
  assert.equal(new URL(page.url()).hash,'');
  for(const [width,height] of [[1440,900],[1920,1080],[2560,1440],[3072,1280],[1280,720],[1024,600],[800,480],[390,844]]) {
   await page.setViewportSize({width,height});
   await page.screenshot({path:out+'/panel-'+width+'.png',fullPage:true});
   const box=await page.locator('#keys').boundingBox();
   const footer=await page.locator('footer').boundingBox();
   const full=await page.locator('#full').boundingBox();
   assert.ok(full.x+full.width<=width);
   assert.ok(box.x+box.width<=width);
   if(width>=800) assert.ok(footer.y+footer.height<=height+1);
   console.log(width,height,'Tasten',Math.round(box.width/(width<760?2:5)),Math.round(box.height/(width<760?5:2)));
  }
  await page.setViewportSize({width:1280,height:720});
  await tap('Vollbild');
  await page.locator('html:fullscreen').waitFor();
  await tap('Vollbild');
  await page.locator('html:fullscreen').waitFor({state:'detached'});
  await page.getByText('Fahrwerk',{exact:true}).tap();
  await page.getByText(/Demo · Fahrwerk/).waitFor();
  for(const profile of ['Systeme','Taktik','Industrie','Anzug','Flug']) {
    await tap(profile);
    assert.equal(await by(profile).getAttribute('aria-pressed'),'true');
  }
  await tap('Auto');
  await tap('Tasten bearbeiten');
  await page.getByText('Fahrwerk',{exact:true}).tap();
  await page.getByLabel('Beschriftung').fill('Landung');
  await tap('Speichern');
  await tap('Tasten bearbeiten');
  await page.reload({waitUntil:'domcontentloaded'});
  await status('Demo');
  await page.getByText('Landung',{exact:true}).waitFor();
  assert.equal(await by('Auto').getAttribute('aria-pressed'),'false');
  // Simulate an upgrade in this isolated browser profile, keeping newer bindings.
  await page.evaluate(()=>{
    localStorage.setItem('vector.auto','off');
    localStorage.setItem('vector.keys.v1',localStorage.getItem('bridgeos.keys.v1'));
    localStorage.removeItem('bridgeos.auto');
    localStorage.removeItem('bridgeos.keys.v1');
  });
  await page.reload({waitUntil:'domcontentloaded'});
  await status('Demo');
  await page.getByText('Landung',{exact:true}).waitFor();
  assert.equal(await by('Auto').getAttribute('aria-pressed'),'false');
  assert.equal(await page.evaluate(()=>localStorage.getItem('bridgeos.auto')),'off');
  await page.evaluate(()=>localStorage.setItem('vector.keys.v1','{}'));
  await page.reload({waitUntil:'domcontentloaded'});
  await status('Demo');
  await page.getByText('Landung',{exact:true}).waitFor();
  await tap('Verbinden');
  await page.screenshot({path:out+'/connect.png'});
  await tap('Trennen');
  await status('Getrennt');
  assert.equal(await page.locator('#keys button:disabled').count(),10);
  await tap('Verbinden');
  await tap('Demo starten');
  await status('Demo');
  await tap('Verbinden');
  page.once('dialog',d=>d.accept());
  await tap('BridgeOS beenden');
  await status('Beendet');
  if(child.exitCode===null)await once(child,'exit');
  assert.equal(child.exitCode,0);
  assert.deepEqual(errors,[]);
  console.log('Touch QA passed');
 } finally {
  if(child.exitCode===null)child.kill();
  if(browser) await browser.close();
 }
}
run().catch(e=>{console.error(e.message, errors);process.exitCode=1;});
