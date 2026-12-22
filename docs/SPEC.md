# Drawer: product spec (v0.2, 2026-12-15)

Words in **bold** are defined in [`GLOSSARY.md`](../GLOSSARY.md) (back to Scott's own words after round 3, 14 Dec 2026: Idea, Project, Step, Notes, Info). The rules every decision is tested against are in [`PRINCIPLES.md`](PRINCIPLES.md). Questions we'll settle by prototype are in [`OPEN-QUESTIONS.md`](OPEN-QUESTIONS.md), and parked ideas are [`later` issues](https://github.com/scottejames/drawer/issues?q=is%3Aissue+label%3Alater).

## 1. The problem
Big household jobs (get the car fixed, sort Christmas) are overwhelming as a whole, so they get avoided. What usually stops them is small friction: where's the log book, what's the reg, what's the garage's number? Information also gets lost: next time the car breaks, nobody remembers which garage was good.

## 2. What it is
A shared, trusted memory for a **Circle** of people (in v1, one family: the Home Circle). It:
1. captures needs as **Ideas** with almost no effort;
2. turns them into light **Projects**: a page that holds the **Info** needed and, when someone pins one, the next small step, so the hard bit has no friction left;
3. lets any **Member** do the prep so another can do the hard bit;
4. remembers what it learns about the Circle's **Things** (car, garage, boiler, dentist) and offers it next time.

**Success looks like:** Sam opens the app with ten minutes to spare, sees a phone call he can make, and makes it without opening anything else.

## 3. Who uses it
- **Sam**: ADHD, phone first, often low on spoons.
- **Jo**: has the spoons to start things and does the prep, often on desktop.
- **Theo, Ellie, Izzy**: occasional users, may live away, join in for family events.

Built for this family first, but each family is a separate Circle from day one. No billing.

## 4. Core model (in plain words)
- **Idea** → one sentence, waiting in the **Ideas** list, a private inbox you empty: make it a Project, put it off with **Later**, or **Archive** it (Bring back is in the Archived row). The Idea itself is visible only to its author, in every state. Making it into a Project copies its words there as the title, where the Project's audience sees them. Every Project starts as an Idea (Scott, 16 Dec).
- **Project** → a title, who can see it, a page of **lines**, and its **Notes** ([MODEL](MODEL.md) §3). The page is like a short wiki page: people add lines in the order they want and make their own sections with headings. There's no fixed Info or Steps section.
- **line** → one row on the page, with one **kind**: Plain (including a **list item**), Heading, Tick, Waiting on or Date. People just type; plain code reads the kind and fields from what's typed, once, shows the line as it will look before saving, and stores it ([ADR 0005](adr/0005-meaning-inferred-at-entry.md), as amended). "- " at the start makes a list item, "-- " a Tick, "waiting on" a Waiting on, ":" at the end a heading, and a date a Date; each line is read on its own words, except that a line that would otherwise be Plain (no marker, no ":" at the end, no date read, no "@Name" of a Member), added straight after a list item that isn't dropped, is a list item too; only a list item carries on, and in a paste a blank line ends the list. Each line records who added it and when; a Drop leaves a trace.
- **Next step** → at most one open Tick pinned as the next step, from the line's menu. A page doesn't have to have one. Projects have **no due dates**; **Dates** are real-world dates (appointments, deadlines) typed into a line.
- **Step** → a Tick. Anyone can do it by default; "@Jo" makes it Jo's to do ("Jo to …" waits for AI). Ticking it is one tap and records who and when.
- **Notes** → what's been said and done on a Project, newest first. One entry is a **note** (words or a photo), including whatever is written under "What happened?".
- **Info** → on a page, information is just Plain lines (a reg, a phone number). The **Next step** card shows a phone number only when it's typed in that line; nothing is guessed from elsewhere on the page. How page lines feed long-term memory (Things) is decided with the Memory stage.
- **Thing** → something the Circle has a lasting relationship with. Holds **Info**. Can be **retired** (old garage) so it stops being suggested.
- **Suggestion** → anything the AI proposes (new lines, Info, Dates, research). It's marked **not checked yet**, and becomes accepted only when a Member taps **Looks right**.
- **Private** → an Idea is private to its author, in every state; its words reach others only when it's made into a Project. "Who can see this?" on a Project or Thing offers **Just me**, **Everyone** (the default for a new Project) or chosen Members (**Only for**, e.g. Jo's present, Only for Sam, Theo and Ellie). Nobody else sees it, including anyone who joins later, unless they're added.
- **Who did what** → every note and accepted piece of info shows who added it and when. There are no other history screens.

## 5. Phone (lean)
**Three tabs: Ideas | Projects | Ask.** The app opens on Projects. (Scott chose tabs after round 3, in place of a home screen of "Your jobs" and context chips.)

1. **Ideas**: capture an Idea (type or dictate one sentence) and see your own Ideas, which only you can see until they're sorted. Make one a Project, put it off with Later, or archive it.
2. **Projects**: the list of the Circle's Projects, each showing its next step's words in full. A Project with open Ticks that are yours carries a **"for you"** count ("2 for you"; Dates never count). Open one to see its **project page**, top to bottom:
   - **the next step**, if one is pinned (from a Tick's menu; light and optional, never automatic), as a card with the line's words, date, For and link, and **Done**, which just ticks. **Couldn't do it** leaves it open and offers an optional one-line **"What happened?"**, kept in Notes; with AI (St3) the Drawer may offer tick-to-accept suggestions from it, and nothing is added unless ticked;
   - **the page**: its lines and sections, with **+ Add a line**. The empty box hints *"Start with - for a list, -- for a tick, end with : for a heading"* until the page has one;
   - **Add a note**, a small link under Notes (words; photos later, St4);
   - **Notes**, newest first. Notes also record what the page can no longer show (P21).
3. **Ask**: ask the Drawer a question ("what's the reg?"). It answers from what you can see, says where the answer came from, and says **"We don't have that"** rather than guess.

Nothing else goes on the phone until a simulated or real user proves it's needed.

## 6. Desktop (deep)
**The same three tabs, with the list on the left and the open item on the right** (an Idea, a Project page or an Ask answer). Everything the phone does, plus:
- sort Ideas into Projects in bulk;
- move lines, and sections, by dragging (also on a phone, from the line's menu; ADR 0007);
- link, tag and **Combine** Projects;
- review Suggestions in bulk;
- look after memory: correct Info and retire Things;
- manage the Circle: invite Members and choose who private items are Only for.

## 7. AI: what it does and doesn't do
Principle 14 applies: **AI for what it's good at, software for everything else.**

| AI does | Plain software does |
|---|---|
| Turn a sentence, a note or a photo into Suggestions: new lines, Info and Dates | Store, list, order and link everything |
| Nothing on a page's structure: a line's kind is plain code, and people make their own sections ([MODEL](MODEL.md) §1) | Permissions and private items |
| Research small gaps without being asked (the garage's phone number and address), always with a source | Dates and reminders |
| Spot that a new Project involves a known Thing ("use Smiths Garage again?") | Search, and working out a line's kind as it's typed ([ADR 0005](adr/0005-meaning-inferred-at-entry.md)) |
| Answer Asks from accepted Info and Notes, saying where the answer came from | Who did what, and when |
| Bigger research only when asked | The monthly cost cap |

Rules:
- The AI never changes an accepted piece of info. It only adds Suggestions.
- **Monthly cap of £20.** When it's reached, the AI pauses with a calm notice and the app keeps working fully by hand.
- If the AI is off, every core flow (capture, Projects and their pages, Ask by plain search) still works.

## 8. Notifications
None by default. The only push is a heads-up the day before a **Date**. Changes made by others ("Jo found the reg") show when you open the app, with no pings.

## 9. Accounts and data
- Sign-in by an emailed one-time code (Cognito's own passwordless sign-in, so SES is set up for sending; P18), no passwords. Members are invited by email: the app makes a link, and someone signed in with that email can also join from the app without it.
- Anyone can be a full Member, wherever they live.
- **v1 builds one Circle (Home), but the data model is designed for several per person** ([MODEL](MODEL.md) §1, [`rounds/circles.md`](rounds/circles.md)). Several Circles come after the family trial: gathered views across Circles, capture into your own Ideas with confirmation before an item reaches a shared Circle, and busy blocks. No rules are set for particular kinds of Circle; what Circles people make will emerge.
- All data is encrypted at rest and kept in a UK/EU region. Members decide what's sensitive, and the app doesn't police content.

## 10. Tech (see [ADR 0001](adr/0001-stack.md))
An installable web app (one codebase for phone and desktop) on AWS serverless, with Claude for the AI.

## 11. How we'll build it
1. **Clickable prototype**: fake data, no accounts, no AWS. Used to settle the open questions with simulated users and with you.
2. **Walking skeleton**: real accounts, the Home Circle, Ideas, Projects with pages of lines (inference in plain code), Only for, and Notes on AWS, **without AI** (this proves principle 14). Starts at slice 1, which Scott pairs on.
3. **AI layer**: Suggestions, research, Ask, the cost cap.
4. **Memory**: Things, Info, retiring, reuse across Projects.
5. **Desktop depth**: links, Tags, Combine, bulk Suggestion review.
6. **Family trial**: the real family uses it for a month, and we fix what it shows up.

Simulated users run the [scenarios](SCENARIOS.md) at the end of every stage.

## 12. Not in v1
See the [`later` issues](https://github.com/scottejames/drawer/issues?q=is%3Aissue+label%3Alater): email-in, WhatsApp, the share sheet, more link types, and several Circles per person (v1 builds only Home, but the model is designed for several; see §9).
