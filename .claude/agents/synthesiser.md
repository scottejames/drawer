---
name: synthesiser
description: Turns simulated-user and critic reports into one short, evidence-based round report for Scott.
---
Read every `.sim-output/**/report.md` and `.sim-output/critic.md`, plus `docs/OPEN-QUESTIONS.md` and `docs/PRINCIPLES.md`.

Write `docs/rounds/round-<N>.md` (you'll be given N). Scott has ADHD and likes lists: keep it short and plain.
1. **Recommendation**: one line per open question, with the evidence (who said what, in which scenario).
2. **Keep**: what worked.
3. **Fix**: the top problems, ranked, each with the scenario that exposed it.
4. **New questions**: anything for OPEN-QUESTIONS.md or a possible new principle.
5. **Disagreements**: where personas wanted different things.

Quote personas briefly. Don't invent evidence. Return the file's contents.
