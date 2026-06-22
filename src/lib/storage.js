// Thin async wrapper over chrome.storage.local.
// Mirrors the storage shape from the scaffold so popup/options logic stays simple.
//
// Keys:
//   profile  -> { skills:[], tools:[], years:number|null }
//   judged   -> [ { link, company, role, verdict, score, date } ]
//   settings -> { tier, provider, model, apiKey, proxyUrl }

const DEFAULTS = {
  // The most recent verdict + job, so the popup can restore the card on reopen.
  lastResult: null,
  profile: {
    skills: [], tools: [], certifications: [], industries: [], roles: [],
    seniority: '', years: null, resume: '',
  },
  judged: [],
  settings: {
    tier: 'keyword', // 'keyword' | 'llm-byok' | 'llm-hosted' (deferred)
    provider: 'openrouter', // 'openrouter' | 'anthropic' | 'openai'
    model: '', // user-editable, no default chosen yet
    apiKey: '',
    proxyUrl: '',
    draftVoice: '', // editable drafting voice; '' means use the built-in default
  },
};

async function get(key) {
  const out = await chrome.storage.local.get(key);
  if (out[key] === undefined) return structuredClone(DEFAULTS[key]);
  // Shallow-merge over defaults so newly added fields are always present.
  if (DEFAULTS[key] && !Array.isArray(DEFAULTS[key]) && typeof DEFAULTS[key] === 'object') {
    return { ...structuredClone(DEFAULTS[key]), ...out[key] };
  }
  return out[key];
}

async function set(key, value) {
  await chrome.storage.local.set({ [key]: value });
  return value;
}

// Stable identity for a judged posting, used to de-dupe the history.
// Prefer the URL (minus hash); fall back to role+company; null means "no
// reliable key" so we don't merge unrelated entries.
function normUrl(u) {
  try { const x = new URL(u); x.hash = ''; return x.origin + x.pathname + x.search; }
  catch { return u || ''; }
}
function judgedKey(j) {
  if (j.link && /^https?:\/\//i.test(j.link)) return 'url:' + normUrl(j.link);
  const rc = [(j.role || '').trim().toLowerCase(), (j.company || '').trim().toLowerCase()]
    .filter(Boolean).join('|');
  return rc ? 'rc:' + rc : null;
}

export const storage = {
  getProfile: () => get('profile'),
  setProfile: (p) => set('profile', p),

  getSettings: () => get('settings'),
  setSettings: (s) => set('settings', s),

  getLastResult: () => get('lastResult'),
  setLastResult: (r) => set('lastResult', r),
  clearLastResult: () => set('lastResult', null),

  getJudged: () => get('judged'),
  setJudged: (list) => set('judged', list),
  // Insert at top; if an entry for the same posting exists, replace it.
  async upsertJudged(entry) {
    const list = await get('judged');
    const key = judgedKey(entry);
    const next = key ? list.filter((j) => judgedKey(j) !== key) : list;
    next.unshift(entry);
    return set('judged', next);
  },
  async clearJudged() {
    return set('judged', []);
  },

  DEFAULTS,
};
