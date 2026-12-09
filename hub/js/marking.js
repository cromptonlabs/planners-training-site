// Side-by-side marking for trainers: the submission on the left, the day's marking guide on the right.
// Guides live in markingGuides/{day} (trainer only). The result is saved on the trainee's day record as
// assignment.marking { criteria[{id,label,points}], scores, comments, criticalFails, overall, total, passMark, markedBy, markedAt }
// so the trainee can see the breakdown, never the guide's look-for notes or model answer.
(function () {
  'use strict';

  const esc = t => (typeof escapeHtml === 'function' ? escapeHtml(t) : String(t == null ? '' : t));
  const guides = {};          // day -> guide (or null when none is loaded)
  let state = null;           // the open marking session

  function traineeRecord(uid) {
    return (hubState.cohortRecords || []).find(t => t.id === uid) || (hubState.trainees || []).find(t => t.id === uid) || null;
  }

  async function guideFor(day, fresh) {
    if (!fresh && Object.prototype.hasOwnProperty.call(guides, day)) return guides[day];
    try {
      guides[day] = await TMDCloud.getMarkingGuide(day);
    } catch (err) {
      console.warn('Marking guide not loaded:', err);
      guides[day] = null;
    }
    return guides[day];
  }

  // ---------------------------------------------------------------------------
  // Open / close
  // ---------------------------------------------------------------------------
  function ensureModal() {
    let modal = document.getElementById('marking-modal');
    if (modal) return modal;
    modal = document.createElement('div');
    modal.id = 'marking-modal';
    modal.className = 'fixed inset-0 z-[60] hidden bg-slate-950/80 p-2 sm:p-4 no-print';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.innerHTML = '<div id="marking-body" class="bg-white rounded-2xl shadow-2xl w-full max-w-7xl h-full mx-auto flex flex-col overflow-hidden"></div>';
    document.body.appendChild(modal);
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !modal.classList.contains('hidden')) close();
    });
    return modal;
  }

  async function open(uid, day) {
    if (typeof isTrainerLoggedIn !== 'function' || !isTrainerLoggedIn()) return;
    day = Number(day);
    const tr = traineeRecord(uid);
    const rec = (tr && tr.days && tr.days[String(day)]) || {};
    const a = rec.assignment || {};
    if (!tr || !a.submittedAt) { showToast('⚠️ Nothing has been submitted for that day yet.'); return; }
    const modal = ensureModal();
    document.getElementById('marking-body').innerHTML = '<p class="p-6 text-slate-500">Loading the marking guide…</p>';
    modal.classList.remove('hidden');
    document.body.style.overflow = 'hidden';

    const guide = await guideFor(day, true);
    const prev = a.marking || {};
    const scores = {};
    const comments = {};
    ((guide && guide.criteria) || []).forEach(c => {
      const s = prev.scores && Number.isFinite(Number(prev.scores[c.id])) ? Number(prev.scores[c.id]) : null;
      scores[c.id] = s;
      comments[c.id] = (prev.comments && prev.comments[c.id]) || '';
    });
    state = {
      uid, day, name: tr.name, a, guide,
      scores, comments,
      critical: new Set(Array.isArray(prev.criticalFails) ? prev.criticalFails : []),
      overall: prev.overall != null ? prev.overall : (a.feedback && !prev.criteria ? a.feedback : ''),
      fileIndex: 0, fileUrls: {}, busy: false
    };
    render();
    loadFile(0);
  }

  function close() {
    const modal = document.getElementById('marking-modal');
    if (modal) modal.classList.add('hidden');
    document.body.style.overflow = '';
    state = null;
  }

  // ---------------------------------------------------------------------------
  // Left: the submission
  // ---------------------------------------------------------------------------
  function fileKind(name) {
    const ext = String(name || '').split('.').pop().toLowerCase();
    if (ext === 'pdf') return 'pdf';
    if (['png', 'jpg', 'jpeg', 'gif', 'webp'].includes(ext)) return 'image';
    return 'other';
  }

  async function loadFile(index) {
    if (!state) return;
    const files = state.a.files || [];
    state.fileIndex = index;
    renderFiles();
    const f = files[index];
    if (!f || state.fileUrls[f.path]) return;
    try {
      state.fileUrls[f.path] = await TMDCloud.fileUrl(f.path);
    } catch (err) {
      state.fileUrls[f.path] = { error: err.message };
    }
    if (state && state.fileIndex === index) renderFiles();
  }

  function filesHtml() {
    const files = state.a.files || [];
    if (!files.length) return '<p class="text-sm text-slate-500">No files attached.</p>';
    const f = files[state.fileIndex] || files[0];
    const url = state.fileUrls[f.path];
    const tabs = files.length > 1 ? `<div class="flex flex-wrap gap-1.5 mb-2">${files.map((x, i) => `
      <button type="button" onclick="TMDMarking.loadFile(${i})" class="px-2.5 py-1 rounded-md text-xs font-bold border ${i === state.fileIndex ? 'bg-slate-900 text-amber-300 border-slate-900' : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'}">📎 ${esc(x.name)}</button>`).join('')}</div>` : '';
    let view;
    if (!url) view = '<p class="text-sm text-slate-500 p-4">Opening the file…</p>';
    else if (url.error) view = `<p class="text-sm text-rose-700 p-4">Could not open ${esc(f.name)}: ${esc(url.error)}</p>`;
    else if (fileKind(f.name) === 'pdf') view = `<iframe src="${esc(url)}" title="${esc(f.name)}" class="w-full h-full min-h-[45vh] lg:min-h-[60vh] border-0 bg-white rounded-lg"></iframe>`;
    else if (fileKind(f.name) === 'image') view = `<img src="${esc(url)}" alt="${esc(f.name)}" class="max-w-full rounded-lg border border-slate-200">`;
    else view = `<div class="p-4 rounded-lg bg-white border border-slate-200 text-sm"><p class="text-slate-700">${esc(f.name)} can't be previewed in the browser.</p>
        <a href="${esc(url)}" target="_blank" rel="noopener" class="inline-block mt-2 px-3 py-1.5 rounded-lg bg-slate-900 text-amber-400 font-bold">⬇ Download to open</a></div>`;
    return `${tabs}<div class="flex-1 flex flex-col">${view}</div>
      ${url && !url.error ? `<a href="${esc(url)}" target="_blank" rel="noopener" class="mt-1 text-xs text-teal-700 underline self-start">Open ${esc(f.name)} in a new tab</a>` : ''}`;
  }

  function renderFiles() {
    const el = document.getElementById('marking-files');
    if (el && state) el.innerHTML = filesHtml();
  }

  // ---------------------------------------------------------------------------
  // Right: the guide
  // ---------------------------------------------------------------------------
  function total() {
    if (!state || !state.guide) return 0;
    return state.guide.criteria.reduce((sum, c) => sum + (Number(state.scores[c.id]) || 0), 0);
  }

  function maxTotal() {
    return state && state.guide ? state.guide.criteria.reduce((s, c) => s + (Number(c.points) || 0), 0) : 100;
  }

  function allScored() {
    return !!state.guide && state.guide.criteria.every(c => state.scores[c.id] != null && state.scores[c.id] !== '');
  }

  function suggestion() {
    if (!state.guide) return null;
    if (state.critical.size) return 'rework';
    return total() >= (Number(state.guide.passMark) || 70) ? 'approved' : 'rework';
  }

  function criterionHtml(c) {
    const s = state.scores[c.id];
    const half = Math.round((Number(c.points) || 0) / 2);
    return `
      <li class="py-3">
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0">
            <div class="font-bold text-slate-900 text-sm">${esc(c.label)} <span class="text-slate-500 font-semibold">/ ${esc(c.points)}</span></div>
            <div class="text-xs text-slate-600 mt-0.5">${esc(c.lookFor)}</div>
          </div>
          <div class="flex items-center gap-1 shrink-0">
            <button type="button" onclick="TMDMarking.setScore('${esc(c.id)}', 0)" class="w-8 h-8 rounded-md border border-slate-300 text-xs font-bold hover:bg-slate-100" title="None">0</button>
            <button type="button" onclick="TMDMarking.setScore('${esc(c.id)}', ${half})" class="w-8 h-8 rounded-md border border-slate-300 text-xs font-bold hover:bg-slate-100" title="Half">½</button>
            <button type="button" onclick="TMDMarking.setScore('${esc(c.id)}', ${Number(c.points) || 0})" class="w-9 h-8 rounded-md border border-slate-300 text-xs font-bold hover:bg-slate-100" title="Full marks">Full</button>
            <input type="number" id="mk-score-${esc(c.id)}" min="0" max="${esc(c.points)}" step="1" value="${s == null ? '' : esc(s)}"
              oninput="TMDMarking.typeScore('${esc(c.id)}', this)" aria-label="Score for ${esc(c.label)}"
              class="w-16 h-8 px-2 text-sm font-bold text-right border border-slate-300 rounded-md">
          </div>
        </div>
        <input type="text" id="mk-comment-${esc(c.id)}" value="${esc(state.comments[c.id] || '')}" maxlength="400"
          oninput="TMDMarking.typeComment('${esc(c.id)}', this)" placeholder="Comment for the trainee (optional)"
          class="mt-2 w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md">
      </li>`;
  }

  function guideHtml() {
    const g = state.guide;
    if (!g || !Array.isArray(g.criteria) || !g.criteria.length) {
      return `
        <div class="p-4 rounded-lg bg-amber-50 border border-amber-300 text-sm text-amber-900">
          No marking guide loaded for Day ${state.day} — import it in Settings (Tab 10 → Course content → Import content files, pick marking.json).
        </div>
        ${feedbackHtml([])}`;
    }
    return `
      <ol class="divide-y divide-slate-100">${g.criteria.map(criterionHtml).join('')}</ol>
      ${(g.criticalFails || []).length ? `
        <div class="mt-3 p-3 rounded-lg bg-rose-50 border border-rose-200">
          <div class="text-xs font-extrabold uppercase tracking-wider text-rose-800">Critical errors — any one means rework</div>
          ${(g.criticalFails || []).map((t, i) => `
            <label class="flex items-start gap-2 mt-1.5 text-sm text-rose-900">
              <input type="checkbox" class="mt-0.5 accent-rose-600" data-crit="${i}" ${state.critical.has(t) ? 'checked' : ''} onchange="TMDMarking.toggleCritical(${i}, this.checked)">
              <span>${esc(t)}</span>
            </label>`).join('')}
        </div>` : ''}
      ${g.modelAnswer ? `
        <details class="mt-3 rounded-lg border border-slate-200">
          <summary class="cursor-pointer px-3 py-2 font-bold text-sm text-slate-900">📘 Model answer (trainer only)</summary>
          <div class="px-3 pb-3 text-sm text-slate-800 whitespace-pre-line leading-relaxed">${esc(g.modelAnswer)}</div>
        </details>` : ''}
      ${(g.checks || []).length ? `
        <details class="mt-2 rounded-lg border border-slate-200">
          <summary class="cursor-pointer px-3 py-2 font-bold text-sm text-slate-900">🔎 Points to check against the standard</summary>
          <ul class="px-5 pb-3 text-xs text-slate-700 list-disc space-y-1">${g.checks.map(c => `<li>${esc(c)}</li>`).join('')}</ul>
        </details>` : ''}
      ${feedbackHtml(g.commentBank || [])}`;
  }

  function feedbackHtml(bank) {
    return `
      <div class="mt-4">
        <label for="mk-overall" class="block text-sm font-bold text-slate-900">Overall feedback to ${esc(state.name)}</label>
        ${bank.length ? `<div class="flex flex-wrap gap-1.5 mt-1.5">${bank.map((t, i) => `
          <button type="button" onclick="TMDMarking.insertComment(${i})" title="${esc(t)}" class="max-w-full truncate px-2 py-1 rounded-full bg-slate-100 hover:bg-amber-100 border border-slate-300 text-xs text-slate-700">+ ${esc(t.length > 70 ? t.slice(0, 68) + '…' : t)}</button>`).join('')}</div>` : ''}
        <textarea id="mk-overall" rows="4" maxlength="3000" oninput="TMDMarking.typeOverall(this)" placeholder="What's good, what to fix"
          class="mt-2 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg">${esc(state.overall || '')}</textarea>
        ${state.guide ? `<button type="button" onclick="TMDMarking.saveToBank()" class="mt-1 text-xs font-bold text-teal-700 underline">Save this feedback to the Day ${state.day} comment bank</button>` : ''}
      </div>`;
  }

  function footerHtml() {
    const g = state.guide;
    const t = total();
    const pass = g ? Number(g.passMark) || 70 : null;
    const sug = suggestion();
    return `
      <div class="flex flex-wrap items-center gap-3 text-sm">
        ${g ? `<span id="mk-total" class="px-3 py-1.5 rounded-lg font-extrabold ${sug === 'approved' ? 'bg-emerald-100 text-emerald-900' : 'bg-rose-100 text-rose-800'}">${t} / ${maxTotal()}</span>
          <span id="mk-suggest" class="text-slate-600">Pass mark ${pass}. ${state.critical.size ? 'Critical error ticked — ' : ''}Suggested: <strong>${sug === 'approved' ? 'Approve' : 'Needs rework'}</strong>${allScored() ? '' : ' (not every criterion scored yet)'}</span>` : ''}
      </div>
      <div class="flex flex-wrap gap-2">
        <button type="button" onclick="TMDMarking.close()" class="px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 font-bold text-sm">Cancel</button>
        <button type="button" id="mk-rework" onclick="TMDMarking.save('rework')" ${state.busy ? 'disabled' : ''} class="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white font-bold text-sm">↩ Needs rework</button>
        <button type="button" id="mk-approve" onclick="TMDMarking.save('approved')" ${state.busy || state.critical.size ? 'disabled' : ''} class="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-bold text-sm" ${state.critical.size ? 'title="A critical error is ticked"' : ''}>✅ Approve</button>
      </div>`;
  }

  function render() {
    if (!state) return;
    const a = state.a;
    const statusLabel = { submitted: 'Waiting for review', approved: 'Approved', rework: 'Sent back for rework' }[a.status] || 'Submitted';
    document.getElementById('marking-body').innerHTML = `
      <div class="px-4 sm:px-5 py-3 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-900 text-white">
        <div class="min-w-0">
          <div class="text-xs font-extrabold uppercase tracking-wider text-amber-400">Marking · Day ${state.day} · ${esc(statusLabel)}</div>
          <h3 class="text-lg font-extrabold truncate">${esc(state.name)}</h3>
        </div>
        <button type="button" onclick="TMDMarking.close()" class="text-slate-300 hover:text-white text-xl px-2" aria-label="Close">✕</button>
      </div>
      <div class="flex-1 grid grid-cols-1 lg:grid-cols-2 min-h-0 overflow-y-auto lg:overflow-hidden">
        <section class="p-4 sm:p-5 bg-slate-50 lg:overflow-y-auto flex flex-col gap-3 border-b lg:border-b-0 lg:border-r border-slate-200" aria-label="Submission">
          <div>
            <div class="text-xs font-extrabold uppercase tracking-wider text-slate-500">Written answer</div>
            ${a.text ? `<div class="mt-1 p-3 rounded-lg bg-white border border-slate-200 text-sm text-slate-800 whitespace-pre-line">${esc(a.text)}</div>` : '<p class="text-sm text-slate-500 mt-1">No written answer.</p>'}
          </div>
          <div class="flex-1 flex flex-col min-h-[40vh]">
            <div class="text-xs font-extrabold uppercase tracking-wider text-slate-500 mb-1">Files</div>
            <div id="marking-files" class="flex-1 flex flex-col"></div>
          </div>
        </section>
        <section class="p-4 sm:p-5 lg:overflow-y-auto" aria-label="Marking guide" id="marking-guide">${guideHtml()}</section>
      </div>
      <div id="marking-footer" class="px-4 sm:px-5 py-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-white">${footerHtml()}</div>`;
    renderFiles();
  }

  function renderFooter() {
    const el = document.getElementById('marking-footer');
    if (el && state) el.innerHTML = footerHtml();
  }

  // ---------------------------------------------------------------------------
  // Inputs
  // ---------------------------------------------------------------------------
  function criterion(id) {
    return state && state.guide ? state.guide.criteria.find(c => c.id === id) : null;
  }

  function clampScore(id, value) {
    const c = criterion(id);
    if (!c) return null;
    if (value === '' || value == null || Number.isNaN(Number(value))) return null;
    return Math.min(Math.max(Math.round(Number(value)), 0), Number(c.points) || 0);
  }

  function setScore(id, value) {
    if (!state) return;
    state.scores[id] = clampScore(id, value);
    const input = document.getElementById('mk-score-' + id);
    if (input) input.value = state.scores[id] == null ? '' : state.scores[id];
    renderFooter();
  }

  function typeScore(id, input) {
    if (!state) return;
    state.scores[id] = clampScore(id, input.value);
    if (state.scores[id] != null && String(state.scores[id]) !== input.value) input.value = state.scores[id];
    renderFooter();
  }

  function typeComment(id, input) { if (state) state.comments[id] = input.value; }
  function typeOverall(input) { if (state) state.overall = input.value; }

  function toggleCritical(index, on) {
    if (!state || !state.guide) return;
    const text = (state.guide.criticalFails || [])[index];
    if (text == null) return;
    if (on) state.critical.add(text); else state.critical.delete(text);
    renderFooter();
  }

  function insertComment(index) {
    if (!state || !state.guide) return;
    const text = (state.guide.commentBank || [])[index];
    if (!text) return;
    const box = document.getElementById('mk-overall');
    const current = box ? box.value : state.overall;
    state.overall = current ? `${current.replace(/\s+$/, '')}\n${text}` : text;
    if (box) { box.value = state.overall; box.focus(); }
  }

  async function saveToBank() {
    if (!state || !state.guide) return;
    const text = (document.getElementById('mk-overall') || {}).value || '';
    if (!text.trim()) { showToast('⚠️ Write the feedback first.'); return; }
    try {
      await TMDCloud.addToCommentBank(state.day, text.trim());
      state.guide.commentBank = Array.from(new Set([...(state.guide.commentBank || []), text.trim()]));
      guides[state.day] = state.guide;
      const guideEl = document.getElementById('marking-guide');
      const scroll = guideEl ? guideEl.scrollTop : 0;
      if (guideEl) { guideEl.innerHTML = guideHtml(); guideEl.scrollTop = scroll; }
      showToast('💬 Saved to the comment bank');
    } catch (err) {
      showToast(`⚠️ ${err.message}`);
    }
  }

  // ---------------------------------------------------------------------------
  // Save
  // ---------------------------------------------------------------------------
  function composeFeedback(status) {
    const lines = [];
    const g = state.guide;
    if (g) lines.push(`Score: ${total()}/${maxTotal()} (pass mark ${Number(g.passMark) || 70}) — ${status === 'approved' ? 'approved' : 'needs rework'}.`);
    if (state.overall.trim()) lines.push(state.overall.trim());
    if (g) {
      g.criteria.forEach(c => {
        const note = (state.comments[c.id] || '').trim();
        if (note) lines.push(`• ${c.label} (${Number(state.scores[c.id]) || 0}/${c.points}): ${note}`);
      });
      if (state.critical.size) lines.push(`Critical: ${Array.from(state.critical).join('; ')}`);
    }
    return lines.join('\n');
  }

  async function save(status) {
    if (!state || state.busy) return;
    const g = state.guide;
    if (status === 'approved' && state.critical.size) { showToast('⚠️ A critical error is ticked, so this needs rework.'); return; }
    const hasComment = state.overall.trim() || (g && g.criteria.some(c => (state.comments[c.id] || '').trim()));
    if (status === 'rework' && !hasComment && !state.critical.size) { showToast('⚠️ Add feedback so the trainee knows what to fix.'); return; }
    if (g && !allScored() && !confirm('Not every criterion has a score. Unscored criteria count as 0. Save anyway?')) return;

    const feedback = composeFeedback(status);
    const assignment = { status, feedback, reviewedAt: TMDCloud.NOW, reviewedBy: currentSession.email };
    if (g) {
      const scores = {};
      const comments = {};
      g.criteria.forEach(c => { scores[c.id] = Number(state.scores[c.id]) || 0; comments[c.id] = (state.comments[c.id] || '').trim(); });
      assignment.marking = {
        criteria: g.criteria.map(c => ({ id: c.id, label: c.label, points: Number(c.points) || 0 })),
        scores, comments,
        criticalFails: Array.from(state.critical),
        overall: state.overall.trim(),
        total: total(),
        max: maxTotal(),
        passMark: Number(g.passMark) || 70,
        markedBy: currentSession.email,
        markedAt: TMDCloud.NOW
      };
    }
    state.busy = true;
    renderFooter();
    const { uid, day } = state;
    try {
      await TMDCloud.updateDay(uid, day, { assignment });
      await TMDCloud.logActivity(uid, 'trainer', `Day ${day} assignment ${status === 'approved' ? 'approved' : 'sent back for rework'}${g ? ` (${total()}/${maxTotal()})` : ''}`);
      showToast(status === 'approved' ? `✅ Day ${day} assignment approved` : `↩ Day ${day} sent back for rework`);
      close();
    } catch (err) {
      if (state) { state.busy = false; renderFooter(); }
      showToast(`⚠️ ${err.message}`);
    }
  }

  // ---------------------------------------------------------------------------
  // Trainee view: the score and breakdown (never the look-for notes or model answer)
  // ---------------------------------------------------------------------------
  function currentMarking(a) {
    const m = a && a.marking;
    if (!m || !Array.isArray(m.criteria) || !(a.status === 'approved' || a.status === 'rework')) return null;
    // A resubmission after marking is waiting for a fresh review
    if (a.submittedAt && m.markedAt && String(m.markedAt) < String(a.submittedAt)) return null;
    return m;
  }

  function breakdownHtml(a, compact) {
    const m = currentMarking(a);
    if (!m) return '';
    const passed = Number(m.total) >= Number(m.passMark);
    return `
      <div class="mt-2 rounded-lg border ${passed ? 'border-emerald-200' : 'border-rose-200'} bg-white text-sm">
        <div class="px-3 py-2 flex items-center justify-between gap-2 border-b border-slate-100">
          <span class="font-extrabold text-slate-900">Marked ${esc(m.total)} / ${esc(m.max || 100)}</span>
          <span class="text-xs text-slate-500">Pass mark ${esc(m.passMark)}</span>
        </div>
        <ul class="divide-y divide-slate-100">
          ${m.criteria.map(c => {
            const note = (m.comments || {})[c.id];
            return `<li class="px-3 py-1.5">
              <div class="flex items-center justify-between gap-2"><span class="text-slate-800">${esc(c.label)}</span><span class="font-bold text-slate-900 shrink-0">${esc((m.scores || {})[c.id] ?? 0)}/${esc(c.points)}</span></div>
              ${note && !compact ? `<div class="text-xs text-slate-600">${esc(note)}</div>` : ''}
            </li>`;
          }).join('')}
        </ul>
        ${(m.criticalFails || []).length ? `<div class="px-3 py-2 text-xs text-rose-800 border-t border-slate-100"><strong>Must fix:</strong> ${esc(m.criticalFails.join('; '))}</div>` : ''}
        ${m.overall && !compact ? `<div class="px-3 py-2 text-xs text-slate-700 border-t border-slate-100 whitespace-pre-line"><strong>Overall:</strong> ${esc(m.overall)}</div>` : ''}
      </div>`;
  }

  // Button used on the Today page and day cards
  function buttonHtml(uid, day, a) {
    if (!a || !a.submittedAt) return '';
    const reviewed = a.status === 'approved' || a.status === 'rework';
    return `<button type="button" onclick="TMDMarking.open('${esc(uid)}', ${Number(day)})" class="px-2.5 py-1 rounded-md bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs">📝 ${reviewed ? 'View / re-mark' : 'Mark with guide'}</button>`;
  }

  window.TMDMarking = {
    open, close, loadFile, setScore, typeScore, typeComment, typeOverall, toggleCritical,
    insertComment, saveToBank, save, breakdownHtml, currentMarking, buttonHtml, guideFor
  };
})();
