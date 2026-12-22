'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const E = require('../engine.js');

const { CONFIG, PLAYS, LUCAS_PLAYS } = E;
const ALL = PLAYS.concat(LUCAS_PLAYS); // both books: Alfonso QB and Lucas QB
const DEF = CONFIG.defaultMatchups;
const ALL_MATCHUPS = [];
for (const k of CONFIG.movers) for (const b of CONFIG.movers) if (k !== b) ALL_MATCHUPS.push({ onKylan: k, onBrian: b });
// The required-results table was written for the original 22-play book. It checks the
// scoring math against that book; the expanded book has its own tests below. Short and goal
// rows were updated on 2026-12-17 when Brian's quick-route fit went from 1 to 2 (catch and run).
const ORIGINAL_IDS = ['dig', 'comeback', 'outup', 'go', 'xpost', 'slants', 'whip', 'mesh', 'deepcross', 'bdig', 'post',
  'stopgo', 'bslant', 'backline', 'quickout', 'flood', 'sit', 'jwhip', 'leak', 'pop', 'drag', 'hook'];
const ORIGINAL = ORIGINAL_IDS.map((id) => PLAYS.find((p) => p.id === id));
const fmt = (list) => list.map((x) => `${x.play.id} ${x.score}`).join(', ');

// Situation | on Kylan | on Brian | doubling | core | expected (from the spec, no plays called)
const TABLE = [
  ["first", "Danny", "Victor", "nobody", "off", "bdig 6, dig 5.5, leak 4.5"],
  ["first", "Danny", "Jason", "nobody", "off", "dig 5.5, leak 4.5, bdig 4"],
  ["first", "Victor", "Danny", "nobody", "off", "bdig 7, dig 4.5, leak 4.5"],
  ["first", "Victor", "Jason", "nobody", "off", "dig 4.5, leak 4.5, bdig 4"],
  ["first", "Jason", "Danny", "nobody", "off", "bdig 7, outup 4.5, leak 4.5"],
  ["first", "Jason", "Victor", "nobody", "off", "bdig 6, leak 4.5, outup 4"],
  ["first", "Danny", "Victor", "Brian", "off", "dig 5.5, leak 4.5, sit 3"],
  ["first", "Danny", "Victor", "Kylan", "off", "bdig 6, leak 4.5, sit 3"],
  ["first", "Danny", "Victor", "both", "off", "leak 4.5, sit 3, flood 2"],
  ["first", "Danny", "Victor", "nobody", "on", "bdig 6, dig 5.5, leak 4.5"],
  ["short", "Danny", "Victor", "nobody", "off", "quickout 6, comeback 5, bslant 5"],
  ["short", "Danny", "Jason", "nobody", "off", "quickout 6, comeback 5, bslant 5"],
  ["short", "Victor", "Danny", "nobody", "off", "bslant 6, quickout 6, comeback 4"],
  ["short", "Victor", "Jason", "nobody", "off", "quickout 6, bslant 5, comeback 4"],
  ["short", "Jason", "Danny", "nobody", "off", "bslant 6, quickout 6, comeback 4"],
  ["short", "Jason", "Victor", "nobody", "off", "quickout 6, bslant 5, comeback 4"],
  ["short", "Danny", "Victor", "Brian", "off", "quickout 6, comeback 5, leak 4.5"],
  ["short", "Danny", "Victor", "Kylan", "off", "quickout 6, bslant 5, leak 4.5"],
  ["short", "Danny", "Victor", "both", "off", "quickout 6, leak 4.5, pop 4.5"],
  ["short", "Danny", "Victor", "nobody", "on", "quickout 6, leak 4.5, pop 4.5"],
  ["medium", "Danny", "Victor", "nobody", "off", "bdig 6, dig 5.5, leak 4.5"],
  ["medium", "Danny", "Jason", "nobody", "off", "dig 5.5, leak 4.5, bdig 4"],
  ["medium", "Victor", "Danny", "nobody", "off", "bdig 7, dig 4.5, leak 4.5"],
  ["medium", "Victor", "Jason", "nobody", "off", "dig 4.5, leak 4.5, bdig 4"],
  ["medium", "Jason", "Danny", "nobody", "off", "bdig 7, leak 4.5, comeback 4"],
  ["medium", "Jason", "Victor", "nobody", "off", "bdig 6, leak 4.5, comeback 4"],
  ["medium", "Danny", "Victor", "Brian", "off", "dig 5.5, leak 4.5, sit 3"],
  ["medium", "Danny", "Victor", "Kylan", "off", "bdig 6, leak 4.5, sit 3"],
  ["medium", "Danny", "Victor", "both", "off", "leak 4.5, sit 3, flood 2"],
  ["medium", "Danny", "Victor", "nobody", "on", "bdig 6, dig 5.5, leak 4.5"],
  ["long", "Danny", "Victor", "nobody", "off", "go 6, deepcross 5.5, hook 3.5"],
  ["long", "Danny", "Jason", "nobody", "off", "go 5, post 4, hook 3.5"],
  ["long", "Victor", "Danny", "nobody", "off", "post 6.5, outup 3.5, sit 3.5"],
  ["long", "Victor", "Jason", "nobody", "off", "post 3.5, hook 3.5, outup 2"],
  ["long", "Jason", "Danny", "nobody", "off", "post 6.5, outup 4.5, sit 3.5"],
  ["long", "Jason", "Victor", "nobody", "off", "outup 4, deepcross 4, hook 3.5"],
  ["long", "Danny", "Victor", "Brian", "off", "go 6, hook 3.5, sit 3"],
  ["long", "Danny", "Victor", "Kylan", "off", "deepcross 5.5, hook 3.5, sit 3"],
  ["long", "Danny", "Victor", "both", "off", "hook 3.5, sit 3, flood 2"],
  ["long", "Danny", "Victor", "nobody", "on", "deepcross 5.5, outup 5, flood 2"],
  ["goal", "Danny", "Victor", "nobody", "off", "quickout 6, bslant 5, whip 4.5"],
  ["goal", "Danny", "Jason", "nobody", "off", "quickout 6, bslant 5, slants 4"],
  ["goal", "Victor", "Danny", "nobody", "off", "bslant 6, quickout 6, slants 3"],
  ["goal", "Victor", "Jason", "nobody", "off", "quickout 6, bslant 5, slants 3"],
  ["goal", "Jason", "Danny", "nobody", "off", "bslant 6, quickout 6, whip 4"],
  ["goal", "Jason", "Victor", "nobody", "off", "quickout 6, bslant 5, whip 3.5"],
  ["goal", "Danny", "Victor", "Brian", "off", "quickout 6, whip 4.5, pop 4.5"],
  ["goal", "Danny", "Victor", "Kylan", "off", "quickout 6, bslant 5, pop 4.5"],
  ["goal", "Danny", "Victor", "both", "off", "quickout 6, pop 4.5, jwhip 2.5"],
  ["goal", "Danny", "Victor", "nobody", "on", "quickout 6, pop 4.5"]
];

