/* practice.js: the Practice screen. It puts you back in front of your own mistakes, before you made them,
   and asks for a better move. What comes up and when is decided in learn.js. */
const STAGES = ['New', 'Learning', 'Improving', 'Nearly there', 'Mastered'];      // one for each piece, pawn to queen
let drill = null;                 // the mistake on the board right now
let drillFirst = null;            // picked one on the home or Progress page? Start with that
let drillFrom = null;             // just finished a game? Practise that one first
let checking = null;              // { done, total } while Stockfish looks through finished games

function showPractice() {
  Spot.leave();
  const all = Learn.everything(), due = Learn.due(all), unchecked = allGames().filter(g => g.side && !g.ev && progress(g).complete);
  if (drill && !Store.games[drill.g.id]) drill = null;
  if (drill && drill.bonus && drill.done && !drill.fresh) drill = null;      // a finished bonus does not come back by itself
  if (drill) drill.fresh = false;
  const from = drillFrom && Store.games[drillFrom];
  if (from && !from.ev && !checking) checkGames([from]);                // you just finished this one, so look at it straight away
  if (checking) return practiceMessage('Checking your games', `Stockfish is looking for your mistakes. ${checking.of > 1 ? `Game ${checking.at} of ${checking.of}.` : ''}`, `<div class="line"><i id="check-bar" style="width:${checking.part * 100}%"></i></div>`);
  if (drillFirst) { const x = drillFirst; drillFirst = null; return startDrill(x, !!x.early); }
  if (drill) return paintDrill();
  if (drillFrom) drillList = null;                       // a finished game goes before a list you left halfway
  if (drillList) { const x = drillList.all[++drillList.at]; if (x && Store.games[x.g.id]) return startDrill(x, x.early); drillList = null; }
  const next = due.find(x => x.g.id === drillFrom) || Learn.today(all)[0];
  // You asked for this game's mistakes, but none are due yet: start with one of them anyway.
  const asked = drillFrom && !(next && next.g.id === drillFrom) && all.find(x => x.g.id === drillFrom && !Learn.learned(x));
  if (asked) { drillFrom = null; return startDrill(asked, true); }
  if (next) return startDrill(next);
  drillFrom = null;
  const done = all.filter(Learn.learned).length, later = all.filter(x => !Learn.learned(x)).sort((a, b) => Learn.status(a).due - Learn.status(b).due);
  const check = unchecked.length ? `<button class="primary" id="check">Check ${plural(unchecked.length, 'finished game')} for mistakes</button>` : '';
  if (all.length) donePage(all, later, done, check, due.length);
  else practiceMessage(unchecked.length ? 'Ready to find your mistakes' : 'Nothing to practise yet',
    unchecked.length ? 'Stockfish will look through the games you have finished and bring your mistakes here.' : 'Finish analysing a game first. Your mistakes from it will come here as puzzles, so you can find the better move yourself.', check || '<button class="primary" id="to-games">Choose a game</button>');
  if ($('#check')) $('#check').onclick = () => { Sound.play('tap'); checkGames(unchecked); };
  if ($('#to-games')) $('#to-games').onclick = () => go('games');
}
/* ---------- nothing left for today: what your games say to do next ---------- */
const LOW = {                                             // the weakest skill, in words
  Opening: (ok, n) => [`${ok} of your ${n} opening moves were good`, 'find a better opening move'], Middlegame: (ok, n) => [`${ok} of your ${n} middlegame moves were good`, 'find a better move'],
  Endgame: (ok, n) => [`${ok} of your ${n} endgame moves were good`, 'find a better endgame move'], Threats: (ok, n) => [`You dealt with ${ok} of their ${n} threats`, 'what were they threatening?'],
  Chances: (ok, n) => [`You took ${ok} of your ${n} chances to win something`, 'what can you win?'],
};
function donePage(all, later, done, check, waiting) {
  const pic = (g, ply) => { const { positions, played } = Chess.replay(g.moves, g.startFen || undefined); return Board.svg(positions[ply], { flip: g.side === 'b', last: played[ply], label: 'A position from your game' }); };
  const count = Learn.RANKS.map((_, i) => all.filter(x => Learn.status(x).level === i).length), back = later.length ? whenBack(Learn.status(later[0]).due) : '', first = later.filter(x => whenBack(Learn.status(x).due) === back).length;
  const cards = [], card = (small, title, board, text, button) => cards.push(`<section class="card sug ${cards.length ? '' : 'lead'}"><p class="eyebrow">${small}</p><h3>${title}</h3><div class="sug-b">${board}</div>${text}${button.replace('CLASS', cards.length ? '' : 'primary')}</section>`);

  const skill = Learn.skills(), low = skill.known && skill.list.find(x => x.name === skill.low), next = low && Learn.drillFor(low.name);
  if (next) {
    const [title, ask] = LOW[low.name](low.ok, low.n), full = Chess.replay(next.g.moves, next.g.startFen || undefined).positions[next.ply - 1].full;
    card('Your weakest skill', title, pic(next.g, next.ply - 1), `${low.n <= 20 ? `<p class="dots" aria-hidden="true">${'<i class="y"></i>'.repeat(low.ok)}${'<i></i>'.repeat(low.n - low.ok)}</p>` : `<div class="line"><i style="width:${low.ok / low.n * 100}%"></i></div>`}<p class="soft">So practise one you missed. Move ${full} against ${esc(versus(next.g).replace('Opponent: ', ''))}: ${ask}</p>`, '<button class="CLASS" id="sug-drill">Practise this one</button>');
  }
  const op = Openings.suggest();
  if (op) card('Your opening', op.why, Openings.board(op.o), `<p class="soft">So learn the <b>${op.o.name}</b>. Play ${Openings.inWords(op.o)}. ${op.o.why || ''}</p>`, `<a class="btn CLASS" href="${op.o.url}" target="_blank" rel="noopener">Learn it on Lichess ${ICON.out}</a>`);
  const half = allGames().find(g => Store.hasWriting(g) && !progress(g).complete), w = half ? null : Learn.worth(), g = half || (w && w.g);
  if (g) { const p = progress(g), who = esc(versus(g).replace('Opponent: ', '')); card('Your next game', half ? p.done ? `Your game against ${who} is not finished yet` : `You have started your game against ${who}` : `A game against ${who} is still waiting`, pic(g, g.moves.length), `<p class="soft">${half ? `So ${p.done ? 'finish it' : 'carry on'}. ${p.done} of ${plural(p.total, g.key ? 'key moment' : 'move')} written so far.` : `So analyse it next. ${w.mate ? `You were checkmated in ${w.moves} moves and haven’t looked at why yet.` : `You lost it in ${w.moves} moves and haven’t looked at why yet.`}`}</p>`, `<button class="CLASS" id="sug-game">${half ? 'Carry on' : 'Start analysis'}</button>`); }

  const bonus = Learn.bonuses().filter(x => !x.solved);
  main.innerHTML = `${Spot.tabs('mine')}<div class="done-p" style="--n:${Math.max(1, cards.length)}"><section class="card lead top-c"><div><h2>${later.length ? 'That’s everything for today' : 'Every mistake mastered'}</h2>
      <p class="soft">${waiting ? `You practised ${Learn.doneToday()} today. ${waiting === 1 ? 'One more is' : `${waiting} more are`} waiting, and ${waiting === 1 ? 'it' : 'they'} can wait until tomorrow.` : !later.length ? `You found the better move for all ${all.length}. Analyse another game to add more.` : first === all.length ? `${all.length === 1 ? 'Your mistake comes' : `All ${all.length} of your mistakes come`} back ${back}.` : `${plural(first, 'mistake')} ${first === 1 ? 'comes' : 'come'} back ${back}. ${done ? `You have mastered ${done} of ${all.length}.` : ''}`}</p>${waiting ? `<button id="more-today">Do ${Math.min(waiting, Learn.DAILY)} more now</button>` : ''}${check}</div>
      <ol class="ladder">${Learn.RANKS.map((r, i) => `<li class="${count[i] ? 'has' : ''}">${piece(r)}<b>${count[i]}</b><small>${STAGES[i]}</small></li>`).join('')}</ol></section>
    ${cards.length || bonus.length ? `<header class="because"><h3>${cards.length ? 'Based on your games, try these next' : ''}</h3>${bonus.length ? `<button id="sug-bonus"><span class="chip near">Bonus</span>${bonus.length === 1 ? 'Beat one of your own good moves' : `Beat your own good moves (${bonus.length})`}${ICON.next}</button>` : ''}</header>` : ''}${cards.join('')}</div>`;
  const on = (id, f) => { if ($(id)) $(id).onclick = () => { Sound.play('switch'); f(); paintTop(); scrollTo(0, 0); slideIn($('.practice, .cmp'), 50); }; };
  Spot.wireTabs(); on('#more-today', () => { Learn.moreToday(); showPractice(); }); on('#sug-drill', () => startDrill(next, next.early)); on('#sug-bonus', () => startDrill(bonus[0]));
  if ($('#sug-game')) $('#sug-game').onclick = () => { Sound.play('switch'); go('analyse', g.id); };
}

