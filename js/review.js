/* review.js: the coach. Once a game is written up, it reads your thoughts one at a time, asks a question first,
   then says whether you were right, close, or have something to correct. It never changes what you wrote.
   It follows rules, it is not an AI: the engine's numbers say what happened, coach.js says why,
   and a few words in your note (fork, capture, pawn, not sure…) decide how it answers you. */
const REVIEW_MAX = 10;                                    // at most this many thoughts in one review: the mistakes, and a few you got right
const Review = (() => {
  const VERDICT = { right: ['Good move', 'good'], close: ['You were close', 'near'], fix: ['Worth correcting', 'fix'] };
  const words = e => ((e && (e.line || e.best)) || '').split(' ').filter(Boolean), note = (g, p) => ({ t: '', tag: '', threat: '', ...g.notes[p] });
  // A thought counts as reviewed until you change it. Then the coach looks at it again.
  const keyOf = (g, p) => { const n = note(g, p); return [n.t, n.tag, n.threat].map(x => x.trim()).join('|'); };
  const reviewed = (g, p) => !!(g.reviewed && g.reviewed[p] !== undefined && g.reviewed[p] === keyOf(g, p));
  function mark(g, p) { if (reviewed(g, p)) return; (g.reviewed ||= {})[p] = keyOf(g, p); saveNow(g); }
  const possible = g => !!(g.side && progress(g).total && progress(g).complete);

  function plies(g) {
    const all = g.moves.map((_, i) => i + 1).filter(p => isMine(g, p) && asked(g, p) && written(g, p));
    if (all.length <= REVIEW_MAX || !g.ev) return all;
    const v = p => Engine.verdict(g, p, g.side) || { lost: 0, name: '' }, unsure = p => (unsureOf(note(g, p)) ? 1000 : 0) + note(g, p).t.length;
    const bad = all.filter(p => v(p).name).sort((a, b) => v(b).lost - v(a).lost).slice(0, REVIEW_MAX - 3);
    const good = all.filter(p => !v(p).name && note(g, p).t.trim()).sort((a, b) => unsure(b) - unsure(a)).slice(0, REVIEW_MAX - bad.length);
    return bad.length + good.length ? [...bad, ...good].sort((a, b) => a - b) : all.slice(0, REVIEW_MAX);      // only labels and no mistakes: take the first ones
  }
  function state(g) { const list = plies(g), done = list.filter(p => reviewed(g, p)).length; return { list, done, total: list.length, complete: !!list.length && done === list.length }; }

  /* ---------- what it has to say about one thought ---------- */
  const DOUBT = ['Was not sure', 'Went on feel', 'Rushed or nervous'], unsureOf = n => labels(n.tag).find(t => DOUBT.includes(t));
  // Your answer about their threat, checked on the board.
  // after and reply: your move and Stockfish's answer. If they could still take it and Stockfish does not, it was never a real threat, so say nothing.
  function onThreat(s, n, kind, prev, after, reply) {
    const x = Coach.danger(s), t = n.threat.trim(), still = x && !Chess.inCheck(after) && Chess.moves(after).find(m => m.from === x.m.from && m.to === x.m.to), next = reply[0] && Chess.fromSan(after, reply[0]);
    if (still && !x.mate && next && next.to !== x.m.to && Coach.tools.profit(after, still) >= 1) return ''; if (!t || Chess.inCheck(s) || prev >= 0 && Coach.tools.exchange(s, prev) >= 1) return '';      // in check, or you could just take back: then it was not about a threat
    const N = i => Coach.tools.NAME[Coach.tools.type(s.b[i])], list = picked(t), short = list.every(y => y === 'Yes' || DANGERS.includes(y));
    if (!x) return short && list.includes('Capture') ? 'You were worried about a capture, but at that point nothing could be taken for free.' : '';
    const sq = Chess.name(x.m.to), what = x.mate ? `their ${N(x.m.from)} could give checkmate on ${sq}` : s.b[x.m.to] ? `their ${N(x.m.from)} could take your ${N(x.m.to)} on ${sq}` : x.m.promo ? `their pawn could become a queen on ${sq}` : '';
    if (!what) return '';
    if (saidNo(t)) return kind === 'threat' ? 'You said there was no threat, but there was one.' : `You said there was no threat, but ${what}.`;
    if (!short) return '';
    const hit = x.mate ? 'Checkmate' : x.m.promo && !s.b[x.m.to] ? 'Promotion' : 'Capture'; return list.includes(hit) ? `You saw the threat: ${what}.` : kind === 'threat' ? '' : `The threat was that ${what}.`;
  }
  // What to look for in your words. A word only counts when it is about you: "he attacked me", "no fork" and "taking my time" do not.
  const SAYS = {
    doubt: /\bguess(ed|ing)?\b|not (really |so |very )?(sure|certain)|\bunsure\b|don'?t know|do not know|no (idea|clue)|\bidk\b|\?\s*$/,
    harsh: /\bstupid|\bdumb\b|\bidiot|\bterrible|\bawful|\bhorrible|\buseless\b(?! (pawn|knight|bishop|rook|queen|king|piece))|\btrash\b(?! talk)|\bi suck\b|so bad at/,
    regret: /\bshould(n'?t| not)?( have|'?ve\b)|\bshould of\b|\b(sh|c)oulda\b|\bcould('?ve\b| have| of\b)|\bmaybe\b|\binstead\b|better (move|was|would)|(was|is|be|been) better\b(?! to be safe| safe)|\bwish\b/,
    capture: /\bcaptur|\b(take|takes|taken|taking|took)\b(?! (up |some |more |a lot of |the |my |his |her |their |your |a )?(space|control|time|break|look|while|risk|care|advantage|initiative|centre|center|forever|over|away|long|[a-h][1-8] square))|\btrad(e|es|ed|ing)\b|\bexchang(e|ed|ing)\b(?! sac)/,
    fork: /\bfork/, attack: /\battack(s|ing)?\b|\bpressur/, mate: /\bcheckmat|(?<!\b(my|best|old|a good) )\bmat(e|es|ed|ing)\b/,
  };
  const THEM = /\b(he|she|they|his|her|their|him|them|opponent|enemy)\b/, NOT = /\b(no|not|never|without|miss(ed)?|can'?t|cannot|couldn'?t|didn'?t|don'?t|wasn'?t|isn'?t|avoid(ed|ing)?|stop(ped|ping)?|scared|afraid|worried|against)\b/;
  const meant = (text, re) => text.split(/[.,;!?]|\bbut\b|\bso\b|\bbecause\b/).some(part => { const m = re.exec(part), first = m ? part.slice(0, m.index) : ''; return !!m && !THEM.test(first) && !NOT.test(first); });
  const about = (text, k) => ['doubt', 'harsh', 'regret'].includes(k) ? SAYS[k].test(text) : meant(text, SAYS[k]), lower = n => n.t.toLowerCase().replace(/[’‘]/g, "'");
  const up = t => t[0].toUpperCase() + t.slice(1), known = new Map();
  function item(g, p) {
    const id = [g.id, p, g.evFrom, g.ev[p] && g.ev[p].line, keyOf(g, p)].join(); if (known.has(id)) return known.get(id);
    const { positions, played } = Chess.replay(g.moves, g.startFen || undefined), before = positions[p - 1], after = positions[p], san = g.moves[p - 1], n = note(g, p), said = lower(n), has = k => about(said, k);
    const T = Coach.tools, v = Engine.verdict(g, p, g.side), a = g.ev[p - 1], b = g.ev[p], own = c => c === g.side ? 'your' : 'their', foe = g[g.side === 'w' ? 'black' : 'white'].name;
    let reply = ((b && b.line) || '').split(' ').filter(Boolean); if (!reply.length) reply = Coach.likely(after);
    const prev = p > 1 && g.moves[p - 2].includes('x') ? played[p - 1].to : -1, facts = Coach.review({ before, san, a, b, best: words(a), reply, verdict: v, side: g.side, prev });
    const move = (s, x) => x ? Chess.fromSan(s, x) : null, does = (s, m, line) => { const list = m ? T.does(s, m, own, line, prev).slice(0, 2) : []; return list.length ? `It ${T.and(list)}.` : ''; };
    const best = v.name ? v.best : '', bestMove = move(before, best), piece = bestMove && T.NAME[T.type(before.b[bestMove.from])], kind = v.name ? facts.kind : '';
    const out = { scare: v.bonus ? null : Threats.find(before, best || san, played[p - 1], [...words(a), ...((b && b.line) || '').split(' ')]), bonus: v.bonus, p, san, no: Report.number(positions, p), kind, note: n, best, before, after, played, foe };

    if (v.bonus) {                                        // still clearly winning, so this was a good move
      const plan = Coach.idea(before, v.best), point = plan ? plan.text : does(before, move(before, v.best), words(a));
      Object.assign(out, { v: 'right', q: '', rem: '', best: v.best, say: `${san} keeps you clearly winning.`, better: `was even better. ${point}`.trim() });
    } else if (!v.name) {
      const doubt = unsureOf(n) || has('doubt'), first = a.best === san;
      Object.assign(out, { v: 'right', q: '', better: '', rem: '',
        say: [doubt ? `${first ? 'This was the best move' : 'This was a good move'}, even though ${unsureOf(n) ? `you chose “${picked(n.tag).find(t => OLD[t] === unsureOf(n)) || unsureOf(n)}”` : 'you were not sure'}.` : has('harsh') && plies(g).find(q => about(lower(note(g, q)), 'harsh')) === p ? `You were too hard on yourself. This was ${first ? 'the best' : 'a good'} move.` : first ? 'This was the best move.' : 'This was a good move.', does(before, move(before, san), [san, ...reply]), !first && a.best && v.lost >= 2 ? `${a.best} was slightly better.` : '', onThreat(before, n, '', prev, after, reply)].filter(Boolean).join(' ') });
    } else {
      // Did your own words already point at the better move?
      const near = bestMove && (best.includes('x') && has('capture') ? 'You were right that something needed capturing.' : meant(said, new RegExp(`\\b${piece}\\b`)) ? `Your idea was close: the best move was with ${piece === 'king' ? 'your king' : 'a ' + piece}.` : said.includes(Chess.name(bestMove.to)) ? `You were looking at the right square, ${Chess.name(bestMove.to)}.` : '');
      const close = v.name === 'Inaccuracy' || (near && has('regret'));
      // The reason, from coach.js, without the parts that are only numbers or long lines of moves.
      const why = facts.why.split(/(?<=\.)\s+(?=[A-Z])/).filter(x => !/strongest answer is/.test(x)).join(' ').replace(/^No material is lost( straight away)?, but (.)/, (_, x, c) => c.toUpperCase())
        .replace(/^It makes your position harder to play\.$/, `Nothing was lost at once, but your winning chances fell from ${Math.round(Engine.chance(a, g.side))}% to ${Math.round(Engine.chance(b, g.side))}%.`);
      const lead = close ? near && has('regret') ? near : 'Only a small slip.'
        : has('harsh') && plies(g).find(q => about(lower(note(g, q)), 'harsh')) === p ? 'Go easy on yourself. This is something you can train.'      // once in a review is enough
       
        : has('fork') && /forks/.test(facts.why) ? 'They had a fork of their own.'
        : has('attack') && /starting square/.test(facts.why) ? 'An attack works better once your pieces are out.'
        : kind === 'threat' && !n.threat.trim() ? 'You didn’t answer whether they were threatening you, and they were.' : '', saw = onThreat(before, n, kind, prev, after, reply);
      const looking = has('fork') ? 'You were looking for a fork. ' : has('mate') ? 'You were looking for checkmate. ' : has('attack') && 'tactic hung loose mate'.split(' ').includes(kind) ? 'You were looking at your own attack. ' : '';
      const at = Chess.name(played[p].to), mine = T.NAME[T.type(after.b[played[p].to])];
      const q = { threat: `What was ${foe} attacking before you moved?`, hung: `Look at your ${mine} on ${at}. Can ${foe} take it?`, loose: `Which of your pieces can ${foe} take now?`, tactic: `${looking}What could ${foe} do ${looking ? 'first' : 'next'}?`,
        mate: `${foe} can now force checkmate. Which move starts it?`, missedMate: 'You could have forced checkmate here. Which move starts it?', chance: best.includes('x') ? 'What could you have captured here?' : 'You could have won something here. How?', king: 'How safe is your king here?', slow: 'What had you not done yet in the opening?', trade: 'Was this a good moment to trade?', end: 'What matters most with so few pieces left?' }[kind]
        || (best.includes('x') && san.includes('x') && bestMove.to === played[p].to ? 'Which other piece could have taken there?' : best.includes('x') ? 'What could you have captured here?' : piece === 'pawn' ? 'Which pawn move would have done more?' : piece ? `Your ${piece} had a better move. Where?` : 'What would have been a better move?');
      Object.assign(out, { v: close ? 'close' : 'fix', q, say: [Threats.already(before, n.t), lead, saw, why].filter(Boolean).join(' '), better: best ? `was better. ${[does(before, bestMove, words(a)), (Coach.idea(before, best) || {}).text, T.escapes(before, san, words(a), reply)].filter(Boolean).join(' ') || `It keeps your winning chances at about ${Math.round(Engine.chance(a, g.side))}%.`}` : '', rem: (facts.text.match(/\nTip: (.+)$/) || [])[1] || Learn.tip(kind), hard: facts.hard });
    }
    // "Bring a piece out" only fits when that is what the better move did.
    if (/bring it out/.test(out.rem) && !/develops/.test(out.better)) out.rem = 'Before you choose a move, compare it with one or two others.';
    // The board: their answer in red when that is the point, otherwise your better move in green.
    const theirs = 'tactic hung loose mate'.split(' ').includes(kind) || (kind === 'king' && facts.theirMove), m = out.v === 'right' && !v.bonus ? null : theirs ? move(after, reply[0]) : v.bonus ? move(before, v.best) : bestMove, showAfter = (out.v === 'right' && !v.bonus) || (theirs && m);
    Object.assign(out, { s: showAfter ? after : before, last: played[showAfter ? p : p - 1], arrow: showAfter && !theirs ? null : (theirs && m ? { m, colour: '#e5484d' } : m ? { m, colour: '#2f8f5b' } : null) });
    known.set(id, out); return out;
  }
  // The habit behind most of what went wrong in this game.
  function habit(items) { const k = habitKind(items); return k ? Learn.tip(k) : ''; }
  // Your takeaway goes right under the habit. If you picked the coach's own suggestion about that habit, one box says it all.
  const same = (g, items) => { const k = habitKind(items); return !!(k && g.takeaway && Takeaway.RULES[k] === g.takeaway.trim()); };
  function habitKind(items) {
    const count = {}; items.filter(x => x.v !== 'right' && x.kind).forEach(x => count[x.kind] = (count[x.kind] || 0) + (x.v === 'fix' ? 2 : 1));
    const top = Object.entries(count).sort((a, b) => b[1] - a[1])[0]; return top ? top[0] : '';
  }
  const chip = v => `<span class="chip ${VERDICT[v][1]}">${VERDICT[v][0]}</span>`, hardChip = x => x.hard ? ' <span class="chip hard">Hard to spot</span>' : '';      // still counts, but nobody expects you to see it
  const thought = n => n.t.trim() ? `<p class="mine-text">${esc(n.t.trim())}</p>` : `<p class="soft">${n.tag ? `You chose ${picked(n.tag).map(t => `“${esc(t)}”`).join(' and ')}.` : `You wrote about their threat: “${esc(n.threat.trim())}”`}</p>`;
  const answer = x => `<p>${esc(x.say)}</p>${x.better ? `<p><b class="good-move">${esc(x.best)}</b> ${esc(x.better)}</p>` : ''}${x.hard ? `<p class="soft">${esc(x.hard)}</p>` : ''}`;

  /* ---------- the coach's page in the document ---------- */
  const read = g => possible(g) && g.ev ? plies(g).filter(p => reviewed(g, p)).map(p => item(g, p)) : [];
  const tally = (g, items) => { const n = v => items.filter(x => x.v === v).length, total = plies(g).length; return `${items.length < total ? `${items.length} of ${total} thoughts reviewed so far · ` : ''}${n('right')} right · ${n('close')} close · ${n('fix')} worth correcting`; };
  function page(g, { boards = true, dark = true } = {}) {
    const items = read(g); if (!items.length) return '';
    return `<article class="report coach-page ${dark ? '' : 'paper'}" id="part-coach"><header><h2>Coach’s feedback</h2><p class="r-players">${esc(versus(g))}</p><p>${tally(g, items)}</p></header>
      ${habit(items) && !same(g, items) ? `<section class="r-habit"><p>The habit to work on</p><p>${esc(habit(items))}</p></section>` : ''}
      ${g.takeaway && g.takeaway.trim() ? `<section class="r-habit mine"><p>${same(g, items) ? 'The habit to work on, and what I am taking away' : 'What I am taking away'}</p><p>${esc(g.takeaway.trim())}</p></section>` : ''}
      ${items.map(x => `<section class="r-move">${boards ? Board.svg(x.after, { flip: g.side === 'b', last: x.played[x.p], label: 'Position after ' + esc(x.san) }) : ''}<div><h3>${x.no} ${esc(x.san)} ${chip(x.v)}${hardChip(x)}</h3>
        <p class="r-you"><span>${x.note.t.trim() ? 'You thought:' : 'Your label:'}</span> ${esc(x.note.t.trim() || x.note.tag || x.note.threat)}</p>${answer(x)}${x.rem ? `<p class="r-rem">${esc(x.rem)}</p>` : ''}</div></section>`).join('')}</article>`;
  }
  function text(g) {
    const items = read(g); if (!items.length) return '';
    return ['# Coach’s feedback', tally(g, items), ...(habit(items) ? ['**The habit to work on:** ' + habit(items)] : []), ...(g.takeaway && g.takeaway.trim() ? ['**What I am taking away:** ' + g.takeaway.trim()] : []), ...items.flatMap(x => [`### ${x.no} ${x.san} (${VERDICT[x.v][0]}${x.hard ? ', hard to spot' : ''})`, `**You thought:** ${x.note.t.trim() || x.note.tag || x.note.threat}`, `${x.say}${x.better ? ` ${x.best} ${x.better}` : ''}${x.hard ? ' ' + x.hard : ''}`, ...(x.rem ? ['**Remember:** ' + x.rem] : [])])].join('\n\n') + '\n';
  }

  return { VERDICT, possible, plies, state, reviewed, mark, item, habit, chip, hardChip, thought, answer, read, page, text };
})();

/* ---------- the screen ---------- */
let reviewAt = 0;                                         // which thought is on screen. One past the last is the summary
async function startReview(g) {
  const from = view, here = () => view === from && cur && cur.g === g;
  if (!g.ev) {                                            // finished without the engine: it has to read the game first
    Sound.play('tap');
    try { if (!await evaluateGame(g, () => { if (here()) paintReviewButton(g); }, true)) return; }
    catch (e) { if (here()) paintReviewButton(g); return refuse(e.message); }
    if (!here()) return;                                  // you went somewhere else while it was reading
  }
  // Lichess does not say what your opponent's best answer was, and the coach needs it to explain a mistake. So ask Stockfish.
  const gaps = Review.plies(g).filter(p => { const v = Engine.verdict(g, p, g.side), e = g.ev[p]; return v && v.name && e && !e.line && e.mate !== 0; });
  if (gaps.length && !job) {
    const { positions } = Chess.replay(g.moves, g.startFen || undefined), mine = job = { id: g.id, done: 0, total: gaps.length, stop: false, quiet: true }; if (here()) paintReviewButton(g);
    try { for (const p of gaps) { const e = await Engine.position(positions[p]); if (e.line) Object.assign(g.ev[p], { line: e.line, best: g.ev[p].best || e.best }); mine.done++; if (here()) paintReviewButton(g); } } catch { /* no internet: the coach does what it can */ } finally { job = null; }
    if (Store.games[g.id] === g) saveNow(g); if (!here()) return;
  }
  const next = Review.plies(g).findIndex(p => !Review.reviewed(g, p));
  reviewAt = Math.max(0, next); Sound.play('switch'); go('review', g.id);
}
// The same button on the finished screen and beside the document.
function paintReviewButton(g) {
  const b = $('#to-coach'); if (!b) return;
  const busy = job && job.id === g.id, s = Review.state(g); b.disabled = !!busy; b.onclick = () => startReview(g);
  b.textContent = busy ? `Reading your game… ${Math.round(job.done / job.total * 100)}%` : s.complete ? 'Read the review again' : s.done ? 'Carry on with the coach' : 'Start the coach review';
}
function leaveReview() { Sound.play('tap'); cur.at = 'done'; go('analyse'); }

function showReview() {
  const { g } = cur; if (!Review.possible(g) || !g.ev) { view = 'analyse'; return showAnalyse(); }
  const seat = c => { const p = g[c === 'w' ? 'white' : 'black']; return `<div class="seat"><b>${esc(p.name)}</b>${p.rating ? `<span class="rating">${p.rating}</span>` : ''}</div>`; };
  const list = Review.plies(g); reviewAt = Math.min(reviewAt, list.length);
  main.innerHTML = `<div class="think"><section class="table"><header class="who-row"><h2>Coach review</h2><p>${[esc(versus(g)), Report.dateText(g.date), g.opening && `<span class="opening">${esc(g.opening)}</span>`].filter(Boolean).join(' · ')}</p></header>
      ${seat(g.side === 'w' ? 'b' : 'w')}<div class="boardrow"><div id="board"></div></div>${seat(g.side)}</section>
    <section class="card lead writer coach-box"><button id="leave">Leave review</button><div id="turn"></div>
      <footer><button class="round back" id="rev-back" aria-label="Back">${ICON.back}</button><button class="round" id="rev-next" aria-label="Next">${ICON.next}</button></footer></section>
    <aside><section class="card trailbox"><p class="eyebrow">Your thoughts</p><ol class="turns">${list.map((p, i) => `<li><button data-turn="${i}"><i class="bit"></i><b>${Review.item(g, p).no} ${esc(g.moves[p - 1])}</b><span></span></button></li>`).join('')}</ol></section></aside></div>`;
  $('#leave').onclick = leaveReview;
  $('#rev-back').onclick = () => { Sound.play('tap'); turnTo(reviewAt - 1); };
  $('#rev-next').onclick = () => {
    const p = list[reviewAt], last = reviewAt === list.length - 1, missed = list.findIndex(q => !Review.reviewed(g, q));
    if (p && !Review.reviewed(g, p)) return reveal();
    Sound.play(last && missed < 0 ? 'finished' : 'tap'); turnTo(last && missed >= 0 ? missed : reviewAt + 1);      // skipped one? Go back to it before the end
  };
  $$('[data-turn]').forEach(b => b.onclick = () => { if (+b.dataset.turn === reviewAt) return; Sound.play('tap'); turnTo(+b.dataset.turn); });
  paintTurn();
}
function turnTo(i) { const way = i > reviewAt ? 50 : -50; reviewAt = Math.max(0, i); paintTurn(); slideIn($('#turn'), way); $('.coach-box').scrollTop = 0; }
function reveal() {
  const { g } = cur; Review.mark(g, Review.plies(g)[reviewAt]); Sound.play('answer'); paintTurn(); slideIn($('.after'), 0, 16);
  $('.after').scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' }); $('#rev-next').focus({ preventScroll: true });
}
function paintTurn() {
  Threats.stop();
  const { g } = cur, list = Review.plies(g), p = list[reviewAt], end = p === undefined, x = Review.item(g, end ? list[list.length - 1] : p);
  if (!end && x.v === 'right') Review.mark(g, p);                      // nothing to guess, so it is read as soon as you see it
  const open = end || Review.reviewed(g, p), drills = Learn.mistakes(g).map(m => m.ply);
  $('.think').classList.toggle('broad', end); $('#leave').hidden = end;                    // the last screen uses the space of the list too
  const paintTurnBoard = () => { $('#board').innerHTML = Board.svg(x.s, { flip: g.side === 'b', last: x.last, arrows: open && !end ? [x.arrow, x.scare && x.scare.arrow].filter(Boolean) : [], label: 'The position the coach is asking about' }); };
  if (!end) paintTurnBoard();
  if (end) {
    const items = list.map(q => Review.item(g, q)), n = v => items.filter(y => y.v === v).length, habit = Review.habit(items), count = drills.length;
    $('#turn').innerHTML = `<div class="found-top"><p class="eyebrow">Review finished</p><p class="found-line">${[['right', 'good', n('right') === 1 ? 'good move' : 'good moves'], ['close', 'near', 'close'], ['fix', 'fix', 'to correct']].map(([v, cls, name]) => `<span class="${cls}"><i></i><b>${n(v)}</b> ${name}</span>`).join('')}</p></div>
      ${Takeaway.html(g)}<div class="ends"><button class="primary" id="rev-doc">Save and compile document</button>${count ? `<button id="rev-practice">Practise my ${count === 1 ? 'mistake' : 'mistakes'}</button>` : ''}<button class="plain" id="rev-again">${ICON.again}Review again</button></div>`;
    $('#rev-again').onclick = () => { Sound.play('tap'); saveNow(g); turnTo(0); };
    Takeaway.wire(g);
    $('#rev-doc').onclick = () => { saveNow(g); go('report', g.id); };
    if ($('#rev-practice')) $('#rev-practice').onclick = () => { saveNow(g); Sound.play('switch'); drill = null; drillFrom = g.id; go('practice'); };
  } else {
    $('#turn').innerHTML = `<p class="eyebrow">Moment ${reviewAt + 1} of ${list.length}</p><h3>${x.no} <span class="san">${esc(x.san)}</span></h3><div class="you"><p class="lab">What you thought</p>${Review.thought(x.note)}</div>
      ${x.q ? `<div class="ask">${FACE}<div><p class="q">${esc(x.q)}</p><p class="soft">Have a look at the board first.</p></div></div>` : ''}
      ${open ? `<div class="after"><div class="chips">${Review.chip(x.v)}${Review.hardChip(x)}</div><div class="told">${Review.answer(x)}</div>${x.bonus ? '<button id="rev-both">See both moves on the board</button>' : ''}${Threats.html(x.scare)}${x.rem ? `<div><p class="lab">Remember</p><p class="rem">${esc(x.rem)}</p></div>` : ''}
        ${drills.includes(p) ? `<p class="added">${ICON.tick}Added to Practice</p>` : ''}${x.v === 'right' ? '' : '<button class="plain" id="rev-more">Explain it further</button>'}</div>` : '<button class="primary" id="reveal">Show me</button>'}`;
    if ($('#reveal')) $('#reveal').onclick = reveal;
    if (open && x.scare) Threats.wire(x.scare, g.side === 'b', paintTurnBoard);
    if ($('#rev-both')) $('#rev-both').onclick = () => { Sound.play('switch'); showBoth(g, p); };
    if ($('#rev-more')) $('#rev-more').onclick = () => { Sound.play('tap'); Lesson.show(g, p); };
  }
  $('#rev-back').disabled = !reviewAt; $('#rev-next').hidden = end;
  $$('[data-turn]').forEach((b, i) => {
    const y = Review.item(g, list[i]), done = Review.reviewed(g, list[i]);
    b.classList.toggle('on', i === reviewAt); b.classList.toggle('noted', done); $('span', b).className = done ? Review.VERDICT[y.v][1] : ''; $('span', b).textContent = done ? Review.VERDICT[y.v][0] : '';
  });
}

/* ---------- your takeaway: three suggestions from this game, or your own words ---------- */
const Takeaway = (() => {
  const RULES = { tactic: 'Before I move, check every capture and check they have.', threat: 'After each of their moves, ask what it attacks.', hung: 'Count who attacks a square before I put a piece on it.', loose: 'Before I move, check that all my pieces stay protected.',
    mate: 'Look at every check they have before I move.', missedMate: 'When their king is open, look at every check first.', chance: 'Before I move, look at every capture I have.', king: 'Make my king safe before I start my own plan.',
    slow: 'Bring out a new piece with every opening move.', trade: 'Before I trade, ask who it helps.', end: 'Bring my king forward once few pieces are left.', plan: 'When nothing is happening, improve my worst piece.' };
  const WHY = { tactic: 'missed what they could do next', threat: 'did not answer a threat', hung: 'put a piece where it could be taken', loose: 'left a piece unprotected', mate: 'allowed a checkmate', missedMate: 'missed a checkmate', chance: 'missed a chance to win something', king: 'left your king open', slow: 'lost time in the opening', trade: 'made a trade that did not help', end: 'went wrong in the endgame', plan: 'made a move that slowly made things worse' };
  function ideas(g) {
    const out = [], count = {};
    const worst = {}; if (g.ev) for (const m of Learn.mistakes(g)) { const k = Review.item(g, m.ply).kind; count[k] = (count[k] || 0) + 1; if (!worst[k] || m.lost > worst[k].lost) worst[k] = m; }
    for (const [k, n] of Object.entries(count).sort((a, b) => b[1] - a[1])) if (RULES[k]) out.push({ t: RULES[k], why: `You ${WHY[k]} ${times(n)}`, at: worst[k].ply, n });
    // What your clock and your own answers say, for games with few mistakes or without the coach.
    const mine = myPlies(g), plus = +(String(g.clock).split('+')[1] || 0), quick = mine.filter(p => p > 20 && g.clocks[p - 3] !== undefined && (g.clocks[p - 3] - g.clocks[p - 1]) / 100 + plus < 4).length, left = g.clocks[mine[mine.length - 1] - 1], start = Math.max(0, ...g.clocks.slice(0, 2)), secs = Math.round(left / 100);      // everyone runs low in a one-minute game, so what is "low" depends on the time you started with
    const extra = [];
    if (left !== undefined && left < Math.min(9000, start * .15)) extra.push({ t: 'Save more time for the end of the game.', why: `You had ${secs} ${secs === 1 ? 'second' : 'seconds'} left` });
    if (quick >= 5 && start >= 30000) extra.push({ t: 'Take five seconds before every move, even the easy ones.', why: `You played ${quick} moves in under 4 seconds` });
    const feel = mine.filter(p => /Went on feel|Was not sure|Rushed|Nervous/.test((g.notes[p] || {}).tag || '')).length; if (feel >= 3) extra.push({ t: 'When I am not sure, compare two moves before I choose.', why: `You were unsure or went on feel ${times(feel)}` });
    extra.push({ t: 'Ask what they are threatening before every move.', why: 'A good habit in every game' }, { t: 'Castle before I start an attack.', why: 'A good habit in every game' }, { t: 'Look for one more check or capture before I move.', why: 'A good habit in every game' });
    return [...out.slice(0, 2), ...extra, ...out.slice(2)].slice(0, 3);
  }
  const own = g => { const t = (g.takeaway || '').trim(); return ideas(g).some(x => x.t === t) ? '' : g.takeaway || ''; };      // a suggestion you picked is not written out again in the box
  const html = g => `<div class="take"><h3 class="grand">What are you taking away?</h3><p class="soft" id="where" role="status"></p><div class="picks">${ideas(g).map(x => `<button data-pick="${esc(x.t)}" aria-pressed="${(g.takeaway || '').trim() === x.t}"><b>${esc(x.t)}</b><small>${esc(x.why)}</small></button>`).join('')}</div>
    <textarea id="take" rows="2" aria-label="Your takeaway" placeholder="Or in your own words">${esc(own(g))}</textarea></div>`;
  // The board shows where the takeaway you picked comes from. Otherwise it shows the end of your game.
  function board(g) {
    const x = ideas(g).find(y => y.t === (g.takeaway || '').trim()), { positions, played } = Chess.replay(g.moves, g.startFen || undefined), it = x && x.at ? Review.item(g, x.at) : null;
    $('#board').innerHTML = it ? Board.svg(it.s, { flip: g.side === 'b', last: it.last, arrows: [it.arrow].filter(Boolean), label: 'Where this happened' }) : Board.svg(positions[g.moves.length], { flip: g.side === 'b', last: played[g.moves.length], label: 'The end of your game' });
    $('#where').innerHTML = it ? `On the board: <b class="san">${it.no} ${esc(it.san)}</b>${x.n > 1 ? ', where it cost you the most.' : ', where it happened.'}` : 'Pick one or write your own. It comes back before your next game.';
  }
  function wire(g) {
    const box = $('#take'), set = t => { g.takeaway = t; g.takeawayAt = Date.now(); saveSoon(g); $$('[data-pick]').forEach(b => b.setAttribute('aria-pressed', b.dataset.pick === t.trim())); board(g); };
    box.oninput = () => set(box.value);
    $$('[data-pick]').forEach(b => b.onclick = () => { Sound.play('tap'); const off = b.getAttribute('aria-pressed') === 'true'; box.value = ''; set(off ? '' : b.dataset.pick); });
    board(g);
  }
  return { RULES, html, wire, ideas };
})();
