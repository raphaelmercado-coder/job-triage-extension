# src/agent — application outputs

## Purpose
Turn the same resume + job context the judge already has into things the user can
actually send: a cover letter, "why I fit" talking points, a recruiter DM.

## When they run
Only on **APPLY / MAYBE** verdicts, and only on an **LLM tier** (they need a real
model). On the keyword tier the popup shows a hint to enable the LLM tier instead.
Generation is **on demand** — a button per output, one LLM call each. SKIP shows
no buttons.

## How it's wired
- `output-prompts.js` exports `OUTPUT_KINDS` (button metadata for the popup) and
  `OUTPUT_PROMPTS` (`{ system, buildUser }` per kind, used by the service worker).
- Popup sends `{ type: 'GEN_OUTPUT', payload: { kind, profile, job } }`.
- `background/service-worker.js` → `genOutput()` runs the prompt through the same
  `fetchCompletion()` the triage uses (same provider, key, timeout). Returns `{ text }`.
- Popup renders the text with Copy + Regenerate.

## Guardrails
- One shared `BASE_SYSTEM` forbids fabricating employers, titles, metrics, or skills
  not shown in the resume. Thin resume → stay general, don't invent.
- Output is plain text only (no markdown fences, no bracketed placeholders).
- Rendered with `textContent`, never `innerHTML`, so model output can't inject markup.

## Adding a new output
One entry in `OUTPUT_KINDS` + one in `OUTPUT_PROMPTS`. The button, message routing,
and render path are generic — nothing else changes.
