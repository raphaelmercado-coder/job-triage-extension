# Portfolio Handoff — add the "Job Triage" project to raphaelmercado.dev

This briefs the agent building raphaelmercado.dev. Everything needed is here; no
other context required. Goal: add a **Job Triage** project — a card in the
projects grid plus a detail section/page that **embeds the live interactive demo**.

---

## Links (source of truth)

- **Live interactive demo:** https://raphaelmercado-coder.github.io/job-triage-extension/demo/
- **Repository (MIT):** https://github.com/raphaelmercado-coder/job-triage-extension
- **Install / download:** https://github.com/raphaelmercado-coder/job-triage-extension/releases/latest
- **Full case study (reusable copy):** https://github.com/raphaelmercado-coder/job-triage-extension/blob/main/docs/CASE-STUDY.md
- **Architecture diagram:** Mermaid flowchart in the repo README (re-render to SVG or screenshot if you want a visual).

---

## Voice and tone (match Raph's writing — non-negotiable)

Plain, specific, confident. **No em dashes. No AI filler** (passionate, hardworking,
dynamic, leverage, synergy, seamless, "in today's fast-paced world"). Specifics
over adjectives. Lead with what it does, not adjectives about it. (This is the same
rule the product itself enforces, so the page should embody it.)

---

## The interactive demo is the hook — lead with it

Embed the live demo. It runs the real keyword-judging engine client-side (the same
code the extension ships), so a visitor can pick a sample or edit a profile + job
and get a live APPLY / MAYBE / SKIP verdict, including a scam post that gets
force-flagged SKIP. It needs no API key.

**Recommended: iframe embed** (works with any stack):

```html
<div class="job-triage-demo">
  <iframe
    src="https://raphaelmercado-coder.github.io/job-triage-extension/demo/"
    title="Job Triage — live demo"
    style="width:100%; height:760px; border:1px solid #2a2f3a; border-radius:12px;"
    loading="lazy"></iframe>
  <p><a href="https://raphaelmercado-coder.github.io/job-triage-extension/demo/" target="_blank" rel="noopener">Open the demo in a new tab ↗</a></p>
</div>
```

Notes:
- The demo is **dark-themed** (background `#0f1115`). Place it on a dark/neutral
  section, or wrap it so it sits well in the page.
- It's responsive; the two columns stack under ~720px. On phones an iframe can feel
  cramped, so keep the "Open in new tab" link as a fallback.
- Desktop height ~760px is comfortable; adjust if your column is narrow.

**Alternative: inline natively (only if you have a reason to).** The demo is
self-contained vanilla JS at `/demo` in the repo and imports the real judge from
`/src/judge`. To port it you'd copy `demo/`, plus `src/judge/*` and
`src/lib/messaging.js`, keeping the relative import paths. The iframe is simpler and
recommended unless inlining is specifically wanted.

---

## Ready-to-use copy (edit freely, keep the voice)

**Project name:** Job Triage

**Tagline (one line):**
> Should you apply to this job? Click one button and find out.

**Card blurb (~40 words):**
> A Chrome extension that judges any job posting against your résumé — APPLY,
> MAYBE, or SKIP — and drafts a tailored cover letter. Free and offline by default,
> with an optional bring-your-own-key AI tier. The live demo runs the real engine
> in your browser.

**Detail intro (~80 words):**
> Job Triage reads the job posting you're already viewing, scores it against your
> résumé, and returns APPLY, MAYBE, or SKIP with reasons. On qualifying roles it
> drafts a cover letter, talking points, or a recruiter message grounded in your
> real experience. It runs free and offline out of the box; adding your own API key
> turns on résumé-aware AI verdicts and drafting. Built as a Manifest V3 extension
> with no framework and no build step.

**Engineering highlights (bullets — this is what signals real systems work):**
- One pluggable judge behind a single contract, so the tier is a setting, not a
  rewrite. The offline keyword tier is also the fallback, so the tool never leaves
  the user stuck.
- A deterministic scam gate the model cannot override: pay-to-apply and fee posts
  are forced to SKIP by code, on top of any judge's output.
- Rubric-as-arithmetic prompting that lets a cheap model judge like an expensive
  one: stepwise method, defined terms, named failure modes, one worked example.
- Prompt caching for cost: the résumé sits in a stable prefix and only the job text
  changes per call, so repeat judgments bill a fraction of the input.
- API key isolated in the background service worker; it never touches the page.
- Editable drafting voice with separate, non-editable honesty rules, so a user can
  retune the tone but can't make it claim a skill the résumé doesn't show.

**Status line:** Public beta, in daily use. Open source (MIT).

**Tech tags:** Chrome Extension (Manifest V3) · Vanilla JS / ES Modules · OpenRouter
(BYO-key) · Prompt caching · No build step · MIT

---

## Suggested page structure (flexible)

1. Title + tagline
2. **Live demo** (the iframe) — lead with it
3. The problem (2–3 sentences)
4. What I built (short)
5. Engineering highlights (the bullets above)
6. Tech tags
7. Links: Code · Install (the demo is already embedded)

---

## Visuals (optional)

- **Hero/screenshot:** capture the verdict card from the live demo (an APPLY result
  shows the green badge, score meter, and matched/gap chips).
- **Architecture:** re-render the README's Mermaid flowchart as an SVG, or screenshot it.
- **Palette** (to harmonize with the embedded demo): bg `#0f1115`, panel `#171a21`,
  border `#2a2f3a`, accent `#5b8cff`, APPLY `#34c77b`, MAYBE `#e8b341`, SKIP `#ef5d63`.

## Do not

- Do not put any API key anywhere in the page. The demo is keyless by design
  (keyword tier runs live; the AI output is shown as a fixed sample).
- Do not invent metrics. Honest status only: shipped public beta, used daily. No
  user-count or accuracy claims.

## Optional meta (SEO)

- Title: `Job Triage — résumé-aware job triage Chrome extension`
- Description: `A Chrome extension that scores any job against your résumé (APPLY/MAYBE/SKIP) and drafts a tailored cover letter. Free, offline, open source.`
