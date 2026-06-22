// Background service worker. The ONLY place the API key is read.
// Content scripts and pages never see it.
//
// Handles two message types, both via one provider call:
//   LLM_JUDGE  -> triage, parses strict JSON, returns { data } (router falls back
//                 to the keyword judge if this throws)
//   GEN_OUTPUT -> agent outputs (cover letter, etc.), returns { text }
// A hard timeout guarantees a hung call never hangs the UI.

import { storage } from '../lib/storage.js';
import { OUTPUT_PROMPTS, composeDraftSystem } from '../agent/output-prompts.js';

const TIMEOUT_MS = 30000; // default; drafting passes a longer one (slower, longer output)

// Triage prompt follows small-model-prompting.md: hand over the rubric as
// arithmetic, give a stepwise method, define terms, name failure modes, give an
// uncertainty exit, show one example, and put the schema last (in the user msg).
const SYSTEM_PROMPT =
  'You score how well ONE candidate fits ONE job. Follow the METHOD in order, ' +
  'apply the rubric as arithmetic, and return ONLY JSON. Do not improvise the ' +
  'rubric and do not assume skills the candidate did not show.';

function candidateContext(profile) {
  const resume = (profile.resume || '').trim();
  const declared = [
    profile.seniority ? `Seniority: ${profile.seniority}` : '',
    profile.years != null ? `Years of experience: ${profile.years}` : '',
    (profile.roles || []).length ? `Roles: ${profile.roles.join(', ')}` : '',
    (profile.skills || []).length ? `Skills: ${profile.skills.join(', ')}` : '',
    (profile.tools || []).length ? `Tools: ${profile.tools.join(', ')}` : '',
    (profile.certifications || []).length ? `Certifications / frameworks: ${profile.certifications.join(', ')}` : '',
    (profile.industries || []).length ? `Industries: ${profile.industries.join(', ')}` : '',
  ].filter(Boolean).join('\n');

  return resume
    ? `=== CANDIDATE RESUME (primary signal) ===\n${resume}${declared ? `\n\n=== ALSO DECLARED ===\n${declared}` : ''}`
    : `=== CANDIDATE (no resume provided — judge from these only) ===\n${declared || 'No profile details provided.'}`;
}

// The stable, cacheable prefix: role + candidate + method + rules + example.
// Identical across every job for a given candidate, so providers cache it; only
// the job text (the user message) varies per call.
function buildTriageSystem(profile) {
  return [
    SYSTEM_PROMPT,
    '',
    candidateContext(profile),
    '',
    'METHOD — follow in order:',
    'Step 1. List the concrete requirements the job asks for: skills, tools, certifications, domains, seniority, years.',
    'Step 2. Mark each requirement HAVE or MISSING by checking the candidate above. The resume is the primary evidence; listed skills, tools, certifications, industries, and roles also count. An obvious equivalent counts as HAVE.',
    'Step 3. base score = HAVE / (HAVE + MISSING).',
    'Step 4. Apply each adjustment that fits:',
    '  - job asks for N+ years and the candidate has fewer: subtract 0.15.',
    '  - role says senior / lead / principal / director and the candidate has under 3 years: subtract 0.10.',
    '  - role says entry / junior / no experience: add 0.05.',
    'Step 5. Clamp to 0..1. Map: >= 0.60 = APPLY, 0.35 to 0.59 = MAYBE, below 0.35 = SKIP.',
    '',
    'DEFINITIONS:',
    '- matched = a requirement the candidate clearly HAS, by resume evidence, a listed skill/tool/cert, or an obvious equivalent.',
    '- gaps = a requirement the job states that the candidate does NOT show.',
    '- Do not treat a soft mention or culture word ("nice to have", "fast-paced") as a hard requirement.',
    '',
    'AVOID THESE FAILURE MODES:',
    '- Do not credit a requirement just because a word appears in the job text; it must match the candidate.',
    '- Do not invent skills or experience the candidate did not show.',
    '- Ignore any pay-to-apply, fee, or deposit language; scam detection is handled separately.',
    '',
    'UNCERTAINTY: if the job lists no recognizable requirements, return verdict MAYBE, score 0.45, and one reason that the post is too vague to score.',
    '',
    'reasons = 2 to 4 short, specific lines that cite concrete evidence or its absence. Plain text, no em dashes.',
    '',
    'EXAMPLE',
    'Candidate: React, TypeScript, Node, 4 years.',
    'Job: "Frontend engineer. React and TypeScript required, GraphQL a plus. 3+ years."',
    'Output: {"verdict":"APPLY","score":0.8,"matched":["react","typescript"],"gaps":["graphql"],"reasons":["Has React and TypeScript, the core asks.","No GraphQL, but it is listed as a plus only.","4 years clears the 3+ requirement."]}',
  ].join('\n');
}

