// Completion certificate. A trainee is ready when all 20 days are complete, the final exam is
// passed, all daily assignments are approved, and the capstone is marked at 85+ with no automatic fail. A trainer issues it
// (stored in assessments/{uid}.certificate); the trainee can then open and print/save it as PDF.
(function () {
  'use strict';

  const TOTAL_DAYS = 20;
  const CAPSTONE_PASS = 85;
  const esc = t => (typeof escapeHtml === 'function' ? escapeHtml(t) : String(t == null ? '' : t));
  const trainer = () => typeof isTrainerLoggedIn === 'function' && isTrainerLoggedIn();
  const cohort = () => ((hubState && hubState.cohortRecords) || []).filter(t => !t.archived);

  function capstone(tr) {
    const cap = tr.capstone || {};
    const parts = [cap.s1, cap.s2, cap.s3, cap.s4];
    const marked = parts.every(v => v !== null && v !== undefined && v !== '');
    const total = parts.reduce((s, v) => s + (parseInt(v, 10) || 0), 0);
    const fail = Array.isArray(cap.autoFails) && cap.autoFails.length > 0;
    return { marked, total, fail };
  }

  function status(tr) {
    const days = (tr.daysChecked || []).length;
    const approvedAssignments = Array.from({ length: TOTAL_DAYS }, (_, i) =>
      tr.days && tr.days[String(i + 1)] && tr.days[String(i + 1)].assignment
        && tr.days[String(i + 1)].assignment.status === 'approved'
    ).filter(Boolean).length;
    const exam = tr.finalExam || {};
    const cap = capstone(tr);
    const attended = window.TMDAttendance ? TMDAttendance.attendedCount(tr) : null;
    const missing = [];
    if (days < TOTAL_DAYS) missing.push(`${TOTAL_DAYS - days} day(s) to complete`);
    if (approvedAssignments < TOTAL_DAYS) missing.push(`${TOTAL_DAYS - approvedAssignments} daily assignment(s) awaiting approval`);
    if (!exam.passedAt) missing.push('final exam not passed');
    if (!cap.marked) missing.push('capstone not marked');
    else if (cap.fail) missing.push('capstone has an automatic fail');
    else if (cap.total < CAPSTONE_PASS) missing.push(`capstone ${cap.total}/100 (needs ${CAPSTONE_PASS})`);
    return { ready: !missing.length, missing, days, approvedAssignments, exam, cap, attended };
  }

  function certNumber(tr) {
    const year = new Date().getFullYear();
    return `CC-TMD-${year}-${String(tr.id).slice(0, 6).toUpperCase()}`;
  }

  // ---------------------------------------------------------------------------
  // Panels on the Today page
  // ---------------------------------------------------------------------------
  function trainerPanel() {
    const rows = cohort().map(t => ({ t, s: status(t) })).filter(x => x.s.ready || x.t.certificate);
    if (!rows.length) return '';
    return `
      <div class="bg-white rounded-xl border-2 border-amber-300 shadow-sm">
        <div class="px-4 py-3 border-b border-amber-200 bg-amber-50 rounded-t-xl"><h3 class="font-extrabold text-slate-900">🎓 Certificates</h3></div>
        <ul class="px-4 divide-y divide-slate-100">${rows.map(({ t, s }) => `
          <li class="py-2.5 flex items-center justify-between gap-2 text-sm">
            <div>
              <div class="font-bold">${esc(t.name)}</div>
              <div class="text-xs text-slate-600">Exam ${s.exam.bestScore || 0}/${s.exam.total || 25} · Capstone ${s.cap.total}/100${s.attended != null ? ` · Attended ${s.attended}/${TOTAL_DAYS}` : ''}</div>
              ${s.attended != null && s.attended < TOTAL_DAYS ? `<div class="text-xs text-amber-700">Attendance short of 20 — check before issuing.</div>` : ''}
            </div>
            ${t.certificate
              ? `<button type="button" onclick="TMDCertificate.open('${t.id}')" class="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 border border-slate-300 font-bold text-xs">View</button>`
              : `<button type="button" onclick="TMDCertificate.issue('${t.id}')" class="px-2.5 py-1 rounded-md bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs">Issue</button>`}
          </li>`).join('')}</ul>
      </div>`;
  }

  function traineePanel() {
    const tr = getActiveTrainee();
    if (!tr || !tr.id) return '';
    if (tr.certificate) {
      return `
        <div class="bg-amber-50 border-2 border-amber-400 rounded-xl p-4">
          <h3 class="font-extrabold text-slate-900">🎓 Your certificate is ready</h3>
          <p class="text-sm text-slate-700 mt-1">Congratulations on completing the programme.</p>
          <button type="button" onclick="TMDCertificate.open('${tr.id}')" class="mt-2 px-3 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-sm">Open certificate</button>
        </div>`;
    }
    const s = status(tr);
    if (s.days < TOTAL_DAYS - 2) return '';
    return `
      <div class="bg-white border border-slate-200 rounded-xl p-4 text-sm">
        <h3 class="font-extrabold text-slate-900">🎓 Almost there</h3>
        <p class="text-slate-600 mt-1">${s.ready ? 'You have met every requirement. Your trainer will issue your certificate.' : 'Still to do: ' + esc(s.missing.join('; ')) + '.'}</p>
      </div>`;
  }

  async function issue(uid) {
    const tr = cohort().find(t => t.id === uid);
    if (!tr) return;
    const s = status(tr);
    if (!s.ready) { showToast('⚠️ Not ready: ' + s.missing.join('; ')); return; }
    if (!confirm(`Issue the completion certificate to ${tr.name}?`)) return;
    try {
      await TMDCloud.updateAssessment(uid, {
        certificate: {
          number: certNumber(tr),
          name: tr.name,
          tmdNo: tr.tmdNo && !/in progress/i.test(tr.tmdNo) ? tr.tmdNo : '',
          examScore: s.exam.bestScore || 0,
          examTotal: s.exam.total || 25,
          capstone: s.cap.total,
          attended: s.attended,
          issuedAt: TMDCloud.NOW,
          issuedBy: currentSession.email,
          issuedByName: currentSession.name || currentSession.email
        }
      });
      await TMDCloud.logActivity(uid, 'trainer', 'Completion certificate issued');
      showToast(`🎓 Certificate issued to ${tr.name}`);
    } catch (err) { showToast(`⚠️ ${err.message}`); }
  }

  // ---------------------------------------------------------------------------
  // Printable certificate (opens in a new window; Print → Save as PDF)
  // ---------------------------------------------------------------------------
  function open(uid) {
    const tr = (trainer() ? cohort() : hubState.trainees).find(t => t.id === uid);
    const c = tr && tr.certificate;
    if (!c) { showToast('⚠️ No certificate issued yet.'); return; }
    const date = c.issuedAt ? new Date(c.issuedAt) : new Date();
    const when = date.toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' });
    const w = window.open('', '_blank');
    if (!w) { showToast('⚠️ Allow pop-ups to open the certificate.'); return; }
    w.document.write(`<!doctype html><html lang="en-AU"><head><meta charset="utf-8"><title>Certificate — ${esc(c.name)}</title>
<style>
  @page { size: A4 landscape; margin: 0; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; color: #0f172a; background: #e2e8f0; }
  .page { width: 297mm; height: 210mm; margin: 0 auto; background: #fff; position: relative; padding: 18mm 22mm; border: 10mm solid #0f172a; }
  .stripe { position: absolute; left: 0; right: 0; top: 0; height: 6mm; background: repeating-linear-gradient(45deg,#f59e0b 0 8mm,#0f172a 8mm 16mm); }
  .brand { font-weight: 800; letter-spacing: .25em; font-size: 11pt; color: #0d9488; margin-top: 4mm; }
  h1 { font-size: 34pt; margin: 6mm 0 2mm; letter-spacing: .02em; }
  .sub { font-size: 13pt; color: #475569; }
  .name { font-size: 30pt; font-weight: 800; margin: 10mm 0 2mm; border-bottom: 2px solid #f59e0b; display: inline-block; padding: 0 6mm 2mm; }
  .body { font-size: 12.5pt; line-height: 1.55; max-width: 220mm; margin: 4mm auto 0; color: #1e293b; }
  .grid { display: flex; justify-content: center; gap: 10mm; margin-top: 8mm; font-size: 11pt; }
  .grid div { border: 1px solid #cbd5e1; border-radius: 3mm; padding: 3mm 6mm; }
  .grid b { display: block; font-size: 15pt; }
  .sign { position: absolute; left: 22mm; right: 22mm; bottom: 16mm; display: flex; justify-content: space-between; font-size: 10.5pt; color: #334155; }
  .sign .line { border-top: 1px solid #0f172a; width: 75mm; padding-top: 2mm; }
  .center { text-align: center; }
  .print { position: fixed; z-index: 10; top: 8px; right: 8px; padding: 8px 14px; font-weight: 700; background: #f59e0b; border: 0; border-radius: 6px; cursor: pointer; }
  @media print { body { background: #fff; } .print { display: none; } .page { margin: 0; } }
</style></head><body>
<button class="print" onclick="window.print()">Print / Save as PDF</button>
<div class="page"><div class="stripe"></div>
  <div class="center">
    <div class="brand">CROMPTON CONCEPTS PTY LTD</div>
    <h1>Certificate of Completion</h1>
    <div class="sub">TMD Trainer Development Programme · Temporary Traffic Management Planning &amp; Design</div>
    <div class="name">${esc(c.name)}</div>
    <div class="body">has completed the 20-day, 40-hour programme covering AGTTM (2026 Edition 1.2), QGTTM (November 2025),
      the Queensland MUTCD Part 3 and AS 1742.3:2019, including the final technical examination and the capstone TMP/TGS project.</div>
    <div class="grid">
      <div>Final exam<b>${esc(c.examScore)} / ${esc(c.examTotal)}</b></div>
      <div>Capstone project<b>${esc(c.capstone)} / 100</b></div>
      ${c.attended != null ? `<div>Sessions attended<b>${esc(c.attended)} / 20</b></div>` : ''}
      ${c.tmdNo ? `<div>TMD no.<b>${esc(c.tmdNo)}</b></div>` : ''}
    </div>
  </div>
  <div class="sign">
    <div><div class="line">Lead trainer: ${esc(c.issuedByName || '')}</div></div>
    <div class="center"><div>Issued ${esc(when)}</div><div>Certificate no. ${esc(c.number)}</div></div>
    <div><div class="line">Director, Crompton Concepts</div></div>
  </div>
</div></body></html>`);
    w.document.close();
  }

  const X = window.TMDTodayExtras = window.TMDTodayExtras || { header: [], main: [], sideTop: [], side: [] };
  X.side.push(() => trainer() ? trainerPanel() : traineePanel());

  window.TMDCertificate = { status, issue, open };
})();
