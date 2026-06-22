import { storage } from '../lib/storage.js';
import { DEFAULT_DRAFT_VOICE } from '../agent/output-prompts.js';
import { sendToWorker } from '../lib/messaging.js';

const $ = (id) => document.getElementById(id);

// All the multi-value profile fields, rendered as tag inputs.
const TAG_KINDS = ['roles', 'skills', 'tools', 'certifications', 'industries'];

// In-memory tag state, flushed to storage on save.
const state = Object.fromEntries(TAG_KINDS.map((k) => [k, []]));

const tagInputs = Object.fromEntries(
  TAG_KINDS.map((k) => [k, { input: $(`${k}-input`), container: $(`${k}-tags`) }]),
);

init();

async function init() {
  const profile = await storage.getProfile();
  for (const kind of TAG_KINDS) state[kind] = [...(profile[kind] || [])];
  $('years').value = profile.years ?? '';
  $('seniority').value = profile.seniority || '';
  $('resume').value = profile.resume || '';
  updateResumeCount();
  for (const kind of TAG_KINDS) renderTags(kind);

  // Resume: file upload, char count, clear
  $('resume-upload-btn').addEventListener('click', () => $('resume-file').click());
  $('resume-file').addEventListener('change', onResumeFile);
  $('resume').addEventListener('input', () => { updateResumeCount(); scheduleSave(); });
  $('resume-clear').addEventListener('click', () => {
    $('resume').value = '';
    $('resume-file').value = '';
    updateResumeCount();
    scheduleSave();
  });
  $('resume-extract').addEventListener('click', onExtractProfile);

  // Auto-save the rest of the form too, so nothing is lost if you forget to Save.
  $('years').addEventListener('input', scheduleSave);
  $('seniority').addEventListener('input', scheduleSave);
  $('provider').addEventListener('change', scheduleSave);
  $('model').addEventListener('input', scheduleSave);
  $('apiKey').addEventListener('input', scheduleSave);

  const settings = await storage.getSettings();
  setTier(settings.tier);
  $('provider').value = settings.provider || 'openrouter';
  $('model').value = settings.model || '';
  $('apiKey').value = settings.apiKey || '';
  $('draft-voice').value = settings.draftVoice || DEFAULT_DRAFT_VOICE;
  $('draft-voice').addEventListener('input', scheduleSave);
  $('draft-voice-reset').addEventListener('click', () => {
    $('draft-voice').value = DEFAULT_DRAFT_VOICE;
    scheduleSave();
  });

  // Tag input handlers
  for (const kind of TAG_KINDS) {
    tagInputs[kind].input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ',') {
        e.preventDefault();
        addTag(kind, tagInputs[kind].input.value);
        tagInputs[kind].input.value = '';
      } else if (e.key === 'Backspace' && !tagInputs[kind].input.value && state[kind].length) {
        state[kind].pop();
        renderTags(kind);
      }
    });
    tagInputs[kind].input.addEventListener('blur', () => {
      if (tagInputs[kind].input.value.trim()) {
        addTag(kind, tagInputs[kind].input.value);
        tagInputs[kind].input.value = '';
      }
    });
  }

  // Tier radios toggle the key block
  document.querySelectorAll('input[name="tier"]').forEach((r) =>
    r.addEventListener('change', () => { toggleKeyBlock(r.value); scheduleSave(); }));

  $('save').addEventListener('click', () => saveAll());

  // Save anything still in a focused field when the page is hidden/closed.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') saveAll();
  });
}

function addTag(kind, raw) {
  const val = raw.trim().toLowerCase();
  if (!val) return;
  if (!state[kind].includes(val)) state[kind].push(val);
  renderTags(kind);
  scheduleSave();
}

function removeTag(kind, val) {
  state[kind] = state[kind].filter((t) => t !== val);
  renderTags(kind);
  scheduleSave();
}

function renderTags(kind) {
  const { container } = tagInputs[kind];
  container.innerHTML = '';
  for (const t of state[kind]) {
    const el = document.createElement('span');
    el.className = 'tag';
    el.innerHTML = `${escapeHtml(t)} <button type="button" aria-label="Remove ${escapeHtml(t)}">×</button>`;
    el.querySelector('button').addEventListener('click', () => removeTag(kind, t));
    container.appendChild(el);
  }
}

