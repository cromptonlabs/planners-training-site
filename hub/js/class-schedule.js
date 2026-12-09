// Class times, the Teams link, calendar invites and a recording for each day.
// Settings live in config/cohort (trainers write, the cohort reads):
//   classTime 'HH:MM', classMinutes, teamsLink, days: { "<n>": { teamsLink, recordingUrl, recordingPath } }
// Times are Queensland time (no daylight saving), so invites are written in UTC +10.
(function () {
  'use strict';

  const TOTAL_DAYS = 20;
  const TZ_OFFSET_HOURS = 10; // Australia/Brisbane
  const PORTAL_URL = 'https://training-3d31d.web.app/';
  const esc = t => (typeof escapeHtml === 'function' ? escapeHtml(t) : String(t == null ? '' : t));

  function cfg() { return (typeof cohortConfig === 'object' && cohortConfig) || {}; }
  function dayCfg(day) { return ((cfg().days || {})[String(day)]) || {}; }
  function classTime() { return /^\d{2}:\d{2}$/.test(cfg().classTime || '') ? cfg().classTime : ''; }
  function classMinutes() { const m = Number(cfg().classMinutes); return m > 0 && m <= 600 ? m : 120; }
  function teamsLink(day) { return dayCfg(day).teamsLink || cfg().teamsLink || ''; }

  // The calendar date of each course day (Mon–Fri from the start date)
  function dateOf(day) {
    const start = (typeof hubState === 'object' && hubState.cohortStartDate) || cfg().startDate || '';
    if (!start) return null;
    const [y, m, d] = start.split('-').map(Number);
    const cur = new Date(y, m - 1, d);
    let count = 0;
    for (let guard = 0; guard < 60; guard++) {
      const dow = cur.getDay();
      if (dow !== 0 && dow !== 6 && ++count === day) return new Date(cur);
      cur.setDate(cur.getDate() + 1);
    }
    return null;
  }

  function timeRange() {
    const t = classTime();
    if (!t) return '';
    const [h, m] = t.split(':').map(Number);
    const end = h * 60 + m + classMinutes();
    const fmt = mins => {
      const hh = Math.floor(mins / 60) % 24, mm = mins % 60;
      return `${((hh + 11) % 12) + 1}:${String(mm).padStart(2, '0')}${hh < 12 ? 'am' : 'pm'}`;
    };
    return `${fmt(h * 60 + m)}–${fmt(end)}`;
  }

  function safeUrl(url) {
    return /^https:\/\//i.test(String(url || '').trim()) ? String(url).trim() : '';
  }

  function recording(day) {
    const d = dayCfg(day);
    if (d.recordingPath) return { path: d.recordingPath };
    if (safeUrl(d.recordingUrl)) return { url: safeUrl(d.recordingUrl) };
    return null;
  }

  // ---------------------------------------------------------------------------
  // Buttons on the Today header
  // ---------------------------------------------------------------------------
  function headerHtml(day) {
    const link = safeUrl(teamsLink(day));
    const rec = recording(day);
    const when = timeRange();
    const date = dateOf(day);
    const isToday = date && date.toDateString() === new Date().toDateString();
    const bits = [];
    if (when) bits.push(`<span class="px-2.5 py-1 rounded-lg bg-white/10 text-sm font-bold">🕗 ${esc(when)}</span>`);
    if (link) bits.push(`<a href="${esc(link)}" target="_blank" rel="noopener" class="px-3.5 py-2 rounded-lg ${isToday ? 'bg-indigo-500 hover:bg-indigo-400' : 'bg-indigo-600/80 hover:bg-indigo-500'} text-white font-extrabold text-sm">🎦 Join class on Teams</a>`);
    if (rec) bits.push(`<button type="button" onclick="TMDSchedule.playRecording(${day})" class="px-3 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-sm">🎥 Day ${day} recording</button>`);
    if (date) bits.push(`<button type="button" onclick="TMDSchedule.downloadIcs(${day})" class="px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 font-bold text-sm">📅 Add to calendar</button>`);
    const isTrainer = typeof isTrainerLoggedIn === 'function' && isTrainerLoggedIn();
    if (isTrainer) bits.push(`<button type="button" onclick="TMDSchedule.openSettings()" class="px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 font-bold text-sm">⚙️ Class times & links</button>`);
    return bits.length ? `<div class="flex flex-wrap items-center gap-2 mt-3 no-print">${bits.join('')}</div>` : '';
  }

  function playRecording(day) {
    const rec = recording(day);
    if (!rec) return;
    if (rec.path) { openDocViewer(rec.path, `Day ${day} recording`); return; }
    window.open(rec.url, '_blank', 'noopener');
  }

  // ---------------------------------------------------------------------------
  // Calendar invites (.ics)
  // ---------------------------------------------------------------------------
  function icsStamp(date, minutes) {
    // Local Queensland wall-clock time -> UTC
    const utc = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), 0, minutes - TZ_OFFSET_HOURS * 60));
    return utc.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  }

  function icsText(text) {
    return String(text || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  }

  // Lines over 75 octets are folded, as the calendar format requires
  function fold(line) {
    const out = [];
    let rest = line;
    while (rest.length > 73) { out.push(rest.slice(0, 73)); rest = ' ' + rest.slice(73); }
    out.push(rest);
    return out.join('\r\n');
  }

  function eventFor(day) {
    const date = dateOf(day);
    if (!date) return null;
    const t = classTime() || '08:30';
    const [h, m] = t.split(':').map(Number);
    const start = h * 60 + m;
    const title = window.TMDToday && typeof DAY_SLIDE_PRESETS !== 'undefined'
      ? ((DAY_SLIDE_PRESETS.find(p => p.day === day) || {}).title || '') : '';
    const link = safeUrl(teamsLink(day));
    const desc = [`TMD Training Day ${day}${title ? ': ' + title : ''}`, link ? `Join on Teams: ${link}` : '', `Slides, worksheet, quiz and assignment: ${PORTAL_URL}`].filter(Boolean).join('\n');
    return [
      'BEGIN:VEVENT',
      `UID:tmd-training-day-${day}-${(hubState.cohortStartDate || 'cohort')}@training-3d31d.web.app`,
      `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')}`,
      `DTSTART:${icsStamp(date, start)}`,
      `DTEND:${icsStamp(date, start + classMinutes())}`,
      `SUMMARY:${icsText(`TMD Training — Day ${day}${title ? ': ' + title : ''}`)}`,
      `LOCATION:${icsText(link || 'Crompton Concepts')}`,
      `DESCRIPTION:${icsText(desc)}`,
      link ? `URL:${link}` : `URL:${PORTAL_URL}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:TMD Training starts in 15 minutes', 'TRIGGER:-PT15M', 'END:VALARM',
      'END:VEVENT'
    ].map(fold).join('\r\n');
  }

  function downloadIcs(day) {
    const days = day ? [day] : Array.from({ length: TOTAL_DAYS }, (_, i) => i + 1);
    const events = days.map(eventFor).filter(Boolean);
    if (!events.length) { showToast('⚠️ Set the cohort start date first.'); return; }
    const body = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Crompton Concepts//TMD Training//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', ...events, 'END:VCALENDAR'].join('\r\n');
    const blob = new Blob([body], { type: 'text/calendar;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = day ? `TMD_Training_Day_${String(day).padStart(2, '0')}.ics` : 'TMD_Training_All_Sessions.ics';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  // ---------------------------------------------------------------------------
  // Trainer settings: class time, Teams link, per-day links and recordings
  // ---------------------------------------------------------------------------
  function ensureModal() {
    let modal = document.getElementById('schedule-modal');
    if (modal) return modal;
    modal = document.createElement('div');
    modal.id = 'schedule-modal';
    modal.className = 'fixed inset-0 z-50 hidden bg-slate-950/75 flex items-center justify-center p-4 no-print';
    modal.innerHTML = '<div class="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden" id="schedule-body"></div>';
    modal.addEventListener('click', e => { if (e.target === modal) closeSettings(); });
    document.body.appendChild(modal);
    return modal;
  }

  function settingsHtml() {
    const c = cfg();
    const rows = [];
    for (let d = 1; d <= TOTAL_DAYS; d++) {
      const dc = dayCfg(d);
      const date = dateOf(d);
      rows.push(`
        <tr class="border-t border-slate-100 align-top">
          <td class="py-2 pr-2 font-bold whitespace-nowrap">Day ${d}<div class="text-xs font-normal text-slate-500">${date ? date.toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' }) : ''}</div></td>
          <td class="py-2 pr-2"><input type="url" id="sch-link-${d}" value="${esc(dc.teamsLink || '')}" placeholder="Same as default" class="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-md"></td>
          <td class="py-2 pr-2">
            <input type="url" id="sch-rec-${d}" value="${esc(dc.recordingUrl || '')}" placeholder="Paste the Teams / Stream recording link" class="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-md">
            ${dc.recordingPath ? `<div class="text-xs text-emerald-700 mt-1">✓ Uploaded file: ${esc(dc.recordingPath.split('/').pop())} <button type="button" onclick="TMDSchedule.removeUpload(${d})" class="underline text-rose-700">remove</button></div>` : ''}
          </td>
          <td class="py-2 whitespace-nowrap">
            <label class="inline-block px-2 py-1.5 rounded-md bg-slate-100 hover:bg-slate-200 border border-slate-300 text-xs font-bold cursor-pointer">⬆ Upload video
              <input type="file" accept="video/mp4" class="hidden" onchange="TMDSchedule.uploadRecording(${d}, this)">
            </label>
            <div id="sch-up-${d}" class="text-xs text-slate-500 mt-1"></div>
          </td>
        </tr>`);
    }
    return `
      <div class="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
        <div>
          <h3 class="text-lg font-extrabold text-slate-900">Class times, Teams link & recordings</h3>
          <p class="text-sm text-slate-600">Everyone sees these on the Today page. The start date is set in the top bar.</p>
        </div>
        <button type="button" onclick="TMDSchedule.closeSettings()" class="text-slate-500 hover:text-slate-900 text-xl px-2" aria-label="Close">✕</button>
      </div>
      <div class="p-5 overflow-y-auto space-y-5">
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label class="text-sm font-bold text-slate-700">Class starts (Queensland time)
            <input type="time" id="sch-time" value="${esc(c.classTime || '08:30')}" class="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg">
          </label>
          <label class="text-sm font-bold text-slate-700">Length (minutes)
            <input type="number" id="sch-mins" min="15" max="600" step="15" value="${esc(c.classMinutes || 120)}" class="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg">
          </label>
          <label class="text-sm font-bold text-slate-700 sm:col-span-1">Default Teams meeting link
            <input type="url" id="sch-teams" value="${esc(c.teamsLink || '')}" placeholder="https://teams.microsoft.com/l/meetup-join/…" class="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg">
          </label>
        </div>
        <div class="flex flex-wrap gap-2">
          <button type="button" onclick="TMDSchedule.downloadIcs()" class="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-amber-400 font-bold text-sm">📅 Download all 20 sessions (.ics)</button>
          <span class="text-xs text-slate-500 self-center">Open the file in Outlook to add them all, or send it to trainees. Trainees can also download it from their Today page.</span>
        </div>
        ${window.TMDApps ? TMDApps.settingsHtml() : ''}
        <table class="w-full text-sm">
          <thead><tr class="text-left text-xs uppercase tracking-wider text-slate-500"><th class="pb-2">Day</th><th class="pb-2">Teams link for this day (optional)</th><th class="pb-2">Recording link</th><th class="pb-2">Or upload</th></tr></thead>
          <tbody>${rows.join('')}</tbody>
        </table>
      </div>
      <div class="px-5 py-3 border-t border-slate-200 flex justify-end gap-2">
        <button type="button" onclick="TMDSchedule.closeSettings()" class="px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 font-bold text-sm">Cancel</button>
        <button type="button" onclick="TMDSchedule.saveSettings()" class="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold text-sm">💾 Save</button>
      </div>`;
  }

  function openSettings() {
    const modal = ensureModal();
    document.getElementById('schedule-body').innerHTML = settingsHtml();
    modal.classList.remove('hidden');
  }

  function closeSettings() {
    const modal = document.getElementById('schedule-modal');
    if (modal) modal.classList.add('hidden');
  }

  function readUrl(id) {
    const el = document.getElementById(id);
    const v = el ? el.value.trim() : '';
    if (v && !safeUrl(v)) throw new Error('Links must start with https://');
    return v;
  }

  async function saveSettings() {
    try {
      const time = (document.getElementById('sch-time') || {}).value || '';
      const mins = Number((document.getElementById('sch-mins') || {}).value) || 120;
      const days = {};
      const old = cfg().days || {};
      for (let d = 1; d <= TOTAL_DAYS; d++) {
        // Saved with merge, so every day is written in full (an empty string clears a link)
        days[String(d)] = {
          teamsLink: readUrl('sch-link-' + d),
          recordingUrl: readUrl('sch-rec-' + d),
          recordingPath: (old[String(d)] || {}).recordingPath || ''
        };
      }
      const patch = { classTime: time, classMinutes: Math.min(Math.max(mins, 15), 600), teamsLink: readUrl('sch-teams'), days };
      if (window.TMDApps) patch.hiddenApps = TMDApps.readSettings();
      await TMDCloud.saveCohortConfig(patch);
      closeSettings();
      showToast('📅 Class times and links saved');
    } catch (err) {
      showToast(`⚠️ ${err.message}`);
    }
  }

  async function uploadRecording(day, input) {
    const file = input.files && input.files[0];
    if (!file) return;
    const status = document.getElementById('sch-up-' + day);
    const path = `Recordings/Day_${String(day).padStart(2, '0')}_${file.name.replace(/[^\w.\-]+/g, '_')}`;
    try {
      await TMDCloud.uploadCourseFile(path, file, f => { if (status) status.textContent = `Uploading ${Math.round(f * 100)}%`; });
      const days = { ...(cfg().days || {}) };
      days[String(day)] = { ...(days[String(day)] || {}), recordingPath: path };
      await TMDCloud.saveCohortConfig({ days });
      if (status) status.textContent = '✓ Uploaded';
      showToast(`🎥 Day ${day} recording uploaded`);
    } catch (err) {
      if (status) status.textContent = '';
      showToast(`⚠️ ${err.message}`);
    }
  }

  async function removeUpload(day) {
    const days = { ...(cfg().days || {}) };
    if (!days[String(day)]) return;
    days[String(day)] = { ...days[String(day)], recordingPath: '' };
    try {
      await TMDCloud.saveCohortConfig({ days });
      openSettings();
    } catch (err) {
      showToast(`⚠️ ${err.message}`);
    }
  }

  window.TMDSchedule = { headerHtml, playRecording, downloadIcs, openSettings, closeSettings, saveSettings, uploadRecording, removeUpload, dateOf, timeRange, teamsLink, recording };
})();
