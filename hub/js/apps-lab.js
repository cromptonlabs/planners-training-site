// Apps lab on the Today page: each day's steps in Crompton's apps on the trainee's running project,
// the clauses to check the output against, and the evidence to hand in.
// appsLab/{uid} = { projectId: 'CC12345', days: { '3': { steps: [0, 2], evidence: [0] } }, updatedAt }
// The trainee's CC number is passed to every app (project_id) so "Send to CTMP" lands in their project.
// Trainers see the class's progress for the day; the running-project brief lives in config/cohort.appsLab.
(function () {
  'use strict';

  const D = window.TMDAppsLabData;
  if (!D) return;
  const TOTAL_DAYS = 20;
  const esc = t => (typeof escapeHtml === 'function' ? escapeHtml(t) : String(t == null ? '' : t));
  const trainer = () => typeof isTrainerLoggedIn === 'function' && isTrainerLoggedIn();
  const signedIn = () => typeof currentSession !== 'undefined' && !!currentSession;
  const cfg = () => (typeof cohortConfig === 'object' && cohortConfig) || {};
  const cohort = () => ((typeof hubState === 'object' && hubState.cohortRecords) || []).filter(t => !t.archived);
  const dayTitle = n => (window.TMDToday && TMDToday.dayTitle ? TMDToday.dayTitle(n) : '');
  const CC = /^\s*cc[\s_-]*(\d{5})\s*$/i;

  let mine = null;        // trainee's own appsLab doc
  let all = {};           // trainer: uid -> appsLab doc
  let stop = null;
  let watching = null;

  function sync() {
    const key = signedIn() ? currentSession.userId + ':' + currentSession.role : null;
    if (key === watching) return;
    if (stop) { stop(); stop = null; }
    mine = null; all = {};
    watching = key;
    if (!key || !window.TMDCloud || !TMDCloud.watchDoc) return;
    const redraw = () => { if (window.TMDToday) TMDToday.render(); };
    if (trainer()) {
      stop = TMDCloud.watchQuery('appsLab', list => { all = {}; list.forEach(d => { all[d.id] = d; }); redraw(); });
    } else {
      stop = TMDCloud.watchDoc(`appsLab/${currentSession.userId}`, d => { mine = d || {}; redraw(); });
    }
  }

  // ---------------------------------------------------------------------------
  // Links
  // ---------------------------------------------------------------------------
  function hiddenApps() { return Array.isArray(cfg().hiddenApps) ? cfg().hiddenApps : []; }
  function appHidden(id) {
    const a = D.APPS[id];
    return !trainer() && hiddenApps().includes(a && a.base ? a.base : id);
  }

  function appUrl(id, projectId) {
    const a = D.APPS[id];
    if (!a) return '';
    const url = new URL((a.path || '/'), a.url);
    if (projectId && a.param) url.searchParams.set(a.param, projectId);
    return url.toString();
  }

  function openBtn(id, projectId, label) {
    const a = D.APPS[id];
    if (!a) return '';
    if (appHidden(id)) return `<span class="shrink-0 px-2 py-1 rounded-md bg-slate-100 text-slate-500 text-[11px] font-bold" title="Your trainer has not opened this app to trainees yet">${a.icon} ask your trainer</span>`;
    return `<a href="${esc(appUrl(id, projectId))}" target="_blank" rel="noopener" class="shrink-0 px-2.5 py-1 rounded-md bg-teal-700 hover:bg-teal-800 text-white font-bold text-xs whitespace-nowrap">${a.icon} ${esc(label || a.short)} ↗</a>`;
  }

  // ---------------------------------------------------------------------------
  // Progress
  // ---------------------------------------------------------------------------
  function dayRec(doc, day) { return (doc && doc.days && doc.days[String(day)]) || {}; }
  function counts(doc, day) {
    const spec = D.DAYS[day] || { steps: [], evidence: [] };
    const r = dayRec(doc, day);
    const steps = (r.steps || []).filter(i => i < spec.steps.length).length;
    const evidence = (r.evidence || []).filter(i => i < spec.evidence.length + 1).length;
    return { steps, stepsTotal: spec.steps.length, evidence, evidenceTotal: spec.evidence.length + 1 };
  }

  async function toggle(day, kind, i) {
    if (!signedIn() || trainer()) return;
    const r = dayRec(mine, day);
    const list = new Set(r[kind] || []);
    if (list.has(i)) list.delete(i); else list.add(i);
    const next = Array.from(list).sort((a, b) => a - b);
    mine = mine || {};
    mine.days = mine.days || {};
    mine.days[String(day)] = { ...r, [kind]: next };
    // a focused checkbox counts as typing and would block the redraw
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    if (window.TMDToday) TMDToday.render();
    try {
      await TMDCloud.setDocMerge(`appsLab/${currentSession.userId}`, { days: { [String(day)]: { [kind]: next } }, updatedAt: TMDCloud.NOW });
    } catch (err) { showToast(`⚠️ ${err.message}`); }
  }

  async function saveProject() {
    const box = document.getElementById('lab-project');
    const raw = box ? box.value : '';
    const m = CC.exec(raw);
    if (!m) { showToast('⚠️ Enter the CC number CTMP gave your project, e.g. CC12345.'); return; }
    const projectId = 'CC' + m[1];
    try {
      await TMDCloud.setDocMerge(`appsLab/${currentSession.userId}`, { projectId, updatedAt: TMDCloud.NOW });
      mine = { ...(mine || {}), projectId };
      if (box) box.blur();
      if (window.TMDToday) TMDToday.render();
      showToast(`🧪 Saved. Every app now opens on ${projectId}.`);
    } catch (err) { showToast(`⚠️ ${err.message}`); }
  }

  function editProject() {
    mine = { ...(mine || {}), editing: true };
    if (window.TMDToday) TMDToday.render();
  }

  // ---------------------------------------------------------------------------
  // Today panel
  // ---------------------------------------------------------------------------
  function checkChips(day, spec) {
    if (!spec.check.length) return '';
    return `
      <div>
        <div class="text-xs font-extrabold uppercase tracking-wider text-slate-500 mb-1.5">Check it against</div>
        <div class="flex flex-wrap gap-1.5">${spec.check.map((c, i) => `
          <button type="button" onclick="TMDAppsLab.check(${day}, ${i})" class="px-2.5 py-1 rounded-full bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 text-xs font-bold" title="Open ${esc(c.doc)} at page ${c.page}">📖 ${esc(c.label)}</button>`).join('')}
        </div>
        <p class="text-[11px] text-slate-500 mt-1">The apps encode the rules as indicative only. Check every output against the clause before you rely on it.</p>
      </div>`;
  }

  function projectBar(projectId) {
    if (trainer()) return '';
    if (projectId && !(mine && mine.editing)) {
      return `
        <div class="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-teal-50 border border-teal-200 text-sm">
          <span>Your training project: <a href="${esc(appUrl('ctmp', projectId))}" target="_blank" rel="noopener" class="font-black mono text-teal-800 underline">${esc(projectId)}</a> <span class="text-xs text-slate-500">— every app below opens on it</span></span>
          <button type="button" onclick="TMDAppsLab.editProject()" class="text-xs text-slate-600 underline">Change</button>
        </div>`;
    }
    return `
      <form class="p-3 rounded-lg bg-amber-50 border-2 border-amber-300 space-y-2" onsubmit="event.preventDefault(); TMDAppsLab.saveProject();">
        <div class="text-sm font-bold text-slate-900">Save your CTMP training project number</div>
        <p class="text-xs text-slate-600">In CTMP, create a project named <span class="mono font-bold">${esc(D.PROJECT.naming)}</span> in your own CTMP account. Enter the CC number it gets so every app sends its results to your project.</p>
        <div class="flex gap-2">
          <input id="lab-project" autocomplete="off" maxlength="12" placeholder="CC12345" value="${esc(projectId || '')}" class="w-36 px-3 py-2 text-sm font-bold mono border border-slate-300 rounded-lg uppercase">
          <button type="submit" class="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-amber-400 font-bold text-sm">Save</button>
          ${openBtn('ctmp', '', 'Open CTMP')}
        </div>
      </form>`;
  }

  const FEEDERS = ['risk', 'tia', 'options', 'constraints', 'barrier'];
  function sendTip(spec, projectId) {
    if (!spec.apps.some(a => FEEDERS.includes(a))) return '';
    return `
      <details class="rounded-lg bg-sky-50 border border-sky-200 text-sm text-sky-950">
        <summary class="px-3 py-2 cursor-pointer font-bold">How results get into your CTMP project</summary>
        <div class="px-3 pb-3 space-y-1.5 text-[13px]">
          <p><span class="font-bold">Best:</span> open your project in CTMP${projectId ? ` (<a href="${esc(appUrl('ctmp', projectId))}" target="_blank" rel="noopener" class="underline font-bold">${esc(projectId)}</a>)` : ''}, go to the section and press the app's <span class="font-bold">Open</span> button. Opened that way, the app's <span class="font-bold">Send to CTMP</span> goes straight into that section.</p>
          <p><span class="font-bold">From the buttons here:</span> the app opens on your project, but Send to CTMP will offer a <span class="font-bold">.json file</span> instead. Load it in the same CTMP section with <span class="font-bold">Load JSON</span>.</p>
        </div>
      </details>`;
  }

  function stepsHtml(day, spec, doc, projectId) {
    const done = new Set(dayRec(doc, day).steps || []);
    const canTick = !trainer();
    return `<ol class="space-y-2">${spec.steps.map((s, i) => `
      <li class="flex items-start gap-2.5 p-2.5 rounded-lg border ${done.has(i) ? 'border-emerald-300 bg-emerald-50/60' : 'border-slate-200'}">
        ${canTick
          ? `<input type="checkbox" class="lab-step mt-0.5 w-4 h-4 accent-emerald-600 shrink-0" ${done.has(i) ? 'checked' : ''} onchange="TMDAppsLab.toggle(${day}, 'steps', ${i})" aria-label="Step ${i + 1} done">`
          : `<span class="mt-0.5 w-5 h-5 shrink-0 rounded-full bg-slate-900 text-amber-400 text-[11px] font-black flex items-center justify-center">${i + 1}</span>`}
        <div class="flex-1 min-w-0 text-sm text-slate-800 ${done.has(i) ? 'line-through decoration-emerald-600/40' : ''}">${s.app ? `<span class="font-bold">${esc(D.APPS[s.app].short)}:</span> ` : ''}${esc(s.text)}</div>
        ${s.app ? openBtn(s.app, projectId) : ''}
      </li>`).join('')}</ol>`;
  }

  function evidenceHtml(day, spec, doc) {
    const done = new Set(dayRec(doc, day).evidence || []);
    const items = spec.evidence.concat(['Signed cover sheet']);
    const canTick = !trainer();
    return `
      <div>
        <div class="flex items-center justify-between gap-2 mb-1.5">
          <div class="text-xs font-extrabold uppercase tracking-wider text-slate-500">Evidence to upload with the assignment</div>
          <button type="button" onclick="TMDAppsLab.coverSheet(${day})" class="text-xs font-bold text-teal-800 underline">🖨 Cover sheet</button>
        </div>
        <ul class="space-y-1">${items.map((e, i) => `
          <li><label class="flex items-center gap-2 text-sm ${canTick ? 'cursor-pointer' : ''}">
            ${canTick ? `<input type="checkbox" class="lab-ev w-4 h-4 accent-teal-600" ${done.has(i) ? 'checked' : ''} onchange="TMDAppsLab.toggle(${day}, 'evidence', ${i})">` : '<span class="text-slate-400">•</span>'}
            <span class="${done.has(i) ? 'text-slate-500' : 'text-slate-800'}">${esc(e)}</span></label></li>`).join('')}
        </ul>
        <p class="text-[11px] text-slate-500 mt-1">Risk, TIA, Options, Constraints and Barrier use a shared training login that can't show who did the work, so the signed cover sheet goes in with every lab.</p>
      </div>`;
  }

  function classHtml(day) {
    const list = cohort();
    if (!list.length) return '';
    return `
      <div>
        <div class="text-xs font-extrabold uppercase tracking-wider text-slate-500 mb-1.5">Class progress — Day ${day}</div>
        <div class="overflow-x-auto"><table class="w-full text-sm">
          <thead><tr class="text-left text-xs text-slate-500"><th class="py-1 pr-2 font-bold">Trainee</th><th class="py-1 pr-2 font-bold">Project</th><th class="py-1 pr-2 font-bold">Steps</th><th class="py-1 font-bold">Evidence</th></tr></thead>
          <tbody class="divide-y divide-slate-100">${list.map(t => {
            const doc = all[t.id];
            const c = counts(doc, day);
            const pid = doc && doc.projectId;
            const pill = (n, of) => `<span class="px-1.5 py-0.5 rounded-full text-xs font-extrabold ${n >= of ? 'bg-emerald-100 text-emerald-900' : n ? 'bg-amber-100 text-amber-900' : 'bg-slate-100 text-slate-500'}">${n}/${of}</span>`;
            return `<tr>
              <td class="py-1.5 pr-2 font-semibold">${esc(t.name)}</td>
              <td class="py-1.5 pr-2">${pid ? `<a href="${esc(appUrl('ctmp', pid))}" target="_blank" rel="noopener" class="mono font-bold text-teal-800 underline">${esc(pid)}</a>` : '<span class="text-xs text-rose-700 font-bold">not set</span>'}</td>
              <td class="py-1.5 pr-2">${pill(c.steps, c.stepsTotal)}</td>
              <td class="py-1.5">${pill(c.evidence, c.evidenceTotal)}</td>
            </tr>`;
          }).join('')}</tbody>
        </table></div>
      </div>`;
  }

  function panel(day) {
    if (!signedIn()) return '';
    const spec = D.DAYS[day];
    if (!spec) return '';
    const isTrainer = trainer();
    const doc = isTrainer ? null : mine;
    const projectId = doc && doc.projectId;
    const c = counts(doc, day);
    const appChips = spec.apps.map(id => D.APPS[id]).filter(Boolean).map(a => `<span class="px-2 py-0.5 rounded-full bg-white/80 border border-teal-200 text-teal-900 text-xs font-bold">${a.icon} ${esc(a.short)}</span>`).join(' ');
    return `
      <div id="apps-lab" class="bg-white rounded-xl border-2 border-teal-300 shadow-sm overflow-hidden">
        <div class="px-5 py-4 bg-teal-50/70 border-b border-teal-200 flex flex-wrap items-start justify-between gap-2">
          <div>
            <div class="text-xs font-extrabold uppercase tracking-wider text-teal-700">Apps lab · running project</div>
            <h3 class="text-lg font-extrabold text-slate-900">${spec.closed ? 'Apps closed today' : 'Do it in the apps on your project'}</h3>
            <div class="flex flex-wrap gap-1 mt-1.5">${appChips}</div>
          </div>
          <div class="flex flex-col items-end gap-1">
            ${!isTrainer && !spec.closed ? `<span class="text-xs font-bold text-slate-600">${c.steps}/${c.stepsTotal} steps · ${c.evidence}/${c.evidenceTotal} evidence</span>` : ''}
            <button type="button" onclick="TMDAppsLab.openProject()" class="px-2.5 py-1 rounded-md bg-white hover:bg-slate-50 border border-slate-300 font-bold text-xs">📁 Running project</button>
          </div>
        </div>
        <div class="p-5 space-y-4">
          ${spec.hand ? `<div class="p-2.5 rounded-lg bg-indigo-50 border border-indigo-300 text-sm text-indigo-900"><span class="font-extrabold">Hand calculation first.</span> ${isTrainer ? 'Collect the hand sheet before trainees open the apps.' : 'Finish the sheet by hand before you open any app, then compare.'}</div>` : ''}
          ${spec.closed ? '' : projectBar(projectId)}
          ${spec.closed || isTrainer ? '' : sendTip(spec, projectId)}
          ${stepsHtml(day, spec, doc, isTrainer ? '' : projectId)}
          ${spec.drill ? `<p class="text-sm text-slate-700"><span class="font-bold">Drill:</span> ${esc(spec.drill)}</p>` : ''}
          ${checkChips(day, spec)}
          ${evidenceHtml(day, spec, doc)}
          ${isTrainer ? classHtml(day) : ''}
        </div>
      </div>`;
  }

  // Opens the standard at the clause's page; falls back to a search when the document isn't in the index
  async function check(day, i) {
    const c = ((D.DAYS[day] || {}).check || [])[i];
    if (!c || !window.TMDSearch) return;
    try {
      const index = await TMDSearch.load();
      const doc = index.find(d => d.title.startsWith(c.doc));
      if (doc) { TMDSearch.open(doc.path, doc.title, c.page); return; }
    } catch (err) { /* fall through to a search */ }
    TMDSearch.fromTopBar(c.q);
  }

  // ---------------------------------------------------------------------------
  // Running project (modal)
  // ---------------------------------------------------------------------------
  function closeModal() { const m = document.getElementById('lab-modal'); if (m) m.remove(); }

  function openProject() {
    closeModal();
    const p = cfg().appsLab || {};
    const isTrainer = trainer();
    const timeline = Object.keys(D.DAYS).map(Number).filter(n => n <= TOTAL_DAYS).map(n => {
      const s = D.DAYS[n];
      const title = dayTitle(n);
      return `<li class="py-1.5 flex gap-3 text-sm"><span class="shrink-0 w-14 font-extrabold text-slate-900">Day ${n}</span><span class="text-slate-700">${title ? `<span class="font-semibold">${esc(title)}:</span> ` : ''}${esc(s.evidence.join(' · '))}</span></li>`;
    }).join('');
    const m = document.createElement('div');
    m.id = 'lab-modal';
    m.className = 'fixed inset-0 z-50 bg-slate-950/70 flex items-start justify-center p-4 overflow-y-auto no-print';
    m.addEventListener('click', e => { if (e.target === m) closeModal(); });
    m.innerHTML = `
      <div class="bg-white rounded-xl shadow-xl w-full max-w-3xl my-8">
        <div class="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3">
          <div>
            <div class="text-xs font-extrabold uppercase tracking-wider text-teal-700">Running project</div>
            <h3 class="text-xl font-extrabold text-slate-900">${esc(p.site || 'Site to be confirmed by your trainer')}</h3>
          </div>
          <button type="button" onclick="TMDAppsLab.closeModal()" class="w-9 h-9 rounded-lg bg-slate-100 hover:bg-slate-200 font-black" aria-label="Close">✕</button>
        </div>
        <div class="p-5 space-y-5 text-sm">
          <p class="text-slate-700">${esc(D.PROJECT.scope)}</p>
          ${p.notes ? `<p class="text-slate-700 whitespace-pre-line p-3 rounded-lg bg-slate-50 border border-slate-200">${esc(p.notes)}</p>` : ''}
          <div>
            <h4 class="font-extrabold text-slate-900">Frozen data pack</h4>
            <p class="text-xs text-slate-500 mb-1">Everyone works from the same inputs, so marking is consistent.</p>
            <ul class="list-disc list-inside text-slate-700 space-y-0.5">${D.PROJECT.pack.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
            ${p.packUrl ? `<a href="${esc(p.packUrl)}" target="_blank" rel="noopener" class="inline-block mt-2 px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-bold text-xs">📦 Open the data pack ↗</a>` : '<p class="text-xs text-amber-800 mt-1.5">The data pack link has not been added yet.</p>'}
          </div>
          <div>
            <h4 class="font-extrabold text-slate-900">Naming your work</h4>
            <p class="text-slate-700">Name your CTMP project (in your own account) and every record you save in the shared-login apps <span class="mono font-bold">${esc(D.PROJECT.naming)}</span>, so your work can be found and isn't overwritten.</p>
          </div>
          <div>
            <h4 class="font-extrabold text-slate-900">Where your project should be each day</h4>
            <ul class="divide-y divide-slate-100">${timeline}</ul>
          </div>
          ${isTrainer ? `
            <form class="p-4 rounded-lg bg-amber-50 border border-amber-300 space-y-2" onsubmit="event.preventDefault(); TMDAppsLab.saveBrief();">
              <h4 class="font-extrabold text-slate-900">Trainer: set the site and data pack</h4>
              <div class="text-xs text-slate-600">The site should have: ${D.PROJECT.criteria.map(esc).join('; ')}.</div>
              <label class="block"><span class="text-xs font-bold text-slate-700">Site (road and location)</span>
                <input id="lab-site" maxlength="160" value="${esc(p.site || '')}" class="w-full mt-0.5 px-3 py-2 border border-slate-300 rounded-lg"></label>
              <label class="block"><span class="text-xs font-bold text-slate-700">Data pack link (SharePoint, Drive or a portal file)</span>
                <input id="lab-pack" type="url" maxlength="500" value="${esc(p.packUrl || '')}" placeholder="https://" class="w-full mt-0.5 px-3 py-2 border border-slate-300 rounded-lg"></label>
              <label class="block"><span class="text-xs font-bold text-slate-700">Notes for trainees</span>
                <textarea id="lab-notes" rows="3" maxlength="2000" class="w-full mt-0.5 px-3 py-2 border border-slate-300 rounded-lg">${esc(p.notes || '')}</textarea></label>
              <button type="submit" class="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-amber-400 font-bold text-sm">Save for the cohort</button>
            </form>` : ''}
        </div>
      </div>`;
    document.body.appendChild(m);
  }

  async function saveBrief() {
    const val = id => (document.getElementById(id) || {}).value || '';
    const packUrl = val('lab-pack').trim();
    if (packUrl && !/^https:\/\//i.test(packUrl)) { showToast('⚠️ The data pack link must start with https://'); return; }
    try {
      await TMDCloud.saveCohortConfig({ appsLab: { site: val('lab-site').trim(), packUrl, notes: val('lab-notes').trim() } });
      showToast('📁 Running project saved');
      closeModal();
    } catch (err) { showToast(`⚠️ ${err.message}`); }
  }

  // ---------------------------------------------------------------------------
  // Cover sheet (print / save as PDF)
  // ---------------------------------------------------------------------------
  function coverSheet(day) {
    const spec = D.DAYS[day];
    if (!spec) return;
    const tr = !trainer() && typeof getActiveTrainee === 'function' ? getActiveTrainee() : null;
    const name = tr ? tr.name : '';
    const projectId = (!trainer() && mine && mine.projectId) || '';
    const title = dayTitle(day);
    const site = (cfg().appsLab || {}).site || '';
    const w = window.open('', '_blank');
    if (!w) { showToast('⚠️ Allow pop-ups to open the cover sheet.'); return; }
    const line = v => v ? esc(v) : '<span class="blank"></span>';
    w.document.write(`<!doctype html><html lang="en-AU"><head><meta charset="utf-8"><title>Apps lab cover sheet — Day ${day}</title>
<style>
  @page { size: A4; margin: 18mm; }
  body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; font-size: 11pt; max-width: 180mm; margin: 0 auto; padding: 10mm 0; }
  h1 { font-size: 18pt; margin: 0 0 2mm; } .k { color: #0d9488; font-weight: 800; letter-spacing: .15em; font-size: 9pt; }
  table { width: 100%; border-collapse: collapse; margin: 5mm 0; } td, th { border: 1px solid #94a3b8; padding: 2.5mm 3mm; text-align: left; vertical-align: top; }
  th { background: #f1f5f9; width: 45mm; } .blank { display: inline-block; min-width: 60mm; border-bottom: 1px solid #0f172a; height: 1em; }
  .box { display: inline-block; width: 4mm; height: 4mm; border: 1px solid #0f172a; margin-right: 2mm; vertical-align: -0.5mm; }
  .decl { margin-top: 6mm; line-height: 1.5; } .sig { display: flex; gap: 10mm; margin-top: 12mm; } .sig div { flex: 1; border-top: 1px solid #0f172a; padding-top: 2mm; font-size: 9.5pt; }
  .print { position: fixed; top: 8px; right: 8px; padding: 8px 14px; font-weight: 700; background: #f59e0b; border: 0; border-radius: 6px; cursor: pointer; }
  @media print { .print { display: none; } }
</style></head><body>
<button class="print" onclick="window.print()">Print / Save as PDF</button>
<div class="k">CROMPTON CONCEPTS · TMD TRAINING · APPS LAB</div>
<h1>Day ${day}${title ? ': ' + esc(title) : ''}</h1>
<table>
  <tr><th>Trainee</th><td>${line(name)}</td></tr>
  <tr><th>CTMP project</th><td>${line(projectId)} &nbsp; Name: ${esc(D.PROJECT.naming.split(',')[0])}</td></tr>
  <tr><th>Site</th><td>${line(site)}</td></tr>
  <tr><th>Apps used</th><td>${esc(spec.apps.map(id => D.APPS[id].name).join(', ') || 'None')}</td></tr>
  <tr><th>Evidence attached</th><td>${spec.evidence.map(e => `<div><span class="box"></span>${esc(e)}</div>`).join('')}</td></tr>
  <tr><th>Checked against</th><td>${spec.check.map(c => `<div><span class="box"></span>${esc(c.label)}</div>`).join('') || '—'}</td></tr>
</table>
<div class="decl">I declare that the work in the apps and the evidence attached for this day are my own, done in my own CTMP account and, for the other apps, under the shared training login, on the project above. Where I relied on an app's output, I checked it against the clauses listed.</div>
<div class="sig"><div>Trainee signature</div><div>Date</div></div>
<div class="sig"><div>Trainer (on review)</div><div>Date</div></div>
</body></html>`);
    w.document.close();
  }

  const X = window.TMDTodayExtras = window.TMDTodayExtras || { header: [], main: [], sideTop: [], side: [] };
  X.main.push(day => panel(day));

  const originalRender = window.renderCourseDays;
  window.renderCourseDays = function () {
    if (originalRender) originalRender.apply(this, arguments);
    sync();
  };

  window.TMDAppsLab = { check, toggle, saveProject, editProject, openProject, closeModal, saveBrief, coverSheet, appUrl, sync, counts, data: () => (trainer() ? all : mine) };
  sync();
})();
