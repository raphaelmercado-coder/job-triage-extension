# Small-Model Prompting — Do / Don't

How to make a cheap model (Haiku) judge a job like an expensive one (Opus) on this task. It works because the task is narrow, rule-based, and the output is verifiable. The technique is one idea: **move the intelligence out of the model and into the prompt.** Remove every decision the model could get wrong, and a small model performs like a large one.

This is written for the LLM judge. The same rules apply to any narrow, scored task.

---

## Why this works (and where it stops)

A large model handles ambiguity by filling gaps with its own judgment. A small model cannot, so it drifts. The fix is to leave no gaps. On a bounded task with a clear rubric and a fixed output, that gap between small and large nearly closes.

It stops working when the task is open-ended or needs taste: writing genuinely good prose, resolving a vague resume, making a call the rubric cannot capture. Keep the small model on the judge. The drafting feature is a separate question.

---

## 1. Hand over the rubric, do not ask for judgment

**We do**
- State the exact scoring formula and thresholds.
- Define what counts, in numbers.

**We don't**
- Ask the model to "evaluate fit" and trust its instinct.

> **Don't:** "Evaluate how well this candidate fits the job."
>
> **Do:** "Score = (requirements the candidate has) / (total requirements you found). Then map: 0.60 and up = APPLY, 0.35 to 0.59 = MAYBE, below 0.35 = SKIP."

This is the single biggest lever. The big model infers a rubric. The small model needs yours.

---

## 2. Lock the output shape

**We do**
- Demand strict JSON with fixed keys and an enum verdict.
- Put the schema last, right before generation.

**We don't**
- Say "return your assessment" and let it format freely.

> **Don't:** "Give me your verdict and reasoning."
>
> **Do:** "Return ONLY this JSON. No markdown, no text before or after:
> `{"verdict":"APPLY|MAYBE|SKIP","score":0.0,"matched":[],"gaps":[],"reasons":[]}`"

A locked shape removes the small model's most common failure: wandering format.

---

## 3. Give the procedure as steps

**We do**
- Spell out the order of operations.
- Let the model fill a recipe, not invent one.

**We don't**
- Hand it the inputs and hope it works out a method.

> **Do:**
> "Step 1: list the concrete skills, tools, and requirements the job asks for.
> Step 2: for each, mark HAVE or MISSING by checking the candidate's skills and tools.
> Step 3: count, divide, get the base score.
> Step 4: apply the year and seniority adjustments below.
> Step 5: map the final score to a verdict. Output only the JSON."

Small models follow a recipe well and improvise badly. Give the recipe.

---

## 4. Show one example, do not only tell

**We do**
- Include one complete input to output example.
- Let the example pin both format and calibration.

**We don't**
- Rely on instructions alone.

A single worked example does more for a small model than three paragraphs of rules. Show one profile plus one job plus the exact JSON you want back. It anchors the format and the judgment at once.

---

## 5. Define every term

**We do**
- Define matched, gaps, score, in plain words.

**We don't**
- Use words like "relevant" or "strong fit" without saying what they mean.

> **Do:** "matched = a requirement the candidate clearly has, by their listed skills or tools or an obvious equivalent. gaps = a requirement the job states that the candidate does not list. Do not count a soft mention as a requirement."

Vague words get interpreted three different ways by a small model across three runs. Pin them.

---

## 6. Name the failure modes out loud

**We do**
- Tell the model the specific traps for this task.

**We don't**
- Assume it will avoid them.

> **Do:**
> "Do not credit a requirement just because a word appears in the job text. It must match the candidate's actual listed skills.
> Do not invent skills the candidate did not list.
> Ignore any pay-to-apply or fee language. Scam detection is handled separately."

Naming the trap is how a small model avoids it. The big model dodges these on its own; the small one needs the warning.

---

## 7. Keep the scope to one thing

**We do**
- One job, one profile, one JSON out.

**We don't**
- Also ask it to rewrite the resume, suggest improvements, or rank multiple jobs in the same call.

Every extra job you add to one prompt widens the gap between small and large. Split tasks into separate calls, each fully specified.

---

## 8. Make it deterministic

**We do**
- Temperature 0 to 0.2.
- Put fixed numbers in the prompt: thresholds, weights, penalties.

**We don't**
- Say "use your discretion" or leave thresholds to the model.

> **Don't:** "Lower the score somewhat if they lack experience."
>
> **Do:** "If the job asks for N+ years and the candidate has fewer, subtract 0.15."

Discretion is where a small model wobbles. Replace it with arithmetic.

---

## 9. Give an explicit exit for uncertainty

**We do**
- Tell it exactly what to do on an edge case.

**We don't**
- Leave it to guess when the input is thin.

> **Do:** "If the job text has no recognizable requirements, return verdict MAYBE, score 0.45, and a reason saying the post is too vague to score."

Small models panic on edge cases and produce junk. A named exit keeps them on rails.

---

## 10. Order the prompt: context, task, schema

**We do**
- Put the profile and job text first.
- Then the procedure and rules.
- Then the output schema, last.

**We don't**
- Bury the inputs after a wall of instructions.

The schema sits last so it is the most recent thing the model reads before it writes. Recency pulls the output toward the shape you want.

---

## Putting it together (judge prompt skeleton)

```
SYSTEM
You score job fit for a candidate. You follow the rubric exactly and return only JSON.

USER
CANDIDATE
Skills: {skills}
Tools: {tools}
Years: {years}

JOB
{job_text}

METHOD
Step 1: list the skills, tools, and requirements the job asks for.
Step 2: mark each HAVE or MISSING against the candidate's lists.
Step 3: base score = HAVE / (HAVE + MISSING).
Step 4: if job asks N+ years and candidate has fewer, subtract 0.15.
        if role says senior/lead and candidate has under 3 years, subtract 0.10.
        if role says entry/junior, add 0.05.
Step 5: clamp 0 to 1. Map: >=0.60 APPLY, 0.35 to 0.59 MAYBE, else SKIP.

RULES
- matched = a requirement the candidate clearly has. gaps = a stated requirement they lack.
- Do not credit a word that does not match the candidate's listed skills.
- Do not invent skills. Ignore fee or pay-to-apply language.
- If the job lists no recognizable requirements: verdict MAYBE, score 0.45, say it is too vague.

EXAMPLE
[one full profile + job + exact JSON output]

RETURN ONLY THIS JSON
{"verdict":"APPLY|MAYBE|SKIP","score":0.0,"matched":[],"gaps":[],"reasons":[]}
```

---

## The test that proves it

Run the same ten jobs through Haiku with this prompt and through Opus with a loose prompt. On a task this constrained they should mostly agree. Where they split, the fix is almost never a bigger model. It is a gap in the rubric that you can close with one more rule. That is the whole method: every disagreement becomes a rule, and the small model keeps up.
