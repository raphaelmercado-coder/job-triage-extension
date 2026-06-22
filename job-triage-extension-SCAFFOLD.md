# Job Triage Extension — Scaffold Spec

Hand this to Claude Code as the build brief. It defines the architecture, the file tree, the judge contract, and a staged build order. The keyword judge is already written and tested (ported below). The LLM judge is a second implementation of the same contract.

---

## Core principle

One extension. The **shell** (resume memory, page reading, verdict UI, CSV export) never changes. The **judge** is pluggable: same function signature, swappable implementation, picked by a settings tier.

```
judge(profile, job, opts) -> Verdict
```

Three tiers behind that one contract:

1. **keyword** — local, free, offline, no key. Default. Already built.
2. **llm-byok** — user's own API key, browser to API direct via service worker.
3. **llm-hosted** — your proxy holds the key. Deferred (cost + server). Stub the interface, don't build yet.

The scam gate is **not** part of any judge. The router applies it deterministically on top of whatever a judge returns, so even the LLM can't be talked out of a hard SKIP.

---

## File tree (ICM convention)

```
job-triage-extension/
├── CLAUDE.md                     # slim entry, points to contexts
├── README.md
├── manifest.json                 # MV3
├── src/
│   ├── judge/
│   │   ├── CONTEXT.md            # the contract + tier rules (read first)
│   │   ├── contract.js           # typedefs: Profile, Job, Verdict
│   │   ├── index.js              # router: picks tier, enforces scam gate
│   │   ├── keyword-judge.js      # tier 1 (ported, complete)
│   │   ├── llm-judge.js          # tier 2/3 (prompt + parse)
│   │   └── lexicon.js            # gap lexicon, scam, soft-flag lists
│   ├── content/
│   │   ├── CONTEXT.md
│   │   ├── content.js            # reads current tab, posts job text
│   │   └── extractors.js         # generic + per-site adapters
│   ├── background/
│   │   └── service-worker.js     # message router; OWNS all LLM fetches (key isolation)
│   ├── ui/
│   │   ├── popup.html            # verdict card + CSV (port from artifact)
│   │   ├── popup.js
│   │   ├── options.html          # profile editor + settings (tier, key)
│   │   └── options.js
│   └── lib/
│       └── storage.js            # chrome.storage wrapper
└── assets/icons/
```

---

## The contract (`src/judge/contract.js`)

This file is just typedefs. Everything conforms to it.

```js
/**
 * @typedef {Object} Profile
 * @property {string[]} skills
 * @property {string[]} tools
 * @property {number|null} years
 */

/**
 * @typedef {Object} Job
 * @property {string} text     // full job description, plain text
 * @property {string} url
 * @property {string} company  // best-effort, user-editable
 * @property {string} role     // best-effort, user-editable
 */

/**
 * @typedef {Object} Verdict
 * @property {'APPLY'|'MAYBE'|'SKIP'} verdict
 * @property {number} score          // 0..1
 * @property {string[]} matched      // requirements the user covers
 * @property {string[]} gaps         // requirements the user lacks
 * @property {string[]} reasons      // human-readable lines
 * @property {string[]} gate         // scam signals found (set by router, not judge)
 * @property {'keyword'|'llm'} source
 */

/**
 * Every judge implements this.
 * @callback JudgeFn
 * @param {Profile} profile
 * @param {Job} job
 * @param {Object} [opts]
 * @returns {Promise<Verdict>}
 */
export {};
```

---

## The router (`src/judge/index.js`)

Picks the tier from settings, runs that judge, then applies the scam gate as a hard post-filter. The gate is the one rule no judge can override.

