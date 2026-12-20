'use strict';

// Dashboard documents contain only local preferences. A key never carries
// an action epoch, a passphrase or a cached game state.
const grid=$('keys'), viewport=$('viewport');
const layoutKey='bridgeos.layout.v2', settingsKey='bridgeos.preferences.v1';
const shipFields={
  speed:'Geschwindigkeit',alt:'Höhe',heading:'Kurs',vsi:'Steigrate',g_current:'G-Kraft',
  shields:'Schilde',hull:'Hülle',shield_front:'Schild vorn',shield_back:'Schild hinten',
  shield_left:'Schild links',shield_right:'Schild rechts',h2_fuel:'Wasserstoff',qt_fuel:'Quantum',boost:'Boost',
  master_mode:'Flugmodus',operator_mode:'Operator',crew_role:'Rolle',veh_name:'Schiff',
  wpn_ready_count:'Waffen bereit',wpn_decoys:'Täuschkörper',wpn_noise:'Störfelder',
  qt_dest:'Quantum-Ziel',qt_dist:'Entfernung',qt_eta:'Ankunft',qt_state:'Quantum-Antrieb',
};
const suitFields={
  heart_rate:'Herzfrequenz',oxygen:'Blutsauerstoff',health:'Gesundheit',thirst:'Flüssigkeit',
  hunger:'Nahrung',body_temp:'Körpertemperatur',gravity:'Schwerkraft',crime_stat:'CrimeStat',locomotion:'Bewegung',
};
const sets=[
  {flight:'Flugdaten',craft:'Schiffsstatus',stores:'Reserven'},
  {pulse:'Herzfrequenz',suit:'Anzug',vitals:'Vitalwerte'},
];
const toggles=['v_toggle_landing_system','v_vtol_toggle','v_lights','v_power_toggle_thrusters'];
const isKey=item=>item.kind==='key';
const isGroup=id=>sets.some(set=>Object.hasOwn(set,id));
const panels=n=>({...sets[Number(n===4)],...(n===4?suitFields:shipFields),location:'Standort',location_system:'System',fps:'Bildrate',mission:'Aktiver Auftrag'});
const nameOf=(id,key)=>key?(presets.get(id)?.[0]||id.replace(/^v_/,'').replaceAll('_',' ')).slice(0,22):panels(page)[id];
function defaults(n,migrate=false) {
  const keys=pages[n][2].map(([label,,target],i)=>{
    const old=migrate?saved[n+'-'+i]:null;
    const valid=typeof old?.id==='string' && old.id;
    return {uid:'k'+i,kind:'key',target:valid?old.id:target,
      label:valid&&typeof old.label==='string'?old.label.slice(0,22):label,
      hold:valid?Number(old.hold)||0:0,size:'auto',pos:{}};
  });
  const panels=Object.entries(sets[Number(n===4)]).map(([target,label],i)=>
    ({uid:'p'+i,kind:'panel',target,label,size:'auto',pos:{}}));
  return [...keys,...panels];
}
function readLocal(key) {
  try {return JSON.parse(localStorage.getItem(key)) || {};} catch {return {};}
}
function persist(key,value) {
  try {localStorage.setItem(key,JSON.stringify(value));}
  catch {toast('Nur für diese Sitzung gespeichert');}
}
function validProfile(items,n) {
  return Array.isArray(items) && items.every(t=>t && typeof t.uid==='string' &&
    typeof t.label==='string' && typeof t.target==='string' && t.pos && typeof t.pos==='object' &&
    (isKey(t) || (t.kind==='panel' && Object.hasOwn(panels(n),t.target)))) &&
    new Set(items.map(t=>t.uid)).size===items.length;
}
const stored=readLocal(layoutKey);
const layouts=pages.map((_,n)=>validProfile(stored[n],n)?stored[n]:defaults(n,true));
const undoStack=pages.map(()=>[]);
const options=readLocal(settingsKey);
const prefs={
  theme:options.theme==='blue'?'blue':'sim',
  density:['compact','large'].includes(options.density)?options.density:'normal',
  brightness:Math.min(120,Math.max(45,Number(options.brightness)||100)),blink:options.blink!==false,showBalance:options.showBalance!==false,
};
const sim=()=>prefs.theme==='sim';
const items=()=>layouts[page];
const nodes=new Map();
let cells=new Map(), cols=10, row=0, gap=0, drag=null;
const viewKey=()=>prefs.theme+'-'+cols;
const fitsLever=id=>{
  const field=presets.get(id)?.[3];
  return field && !['master_mode','qt_state'].includes(field);
};
const lever=item=>sim() && isKey(item) && fitsLever(item.target) &&
  (item.size==='lever'||(item.size==='auto'&&toggles.includes(item.target)));