test('required results table (original 22-play book)', async (t) => {
  for (const [sit, onK, onB, dbl, core, expected] of TABLE) {
    await t.test(`${sit} ${onK}/${onB} doubling=${dbl} core=${core}`, () => {
      const got = E.suggest(sit, { onKylan: onK, onBrian: onB }, dbl, core === 'on', [], ORIGINAL);
      assert.equal(fmt(got), expected);
    });
  }
});

test('original book is intact', () => {
  assert.ok(ORIGINAL.every(Boolean), 'all 22 original plays still exist');
});

test('table covers all six matchups', () => {
  const seen = new Set(TABLE.map((r) => r[1] + '/' + r[2]));
  assert.equal(seen.size, 6);
});

test('calling a play lowers its score by 3 until six more plays are called', () => {
  const play = PLAYS.find((p) => p.id === 'bdig');
  const base = E.score(play, DEF, []);
  const others = ['go', 'post', 'hook', 'leak', 'sit', 'pop'];
  for (let n = 0; n < 6; n++) assert.equal(E.score(play, DEF, ['bdig', ...others.slice(0, n)]), base - 3, `after ${n} more calls`);
  assert.equal(E.score(play, DEF, ['bdig', ...others]), base);
  assert.equal(E.CONFIG.recentWindow, 6);
  // and it changes the cards
  const after = E.suggest('first', DEF, 'nobody', false, ['bdig'], ORIGINAL);
  assert.equal(after.find((x) => x.play.id === 'bdig'), undefined);
});

