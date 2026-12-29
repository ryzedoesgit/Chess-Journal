/* guide.js: the ? button. A two-minute guide you play instead of read, with one tiny game: a checkmate in four moves.
   Every part is the real thing: the board, the coach (review.js), the stages (practice.js), the document (report.js) and the folder.
   A white pawn walks up the board, one square for each of the six steps, and becomes a queen at the end.
   Nothing in here touches your own games, scores or backups. */
const Guide = (() => {
  const STEPS = ['Add', 'Write', 'Coach', 'Practise', 'Progress', 'Save'], END = STEPS.length;      // END: the last square, "Your turn"
  const PAGE = { welcome: 0, home: 0, games: 0, analyse: 1, review: 2, practice: 3, thoughts: 4, report: 5 };      // which step belongs to the page you are on
  const PLY = 6, IDEAS = ['I attack the queen with my knight.', 'I just wanted to develop a piece.', 'Not sure, I was in a hurry.'];
  const LINES = { 0: 'e4 e5 Nf3', 5: 'g6 Qf3 Nf6 Ne2', 6: 'Qxf7#' };
  const FOE = 'Lucky Knight', NAMED = [FOE, 'Quiet Rook', 'Sleepy King'];
  let box = null, at = 0, run = 0, mine = null;
  const el = q => $(q, box), els = q => $$(q, box), wait = t => new Promise(ok => setTimeout(ok, calm() ? 60 : t));

  /* ---------- the tiny game ---------- */
  function fresh() {
    const ev = { 0: { cp: 30 }, 1: { cp: 30 }, 2: { cp: 28 }, 3: { cp: 25 }, 4: { cp: 25 }, 5: { cp: -45 }, 6: { mate: 1 }, 7: { mate: 0, w: 1 } };
    for (const [i, line] of Object.entries(LINES)) Object.assign(ev[i], { line, best: line.split(' ')[0] });
    return { id: 'guide', source: 'Guide', url: '', white: { name: FOE, rating: null }, black: { name: ME || 'You', rating: null }, side: 'b', winner: 'w', status: 'mate', date: Date.now(), speed: 'rapid', clock: '10+0',
      opening: 'Bishop’s Opening', startFen: null, moves: ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7#'], clocks: [], ev, evFrom: 'Stockfish', fair: 2, notes: { [PLY]: { t: '', tag: '', threat: '' } }, summary: '', takeaway: '', stage: 0, games: 3 };
  }
  const note = () => mine.notes[PLY], seen = () => Chess.replay(mine.moves), thought = () => note().t.trim() || (note().t = IDEAS[0]);

  /* ---------- the frame around every step ---------- */
  const says = html => `<div class="gd-says">${FACE}<p role="status"><span>${html}</span></p></div>`;
  function talk(html) { const p = el('.gd-says p span'); if (!p || p.innerHTML === html) return; p.innerHTML = html; if (!calm()) p.animate([{ opacity: 0, transform: 'translateX(-10px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'ease-out' }); }
  // The coach talks big while there is room, and gets smaller when you have something to read or fill in.
  const small = on => el('.gd-right').classList.toggle('gd-tight', on);
  // The next thing to press gets a blue glow.
  function point(target) { els('.gd-here').forEach(x => x.classList.remove('gd-here')); if (target) target.classList.add('gd-here'); }
  function shake(x) { Sound.play('locked'); if (!calm()) x.animate([0, -6, 6, -4, 4, 0].map(d => ({ transform: `translateX(${d}px)` })), { duration: 340 }); }
  function scene(left, right, cls = '') { el('.gd-stage').className = 'gd-stage ' + cls; el('.gd-stage').innerHTML = `<section class="gd-left">${left}</section><section class="gd-right card lead">${right}</section>`; }
  const foot = (text = 'Next', ready = false) => `<footer class="gd-foot"><span class="soft">Step ${at + 1} of ${END}</span><button class="primary" id="gd-next" ${ready ? '' : 'hidden'}>${text}${ICON.next}</button></footer>`;
  function ready(text) { const b = el('#gd-next'); if (!b) return; if (text) b.innerHTML = text + ICON.next; if (b.hidden) { b.hidden = false; slideIn(b, 24); } point(b); b.onclick = () => go(at + 1); b.focus({ preventScroll: true }); }
  const board = (s, o = {}) => Board.svg(s, { flip: true, label: 'The board in the guide', ...o });
  const table = who => `<div class="gd-table"><div class="seat"><b>${esc(who || FOE)}</b></div><div id="gd-board"></div><div class="seat"><b>You</b></div></div>`;
  function paintTrack() {
    els('.gd-track button').forEach((b, i) => { b.classList.toggle('past', i < at); if (i === at) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
    const p = el('.gd-pawn'), was = p.dataset.at === undefined ? at : +p.dataset.at, b = els('.gd-track button')[at]; p.dataset.at = at;
    p.style.transform = `translateX(${b.offsetLeft}px)`; const queen = at === END, img = $('img', p);
    if (queen !== (p.dataset.queen === '1')) p.dataset.queen = queen ? 1 : 0, setTimeout(() => { if (!box.open) return; img.src = `chess_pieces/white-${at === END ? 'queen' : 'pawn'}.png`; if (at === END && !calm()) { img.animate([{ transform: 'scale(0) rotate(-40deg)' }, { transform: 'scale(1.5) rotate(8deg)', offset: .6 }, { transform: 'none' }], { duration: 620, easing: 'ease-out' }); burst(p); } }, was === at || calm() ? 0 : 560);
  }
  function burst(from) {
    const COL = ['#ffd479', '#7fa2ff', '#86dfb5', '#ff9a92', '#c99bff'];
    for (let i = 0; i < 26; i++) { const s = document.createElement('i'), a = i / 26 * 6.283, d = 50 + Math.random() * 80; s.className = 'gd-bit'; s.style.background = COL[i % 5]; from.append(s); s.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${Math.cos(a) * d}px,${Math.sin(a) * d + 24}px) rotate(${200 + Math.random() * 400}deg) scale(.3)`, opacity: 0 }], { duration: 900 + Math.random() * 400, easing: 'cubic-bezier(.1,.7,.4,1)' }).onfinish = () => s.remove(); }
  }
  function go(i, instantly) {
    run++; const way = i < at ? -1 : 1; at = Math.max(0, Math.min(END, i)); if (!instantly) Sound.play(at === END ? 'finished' : 'switch');
    [add, write, coach, practise, progress, save, end][at](); paintTrack();
    if (!instantly) { slideIn(el('.gd-left') || el('.gd-stage > *'), way * 60); if (el('.gd-right')) slideIn(el('.gd-right'), way * 90); }
    el('.gd-stage').scrollTop = 0;
  }

  /* ---------- 1. Add a game ---------- */
  function add() {
    const G = [['Loss', FOE, 'Black · today · rapid 10+0', 'Bishop’s Opening'], ['Win', 'Quiet Rook', 'White · yesterday · rapid 10+0', 'Italian Game'], ['Loss', 'Sleepy King', 'White · 3 days ago · blitz 5+0', 'Queen’s Gambit']];
    scene(`<div class="card gd-list"><header class="split"><p class="eyebrow">Your games</p><span class="soft" id="gd-count">None yet</span></header><ul class="list">${G.map(() => '<li class="gd-gap"></li>').join('')}</ul></div>`,
      `${says('Hi! Let’s play through one tiny game. First, bring in some games. Press <b>Import from Lichess</b>.')}
      <div class="gd-box"><header class="split"><h3>Add games</h3><span class="soft">Latest</span></header><div class="stepper" role="group" aria-label="How many games"><span>How many games</span><button type="button" data-n="-1" aria-label="Fewer">−</button><b id="gd-many">3</b><button type="button" data-n="1" aria-label="More">+</button></div><button class="primary" id="gd-import">Import from Lichess</button><p class="soft small">On the real page, <b>Link</b> and <b>PGN</b> bring in any other game.</p></div>${foot()}`, 'gd-add');
    const b = el('#gd-import'), many = el('#gd-many'); point(b);
    els('[data-n]').forEach(x => x.onclick = () => { Sound.play('tap'); many.textContent = Math.max(1, Math.min(3, +many.textContent + +x.dataset.n)); });
    b.onclick = async () => {
      const me = run, n = +many.textContent; b.disabled = true; b.textContent = 'Asking Lichess…'; point(null); await wait(850); if (me !== run) return;
      Sound.play('added'); b.textContent = `Added ${plural(n, 'game')}`; el('#gd-count').textContent = plural(n, 'game');
      els('.gd-gap').slice(0, n).forEach((li, i) => { const [o, who, facts, opening] = G[i]; li.className = '';
        li.innerHTML = `<button class="open"><span class="result ${o}">${o}</span><span class="who"><b>Opponent: ${who}</b><span class="soft">${facts} · <span class="opening">${opening}</span></span></span><span class="count"></span></button>`;
        if (!calm()) li.animate([{ opacity: 0, transform: 'translateX(70px)' }, { opacity: 1, transform: 'none' }], { duration: 600, delay: i * 130, easing: CURVE, fill: 'backwards' });
        $('button', li).onclick = () => i ? (shake(li), talk('That one can wait. Start with the <b>loss at the top</b>.')) : go(1); });
      await wait(700); if (me !== run) return;
      talk('There they are. The one at the top is a <b>loss</b>, and losses teach you the most. Click it.'); point(els('.gd-list li')[0]); els('.gd-list li button')[0].focus({ preventScroll: true });
    };
  }

  /* ---------- 2. Write what you were thinking ---------- */
  async function write() {
    const me = run, { positions, played } = seen(), show = i => { el('#gd-board').innerHTML = board(positions[i], { last: played[i] }); };
    scene(table(), `${says('You had Black. Watch the game first, so it comes back to you.')}<div class="gd-watch"><b id="gd-now">Start</b><span class="soft" id="gd-who">The game begins</span><div class="line"><i id="gd-line" style="width:0"></i></div></div><button id="gd-skip">Skip${ICON.finish}</button>`, 'gd-play');
    show(0); let skip = false; el('#gd-skip').onclick = () => { Sound.play('tap'); skip = true; card(); };
    await wait(700);
    for (let i = 1; i <= PLY; i++) {
      if (me !== run || skip) return; show(i); const san = mine.moves[i - 1];
      Board.animate(el('#gd-board'), { before: positions[i - 1], after: positions[i], m: played[i], flip: true, time: 520 }); setTimeout(() => me === run && !skip && Sound.forMove(san), 440);
      el('#gd-now').textContent = `${Math.ceil(i / 2)}${i % 2 ? '.' : '…'} ${san}`; el('#gd-who').textContent = i % 2 ? `${FOE} played this` : 'You played this'; el('#gd-line').style.width = i / PLY * 100 + '%'; await wait(i === PLY ? 1100 : 900);
    }
    if (me === run && !skip) card();

    function card() {
      show(PLY); small(true); const n = note(), tag = t => `<button data-tag="${t}" aria-pressed="${picked(n.tag).includes(t)}">${t}</button>`;
      el('.gd-right').innerHTML = `${says('Stop there. <b>You played 3… Nf6.</b> Why? Write what you would have been thinking, in your own words.')}
        <div class="gd-form gd-write"><h3>3… <span class="san">Nf6</span></h3><textarea id="gd-answer" rows="2" aria-label="What were you thinking here?" placeholder="What were you thinking here?">${esc(n.t)}</textarea>
          <div class="gd-ideas"><span class="soft">Or use one of these:</span>${IDEAS.map(t => `<button data-idea>${t}</button>`).join('')}</div>
          <p class="ask-row">How did you decide?</p><div class="tags">${['Attacking', 'Had a plan', 'Went on feel', 'Was not sure'].map(tag).join('')}</div>
          <div class="ask-threat"><span>Was your <em>opponent threatening</em> you?</span><div class="yn"><button data-yn="yes" aria-label="Yes">${ICON.tick}</button><button data-yn="no" aria-label="No">${ICON.cross}</button><div class="gd-kinds" hidden>${['Capture', 'Check', 'Checkmate'].map(t => `<button data-kind="${t}">${t}</button>`).join('')}</div></div></div></div>${foot('Ask the coach', true)}`;
      slideIn(el('.gd-form'), 50); const t = el('#gd-answer'), next = el('#gd-next');
      const paint = () => {
        els('[data-tag]').forEach(b => b.setAttribute('aria-pressed', picked(n.tag).includes(b.dataset.tag))); const no = saidNo(n.threat), yes = !!n.threat && !no;
        el('[data-yn=yes]').setAttribute('aria-pressed', yes); el('[data-yn=no]').setAttribute('aria-pressed', no); el('.gd-kinds').hidden = !yes; els('[data-kind]').forEach(b => b.setAttribute('aria-pressed', n.threat === b.dataset.kind));
        next.setAttribute('aria-disabled', !n.t.trim()); point(n.t.trim() ? next : t);
        if (n.t.trim()) talk(n.threat ? 'That’s all I need. Press <b>Enter</b>, or the button below.' : 'Good. A label and the threat question are extra, but they help me. When you’re ready, press <b>Enter</b>.');
      };
      t.oninput = () => { n.t = t.value; paint(); };
      const on = () => { if (!n.t.trim()) { shake(t); talk('Write a word or two first, or press one of the ideas.'); t.focus(); return; } go(2); };
      t.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); on(); } }; next.onclick = on;
      els('[data-idea]').forEach(b => b.onclick = () => { Sound.play('tap'); n.t = t.value = b.textContent; paint(); t.focus(); });
      els('[data-tag]').forEach(b => b.onclick = () => { Sound.play('tap'); const l = picked(n.tag), x = b.dataset.tag; n.tag = (l.includes(x) ? l.filter(y => y !== x) : [...l, x]).join(', '); paint(); t.focus(); });
      els('[data-yn]').forEach(b => b.onclick = () => { Sound.play('tap'); const v = b.dataset.yn === 'yes' ? 'Yes' : 'No', same = v === 'No' ? saidNo(n.threat) : !!n.threat && !saidNo(n.threat); n.threat = same ? '' : v; paint(); t.focus({ preventScroll: true }); });
      els('[data-kind]').forEach(b => b.onclick = () => { Sound.play('tap'); n.threat = b.dataset.kind; paint(); t.focus({ preventScroll: true }); });
      paint(); t.focus({ preventScroll: true });
    }
  }

  /* ---------- 3. The coach answers what you wrote ---------- */
  function coach() {
    thought(); const { positions, played } = seen(), own = { ...note() }, item = n => { mine.notes[PLY] = n; const x = Review.item(mine, PLY); mine.notes[PLY] = own; return x; }, x = item(own);
    const reply = y => `<div class="chips">${Review.chip(y.v)}</div><div class="told">${Review.answer(y)}</div>`;
    scene(table(), `${says('I read what you wrote. Before I say anything, look at the board. Can you find it?')}<div class="gd-form"><div class="you"><p class="lab">What you thought</p><p class="mine-text">${esc(own.t)}</p></div>
      <p class="gd-q">${esc(x.q)}</p><button class="primary" id="gd-show">Show me</button><div id="gd-reply" aria-live="polite"></div></div>${foot('Practise it')}`, 'gd-play');
    const b = el('#gd-board'); b.innerHTML = board(positions[PLY], { last: played[PLY] }); point(el('#gd-show'));
    el('#gd-show').onclick = async () => {
      const me = run; el('#gd-show').remove(); el('.gd-q').hidden = true; small(true); b.innerHTML = board(positions[7], { last: played[7] }); Board.animate(b, { before: positions[6], after: positions[7], m: played[7], flip: true, time: 700, won: false }); setTimeout(() => Sound.forMove('Qxf7#'), calm() ? 0 : 600);
      await wait(1300); if (me !== run) return;
      const box2 = el('#gd-reply'); box2.innerHTML = `<div id="gd-told">${reply(x)}</div><div class="gd-what"><p class="soft">I answer what you write. What if you had…</p><div class="gd-ideas">${[['own', 'my own answer'], ['No', 'said there was no threat'], ['Checkmate', 'seen the checkmate'], ['hard', 'been hard on yourself']].map(([k, t]) => `<button data-if="${k}" aria-pressed="${k === 'own'}">${t}</button>`).join('')}</div></div>`;
      slideIn(box2, 0, 24); Sound.play('answer'); talk('That’s checkmate. The good news is that <b>you never have to miss it again</b>.');
      els('[data-if]').forEach(k => k.onclick = () => {
        Sound.play('tap'); els('[data-if]').forEach(y => y.setAttribute('aria-pressed', y === k)); const w = k.dataset.if, n = w === 'own' ? own : w === 'hard' ? { ...own, t: 'This was so stupid.' } : { ...own, threat: w };
        el('.you .mine-text').textContent = n.t; el('#gd-told').innerHTML = reply(item(n)); if (!calm()) el('#gd-told').animate([{ opacity: .2 }, { opacity: 1 }], { duration: 350 });
      });
      ready();
    };
  }

  /* ---------- 4. Practise it on the board ---------- */
  function practise() {
    const { positions, played } = seen(), s = positions[PLY - 1], last = played[PLY - 1]; let pick = -1, busy = false, done = false, tries = 0, helped = false;
    scene(table(), `${says('Your mistakes come back as puzzles. Same position, new chance: <b>stop the checkmate</b>. Drag a piece, or click it and then a square.')}<div class="gd-form"><p class="eyebrow">Move 3. You played Nf6</p><h3>Find something better</h3><div id="gd-note" role="status"></div>
      <div class="row" id="gd-help"><button id="gd-hint">Give me a hint</button><button class="plain" id="gd-answer2">Show the answer</button></div></div>
      <div class="mastery"><header><p class="eyebrow">Your mastery</p><span class="soft small" id="gd-stage">Stage 1 of 5</span></header><ol class="ranks">${Learn.RANKS.map((r, i) => `<li>${piece(r)}<b>${STAGES[i]}</b></li>`).join('')}</ol></div>${foot('See my progress')}`, 'gd-play gd-drill');
    const b = el('#gd-board'), draw = (p = s, o = {}) => { b.innerHTML = board(p, { last, pick, dots: pick >= 0 ? [...new Set(Chess.moves(s).filter(m => m.from === pick).map(m => m.to))] : [], ...o }); };
    const ranks = l => { el('.ranks').style.setProperty('--reach', l / 4 * 100 + '%'); els('.ranks li').forEach((li, n) => li.className = n < l ? 'past' : n === l ? 'at' : ''); el('#gd-stage').textContent = `Stage ${l + 1} of 5`; };
    const tell = (kind, title, text = '') => { el('#gd-note').className = kind; el('#gd-note').innerHTML = `<b>${title}</b>${text ? `<p>${text}</p>` : ''}`; slideIn(el('#gd-note'), 0, 10); };
    draw(); ranks(0); point(b);
    async function attempt(from, to, dragged, shown) {
      const m = Chess.moves(s).filter(x => x.from === from && x.to === to).sort(x => x.promo === 'q' ? -1 : 1)[0]; pick = -1; if (!m) return draw(); if (busy || done) return; busy = true; point(null);
      const me = run, san = Chess.toSan(s, m), z = Chess.make(s, m); draw(z, { last: m, dots: [] }); Board.animate(b, { before: s, after: z, m, flip: true, time: dragged ? 1 : 380 }); setTimeout(() => Sound.forMove(san), dragged ? 0 : 310); await wait(700); if (me !== run) return;
      const mate = Chess.moves(z).find(x => { const y = Chess.make(z, x); return Chess.inCheck(y) && !Chess.moves(y).length; }), loss = !mate && Coach.tools.bestCapture(z);
      const weak = { d5: ['That only helps for one move', 'Their bishop takes your pawn, and the checkmate threat is back.'], Ke7: ['That stops it, but your king is in the open', 'You can’t castle any more, and they can keep checking you.'] }[san];
      if (weak) { tries++; tell('miss', ...weak); Sound.play('locked'); await wait(2300); if (me !== run) return; draw(); busy = false; return point(b); }
      if (mate || loss && loss.gain >= 2) {
        tries++; const how = Chess.toSan(z, mate || loss.m), y = Chess.make(z, mate || loss.m); draw(y, { last: mate || loss.m, dots: [] }); Board.animate(b, { before: z, after: y, m: mate || loss.m, flip: true, time: 520, won: false }); setTimeout(() => Sound.play('locked'), 420);
        tell('miss', mate ? `${how} is still checkmate` : `That stops it, but ${how} wins your ${Coach.pieceName(z.b[loss.m.to])}`, mate ? 'Look at what their queen and bishop are both aiming at, then try again.' : 'Stop the checkmate without losing a piece.'); await wait(mate ? 2100 : 1700); if (me !== run) return; draw(); busy = false; return point(b);
      }
      done = true; small(true); const up = !tries && !helped && !shown, first = san === 'g6'; el('#gd-help').hidden = true; draw(z, { last: m, dots: [], badge: first ? 'Best' : 'Good' }); Sound.play('finished');
      tell('right', shown ? `The move was ${san}` : first ? `Yes, ${san}` : `${san} works too`, first ? 'It blocks the queen and attacks it at the same time.' : 'It protects f7, so there is no checkmate. The best move was g6, because it also attacks the queen.');
      mine.stage = up ? 1 : 0; ranks(mine.stage); talk(up ? 'Right first time, so your pawn is now a <b>knight</b>. It comes back in a few days. Get it right each time and it ends up as a queen.' : 'You’ve got it. Get it right <b>first time</b> tomorrow and your pawn turns into a knight. In the end it becomes a queen.'); ready();
    }
    b.onpointerdown = e => {
      if (busy || done) return; const { sq } = Board.under(b, e, true); if (sq < 0) return;
      if (Chess.colour(s.b[sq]) !== 'b') { if (pick >= 0) attempt(pick, sq, false); return; }
      pick = sq; draw(); e.preventDefault(); const img = $(`[data-sq="${sq}"]`, b), [cx, cy] = Board.corner(sq, true), me = run; img.parentNode.appendChild(img); let moved = false;
      const drag = v => { const p = Board.under(b, v, true); moved ||= Math.hypot(p.x - cx - 22.5, p.y - cy - 22.5) > 14; if (moved) img.style.transform = `translate(${p.x - cx - 22.5}px,${p.y - cy - 22.5}px)`; };
      const drop = v => { removeEventListener('pointermove', drag); removeEventListener('pointerup', drop); removeEventListener('pointercancel', drop); if (me !== run) return; const to = Board.under(b, v, true).sq; if (v.type === 'pointerup' && moved && to !== sq) attempt(sq, to, true); else if (moved) draw(); };
      addEventListener('pointermove', drag); addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
    };
    const HINT = ['Their queen and bishop both aim at f7. Protect it, or get in the way.', 'Try your pawn on g7.']; let hint = 0;
    el('#gd-hint').onclick = () => { if (busy) return; Sound.play('tap'); helped = true; tell('hint', HINT[Math.min(hint, 1)]); if (hint++) { pick = [...s.b.keys()].find(i => Chess.name(i) === 'g7'); draw(); } };
    el('#gd-answer2').onclick = () => { if (busy) return; const m = Chess.fromSan(s, 'g6'); attempt(m.from, m.to, false, true); };
  }

  /* ---------- 5. Your progress ---------- */
  function progress() {
    const NAMES = ['Opening', 'Middlegame', 'Endgame', 'Threats', 'Chances'], AT = [[58, 40, 34, 22, 45], [66, 52, 48, 30, 50], [71, 63, 55, 36, 61], [78, 70, 66, 48, 68]], start = mine.games - 3;
    const spot = (i, part) => [290 + 124 * part * Math.sin(2 * Math.PI * i / 5), 168 - 124 * part * Math.cos(2 * Math.PI * i / 5)].map(n => n.toFixed(1)), ring = (p, c) => `<polygon class="ring ${c}" points="${NAMES.map((_, i) => spot(i, p)).join(' ')}"/>`;
    let k = start, now = AT[k].slice();
    scene(`<div class="card gd-skills"><header class="split"><p class="eyebrow">Your skills</p><span class="soft" id="gd-from"></span></header><div class="radar"><svg viewBox="0 0 580 330" role="img" aria-label="Your five skills">${ring(1, 'out')}${ring(.5, '')}${NAMES.map((_, i) => `<line class="ring" x1="290" y1="168" x2="${spot(i, 1)[0]}" y2="${spot(i, 1)[1]}"/>`).join('')}<g><polygon class="shape"/>${NAMES.map(() => '<circle r="4.5"/>').join('')}</g></svg>
      ${NAMES.map((n, i) => `<button class="skill ${SPOT[i][2]} ${n === 'Threats' ? 'low' : ''}" style="left:${SPOT[i][0]};top:${SPOT[i][1]}" data-s="${n}" aria-pressed="false"><span>${n}</span><b></b></button>`).join('')}</div></div>`,
      `${says('Every game you finish fills in this shape. Press the button and watch it grow.')}<div class="gd-form" id="gd-moves"><ul class="gd-done"></ul><button class="primary" id="gd-more">Finish another game</button></div>${foot('Save my work')}`, 'gd-prog');
    const paint = v => { el('.shape').setAttribute('points', v.map((n, i) => spot(i, n / 100)).join(' ')); els('.radar circle').forEach((c, i) => { const [x, y] = spot(i, v[i] / 100); c.setAttribute('cx', x); c.setAttribute('cy', y); }); els('.skill b').forEach((b, i) => b.textContent = Math.round(v[i]) + '%'); el('#gd-from').textContent = `From ${plural(k + 2, 'finished game')}`; };
    const DONE = [['Blue Bishop', 'Win', 28], ['Tiny Tempo', 'Loss', 19], ['Brave Queen', 'Win', 34]], done = i => { const li = document.createElement('li'), [w, o, n] = DONE[i]; li.innerHTML = `<i>${ICON.tick}</i><span><b>Opponent: ${w}</b><small>${o} · ${n} thoughts written and reviewed</small></span>`; el('.gd-done').append(li); slideIn(li, 60); };
    for (let i = 0; i < k; i++) done(i);
    const low = () => { el('#gd-more').hidden = true; talk('<b>Threats</b> is your weakest skill, so the site tells you to work on that next. Click it to see why.'); point(el('.skill.low')); };
    paint(now); if (k === 3) low(); else point(el('#gd-more'));
    el('#gd-more').onclick = () => {
      if (k >= 3) return; const me = run, from = now.slice(), to = AT[++k], t0 = performance.now(); mine.games = 3 + k; done(k - 1); Sound.play('added');
      (function step(t) { if (me !== run) return; const p = calm() ? 1 : Math.max(0, Math.min(1, (t - t0) / 800)), e = 1 - Math.pow(1 - p, 3); now = from.map((n, i) => n + (to[i] - n) * e); paint(now); if (p < 1) requestAnimationFrame(step); })(t0);
      if (k === 1) talk('It moved. One more?'); if (k === 2) talk('Now it starts to show what you’re good at. Last one.'); if (k === 3) low();
    };
    const WHY = { Threats: ['Threats you did not deal with', [['3… Nf6', thought(), FOE], ['11. Qd2', 'I wanted to connect my rooks.', 'Sleepy King'], ['17. a3', 'Just a waiting move.', 'Quiet Rook']]], Opening: ['Opening moves that went wrong', [['4. h3', 'Stop his bishop.', 'Sleepy King']]], Middlegame: ['Middlegame moves that went wrong', [['14. Bg5', 'It looked active.', 'Quiet Rook']]], Endgame: ['Endgame moves that went wrong', [['31. Kf1', 'Keep my king safe.', 'Sleepy King']]], Chances: ['Chances you missed', [['9. Nc3', 'Develop my knight.', 'Quiet Rook']]] };
    els('.skill').forEach(b => b.onclick = () => {
      const n = b.dataset.s, [title, list] = WHY[n]; Sound.play('tap'); els('.skill').forEach(x => x.setAttribute('aria-pressed', x === b)); el('#gd-moves').innerHTML = `<h3>${title}</h3><ul class="gd-why">${list.map(([m, t, w]) => `<li><b class="san">${m}</b><span class="mine-text">${esc(t)}</span><small>${w}</small></li>`).join('')}</ul>`; slideIn(el('#gd-moves'), 40);
      if (n === 'Threats') { talk('There’s the move you just wrote about. This is how you spot a <b>habit</b>, instead of one bad move.'); ready(); } else talk(`Those are the moves behind ${n}. Now try <b>Threats</b>, your lowest one.`);
    });
  }

  /* ---------- 6. Save your work ---------- */
  function save() {
    thought(); const file = 'Chess Analysis - Loss, Opponent ' + FOE;
    scene(`<div class="gd-desk"><div class="gd-slip"><p class="lab">3… Nf6</p><p class="mine-text">${esc(note().t.trim())}</p></div></div>`,
      `${says('Last step. Right now your thoughts are loose notes. Press <b>Compile</b> to turn the game into a document.')}<div class="gd-form"><div class="gd-folder"><button id="gd-fold" aria-label="Your saved documents" aria-expanded="false" disabled>${Folder.SHAPE}</button><p class="soft" id="gd-fold-text">Your folder is empty</p></div><button class="primary" id="gd-compile">${ICON.doc}Compile</button></div>${foot('Finish')}`, 'gd-save');
    const b = el('#gd-compile'), desk = el('.gd-desk'), fold = el('#gd-fold'); point(b); let step = 0;
    b.onclick = async () => {
      const me = run; Sound.play('tap');
      if (!step++) {
        point(null); b.disabled = true; const slip = el('.gd-slip'); if (!calm()) await slip.animate([{ transform: 'none', opacity: 1 }, { transform: 'scale(.8) translateY(-40px)', opacity: 0 }], { duration: 380, easing: 'ease-in', fill: 'forwards' }).finished; if (me !== run) return;
        const night = document.documentElement.dataset.mode === 'dark', doc = { ...mine, takeaway: 'After each of their moves, ask what it attacks.', summary: '' }; desk.innerHTML = `<div class="report ${night ? '' : 'paper'} gd-doc">${Report.html(doc, { boards: true, quiet: false, dark: night }).replace(/^[^]*?<article[^>]*>|<\/article>[^]*$/g, '')}</div>`;
        Sound.play('answer'); const d = el('.gd-doc'); if (!calm()) d.animate([{ clipPath: 'inset(0 0 100% 0 round 22px)', transform: 'translateY(-26px)' }, { clipPath: 'inset(0 0 0 0 round 22px)', transform: 'none' }], { duration: 900, easing: CURVE }); await wait(900); if (me !== run) return;
        talk('Your thought, the board and the takeaway, all in one place. Now <b>save it</b>.'); b.disabled = false; b.innerHTML = 'Save it in my folder'; point(b); return;
      }
      b.disabled = true; point(null); Sound.play('vacuum'); Folder.swallow(el('.gd-doc'), fold); await wait(760); if (me !== run) return;
      b.hidden = true; fold.disabled = false; el('#gd-fold-text').innerHTML = 'One document inside'; talk('Gone, but safe. The same folder keeps a <b>backup of all your notes</b>, by itself. Click it to look inside.'); point(fold);
      fold.onclick = () => {
        const open = el('.gd-inside'); if (open) { fold.setAttribute('aria-expanded', false); Sound.play('vacuum'); Folder.swallow(open, fold); return; }
        fold.setAttribute('aria-expanded', true); Sound.play('folder'); desk.innerHTML = `<div class="card fold-panel gd-inside"><header><h3>Your saved documents</h3><p class="soft">Chess Journal › backups</p></header><ul><li><button tabindex="-1"><i>${ICON.doc}</i><span><b>${file}</b><small>Today, just now</small></span></button></li></ul><footer><p class="safe-line"><span class="ok">${ICON.tick}</span>Notes backed up just now</p></footer></div>`;
        if (!calm()) el('.gd-inside').animate([{ opacity: 0, transform: 'translateY(-14px) scale(.92)' }, { opacity: 1, transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.3,1.3,.5,1)' }); talk('Everything stays on your computer. Click the folder again to close it.'); ready();
      };
    };
  }

  /* ---------- the end ---------- */
  function end() {
    const any = allGames().length, QA = [['Where are my notes?', 'In this browser, on this computer. If you clear your browser’s data they are gone, so choose a backup folder. That needs Chrome or Edge.'], ['Is the coach an AI?', 'No. It follows fixed rules and uses the chess engine Stockfish. It only picks up on some English words in your notes.'], ['Do I need the internet?', 'Only to import games and to load Stockfish. You can write without it.'], ['Who made this?', '<b>ryzedoesgit</b> came up with it and designed it. All the code was written by Claude, an AI (fully vibe-coded). It can make mistakes, so question the coach too.']];
    el('.gd-stage').className = 'gd-stage gd-end'; el('.gd-stage').innerHTML = `<section class="gd-bye"><h2 class="grand">Your turn</h2><p>That was the whole site: add a game, write, listen to the coach, practise, and keep it. Now do it with a game you remember.</p><div class="row"><button class="primary" id="gd-start">${any ? 'Back to my games' : 'Add my first game'}${ICON.next}</button><button class="plain" id="gd-again">${ICON.again}Play it again</button></div></section>
      <section class="gd-qa"><h3>Good to know</h3>${QA.map(([q, a]) => `<details><summary>${q}${ICON.down}</summary><p>${a}</p></details>`).join('')}</section>`;
    el('#gd-start').onclick = () => { Sound.play('tap'); close(); if (view === 'welcome') { const f = $('#name'); if (f) f.focus(); } else window.go('games'); };
    el('#gd-again').onclick = () => { mine = fresh(); go(0); }; els('summary').forEach(x => x.onclick = () => Sound.play('tap')); point(el('#gd-start'));
  }

  function close() { run++; box.close(); $('#help').focus({ preventScroll: true }); }
  function open(step = PAGE[view] || 0) {
    box = $('#guide'); if (box.open) return; mine = fresh(); at = step;
    box.innerHTML = `<header class="gd-top"><h2>Guide</h2><nav class="gd-track" aria-label="Steps">${[...STEPS, 'Your turn'].map((s, i) => `<button data-step="${i}"><i></i><span>${s}</span></button>`).join('')}<span class="gd-pawn" aria-hidden="true"><img src="chess_pieces/white-pawn.png" alt=""></span></nav><button id="gd-close">Close</button></header><div class="gd-stage"></div>`;
    box.showModal(); Sound.play('switch'); el('#gd-close').onclick = () => { Sound.play('tap'); close(); }; els('[data-step]').forEach(b => b.onclick = () => go(+b.dataset.step)); box.oncancel = e => { e.preventDefault(); close(); };
    go(step, true);
  }
  addEventListener('resize', () => { if (box && box.open) { const p = el('.gd-pawn'); p.style.transition = 'none'; paintTrack(); requestAnimationFrame(() => p.style.transition = ''); } });
  return { open, get at() { return at; } };
})();