function shape(t) {
  if(lever(t)) return {w:1,h:2};
  if(!isKey(t) && isGroup(t.target)) {
    const center=['craft','suit'].includes(t.target);
    return {w:cols<6?cols:t.size==='wide'?Math.min(cols,6):center?4:3,
      h:t.size==='tall'?4:t.size==='short'?2:sim() && cols===10?3:2};
  }
  return {w:Math.min(cols,!isKey(t)&&t.target==='mission'?({wide:6,small:2}[t.size]||4):t.size==='wide'?4:2),h:t.size==='tall'?2:1};
}
// Retain unaffected positions. Equal shapes can trade places, while mixed
// sizes are packed into the first vacancies around the dragged rectangle.
function plan(forced) {
  const placed=new Map(), occupied=[];
  const place=(t,at)=>{
    if(!Array.isArray(at)) return false;
    const [x,y]=at, {w,h}=shape(t);
    if(!Number.isInteger(x)||!Number.isInteger(y)||x<0||x+w>cols||y<0||y>items().length*4+10) return false;
    const bits=((1<<w)-1)<<x;
    for(let i=y;i<y+h;i++) if(occupied[i]&bits) return false;
    for(let i=y;i<y+h;i++) occupied[i]|=bits;
    placed.set(t.uid,{x,y,w,h});
    return true;
  };
  if(forced) place(forced.item,forced.at);
  const old=forced?cells.get(forced.item.uid):null;
  for(const t of items()) {
    if(placed.has(t.uid)) continue;
    const c=forced?cells.get(t.uid):null;
    if(!place(t,c?[c.x,c.y]:t.pos[viewKey()]) && old && c?.w===old.w && c.h===old.h)
      place(t,[old.x,old.y]);
  }
  const priority=t=>!isKey(t)&&isGroup(t.target)?0:lever(t)?1:2;
  for(const t of [...items()].sort((a,b)=>priority(a)-priority(b))) {
    if(placed.has(t.uid)) continue;
    for(let i=0;!place(t,[i%cols,Math.floor(i/cols)]);i++) {}
  }
  return placed;
}
function remember(positions,next) {
  for(const t of next) {
    const c=positions.get(t.uid);
    if(c) t.pos[viewKey()]=[c.x,c.y];
  }
}
function locate(node,{x,y,w,h}) {
  node.style.gridColumn=(x+1)+' / span '+w;
  node.style.gridRow=(y+1)+' / span '+h;
}
function scrollButtons() {
  const overflow=viewport.scrollHeight-viewport.clientHeight;
  $('up').hidden=$('down').hidden=overflow<=2;
  $('up').disabled=viewport.scrollTop<1;
  $('down').disabled=viewport.scrollTop>=overflow-1;
}
function arrange() {
  cancelDrag();
  cols=viewport.clientWidth>=720?10:viewport.clientWidth>=560?6:viewport.clientWidth>=300?4:2;
  gap=Math.round(Math.min(18,Math.max(7,viewport.clientWidth*.009)));
  cells=plan();
  const rows=Math.max(1,...Array.from(cells.values(),c=>c.y+c.h));
  const min=prefs.density==='large'?110:cols<10?76:prefs.density==='compact'?56:60;
  const base=(sim()?5:4)+(prefs.density==='compact'?1:0);
  // Resolve track heights against the current viewport during layout, even
  // if Windows resizes a background WebView before ResizeObserver runs.
  const count=Math.max(base,rows);
  row=Math.max(min,(viewport.clientHeight-8+gap)/count-gap);
  grid.style.setProperty('--step','max('+min+'px, calc((100% + var(--gap)) / '+count+' - var(--gap)))');
  grid.style.setProperty('--cols',cols);
  grid.style.setProperty('--gap',gap+'px');
  grid.style.setProperty('--scale',Math.min(1.35,row/113,(grid.clientWidth/cols-gap)/100));
  for(const [id,c] of cells) locate(nodes.get(id).el,c);
  scrollButtons();
}
viewport.onscroll=scrollButtons;
for(const [id,dir] of [['up',-1],['down',1]]) $(id).onclick=()=>{
  viewport.scrollBy(0,dir*Math.max(1,Math.floor(viewport.clientHeight/(row+gap))-1)*(row+gap));
};