test('Spread it: three straight Kylan/Brian calls put the best Justin or Jaydon card first', () => {
  const recent = ['go', 'post', 'deepcross']; // all Kylan or Brian first looks
  const cards = E.suggest('first', DEF, 'nobody', false, recent, ORIGINAL);
  assert.equal(cards[0].spread, true);
  assert.ok(['Justin', 'Jaydon'].includes(cards[0].look1));
  assert.equal(cards[0].play.id, 'leak');
  assert.equal(cards.filter((c) => c.spread).length, 1);
});

test('Spread it does not trigger when a recent call went to Justin or Jaydon', () => {
  const cards = E.suggest('first', DEF, 'nobody', false, ['go', 'leak', 'post'], ORIGINAL);
  assert.ok(cards.every((c) => !c.spread));
});

test('Spread it still finds a Justin/Jaydon play when none made the three cards', () => {
  // Core 8 on long: only deepcross, outup, flood qualify. Flood is Justin.
  const cards = E.suggest('long', DEF, 'nobody', true, ['dig', 'bdig', 'outup'], ORIGINAL);
  assert.equal(cards[0].spread, true);
  assert.equal(cards[0].play.id, 'flood');
});

test('show all lists the situation first, then the rest, and filters by player', () => {
  const all = E.showAll('goal', DEF, false, [], null);
  assert.equal(all.situation.length + all.other.length, PLAYS.length);
  assert.ok(all.situation.every((p) => p.situations.includes('goal')));
  assert.ok(all.other.every((p) => !p.situations.includes('goal')));
  const justin = E.showAll('first', DEF, false, [], 'Justin');
  assert.ok([...justin.situation, ...justin.other].every((p) => E.look1Name(p) === 'Justin'));
  const core = E.showAll('first', DEF, true, [], null);
  assert.equal(core.situation.length + core.other.length, PLAYS.filter((p) => p.core).length);
});

test('every play has a route and job for each receiver and valid data', () => {
  const ids = new Set();
  for (const p of ALL) {
    const roles = E.rolesOf(p);
    assert.ok(!ids.has(p.id), `duplicate id ${p.id}`); ids.add(p.id);
    assert.deepEqual(Object.keys(p.routes).sort(), roles.slice().sort(), p.id);
    assert.deepEqual(Object.keys(p.jobs).sort(), roles.slice().sort(), p.id);
    assert.equal(p.reads.length, 3, p.id);
    assert.equal(new Set(p.reads.map((r) => r.role)).size, 3, p.id);
    for (const r of p.reads) {
      assert.ok(roles.includes(r.role), `${p.id} read ${r.role}`);
      assert.ok(E.TYPES.includes(r.type), `${p.id} type ${r.type}`);
    }
    assert.ok(roles.includes(p.hot), `${p.id} hot`);
    assert.ok(['easy', 'medium', 'hard'].includes(p.throw), p.id);
    assert.ok(p.situations.length && p.situations.every((s) => CONFIG.situations.some((c) => c.id === s)), p.id);
    assert.ok(typeof p.fakeBlock === 'number' && p.fakeBlock > 0, p.id);
    assert.ok(/fake block|hold the block/i.test(p.jobs.T), `${p.id} Jaydon job mentions the block`);
  }
  assert.equal(CONFIG.roles.length + 1, CONFIG.players);
});