```js
import { keywordJudge } from './keyword-judge.js';
import { llmJudge } from './llm-judge.js';
import { SCAM } from './lexicon.js';

const JUDGES = {
  keyword: keywordJudge,
  'llm-byok': llmJudge,
  'llm-hosted': llmJudge, // same impl, different transport (see service-worker)
};

export async function judge(profile, job, settings) {
  const fn = JUDGES[settings.tier] || keywordJudge;
  let v;
  try {
    v = await fn(profile, job, settings);
  } catch (e) {
    // LLM failed (no key, network, bad JSON): fall back to keyword, never block the user
    v = await keywordJudge(profile, job, settings);
    v.reasons.unshift('LLM unavailable, used local scoring.');
  }
  return applyScamGate(v, job.text);
}

function applyScamGate(v, text) {
  const low = text.toLowerCase();
  const gate = SCAM.filter((s) => low.includes(s));
  v.gate = gate;
  if (gate.length) {
    v.verdict = 'SKIP';
    v.reasons = ['Hard stop: upfront-fee / scam signal ("' + gate[0] + '").', ...v.reasons];
  }
  return v;
}
```

Note the fallback: if the LLM tier throws for any reason, the user still gets a verdict from the keyword judge. The free tier is also the safety net.

---

## Tier 1: keyword judge (`src/judge/keyword-judge.js`) — COMPLETE

Ported from the validated artifact. Pure functions, no DOM, no storage. Drop it in as-is.

```js
import { LEX, SOFT } from './lexicon.js';

function esc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

function matcher(term) {
  const n = term.trim().toLowerCase().replace(/\s+/g, ' ');
  const parts = n.split(' ');
  let rx;
  if (parts.length > 1) rx = parts.map(esc).join('\\s+');
  else { const root = n.length >= 6 ? n.slice(0, n.length - 2) : n; rx = esc(root) + (n.length >= 6 ? '[a-z]*' : ''); }
  return new RegExp('(^|[^a-z0-9])' + rx + '([^a-z0-9]|$)', 'i');
}
const present = (term, text) => matcher(term).test(text.toLowerCase());
const hits = (terms, text) => { const low = text.toLowerCase(); return terms.filter((t) => matcher(t).test(low)); };
const years = (text) => { const m = text.toLowerCase().match(/(\d+)\s*\+?\s*(?:years|yrs|year)/); return m ? parseInt(m[1], 10) : null; };

export async function keywordJudge(profile, job) {
  const declared = profile.skills.concat(profile.tools);
  const userText = declared.join(' , ');
  const matched = declared.filter((s) => present(s, job.text));
  const lexInJob = hits(LEX, job.text);
  let gaps = lexInJob.filter((l) => !present(l, userText));
  gaps = gaps.filter((g) => !matched.some((m) => present(g, m) || present(m, g)));

  const allReq = matched.length + gaps.length;
  const base = allReq ? matched.length / allReq : 0.45;
  let score = base;
  const reasons = [];
  reasons.push(allReq
    ? `You cover ${matched.length} of ${allReq} recognizable requirements.`
    : 'Job lists few recognizable skills, scored as uncertain.');

  const jy = years(job.text);
  const low = job.text.toLowerCase();
  if (jy != null && profile.years != null) {
    if (profile.years >= jy) { score += 0.06; reasons.push(`Experience meets the ${jy}+ yr ask.`); }
    else { score -= 0.15; reasons.push(`Wants ${jy}+ yrs; profile shows ${profile.years}.`); }
  } else if (/\b(senior|lead|head of|director|principal)\b/.test(low) && (profile.years || 0) < 3) {
    score -= 0.10; reasons.push('Senior role; profile reads junior.');
  } else if (/\b(entry|junior|beginner|no experience|fresh)\b/.test(low)) {
    score += 0.05; reasons.push('Entry-level friendly.');
  }

  const soft = SOFT.filter((s) => low.includes(s));
  if (soft.length) { score -= 0.12; reasons.push(`Soft flag: "${soft[0]}".`); }

  score = Math.max(0, Math.min(1, score));
  const verdict = score >= 0.6 ? 'APPLY' : score >= 0.35 ? 'MAYBE' : 'SKIP';
  return { verdict, score, matched, gaps, reasons, gate: [], source: 'keyword' };
}
```

`lexicon.js` exports `LEX`, `SCAM`, `SOFT` (the arrays from the artifact). Keep them in one file so they are easy to extend.

---

