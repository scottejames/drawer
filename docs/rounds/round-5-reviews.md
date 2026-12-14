# Round 5 reviews: projects as living pages

## Principles critic (condensed)
Played Christmas (grown to 40 lines, ~3.7 phone screens), Motorbike and Home security, as Sam and Jo at once, with the twists.

Broken or strained:
- **Budget sums are not exact.** Floating point (75.99999999999999); a refund adds instead of subtracting; prices after " · " or on shared lines are missed; "~£35" becomes "£35" on ticking.
- **Nagging.** "£24 over" (false while a return is pending) and "maybe chase again?" read as a telling-off. "Last chased" is stored as a weekday name, so after a week an old chase looks fresh.
- **Ticking records the wrong person.** Sam ticking "· Jo" says Jo did it.
- **Keyword suggestions are wrong**, e.g. the insurance excess offered as a quote, "can do Thu" offered as "booked in". Heard back deletes the waiting line.
- **Typed markers don't suit phones** (☐ ⏳ 📅 → " · "); a stray "·" makes a bogus place.
- **Mid-call capture** goes to the bottom of the page, far from References.
- **Two people at once breaks it**: lines are identified by position, and the page is saved as one block. Real code needs stable line ids.
- **Privacy holds**, except that Variant B's "In town" list shows Jo's bracelet errand on Sam's screen, which Jo might see.

Recommends A over B, and five cuts: budget verdicts; "maybe chase again?" (show the real date instead); keyword suggestions after Heard back; B and the " · " parsing; whole-page Edit on phone (offer tick, add, cross out only; keep who and when out of the text).

Lead's note: B is Scott's own "Waterstones moment". Cutting it is his call, not the critic's (round-3 lesson). The fixes for B are the privacy leak and the parsing, not removal.

## UX reviewer (condensed)
Grew Christmas to 49 lines (4.7 phone screens), ran every twist.
- **B over A, cut down.** At Waterstones, A means scrolling 4.7 screens; B is two taps. Drop "Also in town"; show bought items for the place, greyed, so "which books are proposed and which are bought" is answered there.
- **Keep:** title, Edit, Only for (no lock), See also, budgets ("the best thing on the page"), your own headings, ticks, crossed-out lines, the waiting card, date to agree.
- **Cut or hide:** editor syntax help, the ☐ toggle by Add a line, "Last chased" as a button, the suggestion box (wrong guesses). Notes go behind one "Notes (n)" row. More than two crossed-out lines go behind "n crossed out".
- **Can't hold, worst first:** "where was I?" (the list row shows a stale note); money back; out of stock at the till; stale truth after a turn; mid-call capture is 1.9 screens down and lands at the bottom; ticked lines stay under "Ideas".
- **Words:** Dropped, Waiting on, Date to agree, They replied, I chased them, Suggested, See also, "about £". No visible markup grammar.
- Privacy holds as Jo everywhere.

## Lead's merged list for the designer
Where the critics conflicted:
- **Variant B:** kept and trimmed. It is Scott's Waterstones moment.
- **Budgets:** kept, but only "spent £X of £Y". No "over". Sums in whole pence, refunds subtract, the "~" is never silently dropped.
- **Two people editing at once:** not solved in the prototype; noted for the real build (stable line ids, merging line by line).