// All instruments have independent DOM references. Multiple instances may
// show the same reading, with different labels, without duplicating IDs.
const demoValues={};
let points=[], lastPlot=0, lastLine='';
function resetReadings() {
  cancelDrag();
  for(const field of Object.keys(demoValues)) delete demoValues[field];
  points=[];
  lastPlot=0;
}
function div(el,cls,label) {
  const box=make('div',el,label);
  box.className=cls;
  return box;
}
function indicator(el,glyph,text) {
  const title=div(el,'caption');
  title.append(icon(glyph));
  make('span',title,text);
}
function makePanel(el,t) {
  const id=t.target;
  const panel=div(el,'screen');
  if(id==='mission') return journalUI.panel(el,panel,t.label);
  if(['craft','suit'].includes(id)) {
    const suit=id==='suit';
    panel.classList.add('craft');
    const head=div(panel,'identity');
    const name=make('b',head), mode=make('span',head);
    mode.className='mode';
    const holo=div(panel,'holo');
    const image=make('img',holo);
    image.alt=suit?'Helm':'Schiffsschema';
    image.src=suit?'/helmet.svg':'/ship.svg';
    const side=(cls,glyph,title)=>{
      const box=div(holo,'side '+cls);
      box.append(icon(glyph));
      const value=make('strong',box);
      make('small',box,title);
      return value;
    };
    const left=suit?side('port','bars','O₂'):side('port','shield','Schilde');
    const right=suit?side('starboard','pulse','Puls'):side('starboard','hull','Hülle');
    const line=div(panel,'position');
    line.append(icon('pin'));
    const location=make('span',line);
    return d=>{
      const custom=t.label!==panels(page)[id];
      put(name,suit||custom?t.label:d.veh_name||'Kein Schiff');
      const code=suit?d.locomotion:d.master_mode;
      put(mode,words[code]||code);
      put(left,suit?d.oxygen:d.shields);
      put(right,suit?d.heart_rate?.split(' ')[0]:d.hull);
      put(location,[...new Set([d.location_system,d.location].filter(Boolean))].join('  /  '));
    };
  }
  if(['stores','vitals'].includes(id)) {
    panel.classList.add('stores');
    indicator(panel,'bars',t.label);
    const gauges=div(panel,'gauges');
    const readings=id==='vitals'?['oxygen','health','thirst']:['h2_fuel','qt_fuel','boost'];
    const meters=readings.map(key=>{
      const line=div(gauges,'meter');
      make('span',line,panels(page)[key]);
      const number=make('b',line);
      return {key,line,number,bar:div(div(line,'track'),'fill')};
    });
    return d=>{
      for(const {key,line,number,bar} of meters) {
        put(number,d[key]);
        const val=parseFloat(d[key]);
        bar.style.width=(Number.isFinite(val)?Math.min(100,Math.max(0,val)):0)+'%';
        line.classList.toggle('low',val<=20);
      }
    };
  }
  if(['flight','pulse'].includes(id)) {
    const personal=id==='pulse';
    panel.classList.add('speed');
    indicator(panel,personal?'pulse':'speed',t.label==='Flugdaten'?'Geschwindigkeit':t.label);
    const reading=div(panel,'reading');
    const value=make('strong',reading);
    make('span',reading,personal?'BPM':'m/s');
    const chart=document.createElementNS('http://www.w3.org/2000/svg','svg');
    chart.setAttribute('viewBox','0 0 300 48');
    chart.setAttribute('preserveAspectRatio','none');
    chart.classList.add('plot');
    const trace=document.createElementNS(chart.namespaceURI,'polyline');
    chart.append(trace);
    panel.append(chart);
    const metrics=div(panel,'metrics');
    const fields=personal?[['body_temp','Körper'],['gravity','Schwerkraft'],['crime_stat','CrimeStat']]:
      page===2?[['wpn_ready_count','Bereit'],['wpn_decoys','Täuschkörper'],['wpn_noise','Störfelder']]:
      [['alt','Höhe'],['heading','Kurs'],['g_current','G-Kraft']];
    const nodes=fields.map(([key,label])=>{
      const line=make('div',metrics);
      make('small',line,label);
      return [key,make('b',line)];
    });
    return (d,plot)=>{
      put(value,parseFloat(d[personal?'heart_rate':'speed']).toFixed(0).replace('NaN','—'));
      if(trace.getAttribute('points')!==plot) trace.setAttribute('points',plot);
      for(const [key,n] of nodes) put(n,d[key]);
    };
  }
  panel.classList.add('single');
  indicator(panel,'bars',t.label);
  const number=make('strong',panel);
  return d=>put(number,id==='speed'&&d[id]?d[id]+' m/s':words[d[id]]||d[id]);
}
function plotLine(d) {
  const speed=parseFloat(page===4?d.heart_rate:d.speed);
  const now=performance.now();
  if(!Number.isFinite(speed)) {points=[];return '';}
  if(points.length && lastPlot && now-lastPlot<180) return lastLine;
  if(!points.length && state.status==='demo') {
    points=Array.from({length:79},(_,i)=>speed+(page===4?
      Math.round(3*Math.sin((i-79)*.17)+Math.sin((i-79)*.24)):
      11*Math.sin((i-79)*.105)+4*Math.sin((i-79)*.26)));
  }
  if(!points.length||!lastPlot||now-lastPlot>=180) {
    lastPlot=now;
    points.push(speed);
    if(points.length>80) points.shift();
  }
  const low=Math.min(...points)-5, high=Math.max(...points)+5;
  lastLine=points.map((v,i)=>((80-points.length+i)*300/79).toFixed(1)+','+(46-(v-low)/(high-low)*44).toFixed(1)).join(' ');
  return lastLine;
}
const latchStates={gear:['RETRACTED','DEPLOYED'],vtol:['RETRACTED','DEPLOYED'],
  doors_lock:['UNLOCKED','LOCKED'],doors_open:['CLOSED','OPENED'],master_mode:['SCM','NAVIGATION']};
