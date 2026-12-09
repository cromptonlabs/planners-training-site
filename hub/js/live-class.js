// Live class mode and quick polls.
// config/live = { active, day, part, slide, by, pollId, startedAt }  (trainers write, the cohort reads)
// polls/{id} = { day, q, options, open, reveal, correct?, exp? }  — the answer is only written on reveal
// polls/{id}/answers/{uid} = { choice, at }  — one per trainee
(function () {
  'use strict';

  const esc = t => (typeof escapeHtml === 'function' ? escapeHtml(t) : String(t == null ? '' : t));
  const trainer = () => typeof isTrainerLoggedIn === 'function' && isTrainerLoggedIn();
  const signedIn = () => typeof currentSession !== 'undefined' && !!currentSession;

  let live = null;          // config/live
  let poll = null;          // polls/{live.pollId}
  let answers = [];         // trainer: all answers; trainee: own answer only
  let myAnswer = null;
  let following = false;
  let stops = [];
  let pollStops = [];
  let watching = null;
  let lastSent = '';

  function rerender() { if (window.TMDToday) TMDToday.render(); }

  // ---------------------------------------------------------------------------
  // Watching
  // ---------------------------------------------------------------------------
  function sync() {
    const key = signedIn() ? currentSession.userId + ':' + currentSession.role : null;
    if (key === watching) return;
    stops.forEach(s => s()); stops = [];
    pollStops.forEach(s => s()); pollStops = [];
    live = null; poll = null; answers = []; myAnswer = null; following = false;
    watching = key;
    if (!key || !window.TMDCloud || !TMDCloud.watchDoc) return;
    stops.push(TMDCloud.watchDoc('config/live', data => {
      const prevPoll = live && live.pollId;
      live = data;
      if ((live && live.pollId) !== prevPoll) watchPoll(live && live.pollId);
      if (following && live && live.active) followSlide();
      if (following && (!live || !live.active)) following = false;
      rerender();
    }));
  }

  function watchPoll(id) {
    pollStops.forEach(s => s()); pollStops = [];
    poll = null; answers = []; myAnswer = null;
    if (!id) return;
    pollStops.push(TMDCloud.watchDoc(`polls/${id}`, data => { poll = data ? { id, ...data } : null; rerender(); }));
    if (trainer()) {
      pollStops.push(TMDCloud.watchQuery(`polls/${id}/answers`, list => { answers = list; rerender(); }));
    } else {
      pollStops.push(TMDCloud.watchDoc(`polls/${id}/answers/${currentSession.userId}`, data => { myAnswer = data; rerender(); }));
    }
  }

  // ---------------------------------------------------------------------------
  // Trainer: broadcast the slide being presented
  // ---------------------------------------------------------------------------
  function broadcast() {
    if (!trainer() || !live || !live.active || live.by !== currentSession.email) return;
    const key = `${currentSlidePart}:${currentSlideNum}`;
    if (key === lastSent) return;
    lastSent = key;
    TMDCloud.setDocMerge('config/live', { part: currentSlidePart, slide: currentSlideNum, updatedAt: TMDCloud.NOW }).catch(() => {});
  }

  const originalGoTo = window.goToSlide;
  window.goToSlide = function () {
    const result = originalGoTo.apply(this, arguments);
    broadcast();
    return result;
  };

  async function goLive(day) {
    try {
      lastSent = '';
      await TMDCloud.setDocMerge('config/live', {
        active: true, day, by: currentSession.email, byName: currentSession.name || '',
        part: currentSlidePart, slide: currentSlideNum, startedAt: TMDCloud.NOW, pollId: null
      });
      showToast('🔴 Live: trainees can follow your slides');
      const plan = typeof DAY_SLIDE_PRESETS !== 'undefined' ? (DAY_SLIDE_PRESETS.find(p => p.day === day) || {}).plans : null;
      if (plan && plan[0]) openSlidePlayer(plan[0].part, plan[0].start, day);
      setTimeout(broadcast, 300);
    } catch (err) { showToast(`⚠️ ${err.message}`); }
  }

  async function endLive() {
    try {
      if (poll && poll.open) await TMDCloud.setDocMerge(`polls/${poll.id}`, { open: false });
      await TMDCloud.setDocMerge('config/live', { active: false, pollId: null });
    } catch (err) { showToast(`⚠️ ${err.message}`); }
  }

  // ---------------------------------------------------------------------------
  // Trainee: follow along
  // ---------------------------------------------------------------------------
  function followSlide() {
    if (!live || !live.part) return;
    const modal = document.getElementById('slide-player-modal');
    const isOpen = modal && !modal.classList.contains('hidden');
    if (!isOpen || currentSlidePart !== live.part) openSlidePlayer(live.part, live.slide || 1, live.day);
    else if (currentSlideNum !== live.slide) goToSlide(live.slide);
  }

  function follow(on) {
    following = on;
    if (on) followSlide();
    rerender();
  }

  // ---------------------------------------------------------------------------
  // Polls
  // ---------------------------------------------------------------------------
  async function openPollPicker(day) {
    let bank = [];
    try { const b = await TMDCloud.getQuizBank(day); bank = (b && b.questions) || []; } catch (e) { /* custom only */ }
    let m = document.getElementById('poll-modal');
    if (!m) {
      m = document.createElement('div');
      m.id = 'poll-modal';
      m.className = 'fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4 no-print';
      m.addEventListener('click', e => { if (e.target === m) m.remove(); });
      document.body.appendChild(m);
    }
    m.innerHTML = `
      <div class="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
        <div class="px-5 py-4 border-b border-slate-200 flex justify-between items-center">
          <h3 class="text-lg font-extrabold">📊 Quick poll — Day ${day}</h3>
          <button type="button" onclick="document.getElementById('poll-modal').remove()" class="text-xl px-2" aria-label="Close">✕</button>
        </div>
        <div class="p-5 overflow-y-auto space-y-4 text-sm">
          <div class="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
            <div class="font-bold">Your own question</div>
            <input id="poll-q" placeholder="Question" class="w-full px-3 py-2 border border-slate-300 rounded-lg">
            ${[0, 1, 2, 3].map(i => `<div class="flex items-center gap-2"><input type="radio" name="poll-correct" value="${i}" ${i === 0 ? 'checked' : ''} title="Correct answer"><input id="poll-o${i}" placeholder="Option ${'ABCD'[i]}${i > 1 ? ' (optional)' : ''}" class="flex-1 px-3 py-1.5 border border-slate-300 rounded-lg"></div>`).join('')}
            <p class="text-xs text-slate-500">Tick the correct option (it stays hidden until you reveal it).</p>
            <button type="button" onclick="TMDLive.startCustom(${day})" class="px-3 py-2 rounded-lg bg-slate-900 text-amber-400 font-bold">Start this poll</button>
          </div>
          ${bank.length ? `<div class="font-bold">Or pick from the Day ${day} quiz bank</div>
          <ul class="divide-y divide-slate-100">${bank.map((q, i) => `
            <li class="py-2 flex items-start justify-between gap-3">
              <span>${esc(q.q)}</span>
              <button type="button" onclick="TMDLive.startFromBank(${day}, ${i})" class="shrink-0 px-2.5 py-1 rounded-md bg-teal-700 hover:bg-teal-800 text-white font-bold text-xs">Ask</button>
            </li>`).join('')}</ul>` : ''}
        </div>
      </div>`;
    m.dataset.bank = JSON.stringify(bank);
  }

  async function startPoll(day, q, options, correct, exp) {
    const id = `p${Date.now()}`;
    try {
      if (poll && poll.open) await TMDCloud.setDocMerge(`polls/${poll.id}`, { open: false });
      await TMDCloud.setDocMerge(`polls/${id}`, { day, q, options, open: true, reveal: false, createdAt: TMDCloud.NOW, by: currentSession.email });
      // The answer goes in the trainer-only settings until the trainer reveals it
      pendingAnswers[id] = { correct, exp: exp || '' };
      await TMDCloud.savePrivateConfig({ pollKeys: { [id]: { correct, exp: exp || '' } } });
      await TMDCloud.setDocMerge('config/live', { pollId: id, day });
      const m = document.getElementById('poll-modal');
      if (m) m.remove();
    } catch (err) { showToast(`⚠️ ${err.message}`); }
  }
  const pendingAnswers = {};

  function startFromBank(day, i) {
    const m = document.getElementById('poll-modal');
    const bank = m ? JSON.parse(m.dataset.bank || '[]') : [];
    const q = bank[i];
    if (q) startPoll(day, q.q, q.options, q.correct, q.exp);
  }

  function startCustom(day) {
    const q = (document.getElementById('poll-q') || {}).value || '';
    const options = [0, 1, 2, 3].map(i => ((document.getElementById('poll-o' + i) || {}).value || '').trim()).filter(Boolean);
    const sel = document.querySelector('input[name="poll-correct"]:checked');
    const correct = sel ? Number(sel.value) : 0;
    if (!q.trim() || options.length < 2) { showToast('⚠️ Add a question and at least two options.'); return; }
    if (correct >= options.length) { showToast('⚠️ Tick an option that has text.'); return; }
    startPoll(day, q.trim(), options, correct, '');
  }

  async function reveal() {
    if (!poll) return;
    const stored = (typeof privateConfig === 'object' && privateConfig.pollKeys) || {};
    const key = pendingAnswers[poll.id] || stored[poll.id];
    if (!key) { showToast('⚠️ No answer was saved for this poll.'); return; }
    try { await TMDCloud.setDocMerge(`polls/${poll.id}`, { reveal: true, open: false, correct: key.correct, exp: key.exp }); }
    catch (err) { showToast(`⚠️ ${err.message}`); }
  }

  async function endPoll() {
    if (!poll) return;
    try {
      await TMDCloud.setDocMerge(`polls/${poll.id}`, { open: false });
      await TMDCloud.setDocMerge('config/live', { pollId: null });
    } catch (err) { showToast(`⚠️ ${err.message}`); }
  }

  async function answer(i) {
    if (!poll || !poll.open) return;
    try { await TMDCloud.setDocMerge(`polls/${poll.id}/answers/${currentSession.userId}`, { choice: i, at: TMDCloud.NOW }); }
    catch (err) { showToast(`⚠️ ${err.message}`); }
  }

  // ---------------------------------------------------------------------------
  // Panels
  // ---------------------------------------------------------------------------
  function headerHtml(day) {
    if (!trainer()) return '';
    const on = live && live.active;
    const mine = on && live.by === currentSession.email;
    return `<div class="flex flex-wrap gap-2 mt-2 no-print">
      ${on
        ? `<span class="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white font-extrabold text-sm animate-pulse">🔴 LIVE · Day ${live.day}</span>
           ${mine ? `<button type="button" onclick="TMDLive.endLive()" class="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 font-bold text-sm">⏹ End live</button>` : `<span class="text-sm text-slate-300 self-center">run by ${esc(live.byName || live.by)}</span>`}`
        : `<button type="button" onclick="TMDLive.goLive(${day})" class="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-sm">🔴 Go live (trainees follow your slides)</button>`}
      <button type="button" onclick="TMDLive.openPollPicker(${day})" class="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 font-bold text-sm">📊 Quick poll</button>
    </div>`;
  }

  function pollBars(p, list) {
    const counts = p.options.map((_, i) => list.filter(a => a.choice === i).length);
    const total = counts.reduce((a, b) => a + b, 0) || 1;
    return p.options.map((o, i) => {
      const pct = Math.round(counts[i] * 100 / total);
      const right = p.reveal && p.correct === i;
      return `<div class="space-y-0.5">
        <div class="flex justify-between text-sm"><span class="${right ? 'font-extrabold text-emerald-800' : ''}">${'ABCDEF'[i]}. ${esc(o)} ${right ? '✓' : ''}</span><span class="font-bold">${counts[i]}</span></div>
        <div class="h-2.5 rounded-full bg-slate-100 overflow-hidden"><div class="h-full ${right ? 'bg-emerald-500' : 'bg-amber-500'}" style="width:${pct}%"></div></div>
      </div>`;
    }).join('');
  }

  function mainHtml() {
    if (!live) return '';
    // Trainer: poll results
    if (trainer()) {
      if (!poll) return '';
      const total = (hubState.cohortRecords || []).filter(t => !t.archived).length;
      return `
        <div class="bg-white rounded-xl border-2 border-indigo-300 shadow-sm p-5 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="text-xs font-extrabold uppercase tracking-wider text-indigo-700">Quick poll · ${answers.length}/${total} answered${poll.open ? ' · open' : ' · closed'}</div>
            <div class="flex gap-2">
              ${!poll.reveal ? `<button type="button" onclick="TMDLive.reveal()" class="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs">Reveal answer</button>` : ''}
              <button type="button" onclick="TMDLive.endPoll()" class="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 font-bold text-xs">Close poll</button>
            </div>
          </div>
          <div class="font-extrabold text-slate-900">${esc(poll.q)}</div>
          ${pollBars(poll, answers)}
          ${poll.reveal && poll.exp ? `<p class="text-sm text-slate-600">${esc(poll.exp)}</p>` : ''}
        </div>`;
    }
    // Trainee: live banner and poll
    const parts = [];
    if (live.active) {
      parts.push(`
        <div class="rounded-xl bg-rose-600 text-white p-4 flex flex-wrap items-center justify-between gap-3 shadow-sm">
          <div><div class="font-extrabold">🔴 Class is live — Day ${esc(live.day)}</div><div class="text-sm text-rose-100">Follow along and the slides move with your trainer.</div></div>
          ${following
            ? `<button type="button" onclick="TMDLive.follow(false)" class="px-3 py-2 rounded-lg bg-white/20 hover:bg-white/30 font-bold text-sm">Stop following</button>`
            : `<button type="button" onclick="TMDLive.follow(true)" class="px-3 py-2 rounded-lg bg-white text-rose-700 font-extrabold text-sm">▶ Follow the slides</button>`}
        </div>`);
    }
    if (poll) {
      const mine = myAnswer ? myAnswer.choice : null;
      parts.push(`
        <div class="bg-white rounded-xl border-2 border-indigo-300 shadow-sm p-5 space-y-3">
          <div class="text-xs font-extrabold uppercase tracking-wider text-indigo-700">Quick poll${poll.open ? '' : ' · closed'}</div>
          <div class="font-extrabold text-slate-900">${esc(poll.q)}</div>
          <div class="grid gap-2">${poll.options.map((o, i) => {
            const chosen = mine === i;
            const right = poll.reveal && poll.correct === i;
            const wrong = poll.reveal && chosen && !right;
            return `<button type="button" ${poll.open ? `onclick="TMDLive.answer(${i})"` : 'disabled'} class="text-left px-3 py-2.5 rounded-lg border-2 ${right ? 'border-emerald-500 bg-emerald-50' : wrong ? 'border-rose-400 bg-rose-50' : chosen ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200 hover:bg-slate-50'} text-sm font-semibold">${'ABCDEF'[i]}. ${esc(o)} ${chosen ? '← your answer' : ''} ${right ? '✓' : ''}</button>`;
          }).join('')}</div>
          ${poll.reveal ? `<p class="text-sm ${mine === poll.correct ? 'text-emerald-800' : 'text-slate-700'} font-semibold">${mine === poll.correct ? '✅ Correct!' : mine == null ? 'You did not answer.' : 'Not this time.'} ${esc(poll.exp || '')}</p>` : mine != null ? '<p class="text-xs text-slate-500">Answer saved. You can change it until the poll closes.</p>' : ''}
        </div>`);
    }
    return parts.join('');
  }

  const X = window.TMDTodayExtras = window.TMDTodayExtras || { header: [], main: [], sideTop: [], side: [] };
  X.header.push(headerHtml);
  X.main.push(mainHtml);

  const originalRender = window.renderCourseDays;
  window.renderCourseDays = function () {
    if (originalRender) originalRender.apply(this, arguments);
    sync();
  };

  window.TMDLive = { goLive, endLive, follow, openPollPicker, startFromBank, startCustom, reveal, endPoll, answer, sync, state: () => ({ live, poll, answers, myAnswer, following }) };
  sync();
})();
