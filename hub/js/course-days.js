// TMD Training Hub — day-by-day course: locks, daily quiz and assignment panels.
// Runs alongside the page script in index.html and uses its globals
// (hubState, currentSession, getActiveTrainee, isTrainerLoggedIn, escapeHtml, showToast, ...).
(function () {
  'use strict';

  const TOTAL_DAYS = 20;
  const ACCEPTED_FILES = '.pdf,.doc,.docx,.png,.jpg,.jpeg,.dwg';
  const MAX_FILES = 5;

  let courseDays = {};          // courseDays/{day}: title + assignment brief
  let stopCourseDaysWatch = null;
  const quizState = {};         // day -> { attempt, result, busy }
  const assignmentState = {};   // day -> { editing, files: File[], busy, progress }
  let landedOnCurrentDay = false;

  // -------------------------------------------------------------------------
  // Status of each day for the profile on screen
  // -------------------------------------------------------------------------
  function dayRecord(tr, day) {
    return (tr && tr.days && tr.days[String(day)]) || {};
  }

  function dayStatus(tr, day) {
    const rec = dayRecord(tr, day);
    if (!rec.unlockedAt) return 'locked';
    if (rec.assignment && rec.assignment.status === 'rework') return 'rework';
    if (rec.completedAt) return 'completed';
    return 'open';
  }

  const STATUS_CHIP = {
    locked: ['🔒 Locked', 'bg-slate-200 text-slate-600'],
    open: ['▶ In progress', 'bg-amber-100 text-amber-900'],
    rework: ['↩ Needs rework', 'bg-rose-100 text-rose-800'],
    completed: ['✅ Completed', 'bg-emerald-100 text-emerald-900']
  };

  function signedInTrainee() {
    return currentSession && !isTrainerLoggedIn();
  }

  function activeTrainee() {
    const tr = getActiveTrainee();
    return tr && tr.id !== PLACEHOLDER_TRAINEE_ID ? tr : null;
  }

  // Slides each day teaches, from DAY_SLIDE_PRESETS
  function slideRangesForDay(day) {
    const preset = DAY_SLIDE_PRESETS.find(p => p.day === day);
    return preset ? (preset.plans || [{ part: preset.part, start: preset.start, end: preset.end }]) : [];
  }

  function firstDayForPart(part) {
    for (let day = 1; day <= TOTAL_DAYS; day++) {
      if (slideRangesForDay(day).some(r => r.part === part)) return day;
    }
    return 1;
  }

  // A trainee may open a slide once a day that teaches it is unlocked; slides no day lists
  // open with the first day that uses their Part
  function slideAllowed(part, slide) {
    if (!signedInTrainee()) return true;
    const tr = activeTrainee();
    if (!tr) return false;
    let listed = false;
    for (let day = 1; day <= TOTAL_DAYS; day++) {
      const inDay = slideRangesForDay(day).some(r => r.part === part && slide >= r.start && slide <= r.end);
      if (inDay) {
        listed = true;
        if (dayStatus(tr, day) !== 'locked') return true;
      }
    }
    return !listed && dayStatus(tr, firstDayForPart(part)) !== 'locked';
  }

  function partReached(part) {
    if (!signedInTrainee()) return true;
    const tr = activeTrainee();
    return !!tr && dayStatus(tr, firstDayForPart(part)) !== 'locked';
  }

  // -------------------------------------------------------------------------
  // Keep trainees inside the days they have unlocked
  // -------------------------------------------------------------------------
  function guardSlides() {
    const blocked = () => showToast('🔒 That lesson opens when you reach its day.');
    const origOpen = openSlidePlayer;
    openSlidePlayer = function (partNum, slideNum, dayContext) {
      if (!slideAllowed(Number(partNum), Number(slideNum) || 1)) { blocked(); return; }
      return origOpen(partNum, slideNum, dayContext);
    };
    const origChangePart = changeSlidePart;
    changeSlidePart = function (partNum, slideNum) {
      if (!slideAllowed(Number(partNum), Number(slideNum) || 1)) {
        blocked();
        const sel = document.getElementById('sp-part-select');
        if (sel) sel.value = String(currentSlidePart);
        return;
      }
      return origChangePart(partNum, slideNum);
    };
    const origGoTo = goToSlide;
    goToSlide = function (slideNum) {
      if (!slideAllowed(Number(currentSlidePart), Number(slideNum))) { blocked(); return; }
      return origGoTo(slideNum);
    };
    const origDoc = openDocViewer;
    openDocViewer = function (path, title, page) {
      const match = /AGTTM_QGTTM_Part_(\d+)_Trainer_Course/.exec(String(path || ''));
      if (match && !partReached(Number(match[1]))) { blocked(); return; }
      return origDoc(path, title, page);
    };
  }

  // Trainer-only sections stay closed to trainees, including through in-page links
  const TRAINER_TABS = ['tab-3', 'tab-10'];

  function adminHere() {
    return typeof isAdminLoggedIn === 'function' && isAdminLoggedIn();
  }

  function guardTrainerSections() {
    const origSwitch = switchTab;
    switchTab = function (tabId) {
      if (signedInTrainee() && TRAINER_TABS.includes(tabId)) {
        showToast('That section is for trainers.');
        return;
      }
      if (tabId === 'tab-11' && !adminHere()) {
        showToast('That section is for the admin.');
        return;
      }
      return origSwitch(tabId);
    };
    const origCapstoneView = toggleCapstoneView;
    toggleCapstoneView = function (view) {
      return origCapstoneView(signedInTrainee() && view === 'key' ? 'brief' : view);
    };
  }

  // A trainee taking over a screen the trainer left on a trainer-only section
  function leaveTrainerSections() {
    const adminTab = document.getElementById('tab-11');
    if (adminTab && !adminTab.classList.contains('hidden') && !adminHere()) switchTab('tab-0');
    if (!signedInTrainee()) return;
    if (TRAINER_TABS.some(id => { const el = document.getElementById(id); return el && !el.classList.contains('hidden'); })) {
      switchTab('tab-0');
    }
    const keyView = document.getElementById('capstone-key-view');
    if (keyView && !keyView.classList.contains('hidden')) toggleCapstoneView('brief');
  }

  // Deck links for Parts the trainee has not reached yet
  function applyDeckLocks() {
    document.querySelectorAll('#tab-9 [onclick*="AGTTM_QGTTM_Part_"], #tab-9 a[href*="AGTTM_QGTTM_Part_"]').forEach(el => {
      const source = el.getAttribute('onclick') || el.getAttribute('href') || '';
      const match = /AGTTM_QGTTM_Part_(\d+)_Trainer_Course/.exec(source);
      if (match) el.classList.toggle('locked-by-day', !partReached(Number(match[1])));
    });
  }

  // -------------------------------------------------------------------------
  // Day cards
  // -------------------------------------------------------------------------
  function cardParts(day) {
    const card = document.getElementById('day-card-' + day);
    if (!card) return null;
    const content = card.querySelector(':scope > div.flex-1');
    if (!content) return null;
    let chip = document.getElementById('day-status-' + day);
    if (!chip) {
      chip = document.createElement('span');
      chip.id = 'day-status-' + day;
      chip.className = 'px-2 py-0.5 rounded-full text-xs font-extrabold';
      const dateEl = document.getElementById('day-date-' + day);
      if (dateEl && dateEl.parentElement) dateEl.parentElement.appendChild(chip);
    }
    let lockNote = document.getElementById('day-lock-note-' + day);
    if (!lockNote) {
      lockNote = document.createElement('div');
      lockNote.id = 'day-lock-note-' + day;
      lockNote.className = 'day-lock-note hidden';
      content.children[0].after(lockNote);
    }
    const check = document.getElementById('day-check-' + day);
    let lockMark = document.getElementById('day-lock-mark-' + day);
    if (!lockMark && check) {
      lockMark = document.createElement('span');
      lockMark.id = 'day-lock-mark-' + day;
      lockMark.className = 'day-lock-mark hidden';
      lockMark.setAttribute('aria-hidden', 'true');
      lockMark.textContent = '🔒';
      check.before(lockMark);
    }
    let panel = document.getElementById('day-check-panel-' + day);
    if (!panel) {
      panel = document.createElement('div');
      panel.id = 'day-check-panel-' + day;
      panel.className = 'day-check-panel mt-3 rounded-xl border-2 border-amber-300 bg-amber-50/40 overflow-hidden';
      content.appendChild(panel);
    }
    return { card, content, chip, lockNote, lockMark, panel };
  }

  // The day a trainee still has to finish before this one can open
  function blockingDay(tr, day) {
    for (let earlier = 1; earlier < day; earlier++) {
      if (dayStatus(tr, earlier) !== 'completed') return earlier;
    }
    return day > 1 ? day - 1 : 1;
  }

  function setLocked(parts, day, locked, tr) {
    parts.card.classList.toggle('day-card-locked', locked);
    const check = document.getElementById('day-check-' + day);
    if (check) check.classList.toggle('day-check-suppressed', locked);
    if (parts.lockMark) parts.lockMark.classList.toggle('hidden', !locked);
    Array.from(parts.content.children).forEach((child, idx) => {
      if (idx === 0 || child === parts.lockNote) return;
      child.classList.toggle('locked-by-day', locked);
    });
    parts.lockNote.classList.toggle('hidden', !locked);
    if (locked) {
      parts.lockNote.innerHTML = day === 1
        ? '🔒 <strong>Day 1 is locked</strong> until you have joined the cohort.'
        : `🔒 <strong>Locked until Day ${blockingDay(tr, day)} is complete.</strong> Pass that day's quiz and submit its assignment to open this one.`;
    }
  }

  function render() {
    const tr = activeTrainee();
    const trainee = signedInTrainee();
    for (let day = 1; day <= TOTAL_DAYS; day++) {
      const parts = cardParts(day);
      if (!parts) continue;
      if (!currentSession || !tr) {
        parts.chip.className = 'hidden';
        parts.panel.classList.add('hidden');
        parts.card.classList.remove('day-card-current');
        setLocked(parts, day, false, null);
        continue;
      }
      const status = dayStatus(tr, day);
      const [label, cls] = STATUS_CHIP[status];
      parts.chip.className = `px-2.5 py-1 rounded-full text-sm font-extrabold ${cls}`;
      parts.chip.textContent = label;
      const locked = trainee && status === 'locked';
      parts.card.classList.toggle('day-card-current', trainee && (status === 'open' || status === 'rework'));
      setLocked(parts, day, locked, tr);
      parts.panel.classList.toggle('hidden', locked);
      if (!locked) renderPanel(parts.panel, tr, day, trainee);
    }
    renderPath(tr, trainee);
    applyDeckLocks();
    leaveTrainerSections();
    if (trainee && tr && !landedOnCurrentDay) {
      landedOnCurrentDay = true;
      scrollToCurrentDay(tr);
    }
  }

  function currentDay(tr) {
    for (let day = 1; day <= TOTAL_DAYS; day++) {
      const status = dayStatus(tr, day);
      if (status === 'open' || status === 'rework') return day;
    }
    for (let day = TOTAL_DAYS; day >= 1; day--) {
      if (dayStatus(tr, day) !== 'locked') return day;
    }
    return 1;
  }

  function scrollToCurrentDay(tr) {
    const day = currentDay(tr);
    const card = document.getElementById('day-card-' + day);
    if (!card) return;
    const tab1 = document.getElementById('tab-1');
    if (tab1 && tab1.classList.contains('hidden')) return;
    setTimeout(() => card.scrollIntoView({ behavior: 'smooth', block: 'start' }), 300);
  }

  function scrollToDay(day) {
    const card = document.getElementById('day-card-' + day);
    if (!card) return;
    if (card.classList.contains('hidden')) filterCurriculumWeek('all');
    card.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // Twenty day tiles so a trainee can see finished, open, and still-locked days
  function renderPath(tr, trainee) {
    const container = document.getElementById('curriculum-container');
    if (!container) return;
    let bar = document.getElementById('trainee-day-path');
    if (!bar) {
      bar = document.createElement('nav');
      bar.id = 'trainee-day-path';
      bar.className = 'hidden no-print bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5';
      bar.setAttribute('aria-label', 'Course days');
      container.before(bar);
    }
    if (!trainee || !tr) {
      bar.classList.add('hidden');
      return;
    }
    bar.classList.remove('hidden');
    const here = currentDay(tr);
    const hereStatus = dayStatus(tr, here);
    const headline = hereStatus === 'completed'
      ? 'All 20 days are complete.'
      : hereStatus === 'locked'
        ? 'Your days stay locked until each earlier day is finished.'
        : `You are on <strong>Day ${here}</strong>. Later days stay visible, and locked, until you finish the one before them.`;
    const cells = [];
    for (let day = 1; day <= TOTAL_DAYS; day++) {
      const status = dayStatus(tr, day);
      const name = status === 'locked' ? 'Locked' : status === 'completed' ? 'Done' : status === 'rework' ? 'Rework' : 'Open';
      cells.push(`<button type="button" class="day-path-cell day-path-${status}" onclick="TMDCourse.focusDay(${day})" title="Day ${day}: ${name}"><span class="day-path-num">${day}</span></button>`);
    }
    bar.innerHTML = `
      <div class="flex flex-wrap items-end justify-between gap-3 mb-4">
        <div>
          <div class="text-xs font-extrabold uppercase tracking-wider text-amber-700">Your course</div>
          <p class="text-base text-slate-800 mt-1">${headline}</p>
        </div>
        <div class="flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600">
          <span><i class="day-path-swatch day-path-completed"></i>Done</span>
          <span><i class="day-path-swatch day-path-open"></i>Open</span>
          <span><i class="day-path-swatch day-path-locked"></i>Locked</span>
        </div>
      </div>
      <div class="day-path-grid">${cells.join('')}</div>`;
  }

  // -------------------------------------------------------------------------
  // The "Daily check" panel in each day card
  // -------------------------------------------------------------------------
  function renderPanel(panel, tr, day, trainee, force) {
    const rec = dayRecord(tr, day);
    const quiz = rec.quiz || {};
    const assignment = rec.assignment || {};
    const brief = (courseDays[String(day)] || {}).assignment || null;
    const quizArea = panel.querySelector('.quiz-area');
    const assignArea = panel.querySelector('.assignment-area');

    // Rebuild the frame only once; keep an attempt or a half-written answer in place
    if (!quizArea || !assignArea) {
      panel.innerHTML = `
        <div class="px-4 py-3 bg-amber-100/70 border-b border-amber-200 flex flex-wrap items-center justify-between gap-2">
          <span class="font-extrabold text-slate-900 text-sm">🎯 Day ${day} check: quiz + assignment</span>
          <span class="day-summary text-sm text-slate-700"></span>
        </div>
        <div class="grid grid-cols-1 xl:grid-cols-2 gap-0 xl:divide-x divide-amber-200">
          <div class="quiz-area p-4 space-y-3 text-sm"></div>
          <div class="assignment-area p-4 space-y-3 text-sm border-t xl:border-t-0 border-amber-200"></div>
        </div>
        <div class="trainer-day-actions"></div>`;
    }
    panel.querySelector('.day-summary').innerHTML = summaryLine(rec);

    const qState = quizState[day] || {};
    if (!(trainee && (qState.attempt || qState.busy))) {
      panel.querySelector('.quiz-area').innerHTML = trainee ? traineeQuizHtml(day, quiz, qState) : trainerQuizHtml(quiz);
    }
    // A live update must not wipe an assignment the trainee is writing or uploading
    const aState = assignmentState[day] || {};
    const assignEl = panel.querySelector('.assignment-area');
    const midEdit = trainee && aState.editing && (aState.busy || assignEl.contains(document.activeElement));
    if (force || !midEdit) {
      if (trainee && aState.editing) rememberText(day);
      assignEl.innerHTML = assignmentHtml(day, assignment, brief, trainee, aState);
    }
    const actionsEl = panel.querySelector('.trainer-day-actions');
    if (force || !actionsEl.contains(document.activeElement)) {
      actionsEl.innerHTML = trainee ? '' : trainerActionsHtml(tr, day, rec);
    }
  }

  function summaryLine(rec) {
    const bits = [];
    if (rec.quiz && rec.quiz.attempts) bits.push(`Quiz best ${rec.quiz.bestPct || 0}%${rec.quiz.passedAt ? ' ✓' : ''}`);
    else bits.push('Quiz not attempted');
    const a = rec.assignment;
    if (a && a.submittedAt) bits.push({ submitted: 'Assignment submitted', approved: 'Assignment approved ✓', rework: 'Assignment needs rework' }[a.status] || 'Assignment submitted');
    else bits.push('Assignment not submitted');
    return escapeHtml(bits.join(' · '));
  }

  function passMark() {
    return (typeof cohortConfig === 'object' && cohortConfig.quizPassPct) || 80;
  }

  function traineeQuizHtml(day, quiz, qState) {
    const header = `<div class="font-extrabold text-slate-900 text-base">1. Daily quiz</div>`;
    if (qState.result) return header + quizResultHtml(day, qState.result);
    const passed = !!quiz.passedAt;
    return `${header}
      <p class="text-slate-700">${passed
        ? `✅ Passed — best score <strong>${quiz.bestPct}%</strong>. You can retake it any time to practise.`
        : `Answer a short set of questions on today's content. Pass mark: <strong>${passMark()}%</strong>. Unlimited attempts.`}</p>
      ${quiz.attempts ? `<p class="text-slate-500">${quiz.attempts} attempt(s) · last score ${quiz.lastPct}%</p>` : ''}
      <button type="button" onclick="TMDCourse.startQuiz(${day})" class="px-4 py-2.5 rounded-lg ${passed ? 'bg-slate-200 hover:bg-slate-300 text-slate-900' : 'bg-amber-500 hover:bg-amber-600 text-slate-950'} font-bold">
        ${quiz.attempts ? 'Retake quiz' : 'Start quiz'}
      </button>`;
  }

  function attemptHtml(day, attempt) {
    return `<div class="font-extrabold text-slate-900 text-base">1. Daily quiz</div>
      <form class="space-y-4" onsubmit="event.preventDefault(); TMDCourse.submitQuiz(${day});">
        ${attempt.questions.map((q, i) => `
          <fieldset class="space-y-2">
            <legend class="font-bold text-slate-900">${i + 1}. ${escapeHtml(q.q)}</legend>
            ${q.options.map((opt, o) => `
              <label class="flex items-start gap-2.5 p-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 cursor-pointer">
                <input type="radio" name="dq-${day}-${i}" value="${o}" class="mt-1 accent-amber-500">
                <span>${escapeHtml(opt)}</span>
              </label>`).join('')}
          </fieldset>`).join('')}
        <div class="flex flex-wrap gap-2">
          <button type="submit" class="px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold">Submit answers</button>
          <button type="button" onclick="TMDCourse.cancelQuiz(${day})" class="px-4 py-2.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold">Cancel</button>
        </div>
      </form>`;
  }

  function quizResultHtml(day, result) {
    const attempt = result.attempt;
    return `
      <div class="p-3 rounded-lg ${result.passed ? 'bg-emerald-50 border border-emerald-300 text-emerald-900' : 'bg-rose-50 border border-rose-300 text-rose-900'}">
        <div class="font-extrabold text-base">${result.passed ? '✅ Passed' : 'Not yet'} — ${result.score} / ${result.total} (${result.pct}%)</div>
        <div>${result.passed
          ? (result.dayCompleted ? `Day ${day} is complete.` : 'Now submit the assignment to complete the day.')
          : `You need ${result.passPct}%. Review the explanations below and try again.`}</div>
      </div>
      <ol class="space-y-3">
        ${attempt.questions.map((q, i) => {
          const r = result.results[i];
          const chosen = result.answers[i];
          return `<li class="p-3 rounded-lg border ${r.correct ? 'border-emerald-300 bg-white' : 'border-rose-300 bg-white'}">
            <div class="font-bold text-slate-900">${r.correct ? '✅' : '❌'} ${i + 1}. ${escapeHtml(q.q)}</div>
            ${!r.correct ? `<div class="mt-1 text-slate-700">Your answer: ${chosen >= 0 ? escapeHtml(q.options[chosen]) : '<em>none</em>'}</div>` : ''}
            <div class="mt-1 text-emerald-800"><strong>Correct:</strong> ${escapeHtml(q.options[r.correctOption])}</div>
            ${r.exp ? `<div class="mt-1 text-slate-600">${escapeHtml(r.exp)}</div>` : ''}
            ${r.source ? `<div class="mt-1 text-xs text-slate-500">Source: ${escapeHtml(r.source)}</div>` : ''}
          </li>`;
        }).join('')}
      </ol>
      <button type="button" onclick="TMDCourse.closeResult(${day})" class="px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-amber-400 font-bold">Done</button>`;
  }

  function trainerQuizHtml(quiz) {
    return `<div class="font-extrabold text-slate-900 text-base">1. Daily quiz</div>
      <p class="text-slate-700">${quiz.attempts
        ? `${quiz.passedAt ? '✅ Passed' : 'Not passed yet'} · best ${quiz.bestPct}% · last ${quiz.lastPct}% · ${quiz.attempts} attempt(s)`
        : 'Not attempted yet.'}</p>`;
  }

  function filesListHtml(files) {
    if (!files || !files.length) return '';
    return `<ul class="space-y-1">${files.map(f => `
      <li><button type="button" onclick="TMDCourse.openFile(this.dataset.path)" data-path="${escapeHtml(f.path)}" class="text-teal-700 hover:text-teal-900 underline font-semibold">📎 ${escapeHtml(f.name)}</button>
        <span class="text-slate-500">${f.size ? `(${Math.max(1, Math.round(f.size / 1024))} KB)` : ''}</span></li>`).join('')}</ul>`;
  }

  function assignmentHtml(day, assignment, brief, trainee, aState) {
    const title = brief && brief.title ? brief.title : `Day ${day} assignment`;
    const briefHtml = brief
      ? `<p class="text-slate-800 whitespace-pre-line">${escapeHtml(brief.brief || '')}</p>
         ${brief.deliverable ? `<p class="text-slate-700"><strong>Submit:</strong> ${escapeHtml(brief.deliverable)}</p>` : ''}`
      : `<p class="text-slate-700">Submit the <strong>Daily Deliverable</strong> shown above for this day.</p>`;
    const statusHtml = assignment.submittedAt ? `
      <div class="p-3 rounded-lg ${assignment.status === 'approved' ? 'bg-emerald-50 border border-emerald-300' : assignment.status === 'rework' ? 'bg-rose-50 border border-rose-300' : 'bg-white border border-slate-300'}">
        <div class="font-bold">${{ submitted: '📨 Submitted — waiting for review', approved: '✅ Approved', rework: '↩ Needs rework' }[assignment.status] || 'Submitted'}
          <span class="font-normal text-slate-500">· ${formatShortDateTime(assignment.submittedAt)}</span></div>
        ${window.TMDMarking && TMDMarking.currentMarking(assignment)
          ? TMDMarking.breakdownHtml(assignment)
          : (assignment.feedback ? `<div class="mt-1 text-slate-800 whitespace-pre-line"><strong>Trainer feedback:</strong> ${escapeHtml(assignment.feedback)}</div>` : '')}
        ${assignment.text ? `<div class="mt-2 text-slate-700 whitespace-pre-line">${escapeHtml(assignment.text)}</div>` : ''}
        <div class="mt-2">${filesListHtml(assignment.files)}</div>
      </div>` : '';

    const header = `<div class="font-extrabold text-slate-900 text-base">2. ${escapeHtml(title)}</div>`;
    if (!trainee) return header + briefHtml + (statusHtml || '<p class="text-slate-500">Not submitted yet.</p>');

    const canSubmit = !assignment.submittedAt || assignment.status !== 'approved';
    if (!aState.editing) {
      return header + briefHtml + statusHtml + (canSubmit ? `
        <button type="button" onclick="TMDCourse.editAssignment(${day})" class="px-4 py-2.5 rounded-lg ${assignment.submittedAt ? 'bg-slate-200 hover:bg-slate-300 text-slate-900' : 'bg-amber-500 hover:bg-amber-600 text-slate-950'} font-bold">
          ${assignment.submittedAt ? 'Resubmit' : 'Write / upload assignment'}
        </button>` : '');
    }
    const accepts = (brief && brief.accepts && brief.accepts.length) ? brief.accepts.map(a => '.' + a).join(',') : ACCEPTED_FILES;
    const needsFile = !!(brief && brief.requiresFile);
    return header + briefHtml + `
      <form class="space-y-3" onsubmit="event.preventDefault(); TMDCourse.submitAssignment(${day});">
        <label class="block">
          <span class="block font-bold text-slate-700 mb-1">Your answer / notes</span>
          <textarea id="assign-text-${day}" rows="5" maxlength="10000" class="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm">${escapeHtml(aState.text != null ? aState.text : (assignment.text || ''))}</textarea>
        </label>
        <label class="block">
          <span class="block font-bold text-slate-700 mb-1">Files ${needsFile ? '(required)' : '(optional)'} — PDF, Word, PNG, JPG or DWG, up to 25 MB each</span>
          <input type="file" multiple accept="${accepts}" onchange="TMDCourse.pickFiles(${day}, this)" class="block w-full text-sm">
        </label>
        <ul class="space-y-1">${(aState.files || []).map((f, i) => `
          <li class="flex items-center gap-2">📎 ${escapeHtml(f.name)} <span class="text-slate-500">(${Math.max(1, Math.round(f.size / 1024))} KB)</span>
            <button type="button" onclick="TMDCourse.removeFile(${day}, ${i})" class="text-rose-700 underline">remove</button></li>`).join('')}</ul>
        ${aState.progress != null ? `<div class="w-full h-2 bg-slate-200 rounded-full overflow-hidden"><div class="h-full bg-amber-500" style="width:${Math.round(aState.progress * 100)}%"></div></div>` : ''}
        <div class="flex flex-wrap gap-2">
          <button type="submit" ${aState.busy ? 'disabled' : ''} class="px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-600 disabled:opacity-60 text-slate-950 font-bold">${aState.busy ? 'Submitting…' : 'Submit assignment'}</button>
          <button type="button" ${aState.busy ? 'disabled' : ''} onclick="TMDCourse.cancelAssignment(${day})" class="px-4 py-2.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold">Cancel</button>
        </div>
      </form>`;
  }

  function trainerActionsHtml(tr, day, rec) {
    const actions = [];
    if (!rec.unlockedAt) {
      actions.push(`<button type="button" onclick="TMDCourse.unlockDay('${tr.id}', ${day})" class="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-amber-400 font-bold">🔓 Unlock Day ${day} for ${escapeHtml(tr.name)}</button>`);
    }
    const a = rec.assignment;
    if (a && a.submittedAt) {
      actions.push(`
        <div class="flex-1 min-w-[260px] space-y-2">
          <label class="block font-bold text-slate-700">Feedback to ${escapeHtml(tr.name)}</label>
          <textarea id="review-feedback-${tr.id}-${day}" rows="2" class="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm" placeholder="What's good, what to fix">${escapeHtml(a.feedback || '')}</textarea>
          <div class="flex flex-wrap gap-2">
            <button type="button" onclick="TMDCourse.review('${tr.id}', ${day}, 'approved')" class="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold">✅ Approve</button>
            <button type="button" onclick="TMDCourse.review('${tr.id}', ${day}, 'rework')" class="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold">↩ Needs rework</button>
            ${window.TMDMarking ? TMDMarking.buttonHtml(tr.id, day, a).replace('px-2.5 py-1 rounded-md', 'px-4 py-2 rounded-lg').replace('text-xs', '') : ''}
          </div>
        </div>`);
    }
    if (!actions.length) return '';
    return `<div class="px-4 py-3 bg-slate-50 border-t border-amber-200 flex flex-wrap items-end gap-3 text-sm">${actions.join('')}</div>`;
  }

  // -------------------------------------------------------------------------
  // Actions
  // -------------------------------------------------------------------------
  function rerenderDay(day) {
    const tr = activeTrainee();
    const parts = cardParts(day);
    if (tr && parts) renderPanel(parts.panel, tr, day, signedInTrainee(), true);
  }

  async function startQuiz(day) {
    quizState[day] = { busy: true };
    const area = document.querySelector(`#day-check-panel-${day} .quiz-area`);
    if (area) area.innerHTML = '<p class="text-slate-500">Loading questions…</p>';
    try {
      const attempt = await TMDCloud.startDailyQuiz(day);
      quizState[day] = { attempt };
      if (area) area.innerHTML = attemptHtml(day, attempt);
    } catch (err) {
      quizState[day] = {};
      rerenderDay(day);
      showToast(`⚠️ ${err.message}`);
    }
  }

  async function submitQuiz(day) {
    const state = quizState[day];
    if (!state || !state.attempt) return;
    const answers = state.attempt.questions.map((_, i) => {
      const sel = document.querySelector(`input[name="dq-${day}-${i}"]:checked`);
      return sel ? Number(sel.value) : -1;
    });
    const unanswered = answers.filter(a => a < 0).length;
    if (unanswered && !confirm(`${unanswered} question(s) unanswered. Submit anyway?`)) return;
    state.busy = true;
    try {
      const result = await TMDCloud.submitDailyQuiz(state.attempt.attemptId, answers);
      quizState[day] = { result: { ...result, attempt: state.attempt, answers } };
      if (result.dayCompleted) {
        showToast(day < TOTAL_DAYS ? `🎉 Day ${day} complete — Day ${day + 1} is now open` : '🎉 All 20 days complete!');
      } else if (result.passed) {
        showToast('✅ Quiz passed');
      }
    } catch (err) {
      state.busy = false;
      showToast(`⚠️ ${err.message}`);
      return;
    }
    rerenderDay(day);
  }

  function cancelQuiz(day) {
    quizState[day] = {};
    rerenderDay(day);
  }

  function closeResult(day) {
    quizState[day] = {};
    rerenderDay(day);
  }

  function editAssignment(day) {
    assignmentState[day] = { editing: true, files: [] };
    rerenderDay(day);
    const text = document.getElementById('assign-text-' + day);
    if (text) text.focus();
  }

  function rememberText(day) {
    const text = document.getElementById('assign-text-' + day);
    if (text && assignmentState[day]) assignmentState[day].text = text.value;
  }

  function pickFiles(day, input) {
    const state = assignmentState[day];
    if (!state) return;
    rememberText(day);
    const picked = Array.from(input.files || []);
    const tooBig = picked.filter(f => f.size >= 25 * 1024 * 1024);
    if (tooBig.length) showToast(`⚠️ ${tooBig.map(f => f.name).join(', ')} is over 25 MB`);
    state.files = state.files.concat(picked.filter(f => f.size < 25 * 1024 * 1024)).slice(0, MAX_FILES);
    rerenderDay(day);
  }

  function removeFile(day, index) {
    const state = assignmentState[day];
    if (!state) return;
    rememberText(day);
    state.files.splice(index, 1);
    rerenderDay(day);
  }

  function cancelAssignment(day) {
    assignmentState[day] = {};
    rerenderDay(day);
  }

  async function submitAssignment(day) {
    const state = assignmentState[day];
    const tr = activeTrainee();
    if (!state || !tr || state.busy) return;
    rememberText(day);
    const text = (state.text || '').trim();
    const brief = (courseDays[String(day)] || {}).assignment || {};
    if (brief.requiresFile && !state.files.length) { showToast('⚠️ This assignment needs at least one file.'); return; }
    if (!text && !state.files.length) { showToast('⚠️ Write your answer or attach a file first.'); return; }

    state.busy = true;
    state.progress = state.files.length ? 0 : null;
    rerenderDay(day);
    try {
      const uploaded = [];
      for (let i = 0; i < state.files.length; i++) {
        uploaded.push(await TMDCloud.uploadAssignmentFile(tr.id, day, state.files[i], fraction => {
          state.progress = (i + fraction) / state.files.length;
          const bar = document.querySelector(`#day-check-panel-${day} .assignment-area .bg-amber-500[style]`);
          if (bar) bar.style.width = `${Math.round(state.progress * 100)}%`;
        }));
      }
      const result = await TMDCloud.submitAssignment(day, { text, files: uploaded });
      assignmentState[day] = {};
      showToast(result.dayCompleted
        ? (day < TOTAL_DAYS ? `🎉 Day ${day} complete — Day ${day + 1} is now open` : '🎉 All 20 days complete!')
        : '📨 Assignment submitted');
    } catch (err) {
      state.busy = false;
      state.progress = null;
      showToast(`⚠️ ${err.message}`);
    }
    rerenderDay(day);
  }

  async function openFile(path) {
    try {
      window.open(await TMDCloud.fileUrl(path), '_blank', 'noopener');
    } catch (err) {
      showToast(`⚠️ ${err.message}`);
    }
  }

  async function unlockDay(uid, day) {
    if (!isTrainerLoggedIn()) return;
    try {
      await TMDCloud.updateDay(uid, day, { unlockedAt: TMDCloud.NOW, unlockedBy: currentSession.email });
      await TMDCloud.logActivity(uid, 'trainer', `Trainer unlocked Day ${day}`);
      showToast(`🔓 Day ${day} unlocked`);
    } catch (err) {
      showToast(`⚠️ ${err.message}`);
    }
  }

  async function review(uid, day, status, boxId) {
    if (!isTrainerLoggedIn()) return;
    const box = document.getElementById(boxId || `review-feedback-${uid}-${day}`);
    const feedback = box ? box.value.trim() : '';
    if (status === 'rework' && !feedback) { showToast('⚠️ Add feedback so the trainee knows what to fix.'); return; }
    try {
      await TMDCloud.updateDay(uid, day, {
        assignment: { status, feedback, reviewedAt: TMDCloud.NOW, reviewedBy: currentSession.email }
      });
      await TMDCloud.logActivity(uid, 'trainer', `Day ${day} assignment ${status === 'approved' ? 'approved' : 'sent back for rework'}`);
      showToast(status === 'approved' ? `✅ Day ${day} assignment approved` : `↩ Day ${day} sent back for rework`);
    } catch (err) {
      showToast(`⚠️ ${err.message}`);
    }
  }

  // -------------------------------------------------------------------------
  // Hook-up
  // -------------------------------------------------------------------------
  function renderCourseDays() {
    if (currentSession && !stopCourseDaysWatch && window.TMDCloud) {
      stopCourseDaysWatch = TMDCloud.watchCourseDays(days => {
        courseDays = days;
        render();
        if (window.TMDToday) window.TMDToday.render();
      });
    } else if (!currentSession && stopCourseDaysWatch) {
      stopCourseDaysWatch();
      stopCourseDaysWatch = null;
      courseDays = {};
      landedOnCurrentDay = false;
      Object.keys(quizState).forEach(k => delete quizState[k]);
      Object.keys(assignmentState).forEach(k => delete assignmentState[k]);
    }
    render();
  }

  const style = document.createElement('style');
  style.textContent = '.locked-by-day{display:none!important}';
  document.head.appendChild(style);

  guardSlides();
  guardTrainerSections();

  window.renderCourseDays = renderCourseDays;
  window.TMDCourse = {
    startQuiz, submitQuiz, cancelQuiz, closeResult,
    editAssignment, pickFiles, removeFile, cancelAssignment, submitAssignment, openFile,
    unlockDay, review, focusDay: scrollToDay, dayStatus, courseDays: () => courseDays
  };
})();
