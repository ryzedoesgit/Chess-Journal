/* report.js: compiles your notes on one game into a finished document. */
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const Report = (() => {
  const dateText = d => d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  const STATUS = { mate: 'by checkmate', resign: 'by resignation', outoftime: 'on time', timeout: '', cheat: '', stalemate: 'by stalemate' };
  const NONE = ['unfinished', 'started', 'created', 'aborted', 'noStart', 'unknownFinish'];      // nobody won, and it is not a draw either
  function result(g) {
    if (NONE.includes(g.status)) return 'No result';
    const how = STATUS[g.status] || '';
    if (!g.winner) return ('Draw ' + how).trim();
    const [won, lost] = g.winner === 'w' ? ['White', 'Black'] : ['Black', 'White'];
    return g.status === 'timeout' ? `${won} won because ${lost} left` : `${won} won ${how}`.trim();
  }
  // Win, Loss or Draw, from my side of the board.
  const seats = g => !g.side ? `${player(g.white)} vs ${player(g.black)}` : 'Opponent: ' + player(g.side === 'w' ? g.black : g.white);
  const mySeat = g => g.side ? `I played ${g.side === 'w' ? 'White' : 'Black'}${(g.side === 'w' ? g.white : g.black).rating ? ` (${(g.side === 'w' ? g.white : g.black).rating})` : ''}` : '';
  const outcome = g => NONE.includes(g.status) ? 'No result' : !g.winner ? 'Draw' : !g.side ? result(g) : g.winner === g.side ? 'Win' : 'Loss';
  const title = g => 'Chess Analysis - ' + outcome(g);
  const player = p => p.name + (p.rating ? ` (${p.rating})` : '');
  const mover = (g, positions, ply) => positions[ply - 1].turn;
  const number = (positions, ply) => positions[ply - 1].full + (positions[ply - 1].turn === 'w' ? '.' : '…');

  // Groups moves into: moves you wrote about, and quiet stretches between them.
  function blocks(g) {
    const out = [];
    for (let ply = 1; ply <= g.moves.length; ply++) {
      const n = g.notes[ply] || { t: '', tag: '' };
      if (n.t || n.tag || n.threat) out.push({ ply, n });
      else { const l = out[out.length - 1]; l && l.run ? l.run.push(ply) : out.push({ run: [ply] }); }
    }
    return out;
  }
  const runText = (g, positions, run) => run.map((ply, i) => (positions[ply - 1].turn === 'w' || !i ? number(positions, ply) + ' ' : '') + g.moves[ply - 1]).join(' ');
  // The goal carried over from an earlier game, and whether it was kept.
  function goal(g) { const from = g.followed && Store.games[g.followed.id]; return from && from.takeaway ? { text: from.takeaway, yes: g.followed.yes } : null; }

  // Part 1 of the document: only what you wrote. Part 2, the coach's page, is in review.js.
  function html(g, { boards = true, quiet = false, dark = true, takeaway = true } = {}) {      // takeaway: false when it is on the coach’s page instead
    const { positions, played } = Chess.replay(g.moves, g.startFen || undefined);
    const facts = [result(g), mySeat(g), dateText(g.date), paceText(g).replace(/^./, c => c.toUpperCase()), g.opening].filter(Boolean);
    const body = blocks(g).map(b => {
      if (b.run) return !quiet ? '' : `<p class="r-run">${esc(runText(g, positions, b.run))}</p>`;
      const who = mover(g, positions, b.ply);
      return `<section class="r-move">${boards ? Board.svg(positions[b.ply], { flip: g.side === 'b', last: played[b.ply], label: 'Position after ' + esc(g.moves[b.ply - 1]) }) : ''}
        <div><h3>${number(positions, b.ply)} ${esc(g.moves[b.ply - 1])} <span>${g.side ? (who === g.side ? 'My move' : 'Opponent’s move') : who === 'w' ? 'White' : 'Black'}${b.n.tag ? ' · ' + esc(b.n.tag) : ''}</span></h3>
        ${b.n.t ? `<p class="r-note">${esc(b.n.t)}</p>` : ''}${b.n.threat ? `<p class="r-threat">${b.n.threat === 'No' ? '<b>I saw no threat.</b>' : b.n.threat === 'Yes' ? '<b>I saw a threat.</b>' : `<b>The threat I saw:</b> ${esc(b.n.threat)}`}</p>` : ''}</div></section>`;
    }).join('');
    return `<article id="part-mine" class="report ${dark ? '' : 'paper'}"><header><h2>${esc(title(g))}</h2><p class="r-players">${esc(seats(g))}</p><p>${facts.map(esc).join(' · ')}</p></header>
      ${goal(g) ? `<section class="r-sum"><h3>My goal from last time</h3><p class="r-note">${esc(goal(g).text)}</p><p class="r-threat">${goal(g).yes ? 'I managed it in this game.' : 'I did not manage it in this game.'}</p></section>` : ''}
      ${g.summary ? `<section class="r-sum"><h3>The story of the game</h3><p class="r-note">${esc(g.summary)}</p></section>` : ''}
      ${body}
      ${takeaway && g.takeaway ? `<section class="r-sum"><h3>What I am taking away</h3><p class="r-note">${esc(g.takeaway)}</p></section>` : ''}
      ${g.url ? `<footer>${esc(g.url)}</footer>` : ''}</article>`;
  }

  function markdown(g, { quiet = false, takeaway = true } = {}) {
    const { positions } = Chess.replay(g.moves, g.startFen || undefined);
    const L = [`# ${title(g)}`, seats(g), [result(g), mySeat(g), dateText(g.date), g.opening, g.url].filter(Boolean).join(' · ')];
    if (goal(g)) L.push('## My goal from last time', goal(g).text, goal(g).yes ? 'I managed it in this game.' : 'I did not manage it in this game.');
    if (g.summary) L.push('## The story of the game', g.summary);
    L.push('## Move by move');
    for (const b of blocks(g)) {
      if (b.run) { if (quiet) L.push(runText(g, positions, b.run)); continue; }
      L.push(`### ${number(positions, b.ply)} ${g.moves[b.ply - 1]}${b.n.tag ? ' (' + b.n.tag + ')' : ''}`);
      if (b.n.t) L.push(b.n.t);
      if (b.n.threat) L.push(b.n.threat === 'No' ? '**I saw no threat.**' : b.n.threat === 'Yes' ? '**I saw a threat.**' : '**The threat I saw:** ' + b.n.threat);
    }
    if (takeaway && g.takeaway) L.push('## What I am taking away', g.takeaway);
    return L.join('\n\n') + '\n';
  }
  return { html, markdown, result, outcome, title, dateText, number };
})();
