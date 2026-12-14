# Drawer: product spec (v0.1, 2026-12-14)

Words in **bold** are defined in [`GLOSSARY.md`](../GLOSSARY.md). The rules every decision is tested against are in [`PRINCIPLES.md`](PRINCIPLES.md). Questions we'll settle by prototype are in [`OPEN-QUESTIONS.md`](OPEN-QUESTIONS.md), and parked ideas are in [`LATER.md`](LATER.md).

## 1. The problem
Big household jobs (get the car fixed, sort Christmas) are overwhelming as a whole, so they get avoided. What usually stops them is small friction: where's the log book, what's the reg, what's the garage's number? Information also gets lost: next time the car breaks, nobody remembers which garage was good.

## 2. What it is
A shared, trusted memory for a **Circle** of people (in v1, one family: the Home Circle). It:
1. captures needs as **Ideas** with almost no effort;
2. turns them into light **Projects** that always show the next small **Step**, together with its **Briefing**, so the hard bit has no friction left;
3. lets any **Member** do the prep so another can do the hard bit;
4. remembers what it learns about the Circle's **Things** (car, garage, boiler, dentist) and offers it next time.

**Success looks like:** Sam opens the app with ten minutes to spare, sees a phone call he can make, and makes it without opening anything else.

## 3. Who uses it
- **Sam**: ADHD, phone first, often low on spoons.
- **Jo**: has the spoons to start things and does the prep, often on desktop.
- **Theo, Ellie, Izzy**: occasional users, may live away, join in for family events.

Built for this family first, but each family is a separate Circle from day one. No billing.

## 4. Core model (in plain words)
- **Idea** → one sentence in the **Inbox**. It can be promoted, snoozed or dismissed.
- **Project** → starts with only: a title, a **Next Step**, a **Log** and the **Things** it uses. Anything else appears only once it has content:
  - a **Plan** (the full list of Steps), hidden by default;
  - **Events**: real-world dates such as appointments and deadlines. Projects have **no due dates**;
  - links: **Blocked by** and **Related**, plus **Tags** (e.g. "Christmas").
- **Step** → small and doable. Anyone can do it by default; it can be assigned, or a Member can **take** it. Marking it done is one tap with no follow-up.
- **Briefing** → shown with each Step: the Facts needed to do it (number, address, reg, what was said last time).
- **Thing** → something the Circle has a lasting relationship with. Holds **Facts**. Can be **retired** (old garage) so it stops being suggested.
- **Suggestion** → anything the AI proposes (Steps, Facts, Events, structure, research). It's visibly marked and sourced, and becomes fact only when a Member accepts it.
- **Private** → any Idea, Project or Thing can be marked **Only for** chosen Members (e.g. Jo's present, Only for Sam, Theo and Ellie). Nobody else sees it, including anyone who joins later, unless they're added.
- **Who did what** → every Log entry and accepted Fact shows who added it and when. There are no other history screens.

## 5. Phone (lean)
Only these five things:
1. **Capture** an Idea: type or dictate one sentence.
2. **See the next things**: a **For you** section (Steps given to you, waiting on you, news about you), then **What fits now** chips to batch Steps by context. The full per-Project list is one tap away. (Round 1 evidence.)
3. **Do a Step** with its Briefing, then mark it done (an optional "What happened?" line sits beside Done). A Step in For you can be put off with a quiet **not today**: hidden until tomorrow, no count, no record, nobody told.
4. **Add** a note or photo to a Project's Log.
5. **Ask** the Drawer a question ("what's the reg?").

Nothing else goes on the phone until a simulated or real user proves it's needed.

## 6. Desktop (deep)
Everything the phone does, plus:
- triage the Inbox and promote Ideas;
- view and edit the Plan (hidden by default);
- link, tag and **Merge** Projects;
- review Suggestions in bulk;
- look after memory: correct Facts and retire Things;
- manage the Circle: invite Members and choose who private items are Only for.

## 7. AI: what it does and doesn't do
Principle 14 applies: **AI for what it's good at, software for everything else.**

| AI does | Plain software does |
|---|---|
| Turn a sentence, a note or a photo into suggested Steps, Facts and Events | Store, list, order and link everything |
| Draft a Project's structure when an Idea is promoted | Permissions and private items |
| Research small gaps without being asked (the garage's phone number and address), always with a source | Dates, Events and reminders |
| Spot that a new Project involves a known Thing ("use Smiths Garage again?") | Search, and showing Facts in a Briefing |
| Answer Asks from accepted Facts and the Log, saying where the answer came from | Who did what, and when |
| Bigger research only when asked | The monthly cost cap |

Rules:
- The AI never changes accepted fact. It only adds Suggestions.
- **Monthly cap of £20.** When it's reached, the AI pauses with a calm notice and the app keeps working fully by hand.
- If the AI is off, every core flow (capture, Projects, Steps, Briefings from accepted Facts, Ask by plain search) still works.

## 8. Notifications
None by default. The only push is a heads-up the day before an **Event**. Changes made by others ("Jo found the reg") show when you open the app, with no pings.

## 9. Accounts and data
- Sign-in by an emailed one-time code (Cognito's own passwordless sign-in, so SES is set up for sending; P18), no passwords. Members are invited by link.
- Anyone can be a full Member, wherever they live.
- **v1 builds one Circle (Home), but the data model is designed for several per person** ([ADR 0003](adr/0003-data-model-and-privacy.md), [`rounds/circles.md`](rounds/circles.md)). Several Circles come after the family trial: gathered views across Circles, capture into your own Inbox with confirmation before an item reaches a shared Circle, and busy blocks. No rules are set for particular kinds of Circle; what Circles people make will emerge.
- All data is encrypted at rest and kept in a UK/EU region. Members decide what's sensitive, and the app doesn't police content.

## 10. Tech (see [ADR 0001](adr/0001-stack.md))
An installable web app (one codebase for phone and desktop) on AWS serverless, with Claude for the AI.

## 11. How we'll build it
1. **Clickable prototype**: fake data, no accounts, no AWS. Used to settle the open questions with simulated users and with you.
2. **Walking skeleton**: real accounts, the Home Circle, Inbox, Projects, Log and Steps on AWS, **without AI** (this proves principle 14).
3. **AI layer**: structuring, Suggestions, Briefings, research, Ask, the cost cap.
4. **Memory**: Things, Facts, retiring, reuse across Projects.
5. **Desktop depth**: Plan view, links, Tags, Merge, bulk Suggestion review.
6. **Family trial**: the real family uses it for a month, and we fix what it shows up.

Simulated users run the [scenarios](SCENARIOS.md) at the end of every stage.

## 12. Not in v1
See [`LATER.md`](LATER.md): email-in, WhatsApp, the share sheet, more link types, and several Circles per person (v1 builds only Home, but the model is designed for several; see §9).
