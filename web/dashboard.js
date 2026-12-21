'use strict';

// Dashboard documents contain only local preferences. A key never carries
// an action epoch, a passphrase or a cached game state.
const grid=$('keys'), viewport=$('viewport');
const layoutKey='bridgeos.layout.v2', settingsKey='bridgeos.preferences.v1';
const sets=[
  {flight:'Flugdaten',craft:'Schiffsstatus',stores:'Reserven'},
  {pulse:'Herzfrequenz',suit:'Anzug',vitals:'Vitalwerte'},
];
const toggles=['v_toggle_landing_system','v_vtol_toggle','v_lights','v_power_toggle_thrusters'];
const isKey=item=>item.kind==='key';
const isGroup=id=>sets.some(set=>Object.hasOwn(set,id));
const actionName=id=>presets.get(id)?.[0]||id.replace(/^v_/,'').replaceAll('_',' ');
const nameOf=(id,key)=>(key?actionName(id):panels[id]).slice(0,22);
function defaults(n,migrate=false) {
  const keys=pages[n][2].map(([label,,target],i)=>{
    const old=migrate?saved[n+'-'+i]:null;
    const valid=typeof old?.id==='string' && old.id;
    return {uid:'k'+i,kind:'key',target:valid?old.id:target,
      label:valid&&typeof old.label==='string'?old.label.slice(0,22):label,
      hold:valid?Number(old.hold)||0:0,pos:{}};
  });
  const panels=Object.entries(sets[Number(n===4)]).map(([target,label],i)=>
    ({uid:'p'+i,kind:'panel',target,label,pos:{}}));
  return [...keys,...panels];
}
function readLocal(key) {
  try {return JSON.parse(localStorage.getItem(key)) || {};} catch {return {};}
}
function persist(key,value) {
  try {localStorage.setItem(key,JSON.stringify(value));}
  catch {toast('Nur für diese Sitzung gespeichert');}
}
function validProfile(items) {
  return Array.isArray(items) && items.every(t=>t && typeof t.uid==='string' &&
    typeof t.label==='string' && typeof t.target==='string' && t.pos && typeof t.pos==='object' &&
    (isKey(t) || (t.kind==='panel' && Object.hasOwn(panels,t.target)))) &&
    new Set(items.map(t=>t.uid)).size===items.length;
}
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
let cells=new Map(), cols=10, row=0, gap=0, drag=null, columnStep=0, rowStep=0;
const viewKey=()=>prefs.theme+'-'+cols;
const fitsLever=id=>{
  const field=presets.get(id)?.[3];
  return field && !['master_mode','qt_state'].includes(field);
};
const maxHeight=10;
const defaultControl=id=>toggles.includes(id)?'lever':'button';
const lever=(t,theme=prefs.theme)=>theme==='sim' && isKey(t) && fitsLever(t.target) &&
  (t.control||defaultControl(t.target))==='lever';

