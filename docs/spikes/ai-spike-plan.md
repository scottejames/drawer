# AI spike: plan (proposed, waiting for Scott's go-ahead)

**Question:** can real Claude do the four jobs the prototype could only fake, well enough and cheaply enough? Round 2 showed these are now the biggest risk.

**Not in scope:** screens, AWS, accounts, web research (the garage-number lookup comes later), production code. This is throwaway code that answers a question. The eval cases it produces are kept as the start of `evals/` (E10).

## The four jobs

| # | Job | Input | Output (structured, validated) | Pass means |
|---|---|---|---|---|
| 1 | **Match** an Idea to a Project | one sentence + the Household's open Projects (titles, Things, recent Log) | the matching Project id, or none, plus a one-line reason | right Project or right "none" |
| 2 | **Listen**: turn a Log note or "What happened?" into Suggestions | the note + the Project (Steps, Facts, Events, Things) | suggested Facts, Events (date read by plain code from the text the model points to), Steps to close and new Steps | the expected Suggestions are there, and nothing asks for what the note already said (P17) |
| 3 | **Ask** | a question + who's asking + the Facts and Log they can see | an answer with its source, or "not in the Drawer yet" | right answer with the right source, or an honest "not in the Drawer yet"; never something hidden from the asker |
| 4 | **Brief** a new Step | the Step title + the Project's Things, Facts and Log | the Facts to show in its Briefing, plus a "what to say" draft | it includes what the call needs, and leaves out what it doesn't |

Hiding is applied by plain code **before** anything is sent to the model, so privacy never depends on the AI (P14). The spike checks this by including hidden data in the Household and confirming it never appears in a prompt.

## The eval set (~30 cases)
- Drawn from the 20 scenarios and from every failure in rounds 1 and 2. For example:
  - "missed my dentist appointment" must match Dentist, not Bins;
  - "Mum" must mean Jo;
  - "MOT due" eight months later is a new Project;
  - after "£340 replaced a sensor", no "note what it cost" Step;
  - after "6ft by 5ft", no "measure first";
  - Ask "what did the repair cost" finds £340 in the Log;
  - Izzy asking about her 21st gets "not in the Drawer yet".
- Each case has its expected result written **before** running, so the eval can't be fitted to the output.
- Scott reviews the case list before any run.

## Grading
- **Plain code first:** right Project id, required Facts and Events present, forbidden Steps absent, nothing from hidden data appearing in a prompt or answer.
- **Scott spot-checks about 10 outputs by eye** for tone and sense. There's no AI judge in the spike.

## How it runs
- TypeScript script in `spike/ai/`, using `@anthropic-ai/sdk`, structured outputs, and **Claude Opus 5.5**, the default model.
- Each run logs its tokens and cost per job.
- If the cost looks too high for the £20/month cap, a second pass compares cheaper models on the same cases. **That needs Scott's say-so**, because the model choice is his.

## Cost
About 30 cases × 4 jobs ≈ 120 calls per run, at roughly £3 per run on Opus 5.5. Budget: **at most £15** in total (a few runs while the prompts are tuned). The script stops before passing the budget.

## Credentials (Scott's choice)
Nothing is set up on the laptop yet. Two ways:
1. **Recommended: an API key in your usual pattern.** An owner-only `~/.config/drawer/.env` with `ANTHROPIC_API_KEY`, a `.env.example`, and the master copy in 1Password. You type the key in through a hidden prompt in a normal terminal window. The real app will need a key anyway (as an Amplify secret), so this matches what's coming and your secrets rule.
2. **The Anthropic CLI sign-in** (`ant auth login`): a browser sign-in, so there's no key to create. But it's a new tool and a different pattern from the rest of your machines.

## Output
- `docs/spikes/ai-spike-results.md`: pass rate per job, cost per call and per month at family usage, the failures, and a recommendation (good enough / needs work / rethink).
- The eval cases go into `evals/`, and the throwaway script is deleted afterwards.

## Agents
- One **builder** agent writes the script and the cases.
- The lead (this session) runs them, checks the grading and writes the results.
- No simulated users this time, because there's no UI.
