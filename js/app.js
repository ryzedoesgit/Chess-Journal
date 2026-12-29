/* app.js: the screens, in the order you use them:
   Home (home.js), Games -> Analyse (one move at a time) -> Engine -> Document. Practice (practice.js) and Progress (progress.js) have their own files. */
const $ = (q, el = document) => el.querySelector(q);
const $$ = (q, el = document) => [...el.querySelectorAll(q)];
const main = $('#main');

/* ---------- things you might want to change ---------- */
let ME = Store.settings.username || whoAmI();       // your name. Every game with this player in it is analysed from their side. You type it on the first screen (welcome.js)
const MY_WHY = ['Attacking', 'Defending', 'Developing'];                                     // what a move was for
const MY_TAGS = ['Had a plan', 'Calculated it', 'Went on feel', 'Was not sure', 'Rushed or nervous'];      // how you decided. Pick as many as fit
const OPPOSITE = { 'Calculated it': 'Went on feel', 'Went on feel': 'Calculated it' };
const DANGERS = ['Capture', 'Check', 'Fork', 'Checkmate', 'Pin', 'Skewer', 'Promotion', 'Something else'];
const picked = t => (t || '').split(', ').filter(Boolean);      // several labels are kept in one line, like "Defending, Had a plan"
const OLD = { Rushed: 'Rushed or nervous', Nervous: 'Rushed or nervous', Overconfident: 'Rushed or nervous' };      // labels from before these three became one. Your old notes keep their own word
const labels = t => [...new Set(picked(t).map(x => OLD[x] || x))];
const saidNo = t => /^\W*(no|nope|nah|none|nothing|not really)\b/i.test(t || '');                 // your answer to "was your opponent threatening you?"
const THEIR_TAGS = ['Expected it', 'Surprised me', 'Did not see the threat'];
const GAMES_SHOWN = 3;                  // games in the list before the drop-down
const GAMES_STEP = 5, GAMES_MAX = 200; // the "How many games" buttons go up and down by this much
const SLIDE = 750;                     // how long a piece takes to move, in thousandths of a second
const PAUSE = 700;                     // the wait between your opponent's move and yours

const ICON = {
  cross: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg>',
  again: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M19.5 12a7.5 7.5 0 1 1-2.4-5.5L20 9M20 4v5h-5"/></svg>',
  finish: '<svg class="ic flag" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 21V3.5"/><path class="cloth" d="M5 4h15v10H5z"/><path class="squares" d="M5 4h3.75v3.33H5zM12.5 4h3.75v3.33H12.5zM8.75 7.33h3.75v3.34H8.75zM16.25 7.33H20v3.34h-3.75zM5 10.67h3.75V14H5zM12.5 10.67h3.75V14H12.5z"/></svg>',
  dash: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/></svg>',
  lock: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
  next: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  back: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>',
  tick: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  down: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>',
  doc: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6"/></svg>',
  flip: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4v16M8 4L4 8M8 4l4 4M16 20V4M16 20l-4-4M16 20l4-4"/></svg>',
  bin: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9.5 7V4.5h5V7M6 7l1 12.5h10L18 7M10 11v5M14 11v5"/></svg>',
  out: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 5h5v5M19 5l-8 8M10 6H6a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-4"/></svg>',
  loud: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h4l5 4v-13l-5 4zM16.5 9a4.5 4.5 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11"/></svg>',
  mute: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h4l5 4v-13l-5 4zM17 9.5l5 5M22 9.5l-5 5"/></svg>',
};

// Used the site before it asked for a name? Then your name is the one that is in most of your games.
function whoAmI() {
  const count = {}; for (const g of Object.values(Store.games)) if (g.side) { const n = g[g.side === 'w' ? 'white' : 'black'].name; count[n] = (count[n] || 0) + 1; }
  const best = Object.entries(count).sort((a, b) => b[1] - a[1])[0]; if (best) Store.set('username', best[0]); return best ? best[0] : '';
}

let view = 'home', cur = null, message = null, job = null;
const byDate = (a, b) => (b.date || 0) - (a.date || 0);
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const allGames = () => Object.values(Store.games).sort(byDate);

/* ---------- movement: everything slides the way the menu marker does ---------- */
const GLIDE = 700, CURVE = 'cubic-bezier(.5,0,.15,1)';      // keep in step with --glide in style.css
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
// Slide a rounded marker behind whichever button is chosen. No target hides it.
function glideTo(marker, target, instantly) {
  if (!marker) return;
  if (!target) { marker.classList.remove('there'); return; }
  const box = marker.offsetParent; if (!box) return;
  const a = box.getBoundingClientRect(), b = target.getBoundingClientRect();
  if (instantly || !marker.classList.contains('there')) { marker.style.transition = 'opacity .3s'; requestAnimationFrame(() => requestAnimationFrame(() => { marker.style.transition = ''; })); }
  marker.classList.add('there');
  marker.style.width = b.width + 'px'; marker.style.height = b.height + 'px';
  marker.style.transform = `translate(${b.left - a.left - box.clientLeft + box.scrollLeft}px, ${b.top - a.top - box.clientTop + box.scrollTop}px)`;
}
// New content slides in from one side.
function slideIn(el, x, y = 0) {
  if (el && !calm()) el.animate([{ opacity: 0, transform: `translate(${x}px, ${y}px)` }, { opacity: 1, transform: 'none' }], { duration: GLIDE, easing: CURVE });
}
// Change what is inside a box, and let its height follow smoothly instead of jumping.
function glideHeight(el, change) {
  const from = el.getBoundingClientRect().height;
  el.getAnimations().filter(a => a.id === 'height').forEach(a => a.cancel());
  change();
  const to = el.getBoundingClientRect().height;
  if (calm() || Math.abs(from - to) < 2) return;
  el.animate([{ height: from + 'px', overflow: 'clip' }, { height: to + 'px', overflow: 'clip' }], { duration: GLIDE, easing: CURVE, id: 'height' });
}
function placeMarkers() {                                // after a resize, or once the fonts have loaded
  slideMarker(true); paintMode(true);
  glideTo($('#trail-marker'), $('#trail .on'), true); glideTo($('#tag-marker'), $('.tags [aria-pressed=true]'), true); glideTo($('#seg-marker'), $('#list-seg [aria-selected=true]'), true); glideTo($('#add-marker'), $('#add-seg [aria-selected=true]'), true); glideTo($('#view-marker'), $('#view-seg [aria-selected=true]'), true);
}
const piece = (name, cls = '') => `<img class="${cls}" src="chess_pieces/white-${name}.png" alt="">`;

let toastTimer = null;
function toast(text) {
  const t = $('#toast'); t.textContent = text; t.classList.remove('show'); void t.offsetWidth; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 3500);
}
function refuse(text) {
  const t = $('#toast');
  if (!(t.classList.contains('show') && t.textContent === text)) Sound.play('locked');   // say it once, not on every click
  toast(text); if ($('#answer')) $('#answer').focus({ preventScroll: true });
}

/* ---------- how far you have got in a game ---------- */
const moverAt = (g, ply) => (ply % 2 === 1) === !(g.startFen && g.startFen.split(' ')[1] === 'b') ? 'w' : 'b';
const isMine = (g, ply) => !g.side || moverAt(g, ply) === g.side;
// Words or a label. A tick, a cross or a kind of threat on its own is extra, so it does not unlock the next move. What you typed about a threat in older games still counts.
const written = (g, ply) => { const n = g.notes[ply]; return !!(n && ((n.t || '').trim() || n.tag || picked(n.threat).some(x => !/^(Yes|No)$/.test(x) && !DANGERS.includes(x)))); };
// Which of my moves need an answer: all of them, or only the key moments.
const asked = (g, p) => g.key && g.keyPlies ? g.keyPlies.includes(p) : isMine(g, p);
function progress(g) {
  let done = 0, total = 0, next = 0;       // next = the first of my moves still waiting for an answer
  for (let p = 1; p <= g.moves.length; p++) if (asked(g, p)) { total++; if (written(g, p)) done++; else if (!next) next = p; }
  return { done, total, next, complete: done === total };
}
// The rule: a move opens only once every one before it that needs an answer has one.
const isOpen = (g, ply) => { const { next } = progress(g); return !next || ply <= next || written(g, ply); };
const furthest = g => progress(g).next || g.moves.length;

