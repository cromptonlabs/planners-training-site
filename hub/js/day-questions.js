// Day Q&A: trainees ask a question about the day; the trainer answers once for the whole class.
// questions/{id} = { day, uid, name, text, createdAt, answer?, answeredBy?, answeredAt? }
// Alerts go out from the alertOnQuestion Cloud Function.
(function () {
  'use strict';

  const esc = t => (typeof escapeHtml === 'function' ? escapeHtml(t) : String(t == null ? '' : t));
  const trainer = () => typeof isTrainerLoggedIn === 'function' && isTrainerLoggedIn();
  const signedIn = () => typeof currentSession !== 'undefined' && !!currentSession;

  let all = [];
  let stop = null;
  let watching = null;

  function sync() {
    const key = signedIn() ? currentSession.userId + ':' + currentSession.role : null;
    if (key === watching) return;
    if (stop) { stop(); stop = null; }
    all = [];
    watching = key;
    if (!key || !window.TMDCloud || !TMDCloud.watchQuery) return;
    stop = TMDCloud.watchQuery('questions', list => {
      all = list;
      if (window.TMDToday) TMDToday.render();
    }, { orderBy: ['createdAt', 'desc'], limit: 300 });
  }

  function when(ts) {
    const t = ts ? new Date(ts) : null;
    return t ? t.toLocaleString('en-AU', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : 'just now';
  }

  function panel(day) {
    const list = all.filter(q => q.day === day);
    const unanswered = list.filter(q => !q.answer).length;
    const isTrainer = trainer();
    const me = currentSession.userId;
    return `
      <div class="bg-white rounded-xl border border-slate-200 shadow-sm">
        <div class="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
          <h3 class="font-extrabold text-slate-900">💬 Questions — Day ${day}</h3>
          ${unanswered ? `<span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-xs font-extrabold">${unanswered} waiting</span>` : ''}
        </div>
        ${!isTrainer ? `
          <form class="px-4 pt-3 space-y-2" onsubmit="event.preventDefault(); TMDQuestions.ask(${day});">
            <textarea id="qa-text-${day}" rows="2" maxlength="1000" placeholder="Ask about today's content. The whole class sees the answer." class="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"></textarea>
            <button type="submit" class="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-amber-400 font-bold text-xs">Ask</button>
          </form>` : ''}
        <ul class="px-4 divide-y divide-slate-100">
          ${list.length ? list.map(q => `
            <li class="py-3 space-y-1.5">
              <div class="text-xs text-slate-500">${esc(q.name || 'Trainee')} · ${when(q.createdAt)}</div>
              <div class="text-sm text-slate-900 whitespace-pre-line">${esc(q.text)}</div>
              ${q.answer ? `<div class="text-sm p-2.5 rounded-lg bg-teal-50 border border-teal-200 whitespace-pre-line"><span class="font-bold text-teal-800">Trainer:</span> ${esc(q.answer)}</div>` : ''}
              ${isTrainer ? `
                <div class="space-y-1.5">
                  <textarea id="qa-ans-${q.id}" rows="2" placeholder="${q.answer ? 'Edit the answer' : 'Answer for the whole class'}" class="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-md">${esc(q.answer || '')}</textarea>
                  <div class="flex gap-1.5">
                    <button type="button" onclick="TMDQuestions.answer('${q.id}')" class="px-2.5 py-1 rounded-md bg-teal-700 hover:bg-teal-800 text-white font-bold text-xs">${q.answer ? 'Update answer' : 'Answer'}</button>
                    <button type="button" onclick="TMDQuestions.remove('${q.id}')" class="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 border border-slate-300 font-bold text-xs">Delete</button>
                  </div>
                </div>` : (q.uid === me && !q.answer ? `<button type="button" onclick="TMDQuestions.remove('${q.id}')" class="text-xs text-slate-500 underline">Delete my question</button>` : '')}
            </li>`).join('') : '<li class="py-3 text-sm text-slate-500">No questions yet.</li>'}
        </ul>
      </div>`;
  }

  async function ask(day) {
    const box = document.getElementById('qa-text-' + day);
    const text = box ? box.value.trim() : '';
    if (!text) { showToast('⚠️ Type your question first.'); return; }
    try {
      const tr = getActiveTrainee();
      await TMDCloud.addDocTo('questions', { day, uid: currentSession.userId, name: String((tr && tr.name) || currentSession.name || '').replace(/[<>]/g, '').slice(0, 80), text: text.slice(0, 1000), createdAt: TMDCloud.NOW });
      box.value = '';
      box.blur();
      if (window.TMDToday) TMDToday.render();
      showToast('💬 Question sent to your trainer');
    } catch (err) { showToast(`⚠️ ${err.message}`); }
  }

  async function answer(id) {
    const box = document.getElementById('qa-ans-' + id);
    const text = box ? box.value.trim() : '';
    if (!text) { showToast('⚠️ Type the answer first.'); return; }
    try {
      await TMDCloud.setDocMerge(`questions/${id}`, { answer: text.slice(0, 3000), answeredBy: currentSession.email, answeredAt: TMDCloud.NOW });
      box.blur();
      if (window.TMDToday) TMDToday.render();
      showToast('💬 Answer posted');
    } catch (err) { showToast(`⚠️ ${err.message}`); }
  }

  async function remove(id) {
    if (!confirm('Delete this question?')) return;
    try { await TMDCloud.deleteDocAt(`questions/${id}`); }
    catch (err) { showToast(`⚠️ ${err.message}`); }
  }

  const X = window.TMDTodayExtras = window.TMDTodayExtras || { header: [], main: [], sideTop: [], side: [] };
  X.side.push(day => panel(day));

  const originalRender = window.renderCourseDays;
  window.renderCourseDays = function () {
    if (originalRender) originalRender.apply(this, arguments);
    sync();
  };

  window.TMDQuestions = { ask, answer, remove, sync, all: () => all };
  sync();
})();