function natural(t,n=cols,theme=prefs.theme) {
  if(lever(t,theme)) return {w:1,h:2};
  if(!isKey(t) && isGroup(t.target)) {
    const center=['craft','suit'].includes(t.target);
    return {w:n<6?n:center?4:3,h:theme==='sim'&&n===10?3:2};
  }
  return {w:Math.min(n,!isKey(t)&&t.target==='mission'?4:2),h:1};
}
function shape(t) {
  const size=t.dims?.[viewKey()];
  if(!Array.isArray(size) || size.length!==2 || !size.every(Number.isInteger)) return natural(t);
  return {w:Math.min(cols,Math.max(1,size[0])), h:Math.min(maxHeight,Math.max(1,size[1]))};
}
function sized(item,w,h) {
  const dims={...item.dims};
  if(w && h) dims[viewKey()]=[w,h];
  else delete dims[viewKey()];
  return {...item,dims};
}
// Convert old presets on load without rewriting the saved profile until an edit.
function upgrade(t) {
  if(!t.size) return t;
  const {size,...item}=t;
  if(size==='auto') return item;
  if(isKey(item)) item.control=size==='lever'?'lever':'button';
  if(size==='button'||size==='lever') return item;
  item.dims={};
  for(const theme of ['sim','blue']) for(const n of [2,4,6,10]){
    let {w,h}=natural(item,n,theme);
    const group=!isKey(item)&&isGroup(item.target);
    if(size==='wide') w=Math.min(n,group||item.target==='mission'?6:4);
    if(size==='short') h=2;
    if(size==='small') w=2;
    if(size==='tall') h=group?4:2;
    item.dims[theme+'-'+n]=[w,h];
  }
  return item;
}
const stored=readLocal(layoutKey);
const layouts=pages.map((_,n)=>validProfile(stored[n])?stored[n].map(upgrade):defaults(n,true));
// Retain unaffected positions. Equal shapes can trade places, while mixed
// sizes are packed into the first vacancies around the dragged rectangle.
function plan(forced) {
  const placed=new Map(), occupied=[];
  const place=(t,at)=>{
    if(!Array.isArray(at)) return false;
    const [x,y]=at, {w,h}=shape(t);
    if(!Number.isInteger(x)||!Number.isInteger(y)||x<0||x+w>cols||y<0||y>items().length*maxHeight+maxHeight) return false;
    const bits=((1<<w)-1)<<x;
    for(let i=y;i<y+h;i++) if(occupied[i]&bits) return false;
    for(let i=y;i<y+h;i++) occupied[i]|=bits;
    placed.set(t.uid,{x,y,w,h});
    return true;
  };
  if(forced) place(forced.item,forced.at);
  const old=forced&&!forced.resize?cells.get(forced.item.uid):null;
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
  if(node.classList.contains('lever')) {
    node.style.setProperty('--leverScale',Math.min(1.95,(columnStep*w-gap)/105,(rowStep*h-gap)/214));
  }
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
  if($('editor').open) {
    $('columns').max=cols;
    if($('columns').valueAsNumber>cols) $('columns').value=cols;
  }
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
  columnStep=(grid.clientWidth+gap)/cols;
  rowStep=row+gap;
  for(const [id,c] of cells){
    const {el,item}=nodes.get(id);
    locate(el,c);
    el.classList.toggle('manual',!!item.dims?.[viewKey()]);
  }
  scrollButtons();
}
viewport.onscroll=scrollButtons;
for(const [id,dir] of [['up',-1],['down',1]]) $(id).onclick=()=>{
  viewport.scrollBy(0,dir*Math.max(1,Math.floor(viewport.clientHeight/(row+gap))-1)*(row+gap));
};

