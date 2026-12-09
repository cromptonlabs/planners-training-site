// TMD Training Hub — trainer tools in Tab 10: review queue, day-by-day grid,
// course content import and the question / assignment editor.
// Uses the page globals from index.html and TMDCourse from js/course-days.js.
(function () {
  'use strict';

  const TOTAL_DAYS = 20;

  function listedTrainees() {
    return hubState.trainees.filter(t => t.id !== PLACEHOLDER_TRAINEE_ID);
  }

  function dayTitle(day) {
    const content = window.TMDCourse ? TMDCourse.courseDays()[String(day)] : null;
    if (content && content.title) return content.title;
    const preset = DAY_SLIDE_PRESETS.find(p => p.day === day);
    return preset ? preset.title : `Day ${day}`;
  }

  // -------------------------------------------------------------------------
  // Sections added to Tab 10
  // -------------------------------------------------------------------------
  function ensureSections() {
    let queue = document.getElementById('review-queue-section');
    if (queue) return;
    const tab10 = document.getElementById('tab-10');
    const banner = tab10 && tab10.children[0];
    if (!banner) return;
    queue = document.createElement('div');
    queue.id = 'review-queue-section';
    queue.className = 'trainer-only-btn bg-white rounded-xl shadow-sm border-2 border-amber-300 overflow-hidden';
    const grid = document.createElement('div');
    grid.id = 'day-grid-section';
    grid.className = 'trainer-only-btn bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden';
    banner.after(queue, grid);
  }

  function renderReviewQueue() {
    ensureSections();
    const queue = document.getElementById('review-queue-section');
    const grid = document.getElementById('day-grid-section');
    if (!queue || !grid) return;
    const isTrainer = isTrainerLoggedIn();
    queue.classList.toggle('hidden', !isTrainer);
    grid.classList.toggle('hidden', !isTrainer);
    if (!isTrainer) return;

    const items = [];
    listedTrainees().forEach(tr => {
      for (let day = 1; day <= TOTAL_DAYS; day++) {
        const a = tr.days && tr.days[String(day)] && tr.days[String(day)].assignment;
        if (a && a.status === 'submitted') items.push({ tr, day, a });
      }
    });
    items.sort((x, y) => String(x.a.submittedAt).localeCompare(String(y.a.submittedAt)));

    const badge = document.getElementById('nav-review-count') || (() => {
      const nav = document.getElementById('nav-tab-10');
      if (!nav) return null;
      const span = document.createElement('span');
      span.id = 'nav-review-count';
      span.className = 'ml-auto px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 text-xs font-black';
      nav.appendChild(span);
      return span;
    })();
    if (badge) {
      badge.textContent = items.length ? String(items.length) : '';
      badge.classList.toggle('hidden', !items.length);
    }

    // Leave the queue alone while the trainer is typing feedback in it
    if (!queue.contains(document.activeElement)) {
      queue.innerHTML = `
        <div class="px-5 py-4 bg-amber-100 border-b border-amber-200 flex flex-wrap items-center justify-between gap-2">
          <h3 class="font-extrabold text-base text-slate-900">📨 Assignments waiting for review <span class="ml-1 px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 text-sm">${items.length}</span></h3>
          <span class="text-sm text-slate-600">Oldest first. Approving doesn't change unlocks — trainees move on once the quiz is passed and the work is in.</span>
        </div>
        ${items.length ? `<div class="divide-y divide-slate-200">${items.map(reviewItemHtml).join('')}</div>`
          : '<p class="p-5 text-sm text-slate-500">Nothing waiting. New submissions appear here as soon as trainees send them.</p>'}`;
    }

    grid.innerHTML = dayGridHtml();
    renderContentStatus();
  }

  function reviewItemHtml({ tr, day, a }) {
    const boxId = `queue-feedback-${tr.id}-${day}`;
    const text = a.text || '';
    return `
      <div class="p-5 grid grid-cols-1 lg:grid-cols-2 gap-4 text-sm">
        <div class="space-y-2">
          <div class="font-extrabold text-slate-900 text-base">${escapeHtml(tr.name)} · Day ${day}</div>
          <div class="text-slate-600">${escapeHtml(dayTitle(day))}</div>
          <div class="text-slate-500">Submitted ${formatShortDateTime(a.submittedAt)}${a.history && a.history.length ? ` · resubmission #${a.history.length}` : ''}</div>
          ${text ? `<div class="p-3 rounded-lg bg-slate-50 border border-slate-200 text-slate-800 whitespace-pre-line max-h-56 overflow-y-auto">${escapeHtml(text)}</div>` : ''}
          ${(a.files || []).map(f => `
            <button type="button" onclick="TMDCourse.openFile(this.dataset.path)" data-path="${escapeHtml(f.path)}" class="block text-teal-700 hover:text-teal-900 underline font-semibold">📎 ${escapeHtml(f.name)}</button>`).join('')}
          <button type="button" onclick="TMDReview.openDay('${tr.id}', ${day})" class="text-slate-700 underline">Open Day ${day} for ${escapeHtml(tr.name)} →</button>
        </div>
        <div class="space-y-2">
          <label for="${boxId}" class="block font-bold text-slate-700">Feedback</label>
          <textarea id="${boxId}" rows="4" class="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg" placeholder="What's good, what to fix"></textarea>
          <div class="flex flex-wrap gap-2">
            <button type="button" onclick="TMDCourse.review('${tr.id}', ${day}, 'approved', '${boxId}')" class="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold">✅ Approve</button>
            <button type="button" onclick="TMDCourse.review('${tr.id}', ${day}, 'rework', '${boxId}')" class="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold">↩ Needs rework</button>
          </div>
        </div>
      </div>`;
  }

  const CELL = {
    locked: ['🔒', 'bg-slate-100 text-slate-400'],
    open: ['·', 'bg-white text-slate-500 border border-amber-300'],
    quiz: ['Q✓', 'bg-sky-100 text-sky-900'],
    submitted: ['📨', 'bg-amber-200 text-amber-950'],
    rework: ['↩', 'bg-rose-200 text-rose-900'],
    done: ['✓', 'bg-emerald-200 text-emerald-900'],
    approved: ['✓✓', 'bg-emerald-600 text-white']
  };

  function cellState(rec) {
    if (!rec || !rec.unlockedAt) return 'locked';
    const a = rec.assignment;
    if (a && a.status === 'rework') return 'rework';
    if (rec.completedAt) return a && a.status === 'approved' ? 'approved' : 'done';
    if (a && a.status === 'submitted') return 'submitted';
    if (rec.quiz && rec.quiz.passedAt) return 'quiz';
    return 'open';
  }

  function dayGridHtml() {
    const trainees = listedTrainees();
    const head = Array.from({ length: TOTAL_DAYS }, (_, i) => `<th class="px-1 py-2 text-center font-bold text-slate-600">${i + 1}</th>`).join('');
    const rows = trainees.map(tr => {
      const cells = Array.from({ length: TOTAL_DAYS }, (_, i) => {
        const day = i + 1;
        const rec = tr.days && tr.days[String(day)];
        const state = cellState(rec);
        const [label, cls] = CELL[state];
        const quiz = rec && rec.quiz && rec.quiz.attempts ? ` · quiz best ${rec.quiz.bestPct}%` : '';
        return `<td class="p-0.5"><button type="button" onclick="TMDReview.openDay('${tr.id}', ${day})"
          title="Day ${day}: ${state}${quiz}" class="w-9 h-9 rounded-md text-xs font-black ${cls}">${label}</button></td>`;
      }).join('');
      return `<tr><td class="pr-3 py-1 font-bold text-slate-900 whitespace-nowrap">${escapeHtml(tr.name)}</td>${cells}</tr>`;
    }).join('');
    const legend = [
      ['locked', 'Locked'], ['open', 'Open'], ['quiz', 'Quiz passed'], ['submitted', 'Waiting for review'],
      ['rework', 'Needs rework'], ['done', 'Complete'], ['approved', 'Complete & approved']
    ].map(([k, text]) => `<span class="inline-flex items-center gap-1.5"><span class="w-6 h-6 rounded text-[11px] font-black inline-flex items-center justify-center ${CELL[k][1]}">${CELL[k][0]}</span>${text}</span>`).join('');
    return `
      <div class="px-5 py-4 bg-slate-900 text-white">
        <h3 class="font-bold text-base">🗓️ Day-by-day progress</h3>
        <p class="text-sm text-slate-400 mt-0.5">Click a day to open it for that trainee — review the assignment or unlock the day.</p>
      </div>
      <div class="p-5 space-y-3 text-sm">
        ${trainees.length ? `<div class="overflow-x-auto"><table class="border-separate border-spacing-0"><thead><tr><th class="text-left pr-3 text-slate-600">Trainee</th>${head}</tr></thead><tbody>${rows}</tbody></table></div>`
          : '<p class="text-slate-500">No trainees yet.</p>'}
        <div class="flex flex-wrap gap-x-4 gap-y-2 text-slate-600">${legend}</div>
      </div>`;
  }

  function openDay(uid, day) {
    if (hubState.activeTraineeId !== uid) switchActiveTrainee(uid);
    switchTab('tab-1');
    if (typeof filterCurriculumWeek === 'function') filterCurriculumWeek('all');
    setTimeout(() => {
      const card = document.getElementById('day-card-' + day);
      if (card) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 150);
  }

  // -------------------------------------------------------------------------
  // Course content import
  // -------------------------------------------------------------------------
  function renderContentStatus() {
    const el = document.getElementById('content-status');
    if (!el || !window.TMDCourse) return;
    const days = TMDCourse.courseDays();
    const loaded = Object.keys(days).length;
    const reviewed = Object.values(days).filter(d => d.reviewed).length;
    el.innerHTML = `
      <div>Days loaded: <strong>${loaded} / ${TOTAL_DAYS}</strong> · reviewed: <strong>${reviewed} / ${TOTAL_DAYS}</strong></div>
      <div>Final exam key: <strong>${Array.isArray(finalExamKey) ? 'loaded' : 'not loaded'}</strong></div>`;
  }

  function validateQuestion(q, where) {
    const problems = [];
    if (!q || typeof q.q !== 'string' || !q.q.trim()) problems.push(`${where}: question text missing`);
    if (!q || !Array.isArray(q.options) || q.options.length < 2 || q.options.some(o => typeof o !== 'string' || !o.trim())) {
      problems.push(`${where}: needs at least 2 non-empty options`);
    } else if (!Number.isInteger(q.correct) || q.correct < 0 || q.correct >= q.options.length) {
      problems.push(`${where}: correct answer must be an option number from 0 to ${q.options.length - 1}`);
    }
    return problems;
  }

  function validateDays(days) {
    const problems = [];
    const seen = new Set();
    days.forEach((d, i) => {
      const where = `entry ${i + 1}`;
      if (!Number.isInteger(d.day) || d.day < 1 || d.day > TOTAL_DAYS) { problems.push(`${where}: day must be 1–20`); return; }
      if (seen.has(d.day)) problems.push(`day ${d.day} appears twice`);
      seen.add(d.day);
      if (!Array.isArray(d.questions) || !d.questions.length) problems.push(`day ${d.day}: no questions`);
      else d.questions.forEach((q, n) => problems.push(...validateQuestion(q, `day ${d.day} question ${n + 1}`)));
    });
    return problems;
  }

  function validateMarking(days) {
    const problems = [];
    const seen = new Set();
    days.forEach(d => {
      const where = `Day ${d.day}`;
      if (!Number.isInteger(d.day) || d.day < 1 || d.day > 20) { problems.push(`${where}: day must be 1–20`); return; }
      if (seen.has(d.day)) problems.push(`${where}: listed twice`);
      seen.add(d.day);
      const ids = new Set();
      let sum = 0;
      d.criteria.forEach((c, i) => {
        if (!c.id || ids.has(c.id)) problems.push(`${where} criterion ${i + 1}: missing or repeated id`);
        ids.add(c.id);
        if (!c.label) problems.push(`${where} criterion ${i + 1}: no label`);
        if (!(Number(c.points) > 0)) problems.push(`${where} criterion ${i + 1}: points must be above 0`);
        sum += Number(c.points) || 0;
      });
      if (sum !== 100) problems.push(`${where}: criteria add up to ${sum}, not 100`);
    });
    return problems;
  }

  async function importCourseContentFiles(event) {
    const input = event.target;
    const files = Array.from(input.files || []);
    input.value = '';
    if (!isTrainerLoggedIn() || !files.length) return;
    const statusEl = document.getElementById('content-status');
    const entries = [];
    const parts = [];
    let loadsFinalKey = false;

    for (const file of files) {
      let data;
      try {
        data = JSON.parse(await file.text());
      } catch (e) {
        showToast(`⚠️ ${file.name} is not valid JSON`);
        return;
      }
      if (data && Array.isArray(data.days) && data.days.length && data.days.every(d => d && Array.isArray(d.criteria))) {
        // marking.json: trainer-only marking guides and model answers
        const problems = validateMarking(data.days);
        if (problems.length) {
          statusEl.innerHTML = `<div class="text-rose-700"><strong>${escapeHtml(file.name)} not imported:</strong> ${escapeHtml(problems.slice(0, 6).join('; '))}${problems.length > 6 ? '…' : ''}</div>`;
          return;
        }
        data.days.forEach(d => {
          entries.push({
            path: `markingGuides/${d.day}`,
            data: {
              day: d.day,
              passMark: Number(d.passMark) || 70,
              criteria: d.criteria.map(c => ({ id: String(c.id), label: String(c.label || ''), points: Number(c.points) || 0, lookFor: String(c.lookFor || '') })),
              criticalFails: (d.criticalFails || []).map(String),
              modelAnswer: String(d.modelAnswer || ''),
              commentBank: (d.commentBank || []).map(String),
              checks: (d.checks || []).map(String),
              importedAt: TMDCloud.NOW
            }
          });
        });
        parts.push(`${data.days.length} marking guide(s)`);
      } else if (data && Array.isArray(data.days)) {
        const problems = validateDays(data.days);
        if (problems.length) {
          statusEl.innerHTML = `<div class="text-rose-700"><strong>${escapeHtml(file.name)} not imported:</strong> ${escapeHtml(problems.slice(0, 6).join('; '))}${problems.length > 6 ? '…' : ''}</div>`;
          return;
        }
        data.days.forEach(d => {
          entries.push({
            path: `courseDays/${d.day}`,
            data: { title: d.title || '', assignment: d.assignment || {}, questionCount: d.questions.length, reviewed: false, importedAt: TMDCloud.NOW }
          });
          entries.push({ path: `quizBank/${d.day}`, data: { questions: d.questions, updatedAt: TMDCloud.NOW } });
        });
        parts.push(`${data.days.length} day(s) of questions and briefs`);
      } else if (data && Array.isArray(data.questions) && data.questions.every(q => Number.isInteger(q.correct))) {
        if (data.questions.length !== quizData.length) {
          showToast(`⚠️ ${file.name} has ${data.questions.length} answers; the exam has ${quizData.length} questions`);
          return;
        }
        entries.push({
          path: 'quizBank/final',
          data: { passScore: data.passScore || 22, questions: data.questions.map(q => ({ correct: q.correct, exp: q.exp || '' })), updatedAt: TMDCloud.NOW }
        });
        parts.push('the final exam answer key');
        loadsFinalKey = true;
      } else {
        showToast(`⚠️ ${file.name} is not a course content file`);
        return;
      }
    }

    if (!confirm(`Import ${parts.join(' and ')}? This replaces what is already loaded for those days, and marks them as not yet reviewed.`)) return;
    try {
      await TMDCloud.importCourseContent(entries);
      if (loadsFinalKey) await loadFinalExamKey();
      showToast(`📚 Imported ${parts.join(' and ')}`);
      renderContentStatus();
    } catch (err) {
      showToast(`⚠️ ${err.message}`);
    }
  }

  // -------------------------------------------------------------------------
  // Content editor
  // -------------------------------------------------------------------------
  let editorDay = 1;
  let editorQuestions = [];

  function ensureEditor() {
    if (document.getElementById('content-editor-modal')) return;
    const modal = document.createElement('div');
    modal.id = 'content-editor-modal';
    modal.className = 'fixed inset-0 z-50 hidden bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 no-print';
    modal.innerHTML = `
      <div class="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-5xl w-full max-h-[92vh] flex flex-col overflow-hidden">
        <div class="hazard-stripe w-full"></div>
        <div class="px-6 py-4 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3">
          <div>
            <span class="text-xs font-extrabold uppercase tracking-widest text-teal-400">Course content</span>
            <h3 class="text-lg font-extrabold">Review daily quiz &amp; assignment</h3>
          </div>
          <div class="flex items-center gap-2">
            <select id="ce-day" onchange="TMDReview.loadEditorDay(Number(this.value))" class="px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-amber-300 font-bold text-sm"></select>
            <button type="button" onclick="TMDReview.closeEditor()" class="px-3 py-2 rounded-lg bg-slate-800 text-slate-300 hover:text-white font-bold">✕</button>
          </div>
        </div>
        <div id="ce-body" class="p-6 overflow-y-auto space-y-5 flex-1 text-sm"></div>
        <div class="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3 text-sm">
          <label class="inline-flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
            <input type="checkbox" id="ce-reviewed" class="w-5 h-5 accent-emerald-600"> I've reviewed this day's questions and brief
          </label>
          <div class="flex items-center gap-3">
            <span id="ce-status" class="text-slate-500"></span>
            <button type="button" onclick="TMDReview.saveEditorDay()" class="px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-black">💾 Save Day</button>
          </div>
        </div>
      </div>`;
    document.body.appendChild(modal);
  }

  function refreshDaySelect() {
    const days = window.TMDCourse ? TMDCourse.courseDays() : {};
    document.getElementById('ce-day').innerHTML = Array.from({ length: TOTAL_DAYS }, (_, i) => {
      const day = i + 1;
      const mark = days[String(day)] ? (days[String(day)].reviewed ? '✓ ' : '• ') : '○ ';
      return `<option value="${day}" ${day === editorDay ? 'selected' : ''}>${mark}Day ${day}</option>`;
    }).join('');
  }

  function openContentEditor() {
    if (!isTrainerLoggedIn()) return;
    ensureEditor();
    document.getElementById('content-editor-modal').classList.remove('hidden');
    loadEditorDay(editorDay);
  }

  function closeEditor() {
    document.getElementById('content-editor-modal').classList.add('hidden');
  }

  async function loadEditorDay(day) {
    editorDay = day;
    refreshDaySelect();
    const body = document.getElementById('ce-body');
    body.innerHTML = '<p class="text-slate-500">Loading…</p>';
    document.getElementById('ce-status').textContent = '';
    try {
      const bank = await TMDCloud.getQuizBank(day);
      editorQuestions = (bank && Array.isArray(bank.questions)) ? bank.questions.map(q => ({ ...q })) : [];
    } catch (err) {
      body.innerHTML = `<p class="text-rose-700">${escapeHtml(err.message)}</p>`;
      return;
    }
    const content = (TMDCourse.courseDays()[String(day)]) || {};
    document.getElementById('ce-reviewed').checked = !!content.reviewed;
    renderEditor(content);
  }

  const INPUT = 'w-full px-3 py-2 bg-white border border-slate-300 rounded-lg';

  function renderEditor(content) {
    const a = content.assignment || {};
    document.getElementById('ce-body').innerHTML = `
      <section class="space-y-3">
        <h4 class="font-extrabold text-base text-slate-900">Day ${editorDay} — ${escapeHtml(content.title || dayTitle(editorDay))}</h4>
        <label class="block"><span class="block font-bold text-slate-700 mb-1">Day title</span>
          <input id="ce-title" class="${INPUT}" value="${escapeHtml(content.title || dayTitle(editorDay))}"></label>
        <label class="block"><span class="block font-bold text-slate-700 mb-1">Assignment title</span>
          <input id="ce-a-title" class="${INPUT}" value="${escapeHtml(a.title || '')}"></label>
        <label class="block"><span class="block font-bold text-slate-700 mb-1">Assignment brief</span>
          <textarea id="ce-a-brief" rows="4" class="${INPUT}">${escapeHtml(a.brief || '')}</textarea></label>
        <label class="block"><span class="block font-bold text-slate-700 mb-1">What to submit</span>
          <input id="ce-a-deliverable" class="${INPUT}" value="${escapeHtml(a.deliverable || '')}"></label>
        <div class="flex flex-wrap items-center gap-4">
          <label class="inline-flex items-center gap-2 font-bold text-slate-800"><input type="checkbox" id="ce-a-file" ${a.requiresFile ? 'checked' : ''} class="w-5 h-5 accent-amber-500"> A file upload is required</label>
          <label class="inline-flex items-center gap-2"><span class="font-bold text-slate-700">Accepted types</span>
            <input id="ce-a-accepts" class="px-3 py-2 bg-white border border-slate-300 rounded-lg w-56" value="${escapeHtml((a.accepts || ['pdf', 'docx', 'png', 'jpg', 'dwg']).join(', '))}"></label>
        </div>
      </section>
      <section class="space-y-3">
        <div class="flex items-center justify-between">
          <h4 class="font-extrabold text-base text-slate-900">Question bank (${editorQuestions.length})</h4>
          <button type="button" onclick="TMDReview.addQuestion()" class="px-3 py-2 rounded-lg bg-slate-900 text-amber-400 font-bold">+ Add question</button>
        </div>
        <p class="text-slate-500">Each attempt draws a random set from this bank. Keep at least as many questions as the "questions per attempt" setting.</p>
        <div id="ce-questions" class="space-y-4">${editorQuestions.map(questionEditorHtml).join('') || '<p class="text-slate-500">No questions yet.</p>'}</div>
      </section>`;
  }

  function questionEditorHtml(q, i) {
    const options = (q.options || []).concat(['', '', '', '']).slice(0, Math.max(4, (q.options || []).length));
    return `
      <div class="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2" data-q="${i}">
        <div class="flex items-center justify-between">
          <span class="font-bold text-slate-700">Question ${i + 1}</span>
          <button type="button" onclick="TMDReview.removeQuestion(${i})" class="text-rose-700 underline">Delete</button>
        </div>
        <textarea class="ce-q ${INPUT}" rows="2">${escapeHtml(q.q || '')}</textarea>
        ${options.map((opt, o) => `
          <label class="flex items-center gap-2">
            <input type="radio" name="ce-correct-${i}" value="${o}" ${q.correct === o ? 'checked' : ''} class="w-4 h-4 accent-emerald-600" title="Correct answer">
            <input class="ce-opt ${INPUT}" value="${escapeHtml(opt)}" placeholder="Option ${String.fromCharCode(65 + o)}">
          </label>`).join('')}
        <textarea class="ce-exp ${INPUT}" rows="2" placeholder="Explanation shown after the attempt">${escapeHtml(q.exp || '')}</textarea>
        <input class="ce-src ${INPUT}" value="${escapeHtml(q.source || '')}" placeholder="Source (clause / slide)">
      </div>`;
  }

  // Reads the editor back into editorQuestions, keeping ids
  function readQuestions() {
    return Array.from(document.querySelectorAll('#ce-questions [data-q]')).map(el => {
      const i = Number(el.dataset.q);
      const rawOptions = Array.from(el.querySelectorAll('.ce-opt')).map(o => o.value.trim());
      const checked = el.querySelector(`input[name="ce-correct-${i}"]:checked`);
      const correctRaw = checked ? Number(checked.value) : -1;
      const options = [];
      let correct = -1;
      rawOptions.forEach((opt, o) => {
        if (!opt) return;
        if (o === correctRaw) correct = options.length;
        options.push(opt);
      });
      return {
        id: (editorQuestions[i] && editorQuestions[i].id) || `d${String(editorDay).padStart(2, '0')}-q${Date.now().toString(36)}${i}`,
        q: el.querySelector('.ce-q').value.trim(),
        options,
        correct,
        exp: el.querySelector('.ce-exp').value.trim(),
        source: el.querySelector('.ce-src').value.trim()
      };
    });
  }

  function currentContent() {
    return {
      title: document.getElementById('ce-title').value.trim(),
      assignment: {
        title: document.getElementById('ce-a-title').value.trim(),
        brief: document.getElementById('ce-a-brief').value.trim(),
        deliverable: document.getElementById('ce-a-deliverable').value.trim(),
        requiresFile: document.getElementById('ce-a-file').checked,
        accepts: document.getElementById('ce-a-accepts').value.split(',').map(s => s.trim().replace(/^\./, '').toLowerCase()).filter(Boolean)
      }
    };
  }

  function addQuestion() {
    const content = currentContent();
    editorQuestions = readQuestions();
    editorQuestions.push({ q: '', options: ['', '', '', ''], correct: -1, exp: '', source: '' });
    renderEditor(content);
  }

  function removeQuestion(index) {
    if (!confirm(`Delete question ${index + 1}?`)) return;
    const content = currentContent();
    editorQuestions = readQuestions();
    editorQuestions.splice(index, 1);
    renderEditor(content);
  }

  async function saveEditorDay() {
    const statusEl = document.getElementById('ce-status');
    const content = currentContent();
    const questions = readQuestions();
    const problems = questions.flatMap((q, i) => validateQuestion(q, `Question ${i + 1}`));
    if (problems.length) {
      statusEl.innerHTML = `<span class="text-rose-700">${escapeHtml(problems[0])}${problems.length > 1 ? ` (+${problems.length - 1} more)` : ''}</span>`;
      return;
    }
    const reviewed = document.getElementById('ce-reviewed').checked;
    statusEl.textContent = 'Saving…';
    try {
      await TMDCloud.saveQuizBank(editorDay, { questions, updatedAt: TMDCloud.NOW });
      await TMDCloud.saveCourseDay(editorDay, {
        ...content,
        questionCount: questions.length,
        reviewed,
        reviewedAt: reviewed ? TMDCloud.NOW : null
      });
      editorQuestions = questions;
      statusEl.textContent = `Saved ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
      refreshDaySelect();
    } catch (err) {
      statusEl.innerHTML = `<span class="text-rose-700">${escapeHtml(err.message)}</span>`;
    }
  }

  window.renderReviewQueue = renderReviewQueue;
  window.importCourseContentFiles = importCourseContentFiles;
  window.openContentEditor = openContentEditor;
  window.TMDReview = { openDay, loadEditorDay, closeEditor, addQuestion, removeQuestion, saveEditorDay };

  // The day grid and queue follow the trainer's live data; render once now for the empty state
  document.addEventListener('DOMContentLoaded', renderReviewQueue);
})();
