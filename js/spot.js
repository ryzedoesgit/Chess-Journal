/* spot.js: "Spot the threat", the second tab on the Practice page. A position from your own finished games,
   right after your opponent moved. You play THEIR next move: what would they do if you did nothing? Sometimes there is no threat.
   How a position is picked: the board says where something of yours could be taken (or where you could be checkmated),
   and Stockfish must agree that skipping your turn there would really cost you. For "no threat" it must agree that it would not. */
const SPOT_DAILY = 5;                                     // positions a day. "Do 5 more" gives another set
const Spot = (() => {
  const COSTS = 8, QUIET = 9, ALIVE = 25, AS_GOOD = 4, REST = 3, TRIES = 40;      // skipping your turn costs at least 8% winning chance with a threat. Without one it only costs the lost move, at most 9%. "No threat" is only asked while you still have at least 25%: in a lost game nothing costs much, so it would prove nothing. A missed one comes back after 3 days
  let run = null, d = null, finding = null;
  const T = () => Coach.tools, foeOf = g => g[g.side === 'w' ? 'black' : 'white'], meOf = g => g[g.side === 'w' ? 'white' : 'black'], own = g => c => c === g.side ? 'your' : 'their';
  const today = (days = 0) => { const x = new Date(); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() + days); return x.getTime(); };
  const shuffle = l => { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };

  /* ---------- finding positions ---------- */
  // The moves in one game worth asking about, best first: the ones you missed here before, then the ones you missed in the game.
  function candidates(g) {
    const { positions, played } = Chess.replay(g.moves, g.startFen || undefined), out = [];
    for (let p = 5; p <= g.moves.length; p++) {
      if (!isMine(g, p) || Chess.inCheck(positions[p - 1])) continue;
      const seen = (g.spotDone || {})[p], known = (g.spots || {})[p]; if (known && (known.skip || known.none && known.c > 100 - ALIVE + QUIET) || seen && (seen.r === 'yes' || seen.on > today(-REST))) continue;
      const s = positions[p - 1]; if (g.moves[p - 2].includes('x') && T().exchange(s, played[p - 1].to) >= 1) continue;      // you could just take back, so this is not about a threat
      const x = known ? !known.none : !!Coach.danger(s), missed = x && saidNo((g.notes[p] || {}).threat);
      out.push({ g, ply: p, threat: x, rank: (seen ? 0 : missed ? 1 : 2) + Math.random() * .9 });
    }
    return out.sort((a, b) => a.rank - b.rank);
  }
  // Stockfish looks at the position twice: with you to move, and as if you had skipped your turn. The answer is kept with the game.
  async function check({ g, ply, threat }) {
    if ((g.spots || {})[ply]) return !g.spots[ply].skip;
    const s = Chess.replay(g.moves, g.startFen || undefined).positions[ply - 1], n = T().pass(s), foe = g.side === 'w' ? 'b' : 'w';
    const now = g.evFrom === 'Stockfish' && g.ev && g.ev[ply - 1] || await Engine.position(s), then = await Engine.position(n), cost = Engine.chance(then, foe) - Engine.chance(now, foe), m = then.best ? Chess.fromSan(n, then.best) : null, c = Math.round(Engine.chance(then, foe));
    const mate = then.mate !== undefined && Math.abs(then.mate) === 1 && c === 100, wins = m && (s.b[m.to] || m.ep || m.promo) && T().profit(n, m) >= 1;
    const x = threat ? (cost >= COSTS && (mate || (wins && then.mate === undefined)) ? { best: then.best, c, ...(mate ? { mate: true } : {}) } : { skip: true })
      : cost <= QUIET && !wins && then.mate === undefined && now.mate === undefined && Engine.chance(now, foe) <= 100 - ALIVE && Engine.chance(now, foe) >= 10 && T().lineGain(n, (then.line || '').split(' ').filter(Boolean), foe) < 1 ? { none: true, c } : { skip: true };
    if (Store.games[g.id] !== g) return false;                                       // deleted, or changed in another tab
    (g.spots ||= {})[ply] = x; Store.save(g); return !x.skip;
  }
  // A new set: three or four threats and one or two positions without one, from as many different games as possible.
  async function find(tick, alive) {
    const games = allGames().filter(Learn.ready).map((g, i) => ({ g, at: i + Math.random() * 8 })).sort((a, b) => a.at - b.at).map(x => x.g), calm = Math.random() < .4 ? 2 : 1, want = { true: SPOT_DAILY - calm, false: calm }, got = [], lists = new Map();
    let checks = 0, broken = null;
    for (const most of [1, 2, SPOT_DAILY]) for (const g of games) {
      if (!lists.has(g)) { lists.set(g, candidates(g)); await new Promise(r => setTimeout(r)); }
      const list = lists.get(g);
      for (const x of list) {
        if (got.length >= SPOT_DAILY) return shuffle(got);
        if (got.filter(y => y.id === g.id).length >= most) break;
        if (x.used || !want[x.threat] || checks >= TRIES) continue;
        if (got.some(y => y.id === g.id && Math.abs(y.ply - x.ply) < 5)) continue;    // the same threat, one move later
        const fresh = !(g.spots || {})[x.ply]; if (fresh && broken) continue;
        x.used = true; let ok = false; try { ok = await check(x); } catch (e) { broken = e; } if (fresh) checks++;
        if (!alive()) return null;
        if (ok) { got.push({ id: g.id, ply: x.ply }); want[x.threat]--; tick(got.length); }
      }
    }
    if (!got.length && broken) throw broken;
    return shuffle(got);
  }

  /* ---------- today's set ---------- */
  const saved = () => { const x = Store.settings.spotDay; return x && x.on === today() ? { on: x.on, list: x.list.filter(y => Store.games[y.id] && (Store.games[y.id].spots || {})[y.ply]) } : null; };
  const keep = () => Store.set('spotDay', { on: today(), list: run.list });
  function start() {
    const x = saved(); if (!x || !x.list.length) return more();
    run = x; run.at = run.list.findIndex(y => !y.r); if (run.at < 0) return finish(true); next();
  }
  async function more() {
    if (!allGames().some(Learn.ready)) return page('Nothing to spot yet', 'Finish analysing a game first. This then shows you positions from it and asks what your opponent wanted.', '<button class="primary" id="s-games">Choose a game</button>');
    const me = finding = {}; d = null; run = { at: 0, list: [] };
    const alive = () => finding === me && view === 'practice', tick = n => { const b = $('#find-bar'); if (b) b.style.width = n / SPOT_DAILY * 100 + '%'; };
    page('Finding positions', 'Stockfish is looking through your finished games.', '<div class="line"><i id="find-bar" style="width:0"></i></div>');
    let list; try { list = await find(tick, alive); } catch (e) { if (alive()) page('I can’t look for positions right now', 'Stockfish needs the internet to check them. Your own mistakes work without it.', '<button class="primary" id="s-retry">Try again</button>'); return; }
    if (!alive()) return; finding = null;
    if (!list.length) return page('You have done them all', 'Every threat in your finished games is done. Finish analysing another game and new ones appear. Any you missed come back after a few days.', '<button class="primary" id="s-games">Choose a game</button>');
    run = { at: 0, list }; keep(); next(); slideIn($('.practice'), 50);
  }
  function page(title, text, extra) {
    main.innerHTML = `${tabs('spot')}<div class="practice-note"><section class="card lead"><h2>${title}</h2><p class="soft">${text}</p><div class="row">${extra}</div></section></div>`; wireTabs();
    if ($('#s-games')) $('#s-games').onclick = () => { Sound.play('tap'); go('games'); }; if ($('#s-retry')) $('#s-retry').onclick = () => { Sound.play('tap'); more(); };
  }

  /* ---------- one position ---------- */
  function make({ id, ply }) {
    const g = Store.games[id], x = g.spots[ply], { positions, played } = Chess.replay(g.moves, g.startFen || undefined), s = positions[ply - 1], n = T().pass(s);
    return { g, ply, s, n, none: !!x.none, mate: !!x.mate, chance: x.c, best: x.none ? null : Chess.fromSan(n, x.best), positions, played, last: played[ply - 1], shown: positions[ply - 2], flip: g.side === 'b', pick: -1, tries: 0, hinted: false, more: false, done: false, busy: true, arrows: [], note: null };
  }
  function next() { d = make(run.list[run.at]); paint(); const me = d; draw();
    setTimeout(() => { if (d !== me) return; d.shown = d.s; draw(); Board.animate($('#board'), { before: d.positions[d.ply - 2], after: d.s, m: d.last, flip: d.flip, time: SLIDE }); setTimeout(() => { if (d === me) Sound.forMove(d.g.moves[d.ply - 2]); }, SLIDE * .82); setTimeout(() => { me.busy = false; }, SLIDE); }, 800); }
  // The switch between the two ways to practise. It sits in the same place on every Practice screen, above everything else.
  let was = 'mine';
  const tabs = on => `<div class="way"><div class="seg modes2" role="tablist"><span class="glider" aria-hidden="true"></span><button role="tab" data-way="mine" aria-selected="${on === 'mine'}">My mistakes</button><button role="tab" data-way="spot" aria-selected="${on === 'spot'}">Spot the threat</button></div></div>`;
  function wireTabs() {
    const box = $('.modes2'); if (!box) return; const on = $('[aria-selected=true]', box); glideTo($('.glider', box), $(`[data-way=${was}]`, box), true); if (was !== on.dataset.way) { was = on.dataset.way; setTimeout(() => { if (on.isConnected) glideTo($('.glider', box), on); }, 50); }
    $$('[data-way]', box).forEach(b => b.onclick = () => { if (b.getAttribute('aria-selected') === 'true') return; Sound.play('switch'); if (b.dataset.way === 'spot') { drill = null; start(); } else { leave(); showPractice(); } slideIn($('#main').lastElementChild, b.dataset.way === 'spot' ? 50 : -50); });
  }
  const MARK = { get yes() { return ['yes', ICON.tick]; }, get hint() { return ['help', ICON.dash]; }, get no() { return ['no', ICON.cross]; } };      // a hint sits between right and wrong
  const dots = () => `<div class="beads" aria-label="${run.at + 1} of ${run.list.length}">${run.list.map((x, i) => `<i class="${!x.r ? (i === run.at ? 'at' : '') : MARK[x.r][0]}">${!x.r ? '' : MARK[x.r][1]}</i>`).join('')}</div>`;
  function paint() {
    const { g } = d, seat = p => `<div class="seat"><b>${esc(p.name)}</b>${p.rating ? `<span class="rating">${p.rating}</span>` : ''}</div>`, who = esc(foeOf(g).name);
    main.innerHTML = `${tabs('spot')}<div class="practice">${seat(foeOf(g))}<header><p class="soft">${run.at + 1} of ${run.list.length}</p></header>
      <div class="boardrow"><div id="board"></div></div>
      <section class="card lead drill spot"><div class="drill-body"><p class="eyebrow">Opponent: ${who} · Move ${d.s.full}</p>
        <h3 class="grand">What does ${who} want?</h3>
        <p>They just played <b class="san">${esc(g.moves[d.ply - 2])}</b>. If you did nothing, what would they play next?</p>
        <div id="spot-mid"><div id="turn-box"></div><div id="drill-note" role="status"></div></div></div><div class="row" id="drill-buttons"></div>${dots()}</section>${seat(meOf(g))}</div>`;
    wireTabs(); note(); draw(); grab();
  }
  function draw() {
    const box = $('#board'); if (!box || !d || view !== 'practice') return;
    const hints = d.pick >= 0 && !d.done ? [...new Set(Chess.moves(d.n).filter(m => m.from === d.pick).map(m => m.to))] : [];
    box.innerHTML = Board.svg(d.shown, { flip: d.flip, last: d.shown === d.positions[d.ply - 2] ? d.played[d.ply - 2] : d.last, arrows: d.arrows, pick: d.done ? -1 : d.pick, dots: hints, label: 'What does your opponent want to do?' });
  }
  function note() {
    if (!$('#drill-note')) return;
    const n = d.note, el = $('#drill-note'), they = d.g.side === 'w' ? 'Black' : 'White', long = n && d.done && n.lines.length > 1;
    // You move THEIR pieces here, so say the colour, with their king next to it.
    $('#turn-box').hidden = d.done; $('#turn-box').innerHTML = `<i class="${they}"><img src="${Board.file(they === 'White' ? 'K' : 'k')}" alt=""></i><div><b>Play ${they}’s next move</b><span>You were ${they === 'White' ? 'Black' : 'White'} in this game</span></div>`;
    el.className = n ? n.kind : ''; el.innerHTML = n ? `<b>${esc(n.title)}</b>${(long && !d.more ? n.lines.slice(0, 1) : n.lines).map(t => `<p>${t}</p>`).join('')}${long && !d.more ? '<button class="plain" id="s-more">Explain it further</button>' : ''}` : '';
    if ($('#s-more')) $('#s-more').onclick = () => { Sound.play('tap'); d.more = true; glideHeight($('#spot-mid'), note); $('#s-next').focus({ preventScroll: true }); };
    $('#drill-buttons').innerHTML = d.done ? `<button class="primary" id="s-next">${run.at + 1 < run.list.length ? 'Next' : 'See how you did'}</button><button class="plain" id="s-open">Open the game here</button>` : `<button id="s-none">There is no threat</button>${d.hinted ? '' : '<button class="plain" id="s-hint">Give me a hint</button>'}`;
    if (d.done) { $('#s-next').onclick = () => { Sound.play('switch'); if (++run.at < run.list.length) { next(); slideIn($('.practice'), 50); } else finish(); }; $('#s-next').focus({ preventScroll: true }); $('#s-open').onclick = () => { Sound.play('switch'); const { g, ply } = d; leave(); openGame(g.id); cur.at = canVisit(ply) ? ply : null; go('analyse'); }; }
    else { $('#s-none').onclick = () => { if (!d.busy) (d.none ? right : wrong)(null); }; if ($('#s-hint')) $('#s-hint').onclick = hint; }
  }
  // The same kind of hint either way, so it does not tell you whether there is a threat.
  function hint() {
    if (d.busy) return; Sound.play('tap'); d.hinted = true; const sq = d.none ? d.last.to : d.best.from;
    say('hint', `Look at their ${T().NAME[T().type(d.s.b[sq])]} on ${Chess.name(sq)}.`, ['What does it attack?']); d.pick = sq; draw();
  }
  function say(kind, title, lines) { d.note = { kind, title, lines }; glideHeight($('#spot-mid'), note); }
  // What the threat costs, in plain words.
  function want(x) {
    const at = i => x.n.b[i] ? T().NAME[T().type(x.n.b[i])] : '', a = at(x.best.from), sq = Chess.name(x.best.to), v = x.best.ep ? 'pawn' : at(x.best.to), z = Chess.make(x.n, x.best);
    if (x.mate) return [`Their ${a} ${v ? `takes your ${v} on ${sq} and gives` : `goes to ${sq} and gives`} checkmate.`, 'So stopping that came before everything else.'];
    const back = T().exchange(z, x.best.to) > 0; if (!v) return [`Their pawn gets to ${sq} and becomes a queen.`, back ? 'You can take it, but it costs you something.' : 'You can’t take it.'];
    return [`Their ${a} takes your ${v} on ${sq}${back ? '' : ' for free'}.`, !back ? 'You can’t take back.' : T().worth(x.n.b[x.best.to] || 'p') > T().worth(x.n.b[x.best.from]) ? `You can take back, but then you lose a ${v} for a ${a}.` : 'You can take back, but they attack it with more pieces than you defend it with.'];
  }
  function facts() {
    const { g, ply } = d, said = ((g.notes[ply] || {}).threat || '').trim(), e = g.ev && g.ev[ply - 1], b = e && e.best ? Chess.fromSan(d.s, e.best) : null, does = b ? T().does(d.s, b, own(g), (e.line || '').split(' ')).slice(0, 1) : [], out = [];
    if (said === 'No' || said === 'Yes') out.push(`<span class="soft">In the game you said there was ${said === 'No' ? 'no' : 'a'} threat.</span>`); else if (said) out.push(`<span class="soft">In the game you wrote:</span> <b class="mine-text">${esc(said)}</b>`);
    if (!d.none && b) out.push(`<span class="soft">The best answer was</span> <b class="good-move">${esc(e.best)}</b>${does.length ? `<span class="soft">. It ${esc(does[0])}.</span>` : ''}`);
    return out;
  }
  function end(ok) {
    const x = run.list[run.at]; d.done = true; d.busy = false; d.pick = -1; x.r = !ok ? 'no' : d.hinted ? 'hint' : 'yes'; keep(); (d.g.spotDone ||= {})[d.ply] = { r: x.r, on: today() }; saveNow(d.g);
    const row = $('.beads'); if (row) row.outerHTML = dots(); if (!d.none) d.arrows = [{ m: d.best, colour: '#e5484d' }]; d.shown = d.s; draw();
  }
  function right(also) {
    const first = !d.tries, san = d.none ? '' : Chess.toSan(d.n, d.best); Sound.play('finished');
    end(first); say('right', d.none ? 'Right, there is no threat' : also ? `${also} works too` : `Yes, ${san}`, [...(d.none ? ['Nothing of yours can be taken for free.', 'So you were free to follow your own plan.'] : [...(also ? [`Stockfish’s first choice was ${esc(san)}.`] : []), ...want(d).map(esc)]), ...facts()]);
  }
  function wrong(san) {
    d.tries++; Sound.play('locked');
    if (d.tries >= 2) { end(false); return say('miss', d.none ? 'There was no threat this time' : `It was ${Chess.toSan(d.n, d.best)}`, [...(d.none ? ['Nothing of yours can be taken for free.', 'Not every move is a threat!'] : want(d).map(esc)), ...facts()]); }
    say('miss', san ? `${san} isn’t it` : 'There is one. Look again', [san ? 'Is there something better for them, or no threat at all?' : 'Go over their pieces one at a time. What does each one attack?']);
  }
  // Your guess counts when it is the threat, or when Stockfish says it is just as strong.
  async function guess(from, to) {
    const m = Chess.moves(d.n).filter(x => x.from === from && x.to === to).sort((a, b) => (b.promo === 'q') - (a.promo === 'q'))[0]; d.pick = -1; if (!m) return draw();
    const san = Chess.toSan(d.n, m), me = d; d.busy = true; d.shown = Chess.make(d.n, m); draw(); Board.animate($('#board'), { before: d.n, after: d.shown, m, flip: d.flip, time: 320 });
    const same = !d.none && m.from === d.best.from && m.to === d.best.to, wait = new Promise(r => setTimeout(r, 750));
    if (same) { await wait; if (d === me) right(); return; }
    say('wait', 'Checking that move…', []); let e = null; try { e = await Engine.position(d.shown); } catch { /* no internet */ } await wait; if (d !== me) return;
    const foe = d.g.side === 'w' ? 'b' : 'w';
    if (!e) say('hint', 'I can’t check that move', ['Stockfish needs the internet to judge it. This does not count as a miss.']);
    else if (!d.none && (d.mate ? e.mate === 0 : Engine.chance(e, foe) >= d.chance - AS_GOOD)) return right(san);
    else wrong(san);
    if (!d.done) { d.shown = d.s; d.busy = false; draw(); }
  }
  function grab() {
    const box = $('#board'), me = d;
    box.onpointerdown = e => {
      if (d !== me || d.done || d.busy) return; const { sq } = Board.under(box, e, d.flip); if (sq < 0) return;
      if (Chess.colour(d.n.b[sq]) !== d.n.turn) { if (d.pick >= 0) guess(d.pick, sq); return; }
      d.pick = sq; draw(); e.preventDefault(); const img = $(`[data-sq="${sq}"]`, box), [cx, cy] = Board.corner(sq, d.flip); img.parentNode.appendChild(img); let moved = false;
      const drag = ev => { const p = Board.under(box, ev, d.flip); moved ||= Math.hypot(p.x - cx - 22.5, p.y - cy - 22.5) > 14; if (moved) img.style.transform = `translate(${p.x - cx - 22.5}px,${p.y - cy - 22.5}px)`; };
      const drop = ev => { removeEventListener('pointermove', drag); removeEventListener('pointerup', drop); if (d !== me) return; const to = Board.under(box, ev, d.flip).sq; if (moved && to !== sq) guess(sq, to); else if (moved) draw(); };
      addEventListener('pointermove', drag); addEventListener('pointerup', drop);
    };
  }

  /* ---------- how you did ---------- */
  function finish(again) {
    const got = r => run.list.filter(x => x.r === r).length, n = got('yes'), helped = got('hint'), all = run.list.length; d = null; if (!again) Sound.play('finished');
    main.innerHTML = `${tabs('spot')}<div class="spot-end"><section class="card lead"><p class="eyebrow">${all === 1 ? 'Done for today' : `Your ${all} for today are done`}</p><h2 class="grand">You spotted <strong>${n} of ${all}</strong>${helped ? `<span>and ${helped} with a hint</span>` : ''}</h2><p class="soft">${n === all ? 'You saw every one, first time. Now do the same in your next game: ask it after each of their moves.' : 'Ask the same question after each of their moves in your next game: what do they want?'}</p>
      <ul>${run.list.map(x => { const y = make(x); return `<li><i class="${MARK[x.r][0]}">${MARK[x.r][1]}</i><b class="${y.none ? '' : 'san'}">${y.none ? 'No threat' : esc(Chess.toSan(y.n, y.best))}</b><span class="soft">${esc(y.none ? 'Nothing of yours was in danger.' : want(y)[0])}</span><small>${esc(foeOf(y.g).name)}</small></li>`; }).join('')}</ul>
      <div class="row"><button class="primary" id="s-again">Do ${SPOT_DAILY} more</button><button id="s-mine">Back to my mistakes</button></div></section></div>`;
    wireTabs(); $('#s-again').onclick = () => { Sound.play('switch'); more(); }; $('#s-mine').onclick = () => { Sound.play('switch'); leave(); showPractice(); }; slideIn($('.spot-end'), 50);
  }
  function leave() { run = d = finding = null; }
  return { start, tabs, wireTabs, leave, candidates, check, find, get on() { return !!run; }, get now() { return d; }, guess };
})();
