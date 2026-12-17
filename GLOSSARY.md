# Drawer

Words changed twice on 14 Dec 2026: plain words after UX review 1, then back to Scott's own words (Idea, Project, Step, Notes, Info) after he tried round 3. Older docs use either set.

A shared, trusted memory for a family, or any Circle of people: what needs doing, what has been done, and what the family knows. It focuses each person on the next small thing so big projects stop being overwhelming.

Terms marked *(internal)* are names for code and docs only. They never appear on screen.

## The app

**Drawer**:
The app, and how it refers to itself ("Not in the Drawer yet"). Named after the kitchen drawer where every family keeps the important stuff. "Family Drawer" where the name has to stand alone.
_Avoid_: the Brain, Family Brain (the working name until 2026-12-14)

## People

**Circle**:
A group of people sharing Projects, Things and memory. Each is shown by its own name, such as Home or a club's. Everything belongs to one Circle and is open to all its Members, including people who join later, unless it is marked **Only for** some of them. A person can be in more than one Circle.
_Avoid_: Household, drawer (the Drawer is only the app), Space, team, group, family account

**Member**:
A person's membership of a Circle. The same person can be a Member of several Circles, with a different name in each. A name is unique within its Circle.
_Avoid_: User (in product language), account

**Person** *(internal)*:
One human, with one id (`personId`) across all their Circles. Signing in finds the Person; each Circle they're in has a Member for them. Every stored reference to someone (who added it, Only for, to do) is a `personId`.
_Avoid_: User, account, profile

**Invite**:
How someone joins a Circle, and the only way. Any Member can invite by email: the app makes a link, and the inviter sends it themselves (Drawer sends no invite email). The invite works once, only for the email it was made for, for 7 days; the person picks their name in the Circle as they join. Someone signed in with no Circle sees the Circles their email is invited to ("You're invited to Home", **Join Home**), so the link isn't needed on that device; with none, "Ask someone for an invite".
_Avoid_: sign-up, registration, request to join

**Only for**:
Making a Project or Thing private: only the Members listed can see it and everything inside it ("Only for Sam and Jo"). Its creator is always included; **Just me** means only the creator. Someone who joins the Circle later can't see it unless they are added. Anything not marked this way is open to the whole Circle. (Ideas don't need it: they're visible only to their author until sorted.)
_Avoid_: Hide from, Hidden from (the old deny-list), restricted, secret

## Work