test('every route point is inside the field', () => {
  const f = CONFIG.field;
  for (const p of ALL) for (const role of E.rolesOf(p)) for (const [x, y] of p.routes[role]) {
    assert.ok(x >= f.xMin && x <= f.xMax && y >= f.yMin && y <= f.yMax, `${p.id} ${role} (${x},${y})`);
  }
});

test('no raw placeholders or role letters ever reach the screen', () => {
  for (const p of ALL) for (const m of ALL_MATCHUPS) for (const flipped of [false, true]) {
    const s = E.preparePlay(p, m, { flipped, situation: p.situations[0] });
    const texts = [s.name, s.tip, ...s.receivers.map((r) => r.job), ...s.receivers.map((r) => r.name)];
    for (const t of texts) {
      assert.ok(!/[{}]/.test(t), `${p.id}: ${t}`);
      assert.ok(!/\b[XSZT]\b/.test(t), `${p.id} shows a role letter: ${t}`);
    }
    const svg = E.renderPlaySVG(s);
    assert.ok(!/[{}]/.test(svg.replace(/<[^>]*>/g, '')), `${p.id} svg text`);
  }
});

test('placeholders fill from matchups', () => {
  const m = { onKylan: 'Jason', onBrian: 'Danny' };
  assert.equal(E.spyOf(m), 'Victor');
  assert.equal(E.fillPlaceholders('{spy} {onKylan} {onBrian}', m), 'Victor Jason Danny');
});

test('matchup picking swaps when a defender is already used', () => {
  assert.deepEqual(E.setMatchup(DEF, 'onKylan', 'Victor'), { onKylan: 'Victor', onBrian: 'Danny' });
  assert.deepEqual(E.setMatchup(DEF, 'onBrian', 'Jason'), { onKylan: 'Danny', onBrian: 'Jason' });
  assert.equal(E.spyOf(E.setMatchup(DEF, 'onBrian', 'Jason')), 'Victor');
  assert.equal(E.spyOf(DEF), 'Jason');
});

test('flip mirrors the drawing and swaps left and right in words', () => {
  assert.equal(E.swapSides('Run to the left flat. Right now. LEFT'), 'Run to the right flat. Left now. RIGHT');
  assert.equal(E.swapSides('Brightly, leftover'), 'Brightly, leftover');
  const p = PLAYS.find((x) => x.id === 'sit');
  const a = E.preparePlay(p, DEF, { situation: 'first' });
  const b = E.preparePlay(p, DEF, { situation: 'first', flipped: true });
  const ja = a.receivers.find((r) => r.role === 'T'), jb = b.receivers.find((r) => r.role === 'T');
  assert.match(ja.job, /left flat/); assert.match(jb.job, /right flat/);
  ja.points.forEach((pt, i) => { assert.equal(jb.points[i][0], -pt[0]); assert.equal(jb.points[i][1], pt[1]); });
  // receivers listed left to right as they line up
  assert.deepEqual(a.receivers.map((r) => r.name), ['Kylan', 'Jaydon', 'Justin', 'Brian']);
  assert.deepEqual(b.receivers.map((r) => r.name), ['Brian', 'Justin', 'Jaydon', 'Kylan']);
});

test('flipped text never turns "left" (went away) into "right"', () => {
  for (const p of ALL) for (const m of ALL_MATCHUPS) {
    const s = E.preparePlay(p, m, { flipped: true, situation: p.situations[0] });
    for (const t of [s.tip, ...s.receivers.map((r) => r.job)]) {
      assert.ok(!/\bwhere \w+ (right|left)\b/i.test(t), `${p.id}: ${t}`);
    }
  }
});

test('number circles, BLITZ and end zone label never sit on a route', () => {
  for (const big of [false, true]) for (const p of ALL) for (const sit of p.situations) for (const flipped of [false, true]) {
    E.renderPlaySVG(E.preparePlay(p, DEF, { flipped, situation: sit }), { big });
    for (const l of E.renderPlaySVG.layout) assert.ok(l.clear >= 0, `${p.id} ${sit} ${flipped ? 'flipped ' : ''}${big ? 'big ' : ''}${l.kind} overlaps by ${-l.clear}`);
  }
});

