/* chess.js: the rules of chess.
   A position is { b, turn, castle, ep, half, full }.
   b is an array of 64 squares, a8 = 0 ... h1 = 63. White pieces are upper case. */
const Chess = (() => {
  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const KNIGHT = [[1,2],[2,1],[2,-1],[1,-2],[-1,-2],[-2,-1],[-2,1],[-1,2]];
  const DIAG = [[1,1],[1,-1],[-1,1],[-1,-1]];
  const LINE = [[1,0],[-1,0],[0,1],[0,-1]];
  const KING = DIAG.concat(LINE);

  const name = i => 'abcdefgh'[i % 8] + (8 - (i >> 3));
  const index = s => 'abcdefgh'.indexOf(s[0]) + (8 - +s[1]) * 8;
  const colour = p => !p ? null : p === p.toUpperCase() ? 'w' : 'b';
  const other = c => c === 'w' ? 'b' : 'w';

  function parseFen(fen) {
    const [rows, turn, castle, ep, half, full] = fen.trim().split(/\s+/);
    const b = [];
    for (const ch of rows.replace(/\//g, '')) {
      if (/\d/.test(ch)) for (let i = 0; i < +ch; i++) b.push('');
      else b.push(ch);
    }
    if (b.length !== 64) throw new Error('That starting position is not valid.');
    return { b, turn: turn || 'w', castle: !castle || castle === '-' ? '' : castle,
      ep: ep && ep !== '-' ? index(ep) : -1, half: +half || 0, full: +full || 1 };
  }

  function toFen(s) {
    let out = '';
    for (let r = 0; r < 8; r++) {
      let gap = 0;
      for (let f = 0; f < 8; f++) {
        const p = s.b[r * 8 + f];
        if (!p) gap++; else { if (gap) out += gap; gap = 0; out += p; }
      }
      if (gap) out += gap;
      if (r < 7) out += '/';
    }
    return `${out} ${s.turn} ${s.castle || '-'} ${s.ep >= 0 ? name(s.ep) : '-'} ${s.half} ${s.full}`;
  }

  // The square reached from i by moving df files and dr rows, or -1 if off the board.
  function step(i, df, dr) {
    const f = i % 8 + df, r = (i >> 3) + dr;
    return f < 0 || f > 7 || r < 0 || r > 7 ? -1 : r * 8 + f;
  }

  function attacked(b, sq, by) {
    const is = (i, t) => i >= 0 && b[i] && colour(b[i]) === by && t.includes(b[i].toLowerCase());
    const pawnRow = by === 'w' ? 1 : -1;
    if (is(step(sq, 1, pawnRow), 'p') || is(step(sq, -1, pawnRow), 'p')) return true;
    if (KNIGHT.some(([f, r]) => is(step(sq, f, r), 'n'))) return true;
    if (KING.some(([f, r]) => is(step(sq, f, r), 'k'))) return true;
    const slide = (dirs, t) => dirs.some(([f, r]) => {
      let i = step(sq, f, r);
      while (i >= 0 && !b[i]) i = step(i, f, r);
      return is(i, t);
    });
    return slide(DIAG, 'bq') || slide(LINE, 'rq');
  }

  const inCheck = (s, c = s.turn) => attacked(s.b, s.b.indexOf(c === 'w' ? 'K' : 'k'), other(c));

  function make(s, m) {
    const b = s.b.slice(), p = b[m.from], white = s.turn === 'w';
    const capture = b[m.to] || m.ep;
    b[m.to] = m.promo ? (white ? m.promo.toUpperCase() : m.promo) : p;
    b[m.from] = '';
    if (m.ep) b[m.to + (white ? 8 : -8)] = '';
    if (m.castle) {
      const row = m.from - 4;
      if (m.castle === 'k') { b[row + 5] = b[row + 7]; b[row + 7] = ''; }
      else { b[row + 3] = b[row]; b[row] = ''; }
    }
    let castle = s.castle;
    const lose = { 60: 'KQ', 4: 'kq', 63: 'K', 56: 'Q', 7: 'k', 0: 'q' };
    for (const sq of [m.from, m.to]) for (const c of lose[sq] || '') castle = castle.replace(c, '');
    const pawn = p.toLowerCase() === 'p';
    return { b, turn: other(s.turn), castle,
      ep: pawn && Math.abs(m.to - m.from) === 16 ? (m.from + m.to) / 2 : -1,
      half: pawn || capture ? 0 : s.half + 1, full: s.full + (white ? 0 : 1) };
  }

  function moves(s) {
    const { b, turn } = s, foe = other(turn), list = [];
    for (let i = 0; i < 64; i++) {
      if (colour(b[i]) !== turn) continue;
      const t = b[i].toLowerCase();
      if (t === 'p') {
        const d = turn === 'w' ? -1 : 1, r = i >> 3;
        const add = (to, extra) => {
          if (to >> 3 === 0 || to >> 3 === 7) for (const promo of 'qrbn') list.push({ from: i, to, promo });
          else list.push({ from: i, to, ...extra });
        };
        const one = step(i, 0, d);
        if (one >= 0 && !b[one]) {
          add(one);
          const two = step(i, 0, 2 * d);
          if (r === (turn === 'w' ? 6 : 1) && !b[two]) add(two);
        }
        for (const df of [-1, 1]) {
          const to = step(i, df, d);
          if (to < 0) continue;
          if (colour(b[to]) === foe) add(to);
          else if (to === s.ep) add(to, { ep: true });
        }
      } else if (t === 'n' || t === 'k') {
        for (const [f, r] of t === 'n' ? KNIGHT : KING) {
          const to = step(i, f, r);
          if (to >= 0 && colour(b[to]) !== turn) list.push({ from: i, to });
        }
        if (t === 'k' && i === (turn === 'w' ? 60 : 4) && !attacked(b, i, foe)) {
          const K = turn === 'w' ? 'K' : 'k', Q = turn === 'w' ? 'Q' : 'q';
          if (s.castle.includes(K) && !b[i + 1] && !b[i + 2] && !attacked(b, i + 1, foe))
            list.push({ from: i, to: i + 2, castle: 'k' });
          if (s.castle.includes(Q) && !b[i - 1] && !b[i - 2] && !b[i - 3] && !attacked(b, i - 1, foe))
            list.push({ from: i, to: i - 2, castle: 'q' });
        }
      } else {
        const dirs = t === 'b' ? DIAG : t === 'r' ? LINE : KING;
        for (const [f, r] of dirs) {
          let to = step(i, f, r);
          while (to >= 0) {
            if (colour(b[to]) !== turn) list.push({ from: i, to });
            if (b[to]) break;
            to = step(to, f, r);
          }
        }
      }
    }
    return list.filter(m => !inCheck(make(s, m), turn));
  }

  // Move -> "Nbd7", "exd5", "O-O", "e8=Q#"
  function toSan(s, m) {
    const p = s.b[m.from].toLowerCase(), after = make(s, m);
    let out;
    if (m.castle) out = m.castle === 'k' ? 'O-O' : 'O-O-O';
    else {
      const x = s.b[m.to] || m.ep ? 'x' : '';
      if (p === 'p') out = (x ? name(m.from)[0] + 'x' : '') + name(m.to) + (m.promo ? '=' + m.promo.toUpperCase() : '');
      else {
        const rivals = moves(s).filter(o => o.to === m.to && o.from !== m.from && s.b[o.from] === s.b[m.from]);
        let which = '';
        if (rivals.length) {
          const sameFile = rivals.some(o => o.from % 8 === m.from % 8);
          const sameRank = rivals.some(o => o.from >> 3 === m.from >> 3);
          which = !sameFile ? name(m.from)[0] : !sameRank ? name(m.from)[1] : name(m.from);
        }
        out = p.toUpperCase() + which + x + name(m.to);
      }
    }
    if (inCheck(after)) out += moves(after).length ? '+' : '#';
    return out;
  }

  // "Nbd7" -> move, or null if it is not legal here
  function fromSan(s, text) {
    const t = text.replace(/[+#!?]/g, '').replace(/0/g, 'O');
    const legal = moves(s);
    if (t === 'O-O' || t === 'O-O-O') return legal.find(m => m.castle === (t === 'O-O' ? 'k' : 'q')) || null;
    const g = t.match(/^([KQRBN])?([a-h])?([1-8])?x?([a-h][1-8])(?:=?([QRBN]))?$/);
    if (!g) return null;
    const want = (g[1] || 'P').toLowerCase(), to = index(g[4]);
    return legal.find(m => m.to === to && !m.castle && s.b[m.from].toLowerCase() === want &&
      (!g[2] || name(m.from)[0] === g[2]) && (!g[3] || name(m.from)[1] === g[3]) &&
      (m.promo || '') === (g[5] || '').toLowerCase()) || null;
  }

  // "e2e4" -> move. Lichess writes castling as king-takes-rook (e1h1), so accept that too.
  function fromUci(s, u) {
    const from = index(u), to = index(u.slice(2, 4)), promo = u[4];
    return moves(s).find(m => m.from === from && (m.promo || undefined) === promo &&
      (m.to === to || (m.castle && s.b[to] && to === m.from + (m.castle === 'k' ? 3 : -4)))) || null;
  }

  // Play a list of SAN moves. Returns every position and move along the way.
  function replay(sans, fen = START) {
    const positions = [parseFen(fen)], played = [null];
    for (const san of sans) {
      const s = positions[positions.length - 1], m = fromSan(s, san);
      if (!m) throw new Error(/^(0-0|O-O|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8])/.test(san) ? `Move ${s.full || Math.ceil(positions.length / 2)}${s.turn === 'b' ? '…' : '.'} ${san} is not possible in this game. Check that you copied all of it.` : `“${san.slice(0, 20)}” is not a chess move. Paste only the PGN of a game.`);
      positions.push(make(s, m));
      played.push(m);
    }
    return { positions, played };
  }

  function parsePgn(text) {
    const chunks = text.replace(/\r/g, '').trim().split(/\n\s*\n(?=\s*\[)/);
    return chunks.map(chunk => {
      const tags = {};
      let body = chunk.replace(/^\s*\[(\w+)\s+"((?:[^"\\]|\\.)*)"\]\s*$/gm, (_, k, v) => { tags[k] = v.replace(/\\(.)/g, '$1'); return ''; });
      body = body.replace(/\{[^}]*\}/g, ' ').replace(/;.*$/gm, ' ');
      while (/\([^()]*\)/.test(body)) body = body.replace(/\([^()]*\)/g, ' ');
      const words = body.replace(/\$\d+/g, ' ').replace(/\d+\.+/g, ' ').split(/\s+/), sans = words.filter(t => t && !/^(1-0|0-1|1\/2-1\/2|\*|[!?]+)$/.test(t));
      return { tags, sans, end: words.filter(t => /^(1-0|0-1|1\/2-1\/2)$/.test(t)).pop() };      // end: the result written after the last move
    }).filter(g => g.sans.length);
  }

  return { START, name, index, colour, parseFen, toFen, moves, make, inCheck, toSan, fromSan, fromUci, replay, parsePgn };
})();
if (typeof module !== 'undefined') module.exports = Chess;
