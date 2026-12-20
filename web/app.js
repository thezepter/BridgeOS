'use strict';
const $ = id => document.getElementById(id);
function put(el, value) {
  const text = value || '—';
  if (el.textContent !== text) el.textContent = text;
}
const glyphs = {
  link:'M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2',
  full:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  speed:'M3 19a10 10 0 1 1 18 0ZM12 15l5-8M6 13H4m4-4L6 7m6 1V5m6 8h2',
  bars:'M3 20v-6h4v6zm7 0V9h4v11zm7 0V4h4v16z',
  shield:'M12 2 3 6v5q1 7 9 11 8-4 9-11V6Z M12 6v11q5-3 5-8V8Z',
  hull:'M12 2 3 7v10l9 5 9-5V7ZM3 7l9 5 9-5m-9 5v10M8 5l9 5',
  pin:'M19 10q0 5-7 12Q5 15 5 10a7 7 0 1 1 14 0ZM9.5 10a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0',
  auto:'M20 9a8 8 0 0 0-14-3L3 9m0-5v5h5m-4 6a8 8 0 0 0 14 3l3-3m0 5v-5h-5',
  edit:'M3 17 17 3l4 4L7 21H3ZM14 6l4 4',
  target:'M4 12a8 8 0 1 1 16 0 8 8 0 1 1-16 0M1 12h6m10 0h6M12 1v6m0 10v6m0-11h.1',
  ship:'M12 2 3 20l9-5 9 5ZM12 9v6M9 21l3-2 3 2',
  lamp:'M12 5Q2 4 2 12t10 7ZM16 7l5-2m-5 7h6m-6 5 5 2',
  gear:'M6 3h12M9 3v6l3 3 3-3V3m-3 9v5M5 11h3l4 4 4-4h3M3 13v5h3v-5ZM18 13v5h3v-5ZM10 17v5h4v-5Z',
  vtol:'M3 12h18M6 9V2m-3 3 3-3 3 3m9 4V2m-3 3 3-3 3 3M5 16v4m4-4v6m6-6v6m4-6v4',
  tower:'M8 21h8M10 21l1-11h2l1 11M5 5h14l-2 5H7ZM12 5V2m-8 9q-3-3-1-7m17 7q3-3 1-7',
  power:'M12 2v10M7 5a9 9 0 1 0 10 0',
  engine:'M8 3h8l2 6 2 5H4l2-5ZM6 9h12M8 17l1 3m3-3v5m4-5-1 3',
  mode:'M2 7h16l-4-4m4 4-4 4M22 17H6l4-4m-4 4 4 4',
  radar:'M20 8a9 9 0 1 1-4-4M17 11a5 5 0 1 1-4-4M12 12 21 3M11 12h2',
  map:'M2 6l7-3 6 3 7-3v15l-7 3-6-3-7 3ZM9 3v15m6-12v15',
  door:'M2 20h20M4 20V6l3-3h10l3 3v14M12 3v17m-4-9v3m8-3v3',
  lock:'M5 10h14v11H5ZM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
  wave:'M8 7a7 7 0 0 0 0 10m8-10a7 7 0 0 1 0 10M5 4a11 11 0 0 0 0 16M19 4a11 11 0 0 1 0 16M10 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  eye:'M2 12Q12-3 22 12 12 27 2 12ZM8.5 12a3.5 3.5 0 1 0 7 0 3.5 3.5 0 1 0-7 0',
  laser:'M2 4h6l4 5-3 3-5-4Z M11 11l10 10M16 19l-1 3m4-6 3-1M15 5l4-3 3 7-4 2',
  chip:'M5 5h14v14H5ZM9 9h6v6H9ZM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3M19 9h3m-3 6h3',
  suit:'M5 17Q1 3 12 3t7 14l-3 4H8ZM5 9h14l-2 6H7ZM10 18h4',
  box:'M4 8h16v13H4ZM8 8V5a4 3 0 0 1 8 0v3M8 12h8v5H8Z',
  chat:'M3 4h18v13H11l-6 5v-5H3ZM7 9h10M7 12h6',
  wrench:'M21 5a6 6 0 0 1-7 8L6 21a2 2 0 1 1-3-3l8-8a6 6 0 0 1 8-7l-5 4 3 3Z',
  pulse:'M2 12h5l3-8 4 16 3-8h5',
  arrows:'M5 14 12 7l7 7M5 20l7-7 7 7',
  down:'M5 4l7 7 7-7M5 10l7 7 7-7',
  plus:'M4 12h16M12 4v16', minus:'M4 12h16',
};
function icon(key) {
  const el=document.createElementNS('http://www.w3.org/2000/svg','svg');
  el.setAttribute('viewBox','0 0 24 24');
  el.setAttribute('aria-hidden','true');
  el.classList.add('glyph');
  const path=document.createElementNS(el.namespaceURI,'path');
  path.setAttribute('d', glyphs[key] || glyphs.target);
  el.append(path);
  return el;
}
document.querySelectorAll('[data-icon]').forEach(i => i.replaceWith(icon(i.dataset.icon)));

