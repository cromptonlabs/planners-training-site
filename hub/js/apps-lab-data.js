// Apps lab: what trainees do in Crompton's apps on each course day, on one running project.
// Source: "TMD Training × Crompton Apps — Integration Plan" (3 Nov 2026), Day by day table.
// Each step opens an app on the trainee's own CTMP project (project_id / id = their CC number).
// check[]: the clause, opened at doc (title prefix in the search index) page; q is the fallback search; evidence is what goes up with the assignment.
(function () {
  'use strict';

  // Addresses from CTMP's linked-app list (TMP_Generator/web/src/lib/linkedApp.ts) and its page routes.
  // AU Road Speeds is live at auroadspeed.cromptonapps.com.au (CTMP's list still has an address that doesn't resolve).
  // param: how the app takes the project number. path: CTMP page.
  const APPS = {
    ctmp:        { name: 'CTMP Generator', short: 'CTMP', icon: '📄', url: 'https://ctmp.cromptonapps.com', path: '/ctmp/', param: 'id', fills: 'Assembles the TMP, TGSs and package' },
    'ctmp-brief':{ name: 'CTMP — Brief', short: 'CTMP brief', icon: '📄', url: 'https://ctmp.cromptonapps.com', path: '/brief/', param: 'id', base: 'ctmp' },
    'ctmp-tgs':  { name: 'CTMP — TGS editor', short: 'CTMP TGS', icon: '📐', url: 'https://ctmp.cromptonapps.com', path: '/tgs/', param: 'id', base: 'ctmp' },
    'ctmp-review': { name: 'CTMP — TMD review', short: 'CTMP review', icon: '✅', url: 'https://ctmp.cromptonapps.com', path: '/review/', param: 'project', base: 'ctmp' },
    risk:        { name: 'Risk Assessment', short: 'Risk', icon: '⚠️', url: 'https://risk.cromptonapps.com', param: 'project_id', fills: 'TMP §3.3 risk register' },
    tia:         { name: 'Traffic Impact Assessment', short: 'TIA', icon: '📈', url: 'https://tia.cromptonapps.com', param: 'project_id', fills: 'TMP §7 traffic data' },
    options:     { name: 'Options Analysis', short: 'Options', icon: '🔀', url: 'https://options.cromptonapps.com', param: 'project_id', fills: 'TMP §6.5 options' },
    constraints: { name: 'Constraints & Impacts', short: 'Constraints', icon: '🧭', url: 'https://constraints.cromptonapps.com', param: 'project_id', fills: 'TMP §6.3 constraints' },
    barrier:     { name: 'Barrier Design', short: 'Barrier', icon: '🛡️', url: 'https://barriers.cromptonapps.com.au', param: 'project_id', fills: 'TMP §8 barriers' },
    roadspeeds:  { name: 'AU Road Speeds', short: 'Road Speeds', icon: '🚦', url: 'https://auroadspeed.cromptonapps.com.au', param: null, fills: 'Speeds for the brief and §7' },
    tracer:      { name: 'Map Tracer', short: 'Map Tracer', icon: '🗺️', url: 'https://road-tracer-506704.web.app', param: null, fills: 'Base plan for the TGS' }
  };

  // hand: do the hand calculation before opening the app (trainer reminder on these days)
  const DAYS = {
    1: {
      apps: ['risk', 'ctmp'],
      steps: [
        { app: 'ctmp', text: 'Create your training project named TRN-<cohort>-<initials> (e.g. TRN-2611-AN) and save its CC number at the top of this panel.' },
        { app: 'ctmp-brief', text: 'Tour the brief, plan, TGS and package screens. Note which TMP section each app fills.' },
        { app: 'risk', text: 'Drill: rate one ‘should’ departure before and after controls, then export the entry.' }
      ],
      drill: 'Rate one ‘should’ departure before and after controls in Risk.',
      evidence: ['Risk entry (export)', 'Departure memo'],
      check: [{ label: 'QLD MUTCD Pt 3 cl 1.9 — variations to treatments', doc: 'QLD MUTCD Part 3', page: 20, q: 'variation' }, { label: 'AGTTM Pt 10 s2.4 — risk management process', doc: 'AGTTM Part 10', page: 12, q: 'risk management' }]
    },
    2: {
      apps: ['roadspeeds', 'ctmp-brief'],
      steps: [
        { app: 'roadspeeds', text: 'Look up the posted speed for each approach of the project site. Check it on the Queensland Globe or the site photos.' },
        { app: 'ctmp-brief', text: 'Record speed, road class and TTM category for each approach in the CTMP brief.' },
        { app: 'roadspeeds', text: 'Drill: triage the 5 practice jobs — speed from AU Road Speeds, category from the Queensland Globe TTM layer.' }
      ],
      drill: '5-job triage: speed from AU Road Speeds, category from the Queensland Globe TTM layer.',
      evidence: ['Brief screenshot', 'Triage matrix'],
      check: [{ label: 'QGTTM Pt 8 — TTM road categories', doc: 'QGTTM Part 8', page: 13, q: 'category 2' }]
    },
    3: {
      apps: ['tia', 'risk', 'options'],
      steps: [
        { app: 'tia', text: 'Enter AADT, growth and HV % from the data pack; read off V/C and LOS. Send to CTMP (§7).' },
        { app: 'risk', text: 'Build the 8-hazard register with ratings before and after controls. Send to CTMP (§3.3).' },
        { app: 'options', text: 'Record three options (around, through, past) with reasons. Send to CTMP (§6.5).' },
        { app: 'ctmp', text: 'Open your project and check §7, §3.3 and §6.5 have filled.' }
      ],
      drill: '',
      evidence: ['CTMP §7, §3.3 and §6.5 filled (screenshot or Word export)'],
      check: [{ label: 'AGTTM Pt 2 s3.2.3 — traffic assessment (QGTTM Pt 2 accepts it)', doc: 'AGTTM Part 2', page: 19, q: 'traffic assessment' }, { label: 'AGTTM Pt 2 s3.3 — risk assessment', doc: 'AGTTM Part 2', page: 21, q: 'risk assessment' }, { label: 'AGTTM Pt 10 s2.4 — risk management process', doc: 'AGTTM Part 10', page: 12, q: 'risk management' }]
    },
    4: {
      apps: ['constraints', 'ctmp'],
      steps: [
        { app: 'constraints', text: 'Build the constraints register for each stage. Send to CTMP (§6.3).' },
        { app: 'ctmp', text: 'Choose the QLD template size (Mini, Med or Full) and set up the stages.' },
        { app: 'options', text: 'Drill: compare your option logic with the Gympie Road worked example.' }
      ],
      drill: 'Compare your option logic with the Gympie Road example.',
      evidence: ['CTMP §6.3 filled', 'Project skeleton (stages set)'],
      check: [{ label: 'AGTTM Pt 2 s4.3.3 — site constraints and impacts', doc: 'AGTTM Part 2', page: 41, q: 'constraints' }, { label: 'AGTTM Pt 2 App C — documenting options', doc: 'AGTTM Part 2', page: 33, q: 'appendix c' }]
    },
    5: {
      apps: ['options', 'constraints', 'barrier'],
      steps: [
        { app: 'options', text: 'Re-run the options for each stage, separately for vehicles, pedestrians and buses. Send to CTMP (§6.5 v2).' },
        { app: 'constraints', text: 'Add the VRU constraints (footpath, cycle route, bus stop).' },
        { app: 'barrier', text: 'Preview only: open Barrier and look at what it needs for Day 10.' }
      ],
      drill: '',
      evidence: ['CTMP §6.5 v2 with separation reasons'],
      check: [{ label: 'AGTTM Pt 2 s3.3.5 — around, through, past', doc: 'AGTTM Part 2', page: 27, q: 'around through past' }, { label: 'QGTTM Pt 3 s2.2 — design process and risk', doc: 'QGTTM Part 3', page: 19, q: 'risk assessment' }]
    },
    6: {
      hand: true,
      apps: ['roadspeeds', 'ctmp-tgs'],
      steps: [
        { app: null, text: 'Hand calculation first: fill the geometry sheet (speeds, tapers, buffers) before opening any app.' },
        { app: 'roadspeeds', text: 'Confirm the posted speed for each approach.' },
        { app: 'ctmp-tgs', text: 'Set the temporary speed zone for each stage in the TGS work config, then compare with your sheet.' }
      ],
      drill: 'Hand-calculate the geometry sheet, then compare with the CTMP work config.',
      evidence: ['Geometry sheet', 'Reconciliation note (sheet vs CTMP)'],
      check: [{ label: 'QGTTM Pt 3 Table 4.4(b) — sign placement before PREPARE TO STOP', doc: 'QGTTM Part 3', page: 39, q: 'Table 4.4' }, { label: 'QGTTM Pt 3 Table 5.5 — temporary speed zones', doc: 'QGTTM Part 3', page: 64, q: 'Table 5.5' }, { label: 'QGTTM Pt 2 Table 3.6 — lane widths', doc: 'QGTTM Part 2', page: 12, q: 'Table 3.6' }]
    },
    7: {
      apps: ['ctmp-tgs', 'tracer'],
      steps: [
        { app: 'ctmp-tgs', text: 'Use ‘Create TGS from stages’ and pick a Part 9 layout for each stage.' },
        { app: 'tracer', text: 'Trace the base plan for the site.' }
      ],
      drill: '',
      evidence: ['TGS list', 'Part 8 option checklist'],
      check: [{ label: 'AGTTM Pt 9 — sample layouts', doc: 'AGTTM Part 9', page: 9, q: 'sample layout' }, { label: 'AGTTM Pt 8 Form B1 — TMP suitability checklist', doc: 'AGTTM Part 8', page: 45, q: 'checklist' }]
    },
    8: {
      hand: true,
      apps: ['tia', 'ctmp-tgs'],
      steps: [
        { app: null, text: 'Hand check first: peak volume and speed against the shuttle limits for 3 scenarios.' },
        { app: 'tia', text: 'Read the peak hourly volume for the shuttle stage.' },
        { app: 'ctmp-tgs', text: 'Choose GIVE WAY, traffic controllers or PTCDs and draw the shuttle TGS.' }
      ],
      drill: '3 volume/speed scenarios against the thresholds.',
      evidence: ['Shuttle TGS (PDF)', 'Decision note'],
      check: [{ label: 'QGTTM Pt 2 — shuttle flow limits', doc: 'QGTTM Part 2', page: 11, q: 'shuttle' }, { label: 'TN195 — PTCDs', doc: 'TN195', page: 9, q: 'PTCD' }]
    },
    9: {
      apps: ['tia', 'options', 'ctmp-tgs'],
      steps: [
        { app: 'tia', text: 'Check the detour route capacity with the detour overlay.' },
        { app: 'options', text: 'Compare the detour with the staged-through options. Send to CTMP (§6.5).' },
        { app: 'ctmp-tgs', text: 'Draw the detour TGS.' }
      ],
      drill: '',
      evidence: ['Detour TGS', 'Updated §6.5'],
      check: [{ label: 'AGTTM Pt 2 s3.3.5 — treatment options, detours', doc: 'AGTTM Part 2', page: 27, q: 'detour' }]
    },
    10: {
      apps: ['barrier', 'risk'],
      steps: [
        { app: 'barrier', text: 'Size the barrier on the high-speed approach through Barrier’s 7 stages. Run the deflection calculation, then Send to CTMP (§8.1). Check §8.1 shows the design deflection, design working width and the width check.' },
        { app: 'risk', text: 'Update the residual risk with the barrier in place.' },
        { app: 'risk', text: 'Drill: add a Cat 3 convoy option and rate it.' }
      ],
      drill: 'Cat 3 convoy option in Risk.',
      evidence: ['CTMP §8 filled', 'Barrier report'],
      check: [{ label: 'QGTTM Pt 2 Table 3.6 — lane widths beside a barrier', doc: 'QGTTM Part 2', page: 12, q: 'Table 3.6' }, { label: 'QGTTM Pt 3 — barrier deflection zone', doc: 'QGTTM Part 3', page: 56, q: 'deflection' }]
    },
    11: {
      apps: ['ctmp'],
      steps: [
        { app: 'ctmp', text: 'Write TMP sections 1 to 4. Use AI drafting only for a first pass, then remove the boilerplate.' },
        { app: 'ctmp', text: 'Export the draft to Word.' }
      ],
      drill: '',
      evidence: ['CTMP draft (Word)'],
      check: [{ label: 'QGTTM Pt 2 s4.7.4 — risk and options must be in the TMP', doc: 'QGTTM Part 2', page: 16, q: '4.7.4' }, { label: 'AGTTM Pt 2 s4 — what the TMP contains', doc: 'AGTTM Part 2', page: 41, q: 'traffic management plan' }]
    },
    12: {
      hand: true,
      apps: ['tia', 'risk'],
      steps: [
        { app: null, text: 'Hand calculation first: queue length per stage from the night volumes.' },
        { app: 'tia', text: 'Pull night volumes from the hourly profiles and compare TIA’s queue with yours.' },
        { app: 'risk', text: 'Add the aftercare risks.' }
      ],
      drill: 'Queue by hand vs TIA.',
      evidence: ['Queue sheet', 'Aftercare schedule'],
      check: [{ label: 'QGTTM Pt 3 Table 4.3 — estimated queue length', doc: 'QGTTM Part 3', page: 41, q: 'Table 4.3' }, { label: 'QGTTM Pt 2 s4.7.5 — end-of-queue treatments', doc: 'QGTTM Part 2', page: 16, q: '4.7.5' }]
    },
    13: {
      apps: ['constraints', 'ctmp'],
      steps: [
        { app: 'constraints', text: 'Turn the constraints into the stakeholder matrix.' },
        { app: 'ctmp', text: 'Write the VMS schedule and approvals list in §9.' }
      ],
      drill: '',
      evidence: ['CTMP §9 filled'],
      check: [{ label: 'QLD MUTCD Pt 3 cl 4.22 — VMS at roadworks (AS 1742.3 cl 4.22)', doc: 'QLD MUTCD Part 3', page: 46, q: 'variable message' }, { label: 'AGTTM Pt 10 s4 — events on roads', doc: 'AGTTM Part 10', page: 35, q: 'special events' }]
    },
    14: {
      apps: ['ctmp', 'risk'],
      steps: [
        { app: 'ctmp', text: 'Write the install and removal sequence and TC stations for each TGS in §8.' },
        { app: 'risk', text: 'Add the site-level risks for installation and removal.' }
      ],
      drill: '',
      evidence: ['CTMP §8 methodology'],
      check: [{ label: 'AGTTM Pt 6 s6 — TGS installation', doc: 'AGTTM Part 6', page: 25, q: 'installation' }, { label: 'AGTTM Pt 7 — traffic controllers', doc: 'AGTTM Part 7', page: 16, q: 'traffic controller' }]
    },
    15: {
      apps: ['ctmp-review'],
      steps: [
        { app: 'ctmp-review', text: 'Peer-audit another trainee’s project (ask for their CC number) with CTMP’s TMD review checklist.' },
        { app: null, text: 'Run the 22-point Tab 05 checklist on the same project and log what needs fixing.' }
      ],
      drill: '',
      evidence: ['Audit report', 'Rectification log'],
      check: [{ label: 'AGTTM Pt 10 s3.2.4 — audits', doc: 'AGTTM Part 10', page: 30, q: 'audit' }]
    },
    16: {
      apps: ['ctmp'],
      steps: [
        { app: 'ctmp', text: 'Build the preview PDF package: TMP, stage TGSs, TSL details, road ID and chainage.' },
        { app: null, text: 'Tick off the lodgement checklist.' }
      ],
      drill: '',
      evidence: ['Combined CTMP PDF'],
      check: [{ label: 'QGTTM Pt 8 App B — TMP forms', doc: 'QGTTM Part 8', page: 8, q: 'traffic management plan' }]
    },
    17: {
      apps: ['ctmp', 'risk'],
      steps: [
        { app: 'ctmp', text: 'Issue the field variation as a new CTMP revision and record the tolerance used.' },
        { app: 'risk', text: 'Update the risk register for the variation.' }
      ],
      drill: '',
      evidence: ['Revised CTMP', 'Variation instruction'],
      check: [{ label: 'QGTTM Pt 6 s6.8 — tolerances', doc: 'QGTTM Part 6', page: 11, q: 'tolerance' }]
    },
    18: {
      apps: ['risk', 'tia', 'roadspeeds'],
      steps: [
        { app: 'roadspeeds', text: 'Check the speed environment at the seeded incident site.' },
        { app: 'tia', text: 'Pull the volumes at the time of the incident.' },
        { app: 'risk', text: 'Root-cause the incident with the crash extract and record the missing controls; then correct the TGS.' }
      ],
      drill: 'Forensic drill on the crash extract.',
      evidence: ['Root-cause audit', 'Corrected TGS'],
      check: [{ label: 'AGTTM Pt 10 s3.2.4 — audits', doc: 'AGTTM Part 10', page: 30, q: 'audit' }, { label: 'QGTTM Pt 3 s4.8 — advance warning area', doc: 'QGTTM Part 3', page: 47, q: 'advance warning' }]
    },
    19: {
      apps: ['constraints', 'tia', 'options', 'risk', 'barrier', 'ctmp'],
      steps: [
        { app: 'constraints', text: 'Constraints — final check, send to CTMP.' },
        { app: 'tia', text: 'TIA — final check, send to CTMP.' },
        { app: 'options', text: 'Options — final check, send to CTMP.' },
        { app: 'risk', text: 'Risk — final check, send to CTMP.' },
        { app: 'barrier', text: 'Barrier — final check, send to CTMP.' },
        { app: 'ctmp', text: 'Build the full capstone package in CTMP.' }
      ],
      drill: '25-question exam — no apps.',
      evidence: ['Full capstone package'],
      check: [{ label: 'QGTTM Pt 2 App A — TMP components checklist', doc: 'QGTTM Part 2', page: 10, q: 'appendix a' }, { label: 'QGTTM Pt 2 s4.7.4, s4.7.5', doc: 'QGTTM Part 2', page: 16, q: '4.7.4' }]
    },
    20: {
      closed: true,
      apps: [],
      steps: [{ app: null, text: 'Apps closed. Defend each decision in your project without the tools.' }],
      drill: '',
      evidence: ['Panel brief', 'Buddy plan for 3 real jobs in CTMP'],
      check: []
    }
  };

  const PROJECT = {
    criteria: [
      'A TMR traffic count site nearby (for TIA’s AADT and hourly profiles)',
      'Category 2 on the Queensland Globe TTM road categories layer',
      'One 60–80 km/h approach and one faster approach (for the barrier work on Day 10)',
      'A bus stop, a footpath or cycle route, and a side road (for the VRU and options work)'
    ],
    scope: 'A fictional four-stage roundabout upgrade on a real South East Queensland state-controlled road, with night works, a signed detour and a short high-speed section that needs barrier separation.',
    pack: [
      'TMR traffic census extract and hourly profile for the count site',
      'Posted speeds from AU Road Speeds, checked against the Globe or a site visit',
      'Globe screenshots (road category, state-controlled road ID and chainage)',
      'Crash locations for the corridor (used on Day 18)',
      'Site photos and a short scope brief'
    ],
    naming: 'TRN-<cohort>-<initials>, for example TRN-2611-AN'
  };

  window.TMDAppsLabData = { APPS, DAYS, PROJECT };
})();
