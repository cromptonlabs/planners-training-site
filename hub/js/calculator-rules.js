/* Queensland calculator rules. Source editions checked 6 November 2026.
   QGTTM November 2025 with nominated AGTTM03-21 Edition 1.1.
   These pure functions return an auditable calculation, not design approval. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.TMDCalculators = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const SOURCE = {
    q3: { name: 'QGTTM Part 3 · November 2025', url: 'https://www.tmr.qld.gov.au/_/media/busind/techstdpubs/traffic-management/qgttm/qgttm-part-3.pdf' },
    q4: { name: 'QGTTM Part 4 · November 2025', url: 'https://www.tmr.qld.gov.au/_/media/busind/techstdpubs/traffic-management/qgttm/qgttm-part-4.pdf' },
    q5: { name: 'QGTTM Part 5 · November 2025', url: 'https://www.tmr.qld.gov.au/_/media/busind/techstdpubs/traffic-management/qgttm/qgttm-part-5.pdf' },
    q6: { name: 'QGTTM Part 6 · November 2025', url: 'https://www.tmr.qld.gov.au/_/media/busind/techstdpubs/traffic-management/qgttm/qgttm-part-6.pdf' },
    a3: { name: 'AGTTM Part 3 · Edition 1.1 (2021)', path: 'AGTTM/AGTTM03-21_Guide_to_Temporary_Traffic_Management_Part_3_Static_Worksites.pdf' },
    mutcd3: { name: 'Queensland MUTCD Part 3', url: 'https://www.tmr.qld.gov.au/business-industry/technical-standards-publications/manual-of-uniform-traffic-control-devices' }
  };
  const n = (v, label, min = 0, max = 10000000) => {
    if (v === '' || v == null || !Number.isFinite(Number(v)) || Number(v) < min || Number(v) > max) throw Error(`${label}: enter a number from ${min} to ${max}.`);
    return Number(v);
  };
  const integer = (v, label, min = 0, max = 1000) => { const x=n(v,label,min,max); if(!Number.isInteger(x)) throw Error(`${label}: enter a whole number.`); return x; };
  const speed = v => integer(v, 'Speed', 10, 130);
  const fmt = v => Number(v.toFixed(2)).toLocaleString('en-AU', {maximumFractionDigits:2});
  const spacing = v => v <= 55 ? 15 : v <= 65 ? 45 : v;
  const sight = v => v <= 45 ? 50 : v <= 55 ? 70 : v <= 65 ? 90 : 2*v;
  const rwa = v => v <= 55 ? 30 : v <= 65 ? 90 : v <= 75 ? 140 : v <= 85 ? 240 : 4*v;
  const taperTable = (v, type) => {
    if (type === 'merge') return v <= 45 ? 15 : v <= 55 ? 30 : v <= 65 ? 60 : v <= 75 ? 115 : v <= 85 ? 130 : v <= 95 ? 145 : v <= 105 ? 160 : 180;
    if (type === 'lateral') return v <= 45 ? 15 : v <= 55 ? 15 : v <= 65 ? 30 : v <= 75 ? 70 : v <= 85 ? 80 : v <= 95 ? 90 : v <= 105 ? 100 : 110;
    if (type === 'tc') return v <= 55 ? 15 : 30;
    return 15;
  };
  const table58Gap = v => v <= 45 ? 10 : v <= 55 ? 25 : v <= 65 ? 70 : Math.round(1.5 * v);
  const table54Max = demand => {
    if (demand <= 300) return 800;
    if (demand <= 350) return 600;
    if (demand <= 400) return 400;
    if (demand <= 500) return 250;
    if (demand <= 600) return 150;
    if (demand <= 700) return 100;
    if (demand <= 800) return 70;
    return 0;
  };
  const barrierClearance = v => v <= 40 ? 0.3 : v <= 80 ? 0.5 : 1.0;

  function effective(p) { const v=speed(p.speed); return p.recent === 'yes' ? Math.max(v,speed(p.previous)) : v; }
  function geometry(p) { const c=n(p.chainage,'Reference chainage',-10000000); if(!['increasing','decreasing'].includes(p.direction)) throw Error('Select a direction of travel.'); const d=p.direction==='increasing'?1:-1; return {c,d,at:offset=>c+d*offset}; }
  function result(title, value, unit, rows, steps, notes, sources, extra={}) { return {title,value,unit,rows,steps,notes,sources,...extra}; }
  const signItem = (label,quantity=1) => ({label,quantity,kind:'sign'});

  function signs(p) {
    const g=geometry(p),v=effective(p),d=spacing(v),count=integer(p.count,'Sign count',1,30);
    const points=Array.from({length:count},(_,i)=>({label:`Sign ${i+1}`,position:g.at(-(count===1?2:i+1)*d),offset:-(count===1?2:i+1)*d}));
    return result('Sign spacing',d,'m',points.map(x=>[x.label,`${fmt(x.position)} m chainage`,`${fmt(-x.offset)} m upstream`]),
      [`Applicable speed = ${v} km/h.`, `Table 2.2 gives D = ${d} m.`,count===1?'A single advance warning sign is placed at 2D.':'First sign is D from the hazard; successive signs are D apart.'],
      ['General advance signs only. Traffic-control signs, side roads and special arrangements have their own rules.','Check visibility at each sign and any constraints. The higher speed applies within the first 200 m after a speed reduction.'],
      [{key:'q3',clause:'§2.5.3, Table 2.2 and Figure 2.2',page:20}],{points:[...points,{label:'Hazard / taper',position:g.c}],primary:d,items:[signItem('Advance warning sign (select type on TGS)',count)]});
  }

  function queue(p) {
    const demand=n(p.demand,p.basis==='five'?'Five-minute approach count':'Hourly approach flow',0,100000),hv=n(p.heavy,'Heavy vehicles (%)',0,100);
    if(!['five','hour'].includes(p.basis))throw Error('Select a traffic-count basis.');
    const minutes=n(p.minutes,'Maximum stopping time',2,30);if(![2,5,10,15,30].includes(minutes))throw Error('Select a stopping time from Table 4.3.');
    const lightSpace=n(p.lightSpace,'Average vehicle space',1,50),heavySpace=n(p.heavySpace,'Heavy vehicle space',1,100);
    const five=p.basis==='five'?demand:demand/12;
    const light=Math.ceil(five*(1-hv/100)*minutes/5-1e-10),heavy=Math.ceil(five*hv/100*minutes/5-1e-10);
    const raw=light*lightSpace+heavy*heavySpace,min=lightSpace+heavySpace,length=Math.max(raw,min);
    return result('Estimated queue',length,'m', [['Light vehicles',light,`${fmt(light*lightSpace)} m`],['Heavy vehicles',heavy,`${fmt(heavy*heavySpace)} m`],['Minimum queue',`${fmt(min)} m`,'One average + one heavy vehicle']],
      [`Five-minute demand = ${fmt(five)} vehicles per approach.`,`Stopped demand = five-minute demand × ${minutes}/5; split by ${hv}% heavy vehicles, rounding each vehicle count up.`,`Queue = max(${fmt(raw)}, ${fmt(min)}) = ${fmt(length)} m.`],
      ['Use representative peak approach demand and the complete stop-to-release duration. Traffic surges and multi-lane storage require a site-specific check.','Default spaces are 6 m and 20 m. Use longer representative vehicles where the traffic composition requires it.'],
      [{key:'q3',clause:'§4.8 and Table 4.3',page:41}],{primary:length,bars:[['Light vehicles',light*lightSpace],['Heavy vehicles',heavy*heavySpace]],counts:{light,heavy}});
  }

  function warning(p) {
    const g=geometry(p),permanent=speed(p.permanent),v=effective(p),posted=speed(p.repeaterSpeed),q=n(p.queue,'Predicted queue',0,10000);
    const sd=sight(v),primaryDistance=6+q+sd,rwaDistance=rwa(permanent),maxRepeat=posted<=55?60:180;
    const points=[{label:'Controller / PTCD',offset:0},{label:'STOP HERE sign / stop line',offset:-6},{label:'Predicted queue end',offset:-(6+q)},{label:'Primary PREPARE TO STOP + control warning',offset:-primaryDistance},{label:'ROADWORK AHEAD / VMS',offset:-(primaryDistance+rwaDistance)}];
    const notes=['Queue length is measured upstream from the stop line, 6 m before the controller.','This covers a straight through-road approach. Intersections, side roads, sign duplication, visibility and end-of-queue protection still need layout review.'];
    const anchors=[0,primaryDistance];let extra=0,repeats=0;
    if(primaryDistance>240){points.push({label:'Additional PREPARE TO STOP',offset:-120});anchors.push(120);extra=1;}
    if(primaryDistance>300||p.visibility==='lost'){
      anchors.sort((a,b)=>a-b);for(let i=1;i<anchors.length;i++){const count=Math.ceil((anchors[i]-anchors[i-1])/maxRepeat);for(let j=1;j<count;j++){points.push({label:'Suggested repeater PREPARE TO STOP',offset:-(anchors[i-1]+j*(anchors[i]-anchors[i-1])/count)});repeats++;}}
      notes.push(`Repeater candidates shown at gaps no larger than ${maxRepeat} m. Repeater signs are for consideration; confirm visibility and the lowest posted speed across each interval.`);
    }
    if(v>60){points.push({label:'60 km/h zone start (minimum upstream position)',offset:-(primaryDistance+spacing(v))});notes.push('Complete the speed-reduction arrangement in the speed-zone planner; duplicate required speed signs.');}
    points.forEach(x=>x.position=g.at(x.offset));points.sort((a,b)=>a.offset-b.offset);
    const items=[signItem('ROADWORK AHEAD sign / VMS',1),signItem('PREPARE TO STOP',1+extra+repeats),signItem('Control warning sign (select type)',1),signItem('STOP HERE sign (where warranted)',1),{label:'Centreline cones at controller',quantity:4,kind:'cone'}];
    return result('Primary warning upstream of controller',primaryDistance,'m',points.map(x=>[x.label,`${fmt(x.position)} m chainage`,`${fmt(-x.offset)} m upstream`]),
      [`Queue end = controller − travel direction × (6 + ${fmt(q)}) m.`,`Primary warning = queue end − travel direction × ${sd} m sight distance.`,`ROADWORK AHEAD is another ${rwaDistance} m upstream (permanent speed ${permanent} km/h).`],notes,
      [{key:'q3',clause:'§4.8, Tables 4.4(a)/(b)',page:38},{key:'a3',clause:'Table 2.3',page:23}],{points,items,primary:primaryDistance});
  }

  function tolerance(p) {
    const design=n(p.design,'Design distance',0.01),actual=n(p.actual,'Measured distance');
    if(!['sign','taper','delineation'].includes(p.type))throw Error('Select a device type.');
    let low=p.type==='delineation'?0:design*0.9,high=p.type==='sign'?design+Math.max(design*0.25,15):design*(p.type==='taper'?1.25:1.1);
    const baseLow=low,baseHigh=high;
    if(p.minimum!==''&&p.minimum!=null)low=Math.max(low,n(p.minimum,'Designer minimum'));
    if(p.maximum!==''&&p.maximum!=null)high=Math.min(high,n(p.maximum,'Designer maximum'));
    if(low>high)throw Error('The designer limits and tolerance range do not overlap. Check the entered limits.');
    const pass=actual>=low&&actual<=high;
    return result('Permitted upper distance',high,'m',[['Standard range',`${fmt(baseLow)}–${fmt(baseHigh)} m`],['Effective range',`${fmt(low)}–${fmt(high)} m`],['Measured',`${fmt(actual)} m`,pass?'Within entered limits':'Outside entered limits']],
      [p.type==='sign'?'Signs: −10%; increase by the greater of 25% or 15 m.':p.type==='taper'?'Tapers: −10% to +25%.':'Delineation: no minimum in the tolerance rule; maximum +10%.','Intersect that range with any designer-specified minimum and maximum.'],
      ['Record and initial site adjustments on the TGS. Exceeding tolerances requires TMD authorisation.','No delineation minimum does not mean devices can obstruct traffic or accessible paths.'],[{key:'q6',clause:'§6.8 Tolerances',page:11}],{primary:high,status:pass?'within':'outside',range:{low,high,actual}});
  }

  function visibility(p) {
    const v=effective(p),required=sight(v),available=n(p.available,'Available sight distance'),delta=available-required;
    return result('Required sight distance',required,'m',[['Available',`${fmt(available)} m`],['Margin',`${fmt(delta)} m`,delta>=0?'Meets table distance':'Distance shortfall']],
      [`Applicable speed = ${v} km/h.`,`AGTTM03-21 Table 2.3 gives ${required} m.`,`Margin = ${fmt(available)} − ${required} = ${fmt(delta)} m.`],
      ['Check actual line of sight, sign readability, curves, crests, vegetation and parked vehicles. A table-distance result does not establish visibility.','On downgrades, advance sign placement may need to be increased; the calculator does not invent a percentage multiplier.'],
      [{key:'a3',clause:'§2.5.4, Table 2.3',page:23},{key:'q3',clause:'§2.5.4 and Figure 2.2 speed selection',page:26}],{primary:required,bars:[['Required',required],['Available',available]],status:delta>=0?'within':'outside'});
  }

  // One recommended arrangement per supported pair, transcribed from QGTTM Table 5.6.
  const TRANSITIONS={
    '60-50':{stages:[50]},'50-40':{stages:[40]},'40-30':{stages:[30]},
    '100-80':{stages:[80]},'80-60':{stages:[60]},'60-40':{stages:[40]},
    '110-80':{stages:[80],ahead:80},'90-60':{stages:[60],ahead:60},'70-40':{stages:[40],ahead:40},
    '100-60':{stages:[80,60]},'80-40':{stages:[60,40]},
    '110-60':{stages:[80,60]},'100-50':{stages:[50],ahead:50},'90-40':{stages:[60,40]},
    '110-50':{stages:[80,60,50]},'100-40':{stages:[80,60,40]},'110-40':{stages:[80,60,40]}
  };

  function speedZone(p) {
    const t=TRANSITIONS[p.transition];if(!t)throw Error('Select a listed speed-reduction arrangement.');
    const g=geometry(p),from=Number(p.transition.split('-')[0]),target=t.stages[t.stages.length-1],length=n(p.length,'Target zone length',1,100000);
    const min=target<40?100:target===40?100:target===50?n(p.customMinimum,'Designer minimum for 50 km/h zone',1,100000):target===60?150:500,max=target<40?200:target===40?(p.risk==='yes'?1000:500):Infinity;
    const duplicated=p.duplicated==='yes';
    const mult=duplicated?2:1;
    const points=[{label:`${target} km/h zone starts`,offset:0,position:g.c},{label:'End of target speed zone (Speed restriction ends / Normal speed)',offset:length,position:g.at(length)}];
    let offset=0;for(let i=t.stages.length-2;i>=0;i--){const s=t.stages[i],zone=s===80?300:150;offset-=zone;points.push({label:`${s} km/h intermediate zone starts`,offset,position:g.at(offset)});}
    if(t.ahead){const aheadDistance=2*from;points.push({label:`${t.ahead} km/h AHEAD sign`,offset:-aheadDistance,position:g.at(-aheadDistance)});}
    const inRange=length>=min&&length<=max;
    const notes=[
      'Select the temporary speed from the site conditions in Table 5.5 before using this planner.',
      ...(target===50?['Table 5.5 does not list a 50 km/h zone length. The minimum entered here is a designer assumption requiring review, not a prescribed value.']:[]),
      'Intermediate 80 km/h buffer uses 300 m; 60 km/h uses 150 m. The target 80 km/h work zone uses 500 m minimum.',
      'A 40 km/h zone longer than 500 m requires a risk assessment, up to 1000 m. Confirm duplication, repeaters and all site conditions.'
    ];
    let repeats=0;
    if(length>1000){
      repeats=Math.floor((length-1)/1000);
      notes.push(`Zone length exceeds 1000 m: QGTTM §5.5 recommends intermediate repeater speed signs at approximately 1000 m intervals (rural 2000 m). Candidate repeaters: ${repeats}.`);
    }
    const items=[
      ...t.stages.map(s=>signItem(`${s} km/h speed limit`,mult)),
      ...(t.ahead?[signItem(`${t.ahead} km/h AHEAD`,mult)]:[]),
      signItem('Speed restriction ends / Normal speed reinstatement sign',mult),
      ...(repeats>0?[signItem(`${target} km/h repeater speed limit`,repeats*mult)]:[] )
    ];
    return result(target===50?'Designer minimum target-zone length':'Minimum target-zone length',min,'m',points.sort((a,b)=>a.offset-b.offset).map(x=>[x.label,`${fmt(x.position)} m chainage`]),
      [`Selected recommended arrangement: ${from} → ${t.ahead?`${t.ahead} AHEAD → `:''}${t.stages.join(' → ')} km/h.`,`Target zone recommendation: ${min} m${Number.isFinite(max)?` to ${max} m`:' minimum'}.`,`Entered target length: ${length} m — ${inRange?'within length recommendation':'outside length recommendation'}.`,`Bilateral duplication: ${duplicated?'Yes (signs duplicated on both sides of carriageway)':'No (single-side installation)'}.`],
      notes,[{key:'q3',clause:'§5.5.1, Tables 5.5/5.6 and Speed Limit AHEAD placement',page:68}],{primary:min,points,status:inRange?(target===50?'review':'within'):'outside',items});
  }

  function deviceSpacing(v,purpose) {if(purpose==='tc')return 4;if(purpose==='crossover')return 2;if(purpose==='posts')return v<=75?24:60;if(purpose==='paint')return v<=55?4:v<=75?24:60;return v<=55?4:v<=75?12:18;}

  function devices(p) {
    const v=speed(p.speed),length=n(p.length,'Section length'),lines=integer(p.lines,'Device lines',1,50),spacingValue=deviceSpacing(v,p.purpose);
    if(!['general','tc','crossover','paint','posts'].includes(p.purpose))throw Error('Select a device use.');
    const each=length===0?0:Math.ceil(length/spacingValue)+1,total=each*lines;
    return result('Device quantity',total,'devices',[['Maximum table spacing',`${spacingValue} m`],['Per separate line',each],['Separate lines',lines]],
      [`Intervals = ceil(${fmt(length)} ÷ ${spacingValue}).`,'A non-zero separate line includes both endpoints.',`Total = ${each} × ${lines} = ${total}.`],
      ['Count each separate taper/work-area section separately. Shared endpoints may be counted once in the final schedule.','Use the speed limit where devices are installed. Reduce spacing for site hazards as required.'],
      [{key:'a3',clause:'Table 5.3',page:71},{key:'q3',clause:'§5.4 and §5.4.1',page:58}],{primary:total,bars:[['Devices per line',each],['Total devices',total]],items:[{label:p.purpose==='posts'?'Post-mounted delineators':p.device==='bollard'?'Bollards':'Cones',quantity:total,kind:p.purpose==='posts'?'delineator':p.device==='bollard'?'bollard':'cone'}]});
  }

  function lanes(p) {
    const v=speed(p.speed),lanes=integer(p.lanes,'Lane count',1,10),available=n(p.available,'Available width',0.1,100),existing=n(p.existing,'Existing lane width',1,10),footprint=n(p.footprint,'Total device footprint',0,50),clear=n(p.clearance,'Total clearance allowance',0,50);
    const nominal=p.operation==='shuttle'?3:v<=60?3:v<=90?3.2:3.4;
    if(!['general','shuttle'].includes(p.operation))throw Error('Select an operating arrangement.');
    if(p.operation==='shuttle'&&lanes!==1)throw Error('Active shuttle flow uses one shared lane.');
    const base=Math.min(nominal,existing),widen=p.curve==='straight'?0:0.5,perLane=base+widen,total=perLane*lanes+footprint+clear,margin=available-total;
    if(!['straight','medium','tight'].includes(p.curve))throw Error('Select a curve radius.');
    const review=p.curve!=='straight'||p.obstruction==='yes';
    return result('Width budget',total,'m',[['Base lane width',`${fmt(base)} m`],['Curve allowance per lane',`${widen} m`],['Lanes + devices + clearances',`${fmt(total)} m`],['Width remaining',`${fmt(margin)} m`,margin<0?'Insufficient width':review?'Further width review required':'Fits entered width budget']],
      [`Table lane width = ${nominal} m; existing lane width = ${existing} m.`,`Base = min(table, existing); add ${widen} m per lane for the selected curve.`,`Budget = ${fmt(perLane)} × ${lanes} + ${footprint} + ${clear} = ${fmt(total)} m.`],
      ['Lane width uses the speed applying to that road length. The table minimum is not greater than the existing width.','Curves of 250 m radius or less and fixed vertical obstructions within 0.3 m need wider-lane consideration. For radius below 100 m, assess long-vehicle swept paths.','Footprint and clearance allowances are designer inputs; barrier deflection must come from the selected system.'],
      [{key:'q3',clause:'§2.5.8, Table 2.5 and footnote',page:28}],{primary:total,status:margin<0?'outside':review?'review':'within',bars:[['Lanes',perLane*lanes],['Device footprint',footprint],['Clearances',clear],['Available',available]]});
  }

  function shuttle(p) {
    const length=n(p.length,'Controlled length',1,10000),a=speed(p.speedA),b=speed(p.speedB),releaseA=n(p.releaseA,'Release A',1,3600),releaseB=n(p.releaseB,'Release B',1,3600),allow=n(p.allowance,'Extra clearance each direction',0,600),hold=n(p.hold,'Additional hold per cycle',0,3600);
    const clearA=3.6*length/a+allow,clearB=3.6*length/b+allow,cycle=releaseA+clearA+releaseB+clearB+hold,stopA=clearA+releaseB+clearB+hold,stopB=clearB+hold+releaseA+clearA;
    const maxStop=Math.max(stopA,stopB);
    const tableMinutes=maxStop<=120?2:maxStop<=300?5:maxStop<=600?10:maxStop<=900?15:30;
    return result('Estimated cycle duration',cycle,'s',[['A clearance',`${fmt(clearA)} s`],['B clearance',`${fmt(clearB)} s`],['A stopped interval',`${fmt(stopA)} s`],['B stopped interval',`${fmt(stopB)} s`],['Table 4.3 queue stop time',`${tableMinutes} min`, `Worst-case stopped hold: ${fmt(maxStop)} s`]],
      [`Travel time A = 3.6 × ${length} ÷ ${a}; add ${allow} s clearance allowance.`,`Travel time B = 3.6 × ${length} ÷ ${b}; add ${allow} s clearance allowance.`,`Cycle = release A + clearance A + release B + clearance B + hold = ${fmt(cycle)} s.`,`Worst-case stopped delay = ${fmt(maxStop)} s; maps to ${tableMinutes} min scenario in Table 4.3.`],
      ['Scenario estimate for two alternating approaches. Clearance starts after the last released vehicle enters the controlled length.','Allow for slow vehicles, grades, discharge queues and all-red/operating requirements. This does not program or approve portable signal timings.','Round the estimated stopping duration up to an appropriate Table 4.3 scenario for the queue calculator and monitor actual operation.'],
      [{key:'q3',clause:'§4.8 stopping-time considerations; arithmetic timing model',page:41}],{primary:cycle,bars:[['Release A',releaseA],['Clearance A',clearA],['Release B',releaseB],['Clearance B',clearB],['Hold',hold]],transfer:{queueMinutes:tableMinutes}});
  }

  function equipment(p) {
    const signs=integer(p.signs,'Sign faces',0,10000),duplicate=integer(p.duplicates,'Extra duplicate sign faces',0,10000),stands=integer(p.stands,'Supports per sign',1,10),cones=integer(p.cones,'Cones',0,100000),bollards=integer(p.bollards,'Bollards',0,100000),spare=n(p.spare,'Spare devices (%)',0,100),delineators=integer(p.delineators==null?0:p.delineators,'Post-mounted delineators',0,100000);
    const c=Math.ceil(cones*(1+spare/100)),b=Math.ceil(bollards*(1+spare/100)),faces=signs+duplicate,d=Math.ceil(delineators*(1+spare/100));
    return result('Sign faces',faces,'faces',[['Sign faces',faces],['Sign supports',faces*stands],['Cones incl. spares',c],['Bollards incl. spares',b],['Post-mounted delineators incl. spares',d]],
      [`Sign faces = ${signs} + ${duplicate} duplicates.`,`Supports = ${faces} × ${stands}.`,`Devices include ${spare}% spares, rounded up by type.`],
      ['Quantities only: confirm sign codes, sizes, support type, duplication and the approved TGS.','Transfer a warning layout OR a general sign layout to avoid counting two alternative layouts together.'],[],{primary:faces,bars:[['Sign faces',faces],['Supports',faces*stands],['Cones',c],['Bollards',b],['Post-mounted delineators',d]],items:[{label:'Sign faces',quantity:faces},{label:'Sign supports',quantity:faces*stands},{label:'Cones',quantity:c},{label:'Bollards',quantity:b},{label:'Post-mounted delineators',quantity:d}]});
  }

  /* Tool 11: Taper & Buffer Chainage */
  function taperBuffer(p) {
    const g=geometry(p),v=speed(p.speed),w=n(p.width,'Lateral shift or lane width',0.1,20);
    if(!['merge','lateral','tc','cyclist','termination'].includes(p.type))throw Error('Select a taper type.');
    let taperLen=0,rateText='';
    if(p.type==='merge'){
      const base35=taperTable(v,'merge');
      taperLen=w===3.5?base35:Math.max(15,Math.round(base35*w/3.5));
      rateText=`Merge taper: 0.6 m/s lateral shift basis. Standard 3.5m lane gives ${base35} m (Table 5.7). For ${w} m width = ${taperLen} m.`;
    }else if(p.type==='lateral'){
      const base35=taperTable(v,'lateral');
      taperLen=w===3.5?base35:Math.max(15,Math.round(base35*w/3.5));
      rateText=`Lateral shift taper: 1.0 m/s lateral shift basis. Standard 3.5m lane gives ${base35} m (Table 5.7). For ${w} m width = ${taperLen} m.`;
    }else if(p.type==='tc'){
      taperLen=taperTable(v,'tc');
      rateText=`Traffic controller / PTCD taper: Table 5.7 gives ${taperLen} m (15 m ≤55 km/h, 30 m 56–65 km/h). Starts ≥6 m ahead of TC.`;
    }else if(p.type==='cyclist'){
      taperLen=Math.max(5,Math.round(w));
      rateText=`Cyclist / pedestrian taper: 45° (1:1) transition gives ${taperLen} m for ${w} m lateral shift.`;
    }else{
      taperLen=15;
      rateText='Termination taper: 15 m minimum downstream taper.';
    }
    const baseBuffer=v<=45?15:v<=55?20:v<=65?25:30;
    const buffer=p.crest==='yes'?Math.min(100,Math.max(baseBuffer,sight(v))):baseBuffer;
    const gap58=table58Gap(v);
    const coneSpacing=p.type==='tc'?4:v<=55?4:v<=65?6:v<=85?8:10;
    const coneCount=Math.ceil(taperLen/coneSpacing)+1;
    const points=[
      {label:`Start of ${p.type} taper`,offset:0,position:g.c},
      {label:`End of ${p.type} taper`,offset:taperLen,position:g.at(taperLen)},
      {label:`End of safety buffer (Work area start)`,offset:taperLen+buffer,position:g.at(taperLen+buffer)},
      {label:`Table 5.8 minimum distance to successive taper`,offset:taperLen+gap58,position:g.at(taperLen+gap58)}
    ];
    return result('Taper length',taperLen,'m',[
      ['Taper length',`${taperLen} m`],
      ['Longitudinal safety buffer',`${buffer} m`,p.crest==='yes'?'Extended for crest / curve sight':'Table 5.8 standard minimum'],
      ['Table 5.8 gap to next taper',`${gap58} m`,v>65?'1.5 × V meters':'Table 5.8 tabular value'],
      ['Cones along taper',coneCount,`At ${coneSpacing} m maximum spacing`]
    ],[
      rateText,
      `Longitudinal safety buffer = ${buffer} m (base ${baseBuffer} m${p.crest==='yes'?'; extended to sight distance capped at 100 m':''}).`,
      `Table 5.8 separation between successive tapers = ${gap58} m at ${v} km/h.`,
      `Cone requirement = ceil(${taperLen} ÷ ${coneSpacing}) + 1 = ${coneCount} cones.`
    ],[
      'AGTTM03-21 Table 5.7 and QGTTM Part 3 §5.9. Merge tapers based on 0.6 m/s shift; lateral shifts on 1.0 m/s.',
      'Table 5.8 mandates minimum distance between successive tapers (10m ≤45, 25m 46–55, 70m 56–65, 1.5×V >65).',
      'For active TC shuttle flow, the controller must stand at least 6 m prior to the taper in a safe escape position.'
    ],[{key:'q3',clause:'§5.9, Tables 5.7 & 5.8',page:50},{key:'a3',clause:'Table 5.7 & Table 5.8',page:77}],{
      primary:taperLen,points,status:'within',
      bars:[['Taper',taperLen],['Safety buffer',buffer],['Table 5.8 gap',gap58]],
      items:[{label:`Delineation cones (${p.type} taper)`,quantity:coneCount,kind:'cone'}]
    });
  }

  /* Tool 12: Shuttle Warrant & Max Length */
  function shuttleWarrant(p) {
    const demand=n(p.demand,'Total two-way traffic volume',1,100000);
    const length=n(p.length,'Proposed single-lane length',1,100000);
    const v=speed(p.speed);
    const sightDist=n(p.sight,'Sight distance through shuttle',1,100000);
    if(!['day','night'].includes(p.period))throw Error('Select day or night operation.');
    const maxLen=table54Max(demand);
    let method='',methodDesc='';
    const canGiveAndTake=demand<=40&&length<=60&&v<=70&&sightDist>=150&&p.period==='day';
    const canGiveWay=demand<=150&&length<=120&&v<=70&&sightDist>=200&&p.period==='day';
    if(canGiveAndTake){
      method='Give and take (uncontrolled single lane)';
      methodDesc='Low volume (≤40 vph), short length (≤60 m), speed ≤70 km/h, and intervisibility ≥150 m. Drivers yield courteously.';
    }else if(canGiveWay){
      method='Give Way sign control (R1-2 & ONE LANE)';
      methodDesc='Light volume (≤150 vph), single lane ≤120 m, speed ≤70 km/h, and sight distance ≥200 m through the entire shuttle.';
    }else{
      method=p.period==='night'?'Active control: PTCD or Temporary Signals (Illuminated)':'Active control: Traffic Controller (TC) or PTCD';
      methodDesc=p.period==='night'
        ? 'Night operation requires illuminated PTCD or temporary signals. Manual Stop/Slow bat is restricted/discouraged at night.'
        : (demand>800
          ? 'Volume exceeds 800 vph Table 5.4 limit: special traffic engineering assessment, temporary multi-phase signals or detour required.'
          : 'Volume, length, speed or sight restrictions require active traffic management.');
    }
    const lengthExceeded=length>maxLen;
    const volExceeded=demand>800;
    const status=volExceeded||lengthExceeded?'outside':'within';
    return result('Maximum allowable shuttle length',maxLen,'m',[
      ['Table 5.4 max length',maxLen===0?'Engineering assessment req.':`${maxLen} m`],
      ['Proposed length',`${length} m`,lengthExceeded?'Exceeds Table 5.4 maximum':'Within Table 5.4 maximum'],
      ['Recommended control method',method],
      ['Operational period',p.period==='night'?'Night-time (illumination required)':'Day-time']
    ],[
      `Two-way volume = ${demand} vph. Table 5.4 allows maximum ${maxLen===0?'0 (detour/assessment)':maxLen+' m'}.`,
      `Proposed length = ${length} m — ${lengthExceeded?'EXCEEDS maximum allowable length':'compliant with Table 5.4'}.`,
      `Control warrant evaluated: ${method}.`
    ],[
      'QGTTM Part 3 Table 5.4 allows single-lane shuttle evaluation without separate traffic engineering analysis up to 800 vph.',
      'Where volume exceeds 800 vph or length exceeds Table 5.4, queues become unstable and active lane preservation or detour is required.',
      'Active control (PTCD/signals) must include queue-end advance warning per Section 4.8.'
    ],[{key:'q3',clause:'§5.4.4, Table 5.4 & Figure 5.4.4(a)',page:44}],{
      primary:maxLen,status,
      bars:[['Proposed length',length],['Table 5.4 max',maxLen]],
      transfer:{shuttleLength:length,speed:v}
    });
  }

  /* Tool 13: Barrier Clearance & Dynamic Deflection */
  function barrierCheck(p) {
    const v=speed(p.speed);
    if(!['concrete','steel','water','custom'].includes(p.type))throw Error('Select a barrier type.');
    const footprint=n(p.footprint,'Barrier base footprint',0.1,10);
    const avail=n(p.available,'Available lateral space',0.1,50);
    const clearTraffic=barrierClearance(v);
    let deflection=0;
    if(p.type==='concrete')deflection=0.2; // Anchored temporary concrete barrier
    else if(p.type==='steel')deflection=0.6; // Pinned steel barrier (e.g. Ironman/BG800)
    else if(p.type==='water')deflection=1.8; // TL-2 water-filled barrier
    else deflection=n(p.deflection,'Dynamic deflection',0,20);
    const waterOverSpeed=p.type==='water'&&v>70;
    const totalRequired=clearTraffic+footprint+deflection;
    const margin=avail-totalRequired;
    const status=waterOverSpeed||margin<0?'outside':'within';
    return result('Total barrier envelope required',totalRequired,'m',[
      ['Traffic face clearance',`${clearTraffic} m`,v<=40?'≤40 km/h: 0.3 m':v<=80?'41–80 km/h: 0.5 m':'>80 km/h: 1.0 m (QGTTM Table 5.1)'],
      ['Barrier base footprint',`${footprint} m`],
      ['Dynamic deflection zone',`${deflection} m`,'Must remain entirely clear of workers & hazards'],
      ['Available lateral space',`${avail} m`],
      ['Remaining clearance margin',`${fmt(margin)} m`,margin<0?'INSUFFICIENT SPACE (hazard in deflection envelope)':'Adequate lateral envelope']
    ],[
      `Traffic face clearance = ${clearTraffic} m (QGTTM Table 5.1).`,
      `Barrier width = ${footprint} m; dynamic deflection = ${deflection} m.`,
      `Total required lateral envelope = ${clearTraffic} + ${footprint} + ${deflection} = ${fmt(totalRequired)} m.`,
      `Margin = ${avail} − ${fmt(totalRequired)} = ${fmt(margin)} m.`
    ],[
      'QGTTM Part 3 Table 5.1 specifies clearance to the traffic face of the barrier.',
      'Deflection must be accommodated behind the barrier: no workers, plant, excavations or equipment may occupy this dynamic envelope.',
      ...(waterOverSpeed?['CRITICAL: Water-filled barrier systems are not approved for operating speeds >70 km/h without certified steel gantry containment.']:[]),
      'Clearances are measured to the edge of the nearest live traffic lane line.'
    ],[{key:'q3',clause:'§5.3.1, Table 5.1 and Figure 5.4',page:39}],{
      primary:totalRequired,status,
      bars:[['Traffic clearance',clearTraffic],['Barrier footprint',footprint],['Deflection zone',deflection],['Available space',avail]],
      transfer:{footprint,clearance:clearTraffic}
    });
  }

  /* Tool 14: Mobile & STLI Convoy Spacing */
  function mobileConvoy(p) {
    const v=speed(p.speed);
    if(!['stli','mobile','stopgo'].includes(p.workType))throw Error('Select a work type.');
    if(!['cat1','cat2','cat3'].includes(p.category))throw Error('Select a road category.');
    const rollAhead=40; // Standard 40 m exclusion zone
    const trailSpacing=v<=60?50:v<=80?80:120;
    const lookSight=Math.max(sight(v),Math.round(v*10/3.6));
    const tmaRequired=p.category==='cat3'||v>=80;
    const tmaText=tmaRequired?'Mandatory (Shadow vehicle with TMA required on Category 3 or speed ≥80 km/h)':'Recommended for high-exposure multi-lane; optional on low-speed local roads';
    const arrowBoard=v>=80?'Type C Flashing Arrow':'Type B or Type C Flashing Arrow';
    return result('Front exclusion roll-ahead zone',rollAhead,'m',[
      ['Front roll-ahead zone',`${rollAhead} m`,'Standard exclusion between shadow vehicle and work area'],
      ['Trail / shadow vehicle spacing',`${trailSpacing} m`,`Based on ${v} km/h operating speed`],
      ['Look-ahead sight distance',`${lookSight} m`,'10-second perception-reaction buffer'],
      ['Truck-Mounted Attenuator (TMA)',tmaText],
      ['Arrow board required',arrowBoard]
    ],[
      `Work category: ${p.workType.toUpperCase()} on ${p.category.toUpperCase()} road (${v} km/h).`,
      `Standard front roll-ahead exclusion zone = 40 m (AGTTM Parts 4 & 5).`,
      `Convoy trail vehicle separation = ${trailSpacing} m.`,
      `Advance sight distance to rear shadow vehicle = ${lookSight} m.`
    ],[
      'AGTTM Parts 4 & 5 standardize the front roll-ahead buffer at 40 m ahead of the shadow vehicle to prevent shunting into workers.',
      'Category 3 roads and high-speed multi-lane environments mandate a TMA on the shadow vehicle.',
      'Trail vehicles must display flashing yellow roof beacons and illuminated arrow boards.'
    ],[{key:'q4',clause:'Part 4 §4.4 & §4.5 (Mobile Works)',page:15},{key:'q5',clause:'Part 5 §3.2 (STLI Exclusion)',page:10}],{
      primary:rollAhead,status:'within',
      bars:[['Roll-ahead buffer',rollAhead],['Trail vehicle spacing',trailSpacing],['Lookout sight distance',lookSight]],
      items:[
        signItem('Trail vehicle with flashing arrow board',1),
        signItem(tmaRequired?'Shadow vehicle with TMA & arrow board':'Shadow vehicle with arrow board',1),
        signItem('Lead work vehicle / plant',1)
      ]
    });
  }

  /* Tool 15: Variable Message Sign (VMS) Planner */
  function vmsPlan(p) {
    const v=speed(p.speed);
    if(!['typeA','typeB','typeC'].includes(p.size))throw Error('Select a VMS display type.');
    const exposure=n(p.exposure,'Exposure time per frame',1.5,4.0);
    const legDist=p.size==='typeA'?100:p.size==='typeB'?150:250;
    const vMs=v/3.6;
    const availTime=legDist/vMs;
    const lines=[p.f1l1||'',p.f1l2||'',p.f1l3||'',p.f2l1||'',p.f2l2||'',p.f2l3||''].map(s=>String(s).trim());
    const lineExceeded=lines.some(l=>l.length>8);
    const f2Used=Boolean(p.f2l1||p.f2l2||p.f2l3);
    const frameCount=f2Used?2:1;
    const reqTime=frameCount*exposure;
    const timeSufficient=availTime>=reqTime;
    const status=!lineExceeded&&timeSufficient?'within':'outside';
    const notes=[
      'Queensland MUTCD Part 3 cl 4.22 & AS 1742.3 cl 4.22: Maximum 2 frames (3 frames strictly prohibited).',
      'Maximum 3 lines per frame; maximum 8 characters per line (including spaces).',
      'Frame display time: 1.5 to 3.0 seconds (2.0 s standard). Total cycle time must not exceed available legibility window.'
    ];
    if(lineExceeded)notes.push('ERROR: One or more lines exceed the 8-character limit. Drivers cannot read truncated messages at speed.');
    if(!timeSufficient)notes.push(`WARNING: Available reading time (${fmt(availTime)} s) is less than required cycle (${fmt(reqTime)} s). Drivers will not see both frames.`);
    return result('Available reading time',availTime,'s',[
      ['VMS legibility distance',`${legDist} m`,p.size==='typeA'?'Type A (180mm)':p.size==='typeB'?'Type B (280mm)':'Type C (400mm)'],
      ['Available reading time',`${fmt(availTime)} s`,`At ${v} km/h (${fmt(vMs)} m/s)`],
      ['Required viewing time',`${fmt(reqTime)} s`,`${frameCount} frame(s) × ${exposure} s`],
      ['Frame character limits',lineExceeded?'LINE LENGTH EXCEEDED (>8 chars)':'Compliant (≤8 chars/line)'],
      ['Driver legibility check',timeSufficient?'Pass: full message readable':'FAIL: insufficient approach viewing time']
    ],[
      `Approach speed = ${v} km/h = ${fmt(vMs)} m/s.`,
      `Legibility distance = ${legDist} m → Available reading time = ${legDist} ÷ ${fmt(vMs)} = ${fmt(availTime)} s.`,
      `Required reading time = ${frameCount} frame(s) × ${exposure} s = ${fmt(reqTime)} s.`
    ],notes,[{key:'mutcd3',clause:'Part 3 cl 4.22 (VMS Use)',page:45},{key:'q3',clause:'§4.8 VMS Advance Warning',page:38}],{
      primary:Number(availTime.toFixed(1)),status,
      bars:[['Available reading time',availTime],['Required viewing time',reqTime]],
      frames:{f1:[p.f1l1||'',p.f1l2||'',p.f1l3||''],f2:[p.f2l1||'',p.f2l2||'',p.f2l3||'']}
    });
  }

  const calculate={
    signs,warning,queue,tolerance,sight:visibility,speed:speedZone,
    devices,lanes,shuttle,equipment,
    taper:taperBuffer,warrant:shuttleWarrant,barrier:barrierCheck,convoy:mobileConvoy,vms:vmsPlan
  };

  return {
    SOURCE,TRANSITIONS,calculate,spacing,sight,rwa,deviceSpacing,
    taperTable,table58Gap,table54Max,barrierClearance,fmt
  };
});
