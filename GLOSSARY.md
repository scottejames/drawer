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
Undoing an Archive, from where the thing now sits: the Archived row, or an archived Project's page. The toast says "Brought back …". A line has no Bring back: a Drop's way back is its toast's Undo, for 30 seconds (Scott, 18 Dec 2026: "deleted means deleted").
_Avoid_: Restore, Undelete, Undo (in the Archived row)

**Step**:
The older word for a piece of work in a Project. Since ADRs 0004 and 0006 it is a **Tick** line on the page; there is no `Step` type. The **next step** is the one Tick someone has pinned (code: `pinnedLineId` on the Project). It's light and optional (Scott, 16 Dec, slice 3b):
- pinned from the line's menu, **Do this next**, and unpinned with **Not next**; a new pin replaces the old one; nothing shows until someone pins one, and nothing is ever pinned automatically;
- shown as a card with the line's words, its date, For and link, **Done** (just ticks, no questions; the card then says "Done by you · Undo" until the page is next opened) and **Couldn't do it**; no section is shown on the card; the line itself stays where it is, with a small grey "Next";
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
Tried the next step, but it isn't done (slice 3b, on the next step card). It offers an optional one-line "What happened?"; whatever is written goes into the Project's Notes, and with nothing written nothing is saved. The line stays open and is still the next step (22 Dec). Done, beside it, just ticks and asks nothing (Scott, 16 Dec).
_Avoid_: Not yet (retired 16 Dec: unclear whether "not done" or "not ready"), Failed, missed

**Briefing** *(internal)*:
*Retired (ADR 0004).* What you need to do a Tick is now written on the page around it.

**Notes**:
What's been said and done on a Project, newest first, including whatever is written under "What happened?" (slice 3b). **Add a note** is a small link there; the heading shows once there's a note, and so does "2 notes" near the top of the page, which goes to them. A note can't be edited: **Remove** it and add it again. A removed note is struck through, with **Bring back** (never "Drop", which erases a line for good). **Couldn't do it** saves what's written as an ordinary note, shown with the step's words; Done writes none (Scott, 22 Dec). Grey notes about actions come with taking someone off a page (slice 4, P21). No replies; photos come later (St4). One entry is a **note**. The AI builds Suggestions from them. In code one entry is a `Note` (keys `NOTE#`); the captured sentence is an `Idea`, never a `Note`.
_Avoid_: Updates (UX review 1's word), Log (the original word), comments, history

**Context chip** *(internal name)*:
A filter showing only the Ticks that fit the moment you're in, such as "📞 Calls" or "Out and about". **Held** (a `later` issue): Scott chose three tabs after round 3. Nothing stores a context any more (ADR 0006).
_Avoid_: What fits now (the old section)

**Date**:
A time-sensitive moment inside a Project, such as an appointment or a deadline. On a page it is a **Date** line, typed as a line with one date in a plain format ("Dentist 12 Jan", "Sat 9 Jan", "9 Jan 2027") and no marker at the start. The date comes out of the words and is stored as the line's date; the rest is its text. "by", "on", "due" or "for" just before the date goes with it ("Pay by 12 Jan" is "Pay", Tue 12 Jan); "before", "after", "until" and "from" stay (slice 3b, #104). The row shows the text, then the day ("Pay · Tue 12 Jan"; the year only for a date more than six months away). A date with no year is the next one coming, today counting as today; a past date (typed with its year), a wrong weekday or two dates on one line give no date, and the preview says why (#35). Loose dates ("2 may", "12-14 Jan", "next Tuesday") wait for AI and stay words. A time ("3pm") stays in the text. "Today" is the Circle's own (Europe/London for Home). *Later:* everyone who can see the page gets a heads-up the day before. In code it's a line of kind `date` (never JavaScript's `Date`).
_Avoid_: Event (the old word), due date, reminder

**Busy block**:
A Date in one Circle shown in a person's other Circles only as "busy", with no details ("Sam busy Fri–Sun").
_Avoid_: Shared event, calendar sync