/* ---------- bonus: your good move beside the engine's ---------- */
let bothAt = { you: 0, best: 0 };                         // how far each board has been played
// From the coach review: both moves at once, with nothing to guess.
function showBoth(g, ply) { const x = Learn.bonuses().find(b => b.g === g && b.ply === ply); if (!x) return; drill = { ...drillOf(x), done: true, found: x.best, review: true, fresh: true }; drill.note = { kind: 'right', title: `Why ${x.best}?`, text: pointOf(drill) }; go('practice'); }
// Why the best move is good, in words.
function pointOf(d) {
  const e = d.g.ev[d.ply - 1], line = (e.line || d.best).split(' '), plan = Coach.idea(d.s, d.best);
  return [Coach.review({ before: d.s, san: d.best, a: e, b: e, best: line, reply: line.slice(1), verdict: { name: '' }, side: d.g.side, prev: d.prev }).why, plan && plan.text, Coach.tools.escapes(d.s, d.g.moves[d.ply - 1], line, ((d.g.ev[d.ply] || {}).line || '').split(' ').filter(Boolean))].filter(Boolean).join(' ') || `It keeps your winning chances at about ${Math.round(d.before)}%.`;
}
function bothLines() {
  const d = drill, words = e => ((e && e.line) || '').split(' ').filter(Boolean), s2 = d.positions[d.ply], reply = words(d.g.ev[d.ply])[0] || Coach.likely(s2)[0], plan = Coach.idea(d.s, d.best);
  return { you: [d.g.moves[d.ply - 1], reply].filter(Boolean), best: d.found && d.found !== d.best ? [d.found] : (plan && plan.line) || Lesson.tidy(d.s, words(d.g.ev[d.ply - 1]).slice(0, 5)), plan };
}
function paintBoth() {
  const d = drill, { g } = d, game = g.moves[d.ply - 1], pct = n => Math.round(n) + '%', who = esc(versus(g).replace('Opponent: ', '')), open = d.done;
  const steps = k => `<div class="steps"><button data-side="${k}" data-by="-1" aria-label="One move back">${ICON.back}</button><button data-side="${k}" data-by="1" aria-label="One move on">${ICON.next}</button><p data-said="${k}"></p></div>`;
  main.innerHTML = `<div class="cmp"><header><h2>${open ? 'Your move and the engine’s' : 'Can you beat your own move?'}</h2><p class="soft">Opponent: ${who} · Move ${d.s.full}${open ? ' · Step through both with the arrows.' : ''}</p></header>
    <section class="card"><header class="split"><h3><span class="san">${esc(game)}</span> <small>you played this</small></h3><b class="pc">${pct(d.after)}</b></header><div class="cmp-b" id="you-board"></div>${steps('you')}</section>
    <section class="card lead"><header class="split"><h3>${open ? `<span class="good-move">${esc(d.found)}</span> <small>${d.found === d.best ? 'the engine’s move' : 'your new move'}</small>` : 'Something even better <small>your turn</small>'}</h3><b class="pc">${open ? pct(d.found === d.best ? d.before : d.foundChance) : '?'}</b></header><div class="cmp-b" id="board"></div>${open ? steps('best') : `<div class="steps"><p>Find it on this board. You have the ${g.side === 'w' ? 'white' : 'black'} pieces.</p></div>`}</section>
    <aside><section class="card"><span class="chip ${d.review ? 'good' : 'near'}">${d.review ? 'Good move' : 'Bonus'}</span><p>${esc(game)} was a good move. You were still clearly winning, so it isn’t a mistake${open ? '.' : ', but there was something stronger.'}</p><div id="drill-note" role="status"></div><div class="stack" id="drill-buttons"></div></section></aside></div>`;
  bothAt = open ? { you: 1, best: 1 } : { you: 0, best: 0 }; const lines = bothLines();      // once you have answered, both moves stay on the board
  const draw = k => {
    const line = lines[k], n = bothAt[k]; let s = d.s, m = d.played[d.ply - 1], before = s; for (let i = 0; i < n; i++) { before = s; m = Chess.fromSan(s, line[i]); s = Chess.make(s, m); }
    const box = $(k === 'you' ? '#you-board' : '#board'); box.innerHTML = Board.svg(s, { flip: d.flip, last: m, arrows: n ? [] : [{ m: Chess.fromSan(d.s, line[0]), colour: k === 'you' ? '#d9a016' : '#2f8f5b' }], badge: n !== 1 ? '' : k === 'you' ? 'Good' : line[0] === d.best ? 'Best' : 'Good', label: n ? 'After ' + line[n - 1] : 'Before your move' });      // the engine's mark sits on the move itself, not on the replies
    $(`[data-said=${k}]`).innerHTML = n ? Lesson.caption(d.s, line, n - 1, g.side) : k === 'you' ? 'Your move.' : 'The engine’s move.';
    $$(`[data-side=${k}]`).forEach(b => b.disabled = +b.dataset.by < 0 ? !n : n === line.length); return { box, before, s, m };
  };
  draw('you'); if (open) draw('best');
  $$('[data-side]').forEach(b => b.onclick = () => {
    const k = b.dataset.side, by = +b.dataset.by, old = draw(k); bothAt[k] += by; const now = draw(k), x = by > 0 ? now : old;
    Board.animate(now.box, { before: x.before, after: x.s, m: x.m, flip: d.flip, time: SLIDE, back: by < 0 }); const san = lines[k][bothAt[k] - 1]; setTimeout(() => by > 0 ? Sound.forMove(san) : Sound.play('move'), SLIDE * .82);
  });
  paintDrillNote(); if (!open) { drawDrill(); grabPieces(); }
}