// All instruments have independent DOM references. Multiple instances may
// show the same reading, with different labels, without duplicating IDs.
const demoValues={};
const traces=new Map();
function resetReadings() {
  cancelDrag();
  for(const field of Object.keys(demoValues)) delete demoValues[field];
  traces.clear();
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
      const custom=t.label!==panels[id];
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
      make('span',line,panels[key]);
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
    const source=personal?'heart_rate':'speed';
    return d=>{
      const plot=plotLine(d,source);
      put(value,parseFloat(d[source]).toFixed(0).replace('NaN','—'));
      if(trace.getAttribute('points')!==plot) trace.setAttribute('points',plot);
      for(const [key,n] of nodes) put(n,d[key]);
    };
  }
  panel.classList.add('single');
  indicator(panel,'bars',t.label);
  const number=make('strong',panel);
  return d=>{
    if(id==='uec') {
      put(number,prefs.showBalance&&state.balance!=null?BigInt(state.balance).toLocaleString('de-DE')+' aUEC':'—');
      return;
    }
    put(number,id==='speed'&&d[id]?d[id]+' m/s':words[d[id]]||d[id]);
  };
}
function plotLine(d,source) {
  const speed=parseFloat(d[source]);
  const {points=[],lastPlot=0,lastLine=''}=traces.get(source)||{};
  const now=performance.now();
  if(!Number.isFinite(speed)) {traces.delete(source);return '';}
  if(points.length && lastPlot && now-lastPlot<180) return lastLine;
  if(!points.length && state.status==='demo') {
    points.push(...Array.from({length:79},(_,i)=>speed+(source==='heart_rate'?
      Math.round(3*Math.sin((i-79)*.17)+Math.sin((i-79)*.24)):
      11*Math.sin((i-79)*.105)+4*Math.sin((i-79)*.26))));
  }
  points.push(speed);
  if(points.length>80) points.shift();
  const low=Math.min(...points)-5, high=Math.max(...points)+5;
  const line=points.map((v,i)=>((80-points.length+i)*300/79).toFixed(1)+','+(46-(v-low)/(high-low)*44).toFixed(1)).join(' ');
  traces.set(source,{points,lastPlot:now,lastLine:line});
  return line;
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
    const pressed=value==='MIXED'?'mixed':known?String(on):null;
    if(pressed===null) el.removeAttribute('aria-pressed');
    else if(el.getAttribute('aria-pressed')!==pressed) el.setAttribute('aria-pressed',pressed);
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
      if(field.startsWith('pwr_')){
        const groups=Object.keys(state.data).filter(k=>k.startsWith('pwr_') && k!=='pwr_all');
        if(field==='pwr_all') {
          for(const k of groups) demoValues[k]=demoValues.pwr_all;
        } else {
          const same=groups.every(k=>(demoValues[k]||state.data[k])===demoValues[field]);
          demoValues.pwr_all=same?demoValues[field]:'MIXED';
        }
      }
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
// Ask the existing Rust client for the selected optional fields only.
// A late reply must not cross a session, profile change or panel removal.
let selection=null;
function refreshSelection(){
  const optional=new Set(info.optional);
  const fields=[...new Set(items().filter(t=>!isKey(t)&&optional.has(t.target)).map(t=>t.target))];
  if(selection) {
    clearTimeout(selection.timeout);
    selection.controller.abort();
  }
  selection=null;
  if(!fields.length||state.status!=='live') return;
  const active=selection={fields,epoch:state.epoch,controller:new AbortController(),values:{}};
  async function poll(){
    try {
      const values={};
      // Stay within the host's 1 KiB request body limit even for a large board.
      for(let i=0;i<fields.length;i+=24) {
        const response=await request('readings',{epoch:active.epoch,fields:fields.slice(i,i+24)},active.controller.signal);
        Object.assign(values,await response.json());
      }
      active.values=values;
    } catch {active.values={};}
    if(active!==selection) return;
    for(const {item,update} of nodes.values()) {
      if(!isKey(item)&&optional.has(item.target)) update(active.values);
    }
    active.timeout=setTimeout(poll,250);
  }
  poll();
}
function updateDashboard() {
  const d=state.status==='demo'?{...state.data,...demoValues,...(page===4?{locomotion:'ON_FOOT'}:{})}:state.data;
  const readings=selection?{...d,...selection.values}:d;
  for(const {update} of nodes.values()) update(readings);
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
    traces.clear();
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
    if(edit && item.dims){
      const grip=make('span',el);
      grip.className='resizeGrip';
      grip.title='Zum Ändern der Größe ziehen';
      grip.setAttribute('aria-hidden','true');
    }
    el.onclick=()=>edit?openEditor(item):el.classList.contains('missionTile')?journalUI.open('current'):activate(item,el);
  }
  refreshSelection();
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
// A quick drag can otherwise consume the next tap as a stop-fling gesture
// in Chromium, even when the tile already captures the pointer.
function stopFling(event) {
  if(drag && event.cancelable) event.preventDefault();
}
function setEdit(enabled) {
  edit=enabled;
  if(edit) grid.addEventListener('touchmove',stopFling,{passive:false});
  else grid.removeEventListener('touchmove',stopFling);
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
// One picker for every profile. Keep duplicate presets (e.g. the map)
// discoverable in all their categories, but show each target only once.
const normalize=s=>s.toLocaleLowerCase('de-DE').normalize('NFD').replace(/\p{M}/gu,'')
  .replaceAll('ß','ss').replace(/([aou])e/g,'$1').replace(/[_-]+/g,' ');
let catalog=[], chosen='';
function choices(key){
  const entries=new Map();
  function add(id,category,label,kind=''){
    if(!entries.has(id)) entries.set(id,{id,label,kind,categories:new Set()});
    const entry=entries.get(id);
    if(category) entry.categories.add(category);
  }
  if(key){
    for(const [category,,keys] of pages)
      for(const [label,,id] of keys) add(id,category,label);
    for(const {id,category} of actions.values())
      add(id,category||'Weitere Spielaktionen',actionName(id));
    if(!entries.has(selected.target)) add(selected.target,'Gespeichert',selected.target);
  } else {
    for(const [category,fields] of Object.entries(sources))
      for(const [id,title] of Object.entries(fields))
        add(id,category,title,category==='Instrumente'?'Panel':'Wert');
  }
  return [...entries.values()].sort((a,b)=>a.label.localeCompare(b.label,'de')).map(entry=>({
    ...entry,terms:normalize([entry.id,entry.label,entry.kind,...entry.categories].join(' '))
  }));
}
function filterChoices(){
  const list=$('actionList'), category=$('category').value;
  const terms=normalize($('search').value.trim()).split(/\s+/);
  const hits=catalog.filter(t=>(!category||t.categories.has(category)) && terms.every(s=>t.terms.includes(s)));
  list.replaceChildren();
  for(const entry of hits){
    const option=new Option(entry.label+(entry.kind?'  ·  '+entry.kind:''),entry.id);
    option.title=entry.id;
    list.add(option);
  }
  const empty=!hits.length;
  $('found').textContent=hits.length+' / '+catalog.length;
  $('saveItem').disabled=list.disabled=empty;
  $('noMatch').hidden=!empty;
  list.hidden=empty;
  if(empty){$('sourceInfo').textContent='';return;}
  if(hits.some(t=>t.id===chosen)) list.value=chosen;
  else if(hits.some(t=>t.id===selected.target)) list.value=selected.target;
  else list.selectedIndex=0;
  selectTarget();
}
function selectTarget(){
  const id=$('actionList').value, key=isKey(selected);
  if(!id) return;
  const same=id===selected.target, restored=same&&items().includes(selected);
  if(id!==chosen){
    chosen=id;
    $('label').value=restored?selected.label:nameOf(id,key);
    $('hold').value=restored?selected.hold||0:0;
    $('control').value=restored&&selected.control?selected.control:defaultControl(id);
    $('switchType').hidden=!sim()||!key||!fitsLever(id);
    $('duration').hidden=!key||(!actions.get(id)?.holdable&&!(restored&&selected.hold));
    if($('size').value==='auto') fillSize();
  }
  const entry=catalog.find(t=>t.id===id);
  $('sourceInfo').textContent=[...entry.categories,id].join('  ·  ');
}
function fillSize(){
  const draft={...selected,target:chosen,control:$('control').value};
  const {w,h}=natural(draft);
  $('columns').value=w;
  $('rows').value=h;
}
function showSize(){
  const auto=$('size').value==='auto';
  $('measurements').hidden=$('columns').disabled=$('rows').disabled=auto;
  if(auto) fillSize();
  $('formatTip').textContent=auto?'Die Größe folgt der Anzeige und dem verfügbaren Raster.':
    'Nach dem Speichern an der blauen Ecke unten rechts ziehen. Die Größe gilt für dieses Design und Raster.';
}
function openEditor(item,key=isKey(item)){
  if(!edit || drag || playing) return;
  const target=item?.target || (key?pages[page][2][0][2]:page===4?'oxygen':'shields');
  selected=item || {uid:crypto.randomUUID(),kind:key?'key':'panel',target,pos:{}};
  put($('editorTitle'),(key?'Taste':'Anzeige')+(item?' bearbeiten':' hinzufügen'));
  put($('sourceTitle'),key?'Aktion':'Datenquelle');
  $('reset').hidden=!defaults(page).some(t=>t.uid===selected.uid);
  $('remove').hidden=!item;
  catalog=choices(key);
  const groups=new Set(catalog.flatMap(t=>[...t.categories]));
  $('category').replaceChildren(new Option('Alle',''));
  for(const name of [...groups].sort((a,b)=>a.localeCompare(b,'de'))) $('category').add(new Option(name,name));
  $('search').value='';
  chosen='';
  $('columns').max=cols;
  $('rows').max=maxHeight;
  $('size').value=item?.dims?.[viewKey()]?'manual':'auto';
  const {w,h}=shape(selected);
  $('columns').value=w;
  $('rows').value=h;
  filterChoices();
  showSize();
  $('editor').showModal();
  $('editor').scrollTop=0;
  const list=$('actionList');
  list.scrollTop=Math.max(0,list.selectedIndex-1)*list.options[0].offsetHeight;
}
$('editor').onclose=()=>{
  if(!$('editor').open) {
    $('actionList').replaceChildren();
    $('category').replaceChildren();
    catalog=[];
  }
};
$('search').oninput=filterChoices;
$('search').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('actionList').focus();}};
$('category').onchange=filterChoices;
$('actionList').onchange=selectTarget;
$('size').onchange=showSize;
$('control').onchange=()=>{if($('size').value==='auto') fillSize();};

