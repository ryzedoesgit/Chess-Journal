/* engine.js: runs Stockfish inside the browser, and turns its numbers into plain verdicts.
   The engine file comes from a public library (cdnjs) the first time you use it. */
const Engine = (() => {
  const CDN = 'https://cdnjs.cloudflare.com/ajax/libs/stockfish.js/10.0.2/';
  const DEPTH = 14;           // half-moves to look ahead. Higher is stronger but slower.
  let worker = null, onLine = null;

  function boot(file) {
    return new Promise((resolve, reject) => {
      // The engine asks for "stockfish.wasm" beside itself, so point that request at the CDN.
      const code = `const f=self.fetch.bind(self);self.fetch=(u,o)=>f(/\\.wasm$/.test(String(u))?"${CDN}stockfish.wasm":u,o);importScripts("${CDN}${file}");`;
      const w = new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
      const fail = () => { clearTimeout(t); w.terminate(); reject(new Error('Could not load Stockfish. It needs an internet connection the first time.')); };
      const t = setTimeout(fail, 20000);
      w.onerror = fail;
      w.onmessage = e => {
        const l = String(e.data);
        if (l === 'uciok') { clearTimeout(t); resolve(w); } else if (onLine) onLine(l);
      };
      w.postMessage('uci');
    });
  }
  async function start() {
    if (worker) return;
    try { worker = await boot('stockfish.wasm.js'); }   // fast version
    catch { worker = await boot('stockfish.js'); }      // slower, works everywhere
    worker.onerror = null;
    worker.postMessage('setoption name Contempt value 0');      // otherwise it favours whoever is to move, and every move looks like a small slip
  }

  // Only one position is searched at a time. The coach and a full analysis take turns.
  let queue = Promise.resolve();
  function think(s) { const mine = queue.then(() => search(s)); queue = mine; return mine; }
  function search(s) {
    return new Promise(resolve => {
      let last = {};
      onLine = l => {
        const m = l.match(/ score (cp|mate) (-?\d+)\b(?! \w*bound).* pv (.+)$/);
        if (m) last = { [m[1]]: +m[2], pv: m[3].split(' ') };
        if (l.startsWith('bestmove')) { onLine = null; resolve(last); }
      };
      worker.postMessage('position fen ' + Chess.toFen(s));
      worker.postMessage('go depth ' + DEPTH);
    });
  }

  // One position: its score from White's side, and the best line written out in moves.
  async function position(s) {
    await start();
    const sign = s.turn === 'w' ? 1 : -1;
    if (!Chess.moves(s).length) return Chess.inCheck(s) ? { mate: 0, w: -sign } : { cp: 0 };
    const r = await think(s), e = r.mate !== undefined ? { mate: r.mate * sign } : { cp: Math.round((r.cp || 0) * sign * Store.FAIR) }, line = [];
    let p = s;
    for (const u of (r.pv || []).slice(0, 7)) { const m = Chess.fromUci(p, u); if (!m) break; line.push(Chess.toSan(p, m)); p = Chess.make(p, m); }
    if (line.length) { e.line = Store.plain(s, line.join(' ')); e.best = e.line.split(' ')[0]; }
    return e;
  }

  // Evaluate every position of a game. progress(done, total) may return false to stop.
  async function analyse(game, progress) {
    await start();
    const { positions } = Chess.replay(game.moves, game.startFen || undefined);
    const ev = {};
    worker.postMessage('ucinewgame');
    for (let i = 0; i < positions.length; i++) {
      if (progress(i, positions.length) === false) return null;
      ev[i] = await position(positions[i]);
    }
    return ev;
  }

  // Chance of White winning, 0 to 100. This is the formula Lichess publishes.
  function win(e) {
    if (e.mate !== undefined) return (e.mate || e.w) > 0 ? 100 : 0;
    return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * e.cp)) - 1);
  }
  // The same, for the player you name.
  const chance = (e, side) => side === 'b' ? 100 - win(e) : win(e);
  const label = e => e.mate === 0 ? (e.w > 0 ? '1-0' : '0-1') : e.mate !== undefined ? (e.mate > 0 ? '#' : '-#') + Math.abs(e.mate)
    : (e.cp > 0 ? '+' : e.cp < 0 ? '−' : '') + (Math.abs(e.cp) / 100).toFixed(1);

  // How much winning chance the player who made this move gave away, and what to call it.
  // A move that leaves you clearly winning is never a mistake. If something was a lot better, it is a bonus instead.
  const CLEAR = 80;
  function verdict(game, ply, mover) {
    const a = game.ev && game.ev[ply - 1], b = game.ev && game.ev[ply];
    if (!a || !b) return null;
    const lost = Math.max(0, (win(a) - win(b)) * (mover === 'w' ? 1 : -1));
    const judged = game.evFrom === 'Lichess' ? b.j || '' : a.best === game.moves[ply - 1] ? ''
      : lost >= 15 ? 'Blunder' : lost >= 10 ? 'Mistake' : lost >= 5 ? 'Inaccuracy' : '';
    const clear = chance(b, mover) >= CLEAR, name = clear ? '' : judged;
    return { lost, name, bonus: clear && (judged === 'Mistake' || judged === 'Blunder'), best: a.best && a.best !== game.moves[ply - 1] ? a.best : '', line: a.line || '', after: label(b) };
  }

  return { analyse, position, win, chance, label, verdict, CLEAR, DEPTH };
})();