// Go straight to one mistake, from the home or Progress page.
function practise(x) { drill = null; drillList = null; drillFirst = x; go('practice'); }
// Several in a row, from a slice or bar on the Progress page.
let drillList = null;             // { name, all, at }
function practiseAll(all, name) { practise(all[0]); drillList = { name, all, at: 0 }; if ($('#drill-count')) $('#drill-count').textContent = drillCount(); }
const whenBack = t => { const days = Math.round((new Date(t).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 864e5); return days <= 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`; };
function practiceMessage(title, text, extra) {
  main.innerHTML = `${Spot.tabs('mine')}<div class="practice-note"><section class="card lead"><h2>${title}</h2><p class="soft">${text}</p><div class="row">${extra || ''}</div></section></div>`; Spot.wireTabs();
}
async function checkGames(list) {
  checking = { at: 1, of: list.length, part: 0 };
  if (view === 'practice' && !Spot.on) showPractice();
  try {
    for (const [i, g] of list.entries()) {
      checking.at = i + 1; if (view === 'practice' && i && !Spot.on) showPractice();
      await evaluateGame(g, (d, t) => { checking.part = (i + d / t) / list.length; const bar = $('#check-bar'); if (bar) bar.style.width = checking.part * 100 + '%'; });
    }
  } catch (e) { drillFrom = null; refuse(e.message); }
  if (drillFrom && Store.games[drillFrom] && !Store.games[drillFrom].ev) drillFrom = null;
  checking = null;
  if (view === 'practice' && !Spot.on) showPractice();
  paintTop();
}

/* ---------- one mistake ---------- */
function drillOf(x, early = false) {
  const { g, ply } = x, { positions, played } = Chess.replay(g.moves, g.startFen || undefined);
  return { ...x, positions, played, early, s: positions[ply - 1], flip: g.side === 'b', shown: positions[ply - 1], last: played[ply - 1], prev: ply > 1 && g.moves[ply - 2].includes('x') ? played[ply - 1].to : -1, pick: -1, misses: 0, helped: false, done: false, busy: false, note: null, arrows: [], badge: '' };
}
function startDrill(x, early = false) {
  drill = drillOf(x, early); const { g, ply, positions, played } = drill;
  paintDrill();
  if (ply > 1) {                                          // play your opponent's last move, so you see what you were answering
    const d = drill; d.shown = positions[ply - 2]; d.last = played[ply - 2]; d.busy = true; drawDrill();
    setTimeout(() => {
      if (drill !== d) return;
      d.shown = d.s; d.last = played[ply - 1];
      if (view === 'practice') { drawDrill(); Board.animate($('#board'), { before: positions[ply - 2], after: d.s, m: played[ply - 1], flip: d.flip, time: SLIDE }); setTimeout(() => Sound.forMove(g.moves[ply - 2]), SLIDE * .82); }
      setTimeout(() => { d.busy = false; }, SLIDE);
    }, 900);
  }
}
function paintDrill() {
  Threats.stop(); if (drill.bonus) return paintBoth();
  const d = drill, { g, ply } = d, thought = (g.notes[ply] || {}).t || '', foe = g[g.side === 'w' ? 'black' : 'white'], me = g[g.side === 'w' ? 'white' : 'black'];
  const seat = p => `<div class="seat"><b>${esc(p.name)}</b>${p.rating ? `<span class="rating">${p.rating}</span>` : ''}</div>`;
  main.innerHTML = `${Spot.tabs('mine')}<div class="practice">${seat(foe)}<header><p class="soft" id="drill-count">${drillCount()}</p></header>
    <div class="boardrow"><div id="board"></div></div>
    <section class="card lead drill"><div class="drill-body"><p class="eyebrow">${Review.reviewed(g, ply) ? 'From your coach review · ' : ''}${esc(versus(g))}${g.date && !Review.reviewed(g, ply) ? ' · ' + Report.dateText(g.date) : ''}</p>
        <h3>Move ${d.s.full}. You played <span class="san">${esc(g.moves[ply - 1])}</span>${Review.hardChip(Review.item(g, ply))}</h3>
        ${thought.trim() ? `<div class="you"><p class="lab">What you thought</p><p class="mine-text">${esc(thought.trim())}</p></div>` : ''}
        <div id="drill-intro">${drillIntro()}</div>
        <div id="drill-note" role="status"></div><div id="drill-scare"></div></div>
      <div class="row" id="drill-buttons"></div>
      <div class="mastery"><header><p class="eyebrow">Your mastery</p><button id="rank-help" aria-expanded="false" aria-label="How mastery works">?</button><p class="soft small" id="rank-step"></p><p id="rank-text" role="status"></p></header>
        <p class="soft small" id="rank-how" hidden>Every mistake starts as a pawn. Find the better move on your first try, without help, and it moves up one piece. Reach the queen and you have mastered it.</p>
        <ol class="ranks">${Learn.RANKS.map((r, i) => `<li>${piece(r)}<b>${STAGES[i]}</b></li>`).join('')}</ol></div></section>
    ${seat(me)}</div>`;
  $('#rank-help').onclick = () => { Sound.play('tap'); const h = $('#rank-how'); h.hidden = !h.hidden; $('.ranks').hidden = !h.hidden; $('#rank-help').setAttribute('aria-expanded', !h.hidden); };
  Spot.wireTabs(); paintRanks(); paintDrillNote(); drawDrill(); grabPieces();
}
// Pick a piece up, or click it and then a square.
function grabPieces() {
  const d = drill, box = $('#board');
  box.onpointerdown = e => {
    if (d.done || d.busy) return;
    const { sq } = Board.under(box, e, d.flip); if (sq < 0) return;
    const own = Chess.colour(d.s.b[sq]) === d.s.turn;
    if (!own) { if (d.pick >= 0) tryTo(d.pick, sq, false); return; }
    d.pick = sq; drawDrill(); e.preventDefault();
    const img = $(`[data-sq="${sq}"]`, box), [cx, cy] = Board.corner(sq, d.flip); img.parentNode.appendChild(img);
    let moved = false;
    const drag = ev => { const p = Board.under(box, ev, d.flip); moved ||= Math.hypot(p.x - cx - 22.5, p.y - cy - 22.5) > 14; if (moved) img.style.transform = `translate(${p.x - cx - 22.5}px,${p.y - cy - 22.5}px)`; };
    const drop = ev => {
      removeEventListener('pointermove', drag); removeEventListener('pointerup', drop); removeEventListener('pointercancel', drop);
      if (drill !== d || view !== 'practice') return;
      const to = Board.under(box, ev, d.flip).sq;
      if (ev.type === 'pointerup' && moved && to !== sq) tryTo(sq, to, true); else if (moved) drawDrill();
    };
    addEventListener('pointermove', drag); addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
  };
}
// Before you answer: what the game move cost. After: that move and the better one, side by side.
function drillIntro() {
  const d = drill, game = esc(d.g.moves[d.ply - 1]), pct = n => Math.round(n) + '%';
  if (!d.done) return `<p>In the game, <b>${game}</b> took your winning chances from <b>${pct(d.before)}</b> to <b>${pct(d.after)}</b>. You have the ${d.g.side === 'w' ? 'white' : 'black'} pieces. Move one on the board.</p>`;
  const row = (san, who, n, cls) => `<div class="bar-row"><span><b>${esc(san)}</b> <span class="soft">${who}</span></span><span class="meter ${cls}"><i style="width:${n}%"></i></span><b>${pct(n)}</b></div>`;
  return `${row(d.found, d.shownAnswer ? 'the best move' : 'your move now', d.foundChance, 'good')}${row(d.g.moves[d.ply - 1], 'in the game', d.after, 'old')}`;
}
function drillCount() {
  if (drillList) return `${drillList.name} · ${drillList.at + 1} of ${drillList.all.length}`;
  const all = Learn.everything(), due = Learn.today(all).length;
  return `${drill.early ? 'Extra practice' : due ? `${due} to do today` : 'None left for today'} · ${all.filter(Learn.learned).length} of ${all.length} mastered`;
}
function drawDrill() {
  const d = drill, box = $('#board'); if (!box || view !== 'practice') return;
  const dots = d.pick >= 0 && !d.done ? [...new Set(Chess.moves(d.s).filter(m => m.from === d.pick).map(m => m.to))] : [];
  box.innerHTML = Board.svg(d.shown, { flip: d.flip, last: d.last, arrows: d.arrows, badge: d.badge, pick: d.done ? -1 : d.pick, dots, label: 'Find a better move for ' + (d.g.side === 'w' ? 'White' : 'Black') });
}
function paintRanks() {
  const l = Learn.status(drill).level, list = $('.ranks'); if (!list) return;
  list.style.setProperty('--reach', l / 4 * 100 + '%');
  $$('.ranks li').forEach((li, n) => { li.className = n < l ? 'past' : n === l ? 'at' : ''; $('img', li).className = n === 4 && l === 4 ? 'gold' : ''; if (n === l) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current'); });
  $('#rank-step').textContent = `Stage ${l + 1} of 5`; $('#rank-step').hidden = !!drill.result;
  $('#rank-text').textContent = drill.result || ''; $('#rank-text').hidden = !drill.result;
}
function paintDrillNote() {
  const d = drill, el = $('#drill-note'), row = $('#drill-buttons'); if (!el || view !== 'practice') return;
  const n = d.note, mine = d.g.notes[d.ply], about = d.done && !d.bonus && Review.item(d.g, d.ply), rem = about && !d.scare && about.rem, idea = d.done && !d.bonus && mine && Threats.already(d.s, mine.t || '');
  el.className = n ? n.kind : '';
  el.innerHTML = !n ? '' : `<b>${esc(n.title)}</b>${n.text ? `<p>${esc(n.text)}</p>` : ''}${idea ? `<p><strong>About your idea:</strong> ${esc(idea)}</p>` : ''}${about && about.hard ? `<p class="soft">${esc(about.hard)}</p>` : ''}${rem ? `<p class="lab">Remember</p><p class="rem">${esc(rem)}</p>` : ''}`;
  if ($('#drill-scare')) { $('#drill-scare').innerHTML = d.done ? Threats.html(d.scare) : ''; if (d.done && d.scare) Threats.wire(d.scare, d.flip, drawDrill); }
  row.innerHTML = d.done && d.bonus ? `<button class="primary" id="drill-next">${d.review ? 'Back to the review' : 'Done'}</button><button id="drill-why">Explain it further</button>` : d.done ? '<button class="primary" id="drill-next">Next</button><button id="drill-why">Explain it further</button><button class="plain" id="drill-open">Open the game here</button>' : '<button id="drill-hint">Give me a hint</button><button class="plain" id="drill-show">Show the answer</button>';
  if ($('#drill-next')) { $('#drill-next').onclick = nextDrill; $('#drill-next').focus({ preventScroll: true }); }
  if ($('#drill-why')) $('#drill-why').onclick = () => { Sound.play('tap'); Lesson.show(d.g, d.ply); };
  if ($('#drill-open')) $('#drill-open').onclick = () => { Sound.play('switch'); const { g, ply } = d; drill = null; openGame(g.id); cur.at = canVisit(ply) ? ply : null; go('analyse'); };
  if ($('#drill-hint')) $('#drill-hint').onclick = () => {
    if (d.busy) return; Sound.play('tap'); const m = Chess.fromSan(d.s, d.best); d.helped = true; d.pick = m.from; drawDrill();
    say('hint', `Look at your ${Coach.pieceName(d.s.b[m.from])} on ${Chess.name(m.from)}.`, d.bonus ? '' : 'With a hint, this one stays at the same stage and comes back tomorrow.');
  };
  if ($('#drill-show')) $('#drill-show').onclick = () => { if (d.busy) return; d.helped = true; d.misses++; makeMove(Chess.fromSan(d.s, d.best), false); solved(d.best, true); };
}
function say(kind, title, text = '') { drill.note = { kind, title, text }; glideHeight($('#drill-note'), paintDrillNote); }
function nextDrill() {
  Sound.play('switch'); if (drill.review) { const { g } = drill; drill = null; return go('review', g.id); }
  drill = null; showPractice(); paintTop(); slideIn($('.practice, .practice-note'), 50); }

function makeMove(m, dragged) {
  const d = drill, before = d.s;
  d.shown = Chess.make(before, m); d.last = m; d.pick = -1; drawDrill();
  Board.animate($('#board'), { before, after: d.shown, m, flip: d.flip, time: dragged ? 1 : 380 });
  setTimeout(() => Sound.forMove(Chess.toSan(before, m)), dragged ? 0 : 310);
}
async function tryTo(from, to, dragged) {
  const d = drill, choices = Chess.moves(d.s).filter(m => m.from === from && m.to === to);
  if (!choices.length) { d.pick = -1; return drawDrill(); }
  const best = Chess.fromSan(d.s, d.best), m = choices.find(x => best && x.to === best.to && x.promo === best.promo) || choices.find(x => x.promo === 'q') || choices[0], san = Chess.toSan(d.s, m);
  d.busy = true; makeMove(m, dragged);
  if (san === d.best) return solved(san);
  if (san === d.g.moves[d.ply - 1]) return d.bonus ? missed('That’s the move you played', 'It was good. Look for something even stronger.') : missed('That’s the move from the game', 'Look for what it allowed, then try something else.');
  say('wait', 'Checking that move…');
  let e; try { e = await Engine.position(d.shown); } catch { e = null; }
  if (drill !== d) return;
  if (!e) return takeBack(() => say('hint', 'I can’t check that move', 'It isn’t the engine’s first choice, and Stockfish needs the internet to judge it. This does not count as a miss.'));
  const now = Engine.chance(e, d.g.side);
  if (d.before - now < 5 || (!d.bonus && now >= Engine.CLEAR)) return solved(san, false, now);
  if (d.bonus && now >= Engine.CLEAR) return missed(`${san} is winning too`, 'But there is something even stronger.');
  const r = Coach.review({ before: d.s, san, a: d.g.ev[d.ply - 1], b: e, best: [d.best], reply: (e.line || '').split(' ').filter(Boolean), verdict: { name: d.before - now >= 15 ? 'Blunder' : d.before - now >= 10 ? 'Mistake' : 'Inaccuracy' }, side: d.g.side, prev: d.prev });
  missed(`${san} isn’t it`, r.peeks || ['missedMate', 'chance', ''].includes(r.kind) || /^Nothing is/.test(r.why) ? 'There is something stronger here.' : r.why.replace(/ There is more to it.*$/, ''));     // never give the answer away
}
function missed(title, text) { drill.misses++; Sound.play('locked'); say('miss', title, text); takeBack(); }
function takeBack(then) {
  const d = drill, m = d.last;
  setTimeout(() => {
    if (drill !== d || d.done) return;
    const after = d.shown; d.shown = d.s; d.last = d.played[d.ply - 1]; drawDrill();
    if (view === 'practice') Board.animate($('#board'), { before: d.s, after, m, flip: d.flip, time: 450, back: true });
    d.busy = false; if (then) then();
  }, 1500);
}
function solved(san, shown = false, chance = drill.before) {
  const d = drill; Object.assign(d, { found: san, foundChance: chance, shownAnswer: shown });
  const first = !d.misses && !d.helped, best = san === d.best, e = d.g.ev[d.ply - 1];
  d.done = true; d.busy = false; d.badge = best ? 'Best' : '';
  if (!best) d.arrows = [{ m: Chess.fromSan(d.s, d.best), colour: '#2f8f5b' }];
  if (d.bonus) {
    (d.g.bonusDone ||= {})[d.ply] = true; saveNow(d.g); d.note = { kind: shown ? 'hint' : 'right', title: shown ? `The move was ${d.best}` : best ? `Yes, ${san}` : `${san} works too`, text: `${best ? '' : `The engine’s first choice was ${d.best}. `}${pointOf(d)}` };
    setTimeout(() => { if (drill === d && view === 'practice') { paintBoth(); paintTop(); } }, 1300);
    Sound.play(shown ? 'answer' : 'finished'); return;
  }
  d.scare = Threats.find(d.s, san, d.played[d.ply - 1], [e, d.g.ev[d.ply]].flatMap(x => ((x && x.line) || '').split(' '))); if (d.scare) d.arrows.push(d.scare.arrow);
  const r = d.early && first ? null : Learn.record(d, first, !d.misses);
  const why = pointOf(d);
  // Under the pieces: whether it moved, why, and when it comes back, in brackets.
  const rank = r && Learn.RANKS[r.level], back = r && (r.days === 1 ? '(Comes back tomorrow)' : `(Comes back in ${r.days} days)`);
  const because = shown ? 'you saw the answer' : d.misses ? 'it took more than one try' : 'you used a hint';
  d.result = !r ? 'Extra practice, so its stage stays the same.' : r.level === 4 ? 'Up to a queen. You have mastered this move!' : `${r.level > r.was ? `Up to a ${rank}, because you got it first time.` : r.level < r.was ? `Down to a ${rank}, because ${because}.` : `Still a ${rank}, because ${because}.`} ${back}`;
  drawDrill(); setTimeout(() => Sound.play(shown ? 'answer' : 'finished'), 420);
  say(shown ? 'hint' : 'right', shown ? `The move was ${d.best}` : best ? `Yes, ${san}` : `${san} works too`, best ? why : `The engine’s first choice was ${d.best}. ${why}`);
  if ($('#drill-intro')) glideHeight($('#drill-intro'), () => { $('#drill-intro').innerHTML = drillIntro(); });
  paintRanks(); if ($('#drill-count')) $('#drill-count').textContent = drillCount(); paintTop();
}
