// Live demo: runs the REAL keyword judge (same code the extension ships) in the
// browser. The LLM tier needs a key, so it's shown as a fixed sample only.
import { judge } from '../src/judge/index.js';

const $ = (id) => document.getElementById(id);

const SAMPLES = {
  fit: {
    skills: 'javascript, react, node, typescript',
    tools: 'git, docker',
    years: 4,
    job: `Frontend Engineer (Remote)
We need a React + TypeScript developer to build and ship product features.
Requirements: 3+ years with React, strong JavaScript, REST APIs, Git.
Nice to have: Node.js, Docker, GraphQL.`,
  },
  stretch: {
    skills: 'customer support, email, scheduling',
    tools: 'excel',
    years: 1,
    job: `Senior Backend Engineer
Looking for a senior engineer with 8+ years building distributed systems.
Required: Python, AWS, Kubernetes, PostgreSQL, Terraform. Lead a small team.`,
  },
  scam: {
    skills: 'data entry, typing',
    tools: '',
    years: 1,
    job: `Work From Home Data Entry — earn $900/week!
No experience needed. Flexible hours. To get started, a one-time registration
fee of $45 secures your starter kit and training materials. Apply today!`,
  },
};

const AI_SAMPLE = `You mentioned needing a React and TypeScript developer who can ship product features quickly. That has been my core work for the last four years.

I built and shipped the customer dashboard at my last role in React and TypeScript, cutting page load time in half and owning it from design to release. I also handle the Node and Docker side, so I can move across the stack when a feature needs it.

Happy to do a short paid trial task this week so you can judge the work directly. When works for a quick call?`;

function parseList(s) {
  return s.split(',').map((x) => x.trim()).filter(Boolean);
}

function loadSample(key) {
  const s = SAMPLES[key];
  $('skills').value = s.skills;
  $('tools').value = s.tools;
  $('years').value = s.years;
  $('job').value = s.job;
  run();
}

function run() {
  const profile = {
    skills: parseList($('skills').value),
    tools: parseList($('tools').value),
    years: $('years').value === '' ? null : Math.max(0, parseInt($('years').value, 10) || 0),
    resume: '',
    certifications: [], industries: [], roles: [], seniority: '',
  };
  const job = { text: $('job').value.trim(), url: '', company: '', role: '' };
  if (!job.text) {
    $('verdict').innerHTML = '<p class="muted">Add a job posting first.</p>';
    return;
  }
  // Keyword tier — pure, runs entirely client-side.
  judge(profile, job, { tier: 'keyword' }).then(renderVerdict);
}

function renderVerdict(v) {
  const pct = Math.round(v.score * 100);
  const chips = [
    ...v.matched.map((m) => `<span class="chip match">&#10003; ${esc(m)}</span>`),
    ...v.gaps.map((g) => `<span class="chip gap">&#9651; ${esc(g)}</span>`),
    ...v.gate.map((g) => `<span class="chip gate">&#9888; ${esc(g)}</span>`),
  ].join('');
  const reasons = v.reasons.map((r) => `<li>${esc(r)}</li>`).join('');
  $('verdict').innerHTML = `
    <div class="verdict-card ${v.verdict}">
      <div class="v-row">
        <span class="verdict-badge">${v.verdict}</span>
        <span class="spacer"></span>
        <span class="score">${pct}% &middot; ${v.source}</span>
      </div>
      <div class="meter"><div class="meter-fill" style="width:${pct}%"></div></div>
      ${chips ? `<div class="chips">${chips}</div>` : ''}
      ${reasons ? `<ul class="reasons">${reasons}</ul>` : ''}
    </div>`;
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Wire up
document.querySelectorAll('.chip-btn').forEach((b) =>
  b.addEventListener('click', () => loadSample(b.dataset.sample)));
$('judge').addEventListener('click', run);
$('ai-sample').textContent = AI_SAMPLE;

// Start on the strong-fit sample so the page is alive on load.
loadSample('fit');