test('arrowheads draw on top of every route line, and every line has a background casing', () => {
  for (const mini of [false, true]) for (const p of ALL) for (const flipped of [false, true]) {
    const svg = E.renderPlaySVG(E.preparePlay(p, DEF, { flipped }), { mini });
    const lines = [...svg.matchAll(/<polyline (class="halo" )?/g)];
    const lastLine = lines[lines.length - 1].index, firstHead = svg.indexOf('<polygon');
    assert.ok(firstHead > lastLine, `${p.id}${mini ? ' mini' : ''}: an arrowhead sits under a route line`);
    assert.equal(lines.filter((m) => m[1]).length * 2, lines.length, `${p.id}: every route has a casing`);
  }
});

test('goal line routes stop at the back of the end zone', () => {
  assert.deepEqual(E.clipPath([[12, 0], [12, 22]], 10), [[12, 0], [12, 10]]);
  const q = PLAYS.find((x) => x.id === 'quickout');
  const g = E.preparePlay(q, DEF, { situation: 'goal' });
  for (const r of g.receivers) for (const [, y] of r.points) assert.ok(y <= 10, `${r.name} ${y}`);
  const s = E.preparePlay(q, DEF, { situation: 'short' });
  assert.ok(s.receivers.some((r) => r.points.some(([, y]) => y > 10)));
});

test('service worker caches every app file', () => {
  const sw = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');
  for (const f of ['index.html', 'style.css', 'engine.js', 'app.js', 'manifest.webmanifest', 'icon.svg']) {
    assert.ok(sw.includes(f), `sw.js precaches ${f}`);
  }
});

test('page has noindex and no outside resources', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.match(html, /<meta name="robots" content="noindex/);
  assert.ok(!/https?:\/\//.test(html.replace(/xmlns="http:\/\/www\.w3\.org\/2000\/svg"/g, '')), 'no outside URLs');
});

test('formations: every play uses a known formation and players start apart', () => {
  for (const p of ALL) assert.ok(!p.formation || CONFIG.formations[p.formation], `${p.id} formation ${p.formation}`);
  for (const [name, f] of Object.entries(CONFIG.formations)) {
    assert.deepEqual(Object.keys(f.starts).sort(), ['A', 'S', 'T', 'X', 'Z'], name); // A: Alfonso, Lucas QB tab only
    const pts = [[0, -5], ...Object.values(f.starts)];
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
      assert.ok(Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]) >= 3, `${name}: two players start too close`);
    }
  }
});

test('formation name shows on the play and swaps left/right when flipped', () => {
  const trips = PLAYS.find((p) => p.formation === 'trips');
  assert.equal(E.preparePlay(trips, DEF, {}).formation, 'Trips right');
  assert.equal(E.preparePlay(trips, DEF, { flipped: true }).formation, 'Trips left');
  assert.equal(E.preparePlay(PLAYS.find((p) => !p.formation), DEF, {}).formation, 'Base');
});

test('routes start from the formation spots', () => {
  for (const p of ALL) {
    const P = E.preparePlay(p, DEF, {});
    const starts = E.startsFor(p);
    for (const r of P.receivers) assert.deepEqual(r.points[0], starts[r.role], `${p.id} ${r.role}`);
  }
});

test('player names in the drawing never overlap each other', () => {
  for (const p of ALL) for (const flipped of [false, true]) {
    const svg = E.renderPlaySVG(E.preparePlay(p, DEF, { flipped }));
    const names = [...svg.matchAll(/<text x="([\d.-]+)" y="([\d.-]+)"[^>]*>(Kylan|Brian|Justin|Jaydon|Alfonso)<\/text>/g)]
      .map((m) => ({ x: +m[1], y: +m[2], w: m[3].length * 9 + 4 }));
    for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) {
      const a = names[i], b = names[j];
      const apart = Math.abs(a.x - b.x) >= (a.w + b.w) / 2 || Math.abs(a.y - b.y) >= 17;
      assert.ok(apart, `${p.id}${flipped ? ' flipped' : ''}: names overlap`);
    }
  }
});