/* ---------- saving ---------- */
let saveTimer = null;
function saveSoon(g) {
  $('#saved').textContent = 'Saving…'; clearTimeout(saveTimer);
  saveTimer = setTimeout(() => saveNow(g), 300); saveSoon.pending = g;
}
function saveNow(g = saveSoon.pending) {
  if (!g) return;
  clearTimeout(saveTimer); saveSoon.pending = null;
  try { Store.save(g); $('#saved').textContent = 'Saved'; $('#saved').className = ''; }
  catch { $('#saved').textContent = 'Not saved: browser storage is full. Back up, then delete some games.'; $('#saved').className = 'bad'; }
}
addEventListener('pagehide', () => saveNow());
function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/* ---------- moving between screens ---------- */
function openGame(id) {
  const g = Store.games[id]; if (!g) return false;
  if (cur && cur.g === g) return true;
  clearTimeout(walk.timer);
  cur = { g, at: null, ply: 0, flip: g.side === 'b', engine: false, mine: true, ...Chess.replay(g.moves, g.startFen || undefined) };
  Store.set('lastGame', g.id);
  return true;
}
// If a page ever fails, say so and leave a way out. Your notes are not touched.
function brokenPage(v) {
  const g = ['analyse', 'review', 'report'].includes(v) && cur && cur.g; cur = null; drill = null;
  main.innerHTML = `<section class="card oops"><h2>This page didn’t open</h2><p class="soft">${g ? `Something in the game ${esc(versus(g))} can’t be read. Your other games are fine.` : 'Something went wrong here. Your notes are still saved.'}</p><div class="row"><button class="primary" id="oops-copy">Download a backup of my notes</button><button id="oops-games">${v === 'games' ? 'Try again' : 'Go to Games'}</button></div></section>`;
  $('#oops-copy').onclick = () => download(`chess-journal-backup-${new Date().toLocaleDateString('sv')}.json`, Store.exportAll(), 'application/json');
  $('#oops-games').onclick = () => v === 'games' ? location.reload() : go('games');
}
function go(v, id) {
  saveNow(); clearTimeout(walk.timer); clearTimeout(stepTo.timer); Threats.stop(); Peek.hide(); Spot.leave();
  if (!ME) v = 'welcome';
  if (v !== 'games' && v !== 'home' && v !== 'welcome' && !allGames().length) { refuse('Import a game first. That unlocks everything else.'); v = 'games'; }
  let bad = false; try { if (['analyse', 'review', 'report'].includes(v)) openGame(id || (cur && cur.g.id) || Store.settings.lastGame) || openGame(allGames()[0].id); } catch (e) { console.error(e); bad = true; }
  const ORDER = ['welcome', 'home', 'games', 'analyse', 'review', 'report', 'practice', 'thoughts'], moved = ORDER.indexOf(v) - ORDER.indexOf(view);
  if (v === 'games' && moved) gameList.open = false;
  view = v;
  if (bad) brokenPage(v); else try { ({ welcome: showWelcome, home: showHome, games: showGames, analyse: showAnalyse, review: showReview, report: showReport, practice: showPractice, thoughts: showProgress })[v](); } catch (e) { console.error(e); brokenPage(v); }
  paintTop(); scrollTo(0, 0);
  if (moved) slideIn(main, moved > 0 ? 70 : -70);
}
$$('.top nav button').forEach(b => b.onclick = () => { if (allGames().length) Sound.play('switch'); go(b.dataset.view); });

// Shows the blue ring only while you use the keyboard (style.css). Shift and a click must not mark text either.
addEventListener('keydown', e => { if (e.key === 'Tab') document.documentElement.toggleAttribute('data-keys', true); }, true);
addEventListener('pointerdown', () => document.documentElement.removeAttribute('data-keys'), true);
addEventListener('mousedown', e => { if (e.shiftKey && !e.target.closest('textarea,input,select,a') && e.target.closest('button,.btn,label,[role=button],[tabindex],#board')) e.preventDefault(); });
$('#home').onclick = () => { Sound.play('switch'); go('home'); };

// Compile document: the game you are on. From other pages, it falls back to your newest document.
$('#compile').innerHTML = ICON.doc + '<span>Compile</span>';
$('#compile').onclick = () => {
  const g = cur ? cur.g : Store.games[Store.settings.lastGame], mine = g && Store.hasWriting(g) ? g : view === 'analyse' ? null : documents()[0];
  if (!mine) return refuse(allGames().length ? 'Write at least one thought first. Then there is something to compile.' : 'Import a game first. That unlocks everything else.');
  go('report', mine.id);
};

// Light and dark. The colours themselves are at the top of style.css.
const mode = () => document.documentElement.dataset.mode;
function paintMode(instantly) {
  $$('[data-mode-to]').forEach(b => b.setAttribute('aria-pressed', b.dataset.modeTo === mode()));
  glideTo($('#mode-marker'), $('.modes [aria-pressed=true]'), instantly);
}
$$('[data-mode-to]').forEach(b => b.onclick = () => {
  if (b.dataset.modeTo === mode()) return;
  const root = document.documentElement;
  root.classList.add('changing'); setTimeout(() => root.classList.remove('changing'), 600);      // everything fades across together
  root.dataset.mode = b.dataset.modeTo; Store.set('mode', mode()); Sound.play('switch'); paintMode(); if (view === 'report') showReport.fit();
});

function paintTop() {
  const locked = !allGames().length, due = locked ? 0 : Learn.today().length;
  $$('.top nav button').forEach(b => {
    b.toggleAttribute('data-on', b.dataset.view === (view === 'review' ? 'analyse' : view));      // the review is part of Analyse
    b.disabled = b.dataset.view === view;            // you are already here, so the button rests
    const shut = locked && b.dataset.view !== 'games';
    b.classList.toggle('locked', shut); b.setAttribute('aria-disabled', shut);
    b.innerHTML = { games: 'Games', analyse: 'Analyse', practice: 'Practice' + (due ? `<span class="badge" aria-label="${due} to do">${due}</span>` : ''), thoughts: 'Progress' }[b.dataset.view] + (shut ? ICON.lock : '');
  });
  document.body.dataset.screen = view === 'review' ? 'analyse' : view;                   // style.css lays the Analyse page out to fit the window
  $('#compile').disabled = view === 'report'; $('#compile').setAttribute('aria-disabled', !allGames().some(Store.hasWriting));
  slideMarker(); paintMode();
  $('#home').disabled = view === 'home' || view === 'welcome';               // on the home page the name is only a title
  paintSound();
 
}
function paintSound() {
  $('#sound').innerHTML = Sound.on() ? ICON.loud : ICON.mute;
  $('#sound').setAttribute('aria-label', Sound.on() ? 'Turn sounds off' : 'Turn sounds on');
  const v = Sound.on() ? Sound.volume() : 0; $('#volume').value = v;
}
$('#sound').onclick = () => { Sound.set(!Sound.on()); Sound.play('answer'); paintSound(); };
$('#volume').oninput = e => { Sound.setVolume(+e.target.value); paintSound(); };
$('#volume').onchange = () => Sound.play('move');        // let go of the slider to hear how loud it is

// The rounded marker behind the menu glides to whichever button you are on.
const slideMarker = instantly => glideTo($('#marker'), $('.top nav button[data-on]'), instantly);
document.fonts.ready.then(placeMarkers);
addEventListener('resize', placeMarkers);