const modes={
  v_master_mode_set_scm:['master_mode','SCM'],v_master_mode_set_nav:['master_mode','NAVIGATION','NAV'],
  v_set_scan_mode:['operator_mode','SCANNING'],v_set_mining_mode:['operator_mode','MINING'],
  v_set_salvage_mode:['operator_mode','SALVAGE'],
};
const onValues=['ON','DEPLOYED','LOCKED','OPENED'];
function makeKey(el,t) {
  const [,glyph,,field]=presets.get(t.target)||[];
  el.title=t.target;
  const toggle=lever(t);
  let status;
  if(toggle) {
    el.classList.add('lever');
    const legend=make('b',el,t.label);
    if(t.label==='Beleuchtung') legend.className='lighting';
    div(div(el,'coll'),'handle');
    status=div(el,'flag');
  } else {
    el.classList.add('key');
    const cap=div(el,'cap');
    cap.append(icon(glyph));
    const text=div(cap,'legend');
    make('b',text,t.label);
    status=make('span',text);
  }
  return d=>{
    const mode=modes[t.target];
    const value=mode&&d[mode[0]]?(mode.slice(1).includes(d[mode[0]])?'ON':'OFF'):d[field];
    el.disabled=!edit && state.status!=='demo' && !(state.ready&&actions.has(t.target)&&value!=='N/I');
    const on=onValues.includes(value);
    const known=on || ['OFF','RETRACTED','UNLOCKED','CLOSED'].includes(value);
    el.classList.toggle('on',on);
    el.classList.toggle('unknown',!known);
    if(!known) el.removeAttribute('aria-pressed');
    else if(el.getAttribute('aria-pressed')!==String(on)) el.setAttribute('aria-pressed',String(on));
    const fallback=el.disabled?'Gesperrt':field||mode?'—':t.hold?t.hold+' ms':'Auslösen';
    put(status,words[value]||value||fallback);
  };
}
async function activate(t,btn) {
  if(edit||$('editor').open||busy||btn.disabled||drag||!isKey(t)) return;
  const {label,target:id,hold}=t;
  if(state.status==='demo') {
    const field=presets.get(id)?.[3];
    if(modes[id]) {
      const [source,value]=modes[id];
      demoValues[source]=source==='operator_mode'&&demoValues[source]===value?'FLIGHT':value;
      updateDashboard();
    } else if(field && state.data[field]) {
      const [off,on]=latchStates[field]||['OFF','ON'];
      demoValues[field]=(demoValues[field]||state.data[field])===on?off:on;
      updateDashboard();
    }
    btn.classList.add('flash');
    setTimeout(()=>btn.classList.remove('flash'),180);
    return toast('Demo · '+label+' · keine Spielaktion');
  }
  if(!state.ready||!actions.has(id)) return;
  busy=true;
  btn.classList.add('pending');
  try {
    await request('press',{epoch:state.epoch,id,hold});
    toast(label+' bestätigt');
  } catch(e) {toast(e.message);}
  finally {btn.classList.remove('pending');busy=false;}
}
function updateDashboard() {
  const d=state.status==='demo'?{...state.data,...demoValues,...(page===4?{locomotion:'ON_FOOT'}:{})}:state.data;
  const plot=plotLine(d);
  for(const {update} of nodes.values()) update(d,plot);
  for(const lamp of $('alerts').children) {
    const value=d[lamp.dataset.key];
    const level=page===4?(parseFloat(value)<=20?'red-pulse':''):value;
    if(lamp.dataset.level!==(level||'')) lamp.dataset.level=level||'';
  }
}
function choose(n) {
  cancelDrag();
  if(n!==page) {
    $('toast').hidden=true;
    points=[];lastPlot=0;
    viewport.scrollTop=0;
  }
  page=n;
  $('undo').disabled=!undoStack[page].length;
  [...$('profiles').children].forEach((el,i)=>el.setAttribute('aria-pressed',String(i===page)));
  $('alerts').replaceChildren();
  const warnings=n===4?{oxygen:'O₂',health:'Gesundheit',thirst:'Flüssigkeit'}:
    {warn_power:'Energie',warn_cooling:'Kühlung',warn_proximity:'Nähe',warn_missile:'Rakete'};
  for(const [key,label] of Object.entries(warnings)) div($('alerts'),'warning',label).dataset.key=key;
  nodes.clear();
  grid.replaceChildren();
  for(const item of items()) {
    const el=make(isKey(item)?'button':'article',grid);
    el.className='tile';
    el.dataset.uid=item.uid;
    if(edit || (!isKey(item)&&item.target==='mission')) {
      el.tabIndex=0;
      if(!isKey(item)) {
        el.setAttribute('role','button');
        el.onkeydown=e=>{if(['Enter',' '].includes(e.key)) {e.preventDefault();el.click();}};
      }
    }
    const update=isKey(item)?makeKey(el,item):makePanel(el,item);
    nodes.set(item.uid,{el,update,item});
    el.onclick=()=>edit?openEditor(item):el.classList.contains('missionTile')?journalUI.open('current'):activate(item,el);
  }
  updateDashboard();
  arrange();
}