test('full book: every situation fills three cards for every matchup and doubling', () => {
  for (const s of CONFIG.situations) for (const onK of CONFIG.movers) for (const onB of CONFIG.movers) {
    if (onK === onB) continue;
    for (const dbl of CONFIG.doubling) {
      const cards = E.suggest(s.id, { onKylan: onK, onBrian: onB }, dbl, false, []);
      assert.equal(cards.length, 3, `${s.id} ${onK}/${onB} ${dbl}`);
      assert.equal(new Set(cards.map((c) => c.play.id)).size, 3);
    }
  }
});

test('the book has at least 10 plays for each situation', () => {
  assert.ok(PLAYS.length >= 31);
  for (const s of CONFIG.situations) assert.ok(PLAYS.filter((p) => p.situations.includes(s.id)).length >= 10, s.id);
});

test('each player name sits next to its own player, never down by the QB', () => {
  for (const p of ALL) for (const flipped of [false, true]) for (const big of [false, true]) {
    E.renderPlaySVG(E.preparePlay(p, DEF, { flipped }), { big }); // big falls back to normal when names don't fit
    assert.equal(E.renderPlaySVG.names.length, E.rolesOf(p).length, p.id);
    for (const n of E.renderPlaySVG.names) {
      const d = Math.hypot(n.x - n.dotX, n.y - n.dotY);
      assert.ok(d <= 60, `${p.id}${flipped ? ' flipped' : ''}${big ? ' big' : ''}: ${n.name}'s name is ${d.toFixed(0)} from the dot`);
    }
  }
});

test('a name never sits closer to another player than to its own', () => {
  for (const p of ALL) for (const flipped of [false, true]) {
    const P = E.preparePlay(p, DEF, { flipped });
    E.renderPlaySVG(P);
    const dots = E.renderPlaySVG.names.map((n) => [n.dotX, n.dotY]);
    for (const n of E.renderPlaySVG.names) {
      const own = Math.hypot(n.x - n.dotX, n.y - n.dotY);
      for (const [x, y] of dots) assert.ok(Math.hypot(n.x - x, n.y - y) >= own - 0.01, `${p.id}${flipped ? ' flipped' : ''}: ${n.name}'s name is nearer another player`);
    }
  }
});

test('red zone drawings show the goal line and stop routes at the back of the end zone', () => {
  const back = CONFIG.redZoneGoalLine + CONFIG.endZoneDepth;
  assert.ok(PLAYS.filter((p) => p.situations.includes('redzone')).length >= 10);
  const red = ALL.filter((p) => p.situations.includes('redzone'));
  for (const p of red) for (const flipped of [false, true]) {
    const P = E.preparePlay(p, DEF, { situation: 'redzone', flipped });
    assert.equal(P.endZone.goalLine, CONFIG.redZoneGoalLine);
    for (const r of P.receivers) for (const [, y] of r.points) assert.ok(y <= back, `${p.id} ${r.name} ${y}`);
    const svg = E.renderPlaySVG(P);
    assert.ok(/>GOAL( LINE)?</.test(svg) && /END ZONE</.test(svg), p.id);
  }
  // the same play on another down has no end zone drawn
  const first = E.preparePlay(PLAYS.find((p) => p.id === 'dig'), DEF, { situation: 'first' });
  assert.equal(first.endZone, null);
  assert.ok(!E.renderPlaySVG(first).includes('GOAL LINE'));
});

test('goal line and red zone are separate buttons', () => {
  const ids = CONFIG.situations.map((s) => s.id);
  assert.ok(ids.includes('redzone') && ids.includes('goal'));
  assert.ok(ids.indexOf('redzone') < ids.indexOf('goal'));
});

test('red zone and goal line only plays keep their end zone when opened from another situation', () => {
  for (const p of ALL.filter((x) => x.situations.length === 1 && ['redzone', 'goal'].includes(x.situations[0]))) {
    assert.ok(E.preparePlay(p, DEF, { situation: 'first' }).endZone, p.id);
  }
});

