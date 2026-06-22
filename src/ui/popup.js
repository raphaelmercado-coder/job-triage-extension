import { storage } from '../lib/storage.js';
import { judge } from '../judge/index.js';
import { OUTPUT_KINDS } from '../agent/output-prompts.js';
import { sendToWorker } from '../lib/messaging.js';

const $ = (id) => document.getElementById(id);
const els = {
  company: $('company'),
  role: $('role'),
  jobText: $('job-text'),
  sourceTag: $('source-tag'),
  judgeBtn: $('judge-btn'),
  reloadBtn: $('reload-page'),
  verdictSlot: $('verdict-slot'),
  judgedSlot: $('judged-slot'),
  noProfile: $('no-profile'),
  openOptions: $('open-options'),
  copyCsv: $('copy-csv'),
  downloadCsv: $('download-csv'),
  clearJudged: $('clear-judged'),
};

let currentUrl = '';
// Kept for the agent-output buttons after a verdict renders.
let lastJob = null;
let lastProfile = null;
let lastSettings = null;
let lastVerdict = null;

const ICONS = {
  copy: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>',
  check: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>',
  refresh: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"></polyline><polyline points="1 20 1 14 7 14"></polyline><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"></path></svg>',
  external: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path><polyline points="15 3 21 3 21 9"></polyline><line x1="10" y1="14" x2="21" y2="3"></line></svg>',
};

// Copy text to clipboard and briefly swap an icon button to a checkmark.
async function copyWithFeedback(text, btn) {
  try {
    await navigator.clipboard.writeText(text);
    if (btn) {
      const orig = btn.innerHTML;
      btn.classList.add('copied');
      btn.innerHTML = ICONS.check;
      setTimeout(() => { btn.classList.remove('copied'); btn.innerHTML = orig; }, 1200);
    }
    return true;
  } catch { return false; }
}

const isHttp = (u) => /^https?:\/\//i.test(u || '');

const len = (a) => (Array.isArray(a) ? a.length : 0);
function hasStructuredProfile(p) {
  return !!(len(p.skills) || len(p.tools) || len(p.certifications) || len(p.industries)
    || len(p.roles) || (p.seniority && p.seniority.trim()) || p.years != null);
}
// Is there anything to judge a job against? Resume is the main signal.
function hasCandidateSignal(p) {
  return !!((p.resume && p.resume.trim()) || hasStructuredProfile(p));
}
const isLlmTier = (s) => s.tier === 'llm-byok' || s.tier === 'llm-hosted';
const hasResume = (p) => !!(p.resume && p.resume.trim());

// Once, in LLM mode: if there's a resume but no structured profile, ask the agent
// to derive skills/tools/years from the resume and save them. Non-fatal — the LLM
// judge works from the resume text regardless. Returns the profile to judge with.
async function deriveProfileIfNeeded(profile, settings) {
  if (!(isLlmTier(settings) && hasResume(profile) && !hasStructuredProfile(profile))) return profile;
  els.judgeBtn.textContent = 'Reading résumé…';
  try {
    const r = await chrome.runtime.sendMessage({
      type: 'EXTRACT_PROFILE',
      payload: { resume: profile.resume, model: settings.model },
    });
    if (r && r.data && hasStructuredProfile(r.data)) {
      const filled = {
        ...profile,
        skills: r.data.skills,
        tools: r.data.tools,
        certifications: r.data.certifications,
        industries: r.data.industries,
        roles: r.data.roles,
        seniority: r.data.seniority || profile.seniority,
        years: r.data.years ?? profile.years,
      };
      await storage.setProfile(filled);
      return filled;
    }
  } catch { /* ignore — the resume text alone still drives the verdict */ }
  finally { els.judgeBtn.textContent = 'Judging…'; }
  return profile;
}

init();

async function init() {
  els.openOptions.addEventListener('click', () => chrome.runtime.openOptionsPage());
  els.judgeBtn.addEventListener('click', onJudge);
  els.jobText.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); onJudge(); }
  });
  els.reloadBtn.addEventListener('click', () => pullFromPage(true));
  els.copyCsv.addEventListener('click', onCopyCsv);
  els.downloadCsv.addEventListener('click', onDownloadCsv);
  els.clearJudged.addEventListener('click', onClear);

  const profile = await storage.getProfile();
  els.noProfile.style.display = hasCandidateSignal(profile) ? 'none' : 'block';

  await renderJudged();

  // Restore the last verdict card (with its agent-output buttons) so reopening
  // the popup doesn't lose your most recent result.
  const last = await storage.getLastResult();
  if (last && last.verdict && last.job) {
    lastProfile = profile;
    lastSettings = await storage.getSettings();
    lastJob = last.job;
    lastVerdict = last.verdict;
    renderVerdict(last.verdict, last.job);
  }

  await pullFromPage(false);
}

