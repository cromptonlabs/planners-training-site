// Tab 00 "Today": one page per course day for the trainer and the trainees.
// The day's own card (slides, lesson plan, notes, standards, quiz and assignment) is moved into this page
// while it is open and put back in Tab 01 when the user leaves, so every existing button keeps working.
// Trainers also get the class status for the day (unlock, review, approve); trainees get their steps.
(function () {
  'use strict';

  const TOTAL_DAYS = 20;
  let chosenDay = null;      // the day picked on this page; null = follow the default
  let movedDay = null;       // which day card is currently borrowed from Tab 01
  let lastUser = null;

  const esc = t => (typeof escapeHtml === 'function' ? escapeHtml(t) : String(t == null ? '' : t));
  const signedIn = () => typeof currentSession !== 'undefined' && !!currentSession;
  const trainer = () => typeof isTrainerLoggedIn === 'function' && !!isTrainerLoggedIn();

  // ---------------------------------------------------------------------------
  // Which day to show
  // ---------------------------------------------------------------------------
  function dayRecord(tr, day) {
    return (tr && tr.days && tr.days[String(day)]) || {};
  }

  function statusOf(tr, day) {
    if (window.TMDCourse && TMDCourse.dayStatus) return TMDCourse.dayStatus(tr, day);
    const rec = dayRecord(tr, day);
    if (!rec.unlockedAt) return 'locked';
    if (rec.assignment && rec.assignment.status === 'rework') return 'rework';
    if (rec.completedAt) return 'completed';
    return 'open';
  }

  function traineeCurrentDay(tr) {
    for (let d = 1; d <= TOTAL_DAYS; d++) {
      const s = statusOf(tr, d);
      if (s === 'open' || s === 'rework') return d;
    }
    for (let d = TOTAL_DAYS; d >= 1; d--) if (statusOf(tr, d) !== 'locked') return d;
    return 1;
  }

  // Weekday number since the cohort start date (Mon–Fri, like the day cards)
  function scheduledDay() {
    const start = (typeof hubState === 'object' && hubState.cohortStartDate) || '';
    if (!start) return null;
    const [y, m, d] = start.split('-').map(Number);
    const cur = new Date(y, m - 1, d);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (today < cur) return 1;
    let count = 0;
    while (cur <= today && count < TOTAL_DAYS) {
      const dow = cur.getDay();
      if (dow !== 0 && dow !== 6) count++;
      cur.setDate(cur.getDate() + 1);
    }
    return Math.min(Math.max(count, 1), TOTAL_DAYS);
  }

  function cohort() {
    return ((typeof hubState === 'object' && hubState.cohortRecords) || []).filter(t => !t.archived);
  }

  function defaultDay() {
    if (!signedIn()) return 1;
    if (!trainer()) return traineeCurrentDay(getActiveTrainee());
    const sched = scheduledDay();
    if (sched) return sched;
    // No start date: the day most trainees are on
    const counts = {};
    cohort().forEach(t => { const d = traineeCurrentDay(t); counts[d] = (counts[d] || 0) + 1; });
    const best = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
    return best ? Number(best) : 1;
  }

  function currentDay() {
    return chosenDay || defaultDay();
  }

  function dateLabel(day) {
    const el = document.getElementById('day-date-' + day);
    const text = el ? el.textContent.trim() : '';
    return text.includes('•') ? text.split('•')[1].trim() : '';
  }

  function dayTitle(day) {
    const preset = typeof DAY_SLIDE_PRESETS !== 'undefined' ? DAY_SLIDE_PRESETS.find(p => p.day === day) : null;
    if (preset && preset.title) return preset.title;
    const label = document.querySelector(`#day-card-${day} label[for="day-check-${day}"]`);
    return label ? label.textContent.replace(/^Day \d+:\s*/, '').replace(/\s*\(\d+ hrs?\)\s*$/, '') : `Day ${day}`;
  }

  function plans(day) {
    const preset = typeof DAY_SLIDE_PRESETS !== 'undefined' ? DAY_SLIDE_PRESETS.find(p => p.day === day) : null;
    return (preset && preset.plans) || [];
  }

  // ---------------------------------------------------------------------------
  // Borrowing the day card from Tab 01
  // ---------------------------------------------------------------------------
  function returnCard() {
    if (movedDay == null) return;
    const card = document.getElementById('day-card-' + movedDay);
    const home = document.getElementById('day-card-home-' + movedDay);
    if (card && home) home.after(card);
    movedDay = null;
  }

  function borrowCard(day) {
    const slot = document.getElementById('today-card-slot');
    if (!slot) return;
    if (movedDay === day && slot.contains(document.getElementById('day-card-' + day))) return;
    returnCard();
    const card = document.getElementById('day-card-' + day);
    if (!card) return;
    if (!document.getElementById('day-card-home-' + day)) {
      const home = document.createElement('div');
      home.id = 'day-card-home-' + day;
      home.hidden = true;
      card.before(home);
    }
    slot.appendChild(card);
    movedDay = day;
  }

  // ---------------------------------------------------------------------------
  // Page frame
  // ---------------------------------------------------------------------------
  function ensureTab() {
    let section = document.getElementById('tab-0');
    if (section) return section;
    const main = document.querySelector('main');
    if (!main) return null;
    section = document.createElement('section');
    section.id = 'tab-0';
    section.className = 'tab-section hidden space-y-5';
    section.innerHTML = `
      <div id="today-header"></div>
      <div class="grid grid-cols-1 xl:grid-cols-3 gap-5 items-start">
        <div class="xl:col-span-2 space-y-5">
          <div id="today-extras-main" class="space-y-5"></div>
          <div id="today-recap"></div>
          <div id="today-assignment"></div>
          <div class="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div id="today-card-slot" class="divide-y divide-slate-200"></div>
          </div>
        </div>
        <aside id="today-side" class="space-y-5"></aside>
      </div>`;
    main.prepend(section);

    const style = document.createElement('style');
    style.textContent = `
      #today-card-slot .day-card{display:flex!important}
      #today-card-slot .day-card.searchable-card.hidden{display:flex!important}
      .today-step{display:flex;gap:.75rem;align-items:flex-start}
      .today-step .dot{width:1.6rem;height:1.6rem;border-radius:9999px;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:.8rem;flex-shrink:0}
      @media print{#today-side,#today-header .no-print{display:none!important}}`;
    document.head.appendChild(style);
    return section;
  }

  function ensureNav() {
    if (document.getElementById('nav-tab-0')) return;
    const nav = document.getElementById('nav-links');
    if (!nav) return;
    const btn = document.createElement('button');
    btn.id = 'nav-tab-0';
    btn.type = 'button';
    btn.className = 'nav-btn w-full flex items-center text-left px-3 py-3 rounded-lg text-sm font-bold text-slate-300 hover:bg-slate-800 hover:text-white transition-all border border-amber-500/40';
    btn.innerHTML = '<span class="w-6 h-6 rounded bg-amber-500 text-slate-950 flex items-center justify-center mr-2.5 font-black shrink-0">★</span><span>Today\'s Class</span>';
    btn.addEventListener('click', () => switchTab('tab-0'));
    nav.prepend(btn);
  }

  function isOpen() {
    const sec = document.getElementById('tab-0');
    return !!sec && !sec.classList.contains('hidden');
  }

  // ---------------------------------------------------------------------------
  // Header
  // ---------------------------------------------------------------------------
  function headerHtml(day) {
    const isTrainer = trainer();
    const date = dateLabel(day);
    const sched = isTrainer ? scheduledDay() : null;
    const options = [];
    for (let d = 1; d <= TOTAL_DAYS; d++) options.push(`<option value="${d}" ${d === day ? 'selected' : ''}>Day ${d}</option>`);
    const presentBtns = plans(day).map(p => `
      <button type="button" onclick="openSlidePlayer(${p.part}, ${p.start}, ${day})" class="px-3.5 py-2 rounded-lg ${p === plans(day)[0] ? 'bg-amber-500 hover:bg-amber-400 text-slate-950' : 'bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700'} font-extrabold text-sm">
        ▶ ${isTrainer ? 'Present' : 'Review'} Part ${p.part} slides ${p.start}–${p.end}
      </button>`).join('');
    const kicker = isTrainer
      ? (sched === day ? 'Teaching today' : sched ? `Scheduled today: Day ${sched}` : 'Teaching')
      : (day === traineeCurrentDay(getActiveTrainee()) ? 'Your current day' : 'Course day');
    const back = (isTrainer && sched && sched !== day) || (!isTrainer && signedIn() && day !== traineeCurrentDay(getActiveTrainee()))
      ? `<button type="button" onclick="TMDToday.goToday()" class="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white font-bold text-sm">↺ Back to ${isTrainer ? 'today' : 'my day'}</button>`
      : '';
    return `
      <div class="bg-slate-900 text-white rounded-xl p-5 sm:p-6 shadow-md border-l-8 border-amber-500">
        <div class="flex flex-wrap items-center justify-between gap-3 no-print">
          <div class="flex items-center gap-2">
            <button type="button" onclick="TMDToday.step(-1)" ${day <= 1 ? 'disabled' : ''} class="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-30 font-black text-lg" aria-label="Previous day">‹</button>
            <select onchange="TMDToday.show(Number(this.value))" aria-label="Course day" class="h-9 px-2 rounded-lg bg-slate-800 border border-slate-600 text-amber-300 font-extrabold text-sm">${options.join('')}</select>
            <button type="button" onclick="TMDToday.step(1)" ${day >= TOTAL_DAYS ? 'disabled' : ''} class="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-30 font-black text-lg" aria-label="Next day">›</button>
            ${back}
          </div>
          <span class="text-xs font-extrabold uppercase tracking-widest text-amber-400">${esc(kicker)}${date ? ' · ' + esc(date) : ''}</span>
        </div>
        <h2 class="text-2xl sm:text-3xl font-extrabold mt-3 leading-tight">Day ${day}: ${esc(dayTitle(day))}</h2>
        ${window.TMDSchedule ? TMDSchedule.headerHtml(day) : ''}
        ${extras('header', day)}
        <div class="flex flex-wrap gap-2 mt-4 no-print">
          ${presentBtns}
          <button type="button" onclick="TMDToday.openDrawer('slides')" class="px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 font-bold text-sm">📑 Lesson plan</button>
          ${isTrainer ? `<button type="button" onclick="TMDToday.openDrawer('notes')" class="px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 font-bold text-sm">📝 Trainer notes & sign-off</button>` : ''}
          <button type="button" onclick="toggleCalcDrawer()" class="px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 font-bold text-sm">🧮 Calculator</button>
          <button type="button" onclick="TMDHandouts.open(TMDHandouts.RECORDING, 'Recorded TMD training session')" class="px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 font-bold text-sm">🎥 Recording</button>
          <button type="button" onclick="switchTab('tab-9')" class="px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 font-bold text-sm">📚 All files</button>
        </div>
      </div>`;
  }

  // ---------------------------------------------------------------------------
  // Side panels
  // ---------------------------------------------------------------------------
  function handoutsHtml(day) {
    if (!window.TMDHandouts) return '';
    return `
      <div class="bg-white rounded-xl border border-slate-200 shadow-sm">
        <div class="px-4 py-3 border-b border-slate-200">
          <h3 class="font-extrabold text-slate-900">📎 Handouts for Day ${day}</h3>
          <p class="text-xs text-slate-500">Worksheet first. Standards and decks are on the day card.</p>
        </div>
        <ul class="px-4 divide-y divide-slate-100">${TMDHandouts.forDay(day).map(i => TMDHandouts.itemHtml(i, true)).join('')}</ul>
      </div>`;
  }

  const CHIP = {
    locked: ['Locked', 'bg-slate-100 text-slate-600'],
    open: ['In progress', 'bg-amber-100 text-amber-900'],
    rework: ['Rework', 'bg-rose-100 text-rose-800'],
    completed: ['Done', 'bg-emerald-100 text-emerald-900']
  };

  function chip(status) {
    const [label, cls] = CHIP[status] || CHIP.open;
    return `<span class="px-2 py-0.5 rounded-full text-xs font-extrabold ${cls}">${label}</span>`;
  }

  function quizText(rec) {
    const q = rec.quiz || {};
    if (!q.attempts) return 'Quiz: not tried';
    return `Quiz: ${q.passedAt ? '✅ ' : ''}best ${q.bestPct || 0}%`;
  }

  function assignmentText(rec) {
    const a = rec.assignment;
    if (!a || !a.submittedAt) return 'Assignment: not submitted';
    return { approved: 'Assignment: ✅ approved', rework: 'Assignment: ↩ rework' }[a.status] || 'Assignment: 📨 to review';
  }

  function filesHtml(files) {
    if (!files || !files.length) return '';
    return files.map(f => `<button type="button" data-path="${esc(f.path)}" onclick="TMDCourse.openFile(this.dataset.path)" class="text-teal-700 hover:text-teal-900 underline font-semibold text-xs mr-2">📎 ${esc(f.name)}</button>`).join('');
  }

  function traineeRowHtml(tr, day) {
    const rec = dayRecord(tr, day);
    const status = statusOf(tr, day);
    const a = rec.assignment || {};
    const toReview = a.submittedAt && (!a.status || a.status === 'submitted');
    const box = `today-fb-${tr.id}-${day}`;
    const actions = [];
    if (!rec.unlockedAt) {
      actions.push(`<button type="button" onclick="TMDCourse.unlockDay('${tr.id}', ${day})" class="px-2.5 py-1 rounded-md bg-slate-900 hover:bg-slate-800 text-amber-400 font-bold text-xs">🔓 Unlock</button>`);
    }
    // Marked or sent back: reopen the marking
    if (window.TMDMarking && a.submittedAt && !toReview) actions.push(TMDMarking.buttonHtml(tr.id, day, a));
    actions.push(`<button type="button" onclick="TMDToday.viewAs('${tr.id}')" class="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 font-bold text-xs">👁 Open</button>`);
    return `
      <li class="py-3 space-y-1.5">
        <div class="flex items-center justify-between gap-2">
          <span class="font-bold text-slate-900 text-sm truncate">${esc(tr.name)}</span>
          ${chip(status)}
        </div>
        <div class="text-xs text-slate-600">${quizText(rec)} · ${assignmentText(rec)}</div>
        ${a.submittedAt ? `<div>${filesHtml(a.files)}</div>${a.text ? `<details class="text-xs text-slate-700"><summary class="cursor-pointer font-semibold">Written answer</summary><p class="mt-1 whitespace-pre-line">${esc(a.text)}</p></details>` : ''}` : ''}
        ${toReview ? `
          <div class="space-y-1.5 pt-1">
            <textarea id="${box}" rows="2" placeholder="Feedback (needed for rework)" class="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-md"></textarea>
            <div class="flex gap-1.5">
              <button type="button" onclick="TMDCourse.review('${tr.id}', ${day}, 'approved', '${box}')" class="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs">✅ Approve</button>
              <button type="button" onclick="TMDCourse.review('${tr.id}', ${day}, 'rework', '${box}')" class="px-2.5 py-1 rounded-md bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs">↩ Rework</button>
              ${window.TMDMarking ? TMDMarking.buttonHtml(tr.id, day, a) : ''}
            </div>
          </div>` : ''}
        <div class="flex flex-wrap gap-1.5">${actions.join('')}</div>
      </li>`;
  }

  function classStatusHtml(day) {
    const list = cohort();
    if (!list.length) {
      return `
        <div class="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
          <h3 class="font-extrabold text-slate-900">👥 Class status</h3>
          <p class="text-sm text-slate-600 mt-1">No trainees have joined yet. Give them the access code from <button type="button" onclick="switchTab('tab-10')" class="underline font-semibold text-teal-700">Settings</button>.</p>
        </div>`;
    }
    const statuses = list.map(t => statusOf(t, day));
    const done = statuses.filter(s => s === 'completed').length;
    const locked = list.filter(t => !dayRecord(t, day).unlockedAt);
    const toReview = list.filter(t => { const a = dayRecord(t, day).assignment || {}; return a.submittedAt && (!a.status || a.status === 'submitted'); }).length;
    // Unread work on any day, so nothing waits unseen
    let otherReviews = 0;
    list.forEach(t => {
      for (let d = 1; d <= TOTAL_DAYS; d++) {
        if (d === day) continue;
        const a = dayRecord(t, d).assignment || {};
        if (a.submittedAt && (!a.status || a.status === 'submitted')) otherReviews++;
      }
    });
    return `
      <div class="bg-white rounded-xl border border-slate-200 shadow-sm">
        <div class="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <h3 class="font-extrabold text-slate-900">👥 Class status — Day ${day}</h3>
          <span class="text-xs font-bold text-slate-600">${done}/${list.length} done${toReview ? ` · <span class="text-amber-700">${toReview} to review</span>` : ''}</span>
        </div>
        ${locked.length ? `
          <div class="px-4 pt-3">
            <button type="button" onclick="TMDToday.unlockAll(${day})" class="w-full px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-amber-400 font-bold text-sm">🔓 Unlock Day ${day} for ${locked.length === list.length ? 'everyone' : `${locked.length} still locked`}</button>
          </div>` : ''}
        <ul class="px-4 divide-y divide-slate-100">${list.map(t => traineeRowHtml(t, day)).join('')}</ul>
        ${otherReviews ? `<div class="px-4 py-3 border-t border-slate-200 text-sm"><button type="button" onclick="TMDToday.openReviewQueue()" class="font-bold text-teal-700 underline">${otherReviews} submission${otherReviews === 1 ? '' : 's'} from other days waiting for review →</button></div>` : ''}
      </div>`;
  }

  function slidesSeen(tr, day) {
    const seen = new Set(Array.isArray(tr.viewedSlides) ? tr.viewedSlides : []);
    let total = 0, count = 0;
    plans(day).forEach(p => {
      for (let n = p.start; n <= p.end; n++) { total++; if (seen.has(`${p.part}:${n}`)) count++; }
    });
    return { total, count };
  }

  function stepHtml(n, done, title, detail, button) {
    return `
      <li class="today-step py-2.5">
        <span class="dot ${done ? 'bg-emerald-500 text-white' : 'bg-slate-200 text-slate-700'}">${done ? '✓' : n}</span>
        <div class="flex-1 min-w-0">
          <div class="font-bold text-slate-900 text-sm">${title}</div>
          ${detail ? `<div class="text-xs text-slate-600">${detail}</div>` : ''}
          ${button || ''}
        </div>
      </li>`;
  }

  function traineeStepsHtml(day) {
    const tr = getActiveTrainee();
    const status = statusOf(tr, day);
    if (status === 'locked') {
      return `
        <div class="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
          <h3 class="font-extrabold text-slate-900">🔒 Day ${day} is locked</h3>
          <p class="text-sm text-slate-600 mt-1">Finish your current day first. It opens when the day before it is complete.</p>
          <button type="button" onclick="TMDToday.goToday()" class="mt-3 px-3 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-sm">Go to my current day</button>
        </div>`;
    }
    const rec = dayRecord(tr, day);
    const slides = slidesSeen(tr, day);
    const first = plans(day)[0];
    const quizPassed = !!(rec.quiz && rec.quiz.passedAt);
    const a = rec.assignment || {};
    const submitted = !!a.submittedAt && a.status !== 'rework';
    const btn = (label, js) => `<button type="button" onclick="${js}" class="mt-1.5 px-2.5 py-1 rounded-md bg-slate-900 hover:bg-slate-800 text-amber-400 font-bold text-xs">${label}</button>`;
    const assignDetail = a.status === 'rework'
      ? `↩ Your trainer asked for changes${a.feedback ? `: “${esc(a.feedback)}”` : ''}`
      : a.status === 'approved' ? 'Approved by your trainer.' : submitted ? 'Submitted — waiting for your trainer.' : 'Upload your completed worksheet or files.';
    return `
      <div class="bg-white rounded-xl border-2 ${status === 'completed' ? 'border-emerald-300' : 'border-amber-300'} shadow-sm">
        <div class="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
          <h3 class="font-extrabold text-slate-900">✅ Your steps for Day ${day}</h3>
          ${chip(status)}
        </div>
        <ol class="px-4 divide-y divide-slate-100">
          ${stepHtml(1, slides.total && slides.count >= slides.total, 'Review the slides', slides.total ? `${slides.count} of ${slides.total} seen` : '', first ? btn('▶ Open slides', `openSlidePlayer(${first.part}, ${first.start}, ${day})`) : '')}
          ${stepHtml(2, false, 'Download your worksheet', 'Fill it in during class; it has the full assignment brief.', btn('⬇ Day ' + day + ' worksheet', `TMDHandouts.download(TMDHandouts.worksheet(${day}).path)`))}
          ${stepHtml(3, quizPassed, 'Pass the daily quiz', quizPassed ? `Passed — best ${rec.quiz.bestPct}%` : (rec.quiz && rec.quiz.attempts ? `Best so far ${rec.quiz.bestPct}%` : 'Short multiple choice, unlimited attempts.'), quizPassed ? '' : btn('Go to the quiz', 'TMDToday.scrollToCheck()'))}
          ${stepHtml(4, submitted, 'Submit your assignment', assignDetail, submitted && a.status !== 'rework' ? '' : btn(a.status === 'rework' ? 'Resubmit' : 'Upload now', 'TMDToday.startUpload()'))}
        </ol>
        ${status === 'completed' && day < TOTAL_DAYS ? `<div class="px-4 py-3 border-t border-slate-200"><button type="button" onclick="TMDToday.show(${day + 1})" class="w-full px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm">Day ${day} done — go to Day ${day + 1} →</button></div>` : ''}
      </div>`;
  }

  // ---------------------------------------------------------------------------
  // The day's assignment, up front for everyone
  // ---------------------------------------------------------------------------
  function brief(day) {
    const days = window.TMDCourse && TMDCourse.courseDays ? TMDCourse.courseDays() : {};
    return (days[String(day)] || {}).assignment || null;
  }

  // The one-line deliverable printed on the day card, used until the full brief is loaded
  function cardDeliverable(day) {
    const card = document.getElementById('day-card-' + day);
    const strong = card && Array.from(card.querySelectorAll('strong')).find(s => /Daily Deliverable/i.test(s.textContent));
    const span = strong && strong.nextElementSibling;
    return span ? span.textContent.trim() : '';
  }

  function assignmentStatusHtml(day) {
    if (!signedIn()) return '';
    if (trainer()) {
      const list = cohort();
      if (!list.length) return '';
      const recs = list.map(t => (dayRecord(t, day).assignment || {}));
      const submitted = recs.filter(a => a.submittedAt).length;
      const approved = recs.filter(a => a.status === 'approved').length;
      const waiting = recs.filter(a => a.submittedAt && (!a.status || a.status === 'submitted')).length;
      return `<div class="flex flex-wrap gap-2 text-xs font-bold">
          <span class="px-2 py-1 rounded-full bg-slate-100 text-slate-700">${submitted}/${list.length} submitted</span>
          <span class="px-2 py-1 rounded-full bg-emerald-100 text-emerald-900">${approved} approved</span>
          ${waiting ? `<span class="px-2 py-1 rounded-full bg-amber-100 text-amber-900">${waiting} to review — see Class status</span>` : ''}
        </div>`;
    }
    const tr = getActiveTrainee();
    if (statusOf(tr, day) === 'locked') return `<p class="text-sm font-semibold text-slate-600">🔒 Opens when the day before is complete.</p>`;
    const a = dayRecord(tr, day).assignment || {};
    const state = a.status === 'approved' ? ['✅ Approved by your trainer', 'bg-emerald-100 text-emerald-900']
      : a.status === 'rework' ? ['↩ Changes requested — resubmit below', 'bg-rose-100 text-rose-800']
      : a.submittedAt ? ['📨 Submitted — waiting for review', 'bg-amber-100 text-amber-900']
      : ['Not submitted yet', 'bg-slate-100 text-slate-700'];
    const marked = window.TMDMarking ? TMDMarking.currentMarking(a) : null;
    return `<div class="flex flex-wrap items-center gap-2">
        <span class="px-2.5 py-1 rounded-full text-xs font-extrabold ${state[1]}">${state[0]}${marked ? ` · ${esc(marked.total)}/${esc(marked.max || 100)}` : ''}</span>
        ${a.status === 'rework' && a.feedback ? `<span class="text-sm text-rose-800">“${esc(a.feedback)}”</span>` : ''}
      </div>`;
  }

  function assignmentHtml(day) {
    const b = brief(day);
    const title = (b && b.title) || `Day ${day} assignment`;
    const accepts = ((b && b.accepts) || ['pdf', 'docx']).map(x => String(x).toUpperCase()).join(', ');
    const fallback = cardDeliverable(day);
    const tr = signedIn() && !trainer() ? getActiveTrainee() : null;
    const a = tr ? (dayRecord(tr, day).assignment || {}) : {};
    const canSubmit = tr && statusOf(tr, day) !== 'locked' && (!a.submittedAt || a.status === 'rework');
    const worksheetPath = window.TMDHandouts ? TMDHandouts.worksheet(day).path : '';
    return `
      <div class="bg-white rounded-xl border-2 border-amber-300 shadow-sm overflow-hidden">
        <div class="px-5 py-3 bg-amber-100/70 border-b border-amber-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div class="text-xs font-extrabold uppercase tracking-wider text-amber-800">Day ${day} assignment</div>
            <h3 class="text-lg font-extrabold text-slate-900 leading-snug">${esc(title)}</h3>
          </div>
          ${assignmentStatusHtml(day)}
        </div>
        <div class="p-5 space-y-3 text-sm">
          ${b && b.brief
            ? `<details ${trainer() || canSubmit ? 'open' : ''}><summary class="cursor-pointer font-bold text-slate-900">The brief</summary><p class="mt-2 text-slate-800 leading-relaxed whitespace-pre-line">${esc(b.brief)}</p></details>`
            : `<p class="text-slate-600">${trainer() ? 'The full brief is not loaded yet. Import the course content in <button type="button" onclick="switchTab(\'tab-10\')" class="underline font-semibold text-teal-700">Settings → Course content</button>.' : 'The full brief is in the Day ' + day + ' worksheet.'}</p>`}
          <div class="p-3 rounded-lg bg-slate-50 border border-slate-200">
            <div class="text-xs font-extrabold uppercase tracking-wider text-slate-500">What to submit</div>
            <p class="text-slate-900 mt-0.5">${esc((b && b.deliverable) || fallback || 'See the worksheet.')}</p>
            <p class="text-xs text-slate-500 mt-1">Accepted: ${esc(accepts)}${b && b.requiresFile ? ' · a file is required' : ''} · up to 25 MB per file · the day completes when the quiz is passed and this is submitted.</p>
          </div>
          ${tr && window.TMDMarking ? TMDMarking.breakdownHtml(a) : ''}
          <div class="flex flex-wrap gap-2">
            ${worksheetPath ? `<button type="button" onclick="TMDHandouts.download('${worksheetPath}')" class="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-amber-400 font-bold text-sm">⬇ Day ${day} worksheet (Word)</button>` : ''}
            ${canSubmit ? `<button type="button" onclick="TMDToday.startUpload()" class="px-3 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-sm">⬆ ${a.status === 'rework' ? 'Resubmit' : 'Upload'} my assignment</button>` : ''}
            ${trainer() ? `<button type="button" onclick="window.print()" class="px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 font-bold text-sm">🖨 Print page</button>` : ''}
          </div>
        </div>
      </div>`;
  }

  // Add-on modules register panels here: window.TMDTodayExtras.side.push(day => html)
  window.TMDTodayExtras = window.TMDTodayExtras || { header: [], main: [], sideTop: [], side: [] };
  function extras(slot, day) {
    if (!signedIn()) return '';
    return (window.TMDTodayExtras[slot] || []).map(fn => { try { return fn(day) || ''; } catch (e) { console.warn(e); return ''; } }).join('');
  }

  function signedOutHtml() {
    return `
      <div class="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
        <h3 class="font-extrabold text-slate-900">Sign in to start</h3>
        <p class="text-sm text-slate-600 mt-1">Your day, slides, worksheets and quiz appear here once you sign in.</p>
      </div>`;
  }

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------
  function render() {
    ensureTab();
    ensureNav();
    const user = signedIn() ? currentSession.userId + ':' + currentSession.role : null;
    if (user !== lastUser) { lastUser = user; chosenDay = null; }
    if (!isOpen()) { returnCard(); return; }

    const day = currentDay();
    const side = document.getElementById('today-side');
    const header = document.getElementById('today-header');
    // Keep anything being typed in the side panel (review feedback)
    const typing = side && side.contains(document.activeElement) && /TEXTAREA|INPUT/.test(document.activeElement.tagName);
    header.innerHTML = headerHtml(day);
    const assignment = document.getElementById('today-assignment');
    if (assignment) assignment.innerHTML = assignmentHtml(day);
    const extraMain = document.getElementById('today-extras-main');
    const typingMain = extraMain && extraMain.contains(document.activeElement) && /TEXTAREA|INPUT/.test(document.activeElement.tagName);
    if (extraMain && !typingMain) extraMain.innerHTML = extras('main', day);
    const recap = document.getElementById('today-recap');
    if (recap) recap.innerHTML = window.TMDRecaps ? TMDRecaps.todayHtml(day) : '';
    borrowCard(day);
    if (!typing) {
      // Keep feedback a trainer has started typing when live data redraws the panel
      const drafts = {};
      side.querySelectorAll('textarea[id^="today-fb-"]').forEach(t => { if (t.value) drafts[t.id] = t.value; });
      side.innerHTML = !signedIn()
        ? signedOutHtml() + handoutsHtml(day)
        : extras('sideTop', day) + (trainer() ? classStatusHtml(day) : traineeStepsHtml(day)) + extras('side', day) + handoutsHtml(day) + (window.TMDApps ? TMDApps.todayHtml(day) : '');
      Object.entries(drafts).forEach(([id, value]) => { const t = document.getElementById(id); if (t) t.value = value; });
    }
  }

  function show(day) {
    chosenDay = Math.min(Math.max(Number(day) || 1, 1), TOTAL_DAYS);
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function step(delta) { show(currentDay() + delta); }

  function goToday() { chosenDay = null; render(); }

  function openDrawer(which) {
    const day = currentDay();
    const id = which === 'notes' ? 'day-notes-drawer-' + day : 'day-slides-drawer-' + day;
    const dr = document.getElementById(id);
    if (!dr) return;
    dr.classList.remove('hidden');
    dr.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function scrollToCheck() {
    const panel = document.getElementById('day-check-panel-' + currentDay());
    if (panel) panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // Opens the upload form in the day's check panel
  function startUpload() {
    const day = currentDay();
    if (window.TMDCourse && TMDCourse.editAssignment) TMDCourse.editAssignment(day);
    setTimeout(() => {
      const area = document.querySelector(`#day-check-panel-${day} .assignment-area`);
      if (area) area.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 50);
  }

  async function unlockAll(day) {
    const locked = cohort().filter(t => !dayRecord(t, day).unlockedAt);
    if (!locked.length) return;
    if (!confirm(`Unlock Day ${day} for ${locked.length} trainee(s)?`)) return;
    for (const t of locked) await TMDCourse.unlockDay(t.id, day);
  }

  function viewAs(uid) {
    if (typeof switchActiveTrainee === 'function') switchActiveTrainee(uid);
    render();
    const card = document.getElementById('day-check-panel-' + currentDay());
    if (card) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function openReviewQueue() {
    switchTab('tab-10');
    setTimeout(() => {
      const q = document.getElementById('review-queue') || document.querySelector('[id*="review-queue"]');
      if (q) q.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 150);
  }

  // ---------------------------------------------------------------------------
  // Hook-up: re-render with the live data, give the card back when leaving the tab
  // ---------------------------------------------------------------------------
  const originalSwitchTab = window.switchTab;
  window.switchTab = function (tabId) {
    if (tabId !== 'tab-0') returnCard();
    originalSwitchTab(tabId);
    if (tabId === 'tab-0') render();
  };

  const originalRender = window.renderCourseDays;
  window.renderCourseDays = function () {
    if (originalRender) originalRender.apply(this, arguments);
    render();
  };

  // A trainee clicking a day tile in Tab 01 should find the card there
  if (window.TMDCourse && TMDCourse.focusDay) {
    const originalFocus = TMDCourse.focusDay;
    TMDCourse.focusDay = function (day) {
      if (isOpen()) { show(day); return; }
      returnCard();
      originalFocus(day);
    };
  }

  ensureTab();
  ensureNav();
  window.TMDToday = { render, show, step, goToday, openDrawer, scrollToCheck, startUpload, unlockAll, viewAs, openReviewQueue, currentDay, dayTitle };
  // Land on Today
  window.switchTab('tab-0');
})();