// ---- Lucas QB tab: all-time QB, Alfonso as a fifth receiver, 5 in man with no spy ----
test('Lucas book: every play is tagged, has Alfonso, and never mentions a spy', () => {
  for (const p of LUCAS_PLAYS) {
    assert.equal(p.book, 'lucas', p.id);
    assert.equal(p.nearSpy, false, p.id);
    for (const t of [p.tip, p.name, ...Object.values(p.jobs)]) assert.ok(!/\{spy\}|\bspy\b/i.test(t), `${p.id}: ${t}`);
    // Alfonso blocks and runs short: no deep routes
    assert.ok(p.routes.A.every(([, y]) => y <= 10), `${p.id}: Alfonso goes deep`);
  }
  for (const p of PLAYS) assert.ok(!p.book && !p.routes.A, `${p.id} belongs to the Alfonso QB book`);
});

test('Lucas book: Lucas throws, five receivers line up, Alfonso\'s defender fills in', () => {
  for (const p of LUCAS_PLAYS) {
    const P = E.preparePlay(p, DEF, { situation: p.situations[0] });
    assert.equal(P.qb.name, 'Lucas');
    assert.deepEqual(P.receivers.map((r) => r.name).sort(), ['Alfonso', 'Brian', 'Jaydon', 'Justin', 'Kylan']);
  }
  const P = E.preparePlay(PLAYS[0], DEF, {});
  assert.equal(P.qb.name, 'Alfonso');
  assert.equal(P.receivers.length, 4);
  assert.equal(E.fillPlaceholders('{onAlfonso}', DEF), E.spyOf(DEF));
});

test('Lucas book: every situation fills three cards for every matchup', () => {
  for (const s of CONFIG.situations) {
    assert.ok(LUCAS_PLAYS.filter((p) => p.situations.includes(s.id)).length >= 4, `${s.id}: at least 4 Lucas plays`);
    for (const m of ALL_MATCHUPS) {
      const cards = E.suggest(s.id, m, 'nobody', false, [], LUCAS_PLAYS);
      assert.equal(cards.length, 3, `${s.id} ${m.onKylan}/${m.onBrian}`);
      assert.ok(cards.every((c) => c.play.book === 'lucas'));
    }
  }
});

test('each tab has its own default matchups', () => {
  const a = CONFIG.books.alfonso.defaultMatchups, l = CONFIG.books.lucas.defaultMatchups;
  assert.ok(E.validMatchups(a) && E.validMatchups(l));
  assert.deepEqual(a, CONFIG.defaultMatchups);
  assert.equal(E.spyOf(a), 'Jason'); // spy in the Alfonso QB tab
  assert.deepEqual(l, { onKylan: 'Jason', onBrian: 'Victor' });
  assert.equal(E.fillPlaceholders('{onAlfonso}', l), 'Danny');
});

test('matchups not set (start of a drive): no guessed names, still three cards everywhere', () => {
  const U = E.NOT_SET;
  assert.ok(E.validMatchups(U) && !E.isSet(U));
  assert.equal(E.spyOf(U), null);
  assert.equal(E.fillPlaceholders('{spy} stays short. Take {onKylan} with you.', U), "The spy stays short. Take Kylan's defender with you.");
  assert.equal(E.fillPlaceholders('Watch {onJustin} and {onJaydon}.', U), 'Watch Joe and Ryan.');
  for (const plays of [E.PLAYS, E.LUCAS_PLAYS]) for (const s of CONFIG.situations) {
    const cards = E.suggest(s.id, U, 'nobody', false, [], plays);
    assert.equal(cards.length, 3, s.id);
    for (const c of cards) for (const flipped of [false, true]) {
      const P = E.preparePlay(c.play, U, { flipped, situation: s.id });
      const all = [P.tip].concat(P.receivers.map((r) => r.job)).join(' ');
      assert.ok(!/[{}]/.test(all), c.play.id);
      assert.ok(!/\b(Danny|Victor|Jason)\b/.test(all), `${c.play.id} guesses a name: ${all}`);
    }
  }
});

