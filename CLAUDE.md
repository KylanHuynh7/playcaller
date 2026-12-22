# Winter Bowl play selector

A tiny offline phone site for a friendly 5-on-5 touch football game (Dec 31, 2026). The QB picks a situation, taps one of three suggested plays, and holds up the phone so all five players can find their name, route and job. Full spec: `play selector prompt.md` (kept on this computer only; git-ignored, not in the public repo). Huddle layout reference: `huddle screen example.png`.

Files: `engine.js` (config, tables, plays, scoring, flip; shared by page and tests), `app.js` (UI), `index.html`, `style.css`, `sw.js`, `manifest.webmanifest`.

## Test command

```
node --test
```

After changing any site file, bump `VERSION` in `sw.js` so phones drop the old cache.

## Must stay true

- Plain HTML, CSS and JavaScript. No framework, backend, login, analytics or outside fonts. Plays are drawn as SVG from data, never images.
- Opening the app to the huddle screen takes two taps. Reopening returns to the same screen.
- Works in airplane mode after one visit (manifest + service worker). Updating the site replaces the old cache.
- Dark theme by default, with a one-tap Sun theme (light background) that must stay readable in direct sun. Both themes: very high contrast, large text, tap targets at least 48 px. Never rely on color alone.
- Huddle minimum sizes: names 22 px, jobs 18 px, tip 16 px. Fits 390 x 844 without scrolling. Never show X, S, Z or T to the user.
- Keep the screen awake on the play screen where allowed; fail quietly otherwise.
- Remember recent calls and this game's marked results (one optional tap after a call; "What's worked" lists them) on the phone; still work if storage is blocked. "New game" resets.
- No matchups in the app: the QB never maps or reads who guards whom. Play text never names a defender ("your defender", "the defender", "the spy"). Brian and Kylan win one-on-one; Justin, Jaydon and Alfonso get open through scheme (plays tagged `scheme: true`, preferred on their card). New plays are also run through the local simulator (scratchpad, not in the repo) and should beat their book's average.
- Flip mirrors the drawing and swaps "left"/"right" in the name, tip and jobs.
- No `{placeholder}` ever shows raw on screen.
- Opponents may see the screen or the link: never write comments about anyone's weaknesses in UI, code or commit messages. Tips say what to do, nothing insulting. Keep the noindex tag.
- No features beyond the spec: no accounts, scoreboard, defense plays, animation or live sync.
- Game rules live in one `CONFIG` object in `engine.js`. FIT and EDGE tables stay easy to edit.
- On goal line plays (inside 5) the back of the end zone is y = 10; routes stop there. Red zone plays (6-15 out) draw the goal line at `redZoneGoalLine` and the back line `endZoneDepth` past it; routes stop at the back line. End zone depth is not confirmed yet (one number in `CONFIG`).
- Every new or changed play passes `play-reviewer` and `play-coach` before it goes into `PLAYS`. The user does not approve each play design.
- Two playbooks, picked by the QB tabs on the home screen: "Alfonso QB" (`PLAYS`, 4 receivers, man plus a spy, the default) and "Lucas QB" (`LUCAS_PLAYS`, all-time QB Lucas throws, Alfonso is a fifth receiver, role `A`, defense 5 in man with no spy, `{onAlfonso}` is the leftover rotating defender). Lucas plays carry `book: 'lucas'`, never mention a spy, and never send Alfonso deep. Both books pass the same review and tests.