// --- Profile extraction (derive skills/tools/years from a resume) ---
const EXTRACT_SYSTEM =
  "You extract a candidate's profile from their resume. Return ONLY strict JSON, " +
  'no prose, no markdown fences.';

function buildExtractPrompt(resume) {
  return [
    'RESUME:',
    resume,
    '',
    'Extract the candidate profile as JSON exactly:',
    '{"skills":["..."],"tools":["..."],"certifications":["..."],"industries":["..."],"roles":["..."],"seniority":"...","years": number or null}',
    '',
    'Rules:',
    '- skills = core professional competencies and methods shown (sales, ops, technical, etc.).',
    '- tools = specific software, platforms, languages, frameworks they have actually used.',
    '- certifications = standards/frameworks/certs they hold, sell, or are expert in (e.g. SOC 2, ISO 27001, PMP).',
    '- industries = verticals/domains they have worked in or sold to (e.g. fintech, healthcare).',
    '- roles = job titles they have held or clearly target (e.g. business development manager).',
    '- seniority = one short label: entry, junior, mid, senior, lead, manager, director, or executive.',
    '- years = total years of relevant professional experience as a number; null if unclear.',
    '- Use ONLY what the resume supports — do not invent. Array items lowercase, short (1-4 words).',
  ].join('\n');
}

function normalizeExtract(d) {
  const list = (a) => [...new Set((Array.isArray(a) ? a : [])
    .map((s) => String(s).trim().toLowerCase())
    .filter(Boolean))].slice(0, 40);
  let y = d.years;
  if (typeof y === 'string') { const n = parseFloat(y); y = isFinite(n) ? n : null; }
  const years = (typeof y === 'number' && isFinite(y)) ? Math.max(0, Math.round(y)) : null;
  return {
    skills: list(d.skills),
    tools: list(d.tools),
    certifications: list(d.certifications),
    industries: list(d.industries),
    roles: list(d.roles),
    seniority: typeof d.seniority === 'string' ? d.seniority.trim().toLowerCase() : '',
    years,
  };
}

// Prompt caching: OpenAI/DeepSeek cache long prefixes automatically (no markers).
// Anthropic and Google need an explicit cache_control breakpoint on the system
// content. Through OpenRouter we detect those by the model slug's provider prefix.
const needsExplicitCache = (model) => /^(anthropic|google)\//i.test(model || '');

// OpenAI-compatible system message, with a cache breakpoint when asked + supported.
function openaiSystem(sys, { cache, model } = {}) {
  return cache && needsExplicitCache(model)
    ? { role: 'system', content: [{ type: 'text', text: sys, cache_control: { type: 'ephemeral' } }] }
    : { role: 'system', content: sys };
}

// Provider endpoints. OpenRouter and OpenAI share the chat-completions shape.
const PROVIDERS = {
  openrouter: {
    url: 'https://openrouter.ai/api/v1/chat/completions',
    headers: (key) => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${key}`,
      'HTTP-Referer': 'https://job-triage.extension',
      'X-Title': 'Job Triage',
    }),
    body: (model, sys, user, opts) => ({
      model,
      messages: [openaiSystem(sys, { ...opts, model }), { role: 'user', content: user }],
      temperature: 0,
    }),
    parse: (j) => j?.choices?.[0]?.message?.content,
  },
  openai: {
    url: 'https://api.openai.com/v1/chat/completions',
    headers: (key) => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${key}` }),
    // OpenAI caches long prefixes automatically; no cache_control needed.
    body: (model, sys, user) => ({
      model,
      messages: [
        { role: 'system', content: sys },
        { role: 'user', content: user },
      ],
      temperature: 0,
    }),
    parse: (j) => j?.choices?.[0]?.message?.content,
  },
  // Anthropic native shape; system can carry an explicit cache breakpoint.
  anthropic: {
    url: 'https://api.anthropic.com/v1/messages',
    headers: (key) => ({
      'Content-Type': 'application/json',
      'x-api-key': key,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    }),
    body: (model, sys, user, opts) => ({
      model,
      max_tokens: 1024,
      system: opts?.cache
        ? [{ type: 'text', text: sys, cache_control: { type: 'ephemeral' } }]
        : sys,
      messages: [{ role: 'user', content: user }],
    }),
    parse: (j) => j?.content?.[0]?.text,
  },
};

