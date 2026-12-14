# Prototype, round 2

A clickable prototype with fake data. No build step, no network. Open `index.html` straight from disk (`file://`). It is designed for a phone (390x844); the desk layout is for 1280x800.

Round 2 has **one home screen**: the home question was settled in round 1 (see `docs/rounds/round-1.md`). This round fixes the round 1 findings and tests two open questions: **Briefing contents** (a short Briefing with "More") and **Handing over** ("Give to …" plus a preview of what the other person will see).

## How to open
- `index.html?as=sam` (the default), `?as=jo` or `?as=izzy`: who you are. You can also use the dark prototype bar at the top ("You are Sam / Jo / Izzy"), which works on phone and desk. All three people share one Household's data, so what Jo does shows up for Sam.
- add `&view=desk` for the desk layout (or the bar's Desk / Phone button).
- add `&reset=1` (or the bar's Reset button) to restore the fake data. State is kept in localStorage (`fb-proto-r2`); round 1 state (`fb-proto-r1`) is ignored.
- Deep links: `#/step/<id>`, `#/project/<id>`, `#/thing/<id>`, `#/inbox`, `#/everything`. A link to something hidden from you, or that doesn't exist, quietly opens home.

## Home (phone)
1. A small "who am I" marker (`whoami`) top right, on every screen.
2. Capture: one sentence. Once you type, a quiet "Hide from" row of names appears. One tap on a name hides the Idea from them.
3. **For you**: a since-line about you, then Steps given to you ("Jo got this ready for you") and Steps you've taken ("You're on this").
4. **What fits now**: 📞 Phone and a few minutes, 🚗 Out and about, 💻 At a computer, 🏠 At home. The matching Next Steps, each with its short Briefing and a Done button. Steps already in For you and Steps someone else is on are left out.
5. "Everything, by Project": the per-Project list, one tap away.
6. Ask, then the Inbox link.

Desk shows the same parts in three columns (capture + Inbox, home + Everything + Ask, detail), plus the desk-only depth listed below.

## What changed for each round 1 finding
| # | Change |
|---|---|
| 1 | One home screen: For you, What fits now, Everything. Spoons are gone. The bar has "You are" (Sam / Jo / Izzy), Desk / Phone and Reset. |
| 2 | "Hide from" at capture, one extra tap. Hidden Ideas never show in those people's Inbox, home, Ask or since-lines. Projects show "Hidden from Jo" (`project-hidden-badge`); on desk, a "Hidden from" row of names changes who it's hidden from. A Project inherits its Idea's hiding. Hidden or missing deep links open home with no message. |
| 3 | "Give to…" on every Step that isn't done. On desk, a Step given to someone shows "What Sam will see": his For you card and the Briefing he'll get. Since-lines are worded from the real actions in the state, per person: Sam sees "Jo got Call Smiths Garage ready for you"; Jo sees "Sam called Smiths Garage". News about Steps (given, done, reopened) comes before notes. You only see news about Projects you're involved in. |
| 4 | At capture and in the Inbox, an Idea that matches an open Project (plain keyword match) offers "Add to Car warning light" first; it adds the sentence to that Project's Log. Only Projects at least as private as the Idea are offered. Desk: Merge another Project into this one (keeps both Logs, Steps, Things and Events; a link to the merged Project opens the combined one). |
| 5 | "Not right" on any Fact opens a box for the right value, saved as a Fact by you (a Suggestion also has "Just remove it"). "Add a Step" (context guessed: a call is 📞, "drop the car at…" is 🚗; "Change" on the Step fixes it) and "Add an Event" (date + what) on every Project. Desk: Retire / Bring it back, Add a Thing (e.g. Ridgeway Garage, already known), "Make this the garage to use" (new car Projects then suggest it, and Ask "garage number" answers with it), and Add a Fact. |
| 6 | Reopening a Step: the Project's Log shows "Done: Call Smiths Garage · Not done after all" at any time; the Step screen also has "Not done after all". The Undo toast stays. |
| 7 | Done is one tap and completes the Step at once. Then, on the same Step screen or card, an optional "What happened? (optional)" line. Ignoring it costs nothing. What's typed goes into the Log as a note by you. If it contains a date or time ("Thursday 9am"), a Suggestion offers it as an Event, with Accept. No duplicate Step appears after Done. On the phone, Done now stays on the Step screen (so the line can be seen) instead of going home; Back goes home. |
| 8 | The Briefing shows only what the action needs (for the car call: number, what to say, reg, last time). The rest is behind "More (4)". On the phone the Done bar is pinned to the bottom of the Step screen, so Done is always visible. |
| 9 | Ask is plain code over accepted Facts, Events and the Log, and always names its source. If nothing matches well it says "Not in the Drawer yet." It never answers from an unaccepted Suggestion; it says "Not in the Drawer yet. There's a suggested number, not yet checked." with a link to check it. |
| 10 | "Last time: June: one appointment was missed and rebooked. They waived the fee." (no names). |
| 11 | Log shows the real author ("Sam, today"; "You" only for you). Projects with no Next Step open and say "No Next Step yet". No "For you" next to "Take it" (your own Step says who got it ready for you, and there's no Take it). The phone Project screen has no Show plan, Tag chips or retired Things (desk only). Inbox rows have one main action, with the rest behind "…". The desk middle column doesn't repeat the Briefing shown on the right. System lines (Made a Project, Done, Merged) are small and grey. Toasts clear when you move to another screen. Back after a deep link goes to home in the app. |

## Fake data (`data.js`)
Household: Sam, Jo, Izzy, Theo, Ellie. Today is Mon 14 Dec 2026.
Projects: Car warning light, Boiler service (call given to Sam by Jo), Bins missed, Dentist check-ups (Events: Jo's and Sam's check-ups, Tue 22 Dec), Izzy's student finance (given to Sam by Jo), Jo's present (hidden from Jo), **Izzy's 21st** (hidden from Izzy; Event Mon 12 Jul 2027), Christmas presents (Izzy is on Ellie's jumper), Fence panel (left on 9 Nov), Jo's passport renewal.
Things: the car, Smiths Garage (the garage to use; number and address are Suggestions), **Ridgeway Garage** (known, not yet used), Hilltop Motors (retired), the boiler, Kingfisher Heating, Oakfield Dental, Council waste team, Lacey's Jewellers (hidden from Jo), The Old Mill (hidden from Izzy). All names and numbers (01632 000 xxx) are fictional.
Inbox: "rattle from the car" (matches the car Project), "a lens to go with the camera?" (hidden from Izzy), "earrings to go with Jo's bracelet" (hidden from Jo), the van, the insurance letter, the repeat prescription.

## data-testid reference
Prototype bar: `proto-as-sam|jo|izzy`, `proto-view`, `reset`.
Shared: `app` (has `data-view`, `data-as`), `whoami`, `capture-form`, `capture-input`, `capture-mic`, `capture-submit`, `capture-hide-<member>`, `dup-offer`, `dup-add`, `dup-keep`, `ask-input`, `ask-submit`, `ask-answer`, `ask-from`, `ask-open`, `inbox-link` (phone), `toast`, `toast-undo`, `back`.
Home: `for-you`, `for-you-empty`, `since-line`, `since-open`, `since-dismiss`, `foryou-item-<stepId>`, `foryou-step-<stepId>`, `fits`, `ctx-chip-phone|out|computer|home`, `fits-list`, `fits-empty`, `fits-item-<stepId>`, `fits-step-<stepId>`, `fits-done-<stepId>` (phone), `done-card-<stepId>`, `everything-link` (phone).
Everything: `everything-view` (phone), `everything-project-<projectId>`, `project-open-<projectId>`, `everything-step-<stepId>`.
Inbox: `inbox-view`, `inbox-empty`, `inbox-item-<ideaId>`, main action `idea-add-<ideaId>` (when it matches a Project) or `idea-promote-<ideaId>`, `idea-more-<ideaId>` (the "…"), then `idea-promote-<ideaId>`, `idea-snooze-<ideaId>`, `idea-dismiss-<ideaId>`, `snooze-option-tomorrow|week|month`. Captured Ideas get ids `i-new-<n>`.
Step: `step-view` (has `data-step`), `step-project-link`, `step-status`, `step-ctx-change`, `step-ctx-phone|out|computer|home`, `briefing-fact-<factId>`, `briefing-more`, `briefing-more-list`, `fact-call`, `fact-accept-<factId>`, `fact-reject-<factId>` ("Not right"), `fact-fix-input-<factId>`, `fact-fix-save-<factId>`, `fact-fix-remove-<factId>`, `fact-fix-cancel-<factId>`, `step-done`, `step-take`, `step-letgo`, `step-give`, `give-to-<member>`, `step-done-note`, `done-outcome-input`, `done-outcome-save`, `done-outcome-saved`, `outcome-event-suggestion`, `outcome-event-accept`, `outcome-event-reject`, `step-reopen`, `give-preview` (desk).
Project: `project-view` (has `data-project`), `project-hidden-badge`, `project-event-<n>` (sorted by date), `event-suggestion-<id>`, `event-accept-<id>`, `event-reject-<id>`, `project-pickup`, `project-next-step`, `project-no-step`, `suggested-step`, `suggestion-accept`, `suggestion-reject`, `step-add-open`, `step-add-input`, `step-add-submit`, `event-add-open`, `event-add-date`, `event-add-what`, `event-add-submit`, `log-add-input`, `log-add-photo`, `log-add-submit`, `project-log`, `log-entry-<n>` (0 is newest), `log-reopen-<stepId>`, `thing-<thingId>`.
Project, desk only: `show-plan`, `plan`, `plan-step-<stepId>`, `hide-toggle-<member>`, `merge-select`, `merge-submit`, `thing-add-input`, `thing-add-submit`.
Thing: `thing-view` (has `data-thing`), `thing-retired`, `thing-preferred`; desk only: `thing-retire`, `thing-unretire`, `thing-prefer`, `fact-add-label`, `fact-add-value`, `fact-add-submit`.
Desk: `detail`.

Useful ids: Steps `s-car-call`, `s-car-drop`, `s-boiler-call`, `s-bins-call`, `s-dentist-call`, `s-sf-send`, `s-jo-collect`, `s-21-table`, `s-xmas-theo`, `s-xmas-ellie`, `s-fence-measure`, `s-passport-photo`. Projects `p-car`, `p-boiler`, `p-bins`, `p-dentist`, `p-sf`, `p-jopresent`, `p-izzy21`, `p-xmas`, `p-fence`, `p-passport`. Things `car`, `smiths`, `ridgeway`, `hilltop`, `boiler`, `kingfisher`, `dentist`, `council`, `lacey`, `oldmill`. Ideas `i-rattle`, `i-camera`, `i-earrings`, `i-van`, `i-insurance`, `i-prescription`.

## Known gaps
- The AI is all canned: first Steps come from keyword rules, duplicates from keyword lists, the Event Suggestion from a plain date reader. Ask is plain word matching, so it answers less than a real AI would, but it says "Not in the Drawer yet" rather than guess.
- "Give to…" has no preview on the phone (desk only, as asked). There's no preview before you give, only after.
- Snoozed Ideas don't come back. Photos are placeholders. There's no bulk Suggestion review on desk, and no editing of Blocked by or Related.
- Reopening a Step doesn't remove the note or Event someone added when it was marked done.