**Change date**:
Changing a Date's or a Tick's date, in the line's menu: pick the day in its **Date** field (a Tick can also add or remove one), then **Save**. Only the date field changes; the text is never touched (line-model reset, Scott, 17 Dec, #95). The line shows "was 12 Jan" until the end of the next day, from the activity record, with Undo, whether the date was changed or a Tick's was removed (#101); after Undo then Redo, "was" comes back (#89). Who a Tick is for says "was for Jo" in the same way. It writes no note (P21). In code: `changeLine`, `fieldWas`.
_Avoid_: Move date (retired 16 Dec), reschedule

**Delete**:
Not used for Ideas or Projects, which are **Archived** (Scott, 16 Dec). On a project page, removing a line is a **Drop**, with no reason asked.
_Avoid_: Dismiss (the old word)

**Drop**:
Removing a line from a project page, for good (Scott, 18 Dec 2026: "deleted means deleted"). The line leaves everyone's page at once, and the toast says "Dropped Cake." with **Undo** for 30 seconds, on a row of its own: a newer toast stacks above it (below it, when the toast is at the top of the screen), never over it. Then the **nightly clean-up** erases it: its words, its earlier words, every action about it, and any copy of its words kept on an Idea. Till then it's stored with the mark `dropped` and shown to nobody. **Still waiting? No** does the same to a Waiting on. Anyone who can change the page can drop any line on it. In code: `dropLine`.
_Avoid_: Delete, Remove, Bring back (for a line)

**Move**:
Putting a line, or a heading with its section, somewhere else on the same page (ADR 0007, Scott, 19 Dec 2026). On a computer, drag the line itself (a faint ⋮⋮ grip shows on hover); on a phone, or with the keyboard, **Move** in the line's menu, then drag it or use ↑ and ↓, and **Done**. A heading takes its section with it and lands only between sections. The line keeps everything but its place. The toast names it ("Moved Pay deposit to Food") with **Undo** for 30 seconds; on a computer Ctrl+Z undoes your last move on the page, or your last Drop while its toast still offers Undo (22 Dec); later the line's menu says "Moved by Jo, Sat" with **Undo that move**. In code: `moveLines`, `line.moved`.
_Avoid_: reorder (in product language), drag (for the action), rearrange

**Nightly clean-up** *(internal)*:
The `sweeper` Lambda, at 02:00 London time: it erases every line dropped or ended an hour or more before, with its history (`erasuresFor`). A paste's action that named the line with others is kept, naming only them, so its Undo still takes the rest back. Nobody sees it run. Backups keep an erased line until they age out (MODEL §7).
_Avoid_: purge, garbage collection, cron job

**Taking back** *(internal)*:
Undoing an action, straight after it or any time later, from where the thing lives (never a history screen). On screen it's **Undo** for a live mark (a tick, I chased them, Fine by me, any Save in a line's menu) and **Bring back** for an Archive. A Drop's Undo is only the toast's, for 30 seconds: then the line is off the page, and the nightly clean-up erases it. Straight after an action the toast offers Undo. Later, Undo is inline on the line only for whoever made the change; everyone else finds it in the line's menu, and anyone may still take back anything (Scott, 16 Dec). Taking back is itself an action, so it can be taken back: after an Undo the toast says **Undone.** with **Redo**, and after a Redo, **Redone.** with Undo again (ui check, 16 Dec). If someone has changed the thing since, nothing is overwritten: "Jo has changed this since".
_Avoid_: Take back (retired 16 Dec; it was Fine by me's and I chased them's undo), Cancel the ask, revert, rollback

**Activity** *(internal)*:
The stored record of one action: who, when, and what it changed, as ids, states and dates, never words. It's never edited. Undo, "new", notes about actions and who did what all come from it. In code: `ACT#{id}`, where the id is the command's id.
_Avoid_: event, log, audit trail

## The page (ADRs 0004 and 0005)

**line**:
One row on a Project's page. A line is its **kind**, its **text** and its fields (its date, who it's for, who it's waiting on, its link, who added it and when). The words typed are read once, on Add, into these, shown first in the preview, then disregarded: nothing reads text again (P19) (line-model reset, Scott, 17 Dec, #95). The menu edits the text and the fields that kind has, never the kind: to change it, the author Undoes their own Add (or their own paste, all of it) from the menu (no trace), while nothing has happened to the line since, or anyone Drops it and types it again.
_Avoid_: item, row (in product language), block

