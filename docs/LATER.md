# Later: ideas parked until proven needed

- Capture by email-in
- Capture via WhatsApp
- Phone share sheet / share-to-app capture
- Other link types between Projects beyond Blocked by / Related (simulated users should look for cases)
- Personal "hard for me" marking of Steps (replaces spoons, dropped in round 1: effort depends on the person, not the Step)
- Shared gifts across Members (e.g. Izzy and Ellie's joint present)
- **GDPR-scale data protection:** formal erasure requests, erasure per Circle, and data about people outside a group of friends. Deliberately deferred: Drawer is for Scott and his friends (Scott, 14 Dec). Review if it grows (ADR 0003 question 2).
- Prototype round 2 clutter list (`docs/rounds/round-2.md` §3.9) carries into the real build as requirements, not another prototype round.

## Several Circles per person (after the family trial)
Designed for in ADR 0003; see [`rounds/circles.md`](rounds/circles.md). Test with personas when built.
- **Switcher** between your Circles (Home, a club).
- **Gathered views:** For you, What fits now and since-lines gather across all your Circles by default, one query per Circle.
- **One-tap narrow** to a single Circle, which resets next time you open the app.
- **Capture into your own Inbox**, never asking which Circle. The AI may suggest one, but an item heading for a shared Circle stays visible only to you until you confirm it.
- **Busy blocks:** an Event in one Circle shows in your other Circles as "Sam busy", with no details. The only thing that crosses Circles.
- **Cross-Circle Ask:** searches each of your Circles separately; each answer says which Circle it came from.
- **Moving an Idea** to another Circle.
- **Moving a Project** to another Circle: copy plus soft-remove in the old one, never a move of records.
- **Copying a Thing** to another Circle, when the same car really is needed in both. Nothing points across.
- **Per-person AI cap** alongside each Circle's monthly cap.
