// Attendance check-in and the trainers' "needs attention" list, both on the Today page.
// Check-in: the trainer opens it for a day; a 4-digit code shows on the class screen;
// trainees in the room enter it (checked by the checkIn Cloud Function). Trainers can also
// mark someone present by hand. Attendance is stored as days/{n}.attendedAt.
(function () {
  'use strict';

  const TOTAL_DAYS = 20;
  const esc = t => (typeof escapeHtml === 'function' ? escapeHtml(t) : String(t == null ? '' : t));
  const trainer = () => typeof isTrainerLoggedIn === 'function' && isTrainerLoggedIn();
  const cfg = () => (typeof cohortConfig === 'object' && cohortConfig) || {};
  const priv = () => (typeof privateConfig === 'object' && privateConfig) || {};
  const cohort = () => ((hubState && hubState.cohortRecords) || []).filter(t => !t.archived);
  const rec = (tr, day) => (tr && tr.days && tr.days[String(day)]) || {};

  function checkinState(day) {
    const c = cfg().checkin || {};
    const opened = c.openedAt ? new Date(c.openedAt).getTime() : 0;
    const live = !!c.open && c.day === day && Date.now() - opened < 4 * 60 * 60 * 1000;
    return { live, code: priv().checkinCode || '' };
  }

  function attendedCount(tr) {
    let n = 0;
    for (let d = 1; d <= TOTAL_DAYS; d++) if (rec(tr, d).attendedAt) n++;
    return n;
  }

  // ---------------------------------------------------------------------------
  // Trainer: check-in panel
  // ---------------------------------------------------------------------------
  function trainerPanel(day) {
    const list = cohort();
    if (!list.length) return '';
    const st = checkinState(day);
    const present = list.filter(t => rec(t, day).attendedAt);
    return `
      <div class="bg-white rounded-xl border border-slate-200 shadow-sm">
        <div class="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
          <h3 class="font-extrabold text-slate-900">🙋 Attendance — Day ${day}</h3>
          <span class="text-xs font-bold text-slate-600">${present.length}/${list.length} present</span>
        </div>
        <div class="px-4 py-3 space-y-2">
          ${st.live ? `
            <div class="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-emerald-50 border border-emerald-300">
              <div><div class="text-xs font-bold text-emerald-800">Check-in open · code</div><div class="text-2xl font-black tracking-widest text-emerald-900 mono">${esc(st.code)}</div></div>
              <div class="flex flex-col gap-1">
                <button type="button" onclick="TMDAttendance.showCode(${day})" class="px-2.5 py-1 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs">⛶ Show on screen</button>
                <button type="button" onclick="TMDAttendance.close()" class="px-2.5 py-1 rounded-md bg-white border border-slate-300 hover:bg-slate-100 font-bold text-xs">Close check-in</button>
              </div>
            </div>` : `
            <button type="button" onclick="TMDAttendance.open(${day})" class="w-full px-3 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm">🙋 Start check-in for Day ${day}</button>`}
          <ul class="divide-y divide-slate-100">${list.map(t => {
            const r = rec(t, day);
            return `<li class="py-1.5 flex items-center justify-between gap-2 text-sm">
              <span class="truncate">${esc(t.name)} <span class="text-xs text-slate-400">${attendedCount(t)}/${TOTAL_DAYS} days</span></span>
              ${r.attendedAt
                ? `<button type="button" onclick="TMDAttendance.mark('${t.id}', ${day}, false)" title="Click to undo" class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 text-xs font-extrabold">✓ Present${r.attendanceBy === 'self' ? '' : ' (marked)'}</button>`
                : `<button type="button" onclick="TMDAttendance.mark('${t.id}', ${day}, true)" class="px-2 py-0.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold">Mark present</button>`}
            </li>`;
          }).join('')}</ul>
        </div>
      </div>`;
  }

  async function open(day) {
    const code = String(Math.floor(1000 + Math.random() * 9000));
    try {
      await TMDCloud.savePrivateConfig({ checkinCode: code });
      await TMDCloud.saveCohortConfig({ checkin: { day, open: true, openedAt: TMDCloud.NOW } });
      showCode(day, code);
    } catch (err) { showToast(`⚠️ ${err.message}`); }
  }

  async function close() {
    try { await TMDCloud.saveCohortConfig({ checkin: { open: false } }); }
    catch (err) { showToast(`⚠️ ${err.message}`); }
  }

  async function mark(uid, day, present) {
    try {
      await TMDCloud.updateDay(uid, day, present
        ? { attendedAt: TMDCloud.NOW, attendanceBy: currentSession.email }
        : { attendedAt: null, attendanceBy: null });
    } catch (err) { showToast(`⚠️ ${err.message}`); }
  }

  function showCode(day, codeArg) {
    const code = codeArg || checkinState(day).code;
    let m = document.getElementById('checkin-modal');
    if (!m) {
      m = document.createElement('div');
      m.id = 'checkin-modal';
      m.className = 'fixed inset-0 z-50 bg-slate-950/95 flex items-center justify-center p-6 no-print';
      m.addEventListener('click', () => m.remove());
      document.body.appendChild(m);
    }
    m.innerHTML = `
      <div class="text-center text-white">
        <div class="text-xl font-extrabold uppercase tracking-widest text-amber-400">Day ${day} check-in</div>
        <div class="mt-4 text-lg text-slate-300">Open the TMD Training portal → Today's Class and enter</div>
        <div class="mt-6 text-[9rem] leading-none font-black tracking-[0.2em] mono">${esc(code)}</div>
        <div class="mt-6 text-slate-400">training-3d31d.web.app · click anywhere to close</div>
      </div>`;
  }

  // ---------------------------------------------------------------------------
  // Trainee: check-in card
  // ---------------------------------------------------------------------------
  function traineePanel(day) {
    const tr = getActiveTrainee();
    const r = rec(tr, day);
    if (r.attendedAt) {
      return `<div class="bg-emerald-50 border border-emerald-300 rounded-xl px-4 py-3 text-sm font-bold text-emerald-900">✓ You're checked in for Day ${day} · ${attendedCount(tr)}/${TOTAL_DAYS} sessions attended</div>`;
    }
    if (!checkinState(day).live) return '';
    return `
      <div class="bg-white rounded-xl border-2 border-emerald-400 shadow-sm p-4">
        <h3 class="font-extrabold text-slate-900">🙋 Check in to Day ${day}</h3>
        <p class="text-sm text-slate-600 mt-1">Type the 4-digit code on the class screen.</p>
        <form class="mt-2 flex gap-2" onsubmit="event.preventDefault(); TMDAttendance.submit(${day});">
          <input id="checkin-code" inputmode="numeric" autocomplete="off" maxlength="4" pattern="[0-9]{4}" placeholder="0000" class="w-28 px-3 py-2 text-lg font-black tracking-widest text-center border border-slate-300 rounded-lg">
          <button type="submit" class="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold">I'm here</button>
        </form>
      </div>`;
  }

  async function submit(day) {
    const input = document.getElementById('checkin-code');
    const code = input ? input.value.trim() : '';
    if (!/^\d{4}$/.test(code)) { showToast('⚠️ Enter the 4-digit code.'); return; }
    try {
      await TMDCloud.checkIn(day, code);
      if (input) input.blur();
      if (window.TMDToday) TMDToday.render();
      showToast(`🙋 Checked in to Day ${day}`);
    } catch (err) {
      showToast(`⚠️ ${err.message}`);
    }
  }

  // ---------------------------------------------------------------------------
  // Trainer: who needs attention (any day)
  // ---------------------------------------------------------------------------
  function warnings() {
    const out = [];
    const sched = window.TMDToday && typeof hubState === 'object' && hubState.cohortStartDate ? scheduledDay() : null;
    const now = Date.now();
    cohort().forEach(t => {
      const reasons = [];
      let current = 1;
      for (let d = 1; d <= TOTAL_DAYS; d++) {
        const status = TMDCourse.dayStatus(t, d);
        if (status === 'open' || status === 'rework') { current = d; break; }
        if (status === 'completed') current = Math.min(d + 1, TOTAL_DAYS);
      }
      if (sched && sched - current >= 2) reasons.push(`${sched - current} days behind (on Day ${current}, class is on Day ${sched})`);
      const r = rec(t, current);
      if (r.quiz && r.quiz.attempts >= 3 && !r.quiz.passedAt) reasons.push(`Day ${current} quiz failed ${r.quiz.attempts} times (best ${r.quiz.bestPct}%)`);
      if (r.assignment && r.assignment.status === 'rework') {
        const at = r.assignment.reviewedAt ? new Date(r.assignment.reviewedAt).getTime() : 0;
        if (at && now - at > 2 * 86400000) reasons.push(`Day ${current} rework waiting ${Math.floor((now - at) / 86400000)} days`);
      }
      const last = t.lastActiveAt ? new Date(t.lastActiveAt).getTime() : 0;
      if (!last) reasons.push('Has not been active yet');
      else if (now - last > 3 * 86400000) reasons.push(`Not active for ${Math.floor((now - last) / 86400000)} days`);
      if (sched) {
        let missed = 0;
        for (let d = 1; d < sched; d++) if (!rec(t, d).attendedAt) missed++;
        if (missed >= 2) reasons.push(`Missed ${missed} sessions`);
      }
      if (reasons.length) out.push({ t, reasons });
    });
    return out;
  }

  function scheduledDay() {
    const [y, m, d] = hubState.cohortStartDate.split('-').map(Number);
    const cur = new Date(y, m - 1, d);
    const today = new Date(); today.setHours(0, 0, 0, 0);
    if (today < cur) return 1;
    let count = 0;
    while (cur <= today && count < TOTAL_DAYS) { const w = cur.getDay(); if (w !== 0 && w !== 6) count++; cur.setDate(cur.getDate() + 1); }
    return Math.max(1, Math.min(count, TOTAL_DAYS));
  }

  function warningsPanel() {
    const list = warnings();
    if (!list.length) return '';
    return `
      <div class="bg-white rounded-xl border-2 border-rose-300 shadow-sm">
        <div class="px-4 py-3 border-b border-rose-200 bg-rose-50 rounded-t-xl">
          <h3 class="font-extrabold text-rose-900">⚠️ Needs attention (${list.length})</h3>
        </div>
        <ul class="px-4 divide-y divide-slate-100">${list.map(({ t, reasons }) => `
          <li class="py-2.5">
            <div class="flex items-center justify-between gap-2">
              <span class="font-bold text-sm">${esc(t.name)}</span>
              <button type="button" onclick="TMDToday.viewAs('${t.id}')" class="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200 border border-slate-300 text-xs font-bold">👁 Open</button>
            </div>
            <ul class="mt-1 text-xs text-rose-800 list-disc list-inside">${reasons.map(r => `<li>${esc(r)}</li>`).join('')}</ul>
          </li>`).join('')}</ul>
      </div>`;
  }

  const X = window.TMDTodayExtras = window.TMDTodayExtras || { header: [], main: [], sideTop: [], side: [] };
  X.sideTop.push(day => trainer() ? warningsPanel() : traineePanel(day));
  X.side.push(day => trainer() ? trainerPanel(day) : '');

  window.TMDAttendance = { open, close, mark, showCode, submit, attendedCount, warnings };
})();
