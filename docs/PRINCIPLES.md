# Design principles

Living list: add, sharpen or drop principles as we learn. Each one has a short reason.

1. **Next thing, not the whole thing.** Show the smallest useful next action, with everything needed to do it already there.
   *Why:* looking at the whole job is what causes overwhelm.
2. **Everything to hand.** The next step comes with what's needed to do it, a phone number, a reference or a note, on the same page, so you never have to go somewhere else (the log book, a website, an old email) to do it. *(Reworded by Scott, 17 Dec 2026.)*
   *Why:* hunting for the phone number is the friction that stops the call.
3. **Every element earns its place.** Nothing appears on screen, and no field exists, without a clear reason tied to what the person is trying to get done right now. Default to hidden.
   *Why:* too many fields make an ADHD brain shut down.
4. **Structure serves the idea, never grit.** Capture is one sentence. Structure is added lightly, mostly by the AI, and never demanded up front.
   *Why:* friction at capture means ideas never get written down.
5. **Information, not stimulation.** No default due dates, no streaks, no nagging. Dates exist only where the real world has them (appointments, deadlines).
   *Why:* dates and alerts are a stick to beat ADHD with.
6. **AI suggests, people decide.** The AI can add Suggestions anywhere (shown as "not checked yet"), but only a Member turns one into fact, with "Looks right". When the Drawer doesn't know, it says "not in the Drawer yet" rather than guess.
   *Why:* the Drawer is only useful if it can be trusted.
7. **Evidence before big decisions.** Settle big design choices by prototyping and feedback (including the simulated users), not by debate.
   *Why:* we can't predict what will feel right; trying is cheaper than arguing.
8. **Build only what has proved it's needed.** Promising extensions go on the Later list until there's evidence for them.
   *Why:* every feature adds friction and upkeep.
9. **Memory looks after itself.** Long-term memory (Things and Info) builds up from Projects without people curating it, but bad or stale data is easy to correct or retire.
   *Why:* nobody will maintain a database by hand.
10. **Anyone can pick up the next step.** By default whoever has the time and the spoons does it; assigning is optional.
   *Why:* collaboration means one person can do the prep while another does the hard bit.
11. **Phone is lean, desk is deep.** The phone is for capture and doing the next thing on the go; reorganising (combining Projects, moving lines around, cleanup) lives on the desk. *(Reworded by Scott, 17 Dec 2026.)*

12. **The human judges what's sensitive; the system protects all of it.** No content policing, but all data is encrypted at rest.

13. **Done is done.** After trying the next step, one tap says how it went: Done, or Couldn't do it with an optional line on what happened, kept in Notes. *(Reworded by Scott, 16 Dec 2026.)*
   *Why:* a prompt after every action is grit, but round 1 showed key information (appointment times, figures) was lost when there was nowhere to put it. Scott changed his Q15 answer on that evidence (2026-12-14), and after round 3 chose to show the box after Done and Not yet rather than beside Done. On 16 Dec (slice 3) he kept it only for Couldn't do it: Done just ticks.
14. **AI for what it's good at, software for everything else.** AI turns messy words and photos into Suggestions, does research and answers questions. Lists, links, dates, permissions and search are plain code. The app must work fully, just with less help, when the AI is off or capped.
   *Why:* it's tempting to use AI as a crutch for weak design, and anything that has to be exactly right (dates, who can see what) should be deterministic.
15. **No blame in the Drawer.** Record what happened, never who failed ("appointment missed, needs rebooking", not "Sam missed it").
   *Why:* the Drawer is shared and lasts for years; anything that reads as a telling-off makes people avoid it. (Round 1: simulated users Sam and Izzy.)
16. **Every action can be taken back, and a Drop for 30 seconds.** Anything done by mistake (Done, Looks right) can be undone later, not just in a few-second toast. A Drop is the exception: deleted means deleted, so its Undo lasts 30 seconds and the line is then erased.
   *Why:* if mistakes are permanent, people hesitate before every tap. (Round 1: Scott, the real user.) A dropped line left on the page as a trace was a distraction, not a safety net (Scott, 18 Dec 2026).
17. **The Drawer listens.** Anything someone has written (a note, "What happened?", a correction) is used. The app never asks for, or contradicts, something it has already been told.
   *Why:* round 2: every persona lost trust when the next step asked for the cost they'd just typed, or a Step's Info said "measure first" after they'd measured.
18. **Prefer the AWS way.** Don't recreate a feature AWS already provides. Use the managed service (Cognito for sign-in, SES for email, S3 for files, KMS for keys) before writing our own, and deviate only with a stated reason in an ADR.
   *Why:* a managed feature is already built, secured and looked after; our own copy is more code to write, test and get wrong. (Scott, 2026-12-14, choosing Cognito's email code over a hand-built magic link.)
19. **Meaning is shown when it's inferred, then fixed.** The app may infer meaning from text as it's entered (a tick, a date to agree, who it's for). It must say plainly what it has understood before the text is saved, and let the person change it. Once they accept, that meaning is stored as their choice. Nothing re-reads the text later to work things out behind their back.
   *Why:* round 7 budgets read "Izzy: £50" as a budget and silently summed ticked lines; "about £35" and a missing colon made the totals quietly wrong, which is what makes people double-check and give up. Inferring at entry keeps typing quick; showing it and then fixing it keeps it from becoming fragile hidden logic. (Scott, 2026-12-14.)
20. **Don't move what the person is looking at.** An action changes the screen in place: the scroll position, focus and open panels stay where they were, and the result of the action is visible where it happened, without hunting. The view moves only for a good reason the person would expect, such as opening a different page, and then it lands on what they just did.
   *Why:* round 9: in desk view, adding a note jumped the panel back to the top, so the note Scott had just written was off-screen. If you can't see the result of your action, you can't trust it happened. (Scott, 2026-12-14.)
21. **Notes record what the page can no longer show.** When an action removes something from the page (someone taken off the page, a step that couldn't be done and why), a short note in Notes says what happened, by whom and when. What the page still shows (a tick, an agreed date) carries its own who and when on its line, and isn't repeated in Notes.
   *Why:* round 7's "where was I?" and "who did what, when" needed a trace of actions, but logging every action buried the conversation. (Scott, 14 Dec 2026 proposal, accepted 15 Dec 2026; see [`rounds/notes-proposal.md`](rounds/notes-proposal.md). Example reworded by Scott, 16 Dec 2026: Waiting on that's over now stays on the page as a trace. Examples changed 18 Dec 2026: a dropped line, and a Waiting on that's over, leave the page and are erased, P16.)
