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
 const local=fs.mkdtempSync(require('node:path').resolve(out,'demo-'));
 const child=spawn(exe,['--no-open','--port','0'],{windowsHide:true,env:{...process.env,LOCALAPPDATA:local}});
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
   await page.locator('#book').tap();
   await page.locator('#journal[open]').waitFor();
   assert.match(await page.locator('#bookBody').innerText(),/Area18/);
   assert.match(await page.locator('#timeLeft').innerText(),/^00:4[01-2]:/);
   assert.ok(await page.locator('#bookBody').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
   if(width===1280||width===390) await page.waitForTimeout(225);
   if(width===1280||width===390) await page.screenshot({path:out+'/mission-'+width+'.png'});
   await page.locator('[data-tab="finance"]').tap();
   await page.getByText('+358.500',{exact:true}).waitFor();
   assert.ok(await page.locator('#bookBody').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
   if(width===1280||width===390) await page.waitForTimeout(225);
   if(width===1280||width===390) await page.screenshot({path:out+'/finance-'+width+'.png'});
   await page.locator('#closeBook').tap();
   console.log(width,height,'Dashboard OK');
  }
  await page.setViewportSize({width:1280,height:720});
  assert.equal(await page.locator('#balance').textContent(),'12.458.720');
  await page.locator('#wallet').tap();
  await page.getByText('Archiv',{exact:true}).tap();
  await page.getByText('Keine Kontobewegungen').waitFor();
  await page.locator('[data-tab="past"]').tap();
  await page.getByText('Noch keine Aufträge erfasst').waitFor();
  await page.locator('#closeBook').tap();
  await tap('Optionen');
  await page.locator('#showBalance').uncheck();
  await page.locator('#apply').tap();
  await page.reload({waitUntil:'domcontentloaded'});
  await status('Demo');
  assert.ok(await page.locator('#wallet').isHidden());
  await page.locator('#book').tap();
  assert.ok(await page.locator('[data-tab="finance"]').isHidden());
  await page.locator('#closeBook').tap();
  await tap('Optionen');
  await page.locator('#showBalance').check();
  await page.locator('#apply').tap();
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
  await cell('k2').tap();
  assert.equal(await cell('k0').getAttribute('aria-pressed'),'mixed');
  assert.equal(await cell('k0').locator('.legend span').textContent(),'Gemischt');
  assert.equal(await cell('k1').getAttribute('aria-pressed'),'true');
  await cell('k2').tap();
  assert.equal(await cell('k0').getAttribute('aria-pressed'),'true');
  await cell('k0').tap();
  assert.equal(await cell('k0').getAttribute('aria-pressed'),'false');
  assert.equal(await cell('k1').getAttribute('aria-pressed'),'false');
  assert.equal(await cell('k2').getAttribute('aria-pressed'),'false');
  await cell('k0').tap();
  assert.equal(await cell('k2').getAttribute('aria-pressed'),'true');
  await tap('Anzug');
  await page.waitForTimeout(280);
  await page.screenshot({path:out+'/suit.png'});
  const suitText=await page.locator('main').innerText();
  assert.doesNotMatch(suitText,/VANGUARD|Wasserstoff|Quantum|Schilde|Hülle|PILOT|SCM|Reserven/i);
  assert.match(suitText,/Herzfrequenz/i);
  assert.equal(await page.locator('#keys img[src="/helmet.svg"]').count(),1);
  await tap('Tasten bearbeiten');
  await page.locator('#addPanel').tap();
  assert.equal(await page.locator('#actionList option[value="shields"]').count(),1);
  assert.equal(await page.locator('#actionList option').count(),146);
  assert.deepEqual(await page.locator('#size option').allTextContents(),['Automatisch','Manuell']);
  await page.locator('#category').selectOption({label:'Schiff & Schilde'});
  await page.locator('#search').fill('huelle');
  assert.equal(await page.locator('#actionList').inputValue(),'hull');
  await page.locator('#search').fill('kein Ergebnis xyz');
  assert.ok(await page.locator('#saveItem').isDisabled());
  await page.locator('#search').fill('');
  await page.locator('#category').selectOption('');
  await page.locator('#actionList').selectOption('craft');
  await tap('Speichern');
  assert.equal(await page.locator('#keys img[src="/ship.svg"]').count(),1);
  await page.locator('#undo').tap();
  await page.locator('#addPanel').tap();
  await page.locator('#actionList').selectOption('mission');
  await page.locator('#size').selectOption('manual');
  await page.locator('#columns').fill('4');
  await tap('Speichern');
  await page.locator('#done').tap();
  await page.locator('.missionTile').tap();
  await page.locator('#journal[open] .objective').waitFor();
  await page.locator('#closeBook').tap();
  await tap('Tasten bearbeiten');
  await page.locator('.missionTile').tap();
  await tap('Entfernen');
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
  await page.locator('#category').selectOption('Anzug');
  await page.locator('#search').fill('visor_wipe');
  assert.equal(await page.locator('#actionList').inputValue(),'visor_wipe');
  await page.locator('#category').selectOption('');
  await page.locator('#search').fill('v_invoke_ping');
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
  await page.locator('#size').selectOption('manual');
  await page.locator('#columns').fill('4');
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

  // Manual bounds, touch and mouse resizing, cancellation, migration and mixed instruments.
  await tap('Tasten bearbeiten');
  const span=async id=>(await pos(id)).map(v=>Number(v.split('span ')[1]));
  const manual=async id=>{
    await cell(id).tap();
    await page.locator('#size').selectOption('manual');
    await tap('Speichern');
    await cell(id).locator('.resizeGrip').waitFor();
  };
  async function resize(id,dx,dy,touch=false,cancel=false) {
    const grip=cell(id).locator('.resizeGrip');
    const r=await grip.boundingBox();
    const [sx,sy]=await page.locator('#keys').evaluate(el=>{
      const css=getComputedStyle(el);
      return [parseFloat(css.gridTemplateColumns)+parseFloat(css.columnGap),parseFloat(css.gridTemplateRows)+parseFloat(css.rowGap)];
    });
    const from={x:r.x+r.width-9,y:r.y+r.height-9};
    const to={x:from.x+sx*dx,y:from.y+sy*dy};
    if(touch){
      await event('touchStart',from);
      await event('touchMove',to);
    }else{
      await page.mouse.move(from.x,from.y);
      await page.mouse.down();
      await page.mouse.move(to.x,to.y,{steps:5});
    }
    await page.locator('.sizeMarker').waitFor();
    // Lift immediately so the following undo also tests fast touch gestures.
    if(touch) await event(cancel?'touchCancel':'touchEnd');
    else await page.mouse.up();
    await page.locator('.sizeMarker').waitFor({state:'detached'});
    assert.equal(await page.locator('dialog[open]').count(),0);
    await noOverlap();
  }
  await manual('p0');
  await resize('p0',1,-1,true,true);
  assert.deepEqual(await span('p0'),[3,3]);
  await resize('p0',1,-1,true);
  assert.deepEqual(await span('p0'),[4,2]);
  await page.locator('#undo').tap();
  assert.deepEqual(await span('p0'),[3,3]);
  await manual('k0');
  await resize('k0',1,-1);
  assert.deepEqual(await span('k0'),[2,1]);
  assert.ok(await cell('k0').evaluate(el=>el.classList.contains('lever')));
  await page.locator('#undo').tap();
  await manual('k3');
  await resize('k3',-1,1,true);
  assert.deepEqual(await span('k3'),[1,2]);
  await page.reload({waitUntil:'domcontentloaded'});
  await status('Demo');
  assert.deepEqual(await span('k3'),[1,2]);
  assert.ok(await page.locator('.resizeGrip').count()===0);
  await tap('Tasten bearbeiten');
  await cell('k3').tap();
  await page.locator('#size').selectOption('auto');
  await tap('Speichern');
  assert.deepEqual(await span('k3'),[2,1]);
  assert.ok(await cell('k3').locator('.resizeGrip').isHidden());
  await page.locator('#addPanel').tap();
  await page.locator('#category').selectOption('Instrumente');
  await page.locator('#actionList').selectOption('pulse');
  await page.locator('#size').selectOption('manual');
  await page.locator('#columns').fill('3');
  await page.locator('#rows').fill('2');
  await page.screenshot({path:out+'/picker.png'});
  await tap('Speichern');
  await page.waitForTimeout(300);
  const traces=await page.locator('#keys polyline').evaluateAll(nodes=>nodes.map(el=>el.getAttribute('points')));
  assert.equal(traces.length,2);
  assert.notEqual(traces[0],traces[1]);
  await page.locator('#addKey').tap();
  await page.locator('#category').selectOption('Systeme');
  await page.locator('#search').fill('v_power');
  await page.locator('#size').selectOption('manual');
  await page.screenshot({path:out+'/key-picker.png'});
  await page.locator('#editor .close').tap();
  await page.evaluate(()=>{
    const key='bridgeos.layout.v2',saved=JSON.parse(localStorage.getItem(key));
    for(const t of saved[0]) {
      delete t.dims;
      t.pos={};
      t.size=({k0:'button',k1:'lever',p0:'short',k3:'tall',k4:'wide'})[t.uid]||'auto';
    }
    localStorage.setItem(key,JSON.stringify(saved));
  });
  await page.reload({waitUntil:'domcontentloaded'});
  await status('Demo');
  assert.deepEqual(await span('k4'),[4,1]);
  assert.deepEqual(await span('p0'),[3,2]);
  assert.deepEqual(await span('k3'),[2,2]);
  assert.deepEqual(await span('k0'),[2,1]);
  assert.deepEqual(await span('k1'),[1,2]);
  await noOverlap();
  await tap('Tasten bearbeiten');
  page.once('dialog',d=>d.accept());
  await page.locator('#restore').tap();
  await page.locator('#done').tap();
  console.log('Manual dimensions, touch grip, mixed sources, migration and filters passed');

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
  assert.ok(!fs.existsSync(require('node:path').join(local,'BridgeOS','journal.jsonl')));
  // Open the packaged host on an isolated previously populated journal.
  // This is a separate process, a new port and a fresh browser origin.
  const path=require('node:path');
  const dir=path.join(local,'BridgeOS');
  fs.mkdirSync(dir,{recursive:true});
  const archive=path.join(dir,'journal.jsonl');
  const saved=Array.from({length:270},(_,i)=>({at:100000+i*1000,session:100000,
    balance:String(1000+i),delta:i?'1':null}));
  for(const [i,objective] of [[1,'Abholen'],[2,'Ausliefern']]){
    saved[i].visit=101000;
    saved[i].mission={id:'a',title:'Testauftrag',giver:'Test',objective,done:i-1,total:2,end:null};
  }
  const bytes=saved.map(e=>JSON.stringify(e)).join('\n')+'\n';
  fs.writeFileSync(archive,bytes);
  const reopened=spawn(exe,['--no-open','--port','0'],{windowsHide:true,env:{...process.env,LOCALAPPDATA:local}});
  try{
    let newLink;
    for await(const line of createInterface({input:reopened.stdout})){
      if(line.startsWith('http://127.0.0.1:')){newLink=line;break;}
    }
    assert.ok(newLink);
    await page.goto(newLink,{waitUntil:'domcontentloaded'});
    await status('Demo');
    await page.locator('#wallet').tap();
    await page.getByText('Archiv',{exact:true}).tap();
    await page.getByText('1.269 aUEC',{exact:true}).waitFor();
    assert.equal(await page.locator('#bookState').innerText(),'LOKAL');
    assert.equal(await page.locator('.stat').nth(2).locator('strong').innerText(),'+269');
    await page.locator('#bookDown').tap();
    assert.ok(await page.locator('#bookBody').evaluate(el=>el.scrollTop>0));
    await page.locator('[data-tab="past"]').tap();
    await page.locator('.visit').tap();
    assert.equal(await page.locator('.stepLine').count(),2);
    await page.getByText('Abholen',{exact:true}).waitFor();
    await page.locator('#closeBook').tap();
    await tap('Verbinden');
    page.once('dialog',d=>d.accept());
    await tap('BridgeOS beenden');
    if(reopened.exitCode===null) await once(reopened,'exit');
    assert.equal(fs.readFileSync(archive,'utf8'),bytes);
    assert.deepEqual(errors,[]);
  } finally {if(reopened.exitCode===null) reopened.kill();}
  console.log('Touch QA and on-disk journal passed');
 } finally {
  if(child.exitCode===null)child.kill();
  if(browser) await browser.close();
 }
}
run().catch(e=>{console.error(e.stack, errors);process.exitCode=1;});
