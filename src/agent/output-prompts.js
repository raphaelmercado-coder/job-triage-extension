// Agent outputs that build on the same resume + job context as the triage.
// Generated on demand (a button on APPLY/MAYBE verdict cards), one LLM call each.
//
// Voice & tone follow cover-letter-voice-and-tone.md: lead with the client's
// need, specifics over adjectives, honesty via the gaps list, no desperation,
// channel-matched length, hard banned-phrase list, no em dashes, no AI filler.
//
// OUTPUT_KINDS  — lightweight metadata the popup uses to render buttons.
// OUTPUT_PROMPTS — { system, buildUser } per kind, used by the service worker.
//   buildUser(profile, job, extra) — extra may carry { gaps, matched } from the verdict.
//
// Adding a new output = one entry in each. Nothing else changes.

export const OUTPUT_KINDS = [
  { id: 'cover_letter', label: 'Cover letter' },
  { id: 'why_fit', label: 'Why I fit' },
  { id: 'recruiter_dm', label: 'Recruiter DM' },
];

// Banned phrases that flood job boards and get applications skipped.
const BANNED = [
  'I am writing to apply for', 'hardworking and passionate', 'fast learner',
  'team player', 'Dear Sir/Madam', 'at your earliest convenience',
  'I would be grateful for the opportunity', 'kindly consider my application',
  'Pursuant to', 'I am the perfect candidate', 'I wear many hats',
];

// The editable voice — this is the default the user sees in Options and can change.
export const DEFAULT_DRAFT_VOICE = [
  'You write job applications for a candidate. Output clean, plain, professional English a busy client can skim. Sound like a capable, warm peer, never stiff, never desperate.',
  '',
  'VOICE RULES:',
  "- Lead with the client's stated need, in their words. Never open with your life story or a generic greeting.",
  '- Specific over adjective: outcomes, numbers, named tools. Do not list adjectives about yourself.',
  '- Short, plain sentences, one idea each. Short paragraphs, 1 to 3 sentences. Leave white space.',
  '- No desperation: never mention needing the job or money, never beg, never undercut rates.',
  "- No em dashes anywhere. No AI filler words (passionate, hardworking, dynamic, leverage, synergy, 'I am confident that', 'in today's fast-paced world').",
  `- Never use any of these banned phrases: ${BANNED.map((p) => `"${p}"`).join('; ')}.`,
].join('\n');

// Correctness guardrails — always enforced, NOT editable. Appended after the voice.
const LOCKED_CORE = [
  'NON-NEGOTIABLE (always applies):',
  "- Use ONLY skills, tools, and experience present in the candidate's profile/resume. Never invent. If a required skill is missing, leave it out or honestly bridge from a real adjacent skill (\"I have not used X but run the same workflow in Y\"). Never fake it.",
  '- Output ONLY the requested text: no preamble, no explanation, no markdown, no subject line unless asked, no signature, no bracketed placeholders.',
].join('\n');

// Compose the drafting system prompt: the user's voice (or the default) + locked core.
export function composeDraftSystem(voice) {
  const v = voice && voice.trim() ? voice.trim() : DEFAULT_DRAFT_VOICE;
  return `${v}\n\n${LOCKED_CORE}`;
}

// Per-channel length and register guidance (from the voice guide).
const CHANNEL_GUIDE = {
  upwork: 'Upwork proposal: 3 to 5 short lines. Result first, one relevant proof, one question. No long intro.',
  onlinejobs: 'OnlineJobs.ph direct reply: short and polite, clean professional English, a little structure is fine.',
  linkedin: 'LinkedIn / direct message: 4 to 6 short lines, one specific proof, one easy next step.',
  email: 'Email to a direct client: 4 to 6 short lines, one specific proof, one next step.',
  generic: 'Direct application: complete and structured, 4 to 6 short lines, one specific proof, one next step.',
};

function channelOf(job) {
  let host = '';
  try { host = new URL(job.url).hostname.replace(/^www\./, ''); } catch { host = ''; }
  if (host.includes('upwork')) return 'upwork';
  if (host.includes('onlinejobs')) return 'onlinejobs';
  if (host.includes('linkedin')) return 'linkedin';
  return 'generic';
}

function candidateBlock(profile) {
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
    ? `RESUME:\n${resume}${declared ? `\n\nALSO DECLARED:\n${declared}` : ''}`
    : `PROFILE:\n${declared || '(no details provided)'}`;
}

function jobBlock(job) {
  const meta = [job.role && `Role: ${job.role}`, job.company && `Company: ${job.company}`]
    .filter(Boolean).join('\n');
  return `${meta ? meta + '\n' : ''}${job.text}`;
}

// Honest framing line built from the verdict's gaps (do not fake the missing).
function gapsLine(extra) {
  const gaps = extra && Array.isArray(extra.gaps) ? extra.gaps : [];
  return gaps.length
    ? `\nKNOWN GAPS (do not claim these; if relevant, bridge honestly from a real skill or leave out): ${gaps.join(', ')}`
    : '';
}

export const OUTPUT_PROMPTS = {
  cover_letter: {
    buildUser: (profile, job, extra) => {
      const channel = channelOf(job);
      return [
        candidateBlock(profile),
        '',
        'JOB POSTING:',
        jobBlock(job),
        gapsLine(extra),
        '',
        `CHANNEL: ${CHANNEL_GUIDE[channel]}`,
        '',
        'Write the application using this 4-move spine and nothing extra:',
        "1. Their need, restated in one line (shows you read the post).",
        '2. Your proof: 1 to 2 specifics with numbers or named tools, from the profile only.',
        '3. Fit or availability, or offer a short paid trial as confidence (not as a discount).',
        '4. One concrete, low-friction next step that makes it easy to say yes.',
        'Match the length and register to the channel above.',
      ].join('\n');
    },
  },

  why_fit: {
    buildUser: (profile, job, extra) => [
      candidateBlock(profile),
      '',
      'JOB POSTING:',
      jobBlock(job),
      gapsLine(extra),
      '',
      'Write 3 to 4 "why I fit" talking points:',
      '- Format as a plain bulleted list, each line starting with "- ".',
      '- Each point ties one concrete strength from the profile to a specific requirement in this job.',
      '- One sentence each. Specific, with numbers or named tools where possible. No fluff, no repetition.',
      "- Usable in an application's \"why this role\" box or as interview answers.",
    ].join('\n'),
  },

  recruiter_dm: {
    buildUser: (profile, job, extra) => [
      candidateBlock(profile),
      '',
      'JOB POSTING:',
      jobBlock(job),
      gapsLine(extra),
      '',
      'Write a short outreach message (60 to 90 words) to the recruiter or hiring manager for this role:',
      "- Open with the role and why it fits, not with \"I am writing to apply\".",
      '- Mention one or two standout proofs from the profile, with specifics.',
      '- End with a light ask (open to a quick chat / happy to share more).',
      '- First person, conversational, LinkedIn-length.',
    ].join('\n'),
  },
};
