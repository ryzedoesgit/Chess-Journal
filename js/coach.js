/* coach.js: explains a move in words.
   Stockfish only gives numbers and moves. The coach plays those moves out on the board and checks what
   really happens: what gets captured, forked, pinned, left undefended or threatened. It says only what it can see. */
const Coach = (() => {
  const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
  const NAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
  const { moves, make, inCheck, colour, name, toSan, fromSan } = Chess;
  const type = p => p.toLowerCase(), worth = p => p ? VALUE[type(p)] : 0, other = c => c === 'w' ? 'b' : 'w';
  const and = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1];

  /* ---------- reading the board ---------- */
  // The same position with the other side to move: "what happens if they do nothing about it?"
  const pass = s => ({ ...s, turn: other(s.turn), ep: -1 });
  const taken = (s, m) => m.ep ? 1 : worth(s.b[m.to]);
  // What the side to move wins by starting captures on one square, if both sides capture sensibly.
  function exchange(s, sq) {
    const m = moves(s).filter(x => x.to === sq && s.b[sq] && (!x.promo || x.promo === 'q')).sort((a, b) => worth(s.b[a.from]) - worth(s.b[b.from]))[0];
    return m ? Math.max(0, worth(s.b[sq]) + (m.promo ? VALUE.q - 1 : 0) - exchange(make(s, m), sq)) : 0;
  }
  const profit = (s, m) => taken(s, m) + (m.promo ? VALUE[m.promo] - 1 : 0) - exchange(make(s, m), m.to);
  // The best capture for the side to move: { m, gain } or null.
  function bestCapture(s) {
    let best = null;
    for (const m of moves(s)) if (s.b[m.to] || m.ep || m.promo) { const gain = profit(s, m); if (gain > 0 && (!best || gain > best.gain)) best = { m, gain }; }
    return best;
  }
  const material = (s, c) => s.b.reduce((n, p) => n + (p && type(p) !== 'k' ? (colour(p) === c ? 1 : -1) * worth(p) : 0), 0);
  // Play a line out and count how much material colour c gains by the end of it.
  function lineGain(s, sans, c) {
    let p = s;
    for (const san of sans) { const m = fromSan(p, san); if (!m) break; p = make(p, m); }
    const next = moves(p).length ? bestCapture(p) : null;                    // finish a half-done trade, also when the last move was a check
    return material(p, c) - material(s, c) + (next ? next.gain * (p.turn === c ? 1 : -1) : 0);
  }
  function rays(b, from) {                    // for a bishop, rook or queen: the first two pieces it meets in each direction
    const t = type(b[from]), dirs = [];
    if (t !== 'r') dirs.push([1, 1], [1, -1], [-1, 1], [-1, -1]);
    if (t !== 'b') dirs.push([1, 0], [-1, 0], [0, 1], [0, -1]);
    return dirs.map(([df, dr]) => {
      const hit = []; let f = from % 8 + df, r = (from >> 3) + dr;
      while (f >= 0 && f < 8 && r >= 0 && r < 8 && hit.length < 2) { if (b[r * 8 + f]) hit.push(r * 8 + f); f += df; r += dr; }
      return hit;
    });
  }

  // Every piece along each line of a bishop, rook or queen, not just the first two.
  function lines(b, from) {
    const t = type(b[from]), dirs = [];
    if (t !== 'r') dirs.push([1, 1], [1, -1], [-1, 1], [-1, -1]);
    if (t !== 'b') dirs.push([1, 0], [-1, 0], [0, 1], [0, -1]);
    return dirs.map(([df, dr]) => { const hit = []; let f = from % 8 + df, r = (from >> 3) + dr; while (f >= 0 && f < 8 && r >= 0 && r < 8) { if (b[r * 8 + f]) hit.push(r * 8 + f); f += df; r += dr; } return { hit, kind: df && dr ? 'diagonal' : df ? 'row' : 'file' }; });
  }
  // Hidden attacks on one side: an enemy bishop, rook or queen aimed at your pieces with only its own piece in the way.
  // When that piece moves, the attack appears for free. This is easy to miss, because nothing is attacked yet.
  function hidden(s, victim) {
    const out = [], foe = other(victim);
    for (let i = 0; i < 64; i++) {
      if (colour(s.b[i]) !== foe || !'brq'.includes(type(s.b[i]))) continue;
      for (const { hit, kind } of lines(s.b, i)) {
        if (hit.length < 2 || colour(s.b[hit[0]]) !== foe || 'pk'.includes(type(s.b[hit[0]]))) continue;
        const aimed = []; for (const sq of hit.slice(1)) { if (colour(s.b[sq]) !== victim || type(s.b[sq]) === 'p') break; aimed.push(sq); }
        if (!aimed.length) continue;
        const serious = aimed.some(sq => worth(s.b[sq]) > worth(s.b[i]) || (worth(s.b[sq]) >= 3 && loose(s, sq))) || aimed.filter(sq => worth(s.b[sq]) >= 3).length > 1;
        if (serious) out.push({ from: i, blocker: hit[0], aimed, kind });
      }
    }
    return out;
  }
  // Squares holding my own pieces that the piece on this square protects.
  function guards(s, from) {
    const b = s.b.slice(), me = colour(b[from]), swap = b.map((p, i) => p && i !== from && colour(p) === me ? (me === 'w' ? p.toLowerCase() : p.toUpperCase()) : p);
    return targets({ ...s, b: swap }, from).filter(sq => colour(b[sq]) === me && type(b[sq]) !== 'k');
  }

  /* ---------- what one move does ---------- */
  // Returns phrases that follow "which …", most important first. own(colour) gives "your", "their" or "White’s".
  function does(s, m, own, line = [], prev = -1) {      // prev: square where a piece was just captured, if any
    const me = s.turn, foe = other(me), after = make(s, m), piece = after.b[m.to], out = [];
    const the = (sq, b = after.b) => `${own(colour(b[sq]))} ${NAME[type(b[sq])]} on ${name(sq)}`;
    const checks = inCheck(after), replies = moves(after);
    if (checks && !replies.length) return ['is checkmate'];
    const safe = exchange(after, m.to) === 0, got = taken(s, m), net = profit(s, m), long = line.length > 1 ? lineGain(s, line, me) : net;

    if (m.promo) out.push(`turns a pawn into a ${NAME[m.promo]}`);
    if (got) {
      const what = m.ep ? `${own(foe)} pawn` : the(m.to, s.b), mine = NAME[type(s.b[m.from])], theirs = m.ep ? 'pawn' : NAME[type(s.b[m.to])];
      if (m.to === prev) out.push(`takes back on ${name(m.to)}`);
      else if (net >= 1 && long >= 1) out.push(safe ? `wins ${what}` : `wins material by taking ${what}`);
      else if (net >= 0 && !safe) out.push(mine === theirs ? `trades ${mine}s on ${name(m.to)}` : `trades a ${mine} for a ${theirs}`);
      else if (net < 0 && long >= 1) out.push(`gives up a ${mine} for a ${theirs}, but wins back more`);
      else out.push(`takes ${what}`);
    }
    if (checks) {
      const direct = moves(pass({ ...after, b: after.b })).length && attacksKing(after, m.to, foe);
      out.push(direct ? `gives check to ${own(foe)} king` : `uncovers a check on ${own(foe)} king from the piece behind it`);
    }
    // Uncovers an attack: my bishop, rook or queen was stuck behind the piece that just moved.
    for (let i = 0; i < 64; i++) {
      if (i === m.to || colour(after.b[i]) !== me || !'brq'.includes(type(after.b[i]))) continue;
      const now = lines(after.b, i), was = lines(s.b, i);
      now.forEach(({ hit }, d) => {
        const t = hit[0]; if (t === undefined || was[d].hit[0] !== m.from || colour(after.b[t]) !== foe || 'pk'.includes(type(after.b[t]))) return;
        if (worth(after.b[t]) > worth(after.b[i]) || loose(after, t) || (hit[1] !== undefined && colour(after.b[hit[1]]) === foe && type(after.b[hit[1]]) !== 'p')) out.push(`uncovers an attack from ${the(i)} on ${the(t)}`);
      });
    }
    // Fork: from a safe square, attacks two or more things worth winning.
    if (safe && type(piece) !== 'k') {
      const hits = targets(after, m.to).filter(sq => type(after.b[sq]) === 'k' || worth(after.b[sq]) > worth(piece) || (worth(after.b[sq]) >= 3 && loose(after, sq)));
      if (hits.length >= 2 && hits.some(sq => type(after.b[sq]) === 'k')) { const i = out.findIndex(t => t.startsWith('gives check')); if (i >= 0) out.splice(i, 1); }      // a fork with the king in it is a check already
      if (hits.length >= 2) out.push(`forks ${and(hits.map(sq => the(sq)))}`);
    }
    // Pin and skewer
    if ('brq'.includes(type(piece)) && safe) for (const [a, z] of rays(after.b, m.to)) {
      if (z === undefined || colour(after.b[a]) !== foe || colour(after.b[z]) !== foe) continue;
      const A = worth(after.b[a]), Z = worth(after.b[z]);
      if (type(after.b[a]) === 'p') continue;
      if (Z > A && Z > worth(piece)) out.push(`pins ${the(a)} to the ${NAME[type(after.b[z])]}`);
      else if (A > Z && A > worth(piece) && Z >= 3 && loose(after, z)) { const i = type(after.b[a]) === 'k' ? out.findIndex(t => t.startsWith('gives check')) : -1; if (i >= 0) out.splice(i, 1); out.push(`skewers ${the(a)} and the ${NAME[type(after.b[z])]} behind it`); }
    }
    // Threat: what would I take next if they did nothing? Only counts if it was not there before.
    if (!checks) {
      const next = pass(after), was = bestCapture(s), now = bestCapture(next);
      const mate = moves(next).find(x => { const z = make(next, x); return inCheck(z) && !moves(z).length; });
      if (mate) out.push(`threatens checkmate with ${toSan(next, mate)}`);
      else if (now && now.gain >= 2 && !(inCheck(s) && now.m.from !== m.to) && !now.m.promo && !now.m.ep && (!was || was.m.to !== now.m.to || was.gain < now.gain) && !out.some(t => t.startsWith('forks') || (t.startsWith('uncovers an attack') && t.endsWith(' on ' + the(now.m.to)))))
        out.push(now.m.from === m.to && type(after.b[now.m.to]) === type(piece) && targets(after, now.m.to).includes(m.to)
          ? `offers a trade of ${NAME[type(piece)]}s` : out.some(t => t.startsWith(`pins ${the(now.m.to)}`)) ? (type(after.b[now.m.to]) === 'q' ? 'attacks it' : 'threatens to win it') : `${type(after.b[now.m.to]) === 'q' ? 'attacks' : 'threatens to win'} ${the(now.m.to)}`);
    }
    // Stands in front of a pawn that was one step from becoming a queen.
    const runner = m.to + (foe === 'w' ? 8 : -8);
    if (safe && !got && m.to >> 3 === (foe === 'w' ? 0 : 7) && s.b[runner] === (foe === 'w' ? 'P' : 'p')) out.push(`blocks ${the(runner)} before it can become a queen`);
    // Rescue: something of mine could have been taken for free before, and now it cannot.
    if (!got && !inCheck(s)) {
      const danger = bestCapture(pass(s));
      if (danger && danger.gain >= 1 && (!danger.m.promo || s.b[danger.m.to]) && !danger.m.ep) {
        const sq = danger.m.to;
        if (sq === m.from) { if (safe) out.push(`moves ${the(sq, s.b)} out of danger`); }
        else if (after.b[sq] === s.b[sq] && exchange(after, sq) === 0 && (!checks || guards(after, m.to).includes(sq))) out.push(`protects ${the(sq)}`);      // after a check they cannot take it right now, which is not protection
      }
    } else if (inCheck(s) && !got) out.push(m.from === s.b.indexOf(me === 'w' ? 'K' : 'k') ? 'steps out of check' : 'blocks the check');

    // Protects something that needed it: a piece with no protection, or one that a hidden attack is aimed at.
    if (out.length < 2 && !m.castle) {
      const aimed = hidden(s, me).flatMap(h => h.aimed), kept = guards(after, m.to).filter(sq => worth(after.b[sq]) >= 3 && (aimed.includes(sq) || (s.full > 6 && s.b[sq] && loose(s, sq) && attackedNow(s, sq, foe))));
      if (kept.length && !out.some(t => t.startsWith('protects'))) out.push(`protects ${and(kept.map(sq => the(sq)))}`);
    }
    // Quieter, general ideas. Only used when there is nothing sharper to say.
    if (!out.length) {
      const t = type(piece), home = me === 'w' ? 7 : 0, file = m.to % 8, empty = p => [...Array(8).keys()].every(r => !p(after.b[r * 8 + file], r));
      const pieces = after.b.filter(x => x && !'pk'.includes(type(x))).length;
      if (m.castle) out.push(`tucks ${own(me)} king away safely and brings the rook into the game`);
      else if ('nb'.includes(t) && m.from >> 3 === home && s.full <= 15) out.push(`develops ${own(me)} ${NAME[t]}${file % 7 ? ' to a useful square' : ''}`);
      else if (t === 'p' && ['d4', 'e4', 'd5', 'e5'].includes(name(m.to)) && s.full <= 12) out.push('takes space in the centre');
      else if (t === 'p' && [file - 1, file, file + 1].every(f => f < 0 || f > 7 || [...Array(8).keys()].every(r => { const ahead = me === 'w' ? r < m.to >> 3 : r > m.to >> 3; return !(ahead && after.b[r * 8 + f] === (me === 'w' ? 'p' : 'P')); }))) out.push('pushes a passed pawn, one that no enemy pawn can stop');
      else if (t === 'r' && empty(p => p && type(p) === 'p')) out.push(`puts ${own(me)} rook on the open ${'abcdefgh'[file]}-file`);
      else if (t === 'k') {
        const Q = foe === 'w' ? 'Q' : 'q', near = i => Math.max(Math.abs(i % 8 - 3.5), Math.abs((i >> 3) - 3.5)), risky = q => moves(q).filter(x => { const z = make(q, x); return inCheck(z) && !exchange(z, x.to); }).length;
        if (after.b.includes(Q)) { if (!inCheck(s) && risky(after) < risky(pass(s))) out.push(`takes ${own(me)} king away from some of ${own(foe)} checks`); }
        else if (pieces <= 6 && near(m.to) < near(m.from)) out.push(`brings ${own(me)} king into play now that few pieces are left`);
      }
    }
    return out;
  }
  const attackedNow = (s, sq, foe) => moves({ ...s, turn: foe, ep: -1 }).some(m => m.to === sq);
  const attacksKing = (s, from, foe) => targets(s, from).some(sq => s.b[sq] === (foe === 'w' ? 'K' : 'k'));
  // Enemy pieces that the piece on this square attacks.
  function targets(s, from) {
    const b = s.b, foe = other(colour(b[from])), t = type(b[from]), f = from % 8, r = from >> 3, out = [];
    const look = (x, y) => { if (x >= 0 && x < 8 && y >= 0 && y < 8 && colour(b[y * 8 + x]) === foe) out.push(y * 8 + x); };
    if (t === 'n') [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]].forEach(([x, y]) => look(f + x, r + y));
    else if (t === 'p') [-1, 1].forEach(x => look(f + x, r + (foe === 'b' ? -1 : 1)));
    else if (t === 'k') for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) look(f + x, r + y);
    else rays(b, from).forEach(([a]) => { if (a !== undefined && colour(b[a]) === foe) out.push(a); });
    return out;
  }
  // Not protected by anything: swap in an enemy piece and see if its own side could take it back.
  function loose(s, sq) {
    const c = colour(s.b[sq]), b = s.b.slice(); b[sq] = c === 'w' ? 'q' : 'Q';
    return !moves({ ...s, b, turn: c, ep: -1 }).some(m => m.to === sq);
  }

  const AMOUNT = n => n < 1.5 ? 'a pawn' : n < 2.5 ? 'about two pawns' : n < 4.5 ? 'about a knight or bishop' : n < 6.5 ? 'about a rook' : n < 8 ? 'about a rook and two pawns' : 'about a queen';

  /* ---------- putting it into words ----------
     before: position, san: move played, a / b: engine score before and after ({cp} or {mate}, White’s view),
     best: engine’s line from before, reply: engine’s line after the move, verdict: { name, lost }, side: 'w', 'b' or null,
     prev: the square of the last capture, if the move before this one was a capture */
  const explain = facts => review(facts).text;
  // The same, with the parts kept separate: the full text, why it went wrong, and which kind of mistake it was.
  function review({ before, san, a, b, best, reply, verdict, side, prev = -1 }) {
    const me = before.turn, foe = other(me), sign = me === 'w' ? 1 : -1, m = fromSan(before, san), after = make(before, m);
    const own = c => side ? (c === side ? 'your' : 'their') : c === 'w' ? 'White’s' : 'Black’s';
    const yours = side === me, You = side ? (yours ? 'You' : 'Your opponent') : me === 'w' ? 'White' : 'Black';
    const Them = side ? (yours ? 'your opponent' : 'you') : foe === 'w' ? 'White' : 'Black';
    const does2 = (s, mv, line, at = prev) => and(does(s, mv, own, line, at).slice(0, 2));
    const pct = e => Math.round(me === 'w' ? Engine.win(e) : 100 - Engine.win(e)), was = pct(a), now = pct(b);
    const mateFor = e => e.mate ? e.mate * sign : 0;

    if (!moves(after).length) return { kind: 'plan', why: inCheck(after) ? '' : 'It is stalemate, so the game is a draw.', text: inCheck(after) ? `${san} is checkmate. ${yours ? 'Well finished.' : side ? 'Look back a few moves to find where this could have been stopped.' : ''}`.trim() : `${san} is stalemate, so the game is a draw.` };

    const bestSan = best && best[0], same = bestSan === san, bestMove = bestSan && fromSan(before, bestSan);
    const replySan = reply && reply[0], replyMove = replySan && fromSan(after, replySan), replyDoes = replyMove ? does2(after, replyMove, reply, before.b[m.to] || m.ep ? m.to : -1) : '';
    const bestDoes = bestMove ? does2(before, bestMove, best) : '', played = does2(before, m, reply ? [san, ...reply] : [san]);
    // "Bc4+ (their bishop, b5 to c4)", so it is always clear whose piece moves and where from.
    const spell = (s, mv, text) => `${text} (${mv.castle ? own(s.turn) + ' king castles' : `${own(s.turn)} ${NAME[type(s.b[mv.from])]}, ${name(mv.from)} to ${name(mv.to)}`})`;
    const replyFull = replyMove ? spell(after, replyMove, replySan) : '', bestFull = bestMove ? spell(before, bestMove, bestSan) : '';
    const whose = side ? (yours ? 'Your opponent’s' : 'Your') : own(foe);
    const out = [], bad = verdict.name && !same;

    if (!bad) {
      if (same) out.push(`${yours ? 'Well played. ' : ''}${san} is the engine’s first choice here.`);
      else out.push(`${san} is a good move. The engine has no complaint.`);
      if (played) out.push(`It ${played}.`);
      if (!same && bestDoes && bestDoes !== played) out.push(`It would slightly prefer ${bestFull}, which ${bestDoes}.`);
      if (now <= 20) out.push(yours ? 'You are well behind by now, so the lesson from this game is earlier on.' : side ? 'They are well behind by now.' : '');
      else if (yours && replyMove && replyMove.to !== m.to && /^(wins|forks|threatens checkmate)/.test(replyDoes)) out.push(`Watch out for ${replyFull} next, which ${replyDoes}.`);
      return { kind: '', why: played ? `It ${played}.` : '', text: out.filter(Boolean).join(' ') };
    }

    let sort = 'plan';
    const kind = { Inaccuracy: 'an inaccuracy', Mistake: 'a mistake', Blunder: 'a blunder' }[verdict.name];
    out.push(`${san} is ${kind}. ${yours ? 'Your' : side ? 'Their' : You + '’s'} winning chances went from ${was}% to ${now}%.`);

    const loses = -lineGain(before, [san, ...(reply || [])], me), wins = best && best.length ? lineGain(before, best, me) : 0;
    let tip = '';
    let peeks = false;                                    // true when the reason gives away what the better move is about
    // A checkmate more than three moves away is not something people work out, so it is explained as what it is on the board: an open king.
    const NEAR = 3, theyMate = mateFor(b) < 0 && !(mateFor(a) < 0) ? -mateFor(b) : 0, youMate = mateFor(a) > 0 && !(mateFor(b) > 0) ? mateFor(a) : 0, who = yours ? 'you' : side ? 'they' : You;
    let theirMove = false;
    // Hard to spot: checked on 835 real mistakes by players rated 1000 to 1300. For moves like these, 22% found the best answer. For all the others, 47% did.
    const takes = replyMove && !!(after.b[replyMove.to] || replyMove.ep), unseen = !replyMove ? '' : theyMate > NEAR && !takes ? `After ${san}, Stockfish sees a forced checkmate in ${theyMate}.`
      : takes && replyMove.to !== m.to && profit(after, replyMove) < 0 ? 'The best answer starts by giving something up.'
      : !takes && verdict.lost >= 15 && !inCheck(make(after, replyMove)) && ![1, 3, 5, 7].some(n => n <= reply.length && lineGain(after, reply.slice(0, n), foe) >= 1) ? 'The best answer takes nothing and gives no check, so it is easy to miss.' : '';
    const hard = youMate > NEAR ? `Stockfish saw a forced checkmate in ${youMate}. Few players rated 1000 to 1300 finish one this long.` : unseen ? `${unseen} In test games by players rated 1000 to 1300, only about 1 in 5 found the best answer to a move like this.` : '';
    if (theyMate > NEAR && replyMove && checks(after, reply, foe) >= 2) {
      out.push(`${cap(own(me))} king is open. ${cap(Them)} can keep checking it, starting with ${replyFull}.`); theirMove = true;
      sort = 'king'; tip = 'Before you start your own plan, make sure your king is safe from checks.';
    } else if (youMate > NEAR && bestMove && checks(before, best, me) >= 2) {
      out.push(`${cap(own(foe))} king was open. ${cap(who)} could have kept checking it.`); peeks = true;
      sort = 'chance'; tip = 'When their king is open, look at every check first.';
    } else if (theyMate && theyMate <= NEAR) {
      out.push(theyMate === 1 ? `It allows checkmate on the next move${replyFull ? `: ${replyFull}` : ''}.` : `It allows a forced checkmate in ${theyMate} moves${replyFull ? `, starting with ${replyFull}` : ''}.`);
      sort = 'mate'; tip = 'Before you move, look at every check your opponent will have.';
    } else if (youMate && youMate <= NEAR) {
      out.push(youMate === 1 ? `${bestSan} was checkmate.` : `There was a forced checkmate in ${youMate} moves, starting with ${bestSan}.`);
      sort = 'missedMate'; tip = 'When their king is exposed, look at every check first.';
    } else if (loses >= 1 && loses + wins >= 1 && replyMove) {
      const hit = bestCapture(after), sq = hit && hit.m.to, first = replyMove.to;
      const already = sq !== null && sq !== undefined && sq !== m.to && before.b[sq] === after.b[sq] && exchange(pass(before), sq) > 0;
      const fair = before.b[m.to] && worth(before.b[m.to]) >= worth(before.b[m.from]);      // a trade: "can simply be taken" would be wrong
      if (hit && first === sq && sq === m.to && !fair) { out.push(`The ${NAME[type(after.b[sq])]} can simply be taken on ${name(sq)}.`); sort = 'hung'; tip = 'Before you move a piece, count who attacks and who defends its new square.'; }
      else if (hit && first === sq && already) { out.push(`${cap(own(me))} ${NAME[type(after.b[sq])]} on ${name(sq)} was already under attack, and this does not deal with it.`); sort = 'threat'; tip = 'After each of their moves, ask what it attacks before you start your own plan.'; }
      else if (hit && first === sq && sq !== m.to && after.b[sq]) { out.push(`It leaves ${own(me)} ${NAME[type(after.b[sq])]} on ${name(sq)} open to capture.`); sort = 'loose'; tip = 'Before you move, check that all your pieces will still be protected.'; }
      else { sort = 'tactic'; tip = 'Before you move, look at every check and capture your opponent will have.'; }
      const swap = trade(after, reply, me, own, who, m.ep ? 'pawn' : before.b[m.to] ? NAME[type(before.b[m.to])] : '');
      // Does the sentence about their answer already say what you lose? If not, say it, and how soon.
      const told = /^(wins|forks|skewers|turns|gives up|is checkmate)|threatens (to win|checkmate)|(^|and )(wins|forks)/.test(replyDoes), soon = when(after, reply, foe) <= 4;
      out.push(swap ? `${Them === 'you' ? 'You' : cap(Them)} can play ${replySan}. ${swap}` : `${Them === 'you' ? 'You' : cap(Them)} can play ${replyFull}${replyDoes ? ', which ' + replyDoes : ''}.${told ? '' : ` ${soon ? 'Within a few moves' : 'Later on'}, that costs ${yours ? 'you' : side ? 'them' : You} ${AMOUNT(loses)}.`}`);
    } else if (wins + loses >= 1 && wins >= 1 && !(before.full <= 12 && !/wins|forks|check|threatens|attacks|takes (?!space)|trades|pins|skewers|gives up/.test(bestDoes))) {      // a quiet opening move did not win anything: in the engine’s line someone gave a pawn away
      const far = when(before, best, me) > 5;               // a win that only shows after many moves is not something you missed on the board
      const own2 = Math.min(-loses, lineGain(before, [san, ...(reply || []).slice(0, -1)], me));      // only what is really won, not a capture the line happens to stop on
      out.push(own2 >= 1 && wins - own2 >= 1 ? `This wins something too, but ${who} could have won ${AMOUNT(wins - own2)} more.` : far ? `The better move wins ${AMOUNT(wins)} in the end, but only after several more moves.` : `No material is lost, but ${who} could have won ${AMOUNT(wins)}${/wins|forks|check|threatens|attacks|takes (?!space)/.test(bestDoes) ? '' : ' within a few moves'}.`);
      sort = 'chance'; peeks = true; tip = far ? 'Before you choose a move, compare it with one or two others.' : 'Before you move, look at every capture you have.';
    } else {
      const r = reason({ s: before, m, after, bestMove, best, reply, replyMove, replyFull, own, Them, me, foe, prev, drop: was - now });
      out.push(r.text); sort = r.kind; tip = r.tip; peeks = !!r.peeks;
    }
    if (bestSan) out.push(`Better was ${bestFull}${bestDoes ? ', which ' + bestDoes : ''}.${best.length > 2 ? ` Play could go on: ${best.slice(0, 4).map((x, i) => `${x} (${side ? ((i % 2 === 0) === yours ? 'you' : 'them') : (i % 2 === 0) === (me === 'w') ? 'White' : 'Black'})`).join(', ')}.` : ''}`);
    if (yours && tip) out.push('Tip: ' + tip);
    // First line: the verdict. Then why, what was better, and a tip, each on its own line.
    const from = out.findIndex(t => t.startsWith('Better was')), end = from < 0 ? out.length - (yours && tip ? 1 : 0) : from;
    const why = out.slice(1, end).join(' ');
    return { kind: sort, why, peeks, theirMove, hard, text: [out[0], why, ...out.slice(end)].filter(Boolean).join('\n') };
  }
  // After how many moves in a line side c is at least a pawn up, for good. 99: never.
  function when(from, line, c) {
    let at = 99; for (let i = (line || []).length; i > 0; i--) { if (lineGain(from, line.slice(0, i), c) < 1) break; at = i; }
    return at;
  }
  // How many times side c gives check in a line.
  function checks(from, line, c) {
    let p = from, n = 0; for (const x of line || []) { const m = fromSan(p, x); if (!m) break; const next = make(p, m); if (p.turn === c && inCheck(next)) n++; p = next; }
    return n;
  }
  // The better move steps away from a row of checks: s is before the move, best and reply are the two lines.
  function escapes(s, san, best, reply) {
    const b = best && best[0] && fromSan(s, best[0]), m = fromSan(s, san); if (!b || !m || type(s.b[b.from]) !== 'k') return '';
    const foe = other(s.turn); return checks(make(s, m), reply, foe) >= 2 && checks(s, best, foe) <= 1 ? 'It steps away, so their checks run out.' : '';
  }

  /* ---------- a trade, one step at a time ----------
     Follows the captures in a line and says who takes what, then what it adds up to. Returns '' when there is only one capture,
     or when it does not add up to a loss for me. first: what my own move had just taken. */
  function trade(from, line, me, own, who, first = '') {
    let p = from, last = -1; const queened = new Set(), lost = [], won = first ? [first] : [], say = [];
    for (const san of line) {
      const m = fromSan(p, san); if (!m || !(p.b[m.to] || m.ep)) break;
      const victim = m.ep || queened.has(m.to) ? 'pawn' : NAME[type(p.b[m.to])], piece = NAME[type(p.b[m.from])], c = p.turn;      // a new queen was a pawn a moment ago
      say.push(m.to === last ? `${cap(own(c))} ${piece} takes back.` : `${say.length ? `Then ${own(c)}` : cap(own(c))} ${piece} takes ${own(other(c))} ${victim} on ${name(m.to)}${m.promo ? ` and becomes a ${NAME[m.promo]}` : ''}.`);
      (c === me ? won : lost).push(victim); queened.delete(m.to); if (m.promo) queened.add(m.to); p = make(p, m); last = m.to;
    }
    // The same piece on both sides cancels out.
    const even = [...lost]; for (const x of even) if (won.includes(x)) { lost.splice(lost.indexOf(x), 1); won.splice(won.indexOf(x), 1); }
    const value = l => l.reduce((n, x) => n + VALUE[Object.keys(NAME).find(k => NAME[k] === x)], 0);
    if (say.length < 2 || value(lost) - value(won) < 1) return '';
    const list = l => and([...new Set(l)].sort((x, y) => value([y]) - value([x])).map(x => { const n = l.filter(y => y === x).length; return n > 1 ? `${['two', 'three', 'four'][n - 2] || n} ${x}s` : `a ${x}`; }));
    return `${say.join(' ')} In total ${who} lose${/^(White|Black)$/.test(who) ? 's' : ''} ${list(lost)}${won.length ? ` for ${list(won)}` : ''}.`;
  }

  /* ---------- why a move was bad when nothing was lost at once ----------
     Goes through the usual reasons, most important first, and stops at the first one that is true on this board. */
  const TIP = {
    tactic: 'Before you move, ask what your opponent would most like to play next.',
    king: 'Castle early, and before you move a pawn near your king, ask who can attack it.',
    pawn: 'Before you move a pawn near your king, ask who can attack it.',
    checks: 'Before you start your own plan, make sure your king is safe from checks.',
    side: 'Before you castle, compare both sides and pick the safer one.',
    slow: 'In the opening, use each move to bring out a new piece, take the centre or castle.',
    trade: 'Before you trade, ask who the trade helps. Trade when you are ahead, and avoid it when you are behind.',
    end: 'With few pieces left, bring your king forward and look after passed pawns.',
    plan: 'When there is nothing to capture or protect, improve your worst-placed piece.',
    look: 'Before you choose a move, look at the checks and captures you have.',
    compare: 'Before you choose a move, compare it with one or two others.',
    passed: 'Before a pawn trade, check whether it leaves a pawn that nothing can stop.',
    rim: 'Keep your knights near the middle, where they reach the most squares.',
  };
  function reason({ s, m, after, bestMove, best, reply, replyMove, replyFull, own, Them, me, foe, prev, drop }) {
    const my = own(me), their = own(foe), full = s.full, piece = type(s.b[m.from]), home = me === 'w' ? 7 : 0, mine = my === 'your', say = (kind, text, tip = kind, peeks = false) => ({ kind, text, tip: TIP[tip === 'plan' && best && best[0] ? planTip(s, best[0], drawback(s, m, own)) : tip], peeks });
    const you = mine ? 'you' : my === 'their' ? 'they' : me === 'w' ? 'White' : 'Black', were = you === 'White' || you === 'Black' ? 'was' : 'were', Them2 = cap(Them);
    const bestDid = bestMove ? does(s, bestMove, own, best, prev) : [], did = does(s, m, own, [], prev), z = bestMove && make(s, bestMove);
    const few = s.b.filter(x => x && !'pk'.includes(type(x))).length <= 6, lead = material(s, me);

    // Their answer attacks something, and it would not have worked against the better move.
    if (replyMove) {
      const taken = exchange(make(after, replyMove), replyMove.to) > 0, hits = does(after, replyMove, own, reply, s.b[m.to] || m.ep ? m.to : -1).filter(t => /^(is checkmate|wins|forks|pins|skewers|uncovers|threatens|attacks)/.test(t) && !(taken && /^(threatens|attacks)/.test(t))), r = z && fromSan(z, reply[0]);
      if (hits.length && !(r && does(z, r, own, [reply[0]]).includes(hits[0]))) return say('tactic', `It lets ${Them} play ${replyFull}, which ${and(hits.slice(0, 2))}.`);
    }
    // The king: checks one after another, a missing pawn, or no castling any more.
    let p = after, checks = []; for (const san of reply) { const x = fromSan(p, san); if (!x) break; const next = make(p, x); if (p.turn === foe && inCheck(next) && !exchange(next, x.to)) checks.push(san); p = next; }      // a check you can answer by taking the piece is only a trade
    const same = (() => { let q = s, n = 0; for (const san of best || []) { const x = fromSan(q, san); if (!x) break; const next = make(q, x); if (q.turn === foe && inCheck(next) && !exchange(next, x.to)) n++; q = next; } return n; })();
    if (checks.length >= 2 && same < 2) return say('king', `It leaves ${my} king open to attack. ${Them2} can check it with ${and([...new Set(checks)].slice(0, 3))}.`, 'checks');
    const flaw = drawback(s, m, own);
    if (/king/.test(flaw)) return say('king', `${cap(flaw)}.`, /pawn/.test(flaw) ? 'pawn' : 'king');
    if (bestMove && bestMove.castle) return say('king', m.castle ? 'Castling was a good idea, but the other side was safer.' : `This was a good moment for ${my} king to castle.`, m.castle ? 'side' : 'king', true);
    // Something of yours that they could already take, and still can.
    const risk = bestCapture(pass(s)), still = risk && !risk.m.promo && worth(s.b[risk.m.to]) >= 3 && risk.m.to !== m.from && !inCheck(s) && !inCheck(after) && moves(after).filter(x => x.to === risk.m.to).some(x => profit(after, x) >= 1);
    if (still) return say('threat', `${cap(my)} ${NAME[type(s.b[risk.m.to])]} on ${name(risk.m.to)} was under attack, and this does not deal with it.`, 'tactic');
    // From here on the reasons are small ones. If the move cost a lot, say honestly that there is more to it.
    const deep = say('plan', 'Nothing is taken straight away, but this goes wrong a few moves later. There is no single reason I can point to, so play the moves out to see what happens.');
    if (drop >= 25) return flaw && !s.b[m.to] ? { ...deep, text: `${cap(flaw)}. There is more to it than that, so play the moves out to see it.` } : deep;
    // The opening: time and the centre.
    const wakes = x => x && /^[nb]$/.test(type(s.b[x.from])) && x.from >> 3 === home, asleep = [1, 2, 5, 6].filter(x => { const q = after.b[home * 8 + x]; return q && 'nb'.includes(type(q)) && colour(q) === me; }).length, centre = x => x && type(x.b) === 'p' && ['d4', 'e4', 'd5', 'e5'].includes(name(x.to));
    if (full <= 12) {
      if (flaw && !(s.b[m.to] && /same piece/.test(flaw))) return say(/starting square/.test(flaw) ? 'slow' : 'plan', `${cap(flaw)}.`, 'slow');
      if (wakes(bestMove) && !wakes(m) && !m.castle && asleep) return say('slow', `It does not bring out a new piece, and ${asleep === 1 ? 'a knight or bishop is' : `${asleep} of ${my} knights and bishops are`} still on ${asleep === 1 ? 'its' : 'their'} starting square${asleep === 1 ? '' : 's'}.`);
      if (replyMove && centre({ b: after.b[replyMove.from], to: replyMove.to })) return say('slow', `It lets ${Them} take space in the centre with ${reply[0]}.`);
      if (bestMove && centre({ b: s.b[bestMove.from], to: bestMove.to }) && !centre({ b: s.b[m.from], to: m.to })) return say('slow', `This was a chance to take space in the centre with a pawn.`, 'slow', true);
    }
    // Trades.
    const swap = t => /^(trades|offers a trade)/.test(t) && !/pawns/.test(t);
    if (bestMove && bestMove.to === m.to && bestMove.from !== m.from && s.b[m.to]) return say('trade', `Taking on ${name(m.to)} was right, but with a different piece.`, 'plan', true);
    if (did.some(swap) && !bestDid.some(swap)) {
      const minor = piece === 'b' && s.b[m.to] && type(s.b[m.to]) === 'n';
      return say('trade', lead <= -2 ? `${cap(you)} ${were} behind, so trading pieces makes it easier for ${Them}.` : minor ? `It gives up a bishop for a knight without getting anything for it.` : `This trade helps ${Them} more than ${mine ? 'you' : you === 'they' ? 'them' : you}.`, 'trade');
    }
    if (bestDid.some(swap) && !did.some(swap)) return say('trade', lead >= 2 ? `${cap(you)} ${were} ahead, so this was a good moment to trade pieces.` : `It passes up a useful trade on ${name(bestMove.to)}.`, 'trade', true);
    // Pawns: doubled, or a free road for one of theirs.
    const doubled = (q, c) => [...Array(8).keys()].reduce((n, f) => n + Math.max(0, [...Array(8).keys()].filter(r => q.b[r * 8 + f] === (c === 'w' ? 'P' : 'p')).length - 1), 0);
    const passed = (q, c) => [...q.b.keys()].filter(i => q.b[i] === (c === 'w' ? 'P' : 'p') && [i % 8 - 1, i % 8, i % 8 + 1].every(f => f < 0 || f > 7 || [...Array(8).keys()].every(r => !((c === 'w' ? r < i >> 3 : r > i >> 3) && q.b[r * 8 + f] === (c === 'w' ? 'p' : 'P')))));
    const then = replyMove ? make(after, replyMove) : after, free = passed(then, foe).filter(i => !passed(s, foe).some(k => k % 8 === i % 8) && !exchange(then, i));      // not one that you can simply take
    if (free.length) { const at = `a passed pawn on ${name(free[0])}, one that no pawn of ${mine ? 'yours' : you === 'they' ? 'theirs' : `${you}’s`} can stop`; return say(few ? 'end' : 'plan', replyMove && !passed(after, foe).includes(free[0]) ? `It lets ${Them} play ${replyFull}, which leaves them with ${at}.` : `It gives ${Them} ${at}.`, 'passed'); }
    if (doubled(then, me) > doubled(s, me)) return say('plan', `It leaves ${my} pawns doubled, one behind the other, so they cannot protect each other.`);
    if (few && bestMove) {
      if (type(s.b[bestMove.from]) === 'k' && piece !== 'k') return say('end', `With so few pieces left, ${my} king should have joined in.`, 'end', true);
      if (type(s.b[bestMove.from]) === 'p' && passed(s, me).includes(bestMove.from)) return say('end', `${cap(my)} passed pawn on ${name(bestMove.from)} should have moved forward.`, 'end', true);
      if (piece === 'k') return say('end', `${cap(my)} king goes the wrong way.`, 'end');
    }
    if (flaw && !s.b[m.to]) return say('plan', `${cap(flaw)}.`);
    // Room to move: how many squares the pieces have, compared with the better move.
    const room = q => { const n = moves(q.turn === me ? q : pass(q)); return n.length; }, less = z ? room(z) - room(after) : 0;
    if (less >= 6) return say('plan', `It leaves ${my} pieces less room to move than the better move does.`);
    return drop >= 12 ? deep : say('plan', 'Nothing is lost at once. The better move simply does more for the position.');
  }
  // What is wrong with a quiet move, using the usual rules of thumb.
  // Which advice fits when no single thing went wrong. It has to match what the better move does.
  function planTip(s, best, flaw = '') {
    const b = fromSan(s, best); return /edge of the board/.test(flaw) ? 'rim' : /[x+#]/.test(best) ? 'look' : !b || 'pk'.includes(type(s.b[b.from])) ? 'compare' : 'plan';
  }
  function drawback(s, m, own) {
    const me = s.turn, my = own(me), t = type(s.b[m.from]), home = me === 'w' ? 7 : 0, f = m.from % 8, K = s.b.indexOf(me === 'w' ? 'K' : 'k');
    const asleep = [1, 2, 5, 6].filter(x => s.b[home * 8 + x] && 'nb'.includes(type(s.b[home * 8 + x])) && colour(s.b[home * 8 + x]) === me && home * 8 + x !== m.from).length;
    const waiting = asleep === 1 ? 'a knight or bishop is still' : `${asleep} of ${my} knights and bishops are still`, early = s.full <= 12, out = [];
    if (t === 'p') {
      const knightHome = home * 8 + 6, knightSquare = (me === 'w' ? 5 : 2) * 8 + 5;
      if (f === 5 && early && K >> 3 === home && K % 8 >= 4) out.push(`moving the f-pawn loosens the squares around ${my} king`);
      if (m.to === knightSquare && s.b[knightHome] && type(s.b[knightHome]) === 'n') out.push(`it takes ${name(knightSquare)}, the knight’s best square, away from ${my} own knight`);
      if (!out.length && f >= 5 && K >> 3 === home && K % 8 >= 6) out.push(`it moves a pawn that was sheltering ${my} king`);
      if (!out.length && early && (f === 0 || f === 7) && asleep) out.push(`it spends a move on an edge pawn while ${waiting} on the starting square${asleep === 1 ? '' : 's'}`);
    } else {
      if (!m.castle && (t === 'k' || t === 'r') && s.castle && make(s, m).castle.length < s.castle.length && /[KQ]/.test(me === 'w' ? s.castle : s.castle.toUpperCase()) && early) out.push(`${my} king gives up castling${t === 'r' ? ' on that side' : ''}`);
      if (t === 'n' && [0, 7].includes(m.to % 8)) out.push('a knight on the edge of the board has very few squares to go to');
      if (!out.length && early && asleep >= 2 && m.from >> 3 !== home) out.push(`it moves the same piece again while ${waiting} on the starting squares`);
    }
    return out.slice(0, 2).join(', and ');
  }
  const cap = t => t[0].toUpperCase() + t.slice(1);
  // Can the side to move force checkmate with checks alone, in at most n moves? Returns the moves, or null.
  function mateLine(s, n) {
    const checks = moves(s).map(m => ({ m, z: make(s, m) })).filter(x => inCheck(x.z));
    for (const { m, z } of checks) if (!moves(z).length) return [toSan(s, m)];
    if (n > 1) for (const { m, z } of checks) {
      let line = null;
      for (const r of moves(z)) { const t = mateLine(make(z, r), n - 1); if (!t) { line = null; break; } if (!line || t.length + 1 > line.length) line = [toSan(z, r), ...t]; }
      if (line) return [toSan(s, m), ...line];
    }
    return null;
  }
  // The point of a move when it is a checkmate two moves away, which the engine's numbers do not say.
  function idea(s, san) {
    const m = fromSan(s, san), after = m && make(s, m); if (!after || inCheck(after) || !moves(after).length) return null;
    const t = mateLine(pass(after), 2); if (!t || t.length < 3) return null;
    // What if they grab something instead of stopping it? Play that out too.
    const grab = moves(after).filter(x => worth(after.b[x.to]) >= 3).sort((a, b) => worth(after.b[b.to]) - worth(after.b[a.to])).map(x => ({ x, l: mateLine(make(after, x), 2) })).find(g => g.l);
    const mine = l => l.filter((_, i) => i % 2 === 0).map(x => x.replace(/[+#]/g, ''));
    return { text: `It threatens checkmate: ${mine(t).join(', then ')}.${grab ? ` If they take your ${NAME[type(after.b[grab.x.to])]} on ${name(grab.x.to)}, that is exactly what happens.` : ''}`, line: grab ? [san, toSan(after, grab.x), ...grab.l] : null };
  }
  // What the other side was threatening before this move: what would they do if you passed?
  // What they would do if you did nothing: checkmate you, or win something. null when there is nothing.
  function danger(s) {
    if (inCheck(s)) return null;
    const n = pass(s), mate = moves(n).find(m => { const z = make(n, m); return inCheck(z) && !moves(z).length; }), best = mate ? { m: mate, mate: true } : bestCapture(n);
    return best && (mate || best.gain >= 1) ? best : null;
  }
  function threat(s, side) {
    const own = c => c === side ? 'your' : 'their';
    if (inCheck(s)) return 'You were in check, so dealing with that came first.';
    const n = pass(s), best = danger(s);
    if (!best) {
      const h = hidden(s, side)[0], at = sq => `${own(colour(s.b[sq]))} ${NAME[type(s.b[sq])]} on ${name(sq)}`;
      return h ? `Watch out before this move: ${at(h.from)} was aimed at ${and(h.aimed.map(at))}, with only their own ${NAME[type(s.b[h.blocker])]} in the way.` : 'Your opponent had no direct threat before this move.';
    }
    const what = does(n, best.m, own)[0];
    return `Their threat before this move: ${toSan(n, best.m)} (their ${NAME[type(n.b[best.m.from])]}, ${name(best.m.from)} to ${name(best.m.to)})${what ? ', which ' + what : ''}.`;
  }
  // The most natural capture in a position, for when the engine gave no line.
  function likely(s) { const best = bestCapture(s); return best ? [toSan(s, best.m)] : []; }
  const pieceName = p => NAME[type(p)];
  return { explain, review, threat, danger, likely, pieceName, mateLine, idea,
    tools: { trade, escapes, VALUE, NAME, type, worth, other, and, pass, exchange, profit, bestCapture, lineGain, lines, hidden, guards, does, loose, drawback, planTip, AMOUNT, cap } };
})();
