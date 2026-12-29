/* board.js: draws a position using the PNG files in the chess_pieces folder, and animates the moves.
   To change the look of a piece, replace its PNG and keep the same file name. */
const Board = (() => {
  const NAMES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
  const file = p => `chess_pieces/${Chess.colour(p) === 'w' ? 'white' : 'black'}-${NAMES[p.toLowerCase()]}.png`;
  const LIGHT = '#d5dcf2', DARK = '#7386bd', LAST = '#ffd479', RED = '#e5484d';
  const BADGE = { Blunder: ['??', '#d92d33'], Mistake: ['?', '#e07a1f'], Inaccuracy: ['?!', '#c9971a'], Best: ['★', '#2f8f5b'], Good: ['✓', '#4a7fd6'] };
  const at = (i, flip) => { const f = i % 8, r = i >> 3; return flip ? [(7 - f) * 45, (7 - r) * 45] : [f * 45, r * 45]; };
  const picture = (p, x, y, extra = '') => `<image href="${file(p)}" x="${x}" y="${y}" width="45" height="45" ${extra}/>`;

  function svg(s, { flip = false, last = null, arrows = [], badge = '', label = '', pick = -1, dots = [], marks = [] } = {}) {
    let squares = '', pieces = '', top = '';
    const king = Chess.inCheck(s) ? s.b.indexOf(s.turn === 'w' ? 'K' : 'k') : -1;
    for (let i = 0; i < 64; i++) {
      const [x, y] = at(i, flip), dark = (i % 8 + (i >> 3)) % 2, text = dark ? '#eef1fb' : '#5468a3';
      squares += `<rect fill="${dark ? DARK : LIGHT}" x="${x}" y="${y}" width="45" height="45"/>`;
      if (last && (i === last.from || i === last.to)) squares += `<rect fill="${LAST}" opacity=".6" x="${x}" y="${y}" width="45" height="45"/>`;
      if (marks.includes(i)) squares += `<rect fill="none" stroke="#ffd479" stroke-width="3" x="${x + 1.5}" y="${y + 1.5}" width="42" height="42" rx="4"/>`;
      if (i === pick) squares += `<rect fill="#2f6bf6" opacity=".55" x="${x}" y="${y}" width="45" height="45"/>`;
      if (i === king) squares += `<rect fill="${RED}" opacity=".7" x="${x}" y="${y}" width="45" height="45"/>`;
      if (x === 0) squares += `<text fill="${text}" x="2" y="${y + 8}">${8 - (i >> 3)}</text>`;
      if (y === 315) squares += `<text fill="${text}" x="${x + 39}" y="357">${'abcdefgh'[i % 8]}</text>`;
      if (s.b[i]) { const p = picture(s.b[i], x, y, `data-sq="${i}"`); if (last && i === last.to) top = p; else pieces += p; }
    }
    let over = dots.map(i => { const [x, y] = at(i, flip); return s.b[i] ? `<circle cx="${x + 22.5}" cy="${y + 22.5}" r="19.5" fill="none" stroke="#1d3f9e" stroke-width="4" opacity=".6"/>` : `<circle cx="${x + 22.5}" cy="${y + 22.5}" r="6.5" fill="#1d3f9e" opacity=".6"/>`; }).join('');
    for (const { m, colour, dash } of arrows) {
      const [x1, y1] = at(m.from, flip).map(v => v + 22.5), [x2, y2] = at(m.to, flip).map(v => v + 22.5);
      const a = Math.atan2(y2 - y1, x2 - x1), pt = (d, r) => `${x2 + d * Math.cos(a + r)},${y2 + d * Math.sin(a + r)}`;
      over += `<g class="b-arrow" fill="${colour}" stroke="${colour}" opacity=".85"><line x1="${x1}" y1="${y1}" x2="${x2 - 14 * Math.cos(a)}" y2="${y2 - 14 * Math.sin(a)}" stroke-width="${dash ? 5 : 6}" ${dash ? 'stroke-dasharray="7 6"' : ''}/>
        <polygon stroke="none" points="${pt(3, 0)} ${pt(20, 2.55)} ${pt(20, -2.55)}"/></g>`;
    }
    if (badge && last) {
      const [x, y] = at(last.to, flip), [sign, fill] = BADGE[badge], cx = Math.min(350, x + 41), cy = Math.max(10, y + 5);
      over += `<g class="b-badge"><circle cx="${cx}" cy="${cy}" r="9" fill="${fill}" stroke="#fff" stroke-width="1.5"/><text x="${cx}" y="${cy + 3.6}" text-anchor="middle" style="font-size:10px;font-weight:800" fill="#fff">${sign}</text></g>`;
    }
    return `<svg class="board-svg" viewBox="0 0 360 360" role="img" aria-label="${label}">${squares}<g class="b-under"></g>${pieces}${top}<g class="b-fx"></g>${over}</svg>`;
  }

  /* ---------- animation ----------
     Call this right after drawing the new position. It slides the piece from where it was, and adds:
     captures (the taken piece bursts), castling (both pieces move), promotion, check rings, and checkmate (the king falls). */
  function animate(root, { before, after, m, flip, time, back = false, won = null }) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const $ = q => root.querySelector(q), piece = i => $(`[data-sq="${i}"]`), fx = $('.b-fx'), under = $('.b-under');
    const go = (el, frames, o) => { el.style.transformBox = 'fill-box'; el.style.transformOrigin = 'center'; return el.animate(frames, { fill: 'backwards', ...o }); };
    const add = (parent, html) => { parent.insertAdjacentHTML('beforeend', html); return parent.lastElementChild; };
    const slide = (el, from, to, hop) => {
      const [x1, y1] = at(from, flip), [x2, y2] = at(to, flip), dx = x1 - x2, dy = y1 - y2;
      go(el, [{ transform: `translate(${dx}px,${dy}px) scale(1)` }, { transform: `translate(${dx / 2}px,${dy / 2}px) scale(${hop})`, offset: .5 }, { transform: 'translate(0,0) scale(1)' }], { duration: time, easing: 'cubic-bezier(.45,.05,.25,1)' });
    };
    const rook = m.castle ? (m.castle === 'k' ? [m.from + 3, m.from + 1] : [m.from - 4, m.from - 1]) : null;
    if (back) {                                   // stepping backwards: just slide home
      if (piece(m.from)) slide(piece(m.from), m.to, m.from, 1.08);
      if (rook && piece(rook[0])) slide(piece(rook[0]), rook[1], rook[0], 1);
      return;
    }
    const land = time * .86, mover = piece(m.to), [tx, ty] = at(m.to, flip), cx = tx + 22.5, cy = ty + 22.5;
    const knight = before.b[m.from].toLowerCase() === 'n';

    if (m.promo) {                                // the pawn walks up, then turns into the new piece
      const pawn = add(under, picture(before.b[m.from], tx, ty)); slide(pawn, m.from, m.to, 1.08);
      go(pawn, [{ opacity: 1 }, { opacity: 0 }], { delay: land, duration: 120, fill: 'both' });
      go(mover, [{ transform: 'scale(0) rotate(-40deg)', opacity: 0 }, { transform: 'scale(1.35) rotate(8deg)', opacity: 1, offset: .6 }, { transform: 'scale(1)', opacity: 1 }], { delay: land, duration: 520, easing: 'ease-out' });
      shards(cx, cy, ['#ffd479', '#fff'], 18, land, 60);
    } else slide(mover, m.from, m.to, knight ? 1.28 : 1.1);
    if (rook && piece(rook[1])) slide(piece(rook[1]), rook[0], rook[1], 1);

    const lostSq = m.ep ? m.to + (before.turn === 'w' ? 8 : -8) : m.to, lost = before.b[lostSq];
    if (lost) {                                   // the captured piece waits, then bursts as the other one lands
      const [x, y] = at(lostSq, flip), ghost = add(under, picture(lost, x, y));
      go(ghost, [{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(1.25) rotate(12deg)', opacity: .9, offset: .3 }, { transform: 'scale(0) rotate(70deg)', opacity: 0 }], { delay: land * .92, duration: 360, easing: 'ease-in', fill: 'both' });
      shards(x + 22.5, y + 22.5, Chess.colour(lost) === 'w' ? ['#fff', '#c4cde8'] : ['#0b0e18', '#39435f'], 14, land, 46);
      ring(x + 22.5, y + 22.5, '#fff', land, 34, 420);
    }
    const flash = add(under, `<rect x="${tx}" y="${ty}" width="45" height="45" fill="#fff"/>`);
    go(flash, [{ opacity: .65 }, { opacity: 0 }], { delay: land, duration: 380, fill: 'forwards' });
    flash.animate([{ visibility: 'hidden' }, { visibility: 'hidden' }], { duration: land });

    if (Chess.inCheck(after)) {
      const k = after.b.indexOf(after.turn === 'w' ? 'K' : 'k'), [x, y] = at(k, flip), king = piece(k), mate = !Chess.moves(after).length;
      ring(x + 22.5, y + 22.5, RED, land, 44, 600); ring(x + 22.5, y + 22.5, RED, land + 160, 60, 700);
      if (mate) {
        king.style.transformBox = 'fill-box'; king.style.transformOrigin = 'center';
        king.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(-10deg)', offset: .25 }, { transform: 'rotate(96deg)', offset: .8 }, { transform: 'rotate(88deg)' }], { delay: land + 150, duration: 900, easing: 'ease-in-out', fill: 'both' });
        if (won === false) root.animate([{ transform: 'none' }, { transform: 'translate(-5px,2px)' }, { transform: 'translate(5px,-2px)' }, { transform: 'translate(-3px,1px)' }, { transform: 'none' }], { delay: land, duration: 380 });
        else for (let i = 0; i < 4; i++) shards(60 + i * 80, 40 + (i % 2) * 40, ['#ffd479', '#7fa2ff', '#86dfb5', '#ff9a92', '#fff'], 16, land + 250 + i * 140, 120, 1300);
      } else go(king, [0, -4, 4, -3, 3, 0].map(d => ({ transform: `translate(${d}px,0)` })), { delay: land, duration: 420 });
    }
    const badge = $('.b-badge');
    if (badge) go(badge, [{ transform: 'scale(0)' }, { transform: 'scale(1.35)', offset: .6 }, { transform: 'scale(1)' }], { delay: land + 120, duration: 380, easing: 'ease-out' });
    for (const arrow of root.querySelectorAll('.b-arrow')) arrow.animate([{ opacity: 0 }, { opacity: .85 }], { delay: land + 250, duration: 350, fill: 'backwards' });

    function shards(x, y, colours, n, delay, reach, duration = 620) {
      for (let i = 0; i < n; i++) {
        const a = i / n * 2 * Math.PI + Math.random() * .5, d = reach * (.5 + Math.random() * .6), z = 2.5 + Math.random() * 4.5;
        const el = add(fx, `<rect x="${x - z / 2}" y="${y - z / 2}" width="${z}" height="${z}" rx=".8" fill="${colours[i % colours.length]}"/>`);
        go(el, [{ transform: 'translate(0,0) scale(1)', opacity: 1 }, { transform: `translate(${Math.cos(a) * d}px,${Math.sin(a) * d + 14}px) rotate(${200 + Math.random() * 300}deg) scale(.3)`, opacity: 0 }], { delay, duration, easing: 'cubic-bezier(.1,.7,.4,1)', fill: 'forwards' });
        el.animate([{ visibility: 'hidden' }, { visibility: 'hidden' }], { duration: delay });
      }
    }
    function ring(x, y, colour, delay, size, duration) {
      const el = add(fx, `<circle cx="${x}" cy="${y}" r="${size}" fill="none" stroke="${colour}" stroke-width="4"/>`);
      go(el, [{ transform: 'scale(.35)', opacity: .95 }, { transform: 'scale(1)', opacity: 0 }], { delay, duration, easing: 'ease-out', fill: 'forwards' });
      el.animate([{ visibility: 'hidden' }, { visibility: 'hidden' }], { duration: delay });
    }
  }
  // Which square is under the pointer? And the pointer's place in the picture's own units (0 to 360).
  function under(root, e, flip) {
    const r = root.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 360, y = (e.clientY - r.top) / r.height * 360;
    if (x < 0 || y < 0 || x >= 360 || y >= 360) return { sq: -1, x, y };
    const f = Math.floor(x / 45), k = Math.floor(y / 45); return { sq: flip ? (7 - k) * 8 + (7 - f) : k * 8 + f, x, y };
  }
  const corner = (i, flip) => at(i, flip);
  return { file, svg, animate, under, corner };
})();
