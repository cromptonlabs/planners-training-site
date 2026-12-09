// Alerts bell in the top bar. Notices are written by Cloud Functions (alertOnDayChange, alertOnFinalExam)
// into notifications/{uid}/items; this shows them, counts the unread ones and opens the right day.
(function () {
  'use strict';

  let items = [];
  let stopWatch = null;
  let watchingUid = null;
  let open = false;

  const esc = t => (typeof escapeHtml === 'function' ? escapeHtml(t) : String(t == null ? '' : t));
  const ICON = { unlocked: '🔓', approved: '✅', rework: '↩', submitted: '📨', completed: '🎉', exam: '🎓' };

  function ensureBell() {
    if (document.getElementById('alerts-bell')) return;
    const signOut = document.querySelector('button[onclick="handleSignOut()"]');
    if (!signOut) return;
    const wrap = document.createElement('div');
    wrap.className = 'relative';
    wrap.innerHTML = `
      <button type="button" id="alerts-bell" onclick="TMDAlerts.toggle()" aria-label="Alerts" aria-expanded="false"
        class="relative px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-white text-[11px] font-extrabold">
        🔔<span id="alerts-count" class="hidden absolute -top-1.5 -right-1.5 min-w-[1.1rem] h-[1.1rem] px-1 rounded-full bg-rose-600 text-white text-[10px] leading-[1.1rem] text-center"></span>
      </button>
      <div id="alerts-panel" class="hidden absolute left-0 sm:left-auto sm:right-0 top-8 z-50 w-[22rem] max-w-[90vw] bg-white text-slate-900 rounded-xl shadow-2xl border border-slate-200 overflow-hidden"></div>`;
    signOut.before(wrap);
    document.addEventListener('click', e => {
      if (open && !wrap.contains(e.target)) toggle(false);
    });
  }

  function unread() { return items.filter(n => !n.read); }

  function timeAgo(ts) {
    const t = ts ? new Date(ts).getTime() : 0;
    if (!t) return '';
    const mins = Math.round((Date.now() - t) / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins} min ago`;
    const hrs = Math.round(mins / 60);
    if (hrs < 24) return `${hrs} h ago`;
    return new Date(t).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' });
  }

  function render() {
    ensureBell();
    const count = document.getElementById('alerts-count');
    const panel = document.getElementById('alerts-panel');
    if (!count || !panel) return;
    const n = unread().length;
    count.textContent = n > 9 ? '9+' : String(n);
    count.classList.toggle('hidden', n === 0);
    if (!open) return;
    panel.innerHTML = `
      <div class="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between">
        <span class="font-extrabold text-sm">Alerts</span>
        ${n ? '<button type="button" onclick="TMDAlerts.readAll()" class="text-xs font-bold text-teal-700 underline">Mark all read</button>' : ''}
      </div>
      <ul class="max-h-[60vh] overflow-y-auto divide-y divide-slate-100">
        ${items.length ? items.map(item => `
          <li class="flex items-start gap-2 px-4 py-3 ${item.read ? '' : 'bg-amber-50'}">
            <button type="button" onclick="TMDAlerts.go('${item.id}')" class="flex-1 text-left">
              <div class="text-sm font-bold">${ICON[item.type] || '•'} ${esc(item.title)}</div>
              <div class="text-xs text-slate-600 mt-0.5">${esc(item.body)}</div>
              <div class="text-[11px] text-slate-400 mt-1">${timeAgo(item.createdAt)}</div>
            </button>
            <button type="button" onclick="TMDAlerts.clear('${item.id}')" aria-label="Clear" class="text-slate-400 hover:text-slate-700 text-xs px-1">✕</button>
          </li>`).join('') : '<li class="px-4 py-6 text-sm text-slate-500 text-center">No alerts yet.</li>'}
      </ul>`;
  }

  function toggle(force) {
    open = typeof force === 'boolean' ? force : !open;
    const panel = document.getElementById('alerts-panel');
    const bell = document.getElementById('alerts-bell');
    if (panel) panel.classList.toggle('hidden', !open);
    if (bell) bell.setAttribute('aria-expanded', String(open));
    render();
  }

  function uid() { return currentSession && currentSession.userId; }

  async function go(id) {
    const item = items.find(n => n.id === id);
    if (!item) return;
    if (!item.read) TMDCloud.markNotificationRead(uid(), id).catch(() => {});
    toggle(false);
    if (item.traineeId && typeof isTrainerLoggedIn === 'function' && isTrainerLoggedIn() && typeof switchActiveTrainee === 'function'
        && hubState.trainees.some(t => t.id === item.traineeId)) {
      switchActiveTrainee(item.traineeId);
    }
    if (item.type === 'exam') { switchTab('tab-7'); return; }
    switchTab('tab-0');
    if (item.day && window.TMDToday) TMDToday.show(item.day);
  }

  function readAll() {
    unread().forEach(n => TMDCloud.markNotificationRead(uid(), n.id).catch(() => {}));
  }

  function clear(id) {
    TMDCloud.clearNotification(uid(), id).catch(err => showToast(`⚠️ ${err.message}`));
  }

  // Follow the signed-in person
  function sync() {
    ensureBell();
    const current = typeof currentSession !== 'undefined' && currentSession ? currentSession.userId : null;
    if (current === watchingUid) return;
    if (stopWatch) { stopWatch(); stopWatch = null; }
    items = [];
    watchingUid = current;
    if (current && window.TMDCloud && TMDCloud.watchNotifications) {
      let first = true;
      stopWatch = TMDCloud.watchNotifications(current, list => {
        const before = new Set(items.map(n => n.id));
        items = list;
        // Pop a toast for anything new that arrives while the page is open
        if (!first) list.filter(n => !n.read && !before.has(n.id)).slice(0, 2).forEach(n => showToast(`${ICON[n.type] || '🔔'} ${n.title}`));
        first = false;
        render();
      });
    }
    render();
  }

  const originalRender = window.renderCourseDays;
  window.renderCourseDays = function () {
    if (originalRender) originalRender.apply(this, arguments);
    sync();
  };

  window.TMDAlerts = { toggle, go, readAll, clear, sync };
  sync();
})();
