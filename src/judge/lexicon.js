// Lexicons used by the keyword judge and the router's scam gate.
// Keep them in one file so they are easy to extend.
//
// LEX  - recognizable skills/tools/requirements the matcher looks for in a job.
// SCAM - hard-stop signals. If any appear, the ROUTER forces SKIP (no judge can override).
// SOFT - soft flags. The keyword judge nudges the score down but does not hard-stop.
//
// These are seed lists. Extend them as you see real postings.

export const LEX = [
  // languages
  'javascript', 'typescript', 'python', 'java', 'c#', 'c++', 'go', 'golang', 'ruby',
  'php', 'rust', 'kotlin', 'swift', 'scala', 'sql', 'html', 'css', 'bash', 'shell',
  // frontend
  'react', 'vue', 'angular', 'svelte', 'next.js', 'nextjs', 'tailwind', 'redux',
  'webpack', 'vite', 'graphql', 'rest', 'api',
  // backend / infra
  'node', 'node.js', 'express', 'django', 'flask', 'fastapi', 'rails', 'spring',
  'postgresql', 'postgres', 'mysql', 'mongodb', 'redis', 'kafka', 'rabbitmq',
  'docker', 'kubernetes', 'terraform', 'ansible', 'aws', 'gcp', 'azure',
  'ci/cd', 'jenkins', 'github actions', 'linux',
  // data / ml
  'machine learning', 'deep learning', 'tensorflow', 'pytorch', 'pandas', 'numpy',
  'data analysis', 'data engineering', 'etl', 'spark', 'tableau', 'power bi',
  // design / product
  'figma', 'sketch', 'adobe', 'photoshop', 'illustrator', 'ux', 'ui', 'wireframe',
  'prototyping', 'user research',
  // marketing / ops / general
  'seo', 'sem', 'google analytics', 'hubspot', 'salesforce', 'crm', 'copywriting',
  'content marketing', 'social media', 'project management', 'agile', 'scrum',
  'jira', 'notion', 'excel', 'powerpoint', 'accounting', 'bookkeeping',
  'customer support', 'communication', 'leadership',
];

export const SCAM = [
  'registration fee',
  'pay to apply',
  'application fee',
  'training fee',
  'starter kit',
  'send money',
  'wire transfer',
  'upfront payment',
  'upfront fee',
  'processing fee',
  'pay a fee',
  'deposit required',
  'buy your own equipment to start',
  'gift card',
  'western union',
  'cryptocurrency payment',
  'pay for training',
];

export const SOFT = [
  'rockstar',
  'ninja',
  'work hard play hard',
  'wear many hats',
  'fast-paced environment',
  'unlimited pto',
  'like a family',
  'we are a family',
  'competitive salary', // vague, no number
  'must be available 24/7',
  'no work-life balance',
];
