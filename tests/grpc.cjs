// The ignored Rust test starts both loopback servers and checks the final RPC counters.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');

async function run(){
 const browser=await chromium.launch();
 try {
  const page=await browser.newPage({hasTouch:true,viewport:{width:1280,height:720}});
  page.setDefaultTimeout(7500);
  const errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  const tap=name=>page.getByRole('button',{name,exact:true}).tap();
  const status=text=>page.locator('#status').getByText(text,{exact:true}).waitFor();
  const connect=async (value,readOnly=false)=>{
    await page.locator('#link').tap();
    await page.getByLabel('Game Telemetry Passphrase').fill(value);
    await page.getByLabel('Nur anzeigen',{exact:false}).setChecked(readOnly);
    await tap('Mit Star Citizen verbinden');
  };
  await page.goto(process.env.MOCK_PANEL_URL,{waitUntil:'domcontentloaded'});
  await status('Demo');
  await connect('invalid');
  await status('Passphrase');
  await connect('test-only',true);
  await status('Live');
  await page.getByText('90%',{exact:true}).waitFor();
  assert.equal(await page.locator('#keys button:disabled').count(),10);
  assert.equal(await page.getByRole('button',{name:'Anzug',exact:true}).getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('#balance').textContent(),'1.234.567');
  await page.locator('#book').tap();
  await page.getByText('Ziel <A> mit 3 Kisten',{exact:true}).waitFor();
  assert.ok(await page.locator('#timeLeft').evaluate(e=>e.classList.contains('urgent')));
  await page.locator('[data-tab="past"]').tap();
  await page.locator('.visit').first().tap();
  await page.getByText('Ziel <A> mit 3 Kisten',{exact:true}).waitFor();
  await page.locator('#backList').tap();
  await page.locator('[data-tab="finance"]').tap();
  await page.getByText('Referenz',{exact:true}).waitFor();
  await page.locator('#closeBook').tap();
  await connect('test-only');
  await page.getByText('mobiGlas',{exact:true}).tap();
  await page.getByText('mobiGlas bestätigt',{exact:true}).waitFor();
  await tap('Tasten bearbeiten');
  await page.locator('#addPanel').tap();
  const catalog=await page.locator('#actionList option').evaluateAll(options=>options.map(t=>t.value));
  for(const id of process.env.MOCK_FIELDS.split(',')) assert.ok(catalog.includes(id),'Missing field '+id);
  await page.locator('#actionList').selectOption('player_name');
  await tap('Speichern');
  await page.getByText('Testpilot',{exact:true}).waitFor();
  await page.getByText('Inventar',{exact:true}).tap();
  await page.locator('#category').selectOption('scan');
  await page.locator('#actionList').selectOption('v_invoke_ping');
  await page.getByLabel('Haltedauer',{exact:false}).fill('300');
  await tap('Speichern');
  await tap('Tasten bearbeiten');
  await page.getByText('Ping',{exact:true}).tap();
  await page.getByText('Ping bestätigt',{exact:true}).waitFor();
  await status('Veraltet');
  assert.equal(await page.getByText('Testpilot',{exact:true}).count(),0);
  assert.equal(await page.locator('#balance').innerText(),'—');
  await page.locator('#book').tap();
  await page.getByText('Telemetrie veraltet',{exact:true}).waitFor();
  await page.locator('#closeBook').tap();
  assert.equal(await page.locator('#keys button:disabled').count(),10);
  assert.deepEqual(errors,[]);
  console.log('Touch → HTTP → gRPC checked');
 }finally{await browser.close();}
}
run().catch(e=>{console.error(e.message);process.exitCode=1;});
