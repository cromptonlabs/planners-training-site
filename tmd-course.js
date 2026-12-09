/**
 * TMD course view for the portal's TMD Training tab.
 * Lists the 20 course days with their worksheets and handouts, the trainer decks
 * (PDF, PowerPoint and slide images), the standards and the class recording.
 * Files stay in Firebase Storage (training-3d31d, course/<path>) and open only for
 * enrolled accounts: Storage rules allow course/ to accounts whose role claim is
 * trainee, trainer or admin. TMD's syncRole function sets that claim at sign-in.
 * Needs firebase-app, -auth, -storage and -functions (compat), tmd_course_data.js
 * and tmd_course_files.js.
 */
(function () {
  'use strict';

  const REGION = 'australia-southeast1';
  const MEMBER_ROLES = ['trainee', 'trainer', 'admin'];
  const state = { role: null, checking: false, checkedUid: null, slide: { part: 1, num: 1, total: 1 } };
  const urlCache = new Map();

  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = n => String(n).padStart(2, '0');

  function sizeLabel(bytes) {
    if (!bytes) return '';
    if (bytes >= 1048576) return (bytes / 1048576).toFixed(bytes >= 10485760 ? 0 : 1) + ' MB';
    return Math.max(1, Math.round(bytes / 1024)) + ' KB';
  }
  function kind(path) {
    const ext = String(path).split('.').pop().toLowerCase();
    return { pdf: 'PDF', docx: 'Word', doc: 'Word', xlsx: 'Excel', pptx: 'PowerPoint', mp4: 'Video', png: 'Image' }[ext] || ext.toUpperCase();
  }

  // Local testing only: http://127.0.0.1:<port>/?emu=1 talks to the Firebase emulators.
  const useEmulators = /^(127\.0\.0\.1|localhost)$/.test(location.hostname) && /[?&]emu=1\b/.test(location.search);
  let wired = false;
  function wireEmulators() {
    if (wired || !useEmulators || !window.firebase) return;
    wired = true;
    try { firebase.auth().useEmulator('http://127.0.0.1:9099'); } catch (_) {}
    try { firebase.storage().useEmulator('127.0.0.1', 9199); } catch (_) {}
    try { firebase.app().functions(REGION).useEmulator('127.0.0.1', 5001); } catch (_) {}
  }

  function canOpen() { return MEMBER_ROLES.includes(state.role); }

  // Ask TMD to (re)check this account's role, then read the claim from a fresh token.
  async function checkAccess() {
    const user = window.firebase && firebase.auth && firebase.auth().currentUser;
    if (!user) { state.role = null; state.checkedUid = null; render(); return; }
    if (state.checking || state.checkedUid === user.uid) return;
    state.checking = true;
    render();
    try {
      try {
        await firebase.app().functions(REGION).httpsCallable('syncRole')();
      } catch (err) {
        console.warn('[TMDCourse] syncRole failed:', err && err.message);
      }
      const token = await user.getIdTokenResult(true);
      state.role = token.claims.role || null;
      state.checkedUid = user.uid;
    } catch (err) {
      console.warn('[TMDCourse] access check failed:', err && err.message);
      state.role = null;
    } finally {
      state.checking = false;
      render();
    }
  }

  async function fileUrl(path) {
    if (urlCache.has(path)) return urlCache.get(path);
    const prefix = (window.TMD_COURSE_FILES && window.TMD_COURSE_FILES.storagePrefix) || 'course/';
    const url = await firebase.storage().ref(prefix + path).getDownloadURL();
    urlCache.set(path, url);
    return url;
  }

  function notify(title, msg, type) {
    if (typeof window.showToast === 'function') window.showToast(title, msg, type || 'warning');
    else alert(title + '\n' + msg);
  }

  async function openFile(path) {
    if (!canOpen()) { notify('Enrolled trainees only', 'Course files open for enrolled TMD trainees and trainers.'); return; }
    // Open the tab now (inside the click) so pop-up blockers allow it, then point it at the file.
    const win = window.open('about:blank', '_blank');
    if (!win) { notify('Pop-up blocked', 'Allow pop-ups for this site, then click the file again.'); return; }
    try {
      const url = await fileUrl(path);
      win.opener = null;
      win.location.href = url;
    } catch (err) {
      if (win) win.close();
      const code = err && err.code;
      notify('Could not open file', code === 'storage/unauthorized'
        ? 'Your account is not enrolled in TMD Training.'
        : code === 'storage/object-not-found' ? 'This file is not uploaded yet.' : (err && err.message) || 'Try again.');
    }
  }

  function fileButton(path, title, note, size) {
    const meta = [kind(path), sizeLabel(size)].filter(Boolean).join(' · ');
    return `<button type="button" class="tmd-file" data-tmd-path="${esc(path)}" ${canOpen() ? '' : 'disabled'}>
        <span class="tmd-file-title">${esc(title)}</span>
        <span class="tmd-file-meta">${esc(meta)}${note ? ' — ' + esc(note) : ''}</span>
      </button>`;
  }

  function accessBanner() {
    const user = window.firebase && firebase.auth && firebase.auth().currentUser;
    if (!user) return `<div class="tmd-access tmd-access-locked">Sign in to see whether your account is enrolled. Course files open for enrolled TMD trainees and trainers only.</div>`;
    if (state.checking) return `<div class="tmd-access">Checking your TMD enrolment…</div>`;
    if (canOpen()) return `<div class="tmd-access tmd-access-ok">Enrolled as <strong>${esc(state.role)}</strong>. Files open in a new tab.</div>`;
    return `<div class="tmd-access tmd-access-locked"><strong>Enrolled trainees only.</strong> This account is not enrolled in TMD Training, so the files below are locked. Join the cohort in the TMD Training Hub with your cohort code, then come back.</div>`;
  }

  function render() {
    const host = $('tmdCourseFull');
    const outline = window.TMD_COURSE;
    const cat = window.TMD_COURSE_FILES;
    if (!host || !outline || !cat) return;

    const days = outline.days.map(d => {
      const items = (cat.days[String(d.day)] || []);
      return `<details class="tmd-day">
          <summary><span class="tmd-course-num">Day ${pad(d.day)}</span><span class="tmd-course-title">${esc(d.title)}</span><span class="tmd-day-count">${items.length} file${items.length === 1 ? '' : 's'}</span></summary>
          <div class="tmd-files">${items.map(i => fileButton(i.path, i.title, i.note, i.size)).join('')}</div>
        </details>`;
    }).join('');

    const decks = cat.decks.map(k => `<div class="tmd-deck">
        <div class="tmd-deck-head"><strong>Part ${k.part}</strong><span>${k.slides} slides</span></div>
        <div class="tmd-deck-actions">
          <button type="button" class="tmd-chip" data-tmd-slides="${k.part}" ${canOpen() ? '' : 'disabled'}>View slides</button>
          <button type="button" class="tmd-chip" data-tmd-path="${esc(k.pdf)}" ${canOpen() ? '' : 'disabled'}>PDF ${esc(sizeLabel(k.pdfSize))}</button>
          <button type="button" class="tmd-chip" data-tmd-path="${esc(k.pptx)}" ${canOpen() ? '' : 'disabled'}>PowerPoint ${esc(sizeLabel(k.pptxSize))}</button>
        </div>
      </div>`).join('');

    const groups = ['AGTTM', 'QGTTM', 'MUTCD'].map(g => {
      const list = cat.standards.filter(s => s.group === g);
      if (!list.length) return '';
      return `<details class="tmd-day"><summary><span class="tmd-course-num">${g}</span><span class="tmd-course-title">${list.length} documents</span></summary>
          <div class="tmd-files">${list.map(s => fileButton(s.path, s.title, '', s.size)).join('')}</div></details>`;
    }).join('');

    host.innerHTML = `${accessBanner()}
      <h3 class="tmd-sub">Course days</h3>
      <p class="tmd-sub-note">Each day's worksheet and handouts. Lessons, quizzes and assignments are in the TMD Training Hub.</p>
      ${days}
      <h3 class="tmd-sub">Trainer decks</h3>
      <div class="tmd-decks">${decks}</div>
      <h3 class="tmd-sub">Standards</h3>
      ${groups}
      <h3 class="tmd-sub">Class recording</h3>
      <div class="tmd-files">${fileButton(cat.recording.path, cat.recording.title, '', cat.recording.size)}</div>`;
  }

  // Slide viewer: one slide image at a time from Storage.
  async function showSlide() {
    const s = state.slide;
    $('tmdSlideCaption').textContent = `Part ${s.part} — slide ${s.num} of ${s.total}`;
    const img = $('tmdSlideImg');
    img.removeAttribute('src');
    try {
      img.src = await fileUrl(`Slides/Part_${s.part}/slide-${s.num}.png`);
      if (s.num < s.total) fileUrl(`Slides/Part_${s.part}/slide-${s.num + 1}.png`).catch(() => {});
    } catch (err) {
      $('tmdSlideCaption').textContent = 'Could not load this slide.';
    }
  }
  function openSlides(part) {
    if (!canOpen()) return;
    const deck = window.TMD_COURSE_FILES.decks.find(d => d.part === part);
    if (!deck) return;
    state.slide = { part, num: 1, total: deck.slides };
    $('tmdSlideModal').classList.add('open');
    showSlide();
  }
  function stepSlide(delta) {
    const s = state.slide;
    const next = Math.min(s.total, Math.max(1, s.num + delta));
    if (next !== s.num) { s.num = next; showSlide(); }
  }
  function closeSlides() { $('tmdSlideModal').classList.remove('open'); }

  document.addEventListener('click', e => {
    const f = e.target.closest('[data-tmd-path]');
    if (f) { e.preventDefault(); openFile(f.getAttribute('data-tmd-path')); return; }
    const sl = e.target.closest('[data-tmd-slides]');
    if (sl) { e.preventDefault(); openSlides(parseInt(sl.getAttribute('data-tmd-slides'), 10)); return; }
    if (e.target.closest('#tmdSlidePrev')) stepSlide(-1);
    else if (e.target.closest('#tmdSlideNext')) stepSlide(1);
    else if (e.target.closest('#tmdSlideClose') || e.target.id === 'tmdSlideModal') closeSlides();
  });
  document.addEventListener('keydown', e => {
    const m = $('tmdSlideModal');
    if (!m || !m.classList.contains('open')) return;
    if (e.key === 'ArrowRight') stepSlide(1);
    else if (e.key === 'ArrowLeft') stepSlide(-1);
    else if (e.key === 'Escape') closeSlides();
  });

  // Loaded after user-sync.js (which initialises Firebase) and before auth-service.js,
  // so the emulators are wired before any sign-in call.
  if (window.firebase && firebase.apps.length) wireEmulators();

  function boot() {
    if (!window.firebase || !firebase.apps.length) { render(); return; }
    wireEmulators();
    render();
    firebase.auth().onAuthStateChanged(() => { state.checkedUid = null; checkAccess(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.TMDCourse = { render, checkAccess, openFile };
})();
