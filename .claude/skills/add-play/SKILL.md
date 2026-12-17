---
name: add-play
description: Turn a plain-words description of a new touch football play into the PLAYS data format in engine.js, run the tests, get it through the independent play-reviewer and play-coach reviews, and save it.
---

# /add-play

The user describes a play in plain words, for example: "Justin runs a 7-yard out, Brian goes deep, Kylan crosses at 10, Jaydon flat left. First look Justin, then Kylan, then Jaydon. For short and medium."

## 1. Read the format
Read `CONFIG` and `PLAYS` in `engine.js`, and the rules in `CLAUDE.md`. Each play has:

- `id` (short, unique, lowercase)
- `name` ("Player Something")
- `situations` (any of first, short, medium, long, goal)
- `throw` (easy | medium | hard)
- `reads`: three entries of `{role, type}` with role X, S, Z or T and type quick, cross, curl, double or deep
- `hot` (the blitz throw role)
- `tip` (one short sentence for the QB)
- `formation` (optional: base, trips, stack or twins; see `CONFIG.formations`; no field means base)
- `routes`: points after the start for X, S, Z and T, in yards. Starts come from the play's formation in `CONFIG.formations` (base: X (-12,0), S (6,-1), Z (12,0), T (-2,-1)). x runs -15 to 15, y is yards downfield.
- `fakeBlock` (seconds)
- `jobs`: one short sentence per role, using names only in the text, never role letters
- `core` (boolean)
- `nearSpy` (true if look 1 runs through the short middle)

Players: X = Kylan, S = Justin, Z = Brian, T = Jaydon, QB = Alfonso. Placeholders allowed in tip and jobs: `{spy}`, `{onKylan}`, `{onBrian}`.

## 2. Draft and ask
Turn the description into one play object. Choose route points that match the words (depths in yards, inside means toward x = 0). If anything is missing, ask in **one** message before going on. Missing things include: a route for any of the four receivers, the order of looks, the blitz throw, situations, throw difficulty, core or not. Offer a sensible default for each so the user can just say "yes".

Keep tips and jobs short, plain and positive. Never write about anyone's weaknesses.

## 3. Test before saving
Do not edit `engine.js` yet. Write the draft to a scratch file and check it with Node, for example by loading `engine.js`, pushing the draft onto a copy of `PLAYS`, and running the same checks as `tests/engine.test.js` (five players, points in bounds, reads valid, no unknown placeholders, flip). Report any failure and fix the draft.

## 4. Show the drawing
Render the play as a standalone SVG with `Engine.renderPlaySVG(play, matchups)` in Node, and save it to the scratchpad. Then show it: open it in the browser tool and take a screenshot, or if there is no browser, describe each route in words. Also show the filled-in jobs and tip with the current default matchups, and the flipped version's text.

## 5. Independent review (required for every new or changed play)
Run two read-only agents in parallel on the draft:
- `play-reviewer`: data, wording and flip checks.
- `play-coach`: will it work in a real game for this team (uses `team-notes.md`, which is local only).

Apply their fixes. Cut any play the coach rates Cut. If a fix is a big change, run both reviews again on the changed play. The user does not need to approve each play design (they said so on 2026-12-17); the two reviews are the gate. Still tell the user what was added, changed or cut, and why.

## 6. Save
Append the play to `PLAYS` in `engine.js` and run `node --test`. The required-results table in the tests uses only the original 22 plays, so new plays should not change it. If any test fails, fix the play or the test before going on.

Bump `VERSION` in `sw.js` so phones pick up the new playbook. Commit locally; push only when the user says so.
