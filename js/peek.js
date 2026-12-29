/* peek.js: point at a move in a list, and a small board shows the position. It never shows the better move, so nothing is given away. */
const Peek = (() => {
  let box = null, wait = null;
  function hide() { clearTimeout(wait); if (box) box.classList.remove('show'); }
  function show(el, what) {
    if (!el.isConnected) return;
    if (!box) { box = document.createElement('div'); box.id = 'peek'; box.setAttribute('aria-hidden', true); document.body.append(box); }
    const { s, flip, last, arrows = [], text } = what();
    box.innerHTML = Board.svg(s, { flip, last, arrows, label: text }) + `<p>${esc(text)}</p>`;
    const r = el.getBoundingClientRect(), frame = $('#frame').getBoundingClientRect(), edge = frame.width ? frame : { right: innerWidth, bottom: innerHeight }, w = box.offsetWidth, h = box.offsetHeight, left = r.left - w - 14 > 8 ? r.left - w - 14 : Math.min(edge.right - w - 10, r.right + 14);
    box.style.left = left + 'px'; box.style.top = Math.max(84, Math.min(edge.bottom - h - 10, r.top + r.height / 2 - h / 2)) + 'px'; box.classList.add('show');
  }
  // what() is only worked out when the board is needed.
  function on(el, what) {
    el.addEventListener('pointerenter', e => { if (e.pointerType === 'touch') return; clearTimeout(wait); wait = setTimeout(() => show(el, what), box && box.classList.contains('show') ? 0 : 140); });
    el.addEventListener('pointerleave', hide); el.addEventListener('focus', () => { if (el.matches('[data-keys] :focus-visible')) show(el, what); }); el.addEventListener('blur', hide); el.addEventListener('click', hide);
  }
  addEventListener('scroll', hide, true);
  // The position before one of your moves, with the move you played as an arrow.
  const move = (g, ply) => () => { const { positions, played } = Chess.replay(g.moves, g.startFen || undefined); return { s: positions[ply - 1], last: played[ply - 1], flip: g.side === 'b', arrows: [{ m: played[ply], colour: '#d9a016' }], text: `You played ${g.moves[ply - 1]}` }; };
  const end = g => () => { const { positions, played } = Chess.replay(g.moves, g.startFen || undefined), n = g.moves.length; return { s: positions[n], last: played[n], flip: g.side === 'b', text: 'How it ended' }; };
  return { on, hide, move, end };
})();
