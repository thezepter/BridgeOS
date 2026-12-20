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
   await page.waitForTimeout(290);
   await page.screenshot({path:out+'/panel-'+width+'.png',fullPage:true});
   const box=await page.locator('#keys').boundingBox();
   const footer=await page.locator('footer').boundingBox();
   const full=await page.locator('#full').boundingBox();
   assert.ok(full.x+full.width<=width);
   assert.ok(box.x+box.width<=width);
   if(width>=800) assert.ok(footer.y+footer.height<=height+1);
   if(width>=800) assert.ok(await page.locator('#down').isHidden(),'Default layout should fit '+width);
   await noOverlap();
   console.log(width,height,'Dashboard OK');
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

  const cell=id=>page.locator('#keys [data-uid="'+id+'"]');
  const pos=id=>cell(id).evaluate(el=>[el.style.gridColumn,el.style.gridRow]);
  async function noOverlap(){
    const boxes=await page.locator('#keys .tile').evaluateAll(nodes=>nodes.map(el=>el.getBoundingClientRect().toJSON()));
    for(const [i,r] of boxes.entries()){
      assert.ok(r.width>=44&&r.height>=44);
      for(const b of boxes.slice(i+1)) assert.ok(r.right<=b.left+.5||r.bottom<=b.top+.5||b.right<=r.left+.5||b.bottom<=r.top+.5);
    }
  }
  await tap('Systeme');
  await page.waitForTimeout(260);
  await page.screenshot({path:out+'/systems.png'});
  assert.equal(await cell('k0').getAttribute('aria-pressed'),'true');
  await cell('k0').tap();
  assert.equal(await cell('k0').getAttribute('aria-pressed'),'false');
  await tap('Anzug');
  await page.waitForTimeout(280);
  await page.screenshot({path:out+'/suit.png'});
  const suitText=await page.locator('main').innerText();
  assert.doesNotMatch(suitText,/VANGUARD|Wasserstoff|Quantum|Schilde|Hülle|PILOT|SCM|Reserven/i);
  assert.match(suitText,/Herzfrequenz/i);
  assert.equal(await page.locator('#keys img[src="/helmet.svg"]').count(),1);
  await tap('Tasten bearbeiten');
  await page.locator('#addPanel').tap();
  assert.equal(await page.locator('#actionList option[value="shields"]').count(),0);
  await page.locator('#editor .close').tap();
  await tap('Flug');
  const cdp=await page.context().newCDPSession(page);
  const event=(type,point)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:point?[point]:[]});
  async function move(from,to,touch=true){
    const src=await cell(from).boundingBox(), dst=await cell(to).boundingBox();
    if(touch){
      await event('touchStart',{x:src.x+23,y:src.y+24});
      await event('touchMove',{x:dst.x+23,y:dst.y+24});
      await page.locator('.destination').waitFor();
      await event('touchEnd');
    }else{
      await page.mouse.move(src.x+25,src.y+26);
      await page.mouse.down();
      await page.mouse.move(dst.x+25,dst.y+26,{steps:5});
      await page.mouse.up();
    }
    await page.locator('.ghost').waitFor({state:'detached'});
    assert.equal(await page.locator('dialog[open]').count(),0);
    await noOverlap();
  }
  const pos0=await pos('k0'), pos1=await pos('k1'), panel0=await pos('p0'), panel2=await pos('p2');
  const before=await cell('k0').boundingBox();
  await event('touchStart',{x:before.x+24,y:before.y+24});
  await event('touchMove',{x:before.x+180,y:before.y+24});
  await event('touchCancel');
  await page.locator('.ghost').waitFor({state:'detached'});
  assert.deepEqual(await pos('k0'),pos0);
  await move('k0','k1');
  assert.deepEqual(await pos('k0'),pos1);
  assert.deepEqual(await pos('k1'),pos0);
  await move('p0','p2',false);
  assert.deepEqual(await pos('p0'),panel2);
  assert.deepEqual(await pos('p2'),panel0);
  await move('k3','p0');
  assert.deepEqual((await pos('k3')).map(v=>parseInt(v)),panel2.map(v=>parseInt(v)));
  await page.locator('#undo').tap();
  assert.deepEqual(await pos('p0'),panel2);
  await page.locator('#addKey').tap();
  await page.locator('#actionList').selectOption('v_invoke_ping');
  await page.locator('#label').fill('Echo');
  await tap('Speichern');
  await page.locator('#addPanel').tap();
  await page.locator('#actionList').selectOption('shields');
  await page.locator('#label').fill('Deflektor');
  await tap('Speichern');
  await noOverlap();
  assert.equal(await page.locator('#keys button').count(),11);
  assert.equal(await page.locator('#keys article').count(),4);
  await page.getByText('Deflektor',{exact:true}).tap();
  await page.locator('#actionList').selectOption('hull');
  await page.locator('#label').fill('Panzerung');
  await page.locator('#size').selectOption('wide');
  await tap('Speichern');
  await page.waitForTimeout(250);
  await page.screenshot({path:out+'/editor.png'});
  await page.locator('#done').tap();
  await page.reload({waitUntil:'domcontentloaded'});
  await status('Demo');
  await page.getByText('Panzerung',{exact:true}).waitFor();
  await page.getByText('Echo',{exact:true}).waitFor();
  assert.deepEqual(await pos('k0'),pos1);
  assert.deepEqual(await pos('p0'),panel2);
  await page.setViewportSize({width:390,height:844});
  await page.waitForTimeout(100);
  await noOverlap();
  await page.locator('#down').tap();
  assert.ok(await page.locator('#viewport').evaluate(el=>el.scrollTop>0));
  await page.setViewportSize({width:1280,height:720});
  await page.waitForTimeout(100);
  assert.deepEqual(await pos('p0'),panel2);
  await tap('Optionen');
  await page.locator('#density').selectOption('large');
  await page.locator('#apply').tap();
  await noOverlap();
  await page.locator('#down').tap();
  await page.waitForFunction(()=>document.querySelector('#viewport').scrollTop>0);
  await tap('Optionen');
  await page.locator('#density').selectOption('compact');
  await page.locator('#apply').tap();
  await noOverlap();
  await tap('Optionen');
  await page.locator('#density').selectOption('normal');
  await page.locator('#theme').selectOption('blue');
  await page.locator('#blink').uncheck();
  await page.locator('#apply').tap();
  assert.equal(await page.locator('.lever').count(),0);
  assert.deepEqual((await pos('p0')).map(v=>parseInt(v)),[1,1]);
  await page.reload({waitUntil:'domcontentloaded'});
  await status('Demo');
  assert.equal(await page.locator('#theme').inputValue(),'blue');
  assert.equal(await page.locator('#blink').isChecked(),false);
  await noOverlap();
  await page.screenshot({path:out+'/blue.png'});
  await tap('Optionen');
  await page.locator('#theme').selectOption('sim');
  await page.locator('#apply').tap();
  assert.deepEqual(await pos('p0'),panel2);
  await tap('Tasten bearbeiten');
  await page.getByText('Panzerung',{exact:true}).tap();
  await tap('Entfernen');
  assert.equal(await page.locator('#keys article').count(),3);
  await page.locator('#undo').tap();
  assert.equal(await page.locator('#keys article').count(),4);
  await page.locator('#pack').tap();
  assert.deepEqual(await pos('p0'),panel0);
  page.once('dialog',d=>d.accept());
  await page.locator('#restore').tap();
  assert.equal(await page.locator('#keys button').count(),10);
  assert.equal(await page.locator('#keys article').count(),3);
  await page.locator('#done').tap();
  console.log('Touch and mouse drag, edit, profiles, reflow, undo and designs passed');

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
    localStorage.removeItem('bridgeos.layout.v2');
    localStorage.setItem('vector.keys.v1',JSON.stringify({'0-0':{id:'v_toggle_landing_system',label:'Landung',hold:0}}));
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
run().catch(e=>{console.error(e.stack, errors);process.exitCode=1;});