// ---- page reading (Stage 2) ----
async function pullFromPage(force) {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    currentUrl = tab?.url || '';
    if (!tab?.id) return setSource('No active tab — paste below.');

    const res = await chrome.tabs.sendMessage(tab.id, { type: 'GET_JOB_TEXT' }).catch(() => null);
    if (res && res.text && res.text.trim().length > 40) {
      if (force || !els.jobText.value.trim()) {
        els.jobText.value = res.text.trim();
        if (res.company && !els.company.value) els.company.value = res.company;
        if (res.role && !els.role.value) els.role.value = res.role;
      }
      setSource(`Read from ${hostOf(currentUrl)} (${res.adapter || 'generic'})`);
    } else {
      setSource('Could not read this page — paste the description below.');
    }
  } catch {
    setSource('Paste the job description below.');
  }
}

function setSource(msg) { els.sourceTag.textContent = msg; }
function hostOf(url) { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return 'page'; } }

// ---- judging ----
async function onJudge() {
  const text = els.jobText.value.trim();
  if (!text) { setSource('Add a job description first.'); els.jobText.focus(); return; }

  els.judgeBtn.disabled = true;
  els.judgeBtn.textContent = 'Judging…';
  try {
    const profile = await storage.getProfile();
    const settings = await storage.getSettings();

    // Nothing to compare the job against — don't waste an LLM call or return a
    // misleading SKIP. Tell the user to set up their profile first.
    if (!hasCandidateSignal(profile)) {
      els.verdictSlot.innerHTML = `<div class="banner">Add your résumé (or some skills) in <b>Profile</b> first — there's nothing to compare this job against.</div>`;
      els.noProfile.style.display = 'block';
      return;
    }

    const activeProfile = await deriveProfileIfNeeded(profile, settings);

    const job = {
      text,
      url: currentUrl,
      company: els.company.value.trim(),
      role: els.role.value.trim(),
    };
    lastProfile = activeProfile;
    lastSettings = settings;
    lastJob = job;
    const verdict = await judge(activeProfile, job, settings);
    lastVerdict = verdict;
    renderVerdict(verdict, job);
    await storage.setLastResult({ verdict, job });
    await storage.upsertJudged({
      link: job.url,
      company: job.company,
      role: job.role,
      verdict: verdict.verdict,
      score: Number(verdict.score.toFixed(2)),
      date: new Date().toISOString(),
    });
    await renderJudged();
  } catch (e) {
    els.verdictSlot.innerHTML = `<div class="panel"><p class="muted">Error: ${escapeHtml(e.message)}</p></div>`;
  } finally {
    els.judgeBtn.disabled = false;
    els.judgeBtn.textContent = 'Judge this job';
  }
}

function renderVerdict(v, job) {
  const chips = [
    ...v.matched.map((m) => `<span class="chip match">✓ ${escapeHtml(m)}</span>`),
    ...v.gaps.map((g) => `<span class="chip gap">△ ${escapeHtml(g)}</span>`),
    ...v.gate.map((g) => `<span class="chip gate">⚠ ${escapeHtml(g)}</span>`),
  ].join('');
  const reasons = v.reasons.map((r) => `<li>${escapeHtml(r)}</li>`).join('');
  const pct = Math.round(v.score * 100);
  const openLink = isHttp(job.url)
    ? `<a class="icon-btn" href="${escapeHtml(job.url)}" target="_blank" rel="noopener" title="Open job page" aria-label="Open job page">${ICONS.external}</a>`
    : '';
  els.verdictSlot.innerHTML = `
    <div class="verdict-card ${v.verdict}">
      <div class="row">
        <span class="verdict-badge">${v.verdict}</span>
        <span class="spacer"></span>
        <span class="score">${pct}% · ${v.source}</span>
        <span class="card-actions">
          <button class="icon-btn" id="copy-verdict" title="Copy summary" aria-label="Copy summary">${ICONS.copy}</button>
          ${openLink}
        </span>
      </div>
      ${job.role || job.company ? `<div class="small muted" style="margin-top:4px;">${escapeHtml([job.role, job.company].filter(Boolean).join(' @ '))}</div>` : ''}
      <div class="meter"><div class="meter-fill" style="width:${pct}%"></div></div>
      ${chips ? `<div class="chips">${chips}</div>` : ''}
      ${reasons ? `<ul class="reasons">${reasons}</ul>` : ''}
    </div>
    <div id="agent-actions"></div>
    <div id="output-slot"></div>`;

  document.getElementById('copy-verdict')
    .addEventListener('click', (e) => copyWithFeedback(verdictSummary(v, job), e.currentTarget));
  renderActions(v.verdict);
}

function verdictSummary(v, job) {
  const lines = [`${v.verdict} (${Math.round(v.score * 100)}%)`];
  const meta = [job.role, job.company].filter(Boolean).join(' @ ');
  if (meta) lines.push(meta);
  if (job.url) lines.push(job.url);
  if (v.matched.length) lines.push('Matched: ' + v.matched.join(', '));
  if (v.gaps.length) lines.push('Gaps: ' + v.gaps.join(', '));
  if (v.reasons.length) { lines.push('Reasons:'); v.reasons.forEach((r) => lines.push('- ' + r)); }
  return lines.join('\n');
}