test('full mapping: any defender on any player; the fifth is whoever is left', () => {
  const m = { onKylan: 'Joe', onBrian: 'Danny', onJustin: 'Victor', onJaydon: 'Jason' };
  assert.ok(E.validMatchups(m));
  assert.equal(E.spyOf(m), 'Ryan');
  assert.deepEqual(E.freeDefenders(m), ['Danny', 'Joe', 'Ryan']);
  assert.equal(E.fillPlaceholders('{onKylan} {onBrian} {onJustin} {onJaydon} {onAlfonso}', m), 'Joe Danny Victor Jason Ryan');
  assert.ok(!E.validMatchups({ onKylan: 'Joe', onBrian: 'Danny' })); // Joe is still on Justin
  assert.ok(!E.validMatchups({ onKylan: 'Danny', onBrian: null }));
  assert.ok(!E.validMatchups({ onKylan: null, onBrian: null, onJustin: 'Ryan', onJaydon: 'Ryan' }));
  for (const p of E.PLAYS.concat(E.LUCAS_PLAYS)) {
    const txt = [p.tip, p.name].concat(Object.values(p.jobs)).join(' ');
    assert.ok(!/\b(Joe|Ryan|Danny|Victor|Jason)\b/.test(txt), `${p.id} names a defender directly; use a {placeholder}`);
  }
});

test('no matchups (the app default): never names a defender; own defender reads "your defender"', () => {
  for (const plays of [E.PLAYS, E.LUCAS_PLAYS]) for (const s of CONFIG.situations) {
    const cards = E.suggest(s.id, E.NONE, 'nobody', false, [], plays);
    assert.equal(cards.length, 3, s.id);
  }
  for (const p of E.PLAYS.concat(E.LUCAS_PLAYS)) for (const flipped of [false, true]) {
    const P = E.preparePlay(p, E.NONE, { flipped });
    const all = [P.tip].concat(P.receivers.map((r) => r.job)).join(' ');
    assert.ok(!/[{}]/.test(all) && !/\b(Joe|Ryan|Danny|Victor|Jason)\b/.test(all), p.id);
    for (const r of P.receivers) assert.ok(!r.job.includes(`${r.name}'s defender`), `${p.id} ${r.name}: ${r.job}`);
  }
});

test('the Justin/Jaydon/Alfonso card prefers a scheme play when one fits and was not just called', () => {
  for (const plays of [E.PLAYS, E.LUCAS_PLAYS]) for (const s of CONFIG.situations) {
    const has = plays.some((p) => p.scheme && p.situations.includes(s.id));
    const cards = E.suggest(s.id, E.NONE, 'nobody', false, [], plays);
    if (has) assert.ok(cards.some((c) => c.play.scheme), s.id);
    const used = cards.filter((c) => c.play.scheme).map((c) => c.play.id);
    // once called, the scheme play steps aside for the recent-call window
    if (used.length) assert.ok(!E.suggest(s.id, E.NONE, 'nobody', false, used, plays).some((c) => used.includes(c.play.id)), s.id);
  }
});

test('this game\'s results nudge the ranking: worked moves up, repeated misses move down', () => {
  const plays = E.LUCAS_PLAYS;
  const base = E.suggest('first', E.NONE, 'nobody', false, [], plays);
  const third = plays.filter((p) => p.situations.includes('first') && !base.some((c) => c.play.id === p.id));
  const p = third[0];
  assert.ok(E.score(p, E.NONE, [], { [p.id]: { w: 2, l: 0 } }) > E.score(p, E.NONE, []));
  assert.ok(E.score(p, E.NONE, [], { [p.id]: { w: 0, l: 2 } }) < E.score(p, E.NONE, []));
  // a play that keeps failing drops off the cards
  const top = base[0].play.id;
  const after = E.suggest('first', E.NONE, 'nobody', false, [], plays, { [top]: { w: 0, l: 3 } });
  assert.ok(after[0].play.id !== top || after[0].score < base[0].score);
});