// Edits are atomic per profile. An undo restores bindings and positions
// together, even after resizing or changing the selected design.
function commit(next,focus) {
  const stack=undoStack[page];
  stack.push(items());
  if(stack.length>30) stack.shift();
  layouts[page]=next;
  persist(layoutKey,layouts);
  choose(page);
  if(focus) nodes.get(focus)?.el.scrollIntoView({block:'nearest'});
}
function change(mutator,focus) {
  const next=structuredClone(items());
  mutator(next);
  commit(next,focus);
}
function setEdit(enabled) {
  edit=enabled;
  $('edit').setAttribute('aria-pressed',String(edit));
  $('tools').hidden=!edit;
  grid.classList.toggle('editing',edit);
  if(!edit) $('editor').close();
  choose(page);
  render();
}
$('edit').onclick=()=>{if(!playing)setEdit(!edit);};
$('done').onclick=()=>setEdit(false);
$('undo').onclick=()=>{
  if(!edit||!undoStack[page].length) return;
  layouts[page]=undoStack[page].pop();
  persist(layoutKey,layouts);
  choose(page);
};
$('restore').onclick=()=>{
  if(edit && confirm('Profil „'+pages[page][0]+'“ in beiden Designs auf Standard zurücksetzen?'))
    commit(defaults(page));
};
$('pack').onclick=()=>change(next=>next.forEach(t=>delete t.pos[viewKey()]));
$('addKey').onclick=()=>openEditor(null,true);
$('addPanel').onclick=()=>openEditor(null,false);
function formats(size) {
  const key=isKey(selected), id=$('actionList').value;
  const list=$('size');
  list.replaceChildren();
  const formats=!key&&id==='mission'?{auto:'Automatisch',small:'Schmal',tall:'Doppelte Höhe',wide:'Breit'}:!key&&isGroup(id)?{auto:'Automatisch',short:'Flach',wide:'Breit',tall:'Hoch'}:
    {auto:'Automatisch',wide:'Breit',tall:'Doppelte Höhe'};
  if(key && fitsLever(id)) {
    formats.button='Drucktaste';
    formats.lever='Kippschalter (SIM)';
  }
  for(const [value,name] of Object.entries(formats)) list.add(new Option(name,value));
  list.value=Object.hasOwn(formats,size)?size:'auto';
}
function openEditor(item,key=isKey(item)) {
  if(!edit || drag || playing) return;
  const target=item?.target || (key?pages[page][2][0][2]:page===4?'oxygen':'shields');
  selected=item || {uid:crypto.randomUUID(),kind:key?'key':'panel',target,size:'auto',pos:{}};
  const noun=key?'Taste':'Anzeige';
  put($('editor').querySelector('h2'),noun+(item?' bearbeiten':' hinzufügen'));
  put($('sourceTitle'),key?'Aktion':'Datenquelle');
  $('reset').hidden=!defaults(page).some(t=>t.uid===selected.uid);
  $('remove').hidden=!item;
  const list=$('actionList');
  list.replaceChildren();
  const ids=key?new Set([target,...presets.keys(),...actions.keys()]):Object.keys(panels(page));
  for(const id of ids) {
    const title=key?(presets.get(id)?.[0]||id):panels(page)[id];
    list.add(new Option(key?(title===id?id:title+' · '+id):(isGroup(id)?'Panel · ':'Wert · ')+title,id));
  }
  list.value=target;
  $('label').value=item?.label||nameOf(target,key);
  $('hold').value=item?.hold||0;
  $('duration').hidden=!key||(!actions.get(target)?.holdable&&!item?.hold);
  formats(selected.size);
  $('editor').showModal();
}
$('actionList').onchange=()=>{
  const id=$('actionList').value;
  $('label').value=nameOf(id,isKey(selected));
  $('duration').hidden=!isKey(selected)||!actions.get(id)?.holdable;
  $('hold').value=0;
  formats($('size').value);
};
function saveItem(replacement) {
  if(!edit||!selected) return;
  $('editor').close();
  change(next=>{
    const i=next.findIndex(t=>t.uid===selected.uid);
    if(i<0) next.push(replacement);
    else if(!replacement) next.splice(i,1);
    else next[i]=replacement;
  },replacement?.uid);
}
$('reset').onclick=()=>saveItem(defaults(page).find(t=>t.uid===selected.uid));
$('remove').onclick=()=>saveItem(null);
$('assign').onsubmit=e=>{
  e.preventDefault();
  const label=$('label').value.trim();
  if(label) saveItem({...selected,label,target:$('actionList').value,
    size:$('size').value,hold:$('duration').hidden?0:Number($('hold').value)});
};

