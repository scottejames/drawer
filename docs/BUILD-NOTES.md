# Build notes (raw material for the blog post)

Personas and family in these notes use made-up names: **Sam** (the ADHD parent, based on Scott), **Jo** (partner), **Izzy** (20, student), **Theo** and **Ellie** (adult children living away).

A running diary of how Family Brain is being built with Claude Code and a small team of agents. Newest at the bottom. Facts, numbers and quotes only; the polish comes when the post is written.

**The post's angle (Scott, 2026-12-14):** teach the *approach*: a software factory, with a swarm or team of agents each owning a capability (design, critique, simulated use, synthesis, build), run in loops with a human deciding. Family Brain is the worked example that makes it concrete, not the subject. Keep notes on: the roles and why each exists, the loop, what each agent costs (tokens, minutes), what worked, what failed, where the human was essential, and what we'd change.

## Approach lessons (running list)
- **Grill before you build.** About 30 questions in rounds, each with a recommended answer, turned a one-paragraph idea into a glossary, principles, scenarios and a spec in about an hour. The glossary gives every later agent the same vocabulary.
- **Principles are the factory's quality bar.** The critic agent checks screens against numbered principles, so its feedback is specific ("breaks P11") rather than taste.
- **Simulated users need constraints to be useful:** a persona, scenarios that play out over days, a ban on reading the design docs, and the instruction to act only on what's visible in screenshots. Each answers the same six questions, so their reports can be combined.
- **A simulated user's finding needs proof.** Sims reported failures the builder couldn't reproduce: they told the story from memory and from what they expected. The fix (16 Dec 2026): a screenshot and the quoted on-screen words for every finding, the script's step log as the record, a second run before reporting, no glossary for sims, and the lead spot-checking screenshots before passing anything on.
- **Diverse personas disagree, and that's the value.** One persona would have picked the wrong home screen; three surfaced the real design (a hybrid).
- **The real user still finds what the swarm misses.** Ten minutes of Scott on his phone found the done-by-mistake gap that about 25 simulated scenario runs didn't.
- **Evidence changes minds, including the human's.** Three personas independently losing information at Done was enough for Scott to reverse an earlier firm "no".
- **Run independent agents in parallel, dependent ones in sequence.** Designer → (3 users + critic in parallel) → synthesis.
- **The lead (main session) does the synthesis when it already holds all the reports.** A separate synthesiser agent would have to re-read everything; it's worth it only when the reports are too big to hold.
- **Plumbing matters:** subagents couldn't write report files, so they return text and the lead saves it. Hosted pages drop query strings, so the prototype needed an in-page switcher.
- **Amendments pile up; merge them before they cost.** By slice 2 every agent read about 16,000 words of decision records before coding, and the data-model ADR (10,000 words) was mostly marked superseded by two later ADRs. Each of three agents per PR read the old model, the new one and a reconciliation, and had to work out which won. On 16 Dec they were merged into one current `docs/MODEL.md` (about 4,900 words), kept as the place changes go, with an index so agents read only what their change touches. The old ADRs stay as history: why, not what.
- **Human gates stay in.** Every round ends with Scott deciding continue / adjust / abort, and nothing is pushed or deployed without an explicit ask.

## 2026-12-14: Day 1

### Starting point
- Scott described the idea in one long message: a family "brain" that focuses on the next small step, takes the friction out of the hard bit (the phone call), lets his partner do the prep when he hasn't got the spoons, and remembers things (the garage) for next time. AI at the heart, phone lean, desk deep, AWS, accounts linked for collaboration, and simulated users to test usability.
- The project folder was empty. Nothing in the Projects vault.

