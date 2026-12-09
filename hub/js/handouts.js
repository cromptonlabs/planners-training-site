// Handouts, worksheets, templates and the session recording.
// The files live in Storage under course/<path> (listed in js/course-files.js) and open for any signed-in cohort member.
// TMDHandouts.forDay(n) gives the handouts for one course day; the library card in Tab 09 lists them all.
(function () {
  'use strict';

  const RECORDING = 'Videos/TMD Training-20260901_230037UTC-Meeting Recording.mp4';
  const TMP_TEMPLATES = [3, 4, 11, 19];
  const QA = [11, 15, 19, 20];
  const WPTA = [14, 17];

  const pad = n => String(n).padStart(2, '0');

  const GROUPS = [
    { id: 'templates', title: 'Templates & forms', blurb: 'Fill-in templates for TMPs, QA audits and sign-off.' },
    { id: 'tmr', title: 'TMR technical notes & guidelines', blurb: 'Queensland Transport and Main Roads notes and guidelines used in class.' },
    { id: 'wpta', title: 'WPTA pack & legislation', blurb: 'Work in proximity to traffic checklists, TC accreditation and the Acts.' }
  ];

  const ITEMS = [
    { path: 'Handouts/Templates/QLD_TMP_Template_MINI_CC00000-Rev00.docx', title: 'TMP template (QLD) — MINI', note: 'Short-form Crompton TMP for low-risk jobs', group: 'templates', days: TMP_TEMPLATES },
    { path: 'Handouts/Templates/QLD_TMP_Template_MED_CC00000-Rev00.docx', title: 'TMP template (QLD) — MED', note: 'Standard Crompton TMP', group: 'templates', days: TMP_TEMPLATES },
    { path: 'Handouts/Templates/QLD_TMP_Template_FULL_CC00000-Rev00.docx', title: 'TMP template (QLD) — FULL', note: 'Full Crompton CTMP with risk assessment appendix', group: 'templates', days: TMP_TEMPLATES },
    { path: 'Handouts/Templates/TGS_TMP_QA_Checklist.docx', title: 'TGS & TMP QA checklist (22 points)', note: 'Printable version of Tab 05', group: 'templates', days: QA },
    { path: 'Handouts/Templates/Competency_SignOff_Record.docx', title: 'Competency sign-off & 3-job buddy record', note: 'Printable version of Tab 08', group: 'templates', days: [20] },
    { path: 'Handouts/Templates/TGS_Guide_for_Permits.xlsx', title: 'TGS guide for permits (Excel)', note: 'Permit requirements by authority', group: 'templates', days: [16] },

    { path: 'Handouts/TMR/TMR_Technical_Note_TN195.pdf', title: 'TN195 — TGS worked examples', note: 'TMR Technical Note, Dec 2021', group: 'tmr', days: [5, 6, 7, 8, 9] },
    { path: 'Handouts/TMR/TMR_Technical_Note_TN185.pdf', title: 'TN185 — Project recognition signs', note: 'TMR Technical Note, Jun 2022', group: 'tmr', days: [7] },
    { path: 'Handouts/TMR/TMR_TTM_Update.pdf', title: 'Temporary Traffic Management Update', note: 'TMR information update, Jul 2024', group: 'tmr', days: [1, 2] },
    { path: 'Handouts/TMR/Guideline_Traffic_Management_at_Works_on_Roads.pdf', title: 'Guideline — Traffic management at works on roads', note: 'TMR guideline', group: 'tmr', days: [6, 10, 16] },
    { path: 'Handouts/TMR/Event_Traffic_Management_Design_Guidelines.pdf', title: 'Event traffic management design guidelines', note: 'TMR guideline', group: 'tmr', days: [13] },
    { path: 'Handouts/TMR/MRTS02_Provision_for_Traffic.pdf', title: 'MRTS02 — Provision for Traffic', note: 'TMR technical specification, Jul 2024', group: 'tmr', days: [3, 4, 12, 16] },

    { path: 'Handouts/WPTA/WPTA_Process_Steps_Checklist.pdf', title: 'WPTA process steps checklist', group: 'wpta', days: WPTA },
    { path: 'Handouts/WPTA/Work_in_Proximity_to_Traffic_Checklist.pdf', title: 'Work in proximity to traffic checklist', group: 'wpta', days: WPTA },
    { path: 'Handouts/WPTA/WPTA_Competent_Person_Table.pdf', title: 'WPTA competent person table', group: 'wpta', days: WPTA },
    { path: 'Handouts/WPTA/WPTA_Toolkit_Resources_and_Contacts.pdf', title: 'WHS toolkit — resources and contacts', note: 'Safe Work Australia and regulators', group: 'wpta', days: [17] },
    { path: 'Handouts/WPTA/TC_Accreditation_Scheme_Approved_Procedure.pdf', title: 'Traffic controller accreditation scheme — approved procedure', group: 'wpta', days: [2, 8, 14] },
    { path: 'Handouts/WPTA/act-2011-018.pdf', title: 'Work Health and Safety Act 2011 (Qld)', note: 'Current as at 29 Nov 2024', group: 'wpta', days: [1, 18] },
    { path: 'Handouts/WPTA/act-1995-009.pdf', title: 'Transport Operations (Road Use Management) Act 1995', note: 'TORUM Act, current as at 19 Jun 2019', group: 'wpta', days: [1, 18] }
  ];

  function worksheet(day) {
    return { path: `Handouts/Worksheets/Day_${pad(day)}_Worksheet.docx`, title: `Day ${day} worksheet`, note: 'Assignment brief, notes space and sign-off', group: 'worksheets', days: [day] };
  }

  function forDay(day) {
    return [worksheet(day)].concat(ITEMS.filter(i => i.days && i.days.includes(day)));
  }

  function sizeOf(path) {
    const row = (window.TMD_COURSE_FILES || []).find(r => r[0] === path);
    return row ? row[1] : 0;
  }

  function sizeLabel(bytes) {
    if (!bytes) return '';
    if (bytes >= 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(bytes >= 10 * 1024 * 1024 ? 0 : 1) + ' MB';
    return Math.max(1, Math.round(bytes / 1024)) + ' KB';
  }

  function kind(path) {
    const ext = String(path).split('.').pop().toLowerCase();
    return { pdf: 'PDF', docx: 'Word', doc: 'Word', xlsx: 'Excel', xls: 'Excel', pptx: 'PowerPoint', mp4: 'Video' }[ext] || ext.toUpperCase();
  }

  function viewable(path) {
    return /\.(pdf|mp4|png|jpe?g|html)$/i.test(path);
  }

  // PDFs and video open in the viewer; Word, Excel and PowerPoint download
  async function open(path, title) {
    if (viewable(path)) { openDocViewer(path, title); return; }
    download(path);
  }

  async function download(path) {
    try {
      const url = await courseFileLink(path);
      if (!url) { showToast('⚠️ That file has not been uploaded yet. Ask your admin.'); return; }
      const a = document.createElement('a');
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener';
      a.download = String(path).split('/').pop();
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err) {
      showToast(`⚠️ ${err.message}`);
    }
  }

  function esc(t) { return typeof escapeHtml === 'function' ? escapeHtml(t) : String(t); }

  // One row: title, type and size, open / download buttons
  function itemHtml(item, compact) {
    const k = kind(item.path);
    const size = sizeLabel(sizeOf(item.path));
    const p = esc(item.path);
    const t = esc(item.title);
    const openBtn = viewable(item.path)
      ? `<button type="button" data-path="${p}" data-title="${t}" onclick="TMDHandouts.open(this.dataset.path, this.dataset.title)" class="px-2.5 py-1 rounded-md bg-teal-700 hover:bg-teal-800 text-white font-bold text-xs">Open</button>`
      : '';
    return `
      <li class="handout-item ${compact ? 'py-2 space-y-1.5' : 'py-2.5 flex items-center justify-between gap-3'}" data-search="${esc((item.title + ' ' + (item.note || '') + ' ' + k).toLowerCase())}">
        <div class="min-w-0">
          <div class="font-bold text-slate-900 text-sm leading-snug">${t}</div>
          <div class="text-xs text-slate-500">${k}${size ? ' · ' + size : ''}${item.note ? ' · ' + esc(item.note) : ''}</div>
        </div>
        <div class="flex items-center gap-1.5 shrink-0 ${compact ? 'justify-start' : ''}">
          ${openBtn}
          <button type="button" data-path="${p}" onclick="TMDHandouts.download(this.dataset.path)" class="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 font-bold text-xs">⬇ Download</button>
        </div>
      </li>`;
  }

  // ---------------------------------------------------------------------------
  // Library card in Tab 09
  // ---------------------------------------------------------------------------
  function renderLibrary() {
    const tab = document.getElementById('tab-9');
    if (!tab) return;
    let card = document.getElementById('handouts-library');
    if (!card) {
      card = document.createElement('div');
      card.id = 'handouts-library';
      card.className = 'bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden';
      const first = tab.children[1] || null;
      tab.insertBefore(card, first);
    }
    const worksheets = [];
    for (let d = 1; d <= 20; d++) worksheets.push(worksheet(d));
    card.innerHTML = `
      <div class="p-5 border-b border-slate-200 bg-amber-50/60 flex flex-wrap items-end justify-between gap-3">
        <div>
          <div class="text-xs font-extrabold uppercase tracking-wider text-amber-700">Handouts</div>
          <h3 class="text-lg font-extrabold text-slate-900">Worksheets, templates, guidelines & the session recording</h3>
          <p class="text-sm text-slate-600 mt-1">Everything trainees need to download or print. PDFs open here; Word and Excel files download.</p>
        </div>
        <input type="search" id="handouts-filter" oninput="TMDHandouts.filter(this.value)" placeholder="Find a handout…" class="w-full sm:w-64 px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500">
      </div>
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-0 lg:divide-x divide-slate-200">
        <div class="p-5 space-y-5">
          <section>
            <h4 class="font-extrabold text-slate-900">🎥 Session recording</h4>
            <ul class="divide-y divide-slate-100">${itemHtml({ path: RECORDING, title: 'Recorded TMD training session (1 Sep 2026)', note: 'Plays in the portal' })}</ul>
          </section>
          ${GROUPS.map(g => `
            <section>
              <h4 class="font-extrabold text-slate-900">${g.title}</h4>
              <p class="text-xs text-slate-500">${g.blurb}</p>
              <ul class="divide-y divide-slate-100">${ITEMS.filter(i => i.group === g.id).map(i => itemHtml(i)).join('')}</ul>
            </section>`).join('')}
        </div>
        <div class="p-5">
          <h4 class="font-extrabold text-slate-900">📝 Daily worksheets (Days 1–20)</h4>
          <p class="text-xs text-slate-500">Word files with the day's assignment brief, space for notes and a sign-off block.</p>
          <ul class="divide-y divide-slate-100">${worksheets.map(w => itemHtml(w, true)).join('')}</ul>
        </div>
      </div>`;
  }

  function filter(text) {
    const q = String(text || '').trim().toLowerCase();
    document.querySelectorAll('#handouts-library .handout-item').forEach(li => {
      li.classList.toggle('hidden', !!q && !li.dataset.search.includes(q));
    });
  }

  window.TMDHandouts = { RECORDING, forDay, open, download, itemHtml, kind, sizeLabel, sizeOf, filter, renderLibrary, worksheet };
  renderLibrary();
})();
