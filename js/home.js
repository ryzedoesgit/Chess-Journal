/* home.js: the page you see first, and whenever you click "Chess Journal".
   Your progress on the left, your 3 newest games in the middle, what to practise on the right. */
const NOTES_SHOWN = 3, PRACTICE_SHOWN = 3, REMINDERS_SHOWN = 2;
const newest = (a, b) => (b.addedAt || 0) - (a.addedAt || 0) || byDate(a, b);          // newest import first, then the newest game
const shortDate = d => d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Unknown';
// Lichess says 10+0. A pasted PGN says 600+0, in seconds.
const timeText = g => { const m = /^(\d+)(?:\+(\d+))?$/.exec(g.clock || ''); return m && g.source === 'PGN' ? `${+(m[1] / 60).toFixed(1)}+${m[2] || 0}` : g.clock || (!g.speed || g.speed === 'correspondence' ? 'No clock' : g.speed); };
// With the kind of game in front: "rapid 10+0", or "no clock". Empty when nothing is known.
const paceText = g => g.clock ? [g.speed, timeText(g)].filter(Boolean).join(' ') : g.speed ? timeText(g).toLowerCase() : '';

function showHome() {
  const games = allGames(), notes = [...games].sort(newest).slice(0, NOTES_SHOWN), done = games.filter(g => progress(g).complete).length;
  // Today's analysis: of all your moves in the games shown here, how many you have written about.
  const sum = notes.map(progress).reduce((t, p) => ({ done: t.done + p.done, total: t.total + p.total }), { done: 0, total: 0 });
  const pct = sum.total ? Math.floor(sum.done / sum.total * 100) : 0;
  main.innerHTML = `<div class="home">
    <section class="home-you"><header><span class="face">${piece('knight')}</span><div><h2>Hi, ${esc(ME)}!</h2><button id="rename">Change name</button></div></header>
      <p class="pct">${pct}%</p><p class="pct-title">Today’s analysis complete</p><p class="soft">${notes.length ? `${sum.done} of ${plural(sum.total, 'move')} written` : 'Import a game to begin'}</p>
      <section class="sunny"><h3>Your games</h3><dl><div><dd>${games.length}</dd><dt>Imported</dt></div><div><dd>${done}</dd><dt>Analysed</dt></div><div><dd>${games.length - done}</dd><dt>To analyse</dt></div></dl></section>${Keep.card()}</section>
    <section class="home-notes"><header><h2>Scoreboard</h2></header>${notes.map(noteCard).join('') || `<article class="card note-card empty"><h3>No games yet</h3><p class="soft">Your 3 newest games will be here, ready to analyse.</p><button class="primary" id="home-import">Import a game</button></article>`}</section>
    <section class="home-practice">${homePractice()}${homeReminders()}</section></div>`;
  $$('[data-note]').forEach(b => b.onclick = () => { Sound.play('tap'); go(b.dataset.to, b.dataset.note); });
  $$('[data-drill]').forEach(b => b.onclick = () => {
    const x = Learn.due().find(d => `${d.g.id}/${d.ply}` === b.dataset.drill); if (!x) return showHome();
    Sound.play('switch'); practise(x);
  });
  wireName(); Keep.wireCard();
  if ($('#home-import')) $('#home-import').onclick = () => { Sound.play('switch'); go('games'); };
  if ($('#home-all')) $('#home-all').onclick = () => { Sound.play('switch'); go('practice'); };
}
function noteCard(g) {
  const p = progress(g), o = g.side ? Report.outcome(g) : 'Other', foe = g.side ? g[g.side === 'w' ? 'black' : 'white'].name : `${g.white.name} vs ${g.black.name}`;
  const [state, label, button, to] = p.complete ? ['done', 'Finished', 'View document', 'report'] : Store.hasWriting(g) ? ['going', 'In progress', 'Continue', 'analyse'] : ['new', 'Not started', 'Start analysis', 'analyse'];
  return `<article class="card note-card"><header><h3 class="result ${o}">${o}</h3><span class="tag ${state}">${label}</span></header>
    <dl><div><dt>Date played</dt><dd>${shortDate(g.date)}</dd></div><div><dt>${g.side ? 'Opponent' : 'Players'}</dt><dd>${esc(foe)}</dd></div><div><dt>Time</dt><dd>${esc(timeText(g))}</dd></div></dl>
    <footer><span class="soft">${p.done} of ${plural(p.total, g.key ? 'key moment' : 'move')} written</span><button class="${p.complete ? '' : 'primary'}" data-note="${esc(g.id)}" data-to="${to}">${button}</button></footer></article>`;
}
function homePractice() {
  const all = Learn.everything(), due = Learn.today(all), left = all.filter(x => !Learn.learned(x)).length;
  const row = x => { const l = Learn.status(x).level, s = Chess.replay(x.g.moves, x.g.startFen || undefined).positions[x.ply - 1];
    return `<li><button data-drill="${esc(x.g.id)}/${x.ply}">${piece(Learn.RANKS[l])}<span><b>Move ${s.full}. You played <span class="san">${esc(x.g.moves[x.ply - 1])}</span></b><small>${esc(versus(x.g))} · ${STAGES[l]}</small></span><i class="arrow" aria-hidden="true"></i></button></li>`; };
  return `<header><h3>Practice</h3>${due.length ? `<button class="link" id="home-all">${due.length > PRACTICE_SHOWN ? `See all ${due.length}` : 'Open practice'}</button>` : ''}</header>
    ${due.length ? `<ul>${due.slice(0, PRACTICE_SHOWN).map(row).join('')}</ul>`
    : `<p class="soft none">${left ? Learn.due(all).length ? 'Done for today. The rest can wait until tomorrow.' : 'Nothing left for today. Your next one comes back soon.' : all.length ? 'Every mistake so far is mastered.' : 'When you finish analysing a game, your mistakes come here to try again.'}</p>`}`;
}
// What to carry into your next game: your newest takeaways.
function homeReminders() {
  const list = Learn.takeaways().slice(0, REMINDERS_SHOWN); if (!list.length) return '';
  return `<section class="remember"><h3>Remember in your next game</h3>${list.map(g => { const k = Learn.kept(g); return `<div><p class="mine-text">${esc(g.takeaway.trim())}</p><p class="soft small">${esc(versus(g))}${k.asked ? ` · ${k.yes ? `managed it in ${k.yes} of your ${plural(k.asked, 'game')} since` : 'not managed yet'}` : ''}</p></div>`; }).join('')}</section>`;
}