## Tier 2: LLM judge (`src/judge/llm-judge.js`)

Same contract. It does not fetch directly. It asks the service worker to make the call, so the API key never enters page or content-script context.

```js
export async function llmJudge(profile, job, settings) {
  const payload = { profile, job, model: settings.model, tier: settings.tier };
  const res = await chrome.runtime.sendMessage({ type: 'LLM_JUDGE', payload });
  if (!res || res.error) throw new Error(res?.error || 'LLM call failed');
  // res.data is strict JSON from the model, validated below
  return normalize(res.data);
}

function normalize(d) {
  const verdict = ['APPLY', 'MAYBE', 'SKIP'].includes(d.verdict) ? d.verdict : 'MAYBE';
  return {
    verdict,
    score: Math.max(0, Math.min(1, Number(d.score) || 0)),
    matched: Array.isArray(d.matched) ? d.matched : [],
    gaps: Array.isArray(d.gaps) ? d.gaps : [],
    reasons: Array.isArray(d.reasons) ? d.reasons : [],
    gate: [],
    source: 'llm',
  };
}
```

### The prompt (lives in service-worker, sent to the model)

System: `You are a job-fit triage assistant. Score how well a candidate fits a job. Return ONLY strict JSON, no prose, no markdown fences.`

User template:
```
CANDIDATE
Skills: {skills}
Tools: {tools}
Years: {years}

JOB
{job.text}

Return JSON exactly:
{"verdict":"APPLY|MAYBE|SKIP","score":0.0-1.0,"matched":["..."],"gaps":["..."],"reasons":["short line","short line"]}

Rules:
- score >= 0.6 -> APPLY, 0.35-0.59 -> MAYBE, below -> SKIP
- matched = candidate strengths the job actually asks for
- gaps = requirements the candidate lacks
- reasons = 2-4 short, specific lines
- Do NOT factor in pay-to-apply or fee language; the system handles scam detection separately.
```

The model never owns the scam decision. The router gate does.

---

## Service worker (`src/background/service-worker.js`)

Owns every outbound LLM request. This is the only place the key is read. Content scripts and the page never see it.

Responsibilities:
- Listen for `LLM_JUDGE` messages.
- Read key from `chrome.storage.local` (tier `llm-byok`) or call your proxy URL (tier `llm-hosted`, deferred).
- Build the request (Anthropic `/v1/messages` or OpenAI `/v1/chat/completions` depending on `settings.provider`).
- Strip code fences if the model adds them, `JSON.parse`, return `{ data }` or `{ error }`.
- Hard timeout (e.g. 20s) so a hung call falls back to keyword.

Key handling note: `chrome.storage.local` is not encrypted at rest. For BYO-key, that is acceptable with a one-line warning in options ("stored locally on this device"). Do not log the key. Do not put it in any message that reaches a content script.

---

## Content extraction (`src/content/`)

`content.js` runs on the active tab, pulls the job text, sends it to the popup on request. No scraping at scale: it only reads the page the user is already viewing, logged in as themselves. That is what makes auth-walled sources (Upwork, OnlineJobs.ph, LinkedIn) work.

`extractors.js`: a generic extractor plus per-site adapters.
- **generic**: largest `<article>` or `<main>`, else densest text block, `innerText`.
- **adapters** keyed by hostname: `linkedin.com`, `onlinejobs.ph`, `upwork.com`, `weworkremotely.com`. Each returns `{ text, company, role }` best-effort.
- Router: pick adapter by `location.hostname`, fall back to generic.

Build generic first. Add adapters one at a time as you test real pages. Company/role are pre-fill only; the popup lets the user correct them (same as the artifact).

---

## Storage (`src/lib/storage.js`)

Thin async wrapper over `chrome.storage.local`. Keys:

```
profile  -> { skills:[], tools:[], years:number|null }
judged   -> [ { link, company, role, verdict, score, date } ]
settings -> { tier:'keyword'|'llm-byok'|'llm-hosted', provider:'anthropic'|'openai', model:string, apiKey:string, proxyUrl:string }
```

