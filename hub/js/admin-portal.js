// Admin portal. Only the admin accounts (labs@ / admin@cromptonapps.com) can open it.
// Account changes go through the adminUpdateAccount function; training records
// already on screen come from the live cohort watch.
(function () {
  'use strict';

  const ADMIN_EMAILS = ['admin@cromptonapps.com'];
  let accounts = [];
  let selectedUid = null;
  let selectedDay = 1;
  let showRemoved = true;
  let loadError = '';
  let busy = false;
  let trainerEmails = [];      // added in the Admin tab (config/staff)
  let envTrainerEmails = [];   // listed in functions/.env
  let uploadedFiles = {};      // config/courseFiles: { path: size }
  const upload = { picked: null, running: false, done: 0, total: 0, bytesDone: 0, bytesTotal: 0, current: '', errors: [] };

  function ensureTab() {
    if (document.getElementById('tab-11')) return;
    const main = document.querySelector('main');
    if (!main) return;
    const section = document.createElement('section');
    section.id = 'tab-11';
    section.className = 'tab-section hidden space-y-6';
    section.innerHTML = `
      <div class="bg-slate-900 text-white rounded-xl p-6 shadow-md border-l-8 border-rose-500">
        <span class="text-xs font-bold uppercase tracking-widest text-rose-300">Admin</span>
        <h2 class="text-2xl font-extrabold mt-1">Users and training records</h2>
        <p class="text-sm text-slate-300 mt-2 max-w-3xl">Signed-in accounts, who has joined the cohort, and each person's days, quiz, assignment, and study time. Removing someone keeps their record and ends their access.</p>
      </div>
      <div id="admin-portal-root"></div>`;
    main.appendChild(section);
  }

  function recordFor(uid) {
    return (hubState.cohortRecords || []).find(t => t.id === uid) || null;
  }

  function selectedAccount() {
    return accounts.find(a => a.uid === selectedUid) || null;
  }

  function searchText() {
    return ((document.getElementById('admin-user-search') || {}).value || '').trim().toLowerCase();
  }

  function visibleAccounts() {
    const q = searchText();
    return accounts.filter(a => {
      if (!showRemoved && (a.archived || a.disabled)) return false;
      if (!q) return true;
      return [a.name, a.email, a.jobRole, a.role].join(' ').toLowerCase().includes(q);
    });
  }

  function roleLabel(account) {
    if (ADMIN_EMAILS.includes(String(account.email).toLowerCase())) return 'Admin';
    if (account.role === 'trainer') return 'Trainer';
    if (account.disabled) return 'Sign-in disabled';
    if (account.archived) return 'Removed';
    if (!account.joined) return 'Not joined';
    return 'Trainee';
  }

  function dayState(rec) {
    if (!rec || !rec.unlockedAt) return ['Locked', 'bg-slate-100 text-slate-500'];
    if (rec.assignment && rec.assignment.status === 'rework') return ['Rework', 'bg-rose-100 text-rose-800'];
    if (rec.completedAt) return ['Done', 'bg-emerald-100 text-emerald-900'];
    if (rec.assignment && rec.assignment.submittedAt) return ['Submitted', 'bg-amber-100 text-amber-900'];
    if (rec.quiz && rec.quiz.passedAt) return ['Quiz passed', 'bg-teal-50 text-teal-900 border border-teal-300'];
    return ['Open', 'bg-white text-slate-700 border border-amber-300'];
  }

  // -------------------------------------------------------------------------
  // Cohort readiness
  // -------------------------------------------------------------------------
  function manifest() {
    return Array.isArray(window.TMD_COURSE_FILES) ? window.TMD_COURSE_FILES : [];
  }

  function uploadedCount() {
    return manifest().filter(([path, size]) => uploadedFiles[path] === size).length;
  }

  function readinessItems() {
    const priv = typeof privateConfig === 'object' && privateConfig ? privateConfig : {};
    const cohort = typeof cohortConfig === 'object' && cohortConfig ? cohortConfig : {};
    const days = window.TMDCourse ? TMDCourse.courseDays() : {};
    const loaded = Object.keys(days).length;
    const reviewed = Object.values(days).filter(d => d.reviewed).length;
    const activeTrainers = accounts.filter(a => a.role === 'trainer').length;
    const listed = new Set([...trainerEmails, ...envTrainerEmails]).size;
    const files = uploadedCount();
    const total = manifest().length;
    return [
      [activeTrainers > 0, 'Trainers', activeTrainers ? `${activeTrainers} signed in as trainer` : (listed ? `${listed} added, none signed in yet` : 'None added yet. Add them below.')],
      [!!priv.accessCode, 'Cohort access code', priv.accessCode ? 'Set (Tab 10 → Cohort settings)' : 'Not set. Trainees cannot join until it is (Tab 10 → Cohort settings).'],
      [priv.allowSelfReg !== false, 'Self-registration', priv.allowSelfReg === false ? 'Closed: new trainees cannot join' : 'Open'],
      [!!cohort.startDate, 'Cohort start date', cohort.startDate ? cohort.startDate : 'Not set (Tab 1)'],
      [loaded === 20, 'Daily quizzes & assignments loaded', `${loaded} / 20 days (Tab 10 → Course content → import days.json)`],
      [reviewed === 20, 'Days reviewed by a trainer', `${reviewed} / 20 (open the content editor in Tab 10)`],
      [Array.isArray(typeof finalExamKey !== 'undefined' ? finalExamKey : null), 'Final exam answer key', Array.isArray(typeof finalExamKey !== 'undefined' ? finalExamKey : null) ? 'Loaded' : 'Not loaded (import final-exam.json in Tab 10)'],
      [total > 0 && files === total, 'Decks, slides & standards uploaded', `${files} / ${total} files (below)`]
    ];
  }

  function readinessHtml() {
    const items = readinessItems();
    const ready = items.filter(i => i[0]).length;
    return `
      <div class="bg-white rounded-xl shadow-sm border border-slate-200 p-5">
        <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h3 class="font-extrabold text-slate-900 text-base">Cohort readiness</h3>
          <span class="px-2.5 py-1 rounded-full text-xs font-black ${ready === items.length ? 'bg-emerald-600 text-white' : 'bg-amber-100 text-amber-900'}">${ready} / ${items.length} ready</span>
        </div>
        <ul class="grid grid-cols-1 md:grid-cols-2 gap-2 text-sm">
          ${items.map(([ok, label, detail]) => `
            <li class="flex items-start gap-2 p-2.5 rounded-lg ${ok ? 'bg-emerald-50' : 'bg-amber-50'}">
              <span class="font-black ${ok ? 'text-emerald-700' : 'text-amber-700'}">${ok ? '✓' : '!'}</span>
              <span><strong class="text-slate-900">${escapeHtml(label)}</strong><span class="block text-slate-600">${escapeHtml(detail)}</span></span>
            </li>`).join('')}
        </ul>
      </div>`;
  }

  // -------------------------------------------------------------------------
  // Trainers
  // -------------------------------------------------------------------------
  function trainerStatus(email) {
    const account = accounts.find(a => String(a.email).toLowerCase() === email);
    if (!account) return ['No account yet', 'bg-slate-100 text-slate-700'];
    if (account.disabled) return ['Sign-in disabled', 'bg-rose-100 text-rose-800'];
    if (account.role === 'trainer') return ['Active trainer', 'bg-emerald-100 text-emerald-900'];
    if (!account.emailVerified) return ['Email not verified yet', 'bg-amber-100 text-amber-900'];
    return ['Next sign-in makes them trainer', 'bg-sky-100 text-sky-900'];
  }

  function trainersHtml() {
    const emails = [...new Set([...envTrainerEmails, ...trainerEmails])].sort();
    return `
      <div class="bg-white rounded-xl shadow-sm border border-slate-200 p-5 space-y-3">
        <div>
          <h3 class="font-extrabold text-slate-900 text-base">Trainers</h3>
          <p class="text-sm text-slate-600 mt-1">Add a trainer's work email here. They then open the portal, choose <em>Create an account</em> with that email (access code left blank), click the link in the verification email, and sign in. They can review, unlock days and edit course content. Only you can manage accounts.</p>
        </div>
        <form class="flex flex-wrap gap-2" onsubmit="event.preventDefault(); TMDAdmin.addTrainer();">
          <input id="admin-trainer-email" type="email" placeholder="trainer@company.com.au" class="flex-1 min-w-[220px] px-3 py-2.5 bg-white border border-slate-300 rounded-lg text-sm">
          <button type="submit" ${busy ? 'disabled' : ''} class="px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-600 disabled:opacity-60 text-slate-950 font-bold text-sm">Add trainer</button>
        </form>
        ${emails.length ? `<ul class="divide-y divide-slate-100 text-sm">${emails.map(email => {
          const [label, cls] = trainerStatus(email);
          const fromEnv = envTrainerEmails.includes(email);
          return `<li class="py-2.5 flex flex-wrap items-center justify-between gap-2">
            <span class="font-semibold text-slate-900">${escapeHtml(email)}</span>
            <span class="flex items-center gap-2">
              <span class="px-2 py-1 rounded-full text-xs font-bold ${cls}">${escapeHtml(label)}</span>
              ${fromEnv ? '<span class="text-xs text-slate-500">in functions/.env</span>'
                : `<button type="button" onclick="TMDAdmin.removeTrainer(this.dataset.email)" data-email="${escapeHtml(email)}" class="text-rose-700 underline text-xs font-bold">Remove</button>`}
            </span>
          </li>`;
        }).join('')}</ul>` : '<p class="text-sm text-slate-500">No trainers added yet.</p>'}
      </div>`;
  }

  async function addTrainer() {
    const input = document.getElementById('admin-trainer-email');
    const email = ((input && input.value) || '').trim().toLowerCase();
    if (!email) { showToast('Enter the trainer\'s email.'); return; }
    if (busy) return;
    busy = true;
    try {
      const res = await TMDCloud.adminSetTrainer(email, true);
      showToast(res.hasAccount
        ? `${email} added. They become a trainer the next time they sign in${res.emailVerified ? '' : ' (after verifying their email)'}.`
        : `${email} added. Ask them to create an account with this email.`);
    } catch (err) {
      showToast(`⚠️ ${err.message}`);
    }
    busy = false;
    await refresh();
  }

  async function removeTrainer(email) {
    if (!email || busy) return;
    if (!confirm(`Remove trainer access for ${email}? They are signed out of trainer tools straight away.`)) return;
    busy = true;
    try {
      await TMDCloud.adminSetTrainer(email, false);
      showToast(`${email} is no longer a trainer`);
    } catch (err) {
      showToast(`⚠️ ${err.message}`);
    }
    busy = false;
    await refresh();
  }

  // -------------------------------------------------------------------------
  // Course files (decks, slide images, standards) -> Storage course/<path>
  // -------------------------------------------------------------------------
  function formatMb(bytes) {
    return `${(bytes / 1048576).toFixed(bytes < 10485760 ? 1 : 0)} MB`;
  }

  function filesHtml() {
    const total = manifest().length;
    const done = uploadedCount();
    const p = upload.picked;
    let body = '';
    if (upload.running) {
      const pct = upload.bytesTotal ? Math.round((upload.bytesDone / upload.bytesTotal) * 100) : 0;
      body = `
        <div class="space-y-2">
          <div class="w-full h-3 bg-slate-200 rounded-full overflow-hidden"><div class="h-full bg-amber-500" style="width:${pct}%"></div></div>
          <p class="text-sm text-slate-700">Uploading ${upload.done} / ${upload.total} files · ${formatMb(upload.bytesDone)} of ${formatMb(upload.bytesTotal)} · keep this tab open</p>
          <p class="text-xs text-slate-500 truncate">${escapeHtml(upload.current)}</p>
        </div>`;
    } else if (p) {
      body = `
        <div class="p-3 rounded-lg bg-slate-50 border border-slate-200 text-sm space-y-1">
          <div><strong>${p.toUpload.length}</strong> file(s) to upload (${formatMb(p.toUpload.reduce((n, f) => n + f.file.size, 0))})</div>
          <div><strong>${p.current}</strong> already up to date</div>
          ${p.missing.length ? `<div class="text-rose-700"><strong>${p.missing.length}</strong> not found in the folder you chose, e.g. ${escapeHtml(p.missing.slice(0, 3).join(', '))}</div>` : ''}
        </div>
        <div class="flex flex-wrap gap-2">
          ${p.toUpload.length ? `<button type="button" onclick="TMDAdmin.startUpload()" class="px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-sm">Upload ${p.toUpload.length} file(s)</button>` : ''}
          <button type="button" onclick="TMDAdmin.clearUpload()" class="px-4 py-2.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold text-sm">Cancel</button>
        </div>`;
    } else {
      body = `
        <label class="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-amber-400 font-bold text-sm cursor-pointer">
          Choose the "TMD Training" folder…
          <input type="file" webkitdirectory directory multiple class="hidden" onchange="TMDAdmin.pickFolder(this)">
        </label>`;
    }
    return `
      <div class="bg-white rounded-xl shadow-sm border border-slate-200 p-5 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h3 class="font-extrabold text-slate-900 text-base">Decks, slides &amp; standards</h3>
          <span class="px-2.5 py-1 rounded-full text-xs font-black ${done === total && total ? 'bg-emerald-600 text-white' : 'bg-amber-100 text-amber-900'}">${done} / ${total} uploaded</span>
        </div>
        <p class="text-sm text-slate-600">These files are only available to signed-in trainers and trainees. Choose your local <strong>TMD Training</strong> folder: only the decks, slide images and standards the portal uses are uploaded (about 300 MB the first time), and files that haven't changed are skipped.</p>
        ${upload.errors.length ? `<div class="p-3 rounded-lg bg-rose-50 border border-rose-300 text-rose-800 text-sm">${upload.errors.length} file(s) failed: ${escapeHtml(upload.errors.slice(0, 3).join('; '))}. Choose the folder again to retry.</div>` : ''}
        ${body}
      </div>`;
  }

  function pickFolder(input) {
    const byPath = new Map();
    Array.from(input.files || []).forEach(file => {
      const rel = String(file.webkitRelativePath || file.name).replace(/\\/g, '/');
      byPath.set(rel, file);
      byPath.set(rel.split('/').slice(1).join('/'), file); // without the chosen folder's own name
    });
    const toUpload = [];
    const missing = [];
    let current = 0;
    manifest().forEach(([path, size]) => {
      const file = byPath.get(path);
      if (!file) { if (uploadedFiles[path] !== size) missing.push(path); else current++; return; }
      if (uploadedFiles[path] === file.size) current++;
      else toUpload.push({ path, file });
    });
    upload.picked = { toUpload, missing, current };
    upload.errors = [];
    paint();
  }

  function clearUpload() {
    upload.picked = null;
    paint();
  }

  async function startUpload() {
    if (!upload.picked || upload.running) return;
    const queue = upload.picked.toUpload.slice();
    Object.assign(upload, {
      running: true, done: 0, total: queue.length, errors: [], current: '',
      bytesDone: 0, bytesTotal: queue.reduce((n, f) => n + f.file.size, 0)
    });
    paint();
    const progress = new Map();
    let sinceSave = 0;
    const save = async () => {
      sinceSave = 0;
      try { await TMDCloud.saveCourseFiles(uploadedFiles); } catch (err) { console.warn('Upload list not saved:', err); }
    };
    let lastPaint = 0;
    const repaint = () => {
      const now = Date.now();
      if (now - lastPaint < 400) return;
      lastPaint = now;
      upload.bytesDone = [...progress.values()].reduce((n, v) => n + v, 0);
      paintFiles();
    };
    const worker = async () => {
      while (queue.length) {
        const { path, file } = queue.shift();
        upload.current = path;
        try {
          await TMDCloud.uploadCourseFile(path, file, frac => { progress.set(path, frac * file.size); repaint(); });
          progress.set(path, file.size);
          uploadedFiles[path] = file.size;
          if (++sinceSave >= 25) await save();
        } catch (err) {
          progress.set(path, file.size);
          upload.errors.push(`${path}: ${err.message}`);
        }
        upload.done += 1;
        repaint();
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    await save();
    upload.running = false;
    upload.picked = null;
    showToast(upload.errors.length ? `⚠️ Upload finished with ${upload.errors.length} error(s)` : '✅ Course files uploaded');
    paint();
  }

  function paintFiles() {
    const box = document.getElementById('admin-files-box');
    if (box) box.innerHTML = filesHtml();
  }

  function shellHtml() {
    return `
      <div id="admin-readiness-box">${readinessHtml()}</div>
      <div class="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div id="admin-trainers-box">${trainersHtml()}</div>
        <div id="admin-files-box">${filesHtml()}</div>
      </div>
      <div class="bg-white rounded-xl shadow-sm border border-slate-200 p-5 space-y-4">
        <div class="flex flex-wrap items-center gap-3">
          <input id="admin-user-search" type="search" oninput="TMDAdmin.filter()" placeholder="Search name or email" class="flex-1 min-w-[220px] px-3 py-2.5 bg-white border border-slate-300 rounded-lg text-sm">
          <label class="inline-flex items-center gap-2 text-sm font-semibold text-slate-700">
            <input id="admin-show-removed" type="checkbox" onchange="TMDAdmin.filter()" class="w-4 h-4 accent-amber-500" ${showRemoved ? 'checked' : ''}>
            Show removed and disabled
          </label>
          <button type="button" onclick="TMDAdmin.refresh()" class="shrink-0 px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-amber-400 font-bold text-sm">Refresh</button>
        </div>
        ${loadError ? `<p class="p-3 rounded-lg bg-rose-50 border border-rose-300 text-rose-800 text-sm">${escapeHtml(loadError)}</p>` : ''}
        <div id="admin-user-list"></div>
      </div>
      <div id="admin-user-detail"></div>`;
  }

  function paintList() {
    const list = document.getElementById('admin-user-list');
    if (!list) return;
    const rows = visibleAccounts();
    if (!accounts.length && !loadError) {
      list.innerHTML = '<p class="text-sm text-slate-500">No accounts loaded yet.</p>';
      return;
    }
    if (!rows.length) {
      list.innerHTML = '<p class="text-sm text-slate-500">No accounts match.</p>';
      return;
    }
    list.innerHTML = `
      <div class="overflow-x-auto">
        <table class="w-full text-left text-sm">
          <thead>
            <tr class="text-slate-500 border-b border-slate-200">
              <th class="py-2 pr-3 font-bold">Person</th>
              <th class="py-2 pr-3 font-bold">Access</th>
              <th class="py-2 pr-3 font-bold">Days</th>
              <th class="py-2 pr-3 font-bold">Study</th>
              <th class="py-2 font-bold">Last sign-in</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map(a => `
              <tr class="border-b border-slate-100 ${a.uid === selectedUid ? 'bg-amber-50' : ''}">
                <td class="py-3 pr-3">
                  <button type="button" onclick="TMDAdmin.select('${a.uid}')" class="text-left">
                    <div class="font-extrabold text-slate-900">${escapeHtml(a.name || a.email || 'Account')}</div>
                    <div class="text-slate-500">${escapeHtml(a.email)}</div>
                  </button>
                </td>
                <td class="py-3 pr-3">
                  <span class="px-2 py-1 rounded-full bg-slate-100 text-slate-800 font-bold text-xs">${escapeHtml(roleLabel(a))}</span>
                  ${a.emailVerified ? '' : '<div class="text-xs text-amber-800 mt-1">Email not verified</div>'}
                </td>
                <td class="py-3 pr-3 font-semibold text-slate-800">${a.joined ? `${a.daysComplete} / 20` : '—'}</td>
                <td class="py-3 pr-3 text-slate-700">${a.joined ? formatStudyTime(a.studySeconds || 0) : '—'}</td>
                <td class="py-3 text-slate-600">${a.lastLoginAt ? formatShortDateTime(a.lastLoginAt) : '—'}</td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>
      <p class="text-xs text-slate-500 mt-3">${rows.length} shown · ${accounts.length} accounts</p>`;
  }

  function paintDetail() {
    const box = document.getElementById('admin-user-detail');
    if (!box) return;
    const account = selectedAccount();
    if (!account) {
      box.innerHTML = '<div class="bg-white rounded-xl border border-slate-200 p-5 text-sm text-slate-500">Select a person to see their record.</div>';
      return;
    }
    const record = recordFor(account.uid);
    const isAdminAccount = ADMIN_EMAILS.includes(String(account.email).toLowerCase());
    const exam = record && record.finalExam;
    const cap = record && record.capstone;
    const capScores = cap ? [cap.s1, cap.s2, cap.s3, cap.s4] : [];
    const capMarked = capScores.every(v => v !== null && v !== undefined && v !== '');
    const capTotal = capScores.reduce((sum, v) => sum + (parseInt(v, 10) || 0), 0);

    box.innerHTML = `
      <div class="bg-white rounded-xl shadow-sm border border-slate-200 p-5 sm:p-6 space-y-5">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 class="text-xl font-extrabold text-slate-900">${escapeHtml(account.name || account.email)}</h3>
            <p class="text-sm text-slate-600 mt-1">${escapeHtml(account.email)} · ${escapeHtml(roleLabel(account))}</p>
          </div>
          <div class="flex flex-wrap gap-2">
            ${record && !record.archived ? `<button type="button" onclick="TMDAdmin.openCourse()" class="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-amber-400 font-bold text-sm">Open their course</button>` : ''}
          </div>
        </div>

        ${account.joined ? `
          <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div class="p-3 rounded-lg bg-slate-50 border border-slate-200"><div class="text-xs font-bold uppercase text-slate-500">Study time</div><div class="text-lg font-extrabold text-slate-900 mt-1">${formatStudyTime((record && record.totalTimeSeconds) || account.studySeconds || 0)}</div></div>
            <div class="p-3 rounded-lg bg-slate-50 border border-slate-200"><div class="text-xs font-bold uppercase text-slate-500">Sign-ins</div><div class="text-lg font-extrabold text-slate-900 mt-1">${account.loginCount || 0}</div></div>
            <div class="p-3 rounded-lg bg-slate-50 border border-slate-200"><div class="text-xs font-bold uppercase text-slate-500">Final exam</div><div class="text-lg font-extrabold text-slate-900 mt-1">${exam ? `${exam.bestScore || 0} / 25` : 'Not sat'}</div></div>
            <div class="p-3 rounded-lg bg-slate-50 border border-slate-200"><div class="text-xs font-bold uppercase text-slate-500">Capstone</div><div class="text-lg font-extrabold text-slate-900 mt-1">${capMarked ? `${capTotal}/100` : 'Not marked'}</div></div>
          </div>
          <form class="grid grid-cols-1 md:grid-cols-3 gap-3" onsubmit="event.preventDefault(); TMDAdmin.saveProfile();">
            <label class="block text-sm"><span class="block font-bold text-slate-700 mb-1">Name</span>
              <input id="admin-name" value="${escapeHtml(account.name || '')}" class="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"></label>
            <label class="block text-sm"><span class="block font-bold text-slate-700 mb-1">Position</span>
              <input id="admin-job" value="${escapeHtml(account.jobRole || '')}" class="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"></label>
            <label class="block text-sm"><span class="block font-bold text-slate-700 mb-1">TMD card</span>
              <input id="admin-tmd" value="${escapeHtml(account.tmdNo || '')}" class="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"></label>
            <div class="md:col-span-3">
              <button type="submit" ${busy ? 'disabled' : ''} class="px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-600 disabled:opacity-60 text-slate-950 font-bold text-sm">Save profile</button>
            </div>
          </form>
          <div>
            <h4 class="font-extrabold text-slate-900 mb-2">Days</h4>
            <div id="admin-day-panel"></div>
          </div>` : '<p class="text-sm text-slate-600">This account has not joined the cohort, so there is no training record yet.</p>'}

        ${isAdminAccount ? '' : `
          <div class="flex flex-wrap gap-2 pt-2 border-t border-slate-200">
            ${account.joined && !account.archived ? `<button type="button" onclick="TMDAdmin.setArchived(true)" class="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-sm">Remove from cohort</button>` : ''}
            ${account.joined && account.archived ? `<button type="button" onclick="TMDAdmin.setArchived(false)" class="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm">Restore to cohort</button>` : ''}
            ${account.disabled ? `<button type="button" onclick="TMDAdmin.setDisabled(false)" class="px-4 py-2 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-900 font-bold text-sm">Enable sign-in</button>`
              : `<button type="button" onclick="TMDAdmin.setDisabled(true)" class="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-bold text-sm">Disable sign-in</button>`}
          </div>`}

        <div>
          <h4 class="font-extrabold text-slate-900 mb-2">Recent activity</h4>
          <ul id="admin-activity" class="space-y-1 text-sm text-slate-600"><li>Loading…</li></ul>
        </div>
      </div>`;
    paintDay();
    loadActivity(account.uid);
  }

  function paintDay() {
    const panel = document.getElementById('admin-day-panel');
    const record = recordFor(selectedUid);
    if (!panel || !record) return;
    const cells = [];
    for (let day = 1; day <= 20; day++) {
      const rec = record.days && record.days[String(day)];
      const [label, cls] = dayState(rec);
      const current = day === selectedDay ? 'border-2 border-amber-500' : '';
      cells.push(`<button type="button" onclick="TMDAdmin.selectDay(${day})" class="px-2 py-2 rounded-lg text-xs font-bold ${cls} ${current}">${day}. ${label}</button>`);
    }
    const rec = (record.days && record.days[String(selectedDay)]) || {};
    const quiz = rec.quiz || {};
    const assignment = rec.assignment || {};
    panel.innerHTML = `
      <div class="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-2">${cells.join('')}</div>
      <div class="mt-4 p-4 rounded-xl bg-slate-50 border border-slate-200 text-sm space-y-2">
        <div class="font-extrabold text-slate-900">Day ${selectedDay}</div>
        <div>Quiz: ${quiz.attempts ? `best ${quiz.bestPct || 0}% · ${quiz.attempts} attempt(s)${quiz.passedAt ? ' · passed' : ''}` : 'not attempted'}</div>
        <div>Assignment: ${assignment.submittedAt ? `${assignment.status || 'submitted'} · ${formatShortDateTime(assignment.submittedAt)}` : 'not submitted'}</div>
        ${assignment.text ? `<div class="whitespace-pre-line text-slate-800 p-3 bg-white rounded-lg border border-slate-200 max-h-48 overflow-y-auto">${escapeHtml(assignment.text)}</div>` : ''}
        ${(assignment.files || []).map(f => `<button type="button" onclick="TMDCourse.openFile(this.dataset.path)" data-path="${escapeHtml(f.path)}" class="block text-teal-700 underline font-semibold">📎 ${escapeHtml(f.name)}</button>`).join('')}
        ${assignment.feedback ? `<div><strong>Feedback:</strong> ${escapeHtml(assignment.feedback)}</div>` : ''}
      </div>`;
  }

  async function loadActivity(uid) {
    const box = document.getElementById('admin-activity');
    if (!box || !window.TMDCloud) return;
    try {
      const rows = await TMDCloud.loadActivity(uid, 25);
      if (selectedUid !== uid || !document.getElementById('admin-activity')) return;
      document.getElementById('admin-activity').innerHTML = rows.length
        ? rows.map(r => `<li><span class="text-slate-400">${formatShortDateTime(r.ts)}</span> · ${escapeHtml(r.text || r.type || '')}</li>`).join('')
        : '<li>No activity yet.</li>';
    } catch (err) {
      if (document.getElementById('admin-activity')) document.getElementById('admin-activity').textContent = err.message;
    }
  }

  function paint() {
    ensureTab();
    const root = document.getElementById('admin-portal-root');
    if (!root || !isAdminLoggedIn()) return;
    const typed = searchText();
    root.innerHTML = shellHtml();
    const search = document.getElementById('admin-user-search');
    if (search) search.value = typed;
    paintList();
    paintDetail();
  }

  async function refresh() {
    if (!isAdminLoggedIn() || !window.TMDCloud) return;
    loadError = '';
    try {
      const [res, files] = await Promise.all([
        TMDCloud.adminListAccounts(),
        TMDCloud.getCourseFiles().catch(() => ({}))
      ]);
      accounts = res.accounts || [];
      trainerEmails = res.trainerEmails || [];
      envTrainerEmails = res.envTrainerEmails || [];
      if (!upload.running) uploadedFiles = (files && files.files) || {};
      if (selectedUid && !accounts.some(a => a.uid === selectedUid)) selectedUid = null;
    } catch (err) {
      loadError = err.message || 'Could not load accounts.';
    }
    paint();
  }

  function filter() {
    const box = document.getElementById('admin-show-removed');
    if (box) showRemoved = box.checked;
    paintList();
  }

  function select(uid) {
    selectedUid = uid;
    selectedDay = 1;
    paintList();
    paintDetail();
  }

  function selectDay(day) {
    selectedDay = day;
    paintDay();
  }

  async function runUpdate(patch, okMessage) {
    if (!selectedUid || busy) return;
    busy = true;
    try {
      await TMDCloud.adminUpdateAccount(selectedUid, patch);
      showToast(okMessage);
    } catch (err) {
      showToast(`⚠️ ${err.message}`);
    }
    busy = false;
    await refresh();
  }

  function saveProfile() {
    const name = ((document.getElementById('admin-name') || {}).value || '').trim();
    const jobRole = ((document.getElementById('admin-job') || {}).value || '').trim();
    const tmdNo = ((document.getElementById('admin-tmd') || {}).value || '').trim();
    if (!name) { showToast('Enter a name first.'); return; }
    runUpdate({ profile: { name, jobRole, tmdNo } }, 'Profile saved');
  }

  function setArchived(archived) {
    const account = selectedAccount();
    if (!account) return;
    const verb = archived ? `Remove ${account.name || account.email} from the cohort? They lose access. Their record stays.` : `Restore ${account.name || account.email} to the cohort?`;
    if (!confirm(verb)) return;
    runUpdate({ archived }, archived ? 'Removed from the cohort' : 'Restored to the cohort');
  }

  function setDisabled(disabled) {
    const account = selectedAccount();
    if (!account) return;
    const verb = disabled ? `Disable sign-in for ${account.email}?` : `Enable sign-in for ${account.email}?`;
    if (!confirm(verb)) return;
    runUpdate({ disabled }, disabled ? 'Sign-in disabled' : 'Sign-in enabled');
  }

  function openCourse() {
    const record = recordFor(selectedUid);
    if (!record || record.archived) {
      showToast('Restore this person before opening their course.');
      return;
    }
    if (hubState.activeTraineeId !== selectedUid) switchActiveTrainee(selectedUid);
    switchTab('tab-1');
  }

  function onData() {
    const root = document.getElementById('admin-portal-root');
    if (!root || !isAdminLoggedIn()) return;
    if (root.contains(document.activeElement)) {
      paintDay();
      return;
    }
    const tab = document.getElementById('tab-11');
    if (tab && !tab.classList.contains('hidden')) {
      if (upload.running) {
        const box = document.getElementById('admin-readiness-box');
        if (box) box.innerHTML = readinessHtml();
        return;
      }
      paint();
    }
  }

  ensureTab();

  window.renderAdminPortal = refresh;
  window.TMDAdmin = {
    open: refresh, refresh, filter, select, selectDay, saveProfile, setArchived, setDisabled, openCourse, onData,
    addTrainer, removeTrainer, pickFolder, clearUpload, startUpload
  };
})();
