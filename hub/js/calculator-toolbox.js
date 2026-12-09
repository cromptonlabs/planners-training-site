(function () {
'use strict';
const R=window.TMDCalculators, host=document.getElementById('tab-2');
if(!R||!host)return;
const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const f=(key,label,value,options)=>({key,label,value,options});
const yes=[['no','No'],['yes','Yes']];
const geo=[f('chainage','Reference chainage (m)',1000),f('direction','Traffic travels toward','increasing',[['increasing','Increasing chainage'],['decreasing','Decreasing chainage']])];
const velocity=[f('speed','Posted speed at location (km/h)',60),f('recent','Within 200 m after a speed reduction?','no',yes),f('previous','Previous higher speed (km/h)',80)];

const defs={
signs:{name:'Sign spacing',desc:'Locate general advance signs upstream of a hazard.',fields:[...geo,...velocity,f('count','Number of advance signs',3)]},
warning:{name:'Advance warning layout',desc:'Build a queue-based approach to a controller or PTCD. Reference chainage is the controller location.',fields:[...geo,f('permanent','Permanent posted speed (km/h)',80),...velocity,f('repeaterSpeed','Lowest posted speed across repeater intervals (km/h)',60),f('queue','Predicted queue length (m)',100),f('visibility','Visibility between primary warning and control','clear',[['clear','Continuous'],['lost','Lost / interrupted']])]},
queue:{name:'Queue estimator',desc:'Estimate storage for one approach using a Table 4.3 stopping scenario.',fields:[f('basis','Demand basis','five',[['five','Five-minute count'],['hour','Vehicles per hour']]),f('demand','Approach demand (selected basis)',25),f('heavy','Heavy vehicles (%)',10),f('minutes','Maximum stop-to-release time (minutes)',5,[2,5,10,15,30].map(x=>[x,String(x)])),f('lightSpace','Average light vehicle space (m)',6),f('heavySpace','Average heavy vehicle space (m)',20)]},
tolerance:{name:'Placement tolerance',desc:'Check measured placement against standard and designer limits.',fields:[f('type','Placement type','sign',[['sign','Signs'],['taper','Taper length'],['delineation','Delineation spacing']]),f('design','Design distance (m)',60),f('actual','Measured distance (m)',65),f('minimum','Designer minimum (m, optional)',''),f('maximum','Designer maximum (m, optional)','')]},
sight:{name:'Sight distance',desc:'Compare available visibility with the applicable table distance.',fields:[...velocity,f('available','Available sight distance (m)',100)]},
speed:{name:'Speed-zone planner',desc:'Locate one recommended Table 5.6 arrangement. Reference chainage is the target zone start.',fields:[...geo,f('transition','Speed reduction (km/h)','100-40',Object.keys(R.TRANSITIONS).map(x=>[x,x.replace('-',' → ')])),f('length','Target speed zone length (m)',200),f('customMinimum','Designer minimum for 50 km/h only (m)',150),f('risk','Risk assessment supports a 40 km/h zone over 500 m?','no',yes),f('duplicated','Duplicate signs on both sides?','no',yes)]},
devices:{name:'Cones & delineators',desc:'Count both endpoints of each separate line using maximum table spacing.',fields:[f('speed','Speed at devices (km/h)',60),f('purpose','Device use','general',[['general','General delineation'],['tc','Traffic controller approach / taper'],['crossover','Crossover / contraflow'],['paint','Freshly painted lines'],['posts','Post-mounted delineators']]),f('device','Device type','cone',[['cone','Cones'],['bollard','Bollards']]),f('length','Separate section length (m)',120),f('lines','Number of separate lines',2)]},
lanes:{name:'Lane width budget',desc:'Allow for lanes, devices and designer-specified clearances.',fields:[f('speed','Speed applying to lane (km/h)',80),f('operation','Operating arrangement','general',[['general','General traffic lanes'],['shuttle','Actively controlled shuttle lane']]),f('lanes','Number of lanes',2),f('available','Total available width (m)',9),f('existing','Existing lane width (m)',3.5),f('curve','Curve radius','straight',[['straight','Over 250 m / straight'],['medium','100–250 m'],['tight','Below 100 m']]),f('obstruction','Fixed vertical obstruction within 0.3 m?','no',yes),f('footprint','Total device / barrier footprint (m)',1),f('clearance','Total required clearances (m)',1)]},
shuttle:{name:'Shuttle timing',desc:'Explore travel, clearance and stopping time for two alternating approaches.',fields:[f('length','Controlled length (m)',300),f('speedA','Travel speed A (km/h)',40),f('speedB','Travel speed B (km/h)',40),f('releaseA','Release duration A (seconds)',60),f('releaseB','Release duration B (seconds)',60),f('allowance','Additional clearance each direction (seconds)',10),f('hold','Additional hold per cycle (seconds)',0)]},
equipment:{name:'Equipment schedule',desc:'Combine a selected sign layout and device count, then allow for supports and spares.',fields:[f('signs','Sign faces',6),f('duplicates','Extra duplicate sign faces',0),f('stands','Supports per sign face',1),f('cones','Cones',22),f('bollards','Bollards',0),f('delineators','Post-mounted delineators',0),f('spare','Spare devices (%)',10)]},
taper:{name:'Taper & buffer chainage',desc:'Calculate merge/lateral/TC tapers, safety buffer, Table 5.8 separation and cone counts.',fields:[...geo,f('speed','Speed at taper (km/h)',60),f('width','Lateral shift / lane width (m)',3.5),f('type','Taper type','merge',[['merge','Merge taper (0.6 m/s)'],['lateral','Lateral shift (1.0 m/s)'],['tc','Traffic controller shuttle (15–30 m)'],['cyclist','Cyclist / pedestrian (45°)'],['termination','Termination taper (15 m)']]),f('crest','Crest or curve restricts sight?','no',yes)]},
warrant:{name:'Shuttle warrant & length',desc:'Evaluate Table 5.4 maximum single-lane length and control method warrant.',fields:[f('demand','Two-way total volume (veh/h)',400),f('length','Proposed single-lane length (m)',200),f('speed','Approach speed (km/h)',60),f('sight','Sight distance through shuttle (m)',200),f('period','Operational period','day',[['day','Day-time'],['night','Night-time (illumination req.)']])]},
barrier:{name:'Barrier clearance & deflection',desc:'Check traffic clearance and dynamic deflection zone against available lateral space.',fields:[f('speed','Speed past barrier (km/h)',80),f('type','Barrier system','concrete',[['concrete','Anchored concrete (0.2 m defl.)'],['steel','Pinned steel (0.6 m defl.)'],['water','Water-filled (1.8 m defl. ≤70 km/h)'],['custom','Custom deflection']]),f('deflection','Custom dynamic deflection (m, optional)',0.5),f('footprint','Barrier base width (m)',0.5),f('available','Available lateral space to hazard (m)',2.0)]},
convoy:{name:'Mobile & STLI convoy',desc:'Determine front roll-ahead exclusion zone, shadow vehicle spacing and TMA warrants.',fields:[f('speed','Approach speed (km/h)',80),f('workType','Work activity','mobile',[['stli','Short-term low impact (STLI)'],['mobile','Continuous mobile (sweeping/linemarking)'],['stopgo','Stop-and-go (coring/patching)']]),f('category','Road category','cat2',[['cat1','Category 1 (local / low volume)'],['cat2','Category 2 (urban arterial / multi-lane)'],['cat3','Category 3 (motorway / rural ≥80 km/h)']])]},
vms:{name:'VMS legibility & planner',desc:'Validate MUTCD 2-frame 3-line message rules and driver reading time at approach speed.',fields:[f('speed','Approach speed (km/h)',80),f('size','VMS display size','typeB',[['typeA','Type A (180mm char — 100m)'],['typeB','Type B (280mm char — 150m)'],['typeC','Type C (400mm char — 250m)']]),f('exposure','Display time per frame (s)',2.0),f('f1l1','Frame 1 — Line 1','ROAD'),f('f1l2','Frame 1 — Line 2','WORK'),f('f1l3','Frame 1 — Line 3','AHEAD'),f('f2l1','Frame 2 — Line 1 (optional)','PREPARE'),f('f2l2','Frame 2 — Line 2 (optional)','TO STOP'),f('f2l3','Frame 2 — Line 3 (optional)','')]}
};

const drafts=Object.fromEntries(Object.entries(defs).map(([k,d])=>[k,Object.fromEntries(d.fields.map(x=>[x.key,x.value]))]));
let active='signs',mode='calculate',current=null,revealed=false;
const imports={layout:null,devices:null,speed:null};

const section=document.createElement('section');
section.id='calculator-toolbox';
section.className='tmd-tools';
section.innerHTML=`<header class="tt-head"><div><p class="tt-eyebrow">FIELD CALCULATIONS · TRAINER & TRAINEE TOOLBOX</p><h2>Traffic management calculators</h2><p>Fifteen tools with traceable rules, worked steps and practice questions.</p></div><span class="tt-badge">Queensland</span></header><div class="tt-basis">Basis: QGTTM November 2025 and Queensland-nominated AGTTM Part 3 Edition 1.1 (2021). Checked 6 November 2026. <a href="https://www.tmr.qld.gov.au/business-industry/technical-standards-publications/queensland-guide-to-temporary-traffic-management" target="_blank" rel="noopener">Check current applicability ↗</a><p>Training and design-support calculations. Confirm the applicable standard, site conditions and approved TGS before field use.</p></div><nav class="tt-nav" aria-label="Calculator selection">${Object.entries(defs).map(([k,d],i)=>`<button type="button" data-tool="${k}" aria-pressed="${k===active}"><span>${String(i+1).padStart(2,'0')}</span>${d.name}</button>`).join('')}</nav><div class="tt-work"><div class="tt-toolbar"><div class="tt-modes" aria-label="Learning mode">${[['calculate','Calculate'],['example','Worked example'],['practice','Practice']].map(([k,n])=>`<button type="button" data-mode="${k}" aria-pressed="${k===mode}">${n}</button>`).join('')}</div><div style="display:flex;gap:8px;align-items:center"><button type="button" data-drill class="tt-drill-btn" title="Pick a random calculation practice drill">🎲 Practice drill</button><button type="button" data-reset>Reset example</button></div></div><h3 id="tt-title"></h3><p id="tt-desc"></p><div class="tt-columns"><form id="tt-form" novalidate><div id="tt-fields" class="tt-fields"></div><button type="submit" class="tt-primary">Calculate</button><p id="tt-error" role="alert"></p></form><div><div id="tt-practice" hidden><h4>Try it yourself</h4><p id="tt-question"></p><label>Your answer <input id="tt-answer" type="number" step="any"></label><button type="button" data-check>Check answer</button><button type="button" data-reveal>Show worked solution</button><p id="tt-feedback" role="status"></p></div><div id="tt-result" aria-live="polite"></div></div></div><p id="tt-notice" role="status"></p></div>`;

host.prepend(section);
const $=s=>section.querySelector(s);
function values(){return Object.fromEntries(new FormData($('#tt-form')));}
function fields(){
  const d=defs[active];
  $('#tt-title').textContent=d.name;
  $('#tt-desc').textContent=d.desc;
  $('#tt-fields').innerHTML=d.fields.map(x=>`<label for="tt-${x.key}">${esc(x.label)}${x.options?`<select id="tt-${x.key}" name="${x.key}">${x.options.map(([v,l])=>`<option value="${esc(v)}" ${String(v)===String(drafts[active][x.key])?'selected':''}>${esc(l)}</option>`).join('')}</select>`:`<input id="tt-${x.key}" name="${x.key}" ${typeof drafts[active][x.key]==='number'||!isNaN(Number(drafts[active][x.key]))&&drafts[active][x.key]!==''?'type="number" step="any"':'type="text"'} ${x.key==='minimum'||x.key==='maximum'||x.key==='deflection'||x.key.startsWith('f2')?'':'required'} value="${esc(drafts[active][x.key])}">`}</label>`).join('');
  $('#tt-notice').textContent='';
  compute();
}

function diagram(r){
  if(r.points){
    const points=[...r.points].sort((a,b)=>a.position-b.position);
    return `<figure class="tt-diagram"><figcaption>Chainage schematic · not to scale · traffic toward ${esc(drafts[active].direction||'nominal')} chainage</figcaption><ol>${points.map(p=>`<li><strong>${R.fmt(p.position)} m</strong><span>${esc(p.label)}</span></li>`).join('')}</ol></figure>`;
  }
  if(r.bars){
    const max=Math.max(1,...r.bars.map(x=>x[1]));
    return `<figure class="tt-diagram"><figcaption>Calculation breakdown</figcaption>${r.bars.map(([l,v])=>`<div class="tt-bar"><span>${esc(l)}</span><strong>${R.fmt(v)}</strong><i style="width:${Math.max(0,Math.min(100,v/max*100))}%"></i></div>`).join('')}</figure>`;
  }
  return '';
}

function sourceLinks(r){
  return r.sources.map(s=>{
    const src=R.SOURCE[s.key]||{name:s.key};
    return src.url
      ? `<li><a href="${src.url}#page=${s.page}" target="_blank" rel="noopener">${esc(src.name)} ↗</a> — ${esc(s.clause)} (PDF page ${s.page})</li>`
      : `<li><button type="button" class="tt-source" data-source="${s.key}" data-page="${s.page}">${esc(src.name)} ↗</button> — ${esc(s.clause)} (PDF page ${s.page})</li>`;
  }).join('');
}

function body(r){
  return `<div class="tt-answer ${r.status==='outside'?'tt-outside':''}"><span>${esc(r.title)}</span><strong>${R.fmt(r.value)} <small>${esc(r.unit)}</small></strong>${r.status?`<p>${esc({within:'Within the checked numerical limits',outside:'Outside the checked numerical limits',review:'Further site review required'}[r.status])}</p>`:''}</div><div class="tt-table-wrap"><table><caption>Calculated results</caption><tbody>${r.rows.map(row=>`<tr>${row.map((v,i)=>`<${i?'td':'th'}${i?'':' scope="row"'}>${esc(v)}</${i?'td':'th'}>`).join('')}</tr>`).join('')}</tbody></table></div>${diagram(r)}<details ${mode==='example'||mode==='practice'?'open':''}><summary>Worked steps</summary><ol>${r.steps.map(x=>`<li>${esc(x)}</li>`).join('')}</ol></details><div class="tt-notes"><h4>Application notes</h4><ul>${r.notes.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>${r.sources&&r.sources.length?`<details><summary>Rules and source documents</summary><ul>${sourceLinks(r)}</ul></details>`:'<p class="tt-muted">Quantity arithmetic; no prescribed design rule.</p>'}`;
}

function compute(){
  drafts[active]=values();
  current=null;
  $('#tt-error').textContent='';
  $('#tt-feedback').textContent='';
  $('#tt-practice').hidden=true;
  $('#tt-result').innerHTML='';
  try{
    current=R.calculate[active](drafts[active]);
  }catch(e){
    $('#tt-error').textContent=e.message;
    return;
  }
  if(mode==='practice'&&!revealed){
    $('#tt-practice').hidden=false;
    $('#tt-question').textContent=`Calculate: ${current.title.toLowerCase()} (${current.unit}). Round to two decimal places if needed.`;
    return;
  }
  const scheduleBtn=['signs','warning','devices','speed','taper','convoy'].includes(active)?'<button type="button" data-schedule>Use in equipment schedule</button>':'';
  const queueTransfer=active==='queue'?'<button type="button" data-warning>Use queue in warning layout</button>':'';
  const shuttleQueue=active==='shuttle'?'<button type="button" data-shuttle-queue>Transfer stopping time to Queue estimator</button>':'';
  const warrantShuttle=active==='warrant'?'<button type="button" data-warrant-shuttle>Transfer length to Shuttle timing</button>':'';
  const barrierLanes=active==='barrier'?'<button type="button" data-barrier-lanes>Transfer footprint to Lane width budget</button>':'';
  const taperDevices=active==='taper'?'<button type="button" data-taper-devices>Transfer cones to Equipment schedule</button>':'';

  $('#tt-result').innerHTML=body(current)+`<div class="tt-actions"><button type="button" data-print>Print / Save PDF</button><button type="button" data-csv>Export CSV</button>${queueTransfer}${scheduleBtn}${shuttleQueue}${warrantShuttle}${barrierLanes}${taperDevices}</div>`;
}

function select(key){
  active=key;
  revealed=false;
  section.querySelectorAll('[data-tool]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.tool===active));
  fields();
}

function csv(){
  const rows=[
    ['Calculator',defs[active].name],
    ['Basis','QGTTM Nov 2025 / AGTTM03-21 Ed 1.1'],
    ['Generated',new Date().toISOString()],
    [],
    ['INPUT','VALUE'],
    ...defs[active].fields.map(f=>[f.label,drafts[active][f.key]]),
    [],
    ['RESULT','VALUE','NOTE'],
    ...current.rows,
    [],
    ['WORKED STEPS'],
    ...current.steps.map(x=>[x]),
    [],
    ['APPLICATION NOTES'],
    ...current.notes.map(x=>[x]),
    [],
    ['SOURCES'],
    ...(current.sources||[]).map(s=>[(R.SOURCE[s.key]||{}).name||s.key,s.clause,'PDF page '+s.page])
  ];
  const data=rows.map(row=>row.map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(',')).join('\r\n');
  const url=URL.createObjectURL(new Blob(['\uFEFF'+data],{type:'text/csv;charset=utf-8'}));
  const a=document.createElement('a');
  a.href=url;
  a.download=`tmd-${active}.csv`;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}

function print(){
  const w=window.open('','_blank');
  if(!w){$('#tt-notice').textContent='Allow pop-ups to open the printable calculation.';return;}
  w.opener=null;
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(defs[active].name)} — TMD Training</title><style>body{font:14px/1.5 system-ui;color:#172b3a;max-width:900px;margin:30px auto;padding:20px}table{border-collapse:collapse;width:100%}th,td{border:1px solid #ccd5da;padding:8px;text-align:left}h1{font-size:26px}strong{font-weight:700}.tt-answer strong{font-size:30px;display:block}.tt-diagram{background:#f8fafc;border:1px solid #e2e8f0;padding:12px;border-radius:6px;margin:15px 0}.tt-diagram ol{list-style:none;padding:0;display:flex;flex-wrap:wrap;gap:8px}.tt-diagram li{border:1px solid #cbd5e1;padding:4px 8px;border-radius:4px;background:#fff;font-size:12px}.tt-bar{margin:4px 0}.tt-bar i{display:block;height:6px;background:#0d9488;border-radius:3px}button{padding:12px}li{margin:5px 0}summary{font-weight:700}@media print{button{display:none}body{margin:0;padding:0}tr{break-inside:avoid}.tt-diagram{break-inside:avoid}}</style></head><body><button id="print">Print / Save as PDF</button><h1>${esc(defs[active].name)}</h1><p>QGTTM November 2025 · AGTTM03-21 Edition 1.1 · ${esc(new Date().toLocaleString('en-AU',{timeZone:'Australia/Brisbane'}))} (Brisbane)</p><p>Training / design support; confirm site conditions and approved TGS.</p><h2>Inputs</h2><table>${defs[active].fields.map(f=>`<tr><th>${esc(f.label)}</th><td>${esc(f.options?(f.options.find(([v])=>String(v)===String(drafts[active][f.key]))||[])[1]:drafts[active][f.key])}</td></tr>`).join('')}</table><h2>Results</h2>${body(current)}</body></html>`);
  w.document.close();
  w.document.querySelectorAll('details').forEach(d=>d.open=true);
  w.document.getElementById('print').onclick=()=>w.print();
  w.document.querySelectorAll('[data-source]').forEach(b=>b.replaceWith(w.document.createTextNode(b.textContent)));
}

$('#tt-form').addEventListener('submit',e=>{e.preventDefault();revealed=false;compute();});
$('#tt-form').addEventListener('input',()=>{revealed=false;compute();});

section.addEventListener('click',async e=>{
  const b=e.target.closest('button');
  if(!b)return;
  if(b.dataset.tool){select(b.dataset.tool);return;}
  if(b.dataset.mode){
    mode=b.dataset.mode;
    revealed=false;
    section.querySelectorAll('[data-mode]').forEach(x=>x.setAttribute('aria-pressed',x.dataset.mode===mode));
    compute();
    return;
  }
  if(b.hasAttribute('data-reset')){
    drafts[active]=Object.fromEntries(defs[active].fields.map(f=>[f.key,f.value]));
    revealed=false;
    fields();
    return;
  }
  if(b.hasAttribute('data-drill')){
    const keys=Object.keys(defs);
    const randKey=keys[Math.floor(Math.random()*keys.length)];
    mode='practice';
    revealed=false;
    section.querySelectorAll('[data-mode]').forEach(x=>x.setAttribute('aria-pressed',x.dataset.mode===mode));
    select(randKey);
    $('#tt-notice').textContent='Practice drill selected: solve the problem before checking the solution.';
    return;
  }
  if(b.hasAttribute('data-check')&&current){
    const a=$('#tt-answer').value;
    $('#tt-feedback').textContent=a!==''&&Math.abs(Number(a)-current.primary)<=0.011
      ? 'Correct. Open the worked solution to compare your method.'
      : 'Try again. Use the selected inputs and units, or open the worked solution.';
    return;
  }
  if(b.hasAttribute('data-reveal')){revealed=true;compute();return;}
  if(b.hasAttribute('data-csv')&&current)csv();
  if(b.hasAttribute('data-print')&&current)print();
  if(b.hasAttribute('data-warning')&&current){
    drafts.warning.queue=current.primary;
    select('warning');
    $('#tt-notice').textContent='Queue transferred. Check the warning-layout speeds and controller chainage.';
  }
  if(b.hasAttribute('data-shuttle-queue')&&current&&current.transfer){
    const mins=current.transfer.queueMinutes;
    drafts.queue.minutes=mins;
    select('queue');
    $('#tt-notice').textContent=`Stopping delay transferred (${mins} min Table 4.3 scenario). Enter approach demand.`;
  }
  if(b.hasAttribute('data-warrant-shuttle')&&current&&current.transfer){
    drafts.shuttle.length=current.transfer.shuttleLength;
    drafts.shuttle.speedA=current.transfer.speed;
    drafts.shuttle.speedB=current.transfer.speed;
    select('shuttle');
    $('#tt-notice').textContent='Single-lane length transferred to Shuttle timing.';
  }
  if(b.hasAttribute('data-barrier-lanes')&&current&&current.transfer){
    drafts.lanes.footprint=current.transfer.footprint;
    drafts.lanes.clearance=current.transfer.clearance;
    select('lanes');
    $('#tt-notice').textContent='Barrier footprint and clearance allowance transferred to Lane width budget.';
  }
  if(b.hasAttribute('data-taper-devices')&&current&&current.items){
    imports.taper={name:defs[active].name,items:current.items};
    const items=Object.values(imports).filter(Boolean).flatMap(x=>x.items);
    drafts.equipment.cones=items.filter(x=>x.kind==='cone').reduce((s,x)=>s+x.quantity,0);
    select('equipment');
    $('#tt-notice').textContent='Taper cones transferred to Equipment schedule.';
  }
  if(b.hasAttribute('data-schedule')&&current){
    imports[active==='devices'?'devices':active==='speed'?'speed':active==='taper'?'taper':active==='convoy'?'convoy':'layout']={name:defs[active].name,items:current.items};
    const items=Object.values(imports).filter(Boolean).flatMap(x=>x.items);
    const sum=k=>items.filter(x=>x.kind===k).reduce((s,x)=>s+x.quantity,0);
    drafts.equipment.signs=sum('sign');
    drafts.equipment.cones=sum('cone');
    drafts.equipment.bollards=sum('bollard');
    drafts.equipment.delineators=sum('delineator');
    select('equipment');
    $('#tt-notice').textContent='Replaced base quantities from: '+Object.values(imports).filter(Boolean).map(x=>x.name).join(' + ')+'. Add duplicate signs, zone-end signs and other required equipment; confirm shared endpoints. Each transfer replaces its previous category.';
  }
  if(b.dataset.source){
    const popup=window.open('','_blank');
    try{
      if(!window.TMDCloud?.courseFileUrl)throw Error('Sign in to open the course source document.');
      const url=await window.TMDCloud.courseFileUrl(R.SOURCE[b.dataset.source].path);
      if(!url)throw Error('This source document is not available in the course library.');
      if(popup){popup.opener=null;popup.location.href=url+'#page='+b.dataset.page;}
      else $('#tt-notice').textContent='Allow pop-ups to open the source document.';
    }catch(err){
      if(popup)popup.close();
      $('#tt-notice').textContent=err.message;
    }
  }
});

fields();
})();
