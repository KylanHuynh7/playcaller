(function () {
  'use strict';
  const E = window.Engine;
  const C = E.CONFIG;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ---- Storage that still works when the browser blocks it ----
  const KEY = 'winterbowl-v1';
  const store = {
    mem: null,
    load() {
      try { const s = localStorage.getItem(KEY); if (s) return JSON.parse(s); } catch (e) { /* blocked */ }
      return this.mem;
    },
    save(v) {
      this.mem = v;
      try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { /* blocked: keep in memory */ }
    },
  };

  // Every drive starts with matchups not set; the QB maps them after seeing the defense.
  const defaults = () => Object.fromEntries(Object.keys(C.books).map((b) => [b, Object.assign({}, E.NOT_SET)]));
  const fresh = () => ({
    theme: 'dark', book: 'alfonso', matchupsBy: defaults(), doubling: 'nobody', core: false,
    situation: 'first', recent: [], screen: 'home', playId: null, flipped: false, filter: null,
  });
  let S = Object.assign(fresh(), store.load() || {});
  // matchups are kept per tab; older saves had one shared set (the Alfonso QB tab's)
  if (!S.matchupsBy || typeof S.matchupsBy !== 'object') S.matchupsBy = Object.assign(defaults(), E.validMatchups(S.matchups) ? { alfonso: S.matchups } : {});
  delete S.matchups;
  for (const b of Object.keys(C.books)) if (!E.validMatchups(S.matchupsBy[b])) S.matchupsBy[b] = Object.assign({}, E.NOT_SET);
  if (!Array.isArray(S.recent)) S.recent = [];
  if (S.prevMatchups && !Object.keys(C.books).every((k) => E.validMatchups(S.prevMatchups[k]))) S.prevMatchups = null;
  if (!C.situations.some((x) => x.id === S.situation)) S.situation = 'first';
  if (!C.books[S.book]) S.book = 'alfonso';
  const save = () => store.save(S);
  const playById = (id) => E.playById(id);
  const lucas = () => S.book === 'lucas';
  const mu = () => S.matchupsBy[S.book];
  const bookPlays = () => E.BOOKS[S.book];
  const receiverNames = () => C.books[S.book].roles.map((r) => C.names[r]);

  // ---- Theme ----
  function applyTheme() {
    document.documentElement.dataset.theme = S.theme === 'sun' ? 'sun' : '';
    $('theme').textContent = S.theme === 'sun' ? 'Dark' : 'Sun';
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = S.theme === 'sun' ? '#ffffff' : '#0e1014';
  }

  // ---- Screen wake lock (quietly skipped where unsupported) ----
  let lock = null;
  async function wake(on) {
    try {
      if (on && !lock && 'wakeLock' in navigator && document.visibilityState === 'visible') {
        lock = await navigator.wakeLock.request('screen');
        lock.addEventListener('release', () => { lock = null; });
      } else if (!on && lock) { await lock.release(); lock = null; }
    } catch (e) { lock = null; }
  }
  document.addEventListener('visibilitychange', () => { if (S.screen === 'huddle') wake(true); });

  // ---- Navigation ----
  function show(screen) {
    S.screen = screen; save();
    for (const id of ['home', 'all', 'huddle']) $(id).hidden = id !== screen;
    wake(screen === 'huddle');
    if (screen === 'home') renderHome();
    if (screen === 'all') renderAll();
    if (screen === 'huddle') renderHuddle();
    window.scrollTo(0, 0);
  }
  function openPlay(id) { S.playId = id; S.flipped = false; show('huddle'); }

  // ---- Home ----
  function pickButtons(el, items, current, onPick, disabled) {
    el.innerHTML = '';
    for (const it of items) {
      const b = document.createElement('button');
      b.className = 'pick';
      b.innerHTML = it.html || esc(it.label);
      b.setAttribute('aria-pressed', String(it.id === current));
      b.addEventListener('click', () => onPick(it.id));
      el.appendChild(b);
    }
  }

  function renderHome() {
    const m = mu();
    pickButtons($('book'), Object.entries(C.books).map(([id, b]) => ({ id, label: b.label })), S.book, (id) => {
      S.book = id; step = null; closeMapAll();
      if (S.filter && !receiverNames().includes(S.filter)) S.filter = null;
      save(); renderHome();
    });
    const leftover = lucas() ? 'on Alfonso' : 'spy';
    const pair = (d, what) => `<span class="pr"><b>${esc(d)}</b>${what}</span>`;
    const set = E.isSet(m);
    // Map all moved Justin's or Jaydon's usual defender: say so, so the QB can see it took
    const g = E.guards(m);
    const switched = (g.Justin !== C.locked.Justin) + (g.Jaydon !== C.locked.Jaydon);
    $('matchLine').innerHTML = set
      ? `<span class="txt" aria-label="Matchups">${pair(m.onKylan, 'on Kylan')}${pair(m.onBrian, 'on Brian')}${pair(E.spyOf(m), leftover)}${switched ? `<span class="pr sw">+${switched} switched</span>` : ''}</span>`
      : '<span class="txt" aria-label="Matchups"><span class="pr"><b>Matchups not set</b></span><span class="pr">tap once you see them</span></span>';
    $('matchLine').classList.toggle('five', set && lucas());
    renderMatch();

    pickButtons($('sits'), C.situations.map((s) => ({ id: s.id, html: `${esc(s.label)}${s.sub ? `<small>${esc(s.sub)}</small>` : ''}` })),
      S.situation, (id) => { S.situation = id; save(); renderHome(); });

    pickButtons($('dbl'), C.doubling.map((d) => ({ id: d, label: d[0].toUpperCase() + d.slice(1) })),
      S.doubling, (id) => { S.doubling = id; save(); renderHome(); });

    // Lucas tab: 5 in man with no spy, so no doubling choice; Core 8 belongs to the Alfonso book
    $('dblGroup').hidden = lucas();
    $('core').hidden = lucas();
    $('core').textContent = 'Core 8';
    $('core').setAttribute('aria-pressed', String(S.core));

    const cards = E.suggest(S.situation, m, lucas() ? 'nobody' : S.doubling, S.core && !lucas(), S.recent, bookPlays());
    const box = $('cards');
    box.innerHTML = '';
    if (!cards.length) box.innerHTML = `<p class="empty">No plays for this situation${lucas() ? ' yet' : '. Turn Core 8 off'}.</p>`;
    for (const c of cards) {
      const prepared = E.preparePlay(c.play, m, { situation: S.situation });
      const b = document.createElement('button');
      b.className = 'card';
      b.innerHTML = `<div class="mini">${E.renderPlaySVG(prepared, { mini: true })}</div>
        <div class="ct">${c.spread ? '<span class="tag">Spread it</span>' : ''}
        <span class="cn">${esc(c.play.name)}</span>
        <span class="cs">${esc(prepared.formation)} &middot; 1st look ${esc(c.look1)}</span></div>`;
      b.addEventListener('click', () => openPlay(c.play.id));
      box.appendChild(b);
    }

    const last = playById(S.recent[S.recent.length - 1]);
    $('undo').hidden = !last && !S.prevMatchups;
    $('kicker').textContent = last ? `Last call · ${last.name}` : 'Winter Bowl · 12/31';
    resetNewGame();
  }

  // ---- Matchup mapping: tap the line, then who's on Kylan (3 names), then who's on Brian (2 left) ----
  let step = null, pendK = null, stepAt = 0; // not saved: reopening shows the closed line
  function renderMatch() {
    $('matchLine').hidden = !!step;
    $('mStep').hidden = !step;
    if (!step) return;
    const m = mu();
    $('mCancel').innerHTML = `${step === 'kylan' ? 'On Kylan?' : 'On Brian?'}<small>&#x2715; cancel</small>`;
    stepAt = Date.now();
    const free = E.freeDefenders(m); // the three not on Justin or Jaydon
    const names = step === 'kylan' ? free : free.filter((d) => d !== pendK);
    const items = names.map((d) => ({ id: d, label: d }));
    if (step === 'kylan') items.push({ id: '*all', label: 'Map all' });
    pickButtons($('mPicks'), items, step === 'kylan' ? m.onKylan : m.onBrian, (d) => {
      if (Date.now() - stepAt < 250) return; // a quick double tap must not also pick the next step
      if (d === '*all') { openMapAll(); return; }
      if (step === 'kylan') { pendK = d; step = 'brian'; renderMatch(); return; }
      S.matchupsBy[S.book] = Object.assign({}, m, { onKylan: pendK, onBrian: d }); S.prevMatchups = null;
      step = null; save(); renderHome();
    });
    $('mPicks').classList.toggle('four', step === 'kylan');
  }

  // ---- Map all: every player's defender, for the rare switch-up ----
  let draft = null; // { Kylan, Brian, Justin, Jaydon, Alfonso }; Alfonso is the spy in the Alfonso QB tab
  function openMapAll() {
    draft = Object.assign({}, E.guards(mu()));
    step = null; renderMatch();
    $('mapAll').hidden = false;
    renderMapAll();
  }
  function closeMapAll() { draft = null; $('mapAll').hidden = true; }
  function renderMapAll() {
    const rows = lucas() ? ['Kylan', 'Brian', 'Justin', 'Jaydon', 'Alfonso'] : ['Kylan', 'Brian', 'Justin', 'Jaydon'];
    const box = $('mapRows');
    box.innerHTML = '';
    for (const who of rows) {
      const row = document.createElement('div');
      row.className = 'maprow';
      row.innerHTML = `<span class="mname">On ${esc(who)}</span><div class="seg"></div>`;
      pickButtons(row.querySelector('.seg'), E.DEFENDERS.map((d) => ({ id: d, label: d })), draft[who], (d) => {
        const other = Object.keys(draft).find((k) => k !== who && draft[k] === d);
        if (other) draft[other] = draft[who];
        draft[who] = d;
        // one spot left empty: it gets the one defender left
        const empty = Object.keys(draft).filter((k) => !draft[k]);
        if (empty.length === 1) draft[empty[0]] = E.DEFENDERS.find((x) => !Object.values(draft).includes(x));
        renderMapAll();
      });
      box.appendChild(row);
    }
    const four = ['Kylan', 'Brian', 'Justin', 'Jaydon'].every((k) => draft[k]);
    const notSet = !draft.Kylan && !draft.Brian && !draft.Alfonso && draft.Justin && draft.Jaydon;
    $('mapDone').disabled = !(four || notSet);
    $('mapNote').textContent = !four && !notSet ? 'Pick a defender for each player.'
      : lucas() ? '' : `Spy: ${draft.Alfonso || 'not set'}`;
  }
  function saveMapAll() {
    S.matchupsBy[S.book] = { onKylan: draft.Kylan || null, onBrian: draft.Brian || null, onJustin: draft.Justin, onJaydon: draft.Jaydon };
    S.prevMatchups = null; closeMapAll(); save(); renderHome();
  }

  // ---- Show all ----
  function renderAll() {
    const sit = C.situations.find((s) => s.id === S.situation);
    $('allTitle').textContent = lucas() ? 'All plays · Lucas QB' : 'All plays';
    pickButtons($('filter'), [{ id: null, label: 'All' }].concat(receiverNames().map((n) => ({ id: n, label: n }))),
      S.filter, (id) => { S.filter = id; save(); renderAll(); });
    const res = E.showAll(S.situation, mu(), S.core && !lucas(), S.recent, S.filter, bookPlays());
    const list = $('allList');
    list.innerHTML = '';
    const group = (title, plays) => {
      const h = document.createElement('h2'); h.textContent = title; list.appendChild(h);
      if (!plays.length) { const p = document.createElement('p'); p.className = 'empty'; p.textContent = 'None'; list.appendChild(p); }
      for (const p of plays) {
        const b = document.createElement('button');
        b.innerHTML = `${esc(p.name)}<small>${p.situations.map((id) => C.situations.find((s) => s.id === id).label).join(', ')}${p.core ? ' · Core 8' : ''}</small>`;
        b.addEventListener('click', () => openPlay(p.id));
        list.appendChild(b);
      }
    };
    group(sit.label, res.situation);
    group('Other plays', res.other);
  }

  // ---- Huddle ----
  function renderHuddle() {
    const play = playById(S.playId);
    if (!play) { show('home'); return; }
    const P = E.preparePlay(play, mu(), { flipped: S.flipped, situation: S.situation });
    $('hName').textContent = P.name;
    $('hForm').textContent = `Line up: ${P.formation}`;
    const draw = $('hDraw');
    draw.innerHTML = E.renderPlaySVG(P);
    $('hJobs').innerHTML = P.receivers.map((r) =>
      `<li class="r${r.role}"><b class="n${r.role}">${esc(r.name)}${r.look ? `<i aria-label="look ${r.look}"><span>${r.look}</span></i>` : ''}</b><span>${esc(r.job)}</span></li>`).join('');
    $('hTip').innerHTML = `<b>QB &middot; ${esc(P.qb.name).toUpperCase()}</b><span>${esc(P.tip)}</span>`;
    // measured after the rows are filled: drawn small (short phones)? redraw with bigger labels and lines
    const vb = draw.querySelector('svg').viewBox.baseVal;
    if (vb && vb.width && Math.min(draw.clientWidth / vb.width, draw.clientHeight / vb.height) < 0.9) {
      draw.innerHTML = E.renderPlaySVG(P, { big: true });
    }
    $('flip').setAttribute('aria-pressed', String(S.flipped));
    $('flip').textContent = S.flipped ? 'Unflip' : 'Flip';
  }

  // ---- New game: second tap confirms ----
  let armTimer = null;
  function resetNewGame() { clearTimeout(armTimer); $('newGame').dataset.armed = ''; $('newGame').textContent = 'New game'; }

  // ---- Wire up ----
  $('theme').addEventListener('click', () => { S.theme = S.theme === 'sun' ? 'dark' : 'sun'; save(); applyTheme(); });
  $('core').addEventListener('click', () => { S.core = !S.core; save(); renderHome(); });
  $('matchLine').addEventListener('click', () => { step = 'kylan'; renderMatch(); });
  $('mCancel').addEventListener('click', () => { step = null; renderMatch(); });
  $('showAll').addEventListener('click', () => show('all'));
  // New drive: forget the matchups (both tabs) until the QB sees the defense again
  $('newDrive').addEventListener('click', () => {
    if (Object.values(S.matchupsBy).some((m) => E.isSet(m) || m.onJustin || m.onJaydon)) S.prevMatchups = S.matchupsBy;
    S.matchupsBy = defaults(); step = null; save(); renderHome();
  });
  $('mapCancel').addEventListener('click', closeMapAll);
  $('mapDone').addEventListener('click', saveMapAll);
  $('allBack').addEventListener('click', () => show('home'));
  $('back').addEventListener('click', () => show('home'));
  $('flip').addEventListener('click', () => { S.flipped = !S.flipped; save(); renderHuddle(); });
  $('called').addEventListener('click', () => {
    S.recent = S.recent.concat(S.playId).slice(-12); S.prevMatchups = null;
    show('home');
  });
  $('undo').addEventListener('click', () => {
    // right after New drive, Undo brings the matchups back; otherwise it takes back the last call
    if (S.prevMatchups) { S.matchupsBy = S.prevMatchups; S.prevMatchups = null; } else S.recent = S.recent.slice(0, -1);
    save(); renderHome();
  });
  $('newGame').addEventListener('click', () => {
    const b = $('newGame');
    if (b.dataset.armed) {
      const theme = S.theme, book = S.book;
      S = fresh(); S.theme = theme; S.book = book; save(); applyTheme(); show('home');
      return;
    }
    b.dataset.armed = '1'; b.textContent = 'Tap again';
    armTimer = setTimeout(resetNewGame, 4000);
  });

  applyTheme();
  show(S.screen === 'huddle' && playById(S.playId) ? 'huddle' : S.screen === 'all' ? 'all' : 'home');

  // ---- Offline ----
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController && !reloaded) { reloaded = true; location.reload(); }
    });
  }
})();