// Each key maps to one action. Status text always comes from a game field.
const pages = [
  ['Flug','ship',[
    ['Fahrwerk','gear','v_toggle_landing_system','gear'],
    ['VTOL','vtol','v_vtol_toggle','vtol'],
    ['Beleuchtung','lamp','v_lights','lights'],
    ['Landefreigabe','tower','v_atc_request'],
    ['Flugbereit','power','v_flightready'],
    ['Flugmodus','mode','v_master_mode_cycle','master_mode'],
    ['Antrieb','engine','v_power_toggle_thrusters','pwr_engines'],
    ['Ping','wave','v_invoke_ping'],
    ['Scanmodus','radar','v_set_scan_mode'],
    ['Sternenkarte','map','v_starmap'],
  ]],
  ['Systeme','chip',[
    ['Hauptstrom','power','v_power_toggle','pwr_all'],
    ['Schilde','shield','v_power_toggle_shields','pwr_shields'],
    ['Waffenstrom','target','v_power_toggle_weapons','pwr_weapons'],
    ['Türen','door','v_toggle_all_doors','doors_open'],
    ['Verriegelung','lock','v_toggle_all_doorlocks','doors_lock'],
    ['Gekoppelt','link','v_ifcs_vector_decoupling_toggle','ifcs_coupled'],
    ['G-Safe','shield','v_ifcs_toggle_gforce_safety','ifcs_g_safe'],
    ['Limiter','speed','v_ifcs_speed_limiter_toggle','ifcs_speed_limiter'],
    ['Stabilität','pulse','v_ifcs_stability_toggle','ifcs_stability'],
    ['ESP','target','v_ifcs_toggle_esp','ifcs_esp'],
  ]],
  ['Taktik','target',[
    ['SCM','target','v_master_mode_set_scm'],['Navigation','ship','v_master_mode_set_nav'],
    ['Waffenmodus','full','v_set_guns_mode'],['Quantum','wave','v_set_quantum_mode'],
    ['Quantum-Antrieb','engine','v_toggle_qdrive_engagement','qt_state'],
    ['Gimbal-Lock','lock','v_weapon_gimbals_state_toggle','wpn_gimbal'],
    ['Staffelfeuer','bars','v_weapon_staggered_fire_toggle','wpn_stagger'],
    ['Lag-PIP','target','v_weapon_pip_toggle_lead_lag','wpn_lag_pip'],
    ['Ziellinien','full','v_weapon_pip_prec_line_toggle','wpn_prec_lines'],
    ['Nachtsicht','eye','v_light_amplification_toggle','light_amp'],
  ]],
  ['Industrie','wrench',[
    ['Bergbau','laser','v_set_mining_mode'],['Lasertyp','mode','v_toggle_mining_laser_type'],
    ['Bergung','wrench','v_set_salvage_mode'],['Bergungsarme','link','v_salvage_focus_all_heads'],
    ['Andocken','tower','v_toggle_docking_request'],['Scannen','radar','v_scanning_trigger_scan'],
    ['Fokus +','plus','v_inc_scan_focus_level'],['Fokus −','minus','v_dec_scan_focus_level'],
    ['Abstand +','arrows','v_salvage_increase_beam_spacing'],['Abstand −','down','v_salvage_decrease_beam_spacing'],
  ]],
  ['Anzug','suit',[
    ['mobiGlas','chip','mobiglas'],['Inventar','box','pc_pit_inventory'],
    ['Helm','suit','toggleEquipHelmet'],['Visier wischen','eye','visor_wipe'],
    ['Taschenlampe','lamp','toggle_flashlight'],['Sternenkarte','map','v_starmap'],
    ['Kanal wechseln','wave','foip_cyclechannel'],['Grüßen','chat','emote_greet'],
    ['Salutieren','suit','emote_salute'],['Zeigen','target','emote_point'],
  ]],
];
const presets = new Map(pages.flatMap(p=>p[2]).map(k=>[k[2],k]));
const storageKey='bridgeos.keys.v1';
// Migrate only preferences. Authentication is always scoped to the new session.
for (const name of ['keys.v1','auto']) {
  const key='bridgeos.'+name;
  const legacy=localStorage.getItem('vector.'+name);
  if(legacy!==null && localStorage.getItem(key)===null) localStorage.setItem(key,legacy);
}
let saved={};
try { saved=JSON.parse(localStorage.getItem(storageKey)) || {}; } catch {}
let page=0, edit=false, follow=localStorage.getItem('bridgeos.auto')!=='off', selected=0;
let state={status:'start',data:{},epoch:-1}, actions=new Map(), profileContext='';
let info={}, busy=false, closed=false, toastTimer, lastFrame=Date.now(), streamController;
const secret=location.hash.slice(1) || sessionStorage.getItem('bridgeos.session');
if (location.hash) {
  history.replaceState(null,'','/');
  sessionStorage.setItem('bridgeos.session',secret);
}
const statusText={
  start:'Start',demo:'Demo',live:'Live',stale:'Veraltet',offline:'Offline',off:'Getrennt',
  connecting:'Verbinde',waiting:'Warte',rejected:'Passphrase',lost:'Kein Signal',expired:'Abgelaufen',closed:'Beendet',
};
const help={
  start:'Verbindung wird aufgebaut.',demo:'Simulierte Werte. Tastendrücke bleiben im Panel.',
  live:'Telemetrie verbunden.',stale:'Seit 5 Sekunden keine neuen Daten. Tasten gesperrt.',
  offline:'Spiel nicht erreichbar. BridgeOS versucht es erneut.',off:'Telemetrie getrennt. Verbinden oder Demo starten.',
  connecting:'Verbindung zu Star Citizen wird aufgebaut.',waiting:'Warte auf erste Telemetriedaten.',
  rejected:'Passphrase abgelehnt. Bitte erneut aus dem Spiel kopieren.',
  lost:'Verbindung zu BridgeOS unterbrochen. Versuche es erneut.',
  expired:'Sitzungslink ungültig. Aktuellen Link aus dem BridgeOS-Fenster öffnen.',
  closed:'BridgeOS wurde beendet. Dieses Fenster kann geschlossen werden.',
};
function toast(text) {
  clearTimeout(toastTimer);
  put($('toast'),text);
  $('toast').hidden=false;
  toastTimer=setTimeout(()=>$('toast').hidden=true,2400);
}
async function request(path,body,signal) {
  const headers={Authorization:'Bearer '+secret};
  if(body) headers['Content-Type']='application/json';
  const r=await fetch('/api/'+path,{method:body?'POST':'GET',headers,body:JSON.stringify(body),signal,cache:'no-store'});
  if(!r.ok) {
    if(r.status===401) throw new Error('expired');
    throw new Error((await r.text()).slice(0,120) || 'Verbindung fehlgeschlagen');
  }
  return r;
}
function make(tag,parent,txt) {
  const node=document.createElement(tag);
  if(txt) node.textContent=txt;
  parent.append(node);
  return node;
}
function binding(slot) {
  const standard=pages[page][2][slot], custom=saved[page+'-'+slot];
  if (!custom || typeof custom.id!=='string') return [...standard,0];
  const known=presets.get(custom.id);
  return [custom.label,known?.[1]||'target',custom.id,known?.[3],custom.hold||0];
}
function choose(n) {
  page=n;
  $('keys').replaceChildren();
  [...$('profiles').children].forEach((el,i)=>el.setAttribute('aria-pressed',String(i===page)));
  pages[page][2].forEach((_,i)=>{
    const [label,glyph,id]=binding(i);
    const btn=make('button',$('keys'));
    btn.title=id;
    btn.append(icon(glyph));
    make('b',btn,label);
    make('span',btn);
    btn.onclick=()=>activate(i,btn);
  });
  renderKeys();
}
pages.forEach(([name,glyph],i)=>{
  const tab=make('button',$('profiles'));
  tab.append(icon(glyph),name);
  tab.onclick=()=>{ choose(i);instruments(state.data); };
});
function autoProfile() {
  const d=state.data;
  if(!follow || edit || $('editor').open || !d.locomotion) return;
  const context=[d.locomotion,d.crew_role,d.operator_mode].join('/');
  if(context===profileContext) return;
  profileContext=context;
  if(/EVA|ON_FOOT|ON FOOT/.test(context)) choose(4);
  else if(/MINING|SALVAGE|SCANNING/.test(context)) choose(3);
  else if(/GUNNER|TURRET|COMBAT|MISSILE/.test(context)) choose(2);
  else if(/CREW/.test(context)) choose(1);
  else choose(0);
}
const words={
  ON:'Ein',OFF:'Aus',RETRACTED:'Eingefahren',DEPLOYED:'Ausgefahren',RETRACTING:'Fährt ein',
  DEPLOYING:'Fährt aus',LOCKED:'Verriegelt',UNLOCKED:'Entriegelt',OPENED:'Offen',CLOSED:'Zu',
  NAVIGATION:'NAV',IDLE:'Bereit',FLIGHT:'Flug',SEATED:'Sitz',ON_FOOT:'Zu Fuß',SCANNING:'Scan',
  MINING:'Bergbau',SALVAGE:'Bergung',INACTIVE:'Inaktiv',COMBAT:'Kampf',QUANTUM_NAVIGATION:'Quantum',
  'N/I':'Nicht verbaut',
};
function renderKeys(){
  [...$('keys').children].forEach((btn,i)=>{
    const [,,id,field,hold]=binding(i);
    const value=state.data[field];
    const demo=state.status==='demo';
    const enabled=state.ready && actions.has(id) && value!=='N/I';
    btn.disabled=!edit && !demo && !enabled;
    btn.classList.toggle('on',['ON','DEPLOYED','LOCKED','OPENED'].includes(value));
    const text=words[value] || value || (hold?hold+' ms':'Auslösen');
    put(btn.lastChild,edit?'Bearbeiten':(btn.disabled&&!value?'Gesperrt':text));
  });
}
async function activate(i,btn) {
  if(edit) return startEdit(i);
  if(busy || btn.disabled) return;
  const [name,,id,,hold]=binding(i);
  if(state.status==='demo') return toast('Demo · '+name+' · keine Spielaktion');
  if(!state.ready || !actions.has(id)) return;
  busy=true;
  btn.classList.add('pending');
  try {
    await request('press',{epoch:state.epoch,id,hold});
    toast(name+' bestätigt');
  } catch(e) { toast(e.message); }
  finally { btn.classList.remove('pending'); busy=false; }
}
$('auto').setAttribute('aria-pressed',String(follow));
$('auto').onclick=()=>{
  follow=!follow;
  localStorage.setItem('bridgeos.auto',follow?'on':'off');
  $('auto').setAttribute('aria-pressed',String(follow));
  profileContext='';
  autoProfile();
  toast(follow?'Automatischer Profilwechsel aktiv':'Manuelle Profilwahl');
};
$('edit').onclick=()=>{
  edit=!edit;
  $('edit').setAttribute('aria-pressed',String(edit));
  $('keys').classList.toggle('editing',edit);
  renderKeys();
  toast(edit?'Taste zum Bearbeiten wählen':'Bearbeitung beendet');
};
function startEdit(i) {
  selected=i;
  const [name,,id,,hold]=binding(i);
  const list=$('actionList');
  list.replaceChildren();
  const ids=new Set([id,...presets.keys(),...actions.keys()]);
  for(const key of ids) {
    const text=presets.get(key)?.[0] || key;
    list.add(new Option(text+(text!==key?' · '+key:''),key));
  }
  list.value=id;
  $('label').value=name;
  $('hold').value=hold;
  $('duration').hidden=!actions.get(id)?.holdable;
  $('editor').showModal();
}
$('actionList').onchange=()=>{
  const id=$('actionList').value;
  $('label').value=(presets.get(id)?.[0]||id.replace(/^v_/,'').replaceAll('_',' ')).slice(0,22);
  $('duration').hidden=!actions.get(id)?.holdable;
  $('hold').value=0;
};
function save(item) {
  const key=page+'-'+selected;
  if(item) saved[key]=item; else delete saved[key];
  try { localStorage.setItem(storageKey,JSON.stringify(saved)); }
  catch { toast('Nur für diese Sitzung gespeichert'); }
  $('editor').close();
  choose(page);
}
$('reset').onclick=()=>save(null);
$('assign').onsubmit=e=>{
  e.preventDefault();
  const label=$('label').value.trim();
  if(label) save({id:$('actionList').value,label,hold:$('duration').hidden?0:Number($('hold').value)});
};

