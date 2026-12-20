'use strict';

const journalUI=(()=>{
  const dialog=$('journal'), body=$('bookBody'), wallet=$('wallet');
  const tabs=[...$('bookTabs').children], entries=[];
  const fmt=new Intl.NumberFormat('de-DE');
  const stamp=new Intl.DateTimeFormat('de-DE',{dateStyle:'short',timeStyle:'short'});
  const amount=v=>v==null?'—':fmt.format(BigInt(v));
  const signed=v=>(BigInt(v)>0n?'+':'')+amount(v);
  const isLive=()=>state.status==='live';
  const demo=()=>state.status==='demo';
  const current=()=>isLive()||demo()?state.mission:null;
  const balance=()=>isLive()||demo()?state.balance:null;
  const endTime=m=>demo()&&m?demoEnd:m?.end;
  let tab='current',detail=null,all=false,loading=false,error=false;
  let demoEnd=0,lastSession=null,previous=null,previousTarget='',lastView='',flashTimer;
  let pageLimit=30,rate=null;

  function timer(el,end){
    const sec=Math.max(0,Math.ceil((end-Date.now())/1000));
    const clock=[Math.floor(sec/3600),Math.floor(sec/60)%60,sec%60].map(v=>String(v).padStart(2,'0')).join(':');
    put(el,!end?'Ohne Zeitlimit':sec?clock:'Zeit abgelaufen');
    el.classList.toggle('urgent',!!end && sec<=300);
  }
  function progress(el,m){
    const ratio=m.total>0?Math.min(m.done/m.total,1):0;
    el.style.setProperty('--progress',ratio*100+'%');
  }
  function missionStatus(){
    if(state.status==='stale') return 'Telemetrie veraltet';
    if(!demo()&&!isLive()) return 'Keine Live-Verbindung';
    return state.mission_pending?'Auftragsdaten werden geladen …':'Kein Auftrag verfolgt';
  }
  function panel(el,box,label){
    el.classList.add('missionTile');
    box.classList.add('missionScreen');
    const line=div(box,'missionHead');
    const name=make('span',line);
    const clock=make('b',line);
    clock.className='miniTimer';
    const txt=make('strong',box);
    const bar=div(box,'missionBar');
    return ()=>{
      const m=current();
      put(name,(label==='Aktiver Auftrag'?m?.title:null)||label);
      put(txt,m?.objective||m?.title||missionStatus());
      clock.hidden=!m?.end&&!demo();
      if(!clock.hidden) timer(clock,endTime(m));
      bar.hidden=!m?.total;
      if(m) progress(bar,m);
    };
  }
  function tick(){
    const m=current();
    if(m){
      for(const clock of document.querySelectorAll('.miniTimer,#timeLeft')) timer(clock,endTime(m));
    }
    if(rate && dialog.open && tab==='finance'){
      const ms=Date.now()-rate.since;
      put(rate.el,ms>=60000?signed(rate.net*3600000n/BigInt(ms)):'—');
    }
  }
  function scrollControls(){
    const more=body.scrollHeight-body.clientHeight;
    $('bookUp').hidden=$('bookDown').hidden=more<=2;
    $('bookUp').disabled=body.scrollTop<1;
    $('bookDown').disabled=body.scrollTop>=more-1;
  }
  body.onscroll=scrollControls;
  new ResizeObserver(scrollControls).observe(body);
  for(const [id,direction] of [['bookUp',-1],['bookDown',1]])
    $(id).onclick=()=>body.scrollBy(0,direction*Math.max(60,body.clientHeight-50));

  function note(text){put($('bookNote'),text);}
  function empty(title,desc){
    const box=div(body,'bookEmpty');
    box.append(icon('book'));
    make('h3',box,title);
    make('p',box,desc);
  }
  function drawCurrent(){
    const m=current();
    note(demo()?'Simulation · ohne Eintrag im Verlauf':'Verfolgter Auftrag · Daten aus dem Spiel');
    if(!m) return empty(missionStatus(),isLive()?'Wähle im mobiGlas einen Auftrag zur Verfolgung aus.':'Dein gespeicherter Verlauf bleibt auf dem PC verfügbar.');
    const card=div(body,'contractCard');
    const title=div(card,'contractTitle');
    const emblem=div(title,'emblem');
    emblem.append(icon('target'));
    const info=div(title,'titleInfo');
    div(info,'eyebrow',m.giver||'Auftrag');
    make('h3',info,m.title||'Ohne Titel');
    const goal=div(card,'objective');
    div(goal,'eyebrow','Aktuelles Ziel');
    make('strong',goal,m.objective||'Zurzeit ist kein Ziel im HUD sichtbar.');
    const stats=div(card,'contractStats');
    const done=div(stats,'progressBlock');
    div(done,'eyebrow','Sichtbare Ziele');
    make('b',done,m.total?m.done+' von '+m.total+' erledigt':'—');
    progress(div(done,'missionBar'),m);
    const until=div(stats,'deadline');
    div(until,'eyebrow','Restzeit');
    const left=make('b',until);
    left.id='timeLeft';
    timer(left,endTime(m));
  }
  function moreButton(count) {
    if(count<=pageLimit) return;
    const more=make('button',body,'Weitere anzeigen');
    more.className='moreEntries';
    more.onclick=()=>{pageLimit+=30;draw();};
  }
  function history(){
    const visits=new Map();
    for(const entry of entries) {
      if(!entry.mission) continue;
      if(!visits.has(entry.visit)) visits.set(entry.visit,[]);
      visits.get(entry.visit).push(entry);
    }
    note('Auf dem PC beobachtete Ziele · Abschluss unbekannt');
    if(!visits.size) return empty('Noch keine Aufträge erfasst','Sobald du im Spiel einen Auftrag verfolgst, erscheint er hier. Die Demo wird nicht gespeichert.');
    if(detail && visits.has(detail)){
      const steps=visits.get(detail),m=steps.at(-1).mission;
      $('backList').hidden=false;
      div(body,'eyebrow',m.giver||'Auftrag');
      make('h3',body,m.title||'Ohne Titel');
      for(const {at,mission} of [...steps].reverse().slice(0,pageLimit)){
        const line=div(body,'stepLine');
        div(line,'eyebrow',stamp.format(at)+' · '+mission.done+' / '+mission.total);
        make('strong',line,mission.objective||'Kein Ziel sichtbar');
      }
      moreButton(steps.length);
      return;
    }
    div(body,'eyebrow','Zuletzt verfolgt');
    for(const [visit,steps] of [...visits].reverse().slice(0,pageLimit)){
      const m=steps.at(-1).mission;
      const btn=make('button',body);
      btn.className='visit';
      const text=div(btn,'visitText');
      div(text,'eyebrow',stamp.format(visit)+(m.giver?' · '+m.giver:''));
      make('strong',text,m.title||'Ohne Titel');
      make('span',text,m.objective||'Kein Ziel sichtbar');
      make('b',btn,m.total?m.done+' / '+m.total:'—');
      btn.append(icon('mode'));
      btn.onclick=()=>{detail=visit;pageLimit=30;draw(true);};
    }
    moreButton(visits.size);
  }
  function finances(){
    const rows=entries.filter(e=>e.balance!=null && (all||e.session===state.session));
    const top=div(body,'financeHead');
    const total=div(top,'walletTotal');
    div(total,'eyebrow',all?'Letzter gespeicherter Stand':demo()?'Kontostand · Demo':'Kontostand');
    make('strong',total,amount(all?rows.at(-1)?.balance:balance())+' aUEC');
    const switcher=div(top,'period');
    for(const [isAll,text] of [[false,demo()?'Demo':'Sitzung'],[true,'Archiv']]){
      const btn=make('button',switcher,text);
      btn.setAttribute('aria-pressed',String(all===isAll));
      btn.onclick=()=>{all=isAll;pageLimit=30;draw(true);};
    }
    const example=demo()&&!all;
    if(example){
      rows.push({at:demoEnd-3600000,delta:'485000',balance:'12585220'},
        {at:demoEnd-2800000,delta:'-126500',balance:state.balance});
    }
    note(example?'Beispielwerte · ohne Speicherung':all?'Alle beobachteten Änderungen auf diesem PC':'Beobachtete Änderungen · Rate ab einer Minute');
    if(!rows.length) return empty('Keine Kontobewegungen',all?'Beim nächsten Live-Kontostand beginnt die Aufzeichnung.':'Im Archiv findest du die gespeicherten Kontostände aller Sitzungen.');
    let plus=0n,minus=0n;
    for(const entry of rows){
      const delta=BigInt(entry.delta||0);
      if(delta>0n) plus+=delta; else minus+=delta;
    }
    const net=plus+minus;
    const stats=div(body,'totals');
    for(const [label,value] of [['Einnahmen',plus],['Ausgaben',minus],['Bilanz',net]]){
      const tile=div(stats,'stat');
      div(tile,'eyebrow',label);
      make('strong',tile,signed(value)).className=value>0n?'gain':value<0n?'loss':'';
    }
    if(!all){
      const tile=div(stats,'stat');
      div(tile,'eyebrow','aUEC / Std.');
      const el=make('strong',tile,example?'+179.250':'—');
      if(!example) rate={el,net,since:state.session};
    }
    const head=div(body,'booking bookLabels');
    for(const label of ['Zeitpunkt','Änderung','Kontostand']) make('span',head,label);
    for(const row of rows.reverse().slice(0,pageLimit)){
      const line=div(body,'booking');
      make('span',line,stamp.format(row.at));
      const n=make('b',line,row.delta==null?'Referenz':signed(row.delta));
      n.className=row.delta==null?'':BigInt(row.delta)>0n?'gain':'loss';
      make('span',line,amount(row.balance));
    }
    moreButton(rows.length);
  }

  // Fetch only when the local user opens history. The tablet has no route
  // to the PC archive. Only newly appended records are fetched on changes.
  async function loadEntries(){
    if(loading || !info.local || !(entries.length<state.journal_len)) return;
    loading=true;
    try{
      while(entries.length<state.journal_len){
        const batch=await (await request('journal/'+entries.length)).json();
        if(!batch.length) throw new Error('Unvollständiges Archiv');
        entries.push(...batch);
      }
    } catch {error=true;}
    finally {
      loading=false;
      if(dialog.open && tab!=='current') draw();
    }
  }
  function updateState(){
    put($('bookState'),tab==='past'||(tab==='finance'&&all)?'Lokal':statusText[state.status]);
  }
  function draw(reset=false){
    updateState();
    const y=reset?0:body.scrollTop;
    body.replaceChildren();
    $('backList').hidden=true;
    rate=null;
    for(const btn of tabs) btn.setAttribute('aria-pressed',String(btn.dataset.tab===tab));
    if(tab==='current') drawCurrent();
    else {
      if(!error) loadEntries();
      if(error) empty('Archiv nicht erreichbar','Öffne das Fenster erneut, sobald die Verbindung steht.');
      else if(loading && !entries.length) empty('Verlauf wird geladen …','');
      else if(tab==='past') history();
      else finances();
    }
    if(state.journal_warning && info.local) note('Lokale Datei nicht vollständig lesbar oder beschreibbar.');
    tick();
    body.scrollTop=y;
    scrollControls();
  }
  function open(next){
    if(next==='finance' && (!prefs.showBalance||!info.local)) return;
    if(next==='past' && !info.local) return;
    tab=next;
    all=next==='finance'&&!isLive()&&!demo();
    detail=null;
    pageLimit=30;
    error=false;
    if(!dialog.open) dialog.showModal();
    draw(true);
  }
  function refresh(){
    if(demo()&&!demoEnd) demoEnd=Date.now()+2538000;
    if(!demo()) demoEnd=0;
    const session=state.session, value=balance(), m=current();
    const change=$('change');
    const uninterrupted=!!session && session===lastSession && isLive();
    wallet.hidden=!prefs.showBalance;
    wallet.disabled=!info.local;
    tabs[1].hidden=!info.local;
    tabs[2].hidden=!info.local||wallet.hidden;
    $('book').classList.toggle('tracked',!!m);
    put($('balance'),wallet.hidden?'—':amount(value));
    if(!uninterrupted||value==null||wallet.hidden){
      change.hidden=true;
      wallet.classList.remove('gain','loss');
    }else if(previous!=null && value!==previous){
      const delta=BigInt(value)-BigInt(previous);
      clearTimeout(flashTimer);
      put(change,signed(delta));
      change.hidden=false;
      wallet.classList.toggle('gain',delta>0n);
      wallet.classList.toggle('loss',delta<0n);
      flashTimer=setTimeout(()=>{change.hidden=true;wallet.classList.remove('gain','loss');},2800);
    }
    const key=JSON.stringify([state.status,session,value,m,state.mission_pending,state.journal_len,state.journal_warning]);
    if(dialog.open && key!==lastView) draw();
    lastView=key;
    if(uninterrupted && m?.objective && previousTarget && previousTarget!==m.objective){
      for(const el of document.querySelectorAll('#book,.missionTile,#journal .objective')){
        if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
          el.animate([{boxShadow:'inset 0 0 20px #51dfffaa'},{boxShadow:'none'}],{duration:1600});
      }
    }
    if(!state.mission_pending) previousTarget=m?.objective||'';
    lastSession=session;
    previous=value;
  }
  for(const btn of tabs) btn.onclick=()=>open(btn.dataset.tab);
  $('book').onclick=()=>open('current');
  $('backList').onclick=()=>open('past');
  wallet.onclick=()=>open('finance');
  dialog.onclose=()=>{if(!dialog.open){body.replaceChildren();rate=null;}};
  return {open,refresh,tick,panel};
})();
