'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const E = require('../engine.js');

const { CONFIG, PLAYS } = E;
const DEF = CONFIG.defaultMatchups;
const ALL_MATCHUPS = [];
for (const k of CONFIG.movers) for (const b of CONFIG.movers) if (k !== b) ALL_MATCHUPS.push({ onKylan: k, onBrian: b });
// The required-results table was written for the original 22-play book. It checks the
// scoring math against that book; the expanded book has its own tests below.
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
  ["short", "Danny", "Victor", "nobody", "off", "quickout 6, comeback 5, mesh 4.5"],
  ["short", "Danny", "Jason", "nobody", "off", "quickout 6, comeback 5, bslant 4"],
  ["short", "Victor", "Danny", "nobody", "off", "quickout 6, mesh 5, comeback 4"],
  ["short", "Victor", "Jason", "nobody", "off", "quickout 6, comeback 4, bslant 4"],
  ["short", "Jason", "Danny", "nobody", "off", "quickout 6, bslant 5, comeback 4"],
  ["short", "Jason", "Victor", "nobody", "off", "quickout 6, comeback 4, bslant 4"],
  ["short", "Danny", "Victor", "Brian", "off", "quickout 6, comeback 5, leak 4.5"],
  ["short", "Danny", "Victor", "Kylan", "off", "quickout 6, mesh 4.5, leak 4.5"],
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
  ["goal", "Danny", "Victor", "nobody", "off", "quickout 6, backline 5, whip 4.5"],
  ["goal", "Danny", "Jason", "nobody", "off", "quickout 6, slants 4, bslant 4"],
  ["goal", "Victor", "Danny", "nobody", "off", "backline 6, quickout 6, slants 3"],
  ["goal", "Victor", "Jason", "nobody", "off", "quickout 6, bslant 4, slants 3"],
  ["goal", "Jason", "Danny", "nobody", "off", "backline 6, quickout 6, whip 4"],
  ["goal", "Jason", "Victor", "nobody", "off", "quickout 6, backline 5, whip 3.5"],
  ["goal", "Danny", "Victor", "Brian", "off", "quickout 6, whip 4.5, pop 4.5"],
  ["goal", "Danny", "Victor", "Kylan", "off", "quickout 6, backline 5, pop 4.5"],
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

test('every play has five players and valid data', () => {
  const ids = new Set();
  for (const p of PLAYS) {
    assert.ok(!ids.has(p.id), `duplicate id ${p.id}`); ids.add(p.id);
    assert.deepEqual(Object.keys(p.routes).sort(), ['S', 'T', 'X', 'Z'], p.id);
    assert.deepEqual(Object.keys(p.jobs).sort(), ['S', 'T', 'X', 'Z'], p.id);
    assert.equal(p.reads.length, 3, p.id);
    assert.equal(new Set(p.reads.map((r) => r.role)).size, 3, p.id);
    for (const r of p.reads) {
      assert.ok(CONFIG.roles.includes(r.role), `${p.id} read ${r.role}`);
      assert.ok(E.TYPES.includes(r.type), `${p.id} type ${r.type}`);
    }
    assert.ok(CONFIG.roles.includes(p.hot), `${p.id} hot`);
    assert.ok(['easy', 'medium', 'hard'].includes(p.throw), p.id);
    assert.ok(p.situations.length && p.situations.every((s) => CONFIG.situations.some((c) => c.id === s)), p.id);
    assert.ok(typeof p.fakeBlock === 'number' && p.fakeBlock > 0, p.id);
    assert.ok(/fake block|hold the block/i.test(p.jobs.T), `${p.id} Jaydon job mentions the block`);
  }
  assert.equal(CONFIG.roles.length + 1, CONFIG.players);
});

test('every route point is inside the field', () => {
  const f = CONFIG.field;
  for (const p of PLAYS) for (const role of CONFIG.roles) for (const [x, y] of p.routes[role]) {
    assert.ok(x >= f.xMin && x <= f.xMax && y >= f.yMin && y <= f.yMax, `${p.id} ${role} (${x},${y})`);
  }
});

test('no raw placeholders or role letters ever reach the screen', () => {
  for (const p of PLAYS) for (const m of ALL_MATCHUPS) for (const flipped of [false, true]) {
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
  for (const p of PLAYS) for (const m of ALL_MATCHUPS) {
    const s = E.preparePlay(p, m, { flipped: true, situation: p.situations[0] });
    for (const t of [s.tip, ...s.receivers.map((r) => r.job)]) {
      assert.ok(!/\bwhere \w+ (right|left)\b/i.test(t), `${p.id}: ${t}`);
    }
  }
});

test('number circles, BLITZ and end zone label never sit on a route', () => {
  for (const big of [false, true]) for (const p of PLAYS) for (const sit of p.situations) for (const flipped of [false, true]) {
    E.renderPlaySVG(E.preparePlay(p, DEF, { flipped, situation: sit }), { big });
    for (const l of E.renderPlaySVG.layout) assert.ok(l.clear >= 0, `${p.id} ${sit} ${flipped ? 'flipped ' : ''}${big ? 'big ' : ''}${l.kind} overlaps by ${-l.clear}`);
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