let instrumentKind, points=[], lastPlot=0, meters=[], metrics=[];
function instruments(d) {
  const personal = page===4 || (!d.veh_name && d.heart_rate);
  const kind=personal?'suit':page===2?'combat':'pilot';
  if(kind!==instrumentKind) {
    instrumentKind=kind;
    points=[]; lastPlot=0;
    put($('instrument'),personal?'Herzfrequenz':'Geschwindigkeit');
    put($('unit'),personal?'BPM':'m/s');
    put($('resourceTitle'),personal?'Vitalwerte':'Reserven');
    $('metrics').replaceChildren();
    $('gauges').replaceChildren();
    const readings=personal?[['body_temp','Körper'],['gravity','Schwerkraft'],['crime_stat','CrimeStat']]:
      page===2?[['wpn_ready_count','Bereit'],['wpn_decoys','Täuschkörper'],['wpn_noise','Störfelder']]:
      [['alt','Höhe'],['heading','Kurs'],['g_current','G-Kraft']];
    metrics=readings.map(([id,label])=>{
      const wrap=make('div',$('metrics'));
      make('small',wrap,label);
      return [id,make('b',wrap)];
    });
    const tanks=personal?[['oxygen','Blutsauerstoff'],['health','Gesundheit'],['thirst','Flüssigkeit']]:
      [['h2_fuel','Wasserstoff'],['qt_fuel','Quantum'],['boost','Boost']];
    meters=tanks.map(([id,label])=>{
      const wrap=make('div',$('gauges'));
      make('span',wrap,label);
      const n=make('b',wrap);
      const bar=make('div',wrap);
      bar.className='track';
      return [id,n,make('div',bar)];
    });
    if(state.status==='demo'&&!personal) {
      points=Array.from({length:80},(_,i)=>214+11*Math.sin((i-80)*.105)+4*Math.sin((i-80)*.26));
    }
  }
  for(const [id,n] of metrics) put(n,d[id]);
  for(const [id,n,bar] of meters) {
    put(n,d[id]);
    const val=parseFloat(d[id]);
    bar.style.width=(Number.isFinite(val)?Math.min(100,Math.max(0,val)):0)+'%';
    bar.parentElement.parentElement.classList.toggle('low',val<=20);
  }
  const speed=parseFloat(personal?d.heart_rate:d.speed);
  put($('speed'),Number.isFinite(speed)?(speed>=100000?speed.toExponential(1):String(Math.round(speed))):'—');
  const now=performance.now();
  if (now-lastPlot>180 || !lastPlot || !Number.isFinite(speed)) {
    lastPlot=now;
    if(Number.isFinite(speed)) points.push(speed); else points=[];
    if(points.length>80) points.shift();
    const min=Math.min(...points)-5, max=Math.max(...points)+5;
    const plot=points.map((v,i)=>(i?'L':'M')+((80-points.length+i)*300/79).toFixed(1)+' '+(46-(v-min)/(max-min)*44).toFixed(1)).join('');
    $('line').setAttribute('d',plot);
    $('area').setAttribute('d',points.length?plot+'L300 48H'+((80-points.length)*300/79)+'Z':'');
  }
  put($('ship'),d.veh_name || (personal?'Anzug':d.context||'Kein Schiff'));
  put($('mode'),words[d.master_mode]||d.master_mode||d.locomotion||'—');
  put($('shields'),d.shields); put($('hull'),d.hull);
  put($('location'),[...new Set([d.location_system,d.location].filter(Boolean))].join('  /  '));
}
function render() {
  const d=state.data;
  document.body.dataset.status=state.status;
  put($('status'),statusText[state.status]);
  put($('link').lastChild,info.local&&['demo','off','start','rejected'].includes(state.status)?'Verbinden':'Verbindung');
  $('link').setAttribute('aria-label',$('link').lastChild.textContent);
  let message=help[state.status];
  if(state.status==='live') {
    message=d.context || (!actions.size?'Nur Anzeige · keine Aktionen vom Spiel gemeldet':
      d.mission || (d.qt_dest?'Quantum · '+d.qt_dest+'  '+(d.qt_dist||'')+'  '+(d.qt_eta||''):'Telemetrie verbunden'));
  }
  put($('details'),message);
  if(window.bridgeOSDesktop && !playing && state.status==='live') message='Für Touch ohne Fokuswechsel oben Spielmodus wählen';
  if(playing && probeResult) message=probeResult;
  put($('message'),edit?'Bearbeitung aktiv · Taste wählen, mit dem Stift beenden':message);
  put($('context'),[d.crew_role,words[d.operator_mode]||d.operator_mode,d.fps].filter(Boolean).join('  /  '));
  autoProfile();
  instruments(d);
  renderKeys();
}
async function incoming(frame) {
  lastFrame=Date.now();
  const changed=frame.epoch!==state.epoch;
  if(changed) {
    actions.clear();
    instrumentKind=undefined;
    profileContext='';
    if($('editor').open) $('editor').close();
  }
  state=frame;
  render();
  if(changed && ['waiting','live','stale'].includes(state.status)) {
    const list=await (await request('actions')).json();
    if(state.epoch===frame.epoch) {
      actions=new Map(list.map(a=>[a.id,a]));
      render();
    }
  }
}
async function receive() {
  while(!closed) {
    streamController=new AbortController();
    try {
      info=await (await request('info',undefined,streamController.signal)).json();
      $('admin').hidden=!info.local;
      if(info.pairing) {
        $('tablet').hidden=false;
        $('qr').src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(info.pairing.qr);
        put($('fingerprint'),info.pairing.fingerprint);
      }
      lastFrame=Date.now();
      const reader=(await request('stream',undefined,streamController.signal)).body.getReader();
      const decoder=new TextDecoder();
      let buffer='';
      while(!closed) {
        const {value,done}=await reader.read();
        if(done) break;
        buffer+=decoder.decode(value,{stream:true});
        const lines=buffer.split('\n');
        buffer=lines.pop();
        if(lines.length) await incoming(JSON.parse(lines[lines.length-1]));
      }
    } catch(e) {
      if(e.message==='expired') {
        await incoming({status:'expired',data:{},epoch:-1});
        return;
      }
    } finally {streamController.abort();}
    if(closed) break;
    await incoming({status:'lost',data:{},epoch:-1});
    await new Promise(resolve=>setTimeout(resolve,1500));
  }
}
$('link').onclick=()=>$('connection').showModal();
document.querySelectorAll('.close').forEach(b=>b.onclick=()=>b.closest('dialog').close());
$('connection').onclose=()=>{ $('passphrase').value=''; };
async function switchMode(mode) {
  const passphrase=mode==='live'?$('passphrase').value:'';
  $('passphrase').value='';
  try {
    await request('connect',{mode,passphrase,read_only:$('readOnly').checked});
    $('connection').close();
  } catch(e) { put($('details'),e.message); }
}
$('connect').onsubmit=e=>{ e.preventDefault();switchMode('live'); };
$('off').onclick=()=>switchMode('off');
$('demo').onclick=()=>switchMode('demo');
$('quit').onclick=async()=>{
  if (!confirm('BridgeOS und alle Panel-Verbindungen beenden?')) return;
  try {
    await request('quit',{});
    closed=true;
    streamController.abort();
    $('connection').close();
    sessionStorage.removeItem('bridgeos.session');
    await incoming({status:'closed',data:{},epoch:-1});
    $('link').disabled=true;
  } catch(e) { toast(e.message); }
};
// In desktop play mode the native parent receives input. WebView2 stays
// disabled for OS input, so it cannot ask Windows for keyboard focus.
let playing=false, probeResult='';
if(window.bridgeOSDesktop) {
  const contacts=new Map();
  $('probeOptions').hidden=false;
  $('probe').onchange=()=>{
    window.ipc.postMessage($('probe').checked?'probe-on':'probe-off');
    probeResult='';
  };
  window.bridgeOSProbe=summary=>{
    if(!playing || !$('probe').checked) return;
    probeResult=summary;
    $('message').classList.add('probing');
    put($('message'),summary);
  };
  function clearContact(id) {
    const item=contacts.get(id);
    if(item) {
      item.btn.classList.remove('touching');
      clearTimeout(item.timer);
      contacts.delete(id);
    }
    return item;
  }
  window.bridgeOSMode=(enabled,failed=false)=>{
    for(const id of contacts.keys()) clearContact(id);
    playing=enabled;
    probeResult='';
    $('message').classList.remove('probing');
    if(playing && edit) $('edit').click();
    $('edit').hidden=playing;
    $('link').hidden=playing;
    document.body.classList.toggle('playing',playing);
    const name=playing?'Spielmodus beenden':'Spielmodus';
    const label=$('full').lastElementChild;
    label.hidden=false;
    put(label,name);
    $('full').title=playing?'Zurück zur Einrichtung':'Vollbild ohne Fokuswechsel';
    $('full').setAttribute('aria-label',name);
    $('full').setAttribute('aria-pressed',String(playing));
    if(failed) toast('Spielmodus konnte nicht aktiviert werden');
    else if(playing) toast('Fokusschutz aktiv · Jetzt zum Spiel wechseln');
    render();
  };
  window.bridgeOSContact=(phase,id,x,y)=>{
    const start=clearContact(id);
    if(!playing || phase==='cancel' || x<0 || y<0 || x>=1 || y>=1) return;
    const btn=document.elementFromPoint(x*innerWidth,y*innerHeight)?.closest('button');
    if(!btn || btn.disabled || !btn.matches('#keys button,#profiles button,#auto,#full')) return;
    if(phase==='down') {
      btn.classList.add('touching');
      contacts.set(id,{btn,epoch:state.epoch,timer:setTimeout(()=>clearContact(id),4000)});
    } else if(phase==='up' && start?.btn===btn && start.epoch===state.epoch) {
      // Changing profile, session or button between down and up cancels a tap.
      btn.click();
    }
  };
  window.ipc.postMessage('ready');
}
$('full').onclick=async()=>{
  if(window.bridgeOSDesktop) {
    window.ipc.postMessage(playing?'leave':'enter');
    return;
  }
  try {
    if(document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {toast('Für Vollbild im Browser F11 verwenden.');}
};
function tick() {
  put(document.querySelector('time'),new Date().toLocaleTimeString('de-DE'));
  if(!closed && Date.now()-lastFrame>6000) streamController?.abort();
}
window.addEventListener('keydown',e=>{ if(e.repeat && (e.key==='Enter'||e.key===' ')) e.preventDefault(); });
choose(0);
render();
tick();
setInterval(tick,1000);
receive();
