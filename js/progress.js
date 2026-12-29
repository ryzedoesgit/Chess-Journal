/* progress.js: the Progress page. Five skills as a pentagon, what to work on next, your mistakes in three tabs
   (by kind, by time and by state of mind), and the Archive: every note you have written, with chess ideas to click. The numbers are worked out in learn.js. */
const times = n => n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`;
const SKILL = {                                          // what each one means, and what helps
  Opening: [(ok, n) => `${ok} of your ${n} opening moves were good.`, 'Bring your knights and bishops out before anything else.'],
  Middlegame: [(ok, n) => `${ok} of your ${n} middlegame moves were good.`, 'When nothing is under attack, improve your worst-placed piece.'],
  Endgame: [(ok, n) => `${ok} of your ${n} endgame moves were good.`, 'Bring your king into play once the queens are gone.'],
  Threats: [(ok, n) => `Your opponent threatened something ${times(n)}. You dealt with it ${ok ? times(ok) : 'none of those times'}.`, 'After each of their moves, ask what it attacks.'],
  Chances: [(ok, n) => `You could have won something ${times(n)}. You took ${ok || 'none'} of them.`, 'Before you move, look at every capture you have.'],
};
const MISSED = { Opening: 'Opening moves that went wrong', Middlegame: 'Middlegame moves that went wrong', Endgame: 'Endgame moves that went wrong', Threats: 'Threats you did not deal with', Chances: 'Chances you missed' };
const SPOT = [['50%', '1%', 'mid'], ['74%', '32%', 'left'], ['65.5%', '85%', 'left'], ['34.5%', '85%', 'right'], ['26%', '32%', 'right']];    // where each label goes, clockwise from the top

function paintSkills() {
  const box = $('.skill-card'), x = Learn.skills(), at = (i, part) => [290 + 124 * part * Math.sin(2 * Math.PI * i / 5), 168 - 124 * part * Math.cos(2 * Math.PI * i / 5)].map(n => n.toFixed(1));
  const ring = (part, cls) => `<polygon class="ring ${cls}" points="${x.list.map((_, i) => at(i, part)).join(' ')}"/>`, known = x.list.map((s, i) => ({ ...s, i })).filter(s => s.score !== null), pct = n => Math.round(n) + '%';
  const unchecked = allGames().filter(g => g.side && !g.ev && progress(g).complete).length;
  const change = x.change === null || !x.known ? null : Math.round(x.change);
  box.innerHTML = `<div class="advice"></div>
    <div class="radar"><svg viewBox="0 0 580 330" role="img" aria-label="Your five skills, from 0 to 100%">${ring(1, 'out')}${ring(.5, '')}${x.list.map((_, i) => `<line class="ring" x1="290" y1="168" x2="${at(i, 1)[0]}" y2="${at(i, 1)[1]}"/>`).join('')}
      <g class="spread">${known.length > 1 ? `<polygon class="shape" points="${known.map(s => at(s.i, s.score / 100)).join(' ')}"/>` : ''}${known.map(s => `<circle cx="${at(s.i, s.score / 100)[0]}" cy="${at(s.i, s.score / 100)[1]}" r="4.5"/>`).join('')}</g></svg>
      ${x.list.map((s, i) => `<button class="skill ${SPOT[i][2]} ${s.name === x.low ? 'low' : ''}" style="left:${SPOT[i][0]};top:${SPOT[i][1]}" data-skill="${s.name}" aria-pressed="false"><span>${s.name}</span><b>${s.score === null ? 'Not yet' : pct(s.score)}</b></button>`).join('')}</div>
    <div class="score">${!x.known ? '<span></span>' : change === null ? `<span class="soft">${x.wait ? `Finish ${plural(x.wait, 'more game')} to see if you are improving` : 'Too few moves to compare yet'}</span>`
      : change ? `<span class="change ${change > 0 ? 'up' : 'down'}"><i><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg></i>${change > 0 ? '+' : '−'}${Math.abs(change)}% in your last ${Learn.RECENT} games</span>` : `<span class="soft">No clear change in your last ${Learn.RECENT} games</span>`}
      <strong>${x.known ? pct(x.overall) : '–'}</strong><span>${x.known ? `Across ${x.known} of 5 skills` : ''}</span></div>`;

  // The box at the top: your weakest skill first, or whichever one you click.
  const show = name => {
    const s = x.list.find(y => y.name === name), next = name && Learn.drillFor(name);
    $$('.skill', box).forEach(b => b.setAttribute('aria-pressed', b.dataset.skill === name && name !== x.low));
    const [title, text, button] = !name ? ['Your skills show up here', unchecked ? 'Your finished games need a quick look from Stockfish first.' : 'Finish analysing a game, and this shows what to work on next.', unchecked ? 'Check them' : 'Choose a game']
      : s.score === null ? [name, s.n ? `Only ${plural(s.n, 'move')} to go on so far. It takes 5 to say anything.` : 'Nothing to go on yet. Your next finished games will fill this in.', '']
      : [(name === x.low ? 'Work on this next: ' : '') + name, `${SKILL[name][0](s.ok, s.n)} ${SKILL[name][1]}`, next ? 'Practise' : ''];
    $('.advice', box).innerHTML = `${piece('queen')}<div role="status"><h3>${title}</h3><p>${text}</p></div>${button ? `<button>${button}${ICON.next}</button>` : ''}`;
    if (button) $('.advice button', box).onclick = () => { Sound.play('switch'); if (next) practise(next); else go(unchecked ? 'practice' : 'games'); };
  };
  // Click a skill: what it means on the left, and every move behind it on the right.
  $$('.skill', box).forEach(b => b.onclick = () => {
    const name = b.dataset.skill, s = x.list.find(y => y.name === name), at = s.n ? Learn.missedIn(name) : []; Sound.play('tap'); show(name); slideIn($('.advice > div', box), 0, 10);
    if (at.length) openList({ title: MISSED[name], sub: `${at.length} of ${s.n} did not go well`, at });
  });
  show(x.low);
}

const SLICES = 6;                                        // more kinds than this share one slice, so the names stay readable
/* ---------- your mistakes, three ways: by kind, by time and by state of mind ---------- */
const VIEWS = [['kinds', 'Patterns'], ['time', 'Time'], ['mind', 'State of mind']]; let mistakeView = 'kinds', openList = null;
const PACE_TIP = { 'Under 5 seconds': 'Even when a move looks obvious, take a second to see what they can do next.', '5 to 20 seconds': 'Before you move, look at the checks and captures they will have.', 'Over 20 seconds': 'Long thinks usually mean hard positions. Compare two moves, then check what they can do next.', 'Under 2 minutes left': 'Try to keep a little more time for the end of the game.' };
function mistakesCard(p, moods) {
  const box = $('.kinds-card'), low = t => t[0].toLowerCase() + t.slice(1), few = r => r.n < Charts.FEW;
  // The rows with the highest share of mistakes, if there are enough moves to say so.
  const worst = rows => { const ok = rows.filter(r => !few(r) && r.wrong), top = Math.max(0, ...ok.map(r => r.wrong / r.n)); return ok.filter(r => r.wrong / r.n === top); };
  const VIEW = {
    kinds: () => { const enough = p.bad >= 5 && p.games >= 3, most = p.kinds[0], rest = p.kinds.slice(SLICES), rows = rest.length > 1 ? [...p.kinds.slice(0, SLICES), { name: 'Everything else', full: 'Everything else', n: rest.reduce((t, r) => t + r.n, 0), at: rest.flatMap(r => r.at) }] : p.kinds; return { rows, chart: () => Charts.pie(withFixed(rows), { unit: p.bad === 1 ? 'mistake' : 'mistakes', big: true, live: true }), title: enough ? `Most common: ${low(most.full)}` : `${plural(p.bad, 'mistake')} so far`, sure: enough,
      tip: enough ? most.tip : `Too early to call a pattern. ${p.games < 3 ? `Finish ${plural(3 - p.games, 'more game')} and this will` : 'A few more games and this will'} name the mistake you repeat most.`, foot: 'Click a slice to see those moves. <i class="key-gold"></i>Gold grows as you master them.', empty: p.games ? 'No mistakes or blunders in your finished games so far.' : 'Finish analysing a game and let the coach read it. This then shows which kinds of mistake you repeat.' }; },
    time: () => { const w = worst(p.pace); return { rows: p.pace, chart: () => Charts.bars(withFixed(p.pace)), title: w.length ? `Most mistakes: ${w.map(r => low(r.name)).join(' and ')}` : 'Too early to compare', sure: w.length > 0, tip: w.length ? PACE_TIP[w[0].name] : 'Finish a few more games, and this shows when your mistakes happen.', empty: 'This fills in from your finished games, if they had a clock.' }; },
    mind: () => { const w = worst(moods); return { rows: moods, chart: () => Charts.bars(withFixed(moods)), title: w.length ? `Most mistakes: ${w.map(r => `“${esc(r.name)}”`).join(' and ')}` : 'Too early to compare', sure: w.length > 0, tip: 'Look for gaps that hold up over ten or more moves.', empty: 'Label your moves (such as “Went on feel” or “Had a plan”) and finish those games. This then compares how each one turned out.' }; },
  };
  const withFixed = rows => rows.map(r => ({ ...r, fixed: Learn.fixed(r.at).part }));
  const drillable = x => { const m = Learn.everything().find(y => y.g === x.g && y.ply === x.ply); return m && { ...m, early: Learn.status(m).due > Date.now() }; };

  function show() {
    const v = VIEW[mistakeView](), red = mistakeView !== 'kinds', faded = red && v.rows.some(few);
    $('.view', box).innerHTML = !v.rows.length ? `<p class="soft">${v.empty}</p>` : `<h3 class="${v.sure ? 'habit' : ''}">${v.title}</h3><p class="soft">${v.tip}</p><div class="chart">${v.chart()}</div>
      <p class="soft small foot">${red ? `<i class="key-red"></i>Mistakes and blunders. Click a bar to see them. <i class="key-gold"></i>Gold grows as you master them.${faded ? ` Faded bars have fewer than ${Charts.FEW} moves.` : ''}` : v.foot}</p>`;
    $$('[data-slice]', box).forEach(b => { const open = () => { Sound.play('tap'); detail(v.rows[+b.dataset.slice], red); }; b.onclick = open; if (b.tagName !== 'BUTTON') b.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } }; });
  }
  const detail = (row, red) => list({ title: row.full || row.name, sub: red ? `${row.wrong} of ${plural(row.n, 'move')} went wrong` : plural(row.n, 'mistake'), at: row.at });
  // The moves behind a slice, a bar or a skill, ready to practise.
  function list({ title, sub, at, back = 'Back' }) {
    const moves = at.map(x => ({ ...x, m: drillable(x) })), f = Learn.fixed(at), ready = moves.map(x => x.m).filter(m => m && !Learn.learned(m)).sort((a, b) => a.early - b.early || Learn.status(a).due - Learn.status(b).due);
    $('.view', box).innerHTML = `<header class="split"><div><h3>${esc(title)}</h3><p class="soft">${sub}</p></div><button id="view-back">${ICON.back}${back}</button></header>
      ${f.all ? `<div class="fixed-line"><span class="gold-bar"><i style="width:${f.part * 100}%"></i></span><b>${f.done} of ${f.all} mastered</b></div>` : ''}
      <ul class="behind">${moves.map((x, i) => { const { positions } = Chess.replay(x.g.moves, x.g.startFen || undefined), n = x.g.notes[x.ply] || {}, l = x.m ? Learn.status(x.m).level : -1; return `<li><button data-move="${i}"><b>${Report.number(positions, x.ply)} <span class="san">${esc(x.g.moves[x.ply - 1])}</span></b><span class="why">${n.t ? esc(n.t) : '<i class="soft">No note</i>'}</span><small>${esc(versus(x.g).replace('Opponent: ', ''))}</small><span class="rank" title="${l < 0 ? 'A small slip, so it is not in Practice' : STAGES[l]}">${l < 0 ? ICON.next : piece(Learn.RANKS[l], l === 4 ? 'gold' : '')}</span></button></li>`; }).join('')}</ul>
      ${ready.length ? `<button class="primary" id="view-all">Practise ${ready.length === 1 ? 'this one' : `these ${ready.length}`}</button>` : f.all ? '<p class="soft small">You have mastered all of these.</p>' : ''}`;
    slideIn($('.view', box), 40);
    $('#view-back').onclick = () => { Sound.play('tap'); show(); slideIn($('.view', box), -40); };
    $$('[data-move]', box).forEach(b => {
      const x = moves[+b.dataset.move]; Peek.on(b, Peek.move(x.g, x.ply));
      b.onclick = () => { Sound.play('switch'); if (x.m) practise(x.m); else { openGame(x.g.id); cur.at = x.ply; go('analyse'); } };
    });
    if ($('#view-all')) $('#view-all').onclick = () => { Sound.play('switch'); practiseAll(ready, title); };
  }
  openList = list;
  const tabs = instantly => { $$('[data-view-to]', box).forEach(b => b.setAttribute('aria-selected', b.dataset.viewTo === mistakeView)); glideTo($('#view-marker'), $('#view-seg [aria-selected=true]'), instantly); };
  box.innerHTML = `<header class="split"><p class="eyebrow">Your mistakes · ${plural(p.games, 'game')}</p><div class="seg" id="view-seg" role="tablist"><span id="view-marker" class="glider" aria-hidden="true"></span>${VIEWS.map(([k, name]) => `<button role="tab" data-view-to="${k}">${name}</button>`).join('')}</div></header><div class="view"></div>`;
  $$('[data-view-to]', box).forEach((b, i) => b.onclick = () => { const was = VIEWS.findIndex(x => x[0] === mistakeView); if (i === was) { show(); return; } Sound.play('switch'); mistakeView = b.dataset.viewTo; tabs(); show(); slideIn($('.view', box), i > was ? 40 : -40); });
  tabs(true); show();
}

/* ---------- the page ---------- */
function showProgress() {
  const notes = [], stats = {}, p = Learn.patterns();
  for (const g of allGames()) {
    if (!Store.hasWriting(g)) continue;
    const { positions } = Chess.replay(g.moves, g.startFen || undefined);
    for (let ply = 1; ply <= g.moves.length; ply++) {
      if (!written(g, ply)) continue;
      const n = { t: '', tag: '', threat: '', ...g.notes[ply] }, who = moverAt(g, ply), v = (g.sawEngine || Learn.ready(g)) && isMine(g, ply) ? Engine.verdict(g, ply, who) : null;
      const x = { g, ply, n, v, no: Report.number(positions, ply) }; x.at = positions; notes.push(x);
      if (g.side === who && v) for (const t of labels(n.tag).filter(t => !MY_WHY.includes(t))) { const s = stats[t] ||= { name: t, n: 0, wrong: 0, at: [] };      // a move with two labels counts for both
        s.n++; if (v.name === 'Mistake' || v.name === 'Blunder') { s.wrong++; s.at.push({ g, ply }); } }
    }
  }
  const moods = Object.values(stats).sort((a, b) => b.wrong / b.n - a.wrong / a.n || b.n - a.n), found = new Set(notes.flatMap(x => labels(x.n.tag))), tags = [...new Set([...MY_WHY, ...MY_TAGS, ...THEIR_TAGS, ...found])].filter(t => found.has(t));
  main.innerHTML = `<div class="progress"><section class="card lead skill-card"></section><section class="card kinds-card"></section>
    <section class="card notes-card"><button id="notes-open" aria-expanded="false" aria-controls="notes-body"><span>Archive</span><small>${notes.length ? `Search your ${plural(notes.length, 'note')}` : 'No notes yet'}</small>${ICON.down}</button>
      <div id="notes-body" hidden><div class="row find"><input id="q" type="search" placeholder="Search your notes" aria-label="Search your notes">
      <select id="t" aria-label="Filter by label"><option value="">Any label</option>${tags.map(t => `<option>${esc(t)}</option>`).join('')}</select><span id="told" role="status"></span></div><div id="ideas"></div><div id="hits"></div></div></section></div>`;
  paintSkills(); mistakesCard(p, moods);
  $('#notes-open').onclick = () => {
    const b = $('#notes-open'), body = $('#notes-body'), open = body.hidden; Sound.play('tap'); if (open && !$('#ideas').innerHTML) ideas();
    b.setAttribute('aria-expanded', open); glideHeight($('.notes-card'), () => { body.hidden = !open; }); if (open) $('#q').focus({ preventScroll: true });
    if (open) setTimeout(() => $('.notes-card') && $('.notes-card').scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'end' }), calm() ? 0 : GLIDE);
  };
  const list = () => {
    const q = $('#q').value.trim().toLowerCase(), t = $('#t').value, hit = notes.filter(x => (!t || labels(x.n.tag).includes(t)) && (!q || Ideas.has(x, q)));
    $$('.word').forEach(b => b.setAttribute('aria-pressed', b.dataset.word === q));
    const i = Ideas.find(q), c = i && Ideas.count(notes).find(x => x.name === q); if (i) hit.sort((a, b) => Ideas.wrote(b, i) - Ideas.wrote(a, i));       // yours first, then the ones you did not write about
    $('#told').innerHTML = !q && !t || !hit.length ? '' : c && c.wanted ? `Stockfish’s best move used this idea <b>${c.wanted === 1 ? 'once' : `${c.wanted} times`}</b>. ${c.wanted === 1 ? `You ${c.both ? 'wrote' : 'didn’t write'} about it there` : `You wrote about it on <b>${c.both || 'none'} of them</b>`}.` : `<b>${plural(hit.length, 'note')}</b>`;
    $('#hits').innerHTML = !notes.length ? '<p class="soft">Nothing yet. Open a game and write about a move.</p>' : !hit.length ? '<p class="soft">No notes match that.</p>' : hit.slice(0, 300).map(x =>
      `<button class="hit" data-id="${esc(x.g.id)}" data-ply="${x.ply}"><b>${x.no} <span class="san">${esc(x.g.moves[x.ply - 1])}</span></b>${picked(x.n.tag).map(t => `<span class="pill">${esc(t)}</span>`).join('')}${x.v && x.v.name ? `<span class="verdict ${x.v.name}">${x.v.name}</span>` : ''}
       ${x.n.t ? `<span class="mine-text">${Ideas.mark(x.n.t, q)}</span>` : ''}${x.n.threat ? `<span class="saw">${x.n.threat === 'No' ? 'I saw no threat' : x.n.threat === 'Yes' ? 'I saw a threat' : `<b>The threat I saw:</b> ${Ideas.mark(x.n.threat, q)}`}</span>` : ''}${i && Ideas.wanted(x, i) ? `<span class="fish"><b>Stockfish:</b> ${esc(x.b.san)}${x.b.san === x.g.moves[x.ply - 1] ? ', the move you played' : ''}. ${esc(sayBest(x, i))}</span>` : ''}<span class="soft small">${esc(versus(x.g))}${x.g.date ? ', ' + Report.dateText(x.g.date) : ''}</span></button>`).join('') + (hit.length > 300 ? `<p class="soft">Showing 300 of ${hit.length}. Search to narrow it down.</p>` : '');
    $$('.hit').forEach(b => { const g = Store.games[b.dataset.id]; if (isMine(g, +b.dataset.ply)) Peek.on(b, Peek.move(g, +b.dataset.ply)); });
    $$('.hit').forEach(b => b.onclick = () => { Sound.play('tap'); openGame(b.dataset.id); const ply = +b.dataset.ply; if (!isMine(cur.g, ply)) cur.mine = false; cur.at = ply; go('analyse'); });
  };
  // Worked out when you first open the Archive, so the page itself opens quickly.
  const ideas = () => { notes.forEach(x => { x.b = Ideas.best(x, x.at); }); $('#ideas').innerHTML = ideaChips(notes);
    $$('.word').forEach(b => b.onclick = () => { Sound.play('tap'); $('#q').value = $('#q').value.trim().toLowerCase() === b.dataset.word ? '' : b.dataset.word; list(); $('#hits').scrollTop = 0; }); };
  $('#q').oninput = $('#t').onchange = list; list();
}

/* The Archive's chess words. Each one knows how you might write it, and how to tell that Stockfish's best move did it
   (the coach works that out from the board). So "capture" also finds "take", "took" and "trade". */
const Ideas = (() => {
  const LIST = [
    ['capture', /\b(captur|tak(e|es|en|ing)\b|took\b|trad(e|es|ed|ing)\b|exchang|recaptur)[a-z]*/, (t, san) => san.includes('x')],
    ['check', /\bcheck(s|ed|ing)?\b/, (t, san) => /[+#]/.test(san)],
    ['fork', /\b(fork|double attack)[a-z]*/, t => /^forks/.test(t)],
    ['pin', /\bpin(s|ned|ning)?\b/, t => /^pins/.test(t)],
    ['skewer', /\bskewer[a-z]*/, t => /^skewers/.test(t)],
    ['discovered attack', /\b(discover|uncover)[a-z]*/, t => /^uncovers/.test(t)],
    ['checkmate', /\b(check)?mat(e|es|ed|ing)\b/, t => /checkmate/.test(t)],
    ['attack', /\b(attack|threat|pressur|target)[a-z]*/, t => /^(attacks|threatens)/.test(t)],
    ['defend', /\b(defen[ds]|protect|guard|safe|rescue)[a-z]*/, t => /^(protects|moves .* out of danger|blocks)/.test(t)],
    ['develop', /\bdevelop[a-z]*/, t => /^develops/.test(t)],
    ['castle', /\bcastl[a-z]*/, (t, san) => san.startsWith('O-O')],
  ].map(([name, words, did]) => ({ name, words, did }));
  const text = x => `${x.n.t} ${x.n.threat}`.toLowerCase();
  // What Stockfish's best move did, for one of your moves: { san, list: ['wins their knight on c6', ...] } or null.
  const known = new Map();                                // worked out once per move, so the page stays quick with many games
  function best(x, positions) {
    const e = x.v && x.g.ev && x.g.ev[x.ply - 1]; if (!e || !e.best) return null;
    const id = [x.g.id, x.ply, e.best, e.line].join(); if (!known.has(id)) known.set(id, look(x, e, positions)); return known.get(id);
  }
  function look(x, e, positions) {
    const s = positions[x.ply - 1], m = Chess.fromSan(s, e.best); if (!m) return null;
    const last = x.ply > 1 && x.g.moves[x.ply - 2].includes('x') ? Chess.fromSan(positions[x.ply - 2], x.g.moves[x.ply - 2]).to : -1;
    return { san: e.best, list: Coach.tools.does(s, m, c => c === x.g.side ? 'your' : 'their', (e.line || '').split(' ').filter(Boolean), last) };
  }
  const wrote = (x, i) => i.words.test(text(x)), wanted = (x, i) => !!x.b && (x.b.list.some(t => i.did(t, x.b.san)) || i.did('', x.b.san));
  const count = notes => LIST.map(i => { const w = notes.filter(x => wanted(x, i)); return { ...i, wrote: notes.filter(x => wrote(x, i)).length, wanted: w.length, both: w.filter(x => wrote(x, i)).length }; }).filter(i => i.wrote || i.wanted).sort((a, b) => b.wanted - a.wanted || b.wrote - a.wrote);
  const find = q => LIST.find(i => i.name === q);
  // Anything else you type is found at the start of a word: "king" does not find "taking".
  const plain = q => new RegExp(`(?<![a-z0-9])${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[a-z]*`);
  const has = (x, q) => { const i = find(q); return i ? wrote(x, i) || wanted(x, i) : plain(q).test(`${text(x)} ${x.g.white.name} ${x.g.black.name}`.toLowerCase()) || x.g.moves[x.ply - 1].toLowerCase().includes(q); };
  function mark(t, q) {
    if (!q) return esc(t); const rx = new RegExp((find(q) ? find(q).words : plain(q)).source, 'gi'); let out = '', at = 0;
    for (const m of t.matchAll(rx)) { out += esc(t.slice(at, m.index)) + `<mark>${esc(m[0])}</mark>`; at = m.index + m[0].length; } return out + esc(t.slice(at));
  }
  return { best, count, find, has, wrote, wanted, mark };
})();
function ideaChips(notes) {
  const all = Ideas.count(notes); if (!all.length) return '';
  return `<div class="words"><p>Chess ideas <span class="key">How often you wrote about it when Stockfish’s best move did it</span></p><div>${all.map(i => `<button class="word" data-word="${i.name}" aria-pressed="false">${i.name} <small>${i.wanted ? `${i.both} of ${i.wanted}` : `you: ${i.wrote}`}</small></button>`).join('')}</div></div>`;
}
// The part of Stockfish's idea that matches the word you clicked, as a sentence.
function sayBest(x, i) { const t = x.b.list.find(t => i.did(t, '')) || (i.name === 'check' && x.b.list.find(t => /check/.test(t))) || x.b.list[0]; return t ? `It ${t}.` : ''; }