Mirror the artifact's storage shape so the popup logic ports with minimal changes. Default `settings.tier = 'keyword'` so a fresh install works with zero setup.

---

## UI port

The artifact already contains the verdict card, the judged-list table, and the CSV export. Port directly:
- **popup.html / popup.js**: the "Judge this job" flow. On open, request job text from the content script, pre-fill, judge, render verdict, append to list, Copy CSV.
- **options.html / options.js**: Step 1 of the artifact (Skills, Tools, Years tag inputs) plus a settings block (tier radio, provider, model, key field shown only for `llm-byok`).

Keep the same CSS tokens and fonts from the artifact for visual continuity.

---

## manifest.json (MV3, starting point)

```json
{
  "manifest_version": 3,
  "name": "Job Triage",
  "version": "0.1.0",
  "description": "Resume-aware APPLY / MAYBE / SKIP triage on any job page.",
  "permissions": ["storage", "activeTab", "scripting"],
  "host_permissions": ["<all_urls>"],
  "background": { "service_worker": "src/background/service-worker.js", "type": "module" },
  "action": { "default_popup": "src/ui/popup.html" },
  "options_page": "src/ui/options.html",
  "content_scripts": [
    { "matches": ["<all_urls>"], "js": ["src/content/content.js"], "run_at": "document_idle" }
  ],
  "icons": { "16": "assets/icons/16.png", "48": "assets/icons/48.png", "128": "assets/icons/128.png" }
}
```

For LLM calls add the API origins to `host_permissions` when wiring tier 2 (`https://api.anthropic.com/*` or `https://api.openai.com/*`).

---

## Staged build order

Each stage is shippable on its own. Do not start a stage before the prior one runs.

**Stage 1 — shell + keyword (no key, works offline)**
storage.js, lexicon.js, contract.js, keyword-judge.js, judge/index.js (keyword path + gate), options.js profile editor, popup.js with a paste box (port artifact as-is). Verifiable without any page reading.

**Stage 2 — page reading**
content.js + generic extractor. Popup pulls from the active tab instead of a paste box. Add one adapter (LinkedIn or OnlineJobs.ph) and test on a live page.

**Stage 3 — settings + LLM (tier 2)**
settings block in options, service-worker LLM fetch, llm-judge.js, tier routing. BYO-key only. Confirm fallback to keyword when key is absent or call fails.

**Stage 4 — polish**
more adapters, CSV download (not just clipboard), reduced-motion, error/empty states.

**Deferred — tier 3 hosted proxy.** Only if the portal needs key-free LLM for non-technical users. Separate decision (cost, server, abuse). Interface is already stubbed; nothing else changes.

---

## Slim `CLAUDE.md` (repo root)

```md
# Job Triage Extension

MV3 browser extension. Resume-aware job triage: APPLY / MAYBE / SKIP + CSV.

## Architecture
Pluggable judge behind one contract: judge(profile, job, settings) -> Verdict.
Tiers: keyword (default, free, offline) | llm-byok | llm-hosted (deferred).
Scam gate is enforced by the router, never by a judge.

## Where things live
- Judge contract + tiers: src/judge/CONTEXT.md
- Page reading: src/content/CONTEXT.md
- All LLM fetches: src/background/service-worker.js (key isolation, never in content)
- Storage shape: src/lib/storage.js

## Rules
- Free keyword tier must always work with zero setup and as LLM fallback.
- API key lives only in the service worker. Never log it, never message it to content.
- Build in stages (see SCAFFOLD). Do not skip ahead.
```

---

## Decisions locked

- One extension, pluggable judge. Not two products.
- Keyword stays permanently as default + fallback, not a throwaway.
- LLM key isolated in the service worker.
- Scam gate is router-level and deterministic.
- Tier 3 proxy deferred until there is a real need.

## Open (decide when you reach them)

- Provider default for tier 2: Anthropic or OpenAI.
- Whether judged-list sync across devices is wanted (would need `chrome.storage.sync`, 100KB cap).
- Adapter priority order based on which sources your users actually browse.