**text**:
The words a line keeps once its **markers**, its date and an "@Name" at the end have come out ("-- Book a van 9 Jan @Theo" has the text "Book a van"); anywhere else only the "@" does (slice 3b, #104; the exact rule is [ADR 0005](docs/adr/0005-meaning-inferred-at-entry.md#the-cues-now-22-dec-2026)'s). The menu edits it as words only: nothing typed there is read. In code: `Line.words`.
_Avoid_: content, body, description

**marker**:
What's typed at the start of a line to say what it is: "-- " (a Tick), "- " (a list item), "waiting on" (a Waiting on); ":" at the end makes a Heading, and "@" before a name makes it For that person. The whole card, with dates, is the cue card (internal word for what's typed; never shown in the app) (line-model reset, Scott, 17 Dec, #95).
_Avoid_: cue (on screen), syntax, command

**kind**:
What a line is: **Plain**, **List item**, **Tick**, **Waiting on**, **Date** or **Heading**. Read from what's typed, in this order (line-model reset, Scott, 17 Dec, #95): a **marker** at the start first ("-- " a Tick, "- " a list item, "waiting on Dan" a Waiting on); else ":" at the end a Heading; else one date a Date; else "@Jo" a Tick for Jo; else Plain. Each line is read on its own words, with one exception: a line that would otherwise be Plain (no marker, no ":" at the end, no date read, no "@Name" of a Member), added straight after a list item that isn't dropped, is a list item too; only a list item carries on, and in a paste a blank line ends the list (Scott, 18 Dec 2026). The preview shows the line as it will look before Add, with a short reason for anything not read, and one tap makes it **Plain** with every word as typed. The kind never changes after Add.
_Avoid_: type, format

**Plain**:
A line that is just words. The default when nothing else applies, and what the preview's one tap makes any line (keeping every word as typed).
_Avoid_: text line, note (a note is in Notes)

**List item**:
A Plain line shown with a bullet. Typed by starting the line with "- " (line-model reset, Scott, 17 Dec, #95). A list carries on (Scott, 18 Dec 2026): a line that would otherwise be Plain (no marker, no ":" at the end, no date read, no "@Name" of a Member), added straight after a list item that isn't dropped, is a list item too; only a list item carries on, and in a paste a blank line ends the list. The preview says "After a list item"; Plain keeps it plain.
_Avoid_: bullet (in product language), point

**Tick**:
A line with a box to tick when done. Typed by starting the line with "-- " or a long dash "—" (line-model reset, Scott, 17 Dec, #95). Inside a Tick a date becomes its date and "@Jo" its For Jo ("-- Book a van 9 Jan @Theo": text "Book a van", Sat 9 Jan, for Theo). Ticking records who and when ("done by Jo, Tue"). In the menu a Tick's date and who it's for can be added, changed or removed: they're its own fields.
_Avoid_: checkbox, task, to-do

**Waiting on**:
A line for something someone else has to do, shown as one quiet row: "Waiting on Dan · since Tue", with when last chased once someone has. Typed as "waiting on Dan …" or "waiting for Dan …" at the start of a line. The name is a Member's name, else the next word, or "the" plus one word ("the plumber"); the menu fixes the rest (line-model reset, Scott, 17 Dec, #95). A date in it stays in the text. A tap on the row offers **I chased them** and **Still waiting?**. When it's over, **Still waiting? No** drops it. In code: a line of kind `waitingOn`, with `waitOn` and `since`.
_Avoid_: Chase, They replied, Not any more (all retired 16 Dec), blocked, pending, waiting for (on screen)

**I chased them**:
On a Waiting on row, after a tap: records that you chased them today. The row shows when last chased, and inline Undo for you. It writes no note (P21). In code: `chase`, the field `chased`.
_Avoid_: Chase (reads as an order to the app)

**Still waiting?**:
The question on a Waiting on row, after a tap, with one button, **No**. No ends it as a **Drop** does: the row goes for everyone, with Undo for 30 seconds, and the nightly clean-up erases it. In code: `stopWaiting`, the mark `ended`.
_Avoid_: They replied, Not any more

**Heading**:
A line that starts a section of the page. Typed as any line ending in ":" ("Garages:"), with no word limit; the ":" isn't kept. Only a marker at the start comes first: "Sat 9 Jan:" and "Ring @Jo:" are Headings (#34). A Heading has only its text. A new line added "Under" a heading goes at the end of that section.
_Avoid_: section title, header

**paste**:
Several lines pasted into the add box at once. Each line is read on its own, and the preview shows every line as it will look, each with its own tap to Plain; then **Add N lines** adds them as one action: all saved or none, with one Undo for the lot. Up to 50 lines at a time. In code: `addLines`, `PastedLine`, `pasteLimit`, the verb `lines.added`.
_Avoid_: import, bulk add

**blank line**:
*Removed (line-model reset, Scott, 17 Dec, #95)*: it only existed to end "like the line above", which is gone. Headings give a page its sections.
_Avoid_: spacer, divider

**Link**:
A web address on a line, shown as a name you can tap. The name is the line's other words, or the page's title (fetched by the server, up to 3 tries), or the site name. Any kind of line can have one; only the first address on a line is the link. In the menu both the name and the address can be changed (17 Dec). A tap on the name visits the page; **Change** opens the menu (#44). In code: `Line.link` (`url`, `title`, `tries`).
_Avoid_: URL (on screen), bookmark

**Date to agree**:
*Parked until someone needs it (Scott, 22 Dec 2026).* A Date line one other Member has to agree to. Asked with a button on a Date line, **Ask … to agree**, picking who; no longer typed with "?" (line-model reset, Scott, 17 Dec, #95) (AI may suggest it later). One person per ask. That person sees **Fine by me**, with **Undo**; others see "Jo hasn't said yet". Changing the date to another future day asks again; changing it into the past clears the ask. Taking Jo off the page clears it too, with a note.
_Avoid_: Take back, proposal, invite, RSVP

**For Jo**:
How a line shows that it's someone's to do; **For you** when it's yours. Typed as "@Jo" anywhere in a line, for a Member who can see the page (whole names only: "@Jo" isn't Joe). At the end the name comes out whole ("Get the van @Jo" is "Get the van"); anywhere else only the "@" does: "Ask @Jo for the key" is "Ask Jo for the key", for Jo (slice 3b, #104). An unknown name stays as words, and the preview says it isn't a Member. "Jo to …" waits for AI. Changed in the menu with a pick of Members; a Tick still for someone who has left shows them there as "Izzy (left)", and keeps them through a Save until someone else is picked. Taking Jo off the page clears it, with a note. In code: `todo`.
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
A link meaning one Project cannot really start until another is done (wrapping presents is blocked by buying them). Between Projects only; between Ticks it's parked as a `later` issue.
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