/* ---------- 1. Games ---------- */
function showGames() {
  const games = allGames(), first = !games.length;
  const count = Store.settings.howMany || GAMES_STEP;
  const last = Store.games[Store.settings.lastGame], lp = last && progress(last);
  const up = last && !lp.complete ? last : games.find(g => !progress(g).complete), upP = up && progress(up);
  main.innerHTML = `<div class="games ${first ? 'first' : ''}">
    ${first ? '<div class="hello"><h2>Welcome</h2><p>Bring in a game to get started.</p></div>' : ''}
    <div class="col-main">
      ${up ? `<section class="card lead next-up"><p class="eyebrow">${upP.done ? 'Carry on' : 'Up next'}</p><h3>${esc(versus(up))}</h3>
        <p class="soft">${Report.outcome(up)} · ${upP.done} of ${plural(upP.total, up.key ? 'key moment' : 'move')} written about</p><div class="line"><i style="width:${upP.done / upP.total * 100}%"></i></div>
        <button class="round" data-open="${esc(up.id)}" aria-label="Open this game">${ICON.next}</button></section>` : ''}
      ${first ? '' : `<section class="card"><header class="split"><p class="eyebrow">Your ${plural(games.length, 'game')}</p><div class="seg" id="list-seg" role="tablist"><span id="seg-marker" class="glider" aria-hidden="true"></span>
        <button role="tab" data-list="todo"></button><button role="tab" data-list="done"></button></div></header><div id="list"></div></section>${lossesHtml()}`}
    </div>
    <div class="col-side">
      <section class="card add ${first ? 'lead' : ''}"><header class="split"><h3>Add games</h3><div class="seg" id="add-seg" role="tablist"><span id="add-marker" class="glider" aria-hidden="true"></span>${[['user', 'Latest'], ['link', 'Link'], ['pgn', 'PGN']].map(([k, name]) => `<button role="tab" data-add="${k}">${name}</button>`).join('')}</div></header>
        <div id="add-forms">
        <form id="f-user"><div class="stepper" role="group" aria-label="How many games"><span>How many games</span><button type="button" data-by="-1" aria-label="Fewer">−</button><input id="count" type="number" inputmode="numeric" min="1" max="${GAMES_MAX}" value="${count}" aria-label="How many games"><button type="button" data-by="1" aria-label="More">+</button></div>
          <button class="primary" value="new">Import from Lichess</button>${first ? '' : '<button class="plain" value="old">Get older ones instead</button>'}</form>
        <form id="f-link"><input id="link" placeholder="Any Lichess game link" aria-label="Lichess game link" autocomplete="off" spellcheck="false" required><button class="primary">Add game</button></form>
        <form id="f-pgn"><textarea id="pgn" rows="4" placeholder="1. e4 e5 2. Nf3 …" aria-label="PGN" spellcheck="false" required></textarea><button class="primary">Add game</button></form></div>
        <p id="msg" role="status" class="${message && message.bad ? 'bad' : ''}">${message ? esc(message.ok || message.bad) : ''}</p></section>
      <section class="card safe" id="backup-card" hidden></section>
      ${first ? '' : worthHtml(up)}
    </div></div>`;
  message = null;

  const say = (t, bad) => { $('#msg').textContent = t; $('#msg').className = bad ? 'bad' : ''; };
  const run = async (form, busy, work) => {
    const buttons = $$('button', form); buttons.forEach(b => b.disabled = true); say(busy);
    try { message = { ok: await work() }; if (view === 'games') { showGames(); paintTop(); } }
    catch (e) {
      const text = e.name === 'QuotaExceededError' ? 'Your browser’s storage is full. Back up, then delete some games.' : e.message;
      Sound.play('locked');
      if (view === 'games') { say(text, true); buttons.forEach(b => b.disabled = false); } else message = { bad: text };
    }
  };
  const added = (list, skipped = 0, older = false, mine = false) => {     // older ones go to the bottom of your lists, new ones to the top
    const now = Date.now(), n = list.map(g => Store.add(older ? g : { ...g, addedAt: now })).filter(Boolean).length;
    if (n) Sound.play('added');
    const had = list.length - n, one = list[0];               // say which ones you already had, so it is clear nothing went wrong
    return (n ? `Added ${plural(n, 'game')}.${had ? ` You already had the other ${had === 1 ? 'one' : had}.` : ''}`
      : !list.length ? (older ? 'Lichess has no older games of yours.' : 'No games found.')
      : mine ? `Nothing new. Your ${list.length === 1 ? 'newest game' : `${list.length} newest games`} on Lichess ${list.length === 1 ? 'is' : 'are'} already here. To add a game someone else played, use Link.`
      : list.length === 1 ? `You already have this one: ${one.white.name} vs ${one.black.name}${one.date ? `, ${Report.dateText(one.date)}` : ''}. For another game, copy its own link.` : `You already have all ${list.length} of those.`)
      + (skipped ? ` Left out ${plural(skipped, 'game')} that ${skipped === 1 ? 'was a variant or had' : 'were variants or had'} no moves.` : '');
  };
  const showForm = instantly => {                         // one box, three ways to add a game
    $$('[data-add]').forEach(b => b.setAttribute('aria-selected', b.dataset.add === addWay)); glideTo($('#add-marker'), $('#add-seg [aria-selected=true]'), instantly);
    $$('#add-forms form').forEach(f => f.hidden = f.id !== 'f-' + addWay);
  };
  $$('[data-add]').forEach(b => b.onclick = () => {
    if (b.dataset.add === addWay) return; Sound.play('switch'); addWay = b.dataset.add; say(''); glideHeight($('#add-forms'), showForm); const field = $('#link, #pgn', $('#f-' + addWay)); if (field) field.focus({ preventScroll: true });
  });
  showForm(true);
  const box = $('#count'), howMany = () => Math.max(1, Math.min(GAMES_MAX, Math.round(+box.value) || GAMES_STEP));
  box.onchange = () => { box.value = howMany(); Store.set('howMany', howMany()); };
  box.onfocus = () => box.select();
  $$('[data-by]').forEach(b => b.onclick = () => {          // from 7, + goes to 10 and − goes to 5
    const was = howMany(), up = b.dataset.by > 0;
    const n = Math.max(Math.min(was, GAMES_STEP), Math.min(GAMES_MAX, up ? (Math.floor(was / GAMES_STEP) + 1) * GAMES_STEP : (Math.ceil(was / GAMES_STEP) - 1) * GAMES_STEP));
    if (n === was) return;
    Sound.play('tap'); box.value = n; Store.set('howMany', n);
  });
  $('#f-user').onsubmit = e => {
    e.preventDefault(); box.value = howMany(); Store.set('howMany', howMany());
    const max = howMany(), old = e.submitter && e.submitter.value === 'old';
    run(e.target, 'Asking Lichess…', async () => {
      const dates = games.filter(g => g.source === 'Lichess' && Lichess.sideOf(g, ME)).map(g => g.date);
      const r = await Lichess.userGames(ME, { max, until: old && dates.length ? Math.min(...dates) - 1 : undefined });
      return added(r.games, r.skipped, old, !old);
    });
  };
  $('#f-link').onsubmit = e => { e.preventDefault(); run(e.target, 'Asking Lichess…', async () => added([await Lichess.oneGame($('#link').value, ME)])); };
  $('#f-pgn').onsubmit = e => { e.preventDefault(); run(e.target, 'Reading…', async () => { const r = Lichess.fromPgn($('#pgn').value, ME); return added(r) + (r.left ? ` Left out ${plural(r.left, 'game')} that could not be read.` : ''); }); };
  paintBackup();
  $$('.next-up [data-open], .worth [data-open]').forEach(b => b.onclick = () => { Sound.play('tap'); go('analyse', b.dataset.open); });
  if (!first) {
    $$('[data-list]').forEach(b => b.onclick = () => { if (b.dataset.list === gameList.tab) return; Sound.play('switch'); gameList.tab = b.dataset.list; gameList.open = false; gameList(); slideIn($('#list'), gameList.tab === 'done' ? 50 : -50); });
    gameList(true); wireLosses();
  }
}
let addWay = 'user';                                     // which way of adding a game is showing
// One waiting game that is worth your time, and why. Under it, the openings to learn (openings.js).
function worthHtml(except) {
  const x = Learn.worth(except), openings = Openings.rows();
  if (!x) return openings && `<section class="card worth">${openings}</section>`;
  return `<section class="card worth"><p class="eyebrow">Worth analysing next</p><h3>${esc(versus(x.g))}</h3><p class="soft">${x.mate ? 'Checkmated' : 'Lost'} in ${plural(x.moves, 'move')}${x.common ? ', in the opening you meet most' : ''}. ${x.moves <= 25 ? 'Short losses are the quickest to learn from.' : 'You have not looked at this one yet.'}</p><button data-open="${esc(x.g.id)}">Start analysis</button>${openings}</section>`;
}
function lossesHtml() {
  const { total, rows } = Learn.endings(); if (total < 3) return '';
  const most = rows[0];
  return `<section class="card losses"><div><p class="eyebrow">How your losses ended</p><h3>${most.n} of ${total} ${most.title}</h3><p class="soft">${most.tip}</p><p class="soft small">Click a slice to see those games.</p></div>
    ${Charts.pie(rows, { unit: 'losses', live: true })}</section>`;
}
// Click a slice, and the same box lists those games.
function wireLosses() {
  const box = $('.losses'); if (!box) return; const { rows } = Learn.endings(), chart = box.innerHTML, high = box.offsetHeight;
  $$('[data-slice]', box).forEach(b => { const open = () => { Sound.play('tap'); show(rows[+b.dataset.slice]); }; b.onclick = open; b.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } }; });
  function show(r) {
    box.classList.add('listing'); box.style.height = high + 'px';
    box.innerHTML = `<header class="split"><div><h3>${r.name}</h3><p class="soft">${plural(r.n, 'loss', 'losses')} · ${r.tip}</p></div><button id="loss-back">${ICON.back}Back</button></header>
      <ul class="behind">${r.at.map((g, i) => { const p = progress(g); return `<li><button data-loss="${i}"><b>${esc(versus(g).replace('Opponent: ', ''))}</b><span class="soft">${[g.side === 'w' ? 'White' : 'Black', Report.dateText(g.date), g.opening && `<span class="opening">${esc(g.opening)}</span>`].filter(Boolean).join(' · ')}</span><small>${p.complete ? 'Analysed' : p.done ? `${p.done} of ${p.total} written` : 'To analyse'}</small>${ICON.next}</button></li>`; }).join('')}</ul>`;
    slideIn($('.behind', box), 40);
    $$('[data-loss]', box).forEach(b => { const g = r.at[+b.dataset.loss]; Peek.on(b, Peek.end(g)); b.onclick = () => { Sound.play('tap'); go('analyse', g.id); }; });
    $('#loss-back').onclick = () => { Sound.play('tap'); box.classList.remove('listing'); box.style.height = ''; box.innerHTML = chart; wireLosses(); slideIn($('.pie', box), -40); };
  }
}
// Two lists: games still waiting for you, and games where every one of your moves has an answer.
function gameList(instantly) {
  const games = allGames().sort(newest), lists = { todo: games.filter(g => !progress(g).complete), done: games.filter(g => progress(g).complete) };
  const tab = gameList.tab || (lists.todo.length ? 'todo' : 'done'), shown = lists[tab], more = shown.length - GAMES_SHOWN;
  $$('[data-list]').forEach(b => { b.innerHTML = `${{ todo: 'To analyse', done: 'Analysed' }[b.dataset.list]} <span>${lists[b.dataset.list].length}</span>`; b.setAttribute('aria-selected', b.dataset.list === tab); });
  glideTo($('#seg-marker'), $('#list-seg [aria-selected=true]'), instantly);
  $('#list').innerHTML = shown.length ? `<ul class="list">${shown.slice(0, gameList.open ? undefined : GAMES_SHOWN).map(gameRow).join('')}</ul>${more > 0 ? `<button class="drop" id="drop" aria-expanded="${!!gameList.open}">${gameList.open ? 'Show fewer' : `Show ${plural(more, 'more game')}`}${ICON.down}</button>` : ''}`
    : `<p class="soft none">${tab === 'todo' ? 'Nothing waiting. Import another game when you are ready.' : 'No finished games yet. A game moves here once every one of your moves has an answer.'}</p>`;
  if ($('#drop')) $('#drop').onclick = () => {
    Sound.play('tap'); gameList.open = !gameList.open; glideHeight($('#list'), () => gameList(true)); $('#drop').focus({ preventScroll: true });
    if (gameList.open) $$('#list li').slice(GAMES_SHOWN).forEach(li => slideIn(li, 0, -14));
  };
  $$('#list [data-open]').forEach(b => b.onclick = () => { Sound.play('tap'); go('analyse', b.dataset.open); });
  $$('[data-del]').forEach(b => b.onclick = () => {
    const g = Store.games[b.dataset.del], n = Store.noteCount(g);
    if (Store.hasWriting(g) && !confirm(`Delete this game and ${n ? 'your ' + plural(n, 'note') : 'what you wrote'} on it?`)) return;
    if (cur && cur.g.id === g.id) { cur = null; saveSoon.pending = null; }
    if (job && job.id === g.id) job.stop = true;
    Sound.play('tap'); Store.remove(g.id); showGames(); paintTop(); offerUndo(g);
  });
}
// A deleted game can come back for a few seconds, notes and all.
const UNDO = 8000; let undoTimer = null;
function offerUndo(g) {
  const u = $('#undo'), hide = () => { clearTimeout(undoTimer); u.hidden = true; };
  u.innerHTML = `<span>Deleted the game against ${esc(versus(g).replace('Opponent: ', ''))}</span><button>Undo</button>`; u.hidden = false; slideIn(u, 0, 30);
  $('button', u).onclick = () => {
    try { Store.save(g); } catch { return refuse('Your browser’s storage is full, so the game can’t come back yet. Delete another game, then press Undo again.'); }
    hide(); Sound.play('added'); if (view === 'games') showGames(); else if (view === 'home') showHome(); else if (view === 'thoughts') showProgress(); else if (view === 'practice' && !drill && !Spot.on) showPractice(); paintTop();
  };
  clearTimeout(undoTimer); undoTimer = setTimeout(hide, UNDO);
}
const versus = g => g.side ? 'Opponent: ' + g[g.side === 'w' ? 'black' : 'white'].name : `${g.white.name} vs ${g.black.name}`;
function gameRow(g) {
  const p = progress(g), o = g.side ? Report.outcome(g) : 'Other';
  return `<li><button class="open" data-open="${esc(g.id)}"><span class="result ${o}">${o}</span><span class="who"><b>${esc(versus(g))}</b>
    <span class="soft">${[g.side && (g.side === 'w' ? 'White' : 'Black'), Report.dateText(g.date), paceText(g)].filter(Boolean).map(esc).concat(g.opening ? `<span class="opening">${esc(g.opening)}</span>` : []).join(' · ')}</span></span>
    <span class="count ${p.complete ? 'full' : ''}">${p.complete ? ICON.tick : p.done ? `${p.done}/${p.total}` : ''}</span></button><button class="plain del" data-del="${esc(g.id)}" aria-label="Delete the game ${esc(versus(g))}" title="Delete">${ICON.bin}</button></li>`;
}

