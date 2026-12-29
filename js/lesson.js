/* lesson.js: "Explain it further". Builds a short lesson about one move, in up to four steps, each with a board:
   what to notice, why the game move went wrong, what the better move changes, and what to remember.
   Stockfish supplies the moves. Everything said about them is checked on the board first. */
const Lesson = (() => {
  const T = () => Coach.tools, saved = new Map();
  const RED = '#e5484d', GREEN = '#2f8f5b', GOLD = '#d9a016';
  const words = e => ((e && e.line) || '').split(' ').filter(Boolean);

  /* ---------- working it out ---------- */
  async function build(g, ply) {
    const key = [g.id, ply, g.moves[ply - 1], g.side].join(); if (saved.has(key)) return saved.get(key);
    const { positions, played } = Chess.replay(g.moves, g.startFen || undefined), s = positions[ply - 1], game = g.moves[ply - 1], me = s.turn;
    const ask = async p => { try { return await Engine.position(p); } catch { return null; } };        // no internet: do without
    const chance = e => e ? Math.round(Engine.chance(e, me)) : null;
    const full = e => e && e.line, a = full(g.ev && g.ev[ply - 1]) ? g.ev[ply - 1] : await ask(s);
    if (!a || !a.line) throw new Error('The coach needs the internet for this one. Try again when you are online.');
    const best = a.best, saw = g.ev && g.ev[ply], extra = full(saw) ? null : await ask(positions[ply]), b = extra && saw ? { ...saw, line: extra.line, best: extra.best } : extra || saw;      // the numbers you already know, with the line added
    const after = Chess.make(s, Chess.fromSan(s, best)), reply = words(b), same = game === best;
    const idle = Chess.inCheck(s) ? null : await ask(T().pass(s));                                      // what if I did nothing?
    const again = !same && reply[0] && Chess.fromSan(after, reply[0]) ? await ask(Chess.make(after, Chess.fromSan(after, reply[0]))) : null;   // the same answer, after the better move
    const facts = { g, ply, s, me, game, best, same, after, played: positions[ply], a, b, idle, again, reply, chance, prev: ply > 1 && g.moves[ply - 2].includes('x') ? played[ply - 1].to : -1, last: played[ply - 1] };
    const v = Engine.verdict(g, ply, me);
    facts.deep = same ? null : Coach.review({ before: s, san: game, a, b, best: words(a), reply, verdict: { ...v, name: (v && v.name) || 'Mistake' }, side: g.side || me, prev: facts.prev });
    const steps = [notice(facts), same ? null : wrong(facts), better(facts), remember(facts)].filter(Boolean);
    const lesson = { title: same ? `Why ${game} is a good move` : `Why ${best}, and not ${game}?`, steps, flip: me === 'b', facts };
    if (idle || Chess.inCheck(s)) saved.set(key, lesson);
    return lesson;
  }
  const own = me => c => c === me ? 'your' : 'their';
  const the = (s, sq, me) => `${own(me)(Chess.colour(s.b[sq]))} ${T().NAME[T().type(s.b[sq])]} on ${Chess.name(sq)}`;
  const spell = (s, m, me) => m.castle ? `${own(me)(s.turn)} king castles` : `${own(me)(s.turn)} ${T().NAME[T().type(s.b[m.from])]}, ${Chess.name(m.from)} to ${Chess.name(m.to)}`;

  // Keep lines short, and never stop halfway through a trade: add the recapture if there is one.
  function tidy(s, line) {
    const out = line.slice(0, 8); let p = s, m = null; for (const san of out) { m = Chess.fromSan(p, san); s = p; p = Chess.make(p, m); }
    if (m && (s.b[m.to] || m.ep) && T().exchange(p, m.to) > 0) { const back = Chess.moves(p).filter(x => x.to === m.to).sort((a, b) => T().worth(p.b[a.from]) - T().worth(p.b[b.from]))[0]; out.push(Chess.toSan(p, back)); }
    return out;
  }

  // Step 1: what is going on before the move.
  function notice(f) {
    const { s, me, idle, a, chance } = f, foe = T().other(me), say = [], arrows = [], marks = [];
    for (const h of f.lurking = T().hidden(s, me)) {
      say.push(`${T().cap(the(s, h.from, me))} is aimed along the ${h.kind} at ${T().and(h.aimed.map(sq => the(s, sq, me)))}. Only their own ${T().NAME[T().type(s.b[h.blocker])]} on ${Chess.name(h.blocker)} is in the way, and it can move whenever they like.`);
      arrows.push({ m: { from: h.from, to: h.aimed[h.aimed.length - 1] }, colour: RED }); marks.push(...h.aimed);
    }
    const pick = Chess.fromSan(s, f.best), gain = T().bestCapture(s) && s.b[pick.to] ? T().profit(s, pick) : 0;
    if (gain >= 1) { say.push(`You can win something here: ${the(s, pick.to, me)}.`); marks.push(pick.to); }
    if (Chess.inCheck(s)) say.push('You are in check, so that has to be dealt with first.');
    else if (idle && idle.best) {
      const n = T().pass(s), m = Chess.fromSan(n, idle.best), drop = chance(a) - chance(idle), gain = T().lineGain(n, words(idle), foe), what = m ? T().and(T().does(n, m, own(me), words(idle)).slice(0, 2)) : '';
      if (m && what && (gain >= 1 || drop >= 15) && !/^(develops|takes space|puts|tucks|brings)/.test(what)) {
        say.push(`If you did nothing, they could play ${idle.best} (${spell(n, m, me)}), which ${what}.`);
        f.threat = idle.best; if (!arrows.length) arrows.push({ m, colour: RED });
      }
    }
    if (!Chess.inCheck(s) && !f.threat && !(idle && idle.best) && T().bestCapture(T().pass(s))) { say.push(Coach.threat(s, me)); f.threat = 'yes'; }
    const bare = [...s.b.keys()].filter(i => Chess.colour(s.b[i]) === me && T().worth(s.b[i]) >= 3 && T().type(s.b[i]) !== 'k' && (T().type(s.b[i]) !== 'q' || f.lurking.some(h => h.aimed.includes(i))) && T().loose(s, i) && !(!Chess.inCheck(s) && T().exchange(T().pass(s), i) > 0) && (f.lurking.some(h => h.aimed.includes(i)) || !(T().type(s.b[i]) === 'r' && i >> 3 === (me === 'w' ? 7 : 0))));
    if (s.full > 6 && bare.length && bare.length <= 3) { say.push(`Nothing protects ${T().and(bare.map(i => the(s, i, me)))}. If they attack ${bare.length === 1 ? 'it' : 'one of them'}, you have to react.`); marks.push(...bare); }
    if (!say.length) say.push(`None of your pieces is in danger, so you have time to choose. ${/[x+#]/.test(f.best) ? 'Start with the checks and captures you have.' : 'Look for the move that helps your pieces most.'}`);
    return { name: 'Notice', title: 'What to notice first', say, start: s, last: f.last, arrows, marks };
  }
  // Step 2: what the game move allowed.
  function wrong(f) {
    const { s, me, game, played, reply, a, b, chance } = f, say = [], m = Chess.fromSan(s, game), r = reply[0] && Chess.fromSan(played, reply[0]); let told = false;
    const deep = f.deep, solid = ['hung', 'loose', 'threat', 'tactic', 'mate', 'missedMate', 'chance'].includes(deep.kind), why = solid ? '' : T().drawback(s, m, own(me)); if (why) say.push(`${game} has a drawback: ${why}.`);
    const point = why || deep.kind === 'tactic' || /^Nothing is/.test(deep.why) ? '' : deep.why.split(/(?<=\.)\s+(?=[A-Z])/).filter(x => !/can play|that costs|^It lets|^It allows/.test(x) && !(reply[0] && x.includes(reply[0]))).join(' '); if (point) say.push(point);
    if (r) {
      const what = T().does(played, r, own(me), reply, s.b[m.to] || m.ep ? m.to : -1).slice(0, 2);
      const swap = T().trade(played, reply, me, own(me), 'you', m.ep ? 'pawn' : s.b[m.to] ? T().NAME[T().type(s.b[m.to])] : ''); told = !!swap;
      say.push(`${f.threat === reply[0] && !point ? `${game} does not stop their threat. ` : ''}Your opponent’s best answer is ${reply[0]}${swap ? '' : ` (${spell(played, r, me)})`}${swap ? `. ${swap}` : `${what.length ? `, which ${T().and(what)}` : ''}.`}`);
      const sprung = f.lurking.find(h => h.blocker === r.from); if (sprung) say.push(`That is the hidden attack from ${the(s, sprung.from, me)}. The ${T().NAME[T().type(s.b[r.from])]} stepped aside and it appeared.`);
    }
    const lost = -T().lineGain(s, [game, ...reply], me);
    say.push(`${lost >= 1 && !told ? `If both sides play well from there, you lose ${T().AMOUNT(lost)}. ` : ''}Your winning chances go from ${chance(a)}% to ${chance(b)}%.`);
    return { name: 'Why not', title: `What ${game} allowed`, say, start: s, last: f.last, line: tidy(s, [game, ...reply]), arrows: r ? [{ m, colour: GOLD }] : [], marks: [] };
  }
  // Step 3: what the better move changes.
  function better(f) {
    const { s, me, best, after, a, b, again, reply, chance, same } = f, m = Chess.fromSan(s, best), say = [], marks = [], foe = T().other(me);
    const does = T().does(s, m, own(me), words(a), f.prev).slice(0, 2); if (does.length) say.push(`${best} (${spell(s, m, me)}) ${T().and(does)}.`);
    const plan = same ? null : Coach.idea(s, best); if (plan) say.push(plan.text);
    const mine = T().worth(after.b[m.to]);
    if ('brq'.includes(T().type(after.b[m.to]))) for (const { hit, kind } of T().lines(after.b, m.to)) {       // stands up to an enemy piece on the same line
      const foeAt = hit.find(i => Chess.colour(after.b[i]) === foe && 'brq'.includes(T().type(after.b[i])) && (T().type(after.b[i]) === 'q' || (kind === 'diagonal') === (T().type(after.b[i]) === 'b')));
      if (foeAt !== undefined && f.lurking.some(h => h.from === foeAt)) { say.push(`It now stands at the other end of the same ${kind} as ${the(after, foeAt, me)}, so their ${T().NAME[T().type(after.b[foeAt])]} no longer rules it.`); marks.push(foeAt); }
    }
    const calmed = f.lurking.filter(h => !T().hidden(after, me).some(x => x.from === h.from && x.aimed.length >= h.aimed.length));
    if (f.lurking.length && calmed.length && !say.some(t => t.includes('same'))) say.push('The hidden attack no longer works.');
    const home = me === 'w' ? 56 : 0, rooks = p => { const r = [...Array(8).keys()].filter(i => p.b[home + i] === (me === 'w' ? 'R' : 'r')); return r.length === 2 && [...Array(r[1] - r[0] - 1).keys()].every(i => !p.b[home + r[0] + 1 + i]); };
    if (rooks(after) && !rooks(s)) say.push('It also clears the back row, so your two rooks protect each other.');
    const K = after.b[home + 4] === (me === 'w' ? 'K' : 'k'), ready = p => p.castle.includes(me === 'w' ? 'K' : 'k') && !p.b[home + 5] && !p.b[home + 6]; if (K && ready(after) && !ready(s)) say.push('It also gets you ready to castle.');
    let line = [best, ...words(a).slice(1)];
    if (plan && plan.line) return { name: 'Better', title: `What ${best} changes`, say, start: s, last: f.last, line: plan.line, arrows: [{ m, colour: GREEN }], marks: [], mine };
    if (!same && reply[0]) {
      const r = Chess.fromSan(after, reply[0]), now = chance(again), then = chance(b);
      if (!r) { if (!Chess.inCheck(after)) say.push(`${reply[0]}, their best answer to ${f.game}, is not possible now.`); }
      else if (again && again.best && now - then >= 8) {
        const p = Chess.make(after, r), x = Chess.fromSan(p, again.best), what = x ? T().and(T().does(p, x, own(me), words(again), after.b[r.to] || r.ep ? r.to : -1).slice(0, 1)) : '';
        say.push(`If they try the same ${reply[0]} now, you can answer ${again.best}${x ? ` (${spell(p, x, me)})` : ''}${what ? ', which ' + what : ''}. Your winning chances are then about ${now}%, instead of ${then}% after ${f.game}. Play it out and compare.`);
        line = [best, reply[0], ...words(again)];
      }
      else if (again && again.best) { const p = Chess.make(after, r), x = Chess.fromSan(p, again.best); if (x) say.push(`They can still play ${reply[0]}, but it is not their best any more. You answer ${again.best} (${spell(p, x, me)}).`); line = [best, reply[0], ...words(again)]; }
    }
    const calm = same ? '' : T().escapes(s, f.game, words(a), reply); if (calm) say.push(calm);
    if (/^It also /.test(say[0] || '')) say[0] = `${best} (${spell(s, m, me)}) ${say[0].slice(8)}`;
    if (!say.length) say.push(`${best} keeps your winning chances at about ${chance(a)}%.`);
    return { name: 'Better', title: `What ${best} changes`, say, start: s, last: f.last, line: tidy(s, line), arrows: [{ m, colour: GREEN }], marks: [...marks, ...T().guards(after, m.to).filter(i => T().worth(after.b[i]) >= 3)].slice(0, 4), mine };
  }
  // Step 4: one rule to take into the next game.
  function remember(f) {
    const { s, game, best, a, b, reply, g, same } = f, lost = !same && f.lurking.some(h => { const r = reply[0] && Chess.fromSan(f.played, reply[0]); return r && h.blocker === r.from; });
    const RULE = {
      hidden: ['Look through pieces, not just at them.', 'When their bishop, rook or queen points at your pieces with only one of their own pieces in the way, treat it as a real attack. That piece can jump away and attack something else at the same time.', 'Which of their long-range pieces are pointing at mine, even through another piece?'],
      hung: ['Check the square before you land on it.', 'Count who attacks the square and who defends it. If they attack it more often than you defend it, your piece is lost.', 'If I put my piece here, who can take it?'],
      threat: ['Answer their threat before starting your own plan.', 'After every move they make, find out what it attacks.', 'What does their last move want to do?'],
      loose: ['One move can leave another piece unprotected.', 'The piece you move may have been guarding something, or it now stands in the way of a piece that was.', 'After this move, is everything still protected?'],
      tactic: ['Look at their checks and captures before you move.', 'Most losses at club level come from one move that was there to be seen.', 'If I play this, what are all their checks and captures?'],
      mate: ['King safety comes first.', 'Look at every check they will have after your move, even silly-looking ones.', 'Can they check me after this?'],
      missedMate: ['When their king is open, look at checks first.', 'Checks limit their choices, so they are the easiest moves to work out.', 'What are all my checks here?'],
      chance: ['Look at your captures before you move.', 'Most moves can wait. A chance to win something often cannot.', 'What can I take, and what happens if I do?'],
      fpawn: ['Leave the f-pawn alone until your king is safe.', 'It is the only pawn guarding the squares right next to your king, and it often stands in your own knight’s way.', 'Does this pawn move open a path to my king?'],
      edge: ['Bring your pieces out before moving edge pawns.', 'In the opening, every move that does not bring a piece into play gives your opponent a free one.', 'Which of my pieces has not moved yet?'],
      rim: ['Keep your knights near the middle.', 'A knight in the centre reaches eight squares. On the edge it reaches four at most, and it is easier to trap.', 'Where will this knight go next?'],
      twice: ['In the opening, move each piece once.', 'Moving the same piece again leaves the others asleep.', 'Which of my pieces has not moved yet?'],
      next: ['Look one move ahead for an attack on your pieces.', 'A pawn or piece that attacks something of yours also gains time, because you have to stop and move it.', 'What would they love to attack next, and with what?'],
      king: ['Keep your king covered.', 'Castle early, and leave the pawns in front of your king alone unless you have to move them.', 'Who can attack my king after this?'],
      checks: ['Make sure your king is safe from checks first.', 'When your king has few pawns around it, look at every check they have before you start your own plan.', 'Can they keep checking me after this?'],
      side: ['Castle to the safer side.', 'Before you castle, compare both sides: more pawns in front of your king and fewer of their pieces pointing at it is better.', 'Which side has more cover?'],
      slow: ['Every opening move should do a job.', 'Bring out a piece, take the centre or castle. A move that does none of these gives your opponent a free one.', 'Which of my pieces has not moved yet?'],
      trade: ['Ask who a trade helps.', 'Trading pieces is good when you are ahead, and helps your opponent when you are behind.', 'If we swap these, whose position gets easier?'],
      end: ['In the endgame, the king is a strong piece.', 'With few pieces left it is safe to bring your king forward, and every passed pawn matters.', 'Is my king helping, and can a pawn run?'],
      bigger: ['A checkmate threat can come before everything else.', 'They have to answer it first, so it can matter more than a piece that is under attack.', 'Is their king short of squares? Can I threaten checkmate?'],
      plan: ['When nothing is happening, improve your worst piece.', !same && T().type(s.b[Chess.fromSan(s, game).from]) === 'p' ? 'Pawn moves cannot be taken back, so a piece move is often safer.' : 'Find the piece that does the least, and look for a better square for it.', 'Which of my pieces is doing the least?'],
      look: ['Look at your checks and captures first.', 'Your opponent has to answer them, so they are the easiest moves to work out.', 'Which checks and captures do I have?'],
      compare: ['Compare two moves before you choose.', 'The first move you see is often fine, but not always the best one.', 'What else could I play here?'],
    };
    const flaw = same ? '' : T().drawback(s, Chess.fromSan(s, game), own(f.me)), r1 = !same && reply[0] && Chess.fromSan(f.played, reply[0]), next = r1 ? T().does(f.played, r1, own(f.me), reply).join() : '';
    let kind = lost || (same && f.lurking.length) ? 'hidden' : same ? 'plan' : f.deep.kind || 'plan';
    if (['plan', 'king', 'slow'].includes(kind) && !same) kind = /f-pawn/.test(flaw) ? 'fpawn' : /edge pawn/.test(flaw) ? 'edge' : /edge of the board/.test(flaw) ? 'rim' : /same piece again/.test(flaw) ? 'twice' : kind !== 'plan' ? kind : /threatens|attacks|forks|uncovers/.test(next) ? 'next' : 'plan';
    if (!same && Coach.idea(s, best)) kind = 'bigger';
    else if (kind === 'twice' && Chess.fromSan(s, best).from >> 3 !== (f.me === 'w' ? 7 : 0)) kind = 'plan';      // the better move moves a piece twice too
    if (!same && kind === 'king') kind = /check/.test(f.deep.why) ? 'checks' : /other side was safer/.test(f.deep.why) ? 'side' : 'king';
    if (!same && kind === 'plan') kind = T().planTip(s, best, flaw);
    const [rule, text, ask] = RULE[kind];
    return { name: 'Remember', title: rule, say: [text], ask, start: f.after, last: Chess.fromSan(s, best), arrows: [], marks: [] };
  }
  // What to say under the board as each move is played.
  function caption(start, line, i, me) {
    let s = start, m = null, took = -1;
    for (let k = 0; k <= i; k++) { if (m) { took = s.b[m.to] || m.ep ? m.to : -1; s = Chess.make(s, m); } m = Chess.fromSan(s, line[k]); }
    const what = T().does(s, m, own(me), line.slice(i), took)[0];
    return `<b>${s.full}${s.turn === 'w' ? '.' : '…'} ${esc(line[i])}</b> ${s.turn === me ? 'You' : 'They'}: ${esc(spell(s, m, me))}${what ? ', which ' + esc(what) : ''}.`;
  }

  /* ---------- showing it ---------- */
  let open = null;
  // Speed of the moves: 1 is normal, higher is faster. The slider remembers your choice.
  const speed = () => Store.settings.lessonSpeed || 1, slide = () => SLIDE / speed(), READ = 1900;     // READ: time to read each caption
  const header = (title, small) => `<header class="split"><div><p class="eyebrow">${small}</p><h2>${esc(title)}</h2></div><button id="lesson-close">Close</button></header>`;
  async function show(g, ply) {
    const box = $('#lesson'); open = { at: 0, ply: 0, token: {} }; const mine = open;
    const fill = html => { box.innerHTML = html; $('#lesson-close').onclick = () => { Sound.play('tap'); box.close(); }; };
    fill(`${header('Working it out…', 'Coach')}<p class="soft lesson-wait">Looking at what each move allows.</p>`);
    box.showModal(); box.onclose = () => { clearTimeout(open && open.timer); open = null; };
    box.oncancel = e => e.preventDefault();               // only the Close button closes it: not Esc, and not a click outside
    let lesson; try { lesson = await build(g, ply); } catch (e) { if (open === mine) fill(`${header('That didn’t work', 'Coach')}<p class="soft lesson-wait">${esc(e.message)}</p>`); return; }
    if (open !== mine) return;
    mine.lesson = lesson; Sound.play('answer');
    fill(`${header(lesson.title, 'Coach · ' + esc(versus(g)))}
      <div class="seg lesson-steps" role="tablist"><span id="lesson-marker" class="glider" aria-hidden="true"></span>${lesson.steps.map((x, i) => `<button role="tab" data-lesson="${i}">${i + 1}. ${x.name}</button>`).join('')}</div>
      <div class="lesson-body"><div><div class="lesson-board"></div><p class="lesson-caption" role="status"></p><div class="nav" id="lesson-nav"></div></div><div class="lesson-text"></div></div>`);
    $$('[data-lesson]').forEach(b => b.onclick = () => { if (+b.dataset.lesson !== open.at) { Sound.play('switch'); turn(+b.dataset.lesson); } });
    turn(0, true);
  }
  function turn(i, first) {
    const way = i - open.at, x = open.lesson.steps[i], last = i === open.lesson.steps.length - 1; clearTimeout(open.timer); Object.assign(open, { at: i, ply: 0 });
    $$('[data-lesson]').forEach((b, k) => b.setAttribute('aria-selected', k === i)); glideTo($('#lesson-marker'), $('.lesson-steps [aria-selected=true]'), first);
    $('.lesson-text').innerHTML = `<h3>${esc(x.title)}</h3>${x.say.map(t => `<p>${esc(t)}</p>`).join('')}${x.ask ? `<p class="lesson-ask"><span class="soft small">Ask yourself</span>${esc(x.ask)}</p>` : ''}${last ? '<div class="row last-row"><button class="primary" id="lesson-done">I understand</button><button id="lesson-next">Back to step 1</button></div>' : '<button class="primary" id="lesson-next">Next</button>'}`;
    if (last) $('#lesson-done').onclick = () => { Sound.play('answer'); $('#lesson').close(); };
    $('#lesson-next').onclick = () => { Sound.play('switch'); turn(last ? 0 : i + 1); };
    if (!first) slideIn($('.lesson-text'), way > 0 ? 40 : -40);
    $('#lesson-nav').innerHTML = x.line ? `<button data-move="-1" aria-label="One move back">${ICON.back}</button><button data-move="1" aria-label="One move on">${ICON.next}</button><button class="primary" id="lesson-play">Play the moves</button>
      <label class="lesson-speed"><span>Slow</span><input id="lesson-speed" class="slider" type="range" min="0.4" max="2.6" step="0.1" aria-label="Speed of the moves"><span>Fast</span></label>` : '';
    if (x.line) paintSpeed();
    $$('[data-move]').forEach(b => b.onclick = () => { clearTimeout(open.timer); paintPlay(false); move(+b.dataset.move); });
    if ($('#lesson-play')) $('#lesson-play').onclick = playAll;
    paintBoard();
  }
  function paintSpeed() {
    const r = $('#lesson-speed'); r.value = speed(); const fill = () => r.style.setProperty('--at', (r.value - r.min) / (r.max - r.min) * 100 + '%'); fill();
    r.oninput = () => { Store.set('lessonSpeed', +r.value); fill(); if (open.playing && open.next) { clearTimeout(open.timer); open.timer = setTimeout(open.next, slide() + READ / speed()); } };   // takes effect straight away
  }
  function paintPlay(on) { const b = $('#lesson-play'); if (b) b.textContent = on ? 'Pause' : 'Play the moves'; open.playing = on; }
  function at(n) { const x = open.lesson.steps[open.at]; let s = x.start, before = s, m = x.last; for (let k = 0; k < n; k++) { before = s; m = Chess.fromSan(s, x.line[k]); s = Chess.make(s, m); } return { s, before, m }; }
  function paintBoard() {
    const x = open.lesson.steps[open.at], { s, m } = at(open.ply), still = !open.ply;
    $('.lesson-board').innerHTML = Board.svg(s, { flip: open.lesson.flip, last: m, arrows: still ? x.arrows : [], marks: still ? x.marks : [], label: x.title });
    $('.lesson-caption').innerHTML = still ? (x.line ? '<span class="soft">Press play, or step through with the arrows.</span>' : '') : caption(x.start, x.line, open.ply - 1, open.lesson.facts.me);
  }
  function move(d) {
    const x = open.lesson.steps[open.at], to = open.ply + d; if (!x.line || to < 0 || to > x.line.length) return false;
    const step = at(d > 0 ? to : open.ply); open.ply = to; paintBoard();
    Board.animate($('.lesson-board'), { before: step.before, after: step.s, m: step.m, flip: open.lesson.flip, time: slide(), back: d < 0 });
    const san = x.line[(d > 0 ? to : to + 1) - 1]; setTimeout(() => { if (open) d > 0 ? Sound.forMove(san) : Sound.play('move'); }, slide() * .82);
    return true;
  }
  function playAll() {
    if (open.playing) { clearTimeout(open.timer); return paintPlay(false); }
    const x = open.lesson.steps[open.at]; if (open.ply >= x.line.length) { open.ply = 0; paintBoard(); }
    paintPlay(true);
    const next = () => { if (!open || !open.playing) return; if (!move(1)) return paintPlay(false); if (open.ply >= x.line.length) return paintPlay(false); open.timer = setTimeout(next, slide() + READ / speed()); };
    open.next = next;
    open.timer = setTimeout(next, 250);
  }
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#lesson').open) { e.preventDefault(); e.stopPropagation(); return; } const d = open && open.lesson ? { ArrowLeft: -1, ArrowRight: 1 }[e.key] : 0; if (d && !e.target.closest('input,textarea')) { e.preventDefault(); e.stopPropagation(); clearTimeout(open.timer); paintPlay(false); move(d); } }, true);
  return { show, build, caption, tidy };
})();
