# Round 3: simplify (14 Dec 2026)

**What changed:** plain words, the 📞 Calls chip in place of the "What fits now" tiles, no since-banner, a "not checked" mark on details, Ask under the capture box, the guessed match made quiet, and "Only for" in place of "Hide from". **Who tested:** the UX reviewer (cold), Sam and Jo. Screenshots are in `.sim-output/{ux-r3,sam-r3,jo-r3}/` (local only).

## Verdict
**Much calmer.** The UX reviewer said "a lot better": home is short, the plain words landed, and Ask is honest. Sam rated it **6/10** and Jo **6.5/10**. Once you're on a job, all three call it the best screen in the app. The problems now are a few real bugs and the "not checked" machinery.

## Bugs (wrong, not just cluttered)
1. **The Calls chip moves ownership.** Your own job drops to "Everyone's jobs" and free calls appear under "Your jobs" (UX).
2. **Done can't be undone once the toast is gone.** Home then says "Nothing for you right now", which is false calm (Sam, UX).
3. **A new note is visible to everyone before you can make it private.** Jo's present for Sam was in his To sort and on his list until she found the "…" menu (Jo).
4. **Jo's prep doesn't reach Sam.** Details added to the business, and updates meant for the call, don't appear on the job (Jo).
5. **Ask holds back a number it has** because the number is "not checked" (UX).
6. **"Thu 8 Jan" was offered as Fri 8 Jan** with no warning (Sam). **This applies to the real code too:** the date reader must flag a weekday that doesn't match the date.
7. **The guessed match is still wrong** ("walking boots for Sam" → Izzy's 21st; "car insurance" → car warning light). The guess comes from the prototype's fake keyword AI, but a wrong guess must never be one tap from filing.

## Clutter still to cut
- **The "not checked" machinery** adds up to about 12 extra elements on a job page: badges, a count, Looks right, Fix a detail, a Fix on each row and Done fixing (UX). Proposed: one quiet line, "Some details not confirmed · Edit".
- **"Everyone's jobs"** mixes jobs with topics that have no job ("· no job yet"), has no owner, no topic name and no lock on private rows (UX, Sam, Jo).
- **Header noise:** "📞 Phone call · Change", "Made this a topic", the note text repeated, "Linked to". The button words "Me" and "Let it go" are unclear ("I'll do it" and "Not me" are better).
- **Note → job still takes 6 taps** (UX). The job then has no owner.

## What people missed
- **Jo:** a quiet "changed since you looked" for corrections. A number Sam fixed appeared nowhere except in Ask.
- **Sam:** under Calls, the calls Jo prepped should come first ("here are three"), not five of equal weight.

## Agreements and tensions
- The **Calls chip**: UX says cut it on phone. Sam relies on it. Lead: keep it, fix the ownership bug, put prepped calls first and show at most 3.
- **"Only for" while typing** clutters capture (UX), but Jo needs privacy before the note is shared. Lead: make **To sort personal**: a note is yours alone until you sort it. That removes the privacy row from capture and closes Jo's leak.
