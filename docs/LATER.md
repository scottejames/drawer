# Later: ideas parked until proven needed

- Capture by email-in
- Capture via WhatsApp
- Phone share sheet / share-to-app capture
- Other link types between Projects beyond Blocked by / Related (simulated users should look for cases)
- Personal "hard for me" marking of Steps (replaces spoons, dropped in round 1: effort depends on the person, not the Step)
- Shared gifts across Members (e.g. Izzy and Ellie's joint present)
- **GDPR-scale data protection:** formal erasure requests, erasure per Circle, and data about people outside a group of friends. Deliberately deferred: Drawer is for Scott and his friends (Scott, 14 Dec). Review if it grows (ADR 0003 question 2).
- **Context chips, starting with 📞 Calls:** a filter showing only the Steps that fit the moment. Held after round 3: Scott chose three tabs (Ideas | Projects | Ask) instead. Each Step still stores one `context`, so a chip can come back without a data change.
- **"Where" and "When I'm out":** a tick carries a place (Waterstones, in town, online), and a view shows the open and bought ticks for one place across projects (Scott's Waterstones moment). Built and reviewed in round 5, then removed by Scott (14 Dec) to get the bones of the page right first. Lessons kept in `docs/rounds/round-5-reviews.md`: private projects need opt-in, and show bought items greyed. The code is in `.sim-output/r5-snapshot/`.
- Prototype round 2 clutter list (`docs/rounds/round-2.md` §3.9) carries into the real build as requirements, not another prototype round.

## Several Circles per person (after the family trial)
Designed for in ADR 0003; see [`rounds/circles.md`](rounds/circles.md). Test with personas when built.
- **Switcher** between your Circles (Home, a club).
- **Gathered views:** the Projects list (with its "for you" marker) and since-lines gather across all your Circles by default, one query per Circle.
- **One-tap narrow** to a single Circle, which resets next time you open the app.
- **Capture into your own Ideas**, never asking which Circle. The AI may suggest one, but an item heading for a shared Circle stays visible only to you until you confirm it.
- **Busy blocks:** a Date in one Circle shows in your other Circles as "Sam busy", with no details. The only thing that crosses Circles.
- **Cross-Circle Ask:** searches each of your Circles separately; each answer says which Circle it came from.
- **Moving an Idea** to another Circle.
- **Moving a Project** to another Circle: copy plus soft-remove in the old one, never a move of records.
- **Copying a Thing** to another Circle, when the same car really is needed in both. Nothing points across.
- **Per-person AI cap** alongside each Circle's monthly cap.