// Keep pointer capture on the original cell while its translucent copy
// follows the finger. No document changes are made until pointerup.
function cancelDrag() {
  if(!drag) return;
  const {el,pointerId,ghost,marker,frame}=drag;
  drag=null;
  cancelAnimationFrame(frame);
  if(el.hasPointerCapture(pointerId)) el.releasePointerCapture(pointerId);
  el.classList.remove('moving');
  ghost?.remove();
  marker?.remove();
}
function preview(final=false) {
  const a=drag;
  const area=viewport.getBoundingClientRect();
  const stride=grid.clientWidth/cols+gap/cols;
  const c=cells.get(a.item.uid);
  const x=Math.min(cols-c.w,Math.max(0,Math.round((a.x-area.left-a.dx)/stride)));
  const y=Math.max(0,Math.min(Math.floor((viewport.scrollHeight-7+gap)/(row+gap))-c.h,
    Math.round((a.y-area.top+viewport.scrollTop-a.dy)/(row+gap))));
  a.at=[x,y];
  a.ghost.style.left=(a.x-a.dx)+'px';
  a.ghost.style.top=(a.y-a.dy)+'px';
  locate(a.marker,{...c,x,y});
  if(final) return;
  const direction=a.y<area.top+26?-1:a.y>area.bottom-26?1:0;
  if(direction && viewport.scrollHeight>viewport.clientHeight) viewport.scrollTop+=direction*9;
  a.frame=requestAnimationFrame(()=>preview());
}
grid.onpointerdown=e=>{
  if(!edit||playing||drag||e.button!==0||!e.isPrimary) return;
  const el=e.target.closest('.tile');
  if(!el) return;
  const rect=el.getBoundingClientRect();
  const {item}=nodes.get(el.dataset.uid);
  drag={el,item,rect,pointerId:e.pointerId,startX:e.clientX,startY:e.clientY,
    dx:e.clientX-rect.left,dy:e.clientY-rect.top};
  el.setPointerCapture(e.pointerId);
};
grid.onpointermove=e=>{
  if(!drag||drag.pointerId!==e.pointerId) return;
  drag.x=e.clientX;
  drag.y=e.clientY;
  if(drag.ghost||Math.hypot(drag.x-drag.startX,drag.y-drag.startY)<6) return;
  const {el,rect}=drag;
  const ghost=drag.ghost=el.cloneNode(true);
  ghost.classList.add('ghost');
  ghost.setAttribute('aria-hidden','true');
  ghost.inert=true;
  ghost.style.width=rect.width+'px';
  ghost.style.height=rect.height+'px';
  ghost.style.setProperty('--scale',grid.style.getPropertyValue('--scale'));
  document.body.append(ghost);
  el.classList.add('moving');
  drag.marker=div(grid,'destination');
  preview();
};
grid.onpointerup=e=>{
  if(!drag||drag.pointerId!==e.pointerId) return;
  if(!drag.ghost) return cancelDrag();
  drag.x=e.clientX;
  drag.y=e.clientY;
  preview(true);
  const {item,at}=drag;
  const r=viewport.getBoundingClientRect();
  const inside=e.clientX>=r.left && e.clientX<r.right && e.clientY>=r.top && e.clientY<r.bottom;
  const previous=cells.get(item.uid);
  cancelDrag();
  if(inside && (at[0]!==previous.x||at[1]!==previous.y)) {
    const positions=plan({item,at});
    const next=structuredClone(items());
    remember(positions,next);
    commit(next,item.uid);
  } else choose(page);
};
grid.onpointercancel=grid.onlostpointercapture=e=>{
  if(drag?.pointerId===e.pointerId) cancelDrag();
};
window.addEventListener('keydown',e=>{if(e.key==='Escape') cancelDrag();});
window.addEventListener('blur',cancelDrag);

function appearance() {
  document.body.classList.toggle('sim',sim());
  document.body.classList.toggle('blink',prefs.blink);
  document.body.dataset.density=prefs.density;
  $('brightnessValue').value=prefs.brightness+' %';
  document.querySelector('main').style.filter=prefs.brightness===100?'none':'brightness('+prefs.brightness+'%)';
}
for(const id of Object.keys(prefs)) {
  const input=$(id);
  if(input.type==='checkbox') input.checked=prefs[id];
  else input.value=prefs[id];
  input.oninput=()=>{
    prefs[id]=id==='brightness'?input.valueAsNumber:input.type==='checkbox'?input.checked:input.value;
    persist(settingsKey,prefs);
    appearance();
    if(id==='theme'||id==='density') choose(page);
    if(id==='showBalance') journalUI.refresh();
  };
}
$('options').onclick=()=>$('settings').showModal();
$('apply').onclick=()=>$('settings').close();
appearance();
choose(0);
new ResizeObserver(arrange).observe(viewport);
window.addEventListener('resize',arrange);
render();
tick();
setInterval(tick,1000);
receive();
if(window.bridgeOSDesktop) window.ipc.postMessage('ready');