function saveItem(replacement) {
  if(!edit||!selected) return;
  $('editor').close();
  change(next=>{
    const i=next.findIndex(t=>t.uid===selected.uid);
    if(i<0) next.push(replacement);
    else if(!replacement) next.splice(i,1);
    else {
      next[i]=structuredClone(replacement);
      const cell=cells.get(replacement.uid);
      const {w,h}=shape(replacement);
      if(w!==cell.w||h!==cell.h){
        const at=[Math.min(cell.x,cols-w),cell.y];
        remember(plan({item:replacement,at,resize:true}),next);
      }
    }
  },replacement?.uid);
}
$('reset').onclick=()=>saveItem(defaults(page).find(t=>t.uid===selected.uid));
$('remove').onclick=()=>saveItem(null);
$('assign').onsubmit=e=>{
  e.preventDefault();
  const label=$('label').value.trim(),target=$('actionList').value;
  if(!label||!target||$('actionList').disabled) return;
  const item={...selected,label,target,hold:$('duration').hidden?0:Number($('hold').value)};
  if(isKey(item)) item.control=$('control').value;
  saveItem($('size').value==='manual'?sized(item,$('columns').valueAsNumber,$('rows').valueAsNumber):sized(item));
};

// Keep pointer capture on the original cell while its translucent copy
// follows the finger. No document changes are made until pointerup.
function cancelDrag() {
  if(!drag) return;
  const {el,pointerId,ghost,marker,frame}=drag;
  const resizing=drag.resizing && drag.proposed;
  drag=null;
  if(resizing){
    for(const [id,c] of cells) locate(nodes.get(id).el,c);
    el.classList.remove('resizing');
  }
  cancelAnimationFrame(frame);
  if(el.hasPointerCapture(pointerId)) el.releasePointerCapture(pointerId);
  el.classList.remove('moving');
  ghost?.remove();
  marker?.remove();
}
// Keep the initial cell pitch throughout the gesture. Reflow neighbours
// in the live preview, then adapt the row height once on release.
function resizePreview(a,area,final){
  const cell=cells.get(a.item.uid);
  const w=Math.min(cols-cell.x,Math.max(1,cell.w+Math.round((a.x-a.startX)/columnStep)));
  const dy=a.y-a.startY+viewport.scrollTop-a.scroll;
  const h=Math.min(maxHeight,Math.max(1,cell.h+Math.round(dy/rowStep)));
  if(a.w!==w||a.h!==h){
    a.w=w;a.h=h;
    a.proposed=sized(a.item,w,h);
    a.positions=plan({item:a.proposed,at:[cell.x,cell.y],resize:true});
    for(const [id,c] of a.positions) locate(nodes.get(id).el,c);
    a.el.classList.add('resizing');
    a.marker.textContent=w+' × '+h;
    locate(a.marker,a.positions.get(a.item.uid));
  }
  if(final) return;
  // A horizontal resize in the last row must not start vertical scrolling.
  const atBottom=a.y>=area.bottom-22 && a.y>a.startY+6 && h<maxHeight;
  const atTop=a.y<area.top+24 && a.y<a.startY-6;
  if(!atBottom && !atTop) a.edgeSince=0;
  else if(!a.edgeSince) a.edgeSince=performance.now();
  else if(performance.now()-a.edgeSince>300 && atBottom) {
    // At the last visible row, give touch users room to extend downwards.
    if(viewport.scrollTop+viewport.clientHeight>=viewport.scrollHeight-1){
      a.marker.style.gridRowEnd='span '+(h+1);
    }
    viewport.scrollTop+=5;
  } else if(atTop && performance.now()-a.edgeSince>300) viewport.scrollTop-=6;
  a.frame=requestAnimationFrame(()=>preview());
}
function preview(final=false) {
  const a=drag;
  const area=viewport.getBoundingClientRect();
  if(a.resizing) return resizePreview(a,area,final);
  const stride=columnStep;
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
  const resizing=!!e.target.closest('.resizeGrip');
  drag={el,item,rect,resizing,scroll:viewport.scrollTop,pointerId:e.pointerId,startX:e.clientX,startY:e.clientY,
    dx:e.clientX-rect.left,dy:e.clientY-rect.top};
  el.setPointerCapture(e.pointerId);
};
grid.onpointermove=e=>{
  if(!drag||drag.pointerId!==e.pointerId) return;
  drag.x=e.clientX;
  drag.y=e.clientY;
  if(drag.marker||Math.hypot(drag.x-drag.startX,drag.y-drag.startY)<6) return;
  if(drag.resizing) {
    drag.marker=div(grid,'sizeMarker');
    preview();
    return;
  }
  const {el,rect}=drag;
  const ghost=drag.ghost=el.cloneNode(true);
  ghost.classList.add('ghost');
  ghost.setAttribute('aria-hidden','true');
  ghost.inert=true;
  ghost.style.width=rect.width+'px';
  ghost.style.height=rect.height+'px';
  document.body.append(ghost);
  el.classList.add('moving');
  drag.marker=div(grid,'destination');
  preview();
};
grid.onpointerup=e=>{
  if(!drag||drag.pointerId!==e.pointerId) return;
  if(!drag.marker) return cancelDrag();
  drag.x=e.clientX;
  drag.y=e.clientY;
  preview(true);
  const {item,at}=drag;
  if(drag.resizing){
    const {w,h,proposed,positions}=drag;
    const original=cells.get(item.uid);
    cancelDrag();
    if(w===original.w && h===original.h) choose(page);
    else change(next=>{
      next[next.findIndex(t=>t.uid===item.uid)]=structuredClone(proposed);
      remember(positions,next);
    });
    return;
  }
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
    if(id==='showBalance'){journalUI.refresh();updateDashboard();}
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
