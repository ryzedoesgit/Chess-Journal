/* learn.js: works out what is worth learning from your games. No screens here, only the thinking:
   key moments in a game, which mistakes to practise and when, and patterns across all your games. */
const Learn = (() => {
  const moments = { MOST: 8, BAD: 5 };                    // at most 8 key moments, at most 5 of them mistakes
  const DECIDED = 10;                                     // below this winning chance the game was already lost, so skip it
  const mover = (g, p) => moverAt(g, p), mine = g => g.moves.map((_, i) => i + 1).filter(p => isMine(g, p));
  const chance = (g, i, side) => g.ev && g.ev[i] ? Engine.chance(g.ev[i], side) : null;

  /* ---------- key moments ---------- */
  // The biggest mistakes, mixed with good moves from tense positions, so being asked about a move gives nothing away.
  function keyMoments(g) {
    const { positions, played } = Chess.replay(g.moves, g.startFen || undefined);
    const all = mine(g).map(p => {
      const side = mover(g, p), before = chance(g, p - 1, side), v = Engine.verdict(g, p, side), earlier = p > 1 ? chance(g, p - 2, side) : before;
      return v && before !== null ? { p, before, bad: !!v.name, lost: v.lost, swing: Math.abs(before - (earlier ?? before)),
        choices: Chess.moves(positions[p - 1]).length, retake: p > 1 && g.moves[p - 2].includes('x') && played[p - 1].to === played[p].to } : null;
    }).filter(x => x && x.before >= DECIDED);
    const bad = all.filter(x => x.bad).sort((a, b) => b.lost - a.lost).slice(0, moments.BAD);
    const good = all.filter(x => !x.bad && x.lost < 4 && x.choices > 3 && !x.retake && x.p > 6 && x.before <= 93).sort((a, b) => b.swing - a.swing);
    const pick = [...bad, ...good.slice(0, Math.max(2, 6 - bad.length))].slice(0, moments.MOST);
    if (pick.length < 4) for (const x of all.sort((a, b) => b.p - a.p)) if (pick.length < 4 && !pick.includes(x)) pick.push(x);   // a very short game
    return pick.map(x => x.p).sort((a, b) => a - b);
  }

  /* ---------- practice ----------
     Each mistake starts as a pawn. Find a good move first time and it is promoted, then comes back later.
     Miss it and it comes back tomorrow, one rank lower. With a hint it keeps its rank and comes back tomorrow. A queen is learned. */
  const RANKS = ['pawn', 'knight', 'bishop', 'rook', 'queen'], REST = [1, 1, 3, 7];     // days before it comes back
  const ready = g => !!(g.side && g.ev && progress(g).complete);                         // finished games only, so nothing is given away
  const mistakes = g => !ready(g) ? [] : mine(g).map(p => {
    const v = Engine.verdict(g, p, g.side), before = chance(g, p - 1, g.side), best = g.ev[p - 1] && g.ev[p - 1].best;
    return v && (v.name === 'Mistake' || v.name === 'Blunder') && best && before >= DECIDED ? { g, ply: p, best, before, after: chance(g, p, g.side), lost: v.lost, name: v.name } : null;
  }).filter(Boolean);
  // Good moves that kept you clearly winning, when something was much better. Optional puzzles, never counted as mistakes.
  const bonuses = () => allGames().filter(ready).flatMap(g => mine(g).map(p => {
    const v = Engine.verdict(g, p, g.side), best = g.ev[p - 1] && g.ev[p - 1].best;
    return v && v.bonus && best ? { g, ply: p, best, before: chance(g, p - 1, g.side), after: chance(g, p, g.side), lost: v.lost, bonus: true, solved: !!(g.bonusDone && g.bonusDone[p]) } : null;
  }).filter(Boolean));
  const status = x => (x.g.drill && x.g.drill[x.ply]) || { level: 0, due: 0 };
  const everything = () => allGames().flatMap(mistakes);
  // How far a group of mistakes has come, from 0 (all pawns) to 1 (all queens).
  function fixed(at) {
    const list = at.map(x => everything().find(y => y.g === x.g && y.ply === x.ply)).filter(Boolean);
    return { all: list.length, done: list.filter(learned).length, part: list.length ? list.reduce((t, x) => t + status(x).level, 0) / 4 / list.length : 0 };
  }
  // Every move behind one skill's score that did not go well.
  const missedIn = k => allGames().filter(ready).flatMap(g => skillsOf(g)[k].missed.map(ply => ({ g, ply })));
  const learned = x => status(x).level >= 4;
  const due = (list = everything()) => list.filter(x => !learned(x) && status(x).due <= Date.now()).sort((a, b) => status(a).due - status(b).due || b.lost - a.lost);
  // A few a day, so it never turns into a mountain. The ones you have already started come first, then your biggest mistakes.
  const DAILY = 10;
  const doneToday = () => allGames().reduce((n, g) => n + Object.values(g.drill || {}).filter(d => d.on === midnight(0)).length, 0);
  const allowed = () => DAILY + (Store.settings.extraOn === midnight(0) ? Store.settings.extra || 0 : 0);
  function today(list) { const l = due(list); return [...l.filter(x => status(x).due), ...l.filter(x => !status(x).due)].slice(0, Math.max(0, allowed() - doneToday())); }
  function moreToday() { const now = allowed() - DAILY; Store.set('extra', Math.max(now, doneToday() - DAILY) + DAILY); Store.set('extraOn', midnight(0)); }
  const midnight = days => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + days); return d.getTime(); };
  function record(x, firstTry, hintOnly = false) {
    const was = status(x).level, level = firstTry ? Math.min(4, was + 1) : hintOnly ? was : Math.max(0, was - 1), days = level >= 4 ? 0 : firstTry ? REST[level] : 1;
    (x.g.drill ||= {})[x.ply] = { level, due: midnight(days), on: midnight(0) }; saveNow(x.g);
    return { was, level, days };
  }

  /* ---------- patterns ---------- */
  const KINDS = {
    hung: ['Putting a piece where it could be taken', 'Before you move a piece, count who attacks and who defends its new square.'],
    threat: ['Not answering a threat', 'After each of their moves, ask what it attacks before you start your own plan.'],
    loose: ['Leaving a piece unprotected', 'Before you move, check that all your pieces will still be protected.'],
    tactic: ['Missing what they could do next', 'Before you move, look at every check and capture your opponent will have.'],
    mate: ['Allowing a forced checkmate', 'Before you move, look at every check your opponent will have.'],
    missedMate: ['Missing a forced checkmate', 'When their king is exposed, look at every check first.'],
    chance: ['Missing a chance to win something', 'Before you move, look at every capture you have.'],
    king: ['Leaving your king open', 'Castle early, and before you move a pawn near your king, ask who can attack it.'],
    slow: ['Losing time in the opening', 'Use each opening move to bring out a new piece, take the centre or castle.'],
    trade: ['Trades that did not help you', 'Before you trade, ask who it helps. Trade when you are ahead, and avoid it when you are behind.'],
    end: ['Endgame moves that went wrong', 'With few pieces left, bring your king forward and look after passed pawns.'],
    plan: ['Moves that slowly made things worse', 'When there is nothing to capture or protect, improve your worst-placed piece.'],
  };
  const SHORT = { hung: 'Piece put where it could be taken', threat: 'Threat not answered', loose: 'Piece left unprotected', tactic: 'Missed their next move', mate: 'Allowed a checkmate', missedMate: 'Missed a checkmate', chance: 'Missed a chance to win something', king: 'Left your king open', slow: 'Lost time in the opening', trade: 'Trade that did not help', end: 'Endgame move went wrong', plan: 'Slowly made things worse' };      // for the pie chart
  const tip = kind => KINDS[kind] ? KINDS[kind][1] : '';
  const seen = new Map();                                 // working out a kind takes a moment, so remember it
  function kindOf(g, p, positions, played) {
    const key = [g.id, p, g.evFrom, g.ev[p] && g.ev[p].line].join(); if (seen.has(key)) return seen.get(key);
    const words = e => (e.line || '').split(' ').filter(Boolean), a = g.ev[p - 1], b = g.ev[p];
    let reply = words(b); if (!reply.length) reply = Coach.likely(positions[p]);          // Lichess does not always give a reply
    const kind = Coach.review({ before: positions[p - 1], san: g.moves[p - 1], a, b, best: words(a), reply, verdict: Engine.verdict(g, p, g.side), side: g.side,
      prev: p > 1 && g.moves[p - 2].includes('x') ? played[p - 1].to : -1 }).kind;
    seen.set(key, kind); return kind;
  }
  function phase(s) {
    const pieces = s.b.filter(x => x && !'pk'.includes(x.toLowerCase())).length;
    return pieces <= 6 ? 'Endgame' : s.full <= 10 ? 'Opening' : 'Middlegame';
  }
  function patterns() {
    const kinds = {}, pace = { 'Under 5 seconds': [0, []], '5 to 20 seconds': [0, []], 'Over 20 seconds': [0, []], 'Under 2 minutes left': [0, []] };
    let bad = 0, games = 0;
    for (const g of allGames()) {
      if (!ready(g)) continue;
      const { positions, played } = Chess.replay(g.moves, g.startFen || undefined); games++;
      const plus = +(String(g.clock).split('+')[1] || 0) * 100, fast = Math.max(0, ...g.clocks.slice(0, 2)) < 18000;      // one- and two-minute games say nothing about how you spend your time
      for (const p of mine(g)) {
        const v = Engine.verdict(g, p, g.side); if (!v || chance(g, p - 1, g.side) < DECIDED) continue;
        const wrong = v.name === 'Mistake' || v.name === 'Blunder' ? 1 : 0, count = row => { row[0]++; if (wrong) row[1].push({ g, ply: p }); };
        const left = g.clocks[p - 3], now = g.clocks[p - 1];
        if (!fast && left !== undefined && now !== undefined) {
          const took = (left - now + plus) / 100;
          count(pace[took < 5 ? 'Under 5 seconds' : took <= 20 ? '5 to 20 seconds' : 'Over 20 seconds']); if (left < 12000) count(pace['Under 2 minutes left']);
        }
        if (wrong) { bad++; const k = kindOf(g, p, positions, played); (kinds[k] ||= []).push({ g, ply: p }); }
      }
    }
    const rows = o => Object.entries(o).filter(([, [n]]) => n).map(([name, [n, at]]) => ({ name, n, wrong: at.length, at }));
    return { games, bad, kinds: Object.entries(kinds).map(([k, at]) => ({ name: SHORT[k], full: KINDS[k][0], tip: KINDS[k][1], n: at.length, at })).sort((a, b) => b.n - a.n), pace: rows(pace) };
  }

  /* ---------- five skills, for the Progress page ----------
     Each is a share of moves, from finished games only. ok out of n:
     Opening, Middlegame, Endgame: moves there that were not a mistake or a blunder.
     Threats: your opponent was threatening something, and you did not make a mistake.
     Chances: you could have won at least a pawn, and you did (or played something just as good). */
  const SKILLS = ['Opening', 'Middlegame', 'Endgame', 'Threats', 'Chances'], ENOUGH = 5, RECENT = 10;     // fewer than ENOUGH moves says nothing
  const worked = new WeakMap();                           // it takes a moment, so remember it for each game
  function skillsOf(g) {
    if (worked.has(g.ev)) return worked.get(g.ev);
    const out = Object.fromEntries(SKILLS.map(k => [k, { n: 0, ok: 0, missed: [] }])), { positions } = Chess.replay(g.moves, g.startFen || undefined);
    const count = (k, ok, p) => { out[k].n++; if (ok) out[k].ok++; else out[k].missed.push(p); };
    for (const p of mine(g)) {
      const v = Engine.verdict(g, p, g.side), s = positions[p - 1]; if (!v || chance(g, p - 1, g.side) < DECIDED) continue;
      const good = v.name !== 'Mistake' && v.name !== 'Blunder', best = (g.ev[p - 1].line || '').split(' ').filter(Boolean);
      count(phase(s), good, p);
      if (Coach.threat(s, g.side).startsWith('Their threat')) count('Threats', good, p);
      if (best.length && Coach.tools.lineGain(s, best, g.side) >= 1) count('Chances', v.lost < 5 || chance(g, p, g.side) >= Engine.CLEAR, p);      // still clearly winning is never a miss
    }
    worked.set(g.ev, out); return out;
  }
  const share = (games, k) => { const all = games.map(g => skillsOf(g)[k]), n = all.reduce((t, x) => t + x.n, 0), ok = all.reduce((t, x) => t + x.ok, 0); return { name: k, n, ok, score: n >= ENOUGH ? ok / n * 100 : null }; };
  const average = list => list.reduce((t, x) => t + x, 0) / list.length;
  // Your newest games against the ones before. Scores go up and down by luck, so the same games are also shuffled
  // into two random halves many times. Only a change that luck would rarely make counts as a real one.
  function compare(games) {
    const gap = l => { const both = SKILLS.map(k => [share(l.slice(0, RECENT), k).score, share(l.slice(RECENT), k).score]).filter(([a, b]) => a !== null && b !== null); return both.length ? average(both.map(([a, b]) => a - b)) : null; };
    const change = gap(games); if (change === null) return null;
    let seed = 1, luck = 0; const dice = () => (seed = seed * 16807 % 2147483647) / 2147483647, TRIES = 200;
    for (let t = 0; t < TRIES; t++) { const l = games.slice(); for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(dice() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } if (Math.abs(gap(l)) >= Math.abs(change)) luck++; }
    return luck / TRIES < .05 ? change : 0;
  }
  function skills() {
    const games = allGames().filter(ready), list = SKILLS.map(k => share(games, k)), known = list.filter(x => x.score !== null);
    if (!known.length) return { games: games.length, list, known: 0 };
    const low = known.reduce((a, b) => b.score < a.score ? b : a), out = { games: games.length, list, known: known.length, low: low.name, overall: average(known.map(x => x.score)), wait: Math.max(0, RECENT * 2 - games.length), change: null };
    if (!out.wait) out.change = compare(games.slice(0, RECENT * 2));
    return out;
  }
  // A mistake to practise for one skill: one that is due if there is one, else any you have not mastered.
  function drillFor(k) {
    const list = everything().filter(x => !learned(x) && skillsOf(x.g)[k].missed.includes(x.ply)), now = due(list);
    return now[0] ? { ...now[0], early: false } : list[0] ? { ...list.sort((a, b) => b.lost - a.lost)[0], early: true } : null;
  }

  /* ---------- the Games page ---------- */
  const family = g => (g.opening || '').split(':')[0].trim();
  const ending = g => g.status === 'mate' || (g.moves[g.moves.length - 1] || '').endsWith('#') ? 'mate' : { outoftime: 'time', resign: 'resign', timeout: 'left' }[g.status] || 'other';
  const ENDINGS = {
    mate: ['Checkmate', 'were checkmate', 'Before each move, ask if your king is safe.'],
    time: ['Ran out of time', 'ran out of time', 'Look at your clock every few moves.'],
    resign: ['Resigned', 'were resigned', 'Before you resign, look for one more check or capture.'],
    left: ['Left the game', 'were left unfinished', 'Start a game only when you have time to finish it.'],
    other: ['Another way', 'ended another way', 'Open one to see what happened.'],
  };
  const losses = () => allGames().filter(g => g.side && Report.outcome(g) === 'Loss');
  function endings() {
    const count = {}, list = losses().sort(byDate); for (const g of list) (count[ending(g)] ||= []).push(g);
    return { total: list.length, rows: Object.entries(count).map(([k, at]) => ({ n: at.length, at, name: ENDINGS[k][0], title: ENDINGS[k][1], tip: ENDINGS[k][2] })).sort((a, b) => b.n - a.n) };
  }
  // A loss you have not touched yet: checkmates first, then your most common opening, then the shortest.
  function worth(except) {
    const met = {}; for (const g of allGames()) { const f = family(g); if (f) met[f] = (met[f] || 0) + 1; }
    const [top, times] = Object.entries(met).sort((a, b) => b[1] - a[1])[0] || ['', 0], common = g => times >= 3 && family(g) === top;
    const list = losses().filter(g => g !== except && !Store.hasWriting(g) && g.moves.length >= 10);
    const g = list.sort((a, b) => (ending(b) === 'mate') - (ending(a) === 'mate') || common(b) - common(a) || a.moves.length - b.moves.length)[0];
    return g ? { g, mate: ending(g) === 'mate', common: common(g), moves: Math.ceil(g.moves.length / 2) } : null;
  }

  /* ---------- takeaways ---------- */
  const writtenAt = g => g.takeawayAt || g.date || 0;
  const takeaways = except => allGames().filter(g => g.takeaway && g.takeaway.trim() && g !== except).sort((a, b) => writtenAt(b) - writtenAt(a));
  function kept(g) { const asked = allGames().filter(x => x.followed && x.followed.id === g.id); return { asked: asked.length, yes: asked.filter(x => x.followed.yes).length }; }

  return { keyMoments, RANKS, ready, status, learned, everything, mistakes, bonuses, due, today, moreToday, doneToday, DAILY, record, patterns, takeaways, kept, endings, worth, skills, drillFor, fixed, missedIn, tip, RECENT };
})();