// ---- agent outputs (only on APPLY / MAYBE) ----
function renderActions(verdict) {
  const slot = document.getElementById('agent-actions');
  if (!slot) return;
  if (verdict === 'SKIP') { slot.innerHTML = ''; return; }

  // These need an LLM call — only offer them when an LLM tier is configured.
  if (!lastSettings || lastSettings.tier === 'keyword') {
    slot.innerHTML = `<p class="muted small" style="margin:10px 0 0;">Enable the LLM tier in <b>Profile</b> to draft a cover letter, talking points, or a recruiter DM.</p>`;
    return;
  }

  slot.innerHTML = `<div class="row wrap" style="margin-top:10px;">
    ${OUTPUT_KINDS.map((k) => `<button class="secondary small gen-btn" data-kind="${k.id}">${escapeHtml(k.label)}</button>`).join('')}
  </div>`;
  slot.querySelectorAll('.gen-btn').forEach((b) =>
    b.addEventListener('click', () => generate(b.dataset.kind)));
}

async function generate(kind) {
  const out = document.getElementById('output-slot');
  const label = OUTPUT_KINDS.find((k) => k.id === kind)?.label || 'Output';
  out.innerHTML = `<div class="panel" style="margin-top:10px;"><p class="muted small">Drafting ${escapeHtml(label.toLowerCase())}…</p></div>`;
  try {
    const res = await sendToWorker({
      type: 'GEN_OUTPUT',
      payload: {
        kind,
        profile: lastProfile,
        job: lastJob,
        extra: { gaps: lastVerdict?.gaps || [], matched: lastVerdict?.matched || [] },
      },
    });
    if (!res) throw new Error('No response from the background worker — reload the extension and retry.');
    if (res.error) throw new Error(res.error);
    renderOutput(kind, label, res.text);
  } catch (e) {
    out.innerHTML = `<div class="panel" style="margin-top:10px;"><p class="muted small">Error: ${escapeHtml(e.message)}</p></div>`;
  }
}

function renderOutput(kind, label, text) {
  const out = document.getElementById('output-slot');
  out.innerHTML = `
    <div class="panel" style="margin-top:10px;">
      <div class="row" style="margin-bottom:6px;">
        <h2 style="margin:0;">${escapeHtml(label)}</h2>
        <span class="spacer"></span>
        <button class="icon-btn" id="out-copy" title="Copy" aria-label="Copy">${ICONS.copy}</button>
        <button class="icon-btn" id="out-regen" title="Regenerate" aria-label="Regenerate">${ICONS.refresh}</button>
      </div>
      <div class="output-text"></div>
    </div>`;
  out.querySelector('.output-text').textContent = text; // preserves newlines, no HTML injection
  document.getElementById('out-copy')
    .addEventListener('click', (e) => copyWithFeedback(text, e.currentTarget));
  document.getElementById('out-regen').addEventListener('click', () => generate(kind));
}

// ---- judged list ----
async function renderJudged() {
  const list = await storage.getJudged();
  if (!list.length) {
    els.judgedSlot.innerHTML = '<p class="muted small">Nothing judged yet.</p>';
    return;
  }
  const rows = list.slice(0, 25).map((j) => {
    const clickable = isHttp(j.link);
    return `
    <tr ${clickable ? `class="clickable" data-link="${escapeHtml(j.link)}" title="Open job page"` : ''}>
      <td class="v-${j.verdict}">${j.verdict}</td>
      <td class="ellipsis" title="${escapeHtml(j.role || '')}">${escapeHtml(j.role || '—')}</td>
      <td class="ellipsis" title="${escapeHtml(j.company || '')}">${escapeHtml(j.company || '—')}</td>
      <td>${Math.round((j.score || 0) * 100)}%</td>
    </tr>`;
  }).join('');
  els.judgedSlot.innerHTML = `
    <table>
      <thead><tr><th>Verdict</th><th>Role</th><th>Company</th><th>Score</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>`;
  els.judgedSlot.querySelectorAll('tr.clickable').forEach((tr) =>
    tr.addEventListener('click', () => chrome.tabs.create({ url: tr.dataset.link })));
}

// ---- CSV ----
function csvCell(s) { return `"${String(s ?? '').replace(/"/g, '""')}"`; }
async function buildCsv() {
  const list = await storage.getJudged();
  const header = ['verdict', 'score', 'role', 'company', 'link', 'date'];
  const lines = [header.join(',')];
  for (const j of list) {
    lines.push([j.verdict, j.score, j.role, j.company, j.link, j.date].map(csvCell).join(','));
  }
  return lines.join('\n');
}

async function onCopyCsv() {
  const csv = await buildCsv();
  await copyWithFeedback(csv, els.copyCsv);
}

async function onDownloadCsv() {
  const csv = await buildCsv();
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  const stamp = new Date().toISOString().slice(0, 10);
  try {
    await chrome.downloads.download({ url, filename: `job-triage-${stamp}.csv`, saveAs: true });
  } catch {
    const a = document.createElement('a');
    a.href = url; a.download = `job-triage-${stamp}.csv`; a.click();
  }
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

async function onClear() {
  await storage.clearJudged();
  await renderJudged();
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