### Grilling (3 rounds, ~33 questions)
- Used the `grill-with-docs` skill (Matt Pocock's skills): interview in rounds, each question with a recommended answer so "yes" accepts it, and write the glossary as terms settle.
- Round 1 (12 questions): Household vs linked accounts, Idea → Project, "the next thing", hidden plan, spoons, central memory (Things), link types, AI autonomy, capture channels, dates, sensitive data.
- Scott's answers reshaped it more than they confirmed it:
  - "Every element must justify its existence. Too many fields will make my brain shut down." → became a design principle.
  - "Dates are just a stick to beat ADHD with: focus on information, not stimulation." → no due dates by default.
  - "We prefer to make design choices by trying and getting feedback." → principle "evidence before big decisions"; spoons and the home screen were sent to a prototype instead of being decided.
  - "Context": "If I have 5 phone calls and 10 minutes, prompt me with those." → the "What fits now" idea.
- Round 2: Scott said **no** to a follow-up question after Done ("Done is done"), and asked that each Step carry everything needed to do it, so you never leave the app → the **Briefing**.
- Round 3: magic-link sign-in, a £20/month AI cap, PWA on AWS serverless with Claude. Scott added: "Use AI for what it's good at, use software for everything else. It's tempting to overuse AI as a crutch for poor design." → principle 14, and the app must work fully when the AI is capped.
- Outputs: `GLOSSARY.md` (Household, Member, Idea, Inbox, Project, Step, Briefing, Log, Plan, Event, Thing, Fact, Suggestion…), `docs/PRINCIPLES.md` (14 principles after grilling), `docs/SCENARIOS.md` (20 realistic scenarios + 3 personas), `docs/SPEC.md`, ADR 0001.

### The agent team
- Defined in `.claude/agents/`: designer, builder (later stages), principles-critic, sim-user (one definition, played as Sam / Jo / Izzy), synthesiser.
- Simulated users drive the prototype in a real browser: Playwright using the laptop's installed Chrome (`channel: 'chrome'`), at phone size 390x844, taking screenshots and *looking at them* before deciding what to tap. They're told not to read the spec, so they can't "know" the design.
- Each round: Designer builds → 3 sim users + critic test in parallel → synthesis → Scott tries it on his phone → Scott decides.

### Round 1
- Designer built one static prototype (no build step, fake data) with three home-screen variants: a "One thing", b "Next per Project", c "What fits now" (with spoons). About 7 minutes.
- Four agents tested in parallel (about 2.5 to 9 minutes each).
- Findings that surprised us:
  - **No single winning home screen.** Sim-Sam chose c (the 10-minute window gave exactly his 4 calls); sim-Jo and sim-Izzy both chose b because it shows who's on what. Sim-Izzy on a: "like being handed Dad's to-do list."
  - **Spoons did nothing**, and sim-Sam pointed out that for him a phone call is the *hardest* thing, so effort belongs to the person, not the Step.
  - **Privacy leaked**: Izzy's present ideas for Mum appeared in Mum's Inbox, and a 21st-birthday Project was Izzy's top card.
  - **Information was lost at Done**: all three personas, independently. This is the evidence that later overturned Scott's "no" to a question after Done.
  - **Ask was confidently wrong** ("what am I getting for my 21st" → the car's call script).
  - Sim-Sam and sim-Izzy both flagged a Briefing fact, "Sam missed his June appointment", as stinging → principle 15, "No blame in the Brain".
- Practical snag: subagents were blocked from writing their report files, so they returned reports as text and the lead saved them. The agent definitions now say so.
- Published the prototype as a private claude.ai artifact so Scott could try it on his phone. Added a small switcher bar, because the hosted page can't pass `?v=` query strings.

### The real user beats the simulated ones
- Scott, trying it on his phone, tapped Done on "Call the garage" without making the call, and there was no way back once the few-second Undo toast had gone. None of the simulated users found this. → principle 16, "Every action can be taken back".

### Round 2 decisions
- Home: a **For you** section (what's yours, what's waiting on you, news about you) on top, **What fits now** chips below, and the full list one tap away. Variant a dropped. This merges what each persona wanted.
- Spoons dropped (parked as "hard for *me*").
- Scott on reversing his earlier "no": "I'm OK with you undoing my no. This aligns with design based on evidence; you have good reason to make that change." → an optional "What happened?" line on the Done screen.

### Working rules that shaped the process
- Scott's standing rule: plan first, and wait for an explicit continue / adjust / abort. Every plan is written into the Projects vault note as tasks plus a go-ahead task.
- When Scott answered "continue" while one question (Q29) was still open, it was *not* taken as a yes to that question, because it reversed something he'd said earlier. He answered it explicitly next.
- Pushover notification to Scott's phone when his input is needed, so he can step away (he went to tidy the house).

### Round 1 cost and time (from the agent run stats)

| Agent | Tokens | Minutes |
|---|---|---|
| Designer (built 3 variants) | ~106k | 7.3 |
| Sim user: Sam (6 scenarios × 3 variants) | ~96k | 8.5 |
| Sim user: Jo (5 scenarios) | ~99k | 8.9 |
| Sim user: Izzy (4 scenarios) | ~104k | 6.7 |
| Principles critic | ~82k | 2.4 |
| **Total** | **~487k** | **~16 elapsed** (testers ran in parallel) |

### The human's role (Scott raised it, 2026-12-14)
Scott is a software engineer who could write this himself, but is deliberately taking a different role. He asked: do I have enough control, and do I need to think differently to get quality, and to avoid code slop?
- **His roles so far:** product owner (the grilling and principles steer everything), judge (continue / adjust / abort at every gate), and real user (he found what the swarm missed).
- **Control gaps named honestly:**
  - he sees the lead's summaries, not the raw evidence;
  - the lead makes small calls without asking (synthesising itself, adding the switcher bar, reading "continue" as accepting several questions);
  - there's no definition of code quality yet.
- **Fix for the first two:** every round report gets a "calls I made without you" section, and Scott spot-checks raw reports.
- **Proposed approach to code quality:**
  - the human owns the shape (data model, module boundaries, interfaces) through decision records;
  - the human writes or pairs on the first slice as the example agents copy;
  - review the tests rather than every line;
  - a separate reviewer agent and a "slop-hunter" whose only job is cutting things;
  - written slop rules;
  - small deployable slices, each readable in 15 minutes;
  - CI gates for lint, types, coverage, and dependency and size budgets.
- **Key idea for the post:** slop comes from agents filling gaps with whatever is plausible. Quality comes from leaving fewer gaps: a clear shape, a good first example, executable specs (tests) and independent review.

### Engineering-quality grilling (12 questions, E1–E12)
- Before asking, the lead surveyed Scott's other repos and found **an earlier project** on the same kind of stack with a 260-line `CODING_GUIDELINES.md` and a code-smell review. The questions then built on Scott's existing standard instead of inventing one. Lesson for the post: **mine the human's existing repos for their standards**; it's the cheapest way to get their taste into the factory.
- Scott said yes to all twelve except one: the repo will be **public** (MIT licence), not private.
- Results:
  - `docs/ENGINEERING.md`, with 12 written **slop rules** and an "agent rules" section;
  - ADR 0002 (the stack);
  - two new read-only agents: **reviewer** (spec, standards and privacy) and **slop-hunter** (proposes cuts only, never additions);
  - Scott **owns the data model and privacy rules** (as an ADR) and **pairs on slice 1**, which becomes the example every agent copies;
  - a pure-TS domain core with ≥90% coverage;
  - PRs of at most 400 lines;
  - CI gates;
  - only Scott merges.
- Going public raises a new issue: the docs, scenarios and prototype data use the real family's first names and town. That needs a decision before the first push.

### Round 2 build
- Designer: ~213k tokens, ~18 minutes. Twice round 1, because it was fixing about 12 findings rather than building from scratch.
- A mid-flight change of brief worked: Scott answered Q29 while the Designer was running, and a message to the running agent added the "What happened?" box without restarting it.
- The Designer chose plain code (not AI) to read "Thursday 9am" as a date: principle 14 being followed without being told.
- Testers now use the project's own agent types (`sim-user`, `principles-critic`), so their instructions live in versioned files rather than in long prompts.

### Round 2 testing
| Agent | Tokens | Minutes |
|---|---|---|
| Designer (round 2 rebuild) | ~213k | 18.1 |
| Sim user: Sam | ~85k | 6.3 |
| Sim user: Jo | ~121k | 5.7 |
| Sim user: Izzy | ~82k | 7.2 |
| Principles critic | ~117k | 5.2 |
| **Total** | **~618k** | **~25 elapsed** |

- **Convergence:** this round mostly *confirmed* decisions (home, Done box, privacy model, short Briefing). Every persona said they'd use it. That's the signal to stop prototyping the UI.
- **The problems moved up a level.** Round 1 found UI problems; round 2 found *intelligence* problems. The Brain doesn't use what it's told, and matching is too literal. A canned prototype can't answer those, so the next experiment is an AI spike against an eval set, not another UI round. Lesson for the post: **know what your prototype can and can't test**, and switch instruments when the questions change.
- **All three personas and the critic independently found the same data-loss bug** (an ignored duplicate offer loses the Idea). Independent convergence is a strong severity signal.
- Sim-Izzy ran a proper adversarial privacy test without being told how: 14 Ask queries, guessed deep links, capture probing. Giving a persona a personal stake ("your own 21st") produced red-team behaviour for free.
- Anonymising for a public repo: the agents' private working data (reports in `.sim-output/`) stays local and gitignored; the committed docs and prototype use a made-up family and Ofcom drama phone numbers (01632).

### Naming by persona brainstorm
- Scott asked to brainstorm the app's name "with your testers". Three persona agents in parallel, no browser: about 38k tokens and 12 seconds each, the cheapest round so far.
- **The lead's own pick (Baton) was rejected by all three personas**, and "Teed Up" was one persona's favourite and the other two's worst. Names that describe one person's role split the family. Lesson for the post: **use the swarm to challenge the lead's taste, not just to test the UI**. Simulated users work for product decisions beyond usability too.
- Independent convergence again pointed the way: "Kept" and "Huddle" each appeared, unprompted, on two personas' own lists.
- Clash check: Kept was out (an existing "Kept" app tracks car and boiler maintenance, the same niche), Huddle was crowded and sounds like Slack, and Drawer was clear. Scott: "drawer is cute, do it." From here the app is **Drawer** ("Family Drawer" where it stands alone). Earlier notes keep the old name as history.
- The API key went in through a hidden-prompt script (`drawer-set-key`) that Scott ran in his own terminal. The lead checked only the file permissions, the key's prefix and length, and one free models-list call (HTTP 200). The key never entered the conversation.

### Working without the human (Scott stepped away)
- Scott's mandate: "progress as far as you can… heavy use of your critiques… prefer two-way doors… only pause if a decision cannot be undone and the critiques are not sure."
- The lead turned that into explicit limits:
  - **yes:** the spike within the approved £15, drafting the data-model ADR, local commits;
  - **no:** push, public repo, slice 1 (Scott pairs), extra spend;
  - every choice goes in a "calls I made without you" list.
- Scott's personal gate ("review the cases before any run") was **delegated to a critic agent**, not dropped. It's recorded as a delegation so he can re-check on return.
- Spike builder: ~148k tokens, ~10 minutes. 36 cases. It proved its own privacy tests, date tests and graders could fail by planting faults: the "prove a test can fail" slop rule, applied without being asked.
- **Agents' claims need checking.** The builder reported fixing a date near a real family birthday, but had changed only its own copy; the prototype still had it. The lead caught it with a grep. Lesson for the post: **verify an agent's report against the files, especially for anything privacy-related.**
- **The critic that stood in for Scott caught the builder "teaching to the test".** The prompts carried answer-specific hints ("Mum is Jo", "measure first"), so 7 cases measured whether the model reads hints, not whether it understands. The same builder wrote both the prompts and the cases, which is a classic conflict of interest. Lesson for the post: **the agent that writes the eval must not be the only one that sees it. A separate critic is your eval auditor.** The critic also found cases that would fail a right answer, a budget guard that only held per run (not across runs), and no prompt-injection test. Verdict: "OK to run after fixes 1–5". The critic took ~146k tokens and ~2.5 minutes, which is cheap insurance before spending real money.
- The slop-hunter on the data-model ADR found a design that contradicted itself (an index needing a timer the ADR says doesn't exist) and fields that copy the activity record. Its verdict was "a bit heavy", and every proposed cut was a two-way door. **Slop-hunting works on designs, not just code.**
- **The spike's own first failure was a bug in our harness, not the model.** Two of the three failures in run 1 came from the prompt listing Things without ids. Lesson for the post: **read the failing outputs before you blame the model or tune the prompt.** After the fix (with a test that failed first), runs 2 and 3 both scored 42/43. The one remaining failure was a judgement call, left for the human rather than "tuned away".
- Spike cost: **$1.59 for 3 full runs of 43 cases** (budget £15). The critic and fix loop before any money was spent cost more in tokens than the runs did, and was worth it.
- Folding the critiques into the ADR: the reviewer and the slop-hunter disagreed in three places (an index, version numbers, array fields). The lead wrote down how each was resolved, and an editor agent applied it. **Contradictory critics are useful: they mark the decisions that need a stated reason.**

### The real user overruled the simulated ones
- Round 3 scored 6–6.5/10 with simulated users, and the UX reviewer called it "a lot better". When Scott tried it himself, he said: "I mostly hate the user interface. It's very jumbled."
- What he wanted was structure the simulated reviewers had pushed out: **a clean list of Ideas, a clean list of Projects, and a project page that shows the next step with its context**, plus a visible way to **record what happened on a call** ("no answer, ring back tomorrow"; "booked in next week, need to clean the car first").
- He also naturally said "ideas", "projects" and "notes": the words the UX reviewer had renamed away.
- Lesson for the post: **simulated users converge on what they're told to optimise.** The newcomer persona optimised for "no jargon, fewest elements" and drifted towards a flat job feed. The owner's mental model was lists and projects. Simulated rounds find bugs and friction cheaply. **Direction comes from the human trying it.** Put the human's own hands on it earlier, and don't let a round of simulated ratings stand in for that.
- The lead stopped the designer agent mid-run when the feedback landed, rather than let it finish work in the old direction.

## The real user's examples beat the spec's model
Round 4 was clean but built around "the next step". Scott's own stories (Christmas presents, a stolen motorbike that turned up again, a slow electrician) showed real projects grow context, spawn errands and change direction. A spec written up front assumed a queue; one walk through a real story was enough to show it was wrong. Lesson for the factory: feed the agents real stories from the human early, and treat the data model as a hypothesis until those stories fit it. (Round 5: `docs/scenarios-nonlinear.md`.)

## Simulated testers walk the happy path unless you forbid it
Scott spotted why round 3 passed review and still felt jumbled: the testers tried simple cases, in one sitting, with five lines of data. A simple screen always looks fine under those conditions. The fix went into the agents' instructions, not just one round's brief: every scenario now lists its twists (the duplicate purchase, the out-of-date page, finding a reference while on hold, a present hidden from the person it's for), runs over several sittings with realistic amounts of data, and the testers must report what the screen *can't hold*. The human's job here was noticing the blind spot; the factory's job is to make sure the fix is permanent.
