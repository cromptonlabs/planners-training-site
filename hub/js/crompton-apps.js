// Crompton's own apps, linked from the course days where trainees practise with them.
// Trainers can hide any app (config/cohort.hiddenApps) from Today → Class times & links.
(function () {
  'use strict';

  // Official addresses (from CTMP's linked-app list). The Apps lab (apps-lab-data.js) says what to do
  // in each app on each day; the days listed here are taken from it.
  const BLURB = {
    ctmp: { id: 'ctmp', login: true, blurb: 'Builds the TMP, TGSs and submission package. Every other app sends its section here.' },
    risk: { id: 'risk', login: true, blurb: 'Hazard register with ratings before and after controls (TMP §3.3).' },
    tia: { id: 'tia', login: true, blurb: 'AADT, growth, peak flows, V/C, LOS and queues (TMP §7).' },
    options: { id: 'options', login: true, blurb: 'Around, through or past — options and reasons (TMP §6.5).' },
    constraints: { id: 'constraints', login: true, blurb: 'Site constraints and impacts by stage (TMP §6.3).' },
    barrier: { id: 'barrier', login: true, blurb: 'Barrier selection, length, deflection and working width (TMP §8).' },
    roadspeeds: { id: 'roadspeeds', login: false, blurb: 'Posted speeds for Australian roads — confirm on the Globe or on site.' },
    tracer: { id: 'tracer', login: false, blurb: 'Traces a road base plan ready for TGS drafting.' }
  };
  const LAB = window.TMDAppsLabData || { APPS: {}, DAYS: {} };
  const APPS = Object.values(BLURB).map(b => {
    const a = LAB.APPS[b.id] || {};
    const days = {};
    Object.entries(LAB.DAYS).forEach(([n, d]) => {
      const steps = (d.steps || []).filter(s => s.app && (s.app === b.id || (LAB.APPS[s.app] || {}).base === b.id));
      if (steps.length) days[n] = steps.map(s => s.text).join(' ');
    });
    return { ...b, name: a.name || b.id, url: a.url || '', icon: a.icon || '🛠', days };
  });

  const esc = t => (typeof escapeHtml === 'function' ? escapeHtml(t) : String(t == null ? '' : t));
  function hidden() {
    const c = (typeof cohortConfig === 'object' && cohortConfig) || {};
    return Array.isArray(c.hiddenApps) ? c.hiddenApps : [];
  }
  function isTrainer() { return typeof isTrainerLoggedIn === 'function' && isTrainerLoggedIn(); }
  function visible() {
    const off = hidden();
    return APPS.filter(a => isTrainer() || !off.includes(a.id));
  }

  function forDay(day) {
    return visible().filter(a => a.days[day]).map(a => ({ ...a, task: a.days[day] }));
  }

  function appRow(a, task) {
    const off = hidden().includes(a.id);
    return `
      <li class="py-2.5">
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <div class="font-bold text-slate-900 text-sm">${a.icon} ${esc(a.name)}
              ${a.login ? '<span class="ml-1 px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-bold align-middle">sign-in</span>' : ''}
              ${off ? '<span class="ml-1 px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-bold align-middle">hidden from trainees</span>' : ''}</div>
            <div class="text-xs text-slate-600 mt-0.5">${esc(task || a.blurb)}</div>
          </div>
          <a href="${esc(a.url)}" target="_blank" rel="noopener" class="shrink-0 px-2.5 py-1 rounded-md bg-teal-700 hover:bg-teal-800 text-white font-bold text-xs">Open ↗</a>
        </div>
      </li>`;
  }

  // Side panel on the Today page
  function todayHtml(day) {
    if (window.TMDAppsLab) return '';
    const list = forDay(day);
    if (!list.length) return '';
    return `
      <div class="bg-white rounded-xl border border-slate-200 shadow-sm">
        <div class="px-4 py-3 border-b border-slate-200">
          <h3 class="font-extrabold text-slate-900">🛠 Practise in Crompton's tools</h3>
          <p class="text-xs text-slate-500">The apps we use on real jobs. Export your work and upload it with the assignment.</p>
        </div>
        <ul class="px-4 divide-y divide-slate-100">${list.map(a => appRow(a, a.task)).join('')}</ul>
      </div>`;
  }

  // Card in Tab 09
  function renderLibrary() {
    const tab = document.getElementById('tab-9');
    if (!tab) return;
    let card = document.getElementById('apps-library');
    if (!card) {
      card = document.createElement('div');
      card.id = 'apps-library';
      card.className = 'bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden';
      const after = document.getElementById('handouts-library');
      if (after) after.after(card); else tab.appendChild(card);
    }
    card.innerHTML = `
      <div class="p-5 border-b border-slate-200 bg-teal-50/60">
        <div class="text-xs font-extrabold uppercase tracking-wider text-teal-700">Crompton tools</div>
        <h3 class="text-lg font-extrabold text-slate-900">The apps used on real jobs</h3>
        <p class="text-sm text-slate-600 mt-1">Each one is linked on the course days where you practise with it.</p>
      </div>
      <ul class="px-5 divide-y divide-slate-100">${visible().map(a => appRow(a, a.blurb + ' Used on Day' + (Object.keys(a.days).length > 1 ? 's ' : ' ') + Object.keys(a.days).join(', ') + '.')).join('')}</ul>`;
  }

  // Trainer switches, shown in the Class times & links window
  function settingsHtml() {
    const off = hidden();
    return `
      <div>
        <h4 class="font-extrabold text-slate-900 text-sm">Crompton tools shown to trainees</h4>
        <p class="text-xs text-slate-500 mb-2">Untick any app trainees can't sign in to yet.</p>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
          ${APPS.map(a => `<label class="flex items-center gap-2 text-sm"><input type="checkbox" class="sch-app accent-amber-500" value="${a.id}" ${off.includes(a.id) ? '' : 'checked'}> ${a.icon} ${esc(a.name)}${a.login ? ' <span class="text-xs text-slate-500">(sign-in)</span>' : ''}</label>`).join('')}
        </div>
      </div>`;
  }

  function readSettings() {
    return Array.from(document.querySelectorAll('.sch-app')).filter(c => !c.checked).map(c => c.value);
  }

  const originalRender = window.renderCourseDays;
  window.renderCourseDays = function () {
    if (originalRender) originalRender.apply(this, arguments);
    renderLibrary();
  };

  window.TMDApps = { APPS, forDay, todayHtml, renderLibrary, settingsHtml, readSettings };
  renderLibrary();
})();