/* ---------- backups ---------- */
const TELL_EVERY = 3 * 60000; let toldAt = 0;             // the "Backed up" note shows at most once every 3 minutes
function tellBackup() {
  if (Date.now() - toldAt < TELL_EVERY) return; toldAt = Date.now();
  const p = $('#synced'); p.innerHTML = `${ICON.tick}<span>Backed up<small>${new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</small></span>`; p.classList.remove('show'); void p.offsetWidth; p.classList.add('show');
}
const clockTime = t => { const d = new Date(t), today = d.toDateString() === new Date().toDateString(); return (today ? 'today' : 'on ' + Report.dateText(t)) + ' at ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); };
function paintBackup(justSaved) {
  Folder.refresh(); if (view === 'report' && showReport.keep && !justSaved) showReport.keep();
  const s = Backup.state, alert = $('#backup-alert'), card = $('#backup-card');
  if (s === 'on' && Keep.asking()) $('#safe-card').remove();      // a folder was chosen somewhere else
  const FIX = { paused: ['Backups are paused', 'Allow backups again'], lost: ['The backup folder can’t be found', 'Choose the folder again'], error: ['The last backup didn’t work', 'Try again'] }[s];
  if (justSaved) tellBackup(); else if (FIX) $('#synced').classList.remove('show');
  alert.hidden = !FIX; if (FIX) { alert.textContent = `${FIX[0]}. ${FIX[1]}`; alert.onclick = fixBackup; }
  // The Games page only asks for a folder. Once there is one, everything about backups is inside the folder at the top right.
  if (!card) return;
  card.hidden = !['off', 'unsupported'].includes(s); if (card.hidden) return;
  card.innerHTML = `<p class="eyebrow">Keep your notes safe</p>${s === 'off' ? '<h3>Back up automatically</h3><p class="soft">Choose a folder once, and every change is copied there by itself.</p><button class="primary" id="backup-on">Choose a folder</button>'
    : '<p class="soft">Notes live in this browser only. Automatic backup needs Chrome or Edge, so save a backup file now and then.</p>'}${backupButtons()}`;
  if ($('#backup-on')) $('#backup-on').onclick = connectBackup;
  wireBackup(card);
}
const backupButtons = () => `<div class="row"><button data-bk="copy" ${allGames().length ? '' : 'disabled'}>Download a backup</button><label class="btn">Restore<input type="file" data-bk="restore" accept=".json"></label>${['off', 'unsupported'].includes(Backup.state) ? '' : '<button class="plain" data-bk="off">Stop using this folder</button>'}</div>`;
function wireBackup(box) {
  if ($('[data-bk=off]', box)) $('[data-bk=off]', box).onclick = () => { if (confirm('Stop using this folder?\n\nYour notes stay in this browser, and the files already in the folder stay there. Nothing new is copied to it, so your notes are only in this browser until you choose another folder.')) Backup.turnOff(); };
  $('[data-bk=copy]', box).onclick = () => { saveNow(); Sound.play('answer'); download(`chess-journal-backup-${new Date().toLocaleDateString('sv')}.json`, Store.exportAll(), 'application/json'); };
  $('[data-bk=restore]', box).onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const text = await f.text(), other = Store.changedSince(text);
      const mine = other && !confirm(`In ${plural(other, 'game')} your words here are different from the ones in this backup.\n\nOK: use the words from the backup.\nCancel: keep the words you have now, and only bring back what is missing.`);
      const { n, kept, left } = Store.importAll(text, mine), lost = left ? ` ${plural(left, 'game')} in the file ${left === 1 ? 'was' : 'were'} damaged and could not be read.` : '';
      claimMyGames(); cur = null; Sound.play('added');
      message = { ok: !n && !kept ? 'Nothing was missing, so nothing changed.' : `Restored ${plural(n, 'game')}.${kept ? ` Kept ${plural(kept, 'game')} that already had more notes here.` : ''}` }; message.ok += lost;
    } catch (e) { Sound.play('locked'); message = { bad: e.name === 'QuotaExceededError' ? 'Your browser’s storage is full, so not every game could be restored. Delete some games, then try again.' : 'That file is not a Chess Journal backup.' }; }
    go('games');
  };
}
async function connectBackup() {
  saveNow();
  try {
    const r = await Backup.turnOn(n => confirm(`This folder already has a backup, with ${plural(n, 'game')} that ${n === 1 ? 'is' : 'are'} missing here or ${n === 1 ? 'has' : 'have'} more notes there.\n\nBring ${n === 1 ? 'it' : 'them'} back? If you choose Cancel, that backup is kept as a separate file.`));
    if (!r) return null;                                // closed the folder window without choosing
    Sound.play(Backup.state === 'on' ? 'added' : 'locked');
    if (r.back) { claimMyGames(); cur = null; message = { ok: `Brought back ${plural(r.back, 'game')} from your backup.` }; go('games'); }
    return r;
  } catch { refuse('That folder can’t be used. Try another one, such as one inside Documents.'); }
}
async function fixBackup() {
  if (Backup.state === 'lost') return connectBackup();
  if (Backup.state === 'error') await Backup.now(); else await Backup.resume().catch(() => {});
  Sound.play(Backup.state === 'on' ? 'added' : 'locked');
}

/* ---------- 2. Analyse: one move at a time ---------- */
// The order you go through a game: first impression, each move, takeaway, finished.
const route = () => ['summary', ...cur.g.moves.map((_, i) => i + 1).filter(p => cur.g.key ? asked(cur.g, p) : !cur.mine || isMine(cur.g, p)), 'done'];
const canVisit = at => at === 'summary' || (typeof at === 'number' ? isOpen(cur.g, at) : progress(cur.g).complete);
function resumeAt() { const { g } = cur, p = progress(g); return !Store.hasWriting(g) ? 'summary' : p.next || 'done'; }

function showAnalyse() {
  const { g } = cur;
  const seats = () => {
    const s = (c, extra) => { const p = g[c === 'w' ? 'white' : 'black']; return `<div class="seat"><span class="name"><b>${esc(p.name)}</b>${p.rating ? `<span class="rating">${p.rating}</span>` : ''}</span>${extra}<span class="end"><span class="clock" data-clock="${c}"></span></span></div>`; };
    $('#top-seat').innerHTML = s(cur.flip ? 'w' : 'b', '');
    $('#low-seat').innerHTML = s(cur.flip ? 'b' : 'w', `<div class="mid"><label class="pace" title="How fast the pieces move">Speed<input id="pace" class="slider" type="range" min="0.4" max="2.6" step="0.1" value="${pace()}" aria-label="How fast the pieces move"></label><span class="nav"><button data-look="-1" aria-label="Look one move back">${ICON.back}</button><button data-look="1" aria-label="Look one move on">${ICON.next}</button></span></div>`); $('#low-seat .end').insertAdjacentHTML('afterbegin', `<button id="flip" aria-label="Flip the board" title="Flip the board">${ICON.flip}</button>`);
    $$('[data-look]').forEach(b => b.onclick = () => look(+b.dataset.look));
    $('#flip').onclick = () => { Sound.play('tap'); cur.flip = !cur.flip; seats(); draw(); };
    const r = $('#pace'), fill = () => r.style.setProperty('--at', (r.value - r.min) / (r.max - r.min) * 100 + '%'); fill();
    r.oninput = () => { Store.set('boardSpeed', +r.value); fill(); };
  };
  main.innerHTML = `<div class="think">
      <section class="table"><header class="who-row"><h2>${esc(versus(g))}</h2><p>${[Report.result(g), Report.dateText(g.date)].filter(Boolean).map(esc).concat(g.opening ? `<span class="opening">${esc(g.opening)}</span>` : []).join(' · ')}</p></header>
        <div id="top-seat"></div><div class="boardrow"><div class="bar" hidden><i></i></div><div id="board"></div></div><div id="low-seat"></div></section>
      <section class="card lead writer"><div id="card"></div></section>
      <aside><section class="card trailbox"><p class="eyebrow" id="so-far"></p><div id="trail"><span id="trail-marker" class="glider" aria-hidden="true"></span><ol></ol></div>
          <footer><button id="key" aria-pressed="${!!g.key}"><i></i><span></span></button>${g.side ? `<label class="switch" id="mine-wrap"><input type="checkbox" id="mine" ${cur.mine ? 'checked' : ''}><i></i>Only my moves</label>`
            : '<label class="soft">I played <select id="side"><option value="">neither side</option><option value="w">White</option><option value="b">Black</option></select></label>'}</footer></section>
        <section class="card" id="engine-card"><header class="split"><p class="eyebrow">Engine</p><button id="engine"></button></header><div id="engine-out"></div></section></aside>
    </div>`;
  $('#engine').onclick = () => { Sound.play('tap'); toggleEngine(); };
  $('#key').onclick = toggleKey; paintKey();
  if ($('#mine')) $('#mine').onchange = e => {
    Sound.play('tap'); cur.mine = e.target.checked;
    let at = cur.at; while (cur.mine && typeof at === 'number' && !isMine(g, at)) at = at > 1 ? at - 1 : 'summary';
    visit(at);
  };
  if ($('#side')) $('#side').onchange = e => { g.side = e.target.value || null; cur.flip = g.side === 'b'; saveNow(g); cur.at = null; showAnalyse(); };
  seats(); paintEngine(); visit(cur.at ?? resumeAt(), { walkThere: false }); if (cur.at === 'summary' && !g.glanced && !Store.hasWriting(g) && g.moves.length > 9 && !calm()) glance();
}

