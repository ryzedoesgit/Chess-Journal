/* threats.js: threats that look real but are not (yet). It finds a capture your opponent seems to threaten,
   plays it out to check that it loses them material, and looks for the move that would make it real.
   It stays quiet whenever it is not sure. The arrow is dashed yellow: looks dangerous, isn't yet. Solid red means real. */
const Threats = (() => {
  const GOLD = '#d9a016', RED = '#e5484d', T = () => Coach.tools;
  const at = (s, sq) => `${T().NAME[T().type(s.b[sq])]} on ${Chess.name(sq)}`, same = (s, m) => Chess.moves(s).find(x => x.from === m.from && x.to === m.to);
  const near = (a, b) => Math.max(Math.abs(a % 8 - b % 8), Math.abs((a >> 3) - (b >> 3))) === 1;

  // After the trade, could they win something back with a check or another capture?
  function comeback(s) {
    if (Coach.mateLine(s, 2)) return 99;
    const now = T().bestCapture(s); let most = now ? now.gain : 0;
    for (const m of Chess.moves(s)) {
      const z = Chess.make(s, m); if (!Chess.inCheck(z) || T().exchange(z, m.to) > 0) continue;
      const replies = Chess.moves(z); let least = Infinity;
      for (const r of replies) { const b = T().bestCapture(Chess.make(z, r)); least = Math.min(least, b ? b.gain : 0); }
      most = Math.max(most, T().worth(s.b[m.to]) + (replies.length ? least : 99));
    }
    return most;
  }
  const between = (a, b, sq) => { const f = Math.sign(b % 8 - a % 8), r = Math.sign((b >> 3) - (a >> 3)); for (let x = a + f + r * 8; x !== b; x += f + r * 8) { if (x < 0 || x > 63) return false; if (x === sq) return true; } return false; };

  // s: the position before your move, san: your move. last: their move just before it.
  function find(s, san, last, lines = []) {
    if (Chess.inCheck(s) || !last) return null;
    const me = s.turn, king = s.b.indexOf(me === 'w' ? 'K' : 'k'), n = T().pass(s), after = Chess.make(s, Chess.fromSan(s, san));
    if (Chess.inCheck(after)) return null;
    let best = null;
    for (const c of Chess.moves(n)) {
      const target = s.b[c.to]; if (!target || c.from !== last.to || c.promo) continue;              // only the piece they just moved: that is what catches your eye
      const shield = near(c.to, king); if (!shield && T().worth(target) < 3) continue;
      const still = same(after, c); if (!still || after.b[c.to] !== target) continue;
      const lost = -T().profit(after, still); if (lost < 1 || lines.includes(Chess.toSan(after, still))) continue;
      const hit = Chess.make(after, still), back = Chess.moves(hit).filter(x => x.to === c.to).sort((a, b) => T().type(hit.b[a.from]) === 'k' ? 1 : T().type(hit.b[b.from]) === 'k' ? -1 : T().worth(hit.b[a.from]) - T().worth(hit.b[b.from]))[0];
      if (!back || lost - comeback(Chess.make(hit, back)) < 1) continue;
      const score = (shield ? 2 : 0) + T().worth(target); if (!best || score > best.score) best = { c: still, back, hit, score };
    }
    if (!best) return null;
    const { c, back, hit } = best, line = [Chess.toSan(after, c), Chess.toSan(hit, back)], attacker = T().NAME[T().type(s.b[c.from])], target = T().NAME[T().type(s.b[c.to])];
    return { start: after, arrow: { m: c, colour: GOLD, dash: true }, line, ...real(after, c),
      text: `Their ${at(s, c.from)} points at ${target === 'pawn' ? Chess.name(c.to) : `your ${at(s, c.to)}`}. If it takes, your ${T().NAME[T().type(hit.b[back.from])]} takes back, and they lose a ${attacker} for a ${target}.` };
  }
  // The move that would turn it into a real threat, and an answer to it if there is a clear one.
  function real(after, c) {
    const found = [];
    for (const y of Chess.moves(after)) {
      if (y.from === c.from || after.b[y.to]) continue;
      const z = Chess.make(after, y); if (Chess.inCheck(z) || T().exchange(z, y.to) > 0) continue;
      const n = T().pass(z), hits = Chess.moves(n).filter(x => x.to === c.to), gain = Math.max(-9, ...hits.map(x => T().profit(n, x)));
      if (gain >= 1 && hits.length > 1 && hits.some(x => x.from === y.to)) found.push({ y, z, twice: hits.length === 2, order: 'nbrqpk'.indexOf(T().type(after.b[y.from])) });
    }
    const w = found.sort((a, b) => a.order - b.order)[0]; if (!w) return { watch: '' };
    const block = Chess.moves(w.z).find(x => T().type(w.z.b[x.from]) === 'p' && between(c.from, c.to, x.to) && T().exchange(Chess.make(w.z, x), x.to) < 1 && !((T().bestCapture(Chess.make(w.z, x)) || {}).gain >= 1));
    return { watch: Chess.toSan(after, w.y), answer: block ? Chess.toSan(w.z, block) : '', twice: w.twice, square: Chess.name(c.to),
      red: [{ m: { from: c.from, to: c.to }, colour: RED }, { m: { from: w.y.to, to: c.to }, colour: RED }] };
  }

  // You wrote that you were protecting something: was it already protected?
  function already(s, text) {
    if (!/protect|defend|guard/i.test(text) || Chess.inCheck(s)) return '';
    const me = s.turn, n = T().pass(s);
    for (const [, sq] of text.matchAll(/\b([a-h][1-8])\b/g)) {
      const i = [...Array(64).keys()].find(k => Chess.name(k) === sq); if (Chess.colour(s.b[i]) !== me || T().type(s.b[i]) === 'k') continue;
      if (!Chess.moves(n).some(m => m.to === i) || T().exchange(n, i) > 0) continue;
      const b = s.b.slice(); b[i] = me === 'w' ? 'q' : 'Q';
      const guard = Chess.moves({ ...s, b, ep: -1 }).filter(m => m.to === i).sort((x, y) => T().worth(s.b[x.from]) - T().worth(s.b[y.from]))[0];
      if (guard) return `${sq} was already safe, because your ${at(s, guard.from)} protects it.`;
    }
    return '';
  }

  /* ---------- on the page ---------- */
  const html = x => !x ? '' : `<div class="fake"><header><p class="fake-h"><i></i>Looks dangerous, isn’t yet</p><div class="row"><button data-out="safe" aria-pressed="false">Why it’s safe</button>${x.watch ? '<button data-out="real" aria-pressed="false">When it’s real</button>' : ''}</div></header><p>${esc(x.text)}</p>${x.watch ? `<p><b>Watch for ${esc(x.watch)}.</b> Then ${x.twice ? `${x.square} is attacked twice` : 'the threat is real'}, so ${x.answer ? `answer with <b class="good-move">${esc(x.answer)}</b>` : 'you need an answer ready'}.</p>` : ''}</div>`;
  let timer = null, press = null;
  function stop() { clearTimeout(timer); timer = null; if (press) press.setAttribute('aria-pressed', false); press = null; }
  // Plays the moves out on the big board, then puts back what was there.
  function wire(x, flip, restore) {
    $$('[data-out]').forEach(b => b.onclick = () => {
      const again = press === b; stop(); Sound.play('tap'); if (again) return restore();
      press = b; b.setAttribute('aria-pressed', true);
      const real = b.dataset.out === 'real', sans = real ? [x.watch, x.answer].filter(Boolean) : x.line; let s = x.start, k = 0;
      $('#board').innerHTML = Board.svg(s, { flip, arrows: [x.arrow], label: 'What they seem to threaten' });
      const next = () => {
        if (!$('#board')) return stop();
        if (k === sans.length) { stop(); return restore(); }
        const m = Chess.fromSan(s, sans[k]), before = s; s = Chess.make(s, m);
        $('#board').innerHTML = Board.svg(s, { flip, last: m, arrows: real && !k ? x.red : [], label: 'After ' + sans[k] });
        Board.animate($('#board'), { before, after: s, m, flip, time: SLIDE }); const san = sans[k]; setTimeout(() => Sound.forMove(san), SLIDE * .82);
        k++; timer = setTimeout(next, SLIDE + 1500);
      };
      timer = setTimeout(next, 800);
    });
  }
  return { find, already, html, wire, stop };
})();