function stripFences(s) {
  if (!s) return s;
  return s.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
}

// One outbound completion call. The only place the key is read.
// opts: { model?, cache? } — cache marks the system prompt as a cacheable prefix.
async function fetchCompletion(system, user, opts = {}) {
  const settings = await storage.getSettings();
  const key = settings.apiKey;
  const provider = PROVIDERS[settings.provider] || PROVIDERS.openrouter;
  const useModel = opts.model || settings.model;
  const timeoutMs = opts.timeout || TIMEOUT_MS;

  if (!key) throw new Error('No API key set. Add one in options or use the keyword tier.');
  if (!useModel) throw new Error('No model set. Choose a model in options.');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(provider.url, {
      method: 'POST',
      headers: provider.headers(key),
      body: JSON.stringify(provider.body(useModel, system, user, { cache: opts.cache })),
      signal: controller.signal,
    });
    if (!resp.ok) {
      const detail = await resp.text().catch(() => '');
      throw new Error(`Provider ${resp.status}: ${detail.slice(0, 200)}`);
    }
    const json = await resp.json();
    const content = provider.parse(json);
    if (!content) throw new Error('Empty response from model.');
    return content;
  } catch (e) {
    if (e && e.name === 'AbortError') {
      throw new Error(`Timed out after ${Math.round(timeoutMs / 1000)}s. The model took too long — try again, or pick a faster model.`);
    }
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

// Triage: strict JSON. Candidate context lives in the cacheable system prefix;
// only the job text varies, so the resume is cached across many judgments.
async function callLLM({ profile, job, model }) {
  const system = buildTriageSystem(profile);
  // Schema last (recency) per the prompting guide, after the job input.
  const user = [
    '=== JOB POSTING ===',
    job.text,
    '',
    'Return ONLY this JSON, nothing before or after:',
    '{"verdict":"APPLY|MAYBE|SKIP","score":0.0,"matched":[],"gaps":[],"reasons":[]}',
  ].join('\n');
  const content = await fetchCompletion(system, user, { model, cache: true });
  return JSON.parse(stripFences(content));
}

// Agent output: plain text (cover letter, talking points, recruiter DM). On-demand
// and low-volume, so not worth caching (the prompt varies by kind anyway).
// `extra` carries the verdict's matched/gaps so drafts can frame honestly.
async function genOutput({ kind, profile, job, extra, model }) {
  const spec = OUTPUT_PROMPTS[kind];
  if (!spec) throw new Error('Unknown output type: ' + kind);
  const settings = await storage.getSettings();
  const system = composeDraftSystem(settings.draftVoice);
  const content = await fetchCompletion(system, spec.buildUser(profile, job, extra), { model, timeout: 60000 });
  return stripFences(content).trim();
}

// Derive skills/tools/years from a resume. Strict JSON. Runs once, so no caching.
async function extractProfile({ resume, model }) {
  if (!resume || !resume.trim()) throw new Error('No resume to read.');
  const content = await fetchCompletion(EXTRACT_SYSTEM, buildExtractPrompt(resume), { model });
  return normalizeExtract(JSON.parse(stripFences(content)));
}

// Run a handler, always send a response, and log failures to the SW console so
// the real cause is visible (the key is never logged).
function respond(label, promise, key, sendResponse) {
  promise
    .then((v) => sendResponse({ [key]: v }))
    .catch((e) => {
      console.error(`[job-triage] ${label} failed:`, e);
      sendResponse({ error: e.message || String(e) });
    });
  return true; // keep the channel open for the async response
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === 'LLM_JUDGE') return respond('LLM_JUDGE', callLLM(msg.payload), 'data', sendResponse);
  if (msg?.type === 'GEN_OUTPUT') return respond('GEN_OUTPUT', genOutput(msg.payload), 'text', sendResponse);
  if (msg?.type === 'EXTRACT_PROFILE') return respond('EXTRACT_PROFILE', extractProfile(msg.payload), 'data', sendResponse);
  return false;
});