/* ---------- key moments: 6 to 8 moves instead of all of them ---------- */
function paintKey() {
  const b = $('#key'); if (!b) return;
  const { g } = cur, busy = job && job.id === g.id && job.quiet;
  b.setAttribute('aria-pressed', !!g.key); b.disabled = !!busy;
  $('span', b).textContent = busy ? `Finding them… ${Math.round(job.done / job.total * 100)}%` : 'Key moments';
  if ($('#mine-wrap')) $('#mine-wrap').hidden = !!g.key;
}
async function toggleKey() {
  const { g } = cur;
  if (!g.side) return refuse('Say which side you played first, just above the list of moves.');
  if (!g.key && !g.ev) {
    try { Sound.play('tap'); if (!await evaluateGame(g, () => { if (cur && cur.g === g) paintKey(); }, true)) return; }
    catch (e) { paintKey(); return refuse(e.message); }
    if (!Store.games[g.id]) return;
  }
  if (!g.key && !(g.keyPlies && g.keyPlies.length)) g.keyPlies = Learn.keyMoments(g);
  if (!g.key && !g.keyPlies.length) { paintKey(); return refuse('This game is too short to pick key moments from.'); }
  g.key = !g.key; saveNow(g);
  if (view !== 'analyse' || cur.g !== g) return;
  Sound.play('switch'); paintKey();
  toast(g.key ? `${plural(g.keyPlies.length, 'key moment')}. Some are mistakes and some are good moves.` : 'Back to every move.');
  visit(route().includes(cur.at) && canVisit(cur.at) ? cur.at : resumeAt());
}

/* ---------- your game at a glance: a quick run through the moves before you write ----------
   It stops where you thought longest, so it needs no engine and gives nothing away. Without clock times it stops at your captures. */
const GLANCE = { STOPS: 5, HOLD: 1500, TOTAL: 12000 };
function longest(g) {
  const plus = +(String(g.clock).split('+')[1] || 0), mine = myPlies(g), took = mine.map(p => ({ p, s: p > 2 && g.clocks[p - 3] !== undefined && g.clocks[p - 1] !== undefined ? (g.clocks[p - 3] - g.clocks[p - 1]) / 100 + plus : 0 }));
  const slow = took.filter(x => x.s >= 8).sort((a, b) => b.s - a.s).slice(0, GLANCE.STOPS);
  return slow.length >= 2 ? slow : mine.filter(p => g.moves[p - 1].includes('x')).slice(0, GLANCE.STOPS).map(p => ({ p, s: 0 }));
}
function glance() {
  const c = cur, { g } = c, stops = new Map(longest(g).map(x => [x.p, x.s])), step = Math.max(90, Math.min(240, GLANCE.TOTAL / g.moves.length)); clearTimeout(walk.timer);
  const order = [...stops.keys()].sort((a, b) => a - b), timed = longest(g).some(x => x.s); c.glance = { stop: end }; c.ply = 0; draw(); glideHeight($('#card'), paintCard); $('#low-seat').inert = true;
  const alive = () => cur === c && c.glance && view === 'analyse';
  function next() {
    if (!alive()) return; if (c.ply >= g.moves.length) { walk.timer = setTimeout(end, 900); return; }
    const p = ++c.ply, held = stops.has(p); draw();
    Board.animate($('#board'), { before: c.positions[p - 1], after: c.positions[p], m: c.played[p], flip: c.flip, time: held ? 420 : step * .85, won: null });
    if (held) setTimeout(() => { if (alive()) Sound.forMove(g.moves[p - 1]); }, 340);
    if ($('#glance-bar')) $('#glance-bar').style.width = p / g.moves.length * 100 + '%';
    const dot = $(`[data-stop="${p}"]`); if (dot) dot.classList.add('on');
    const say = $('#glance-say'), words = held ? `${timed ? 'Long think' : 'Capture'} ${order.indexOf(p) + 1} of ${order.length}` : p === g.moves.length ? 'That was your game' : 'Going through the game now'; if (say && say.textContent !== words) { say.textContent = words; say.classList.toggle('held', held); }
    if ($('#glance-move')) $('#glance-move').textContent = `Move ${Math.ceil(p / 2)} of ${Math.ceil(g.moves.length / 2)}`;
    const now = $('#glance-now'); if (now && held) { now.innerHTML = `<b>${Report.number(c.positions, p)} <span class="san">${esc(g.moves[p - 1])}</span></b><span>${stops.get(p) ? `You thought for <em>${Math.round(stops.get(p))} seconds</em>` : 'A capture'}</span>`; now.classList.add('on'); } else if (now) now.classList.remove('on');
    walk.timer = setTimeout(next, held ? GLANCE.HOLD : step);
  }
  function end() { if (!alive()) return; clearTimeout(walk.timer); c.glance = null; g.glanced = true; saveNow(g); c.ply = g.moves.length; $('#low-seat').inert = false; draw(); glideHeight($('#card'), paintCard); slideIn($('#card .step'), 0, 30); }
  walk.timer = setTimeout(next, 900);
}
// Where the dots go on the line. Two long thinks close together still get a dot each.
function spread(plies, total, gap = 7) {
  const out = plies.sort((a, b) => a - b).map(p => [p, p / total * 100]);
  for (let i = 1; i < out.length; i++) out[i][1] = Math.max(out[i][1], out[i - 1][1] + gap);
  for (let i = out.length - 1, top = 97; i >= 0; i--, top = out[i + 1][1] - gap) out[i][1] = Math.min(out[i][1], top);
  return out;
}
function paintGlance(card) {
  const { g } = cur; card.innerHTML = `<section class="step glance"><p class="eyebrow">Before you start</p><h3 class="grand">Your game at a glance</h3><p class="soft">${longest(g).some(x => x.s) ? 'It stops where you thought the longest.' : 'It stops at your captures.'}</p><div id="glance-now"></div>
    <div class="run"><p><b id="glance-say" role="status">Going through the game now</b><span id="glance-move">Move 1 of ${Math.ceil(g.moves.length / 2)}</span></p><div class="track"><i id="glance-bar"></i>${spread(longest(g).map(x => x.p), g.moves.length).map(([p, at]) => `<u data-stop="${p}" style="left:${at}%"></u>`).join('')}</div></div><button id="skip">Skip${ICON.finish}</button></section>`;
  $('#skip').onclick = () => { if (!cur.glance) return; Sound.play('tap'); cur.glance.stop(); };
}

const placeOf = at => at === 'summary' ? 0 : typeof at === 'number' ? at : cur.g.moves.length;
function visit(at, { walkThere = true } = {}) {
  if (cur.glance) { cur.glance = null; cur.g.glanced = true; $('#low-seat').inert = false; }
  if (!canVisit(at)) return refuse('Finish the move you are on first. Each answer unlocks the next move.');
  const r = route(), way = r.indexOf(at) - r.indexOf(cur.at), first = !walkThere;
  cur.at = at;
  if (first) paintCard(); else { glideHeight($('#card'), paintCard); slideIn($('#card .step'), way >= 0 ? 50 : -50); }
  paintTrail(first); if (cur.engine) paintEngine();
  if (walkThere) walk(placeOf(at)); else { cur.ply = placeOf(at); draw(); }
}
// How fast the pieces move, from the slider under the board. 1 is normal.
const pace = () => Store.settings.boardSpeed || 1;
// Play the moves out on the board, so you see your opponent's reply before your own move.
function walk(ply) {
  clearTimeout(walk.timer);
  const gap = ply - cur.ply, one = () => { stepTo(cur.ply + 1); if (cur.ply < ply) walk.timer = setTimeout(one, (SLIDE + PAUSE) / pace()); };
  if (gap > 0 && gap <= 3) walk.timer = setTimeout(one, 450);
  else if (gap > 3) { cur.ply = ply - 2; draw(); walk.timer = setTimeout(one, 700); }        // a long jump: show just the last exchange
  else if (gap) { cur.ply = ply; draw(); }
}
// Move the board one step forwards or backwards, with the piece sliding and the sound landing with it.
function stepTo(ply) {
  const back = ply < cur.ply, n = back ? cur.ply : ply, { g, positions, played } = cur;
  cur.ply = ply; draw(); clearTimeout(stepTo.timer);
  Board.animate($('#board'), { before: positions[n - 1], after: positions[n], m: played[n], flip: cur.flip, time: SLIDE / pace(), back, won: g.side && g.winner ? g.side === g.winner : null });
  stepTo.timer = setTimeout(() => back ? Sound.play('move') : Sound.forMove(g.moves[n - 1]), SLIDE / pace() * .82);
}
// The arrows under the board only look around. They stop where your answers stop.
function look(d) {
  clearTimeout(walk.timer);
  const to = cur.ply + d;
  if (to < 0 || to > cur.g.moves.length) return;
  if (d > 0 && to > furthest(cur.g)) return refuse('That is as far as you have unlocked. Answer your current move to go on.');
  stepTo(to);
}

