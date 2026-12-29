/* openings.js: which opening to play next time, picked from a short list of sound, simple ones.
   For a game, it finds the last point where you were still on one of these lines and shows the move that comes next.
   If a game fits none of them, it says nothing. Every link is a page on lichess.org/opening.

   line: the moves, both sides.   why: what the last move does.   also: other good moves there, so they are never "corrected".
   not:  what is wrong with a certain move ('*' means any other move). */
const Openings = (() => {
  const LINES = [
    // As White
    { id: 'london', side: 'w', name: 'London System', full: 'Queen’s Pawn Game: London System', page: 'Queens_Pawn_Game_London_System', line: 'd4 d5 Nf3 Nf6 Bf4', why: 'It brings this bishop out before a pawn on e3 can block it.', also: ['e4', 'c4', 'Bg5'], not: { e3: 'It shuts your bishop on c1 in behind the pawn.' } },
    { id: 'italian', side: 'w', name: 'Italian Game', page: 'Italian_Game', line: 'e4 e5 Nf3 Nc6 Bc4', why: 'It brings a piece out, aims at f7 and lets you castle next.', also: ['Bb5', 'd4', 'Nc3', 'c3'], not: { d3: 'It shuts your bishop on f1 in behind the pawn.' } },
    { id: 'scandi', side: 'w', name: 'Scandinavian Defense', page: 'Scandinavian_Defense', line: 'e4 d5 exd5', why: 'If the queen takes back, you can chase it with Nc3 and bring a piece out for free.', also: ['e5', 'Nc3', 'd3', 'd4'], not: { '*': 'It leaves your pawn on e4 to be taken.' } },
    { id: 'sicilian', side: 'w', name: 'Sicilian Defense', page: 'Sicilian_Defense', line: 'e4 c5 Nf3', why: 'It brings a piece out and gets ready to play d4.', also: ['Nc3', 'c3', 'd4', 'Bc4', 'f4', 'd3', 'g3', 'b4'] },
    { id: 'french-w', side: 'w', name: 'French Defense', page: 'French_Defense', line: 'e4 e6 d4', why: 'It puts a second pawn in the centre.', also: ['Nf3', 'd3', 'Nc3', 'c4'] },
    { id: 'caro-w', side: 'w', name: 'Caro-Kann Defense', page: 'Caro-Kann_Defense', line: 'e4 c6 d4', why: 'It puts a second pawn in the centre.', also: ['Nf3', 'd3', 'Nc3', 'c4'] },
    // As Black, against e4
    { id: 'giuoco', side: 'b', name: 'Giuoco Piano', full: 'Italian Game: Giuoco Piano', page: 'Italian_Game_Giuoco_Piano', line: 'e4 e5 Nf3 Nc6 Bc4 Bc5', why: 'It brings a piece out and helps you castle sooner.', also: ['Nf6', 'Be7', 'd6'] },
    { id: 'ruy', side: 'b', name: 'Ruy Lopez', full: 'Ruy Lopez: Morphy Defense', page: 'Ruy_Lopez_Morphy_Defense', line: 'e4 e5 Nf3 Nc6 Bb5 a6', why: 'It makes the bishop decide straight away: take your knight or move back.', also: ['Nf6', 'd6', 'Bc5', 'f5', 'Nge7', 'g6'] },
    { id: 'scotch', side: 'b', name: 'Scotch Game', page: 'Scotch_Game', line: 'e4 e5 Nf3 Nc6 d4 exd4', why: 'It takes the pawn, and their knight has to come forward to win it back.', also: [] },
    { id: 'four', side: 'b', name: 'Four Knights Game', page: 'Four_Knights_Game', line: 'e4 e5 Nf3 Nc6 Nc3 Nf6', why: 'It brings a second knight out and attacks the pawn on e4.', also: ['Bb4', 'Bc5', 'd6', 'g6'] },
    { id: 'four2', side: 'b', name: 'Four Knights Game', page: 'Four_Knights_Game', line: 'e4 e5 Nc3 Nc6 Nf3 Nf6', why: 'It brings a second knight out and attacks the pawn on e4.', also: ['Nf6', 'Bc5', 'Bb4', 'd6', 'g6'] },
    { id: 'kings', side: 'b', name: 'King’s Gambit', full: 'King’s Gambit Accepted', page: 'Kings_Gambit_Accepted', line: 'e4 e5 f4 exf4', why: 'It takes the free pawn and leaves their king a little more open.', also: ['d5', 'Bc5', 'd6', 'Nc6', 'Nf6'] },
    { id: 'bishop', side: 'b', name: 'Bishop’s Opening', full: 'Bishop’s Opening: Berlin Defense', page: 'Bishops_Opening_Berlin_Defense', line: 'e4 e5 Bc4 Nf6', why: 'It brings a piece out and attacks the pawn on e4.', also: ['Nc6', 'Bc5', 'd6', 'c6', 'Be7'] },
    { id: 'center', side: 'b', name: 'Center Game', page: 'Center_Game', line: 'e4 e5 d4 exd4', why: 'If their queen takes back, you can chase it with Nc6 and bring a piece out for free.', also: [] },
    { id: 'french-x', side: 'b', name: 'French Defense', full: 'French Defense: Exchange Variation', page: 'French_Defense_Exchange_Variation', line: 'e4 e6 d4 d5 exd5 exd5', why: 'It keeps a pawn in the centre and opens the way for your bishop on c8.', also: [], not: { Qxd5: 'It brings your queen out early, where Nc3 can chase it.' } },
    // As Black, against d4
    { id: 'qgd', side: 'b', name: 'Queen’s Gambit Declined', page: 'Queens_Gambit_Declined', line: 'd4 d5 c4 e6', why: 'It keeps your pawn in the centre and lets your bishop on f8 out.', also: ['c6', 'dxc4', 'e5', 'Nc6', 'Nf6'] },
    { id: 'sym', side: 'b', name: 'Queen’s Pawn Game', full: 'Queen’s Pawn Game: Symmetrical Variation', page: 'Queens_Pawn_Game_Symmetrical_Variation', line: 'd4 d5 Nf3 Nf6', why: 'It brings a piece out and helps you castle sooner.', also: ['e6', 'c6', 'Bf5', 'Nc6', 'c5', 'g6', 'Bg4'] },
    // Only for the Games page, when this is how you usually answer e4
    { id: 'french', side: 'b', games: true, name: 'French Defense', page: 'French_Defense', line: 'e4 e6 d4 d5' },
    { id: 'caro', side: 'b', games: true, name: 'Caro-Kann Defense', page: 'Caro-Kann_Defense', line: 'e4 c6 d4 d5' },
  ];
  LINES.forEach(o => { o.moves = o.line.split(' '); o.full ||= o.name; o.url = 'https://lichess.org/opening/' + o.page; });
  const byId = id => LINES.find(o => o.id === id), own = o => o.moves.filter((_, i) => (i % 2 === 0) === (o.side === 'w'));
  // The London can be reached in any order, so it needs only these: d4 and Nf3 first, and nothing unusual from Black.
  const CALM = ['d5', 'Nf6', 'e6', 'c6', 'g6', 'd6', 'Nc6', 'a6', 'h6', 'b6', 'Bf5', 'Bg4', 'c5', 'f5'];

  // { o: the opening, ply: where you left it, played, better }, or { o, kept: true } if you played it, or null.
  function forGame(g) {
    if (!g.side || g.startFen) return null;
    const found = [], mine = i => (i % 2 === 0) === (g.side === 'w'), first = g.side === 'w' ? 0 : 1;
    for (const o of LINES) {
      if (o.side !== g.side || o.games) continue;
      if (o.id === 'london') {
        const [a, b, c] = [0, 2, 4].map(i => g.moves[i]), start = [a, b].sort().join();
        if (start === 'Bf4,d4' || (start === 'Nf3,d4' && c === 'Bf4')) found.push({ o, k: 5, kept: true });
        else if (start === 'Nf3,d4' && c && [1, 3].every(i => CALM.includes(g.moves[i]))) found.push({ o, k: 4, better: 'Bf4' });
        continue;
      }
      let k = 0; while (k < o.moves.length && g.moves[k] === o.moves[k]) k++;
      if (k === o.moves.length) found.push({ o, k, kept: true });
      else if (k < g.moves.length && mine(k) && k > first) found.push({ o, k, better: o.moves[k] });      // you left the line, not them
    }
    const x = found.sort((a, b) => b.k - a.k)[0]; if (!x) return null;
    if (x.kept) return x;
    const ply = x.k + 1, played = g.moves[x.k], last = x.better === own(x.o).pop(), v = Engine.verdict(g, ply, g.side);
    if (v && !v.name && g.ev[ply - 1].best === played) return null;                         // the engine likes your move best
    if (x.o.also.includes(played) || (x.k <= 3 && g.side === 'b' && ['Nf6', 'd6'].includes(played) && x.better === 'Nc6')) return null;    // also a good move
    const { positions } = Chess.replay(g.moves.slice(0, x.k)), s = positions[x.k], m = Chess.fromSan(s, x.better); if (!m) return null;
    const T = Coach.tools, flaw = (x.o.not && last && (x.o.not[played] || x.o.not['*'])) || T.drawback(s, Chess.fromSan(s, played), () => 'your').split(', and ')[0], does = T.does(s, m, c => c === g.side ? 'your' : 'their', [x.better], -1);
    return { o: x.o, ply, played, better: x.better, s, m, flaw: flaw ? T.cap(flaw).replace(/\.?$/, '.') : v && !v.name ? 'That is playable too.' : '', why: last ? x.o.why : does.length ? `It ${T.and(does.slice(0, 2))}.` : '' };
  }

  // One for each colour, from how your games usually start. As Black: against the first move that has beaten you most.
  function toLearn() {
    const games = allGames().filter(g => g.side && !g.startFen && g.moves.length > 5), out = [];
    const white = games.filter(g => g.side === 'w'), d4 = white.filter(g => [g.moves[0], g.moves[2]].includes('d4') && g.moves[0] !== 'e4').length;
    if (white.length > 1) out.push({ o: byId(d4 >= white.filter(g => g.moves[0] === 'e4').length ? 'london' : 'italian'), when: 'As White' });
    const against = first => games.filter(g => g.side === 'b' && g.moves[0] === first), lost = list => list.filter(g => Report.outcome(g) === 'Loss').length, e4 = against('e4'), q = against('d4');
    if (e4.length + q.length > 1) {
      const vsE4 = lost(e4) - lost(q) || e4.length - q.length, reply = r => e4.filter(g => g.moves[1] === r).length;
      const usual = ['e5', 'e6', 'c6'].sort((a, b) => reply(b) - reply(a))[0];
      out.push(vsE4 >= 0 ? { o: byId({ e5: 'giuoco', e6: 'french', c6: 'caro' }[usual]), when: 'As Black, against e4' } : { o: byId('qgd'), when: 'As Black, against d4' });
    }
    return out;
  }

  // One opening to suggest, and the reason: the colour you lose with most often.
  function suggest() {
    const all = allGames().filter(g => g.side && !g.startFen && g.moves.length > 5), lost = l => l.filter(g => Report.outcome(g) === 'Loss').length;
    return toLearn().map(({ o }) => {
      const white = o.side === 'w', start = white ? [] : o.moves.slice(0, 2), list = all.filter(g => g.side === o.side && start.every((m, i) => g.moves[i] === m)), n = list.length, l = lost(list);
      return n > 1 && l ? { o, share: l / n, why: `You lost ${l === n ? n === 2 ? 'both games' : `all ${n} games` : `${l} of your ${n} games`} as ${white ? 'White' : `Black after 1.\u00a0${start.join('\u00a0')}`}` } : null;
    }).filter(Boolean).sort((a, b) => b.share - a.share)[0] || null;
  }
  const board = o => { const n = o.moves.length, { positions, played } = Chess.replay(o.moves); return Board.svg(positions[n], { flip: o.side === 'b', last: played[n], label: o.name }); };

  /* ---------- on the page ---------- */
  const OUT = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 5h5v5M19 5l-8 8M10 6H6a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-4"/></svg>';
  const picture = (s, m, side) => `<span class="op-board">${Board.svg(Chess.make(s, m), { flip: side === 'b', last: m, arrows: [{ m, colour: '#2f8f5b' }], label: 'The opening position' })}</span>`;
  const inWords = list => list.length === 1 ? `<b>${list[0]}</b>` : `${list.slice(0, -1).join(', ')}${list.length > 2 ? ',' : ''} then <b>${list[list.length - 1]}</b>`;
  // Two short rows for the Games page. Each one opens Lichess.
  function rows() {
    const list = toLearn(); if (!list.length) return '';
    return `<div class="op-slim"><p class="eyebrow">Openings to learn</p><ul>${list.map(({ o, when }) => {
      const n = o.moves.length, { positions, played } = Chess.replay(o.moves);
      return `<li><a href="${o.url}" target="_blank" rel="noopener" aria-label="${o.name} on Lichess">${picture(positions[n - 1], played[n], o.side)}<span><small>${when}</small><b class="op-name">${o.name}</b><small>Play ${inWords(own(o))}.</small></span>${OUT}</a></li>`; }).join('')}</ul></div>`;
  }
  // The box you see once a game is finished.
  function box(g) {
    const x = forGame(g); if (!x) return '';
    const link = `<a class="btn" href="${x.o.url}" target="_blank" rel="noopener">Learn it on Lichess ${OUT}</a>`;
    if (x.kept) {
      const n = x.k, { positions, played } = Chess.replay(g.moves.slice(0, n));
      return `<div class="op-next">${picture(positions[n - 1], played[n], g.side)}<div><p class="eyebrow">Your opening</p><h3>${x.o.full}</h3><p>Your first ${Math.ceil(n / 2)} moves were right. Keep using this opening, and see on Lichess what comes next.</p>${link}</div></div>`;
    }
    return `<div class="op-next">${picture(x.s, x.m, g.side)}<div><p class="eyebrow">Opening for next time</p><h3>${x.o.full}</h3>
      <p>On move ${Math.ceil(x.ply / 2)} you played <b class="san">${esc(x.played)}</b>. ${x.flaw}</p><p>Play <b class="good-move">${x.better}</b> ${x.flaw.startsWith('That is playable') ? 'next time' : 'instead'}. ${x.why}</p>${link}</div></div>`;
  }
  return { LINES, forGame, toLearn, suggest, board, inWords: o => inWords(own(o)), rows, box };
})();
