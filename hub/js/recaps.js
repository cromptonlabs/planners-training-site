// 5-minute recap and flashcards for each day (data in js/recaps-data.js, from course-content/recaps.json).
// The Today page shows the day's recap; trainers also get yesterday's recap as a warm-up.
// Flashcards open in a flip-card window; "Got it" / "Again" is remembered on this device only.
(function () {
  'use strict';

  const esc = t => (typeof escapeHtml === 'function' ? escapeHtml(t) : String(t == null ? '' : t));
  const data = day => (window.TMD_RECAPS || {})[String(day)] || null;
  let deck = [], pos = 0, flipped = false, deckDay = null;

  function storeKey() {
    const uid = typeof currentSession !== 'undefined' && currentSession ? currentSession.userId : 'anon';
    return 'tmd_flash_' + uid;
  }
  function known() {
    try { return JSON.parse(localStorage.getItem(storeKey()) || '{}'); } catch (e) { return {}; }
  }
  function setKnown(id, value) {
    try {
      const k = known();
      if (value) k[id] = 1; else delete k[id];
      localStorage.setItem(storeKey(), JSON.stringify(k));
    } catch (e) { /* storage unavailable: progress just isn't remembered */ }
  }
  const cardId = (day, i) => `${day}:${i}`;

  // Card on the Today page, above the assignment
  function todayHtml(day) {
    const d = data(day);
    if (!d) return '';
    const isTrainer = typeof isTrainerLoggedIn === 'function' && isTrainerLoggedIn();
    const prev = day > 1 ? data(day - 1) : null;
    const k = known();
    const done = d.flashcards.filter((_, i) => k[cardId(day, i)]).length;
    return `
      <div class="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div class="px-5 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-teal-50/60">
          <div>
            <div class="text-xs font-extrabold uppercase tracking-wider text-teal-700">5-minute recap</div>
            <h3 class="font-extrabold text-slate-900">What to walk out knowing — Day ${day}</h3>
          </div>
          <div class="flex flex-wrap gap-2">
            ${isTrainer && prev ? `<button type="button" onclick="TMDRecaps.present(${day - 1})" class="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-amber-400 font-bold text-xs">▶ Warm-up: Day ${day - 1} recap</button>` : ''}
            <button type="button" onclick="TMDRecaps.openCards(${day})" class="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-bold text-xs">🃏 Flashcards (${done}/${d.flashcards.length} known)</button>
            ${isTrainer ? `<button type="button" onclick="TMDRecaps.present(${day})" class="px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 font-bold text-xs">⛶ Show full screen</button>` : ''}
          </div>
        </div>
        <details ${isTrainer ? '' : 'open'} class="group">
          <summary class="px-5 py-2.5 cursor-pointer text-sm font-bold text-slate-700">Key points (${d.recap.length})</summary>
          <ol class="px-5 pb-4 space-y-1.5 list-decimal list-inside text-sm text-slate-800">${d.recap.map(p => `<li>${esc(p)}</li>`).join('')}</ol>
        </details>
      </div>`;
  }

  // ---------------------------------------------------------------------------
  // Full-screen recap for the start of class, and the flashcard window
  // ---------------------------------------------------------------------------
  function ensureModal() {
    let m = document.getElementById('recap-modal');
    if (m) return m;
    m = document.createElement('div');
    m.id = 'recap-modal';
    m.className = 'fixed inset-0 z-50 hidden bg-slate-950/90 flex items-center justify-center p-4 no-print';
    m.innerHTML = '<div id="recap-body" class="w-full max-w-3xl"></div>';
    m.addEventListener('click', e => { if (e.target === m) close(); });
    document.body.appendChild(m);
    document.addEventListener('keydown', e => {
      if (m.classList.contains('hidden')) return;
      if (e.key === 'Escape') close();
      if (!deck.length) return;
      if (e.key === 'ArrowRight') move(1);
      if (e.key === 'ArrowLeft') move(-1);
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); flip(); }
    });
    return m;
  }

  function close() {
    const m = document.getElementById('recap-modal');
    if (m) m.classList.add('hidden');
    deck = [];
    if (window.TMDToday) TMDToday.render();
  }

  function present(day) {
    const d = data(day);
    if (!d) return;
    deck = [];
    const m = ensureModal();
    document.getElementById('recap-body').innerHTML = `
      <div class="bg-slate-900 text-white rounded-2xl p-6 sm:p-10 border-l-8 border-teal-400 shadow-2xl">
        <div class="flex items-start justify-between gap-4">
          <div>
            <div class="text-sm font-extrabold uppercase tracking-widest text-teal-300">Recap · Day ${day}</div>
            <h2 class="text-2xl sm:text-3xl font-extrabold mt-1">What we covered</h2>
          </div>
          <button type="button" onclick="TMDRecaps.close()" class="text-slate-400 hover:text-white text-2xl" aria-label="Close">✕</button>
        </div>
        <ol class="mt-6 space-y-3 list-decimal list-inside text-lg sm:text-xl leading-relaxed">${d.recap.map(p => `<li>${esc(p)}</li>`).join('')}</ol>
      </div>`;
    m.classList.remove('hidden');
  }

  function openCards(day, onlyUnknown) {
    const d = data(day);
    if (!d) return;
    const k = known();
    deckDay = day;
    deck = d.flashcards.map((c, i) => ({ ...c, id: cardId(day, i) })).filter(c => !onlyUnknown || !k[c.id]);
    if (!deck.length) deck = d.flashcards.map((c, i) => ({ ...c, id: cardId(day, i) }));
    pos = 0; flipped = false;
    ensureModal().classList.remove('hidden');
    renderCard();
  }

  function renderCard() {
    const body = document.getElementById('recap-body');
    if (!body || !deck.length) return;
    const c = deck[pos];
    const k = known();
    const knownCount = deck.filter(x => k[x.id]).length;
    body.innerHTML = `
      <div class="text-white flex items-center justify-between mb-3">
        <span class="font-extrabold">🃏 Day ${deckDay} flashcards · ${pos + 1} / ${deck.length}</span>
        <span class="text-sm text-teal-300">${knownCount} known</span>
        <button type="button" onclick="TMDRecaps.close()" class="text-slate-300 hover:text-white text-2xl" aria-label="Close">✕</button>
      </div>
      <button type="button" onclick="TMDRecaps.flip()" class="w-full min-h-[16rem] rounded-2xl shadow-2xl p-8 text-center flex flex-col items-center justify-center transition-colors ${flipped ? 'bg-teal-50 border-4 border-teal-400' : 'bg-white border-4 border-amber-400'}">
        <span class="text-xs font-extrabold uppercase tracking-widest ${flipped ? 'text-teal-700' : 'text-amber-700'}">${flipped ? 'Answer' : 'Question — tap to flip'}</span>
        <span class="mt-3 text-xl sm:text-2xl font-extrabold text-slate-900 leading-snug">${esc(flipped ? c.back : c.front)}</span>
        ${flipped && c.source ? `<span class="mt-4 text-sm text-slate-500">${esc(c.source)}</span>` : ''}
      </button>
      <div class="mt-4 flex flex-wrap items-center justify-between gap-2">
        <button type="button" onclick="TMDRecaps.move(-1)" class="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white font-bold">← Back</button>
        <div class="flex gap-2">
          <button type="button" onclick="TMDRecaps.mark(false)" class="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold">↻ Again</button>
          <button type="button" onclick="TMDRecaps.mark(true)" class="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold">✓ Got it</button>
        </div>
        <button type="button" onclick="TMDRecaps.shuffle()" class="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white font-bold">🔀 Shuffle</button>
      </div>
      <p class="mt-3 text-center text-xs text-slate-400">Space flips · ← → move · Esc closes</p>`;
  }

  function flip() { flipped = !flipped; renderCard(); }
  function move(step) { pos = (pos + step + deck.length) % deck.length; flipped = false; renderCard(); }
  function mark(ok) { setKnown(deck[pos].id, ok); move(1); }
  function shuffle() {
    for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
    pos = 0; flipped = false; renderCard();
  }

  function renderLibrary() {
    const tab = document.getElementById('tab-9');
    if (!tab || !window.TMD_RECAPS) return;
    let card = document.getElementById('flashcards-library');
    if (!card) {
      card = document.createElement('div');
      card.id = 'flashcards-library';
      card.className = 'bg-white rounded-xl border border-slate-200 shadow-sm p-5';
      const after = document.getElementById('handouts-library');
      if (after) after.after(card); else tab.appendChild(card);
    }
    const days = Object.keys(window.TMD_RECAPS).map(Number).sort((a, b) => a - b);
    card.innerHTML = `
      <div class="text-xs font-extrabold uppercase tracking-wider text-teal-700">Revision</div>
      <h3 class="text-lg font-extrabold text-slate-900">Flashcards for every day</h3>
      <p class="text-sm text-slate-600 mt-1">Short question-and-answer cards with the source clause. Your "got it" progress is saved on this device.</p>
      <div class="mt-3 flex flex-wrap gap-1.5">${days.map(d => `<button type="button" onclick="TMDRecaps.openCards(${d})" class="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-teal-700 hover:text-white border border-slate-300 font-bold text-sm">Day ${d}</button>`).join('')}</div>`;
  }

  window.TMDRecaps = { todayHtml, present, openCards, close, flip, move, mark, shuffle, renderLibrary };
  renderLibrary();
})();
