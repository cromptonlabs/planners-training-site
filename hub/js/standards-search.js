// Search inside the standards: AGTTM 2026, QGTTM, QLD MUTCD Pt 3, the 2008 COP, TMR notes, WPTA pack and Acts.
// Page text lives in Firestore searchIndex/* (cohort only); it's loaded on the first search and
// kept in memory. A result opens the PDF at that page in the portal's viewer.
// Also: press Enter in the top search box to search the standards.
(function () {
  'use strict';

  const esc = t => (typeof escapeHtml === 'function' ? escapeHtml(t) : String(t == null ? '' : t));
  const GROUP_ORDER = { QGTTM: 0, MUTCD: 1, AGTTM: 2, Handout: 3, COP: 4 };
  let index = null;      // [{ path, title, group, pages: [{ n, text, lower }] }]
  let loading = null;
  let lastQuery = '';

  async function load() {
    if (index) return index;
    if (loading) return loading;
    loading = (async () => {
      const manifest = await TMDCloud.getDocData('searchIndex/_manifest');
      if (!manifest || !Array.isArray(manifest.chunks)) throw new Error('The search index has not been loaded yet.');
      const chunks = await Promise.all(manifest.chunks.map(id => TMDCloud.getDocData(`searchIndex/${id}`)));
      const byPath = {};
      chunks.filter(Boolean).forEach(c => {
        const d = byPath[c.path] || (byPath[c.path] = { path: c.path, title: c.title, group: c.group, pages: [] });
        (c.pages || []).forEach((text, i) => d.pages.push({ n: c.firstPage + i, text, lower: text.toLowerCase() }));
      });
      index = Object.values(byPath);
      return index;
    })();
    try { return await loading; } finally { loading = null; }
  }

  // "exact phrase" and words; every word must be on the page
  function parse(q) {
    const phrases = [];
    const rest = q.replace(/"([^"]+)"/g, (_, p) => { phrases.push(p.toLowerCase().trim()); return ' '; });
    const words = rest.toLowerCase().split(/\s+/).map(w => w.replace(/[^\w.\-/()%]/g, '')).filter(w => w.length > 1 || /\d/.test(w));
    return { phrases, words };
  }

  function count(hay, needle) {
    let n = 0, i = 0;
    while ((i = hay.indexOf(needle, i)) !== -1) { n++; i += needle.length; }
    return n;
  }

  function search(q) {
    const { phrases, words } = parse(q);
    const terms = phrases.concat(words);
    if (!terms.length) return [];
    const hits = [];
    index.forEach(doc => doc.pages.forEach(p => {
      if (!terms.every(t => p.lower.includes(t))) return;
      let score = 0;
      phrases.forEach(t => { score += 5 * count(p.lower, t); });
      words.forEach(t => { score += Math.min(count(p.lower, t), 5); });
      if (words.length > 1 && p.lower.includes(words.join(' '))) score += 8;
      score -= (GROUP_ORDER[doc.group] || 0) * 0.5; // Queensland documents first on ties
      hits.push({ doc, page: p, score, terms });
    }));
    return hits.sort((a, b) => b.score - a.score).slice(0, 60);
  }

  function snippet(text, terms) {
    const lower = text.toLowerCase();
    let at = -1;
    for (const t of terms) { at = lower.indexOf(t); if (at !== -1) break; }
    const start = Math.max(0, at - 90);
    const piece = (start > 0 ? '…' : '') + text.slice(start, start + 260) + (start + 260 < text.length ? '…' : '');
    let html = esc(piece);
    terms.forEach(t => {
      const re = new RegExp(esc(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
      html = html.replace(re, m => `<mark class="bg-amber-200 rounded px-0.5">${m}</mark>`);
    });
    return html;
  }

  // ---------------------------------------------------------------------------
  // UI: card at the top of Tab 09
  // ---------------------------------------------------------------------------
  function ensureCard() {
    const tab = document.getElementById('tab-9');
    if (!tab) return null;
    let card = document.getElementById('standards-search');
    if (card) return card;
    card = document.createElement('div');
    card.id = 'standards-search';
    card.className = 'bg-white rounded-xl border-2 border-teal-300 shadow-sm overflow-hidden';
    card.innerHTML = `
      <div class="p-5 bg-teal-50/70 border-b border-teal-200">
        <div class="text-xs font-extrabold uppercase tracking-wider text-teal-700">Search the standards</div>
        <h3 class="text-lg font-extrabold text-slate-900">Find a clause, table or value across every document</h3>
        <form class="mt-3 flex gap-2" onsubmit="event.preventDefault(); TMDSearch.run(document.getElementById('std-q').value);">
          <input id="std-q" type="search" placeholder='e.g. "prepare to stop" 80 km/h, buffer zone, Table 5.5' class="flex-1 px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500">
          <button type="submit" class="px-4 py-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-bold text-sm">Search</button>
        </form>
        <p class="text-xs text-slate-500 mt-1.5">AGTTM 2026 · QGTTM Nov 2025 · QLD MUTCD Pt 3 · 2008 COP · TMR notes & guidelines · WPTA pack · WHS & TORUM Acts. Use quotes for an exact phrase. Queensland documents are listed first when results tie.</p>
      </div>
      <div id="std-results" class="divide-y divide-slate-100"></div>`;
    const first = tab.children[1] || null;
    tab.insertBefore(card, first);
    return card;
  }

  async function run(q) {
    q = String(q || '').trim();
    ensureCard();
    const box = document.getElementById('std-results');
    const input = document.getElementById('std-q');
    if (input && input.value !== q) input.value = q;
    if (!q) { box.innerHTML = ''; return; }
    lastQuery = q;
    if (!(typeof currentSession !== 'undefined' && currentSession)) { box.innerHTML = '<p class="p-5 text-sm text-slate-600">Sign in to search the standards.</p>'; return; }
    if (!index) box.innerHTML = '<p class="p-5 text-sm text-slate-500">Loading the standards (first search only)…</p>';
    try {
      await load();
    } catch (err) {
      box.innerHTML = `<p class="p-5 text-sm text-rose-700">${esc(err.message)}</p>`;
      return;
    }
    if (q !== lastQuery) return;
    const hits = search(q);
    if (!hits.length) { box.innerHTML = `<p class="p-5 text-sm text-slate-600">No pages contain all of: <strong>${esc(q)}</strong>. Try fewer words.</p>`; return; }
    const docs = new Set(hits.map(h => h.doc.path)).size;
    box.innerHTML = `<p class="px-5 py-2 text-xs text-slate-500">${hits.length}${hits.length === 60 ? '+' : ''} pages in ${docs} document${docs === 1 ? '' : 's'}</p>` + hits.map(h => `
      <button type="button" class="w-full text-left px-5 py-3 hover:bg-slate-50" data-path="${esc(h.doc.path)}" data-title="${esc(h.doc.title)}" data-page="${h.page.n}" onclick="TMDSearch.open(this.dataset.path, this.dataset.title, Number(this.dataset.page))">
        <div class="flex items-baseline justify-between gap-3">
          <span class="font-bold text-sm text-slate-900">${esc(h.doc.title)}</span>
          <span class="shrink-0 text-xs font-bold text-teal-700">p. ${h.page.n} →</span>
        </div>
        <div class="text-xs text-slate-600 mt-1 leading-relaxed">${snippet(h.page.text, h.terms)}</div>
      </button>`).join('');
  }

  function open(path, title, page) {
    openDocViewer(path, `${title} — page ${page}`, page);
  }

  function fromTopBar(q) {
    switchTab('tab-9');
    run(q);
    const card = document.getElementById('standards-search');
    if (card) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // Enter in the top search box searches the standards too
  const top = document.getElementById('global-search');
  if (top) {
    top.placeholder = 'Search (Enter = standards)';
    top.addEventListener('keydown', e => {
      if (e.key === 'Enter' && top.value.trim()) { e.preventDefault(); fromTopBar(top.value.trim()); }
    });
  }

  window.TMDSearch = { run, open, load, search: q => (index ? search(q) : []), fromTopBar };
  ensureCard();
})();