function setTier(tier) {
  const radio = document.querySelector(`input[name="tier"][value="${tier}"]`);
  if (radio) radio.checked = true;
  else document.querySelector('input[name="tier"][value="keyword"]').checked = true;
  toggleKeyBlock(tier);
}

function toggleKeyBlock(tier) {
  $('key-block').style.display = tier === 'llm-byok' ? 'block' : 'none';
}

function updateResumeCount() {
  const n = $('resume').value.length;
  $('resume-count').textContent = `${n.toLocaleString()} characters`;
}

async function onResumeFile(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    $('resume').value = text.trim();
    updateResumeCount();
    await saveAll();
    $('status').textContent = `Loaded ${file.name} ✓`;
    clearTimeout(statusTimer);
    statusTimer = setTimeout(() => { $('status').textContent = ''; }, 1500);
  } catch {
    $('status').textContent = 'Could not read that file.';
  }
}

function mergeUnique(a, b) {
  const out = [...a];
  for (const x of b) if (x && !out.includes(x)) out.push(x);
  return out;
}

// Ask the agent to derive skills/tools/years from the resume and merge them in.
async function onExtractProfile() {
  const status = $('status');
  const resume = $('resume').value.trim();
  if (!resume) { status.textContent = 'Paste a résumé first.'; return; }

  const settings = await storage.getSettings();
  if (settings.tier === 'keyword' || !settings.apiKey || !settings.model) {
    status.textContent = 'Set up the LLM tier (key + model) first.';
    return;
  }

  const btn = $('resume-extract');
  btn.disabled = true;
  status.textContent = 'Reading résumé…';
  try {
    const r = await sendToWorker({ type: 'EXTRACT_PROFILE', payload: { resume, model: settings.model } });
    if (!r) throw new Error('No response from the background worker. Open chrome://extensions, check the card for an "Errors" badge, reload it, then retry.');
    if (r.error) throw new Error(r.error);
    for (const kind of TAG_KINDS) {
      state[kind] = mergeUnique(state[kind], r.data[kind] || []);
      renderTags(kind);
    }
    if (r.data.seniority && !$('seniority').value.trim()) $('seniority').value = r.data.seniority;
    if (r.data.years != null && !$('years').value) $('years').value = r.data.years;
    await saveAll();
    status.textContent = 'Filled from résumé ✓';
    clearTimeout(statusTimer);
    statusTimer = setTimeout(() => { status.textContent = ''; }, 1800);
  } catch (e) {
    status.textContent = 'Could not read résumé: ' + e.message;
  } finally {
    btn.disabled = false;
  }
}

let saveTimer = null;
let statusTimer = null;

// Debounced auto-save. Called on every edit; also runs immediately on Save / blur.
function scheduleSave() {
  $('status').textContent = 'Saving…';
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => saveAll(), 500);
}

async function saveAll() {
  clearTimeout(saveTimer);
  const yearsRaw = $('years').value.trim();
  const profile = {
    skills: state.skills,
    tools: state.tools,
    certifications: state.certifications,
    industries: state.industries,
    roles: state.roles,
    seniority: $('seniority').value.trim().toLowerCase(),
    years: yearsRaw === '' ? null : Math.max(0, parseInt(yearsRaw, 10) || 0),
    resume: $('resume').value.trim(),
  };
  await storage.setProfile(profile);

  // Store '' when the voice is unchanged from the default, so untouched users
  // always track future default improvements; store the custom text otherwise.
  const voiceVal = $('draft-voice').value.trim();
  const draftVoice = voiceVal === DEFAULT_DRAFT_VOICE.trim() ? '' : voiceVal;

  const tier = document.querySelector('input[name="tier"]:checked')?.value || 'keyword';
  const settings = await storage.getSettings();
  await storage.setSettings({
    ...settings,
    tier,
    provider: $('provider').value,
    model: $('model').value.trim(),
    apiKey: $('apiKey').value,
    draftVoice,
  });

  const status = $('status');
  status.textContent = 'Saved ✓';
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => { status.textContent = ''; }, 1500);
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
