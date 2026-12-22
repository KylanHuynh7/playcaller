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

  const fresh = () => ({
    theme: 'dark', book: 'alfonso', doubling: 'nobody', core: false,
    situation: 'first', recent: [], log: [], screen: 'home', playId: null, flipped: false, filter: null,
  });
  let S = Object.assign(fresh(), store.load() || {});
  delete S.matchups; delete S.matchupsBy; delete S.prevMatchups; // matchups were removed from the app
  if (!Array.isArray(S.recent)) S.recent = [];
  // log: this game's calls, oldest first: { id, ok } with ok true (worked), false (didn't) or null (not marked)
  if (!Array.isArray(S.log)) S.log = [];
  if (!C.situations.some((x) => x.id === S.situation)) S.situation = 'first';
  if (!C.books[S.book]) S.book = 'alfonso';
  const save = () => store.save(S);
  const playById = (id) => E.playById(id);
  const lucas = () => S.book === 'lucas';
  // No matchups: plays come from our players' strengths, and text never names a defender.
  const mu = () => E.NONE;
  const bookPlays = () => E.BOOKS[S.book];
  // How each play has gone this game: { id: { w, l } }
  function results() {
    const r = {};
    for (const e of S.log) {
      if (e.ok === null || !playById(e.id)) continue;
      const t = r[e.id] || (r[e.id] = { w: 0, l: 0 });
      if (e.ok) t.w++; else t.l++;
    }
    return r;
  }
  const tallyText = (t) => (t && t.w + t.l ? `Worked ${t.w} of ${t.w + t.l}` : '');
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
      S.book = id;
      if (S.filter && S.filter !== '*worked' && !receiverNames().includes(S.filter)) S.filter = null;
      save(); renderHome();
    });

    pickButtons($('sits'), C.situations.map((s) => ({ id: s.id, html: `${esc(s.label)}${s.sub ? `<small>${esc(s.sub)}</small>` : ''}` })),
      S.situation, (id) => { S.situation = id; save(); renderHome(); });

    pickButtons($('dbl'), C.doubling.map((d) => ({ id: d, label: d[0].toUpperCase() + d.slice(1) })),
      S.doubling, (id) => { S.doubling = id; save(); renderHome(); });

    // Lucas tab: 5 in man with no spy, so no doubling choice; Core 8 belongs to the Alfonso book
    $('dblGroup').hidden = lucas();
    $('core').hidden = lucas();
    $('core').textContent = 'Core 8';
    $('core').setAttribute('aria-pressed', String(S.core));

    const R = results();
    const cards = E.suggest(S.situation, m, lucas() ? 'nobody' : S.doubling, S.core && !lucas(), S.recent, bookPlays(), R);
    const box = $('cards');
    box.innerHTML = '';
    if (!cards.length) box.innerHTML = `<p class="empty">No plays for this situation${lucas() ? ' yet' : '. Turn Core 8 off'}.</p>`;
    for (const c of cards) {
      const prepared = E.preparePlay(c.play, m, { situation: S.situation });
      const b = document.createElement('button');
      b.className = 'card';
      b.innerHTML = `<div class="mini">${E.renderPlaySVG(prepared, { mini: true })}</div>
        <div class="ct">${c.spread ? '<span class="tag">Spread it</span>' : ''}${R[c.play.id] ? `<span class="tag tally">${esc(tallyText(R[c.play.id]))}</span>` : ''}
        <span class="cn">${esc(c.play.name)}</span>
        <span class="cs">${esc(prepared.formation)} &middot; 1st look ${esc(c.look1)}</span></div>`;
      b.addEventListener('click', () => openPlay(c.play.id));
      box.appendChild(b);
    }

    const last = playById(S.recent[S.recent.length - 1]);
    $('undo').hidden = !last;
    const lastLog = S.log[S.log.length - 1];
    const mark = lastLog && lastLog.id === (last && last.id) ? (lastLog.ok ? ' ✓' : lastLog.ok === false ? ' ✕' : '') : '';
    $('kicker').textContent = last ? `Last call · ${last.name}${mark}` : 'Winter Bowl · 12/31';
    $('worked').disabled = !S.log.some((e) => e.ok === true);

    resetNewGame();
  }

  // ---- Show all ----
  function renderAll() {
    const sit = C.situations.find((s) => s.id === S.situation);
    $('allTitle').textContent = lucas() ? 'All plays · Lucas QB' : 'All plays';
    pickButtons($('filter'), [{ id: null, label: 'All' }].concat(receiverNames().map((n) => ({ id: n, label: n }))).concat([{ id: '*worked', label: "\u2713 What's worked" }]),
      S.filter, (id) => { S.filter = id; save(); renderAll(); });
    const list = $('allList');
    list.innerHTML = '';
    const R = results();
    const group = (title, plays, note) => {
      const h = document.createElement('h2'); h.textContent = title; list.appendChild(h);
      if (!plays.length) { const p = document.createElement('p'); p.className = 'empty'; p.textContent = 'None'; list.appendChild(p); }
      for (const p of plays) {
        const b = document.createElement('button');
        const t = tallyText(R[p.id]);
        b.innerHTML = `${esc(p.name)}<small>${t ? `${esc(t)} · ` : ''}${p.situations.map((id) => C.situations.find((s) => s.id === id).label).join(', ')}${p.core ? ' · Core 8' : ''}</small>`;
        b.addEventListener('click', () => openPlay(p.id));
        list.appendChild(b);
      }
    };
    if (S.filter === '*worked') {
      // What's worked today: jump back to a play that worked. The list is this game's self-scout.
      $('allTitle').textContent = "What's worked today";
      const mine = bookPlays().filter((p) => R[p.id]);
      const marked = S.log.filter((e) => e.ok !== null).length;
      const sum = document.createElement('p'); sum.className = 'summary';
      sum.textContent = `${S.log.length} calls this game · ${S.log.filter((e) => e.ok).length} worked · ${marked} marked`;
      list.appendChild(sum);
      // Copy results: the QB pastes this after the game so the simulator can be tuned from real calls
      const copy = document.createElement('button');
      copy.className = 'blk copyres';
      copy.textContent = 'Copy results';
      copy.addEventListener('click', () => copyResults(copy));
      list.appendChild(copy);
      const by = (a, b) => R[b.id].w - R[a.id].w || R[a.id].l - R[b.id].l;
      group('Worked', mine.filter((p) => R[p.id].w > 0).sort(by));
      group("Didn't work", mine.filter((p) => R[p.id].w === 0).sort((a, b) => R[b.id].l - R[a.id].l));
      return;
    }
    const res = E.showAll(S.situation, mu(), S.core && !lucas(), S.recent, S.filter, bookPlays());
    group(sit.label, res.situation);
    group('Other plays', res.other);
  }

  function resultsText() {
    const sitLabel = (id) => (C.situations.find((s) => s.id === id) || { label: '?' }).label;
    const lines = S.log.map((e, i) => {
      const p = playById(e.id);
      const book = p ? C.books[E.bookOf(p)].label : '?';
      const how = e.ok === true ? 'worked' : e.ok === false ? "didn't work" : 'not marked';
      return `${i + 1}. ${p ? p.name : e.id} (${e.id}) · ${book} · ${sitLabel(e.sit)} · ${how}`;
    });
    return ['Winter Bowl play results', `${S.log.length} calls · ${S.log.filter((e) => e.ok).length} worked`].concat(lines).join('\n');
  }
  async function copyResults(btn) {
    const text = resultsText();
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch (e) { /* fall back below */ }
    if (!ok) {
      const ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      ta.remove();
    }
    btn.textContent = ok ? 'Copied' : 'Copy blocked on this phone';
    setTimeout(() => { btn.textContent = 'Copy results'; }, 2500);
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
  $('showAll').addEventListener('click', () => { if (S.filter === '*worked') S.filter = null; show('all'); });
  $('worked').addEventListener('click', () => { S.filter = '*worked'; show('all'); });
  $('allBack').addEventListener('click', () => show('home'));
  $('back').addEventListener('click', () => show('home'));
  $('flip').addEventListener('click', () => { S.flipped = !S.flipped; save(); renderHuddle(); });
  // One tap after the snap records the call and the result
  const record = (ok) => {
    S.recent = S.recent.concat(S.playId).slice(-12);
    S.log = S.log.concat({ id: S.playId, ok, sit: S.situation, flip: !!S.flipped }).slice(-300);
    show('home');
  };
  $('called').addEventListener('click', () => record(true));
  $('missed').addEventListener('click', () => record(false));
  $('undo').addEventListener('click', () => {
    S.recent = S.recent.slice(0, -1);
    S.log = S.log.slice(0, -1);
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