**Idea**:
A single sentence describing a need, waiting in the Ideas list. It has no structure. An Idea is visible only to its author, in every state (round 3, Scott's Q1). Making it into a Project copies its words there as the title, so that is when the author chooses who sees them. Tapping one offers **Make it a project** and **Archive** (Scott, 16 Dec; Later comes with slice 4). Its words can be edited, with Undo (slice 3b). In code: `Idea`.
_Avoid_: Note (the plain word used briefly after UX review 1), Task, todo

**Ideas**:
The tab and list where Ideas land when captured: a private inbox that you empty, by making each into a Project or archiving it (and from slice 4, putting it off with Later). Each Member sees only their own.
_Avoid_: To sort (UX review 1's word), Inbox (the original word)

**Later**:
Putting an Idea out of the way until a chosen day: a week or a month on the phone, or a picked day on desktop. It comes back to Ideas by itself.
_Avoid_: Snooze (the old word), postpone

**Project**:
An Idea that has been made into something to work on. It's a light, structured record of what needs doing, what has been done and the context needed to do it. Most Projects have no due date. A Project with nothing left to do falls quiet and drops out of lists; there is no finish action. Every Project starts as an Idea (Scott, 16 Dec): there's no other way to make one. The whole Circle sees it, and its page says nothing of the Idea it came from. In code: `Project` (`projectId`, `PROJECT#` keys, `project.combined` and so on).
_Avoid_: Topic (UX review 1's word), Task, ticket

**Archive**:
Putting an Idea or a whole Project away, with Undo (Scott, 16 Dec: one word for both). It leaves its list for a quiet **Archived (n)** row at the bottom, where **Bring back** returns it. Nothing is lost.
- **An Idea:** archived by tapping it, then **Archive**. Only its author sees it, and only its author can archive it. In code: `archiveIdea`, the state `archived`, `Idea.archivedIn` (the Archive that Bring back takes back).
- **A Project:** archived from its page by anyone who can change it. The row says who archived it; the Project keeps everything and is read-only until brought back. In code: `archiveProject`, `bringBackProject`, `Project.archived`.
_Avoid_: Delete (for Ideas and Projects: nothing is lost; Scott, 16 Dec), Close, Finish, Put back (as an Idea: dropped for good)

**Bring back**:
Undoing an Archive, a Drop or anything else struck through, from where the thing now sits: the Archived row, an archived Project's page, a dropped line, a Waiting on that's over ("No longer waiting on Dan"). The toast says "Brought back …".
_Avoid_: Restore, Undelete, Undo (in the Archived row)

**Step**:
The older word for a piece of work in a Project. Since ADRs 0004 and 0006 it is a **Tick** line on the page; there is no `Step` type. The **next step** is the one Tick someone has pinned (code: `pinnedLineId` on the Project). It's light and optional (Scott, 16 Dec, slice 3b):
- pinned from the line's menu, **Make this the next step**; nothing shows until someone pins one, and nothing is ever pinned automatically;
- shown as a card with the line's words, **Done** (just ticks, no questions) and **Couldn't do it**; no section is shown on the card;
- the line stays where it is on the page (P20);
- if the pinned line is dropped while someone has the card open, their card says "That step was dropped", with nothing to tap, and there's no card next time.
_Avoid_: Job (UX review 1's word), Plan, Task, subtask, action

**For you**:
A marker on a Project in the Projects list when something there is yours to do: "2 for you". It counts every open Tick that is **For you**; Date lines never count. In code: `forYou`. It replaces the old "Your jobs" section.
_Avoid_: Your jobs (UX review 1's section), 2 jobs for you

**Taking a step**:
*Retired (ADR 0006).* Claiming a Tick is now done by making it yours in the words ("@Sam" or "Sam to …"; see **For Jo**).
_Avoid_: Taking a job, "Take it" (older words), assigning yourself, grabbing

**Giving a step**:
*Retired (ADR 0006).* Giving a Tick to someone is writing their name in it (see **For Jo**). If they can't see the page, the label says so and the line isn't theirs; nobody is added to the page without a separate tap.
_Avoid_: Giving a job (UX review 1's words), delegating, assigning (in product language)

**Reopening a step**:
Unticking a done Tick, at any time. The button says **Undo**, the same word as the toast straight after Done.
_Avoid_: Reopening a job, "Not done after all" (older words)

**Couldn't do it**:
Tried the next step, but it isn't done (slice 3b, on the next step card). It offers an optional one-line "What happened?"; whatever is written goes into the Project's Notes. Done, beside it, just ticks and asks nothing (Scott, 16 Dec).
_Avoid_: Not yet (retired 16 Dec: unclear whether "not done" or "not ready"), Failed, missed

**Briefing** *(internal)*:
*Retired (ADR 0004).* What you need to do a Tick is now written on the page around it.

**Notes**:
What's been said and done on a Project, newest first, including whatever is written under "What happened?" (slice 3b). **Add a note** is a small link under the Notes heading. A note can't be edited: remove it and add it again. Notes about actions are grey, and in slice 3 only **Done** and **Couldn't do it** on the next step card write one (P21). No replies; photos come later (St4). One entry is a **note**. The AI builds Suggestions from them. In code one entry is a `Note` (keys `NOTE#`); the captured sentence is an `Idea`, never a `Note`.
_Avoid_: Updates (UX review 1's word), Log (the original word), comments, history

**Context chip** *(internal name)*:
A filter showing only the Ticks that fit the moment you're in, such as "📞 Calls" or "Out and about". **Held** (LATER.md): Scott chose three tabs after round 3. Nothing stores a context any more (ADR 0006).
_Avoid_: What fits now (the old section)

**Date**:
A time-sensitive moment inside a Project, such as an appointment or a deadline. On a page it is a **Date** line, typed as a line with a date and no marker ("Dentist 12 Jan"), labelled and shown with its weekday ("Date · Tue 12 Jan"; the year only for a date more than six months away). Tapping the label offers a Tick with that date, or Plain. On its row the day is in bold before the words, and the date as typed isn't shown again ("**Sat 9 Jan** Book a van"; a line that's only a date shows just the day); the words stay stored as typed, whole in the line's menu; after "by", "for", "until", "till", "before", "after", "from" or "due" ("Pay by 12 Jan") the row shows them whole (Scott, 17 Dec, #33). A date with no year is always the next one coming, today counting as today; a date is past only when its year is typed ("12 Dec 2026"), and a past date stays as words (Scott, 17 Dec, #35). So "-- Paid Dan 12 Jan" typed in February reads as next January, and the label says so before Add. A time ("3pm") stays in the words. "Today" is the Circle's own (Europe/London for Home). A Project's only dates come from its Dates and Ticks with a date. *Later:* everyone who can see the page gets a heads-up the day before. A cancelled Date is dropped with that reason; a missed one is changed or dropped. In code it's a line of kind `date` (never JavaScript's `Date`).
_Avoid_: Event (the old word), due date, reminder

**Busy block**:
A Date in one Circle shown in a person's other Circles only as "busy", with no details ("Sam busy Fri–Sun").
_Avoid_: Shared event, calendar sync

**Change date**:
Changing a Date's or a dated Tick's date, in the line's menu (a tap on the line): pick the new day in its **Date** field, which writes it into the words in the same style, in place of the date they have (adding the year when the day isn't the next one coming, #35: "Party 1 Dec 2026"), or type it in the words; then **Save**, the menu's one button for everything changed there (#25, #26, 17 Dec). Whichever way, the line shows "was 12 Jan" until the end of the next day, from the activity record, never by reading the old words, and the same Undo (#27). After Undo then Redo, "was" and that Undo come back, until the end of the day after the Redo (#89). It writes no note (P21: the line shows it). In code: `changeDate` when only the date changed (refused, as "Jo has changed this since", if someone changed the date meanwhile or the date as typed is no longer in the words), else `changeLine`; `withDatePicked`, `menuSave`, `dateTextFor`, `dateWas`.
_Avoid_: Move date (retired 16 Dec), reschedule

**Delete**:
Not used for Ideas or Projects, which are **Archived** (Scott, 16 Dec). On a project page, removing a line is a **Drop** with no reason asked: the line stays as a struck-through trace, with **Bring back**. Removing something for good is in [`docs/LATER.md`](docs/LATER.md).
_Avoid_: Dismiss (the old word)

**Taking back** *(internal)*:
Undoing an action, straight after it or any time later, from where the thing lives (never a history screen). On screen it's **Undo** for a live mark (a tick, I chased them, Fine by me, a changed date) and **Bring back** for something struck through (a dropped line, "No longer waiting on Dan"). Straight after an action the toast offers Undo. Later, Undo is inline on the line only for whoever made the change; everyone else finds it in the line's menu, and anyone may still take back anything (Scott, 16 Dec). Taking back is itself an action, so it can be taken back: after an Undo the toast says **Undone.** with **Redo**, and after a Redo, **Redone.** with Undo again (ui check, 16 Dec). If someone has changed the thing since, nothing is overwritten: "Jo has changed this since".
_Avoid_: Take back (retired 16 Dec; it was Fine by me's and I chased them's undo), Cancel the ask, revert, rollback

**Activity** *(internal)*:
The stored record of one action: who, when, and what it changed, as ids, states and dates, never words. It's never edited. Undo, "new", notes about actions and who did what all come from it. In code: `ACT#{id}`, where the id is the command's id.
_Avoid_: event, log, audit trail

## The page (ADRs 0004 and 0005)

**line**:
One row on a Project's page. Each line has one **kind**, its words, and fields stored apart from the words: who has it to do, who it's waiting on, its date, who must agree, who added it and when. Its meaning is read from the words once, as it's typed, then fixed (principle 19).
_Avoid_: item, row (in product language), block

**kind**:
What a line is: **Plain**, **Tick**, **Waiting on**, **Date** or **Heading**. Worked out from what's typed ("-- " a Tick, "- " a list item, ":" at the end a Heading whatever else it holds, a date ending "?" a request to agree, "waiting on Dan" a Waiting on, a date a Date, "@Jo" a Tick For Jo; with none, like the line above), shown in the live label under "+ Add a line", then stored. The order and every label are one table in ADR 0005 (slice 3). Tapping the label is the escape, for that line only: usually **Plain** or **Tick**; on a Date it offers a Tick with that date or Plain, and on a request to agree a plain Date, a Tick or Plain (Scott, 16 Dec). The line editor shows the line's marker in its words and reads changed words again, shown before Save. The kind never changes by itself (Scott, 16 Dec).
_Avoid_: type, format

**Plain**:
A line that is just words. The default when nothing else applies. A paste is read exactly as typing would.
_Avoid_: text line, note (a note is in Notes)

**List item**:
A Plain line shown with a bullet. Typed by starting the line with "- ", which always makes a list item. A line typed straight after one, with no marker, is a list item too ("like the line above"); a blank line ends the list (Scott, 16 Dec).
_Avoid_: bullet (in product language), point

**Tick**:
A line with a box to tick when done. Typed by starting the line with "-- " or a long dash "—"; a line typed straight after a Tick, with no marker, is a Tick too (Scott, 16 Dec). Ticking records who and when ("done by Jo, Tue"). A **Tick with a date** ("-- Book a van for Sat 9 Jan", label "Tick · Sat 9 Jan") has a small date beside it, and **Change date** changes it. A past date (one typed with its year) in a "-- " line stays as words: "Tick (12 Dec is past, kept as words)".
_Avoid_: checkbox, task, to-do

**Waiting on**:
A line for something someone else has to do, shown as one quiet row: "Waiting on Dan · since Tue", with when last chased once someone has. Typed as "waiting on Dan …" or "waiting for Dan …" at the start of a line ("the plumber" counts as a name); the name is stored as a field, and any date stays in the words. A tap on the row offers **I chased them** and **Still waiting?**. When it's over it stays as a struck-through trace, "No longer waiting on Dan", with **Bring back**. Two lines waiting on the same person both show. In code: a line of kind `waitingOn`, with `waitOn` and `since`.
_Avoid_: Chase, They replied, Not any more (all retired 16 Dec), blocked, pending, waiting for (on screen)

**I chased them**:
On a Waiting on row, after a tap: records that you chased them today. The row shows when last chased, and inline Undo for you. It writes no note (P21). In code: `chase`, the field `chased`.
_Avoid_: Chase (reads as an order to the app)

**Still waiting?**:
The question on a Waiting on row, after a tap, with one button, **No**. No ends it, leaving "No longer waiting on Dan". In code: `stopWaiting`, the mark `ended`; Bring back is its Undo.
_Avoid_: They replied, Not any more

**Heading**:
A line that starts a section of the page. Typed as any line ending in ":" ("Garages:"), with no word limit; the ":" isn't kept (Scott, 16 Dec). It's always a Heading, even with a date in it ("Sat 9 Jan:"); only "-- " and "- " at the start come first, and "@Jo" in it doesn't stop it ("Ring @Jo:" is a Heading) (Scott, 17 Dec, #34). A new line added "Under" a heading goes at the end of that section.
_Avoid_: section title, header

**paste**:
Several lines pasted into the add box at once. They're shown with their labels first, then **Add N lines** adds them as one action: all saved or none, with one Undo for the lot. Up to 50 lines at a time. In code: `addLines`, `PastedLine`, `pasteLimit`, the verb `lines.added`.
_Avoid_: import, bulk add

**blank line**:
A small gap on a page (about a third of a line), added by pressing Enter on an empty add box. It's stored, so the line typed after it starts Plain again.
_Avoid_: spacer, divider

**Link**:
A web address on a line, shown as a name you can tap. The name is the line's other words, or the page's title (fetched by the server, up to 3 tries), or the site name. Any kind of line can have one; only the first address on a line is the link. In code: `Line.link` (`url`, `title`, `tries`).
_Avoid_: URL (on screen), bookmark

**Date to agree**:
A Date line one other Member has to agree to (slice 3b). **Typed:** a line with a future date that ends in "?" ("Jo, is 12 Jan OK for the dentist?"). The label shows it before saving ("Ask Jo to agree · Tue 12 Jan"), and a tap on it offers a plain Date, a Tick or Plain instead. The person is the name in the line ("@Jo", or "Jo, …" at the start); with none, you pick who before Add ("Ask someone to agree · pick who"). One person per ask. That person sees **Fine by me**, with **Undo**; others see "Jo hasn't said yet". Changing the date to another future day asks again; changing it into the past clears the ask. Taking Jo off the page clears it too, with a note. In 3a such a line saves as a plain Date: "Asking to agree comes later" (Scott, 16 Dec).
_Avoid_: Take back, proposal, invite, RSVP

**For Jo**:
How a line shows that it's someone's to do; **For you** when it's yours (Scott, 16 Dec). Typed as "@Jo" anywhere or "Jo to …" at the start, for a Member who can see the page (whole names only: "@Jo" isn't Joe); both stay in the words as typed, and the line is a Tick ("Tick · For Jo"). Changed by editing the words. Taking Jo off the page clears it, with a note. In code: `todo`.
_Avoid_: Jo to do, You to do (the slice 3 draft), Jo's job, jobs, assigned to Jo

**Position** *(internal)*:
Where a line sits on its page: a short string that sorts between its neighbours', so adding a line changes only that line. Two lines with the same position are ordered by which was made first.
_Avoid_: order, index, rank

**Sorted Idea** *(internal)*:
The Idea an action on a page sorted (Make it a project): its id and its state before and after (`SortedIdea` in the API). Only that Idea's author is told which Idea it was.

**new**:
A quiet mark on a Project, line, note or reply that someone else added since you last opened that Project. It clears once you've looked. Never a count. For a run of lines one person added together, it shows once, with "added by Sam, today (3 lines)"; a line someone else changed shows "changed by Jo".
_Avoid_: unread, notification, badge

## Links

**Blocked by**:
A link meaning one Project cannot really start until another is done (wrapping presents is blocked by buying them). Between Projects only; between Ticks it's parked in LATER.md.
_Avoid_: Depends on, prerequisite

**Related**:
A link between Projects that share a subject but don't depend on each other (cooking Christmas dinner and decorating the house).
_Avoid_: Associated, linked

**Tag**:
A label that groups Projects around a theme, such as "Christmas".

**Combine**:
Joining two Projects into one, keeping both histories and contexts. Desktop only.
_Avoid_: Merge (the old word)

## Memory

**Thing** *(internal)*:
Something the Circle has a lasting relationship with: a vehicle, a business, a person, a place, an appliance. Projects use Things and add to what is known about them. On screen a Thing is shown only by its own name ("Smiths Garage"), never as "a Thing".
_Avoid_: "Thing" in the UI, Entity, contact, asset, record

**Info**:
What the Circle knows about a Thing (a reg number, a phone number); on a Project, information is simply lines on the page (ADR 0006), each item accepted by a Member as true. One item is **a piece of info**. In code one item is a `Fact` (internal name, never on screen; keys `FACT#`).
_Avoid_: Detail (UX review 1's word), "Fact" in the UI, Field, attribute, data

**Retiring**:
Marking a Thing as no longer in use (you've changed garages) so it stops being suggested, while its history stays.
_Avoid_: Retiring a Thing (the old name), Deleting, archiving

## AI

**Ask**:
A question put to the Drawer in plain words ("what's the reg?"). It searches all your Circles, is answered only from accepted Info and Notes, and says where each answer came from, including which Circle.
_Avoid_: Search, chat

**Suggestion** *(internal)*:
Something the AI proposes for a Project, a line or a Thing, such as a new line, a piece of info or a piece of research. After "What happened?" it's offered as a tick-to-accept suggestion. On screen it's marked **not checked yet**, with one **Looks right** button; it stays unchecked until a Member taps that.
_Avoid_: a "Suggestion" badge or Accept button in the UI, Recommendation, AI fact