function paintCard() {
  const { g, at } = cur, p = progress(g), card = $('#card'); $('.think').classList.toggle('broad', at === 'takeaway');
  if (at === 'done') {
    const r = Review.possible(g) && Review.state(g), started = r && r.done && g.ev, n = r ? Math.min(r.total, REVIEW_MAX) : 0;
    card.innerHTML = `<section class="step finish"><p class="eyebrow">${piece('queen', 'gold')}All moves written</p><h3 class="grand">Your side of the story is done</h3>
      <div class="coach-big">${FACE}${!r ? '<p>It is ready to become a document.</p>' : r.complete && started ? `<p class="headline"><strong>${n}</strong>${n === 1 ? 'moment' : 'moments'} reviewed</p><p>The coach’s feedback is in your document.</p>`
        : started ? `<p class="headline"><strong>${r.done} of ${n}</strong>moments reviewed</p><p>Your place is saved.</p>` : `<p class="headline"><strong>${n}</strong>${n === 1 ? 'moment' : 'moments'} to review</p><p>Your biggest mistakes and a few good moves.</p>`}</div>
      <div class="ends">${r ? '<button class="primary" id="to-coach"></button>' : ''}<button class="${r ? '' : 'primary'}" id="fin-doc">${r && !r.complete ? 'Skip to the document' : 'Compile document'}</button>${g.takeaway ? '<button class="plain" id="fin-back">Change my takeaway</button>' : ''}</div></section>`;
    paintReviewButton(g);
    $('#fin-doc').onclick = () => { if (g.takeaway) go('report'); else { Sound.play('tap'); visit('takeaway'); } }; if ($('#fin-back')) $('#fin-back').onclick = () => { Sound.play('tap'); visit('takeaway'); };
    return;
  }
  if (at === 'summary' && cur.glance) return paintGlance(card);
  if (at === 'takeaway') {
    card.innerHTML = `<section class="step"><p class="eyebrow">Before your document</p>${Takeaway.html(g)}<footer><button class="round back" id="prev" aria-label="Back">${ICON.back}</button><button class="primary" id="next">Save and compile</button></footer></section>`;
    Takeaway.wire(g); $('#prev').onclick = () => { Sound.play('tap'); visit('done'); }; $('#next').onclick = () => { saveNow(g); go('report'); }; return;
  }
  const isMove = typeof at === 'number', mine = isMove && isMine(g, at), n = isMove ? { t: '', tag: '', threat: '', ...g.notes[at] } : null;
  const nth = isMove ? g.moves.slice(0, at).filter((_, i) => asked(g, i + 1)).length : 0, goal = at === 'summary' && g.side ? Learn.takeaways(g)[0] : null;
  const words = at === 'summary' ? ['Before you start', g.side ? 'How did this game feel?' : 'What stands out in this game?', 'A first impression, after seeing the match at a glance']
    : isMove && !g.side ? [`${cur.positions[at - 1].turn === 'w' ? 'White' : 'Black'}’s move · ${nth} of ${p.total}`, null, 'What did you make of this?']
    : mine ? [`${g.key ? 'Key moment' : 'Your move'} · ${nth} of ${p.total}`, null, 'What were you thinking here?'] : ['Opponent’s move · optional', null, 'What did you make of this?'];
  const chosen = () => labels(n.tag), tagButton = t => `<button data-tag="${esc(t)}" aria-pressed="${chosen().includes(t)}">${esc(t)}</button>`;
  const tags = !isMove || !g.side ? [] : mine ? MY_TAGS : THEIR_TAGS, value = isMove ? n.t : g[at] || '';
  card.innerHTML = `<section class="step ${at === 'summary' ? 'first' : ''}">${at === 'summary' ? `<button class="plain" id="again">${ICON.again}Watch again</button>` : ''}<p class="eyebrow">${words[0]}</p><h3 class="${isMove ? '' : 'grand'}">${isMove ? `${Report.number(cur.positions, at)} <span class="san">${esc(g.moves[at - 1])}</span>` : words[1]}</h3>
    ${goal ? `<div class="goal"><p class="soft">Your last takeaway was:</p><p class="mine-text">${esc(goal.takeaway)}</p><div class="row"><span>Did you manage it in this game?</span><button data-kept="1">Yes</button><button data-kept="">Not this time</button></div></div>` : ''}
    <textarea id="answer" rows="2" aria-label="${words[2]}" placeholder="${words[2]}">${esc(value)}</textarea>
    ${mine && isMove ? `<p class="ask-row">What was it for?</p><div class="tags">${MY_WHY.map(tagButton).join('')}</div>${g.side ? '<p class="ask-row">How did you decide?</p>' : ''}` : ''}<div class="tags">${tags.map(tagButton).join('')}</div>
    ${mine && isMove && g.side ? `<div class="ask-threat"><span>Was your <em>opponent threatening</em> you?</span><div class="yn"><button data-yn="yes" aria-label="Yes" title="Yes">${ICON.tick}</button><button data-yn="no" aria-label="No" title="No">${ICON.cross}</button><button id="what" aria-expanded="false" aria-controls="menu" hidden>What was it?${ICON.down}</button></div><p id="saw" hidden></p>
      <div class="menu" id="menu" hidden>${DANGERS.map(d => `<button data-danger="${d}" aria-pressed="false"><i>${ICON.tick}</i>${d}</button>`).join('')}</div></div>` : ''}
    <footer><button class="round back" id="prev" aria-label="Back" ${at === 'summary' ? 'disabled' : ''}>${ICON.back}</button><p class="soft"><b>Enter</b> to save and go on<br><b>Shift + Enter</b> for a new line</p><button class="round" id="next" aria-label="Save and go on">${ICON.next}</button></footer></section>`;
  const box = $('#answer');
  const store = () => {
    if (isMove) { if (n.t.trim() || n.tag || n.threat.trim()) g.notes[at] = n; else delete g.notes[at]; } else { g[at] = box.value; if (at === 'takeaway') g.takeawayAt = Date.now(); }
    saveSoon(g); paintTrail();
  };
  box.oninput = () => { if (isMove) n.t = box.value; store(); grow(box); };
  box.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!e.repeat) submit(); } };
  $$('[data-tag]', card).forEach(b => b.onclick = () => {
    const t = b.dataset.tag, had = chosen(), now = had.includes(t) ? had.filter(x => x !== t) : [...had.filter(x => x !== OPPOSITE[t]), t];
    n.tag = [...MY_WHY, ...MY_TAGS, ...THEIR_TAGS, ...now].filter((x, i, all) => now.includes(x) && all.indexOf(x) === i).join(', '); store(); Sound.play('tap');
    $$('[data-tag]', card).forEach(x => x.setAttribute('aria-pressed', chosen().includes(x.dataset.tag))); box.focus({ preventScroll: true });
    if (now.includes(t) && !calm()) b.animate([{ transform: 'scale(.8)' }, { transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.3,1.6,.5,1)' });      // a quick zoom, nothing slides
  });
  if ($('#menu')) {
    let words = picked(n.threat).filter(x => !/^(Yes|No)$/.test(x) && !DANGERS.includes(x)).join(', '); const no = () => saidNo(n.threat), yes = () => !!n.threat && !no(), menu = $('#menu'), what = $('#what');
    const paint = () => {
      $('[data-yn=yes]').setAttribute('aria-pressed', yes()); $('[data-yn=no]').setAttribute('aria-pressed', no());
      const l = picked(n.threat).filter(x => x !== 'Yes'); what.hidden = !yes(); what.setAttribute('aria-expanded', !menu.hidden);
      $$('[data-danger]', menu).forEach(b => b.setAttribute('aria-pressed', l.includes(b.dataset.danger)));
      const saw = $('#saw'), answer = l.filter(x => x !== 'No').join(', '); saw.textContent = answer; saw.hidden = !answer; saw.classList.toggle('mine-text', !!words);      // your whole answer, however long
    };
    const show = open => { menu.hidden = !open; paint(); if (open) { slideIn(menu, 0, -10); menu.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' }); } };
    const back = e => { if (e.detail) box.focus({ preventScroll: true }); };      // after a mouse click, Enter saves and goes on
    $$('[data-yn]').forEach(b => b.onclick = e => { Sound.play('tap'); const y = b.dataset.yn === 'yes'; if (y ? yes() : no()) n.threat = ''; else n.threat = words && saidNo(words) !== y ? words : y ? 'Yes' : 'No'; store();      // what you typed here before comes back if you change your mind
      show(y && yes()); if (!yes()) box.focus({ preventScroll: true }); back(e); });
    what.onclick = e => { Sound.play('tap'); show(menu.hidden); back(e); };
    $$('[data-danger]', menu).forEach(b => b.onclick = e => { Sound.play('tap'); const l = picked(n.threat).filter(x => x !== 'Yes'), d = b.dataset.danger, now = l.includes(d) ? l.filter(x => x !== d) : [...l, d]; n.threat = [...now.filter(x => !DANGERS.includes(x)), ...DANGERS.filter(x => now.includes(x))].join(', ') || 'Yes'; store(); paint(); back(e); });
    paint();
  }
  if ($('#again')) $('#again').onclick = () => { Sound.play('tap'); glance(); };
  const kept = () => $$('[data-kept]', card).forEach(b => b.setAttribute('aria-pressed', !!g.followed && g.followed.id === goal.id && g.followed.yes === !!b.dataset.kept));
  if (goal) { kept(); $$('[data-kept]', card).forEach(b => b.onclick = () => { Sound.play('answer'); g.followed = { id: goal.id, yes: !!b.dataset.kept }; saveNow(g); kept(); box.focus({ preventScroll: true }); }); }
  $('#next').onclick = submit; $('#prev').onclick = () => { const r = route(); Sound.play('tap'); visit(r[Math.max(0, r.indexOf(at) - 1)]); };
  grow(box); box.focus({ preventScroll: true }); box.setSelectionRange(box.value.length, box.value.length);
}
function submit() {
  const { g, at } = cur, r = route(), to = r[r.indexOf(at) + 1];
  if (typeof at === 'number' && asked(g, at) && !written(g, at)) {
    const c = $('#card .step'); c.classList.remove('shake'); void c.offsetWidth; c.classList.add('shake');
    $('#answer').focus(); return refuse('Write a thought or pick a label to unlock the next move. The tick or cross is extra.');
  }
  if (!canVisit(to)) {                       // an earlier move is still empty, so go there
    toast('An earlier move still needs an answer.'); return visit(progress(g).next);
  }
  saveNow(g); Sound.play(to === 'done' ? 'finished' : 'answer'); visit(to);
}

// The coach's face. What the coach says is in review.js.
const FACE = '<img class="face-coach" src="chess_pieces/white-knight.png" alt="" width="52" height="52">';
function grow(t) { t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px'; }

function paintTrail(instantly) {
  const { g, at } = cur, p = progress(g), on = cur.engine && g.ev, list = $('#trail ol'), stops = route().filter(x => x !== 'done'), key = [g.id, cur.mine, g.side, !!g.key].join();
  $('#trail').classList.toggle('rated', !!on);
  $('#so-far').textContent = `${p.done} of ${plural(p.total, g.key ? 'key moment' : 'move')} written`;
  if (list.dataset.key !== key) {                       // a different list of moves: build the rows
    list.innerHTML = stops.map(x => `<li><button data-at="${x}"></button></li>`).join('');
    $$('[data-at]', list).forEach(b => b.onclick = () => { const x = +b.dataset.at || b.dataset.at; if (x === cur.at && cur.ply === placeOf(x)) return; if (canVisit(x)) Sound.play('tap'); visit(x); });
    if (list.dataset.key && !instantly) slideIn($('#trail'), 0, 14);
    list.dataset.key = key; instantly = true;
  }
  $$('[data-at]', list).forEach((b, i) => {
    const x = stops[i], open = canVisit(x), move = typeof x === 'number', n = move ? g.notes[x] : { t: g[x] }, v = on && move && open && isMine(g, x) ? Engine.verdict(g, x, moverAt(g, x)) : null;
    const name = move ? `${Report.number(cur.positions, x)} ${esc(g.moves[x - 1])}` : x === 'summary' ? 'First impression' : 'Takeaway';
    b.classList.toggle('on', x === at); b.classList.toggle('noted', move ? written(g, x) : !!(g[x] || '').trim());      // gold down the side once it is written
     b.classList.toggle('theirs', move && !isMine(g, x)); b.setAttribute('aria-disabled', !open);
    const html = `<i class="bit"></i><b>${name}</b><span class="said">${n && (n.t || (n.threat && !/^(Yes|No)$/.test(n.threat))) ? esc(n.t || n.threat) : n && n.tag ? '' : open ? '' : ICON.lock}</span>${n && n.tag ? `<span class="pill" title="${esc(n.tag)}">${esc(picked(n.tag)[0])}${picked(n.tag).length > 1 ? ` +${picked(n.tag).length - 1}` : ''}</span>` : ''}${v && v.name ? `<span class="verdict ${v.name}">${v.name}</span>` : ''}`;
    if (b.html !== html) { b.innerHTML = html; b.html = html; }
  });
  glideTo($('#trail-marker'), $('.on', list), instantly);
  if (paintTrail.at !== at || instantly) { paintTrail.at = at; centreTrail(instantly); clearTimeout(centreTrail.timer); if (!instantly) centreTrail.timer = setTimeout(centreTrail, GLIDE + 60); }
}
function centreTrail(instantly) {
  const box = $('#trail'), b = $('#trail .on'); if (!b) return;
  const top = b.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop - box.clientHeight / 2 + 20;
  box.scrollTo({ top, behavior: instantly === true || calm() ? 'auto' : 'smooth' });
}

function draw() {
  const { g, ply, positions, played } = cur, s = positions[ply]; if (cur.at === 'takeaway' && $('#where')) return;      // the takeaway screen draws its own board
  const v = cur.engine && ply && isMine(g, ply) ? Engine.verdict(g, ply, moverAt(g, ply)) : null;
  const best = v && v.name && v.best ? Chess.fromSan(positions[ply - 1], v.best) : null, arrows = best ? [{ m: best, colour: '#2f8f5b' }] : [];      // green: the better move
  const badge = v ? v.name || (g.ev[ply - 1].best === g.moves[ply - 1] ? 'Best' : '') : '';
  $('#board').innerHTML = Board.svg(s, { flip: cur.flip, last: played[ply], arrows, badge, label: ply ? 'Position after ' + g.moves[ply - 1] : 'Starting position' });
  const clock = c => { for (let i = ply; i > 0; i--) if (moverAt(g, i) === c && g.clocks[i - 1] !== undefined) { const t = Math.floor(g.clocks[i - 1] / 100), h = Math.floor(t / 3600); return (h ? h + ':' + String(Math.floor(t % 3600 / 60)).padStart(2, 0) : Math.floor(t / 60)) + ':' + String(t % 60).padStart(2, 0); } return ''; };
  $$('[data-clock]').forEach(e => e.textContent = clock(e.dataset.clock));
  const e = cur.engine && g.ev && g.ev[ply], bar = $('.bar');
  bar.hidden = !(cur.engine && g.ev);
  if (e) { bar.classList.toggle('flip', cur.flip); $('i', bar).style.height = Engine.win(e) + '%'; }
  const out = $('#engine-text');
  if (out && e) {
    const now = `${g.side ? 'Your' : 'White’s'} winning chances after ${esc(g.moves[ply - 1] || '')}: <b>${Math.round(Engine.chance(e, g.side))}%</b>.`;
    out.innerHTML = !ply ? 'Step through the moves to compare your thoughts with the engine.'
      : !v ? `${now} <span class="soft">That was your opponent’s move, so the engine does not rate it.</span>`
      : `${now} ${v.name ? `<em>${v.name}.</em> ${v.best ? `Better was <b>${esc(v.best)}</b>.` : ''}` : 'No complaint about this move.'}`;
  }
  const dot = $('#graph-at'); if (dot) { const x = graphX(ply); dot.setAttribute('x1', x); dot.setAttribute('x2', x); }
}

/* ---------- 3. The engine: hidden until you ask, so your own thoughts come first ---------- */
function toggleEngine() {
  if (job && job.id === cur.g.id) { if (job.quiet) return refuse('Stockfish is reading this game already. Try again in a moment.'); job.stop = true; return; }
  cur.engine = !cur.engine;
  if (cur.engine && !cur.g.ev) runEngine(cur.g);
  if (cur.engine && cur.g.ev) sawEngine(cur.g);
  glideHeight($('#engine-out'), paintEngine); slideIn($('#engine-out'), 0, 14); paintTrail(); draw();
}
function sawEngine(g) { if (!g.sawEngine) { g.sawEngine = true; saveNow(g); } }
// Work out the engine's numbers for a whole game and save them. Quiet means: do not show them yet.
async function evaluateGame(g, tick, quiet = true) {
  if (job) throw new Error('Stockfish is still busy with another game. Try again when it has finished.');
  const mine = job = { id: g.id, done: 0, total: g.moves.length + 1, stop: false, quiet };
  try {
    const ev = await Engine.analyse(g, (d, t) => { mine.done = d; mine.total = t; if (tick) tick(d, t); return !mine.stop; }), live = Store.games[g.id];
    if (!ev || !live) return false;
    live.ev = ev; live.evFrom = 'Stockfish'; live.fair = 2; if (live.sawEngine === undefined) live.sawEngine = false;
    saveNow(live); return true;
  } finally { job = null; }
}
async function runEngine(g) {
  if (job) { cur.engine = false; engineError('Stockfish is still busy with another game. Try again when it has finished.'); return; }
  const here = () => view === 'analyse' && cur && cur.g.id === g.id;
  let error = '', ok = false;
  try { ok = await evaluateGame(g, () => { if (here()) paintProgress(); }, false); } catch (e) { error = e.message; }
  if (cur && cur.g.id === g.id) { if (!ok) cur.engine = false; else if (cur.engine) sawEngine(Store.games[g.id]); }
  if (here()) { if (ok && cur.engine) Sound.play('added'); glideHeight($('#engine-out'), paintEngine); slideIn($('#engine-out'), 0, 14); paintTrail(); draw(); if (cur.at === 'done') paintCard(); if (error) engineError(error); }
}
const engineError = t => { paintEngine(); Sound.play('locked'); $('#engine-out').innerHTML = `<p class="bad">${esc(t)}</p>`; };
function paintProgress() {
  $('#engine').textContent = 'Stop';
  $('#engine-out').innerHTML = `<p class="soft">Stockfish is checking position ${job.done + 1} of ${job.total}. You can keep writing.</p><div class="line"><i style="width:${job.done / job.total * 100}%"></i></div>`;
}
function paintEngine() {
  const { g } = cur, busy = job && job.id === g.id && !job.quiet, on = cur.engine && g.ev;
  $('#engine').textContent = busy ? 'Stop' : on ? 'Hide' : 'Show engine';
  if (busy) return paintProgress();
  if (!on) { $('#engine-out').innerHTML = ''; return; }
  // One point for each of MY moves: my winning chances once I had played it. Opponent moves are not plotted.
  // It stops where your answers stop, so it does not give the rest away.
  const end = furthest(g), W = 400, H = 90, mine = myPlies(g).filter(p => p <= end && g.ev[p]), y = p => H - 6 - Engine.chance(g.ev[p], g.side) / 100 * (H - 12);
  const first = g.ev[0] ? [[0, y(0)]] : [], pts = [...first, ...mine.map(p => [graphX(p), y(p)])], last = pts[pts.length - 1] || [0, H / 2];
  const COLOUR = { Blunder: '#ff5a52', Mistake: '#ff9f45', Inaccuracy: '#ffd479' };
  const dots = mine.map(p => { const v = Engine.verdict(g, p, moverAt(g, p)); return v && v.name ? `<i style="left:${graphX(p) / W * 100}%;top:${y(p) / H * 100}%;background:${COLOUR[v.name]}" title="${Report.number(cur.positions, p)} ${esc(g.moves[p - 1])}: ${v.name}"></i>` : ''; }).join('');
  const who = g.side ? 'Your' : 'White’s';
  $('#engine-out').innerHTML = `<p id="engine-text"></p><p class="graph-title">After each of ${g.side ? 'your' : 'the'} moves</p>
    <div class="graph"><span>100%</span><span>50%</span><span>0%</span><div id="graph"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${who} winning chances after each move">
      <rect width="${W}" height="${H}" class="g-back"/><polygon class="g-area" points="0,${H} ${pts.map(p => p.join(',')).join(' ')} ${last[0]},${H}"/><line class="g-mid" x1="0" x2="${W}" y1="${H / 2}" y2="${H / 2}"/>
      <polyline class="g-line" points="${pts.map(p => p.join(',')).join(' ')}"/><line id="graph-at" y1="0" y2="${H}"/></svg>${dots}</div></div>
    <p class="soft small key"><i style="background:${COLOUR.Inaccuracy}"></i>inaccuracy <i style="background:${COLOUR.Mistake}"></i>mistake <i style="background:${COLOUR.Blunder}"></i>blunder</p>
    <p class="soft small">Numbers from ${g.evFrom === 'Lichess' ? 'Lichess' : 'Stockfish 10'}. Click the graph to jump to a move.</p>`;
  $('#graph').onclick = e => {                       // go to whichever of my moves is nearest
    const b = $('#graph').getBoundingClientRect(), x = (e.clientX - b.left) / b.width * W;
    const p = mine.reduce((best, q) => Math.abs(graphX(q) - x) < Math.abs(graphX(best) - x) ? q : best, mine[0]);
    if (!p || p === cur.ply) return;
    clearTimeout(walk.timer); cur.ply = p; Sound.play('move'); draw();
  };
}
const myPlies = g => g.moves.map((_, i) => i + 1).filter(p => isMine(g, p));
// Where a move sits along the graph, from 0 to 400. My moves are evenly spaced, and an opponent's move falls between two of mine.
function graphX(ply) {
  const all = myPlies(cur.g), n = all.filter(p => p <= ply).length;
  return (n + (ply && !all.includes(ply) ? .5 : 0)) / (all.length + .5) * 400;
}
document.addEventListener('keydown', e => {
  if (view === 'review' && !$('dialog[open]') && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && e.target.type !== 'range') {      // arrow keys go through the review
    const b = $({ ArrowLeft: '#rev-back', ArrowRight: '#rev-next' }[e.key] || '#none'); if (b && !b.hidden && !b.disabled) { e.preventDefault(); b.click(); }
    return;
  }
  if (view !== 'analyse' || $('dialog[open]') || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey) return;
  const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
  if (d) { e.preventDefault(); return cur.glance ? null : look(d); }
  // Start typing anywhere and it lands in the answer box. Enter works from anywhere too.
  const box = $('#answer'); if (!box) return;
  if (e.key.length === 1 && e.key !== ' ') box.focus({ preventScroll: true });
  else if (e.key === 'Enter' && e.target === document.body && !e.repeat) { e.preventDefault(); submit(); }
});

/* ---------- 4. Document ---------- */
const DOC = [['boards', 'Board pictures', true], ['review', 'Coach’s feedback page', true], ['quiet', 'Moves without notes', false], ['dark', 'Dark page']];
// The page is light or dark like the site, until you use the Dark page switch. That choice is kept as doc.page.
const docOptions = () => { const d = Store.settings.doc || {}; return { ...Object.fromEntries(DOC.map(([k, , on]) => [k, d[k] ?? on])), dark: (d.page || mode()) === 'dark' }; };
// Every game you have written on has a document.
const documents = () => allGames().filter(Store.hasWriting);
function showReport(again) {
  const { g } = cur, o = docOptions(), name = `${Report.title(g)}, ${versus(g).replace(':', '')}`.replace(/[\\/:*?"<>|\x00-\x1f]/g, '').slice(0, 120).trim(), read = Review.read(g).length, r = Review.possible(g) && Review.state(g);
  const pages = () => Report.html(g, { ...o, takeaway: !(o.review && read) }) + (o.review ? Review.page(g, o) : '');
  if (!again) Sound.play('finished');
  const docs = documents(), row = x => { const p = progress(x), res = x.side ? Report.outcome(x) : 'Other'; return `<li><button data-doc="${esc(x.id)}" ${x === g ? 'aria-current="true"' : ''}><b>${esc(versus(x))}</b><small><span class="result ${res}">${res}</span> · ${Report.dateText(x.date)}</small><small>${p.complete ? 'Finished' : `${p.done} of ${plural(p.total, x.key ? 'key moment' : 'move')} so far`}</small></button></li>`; };
  main.innerHTML = `<div class="docpage"><aside><section class="card"><h3>Your documents</h3><ul class="doclist">${(docs.includes(g) ? docs : [g, ...docs]).map(row).join('')}</ul></section>
      <section class="card"><h3>What goes in it</h3><div class="toggles">${DOC.filter(([k]) => k !== 'review' || read).map(([k, label]) => `<label class="switch"><input type="checkbox" data-opt="${k}" ${o[k] ? 'checked' : ''}><i></i>${label}</label>`).join('')}</div>
        ${read ? `<div class="jump row"><button data-jump="part-mine">Your thoughts</button><button data-jump="part-coach">Coach’s feedback</button></div>` : ''}
        ${r && !(read && r.complete) ? `<p class="soft small">${read ? `The coach has read ${read} of ${r.total} thoughts, so its page is not complete yet.` : 'The coach has not read this game yet. Its feedback gets a page of its own.'}</p><button id="to-coach"></button>` : ''}
        <button class="primary" id="keep"></button><p class="soft small" id="keep-line" role="status"></p><p class="other">Or as a file: <button class="link" id="print">PDF</button><button class="link" id="dl-md">Text</button></p></section></aside>
    <div>${Store.hasWriting(g) ? '' : '<p class="hint soft">You have not written anything on this game yet. Go back and add some thoughts first.</p>'}<div class="sheets">${pages()}</div></div></div>`;
  paintReviewButton(g);
  const keep = () => Keep.wire(g, () => ({ name, html: pages(), dark: o.dark })); keep(); showReport.keep = keep;
  $$('[data-jump]').forEach(b => b.onclick = () => { Sound.play('tap'); if (!$('#' + b.dataset.jump)) { const s = $('[data-opt=review]'); s.checked = true; s.onchange(); } $('#' + b.dataset.jump).scrollIntoView({ behavior: calm() ? 'auto' : 'smooth' }); });
  $$('[data-doc]').forEach(b => b.onclick = () => {
    if (b.dataset.doc === g.id) return; const at = $('.doclist').scrollTop;
    Sound.play('switch'); openGame(b.dataset.doc); showReport(true); paintTop(); $('.doclist').scrollTop = at; scrollTo(0, 0); slideIn($('.sheets'), 0, 18); $('.doclist [aria-current]').focus({ preventScroll: true });
  });
  $$('[data-opt]').forEach(b => b.onchange = () => {
    Sound.play('tap'); const k = b.dataset.opt; Store.set('doc', { ...Store.settings.doc, ...(k === 'dark' ? { page: b.checked ? 'dark' : 'light' } : { [k]: b.checked }) });
    Object.assign(o, docOptions()); $('.sheets').innerHTML = pages(); slideIn($('.sheets'), 0, 18); keep();
  });
  showReport.fit = () => { Object.assign(o, docOptions()); $('[data-opt=dark]').checked = o.dark; $$('.sheets .report').forEach(x => x.classList.toggle('paper', !o.dark)); keep(); };      // after Light or Dark at the top
  $('#dl-md').onclick = () => { Sound.play('answer'); download(name + '.md', Report.markdown(g, { ...o, takeaway: !(o.review && read) }) + (o.review ? '\n' + Review.text(g) : ''), 'text/markdown'); };
  $('#print').onclick = () => { const t = document.title; document.title = name; document.documentElement.classList.toggle('print-dark', o.dark); print(); document.title = t; };
}

/* ---------- start ---------- */
// Games saved before the site knew who you are: fill in which side was yours.
function claimMyGames() { for (const g of allGames()) {
  const s = Lichess.sideOf(g, ME); 
  let changed = false;
  if (s && g.side !== s) { g.side = s; changed = true; }
  if (g.evFrom === 'Stockfish' && g.sawEngine === undefined) { g.sawEngine = true; changed = true; }   // you already ran the engine on it
  if (changed) Store.save(g);
} }
Store.onOtherTab(id => {
  if (!id) return Backup.start(paintBackup);              // another folder was chosen in the other tab, or none any more
  if (!Store.games[id]) { if (cur && cur.g.id === id) { cur = null; saveSoon.pending = null; go('games'); } else if (view === 'games') showGames(); else if (view === 'home') showHome(); return; }   // deleted in the other tab
  if (cur && cur.g.id === id) { const { at, engine, mine } = cur; cur = null; openGame(id); Object.assign(cur, { at, engine, mine }); if (view === 'analyse' || view === 'review') go(view, id); } else if (view === 'home') showHome(); });
addEventListener('resize', () => { if ($('#answer')) grow($('#answer')); });
claimMyGames();
go(allGames().length ? 'home' : 'games');
Store.onChange(Backup.changed);
Folder.start(); Backup.start(paintBackup);
$('#help').onclick = () => Guide.open();
addEventListener('visibilitychange', () => { if (document.hidden) { saveNow(); if (Store.settings.backupDue) Backup.now(); } });   // leaving the page: do not wait
