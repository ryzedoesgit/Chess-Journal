/* store.js: saves everything in this browser (localStorage), one entry per game.
   The names below still say "chessNotebook", the site's first name. Changing them would lose your saved games.
   A game looks like:
   { id, source, url, white:{name,rating}, black:{name,rating}, winner, status, date, speed,
     clock, opening, startFen, moves:[san], clocks:[1/100 s], side:'w'|'b'|null,
     ev:{ ply:{cp|mate, w, best, line, j} }, evFrom,      <- engine numbers, white's point of view
     notes:{ ply:{t:'text', tag:'Defending, Had a plan', threat:'No' or 'Fork, Check' or older text} }, summary, takeaway,
     reviewed:{ ply:'text|tag|threat' },                  <- the coach has read this thought. Change the thought and it reads it again
     coach:{ ply:{t:'comment', best, v} },                <- from the old "Ask the coach" button. Kept, but no longer shown
     key, keyPlies:[ply],                                 <- key moments: on or off, and which moves
     drill:{ ply:{level, due} },                          <- practice: 0 pawn to 4 queen, and when it comes back
     spots:{ ply:{best, c, mate} | {none} | {skip} },     <- Spot the threat: what Stockfish found there
     spotDone:{ ply:{r:'yes'|'hint'|'no', on} },          <- and how you did
     glanced,                                             <- you have seen the quick run through the moves
     bonusDone:{ ply:true },                              <- bonus puzzles you have solved
     takeawayAt, followed:{id, yes},                      <- did you keep to the takeaway from an earlier game?
     addedAt,                                             <- when you imported it
     sawEngine,                                           <- have you looked at the engine on it?
     fair: 2 }                                            <- its Stockfish numbers are on the Lichess scale     */
const Store = (() => {
  const PREFIX = 'chessNotebook:game:', SETTINGS = 'chessNotebook:settings';
  const games = {};
  let settings = {}, changed = () => {};               // changed() runs after every save or delete

  // Stockfish 10 gives bigger numbers than the newer engine Lichess uses. Tested on 24 games that Lichess had judged: times 0.85 comes closest.
  const FAIR = .85;
  // Until 29 December 2026 the engine also ran with its own setting "Contempt", which adds about 21 points for whoever is to move.
  // That made ordinary moves look like small mistakes, for both players. Games checked before that are corrected once, here.
  const LEAN = 21, OLD_FAIR = .65;
  // Stockfish sometimes turns a pawn into a rook when it gets taken straight away. A queen is the same thing and less confusing.
  function plain(s, line) {
    const l = line.split(' ').filter(Boolean); if (!/=[RB]/.test(l[0] || '') || !l[1]) return line;
    const m = Chess.fromSan(s, l[0]), q = m && Chess.moves(s).find(x => x.from === m.from && x.to === m.to && x.promo === 'q'), z = q && Chess.make(s, q), back = z && Chess.fromSan(z, l[1]);
    return back && back.to === m.to ? [Chess.toSan(s, q), Chess.toSan(z, back), ...l.slice(2)].join(' ') : line;
  }
  function tidyLines(g) {
    if (!g.ev || !Object.values(g.ev).some(e => /^\S*=[RB]/.test(e.line || ''))) return;
    const { positions } = Chess.replay(g.moves, g.startFen || undefined);
    for (const [i, e] of Object.entries(g.ev)) if (e.line && positions[i]) { e.line = plain(positions[i], e.line); e.best = e.line.split(' ')[0]; }
  }
  function fair(g) {
    try { tidyLines(g); } catch { /* leave the line as it was */ }
    if (g.evFrom === 'Stockfish' && g.ev && g.fair !== 2) {
      const first = /\sb\s/.test(g.startFen || '') ? 1 : 0;           // who was to move at the start
      for (const [i, e] of Object.entries(g.ev)) if (e.cp) e.cp = Math.round((e.cp / (g.fair ? OLD_FAIR : 1) - ((+i + first) % 2 ? -LEAN : LEAN)) * FAIR);
      g.fair = 2;
    }
    return g;
  }

  // One damaged game must never stop the whole site. This repairs what it can, and returns null for a game that cannot be used.
  // full: also play all the moves through, for games from a file.
  const words3 = n => ({ ...n, t: String(n.t ?? ''), tag: String(n.tag ?? ''), threat: String(n.threat ?? '') }), thing = x => x && typeof x === 'object' && !Array.isArray(x);
  function mend(g, full) {
    if (!thing(g) || typeof g.id !== 'string' || !g.id || !Array.isArray(g.moves) || !g.moves.length || !g.moves.every(m => typeof m === 'string')) return null;
    if (full) try { Chess.replay(g.moves, g.startFen || undefined); } catch { return null; }
    for (const [c, name] of [['white', 'White'], ['black', 'Black']]) { if (!thing(g[c])) g[c] = { name, rating: null }; else if (typeof g[c].name !== 'string') g[c].name = name; }
    if (!thing(g.notes)) g.notes = {};
    for (const p of Object.keys(g.notes)) if (!thing(g.notes[p]) || !(+p >= 1 && +p <= g.moves.length)) delete g.notes[p]; else if (['t', 'tag', 'threat'].some(k => k in g.notes[p] && typeof g.notes[p][k] !== 'string')) g.notes[p] = words3(g.notes[p]);
    if (!Array.isArray(g.clocks)) g.clocks = [];
    if (g.side && g.side !== 'w' && g.side !== 'b') g.side = null;
    for (const k of ['summary', 'takeaway']) if (typeof g[k] !== 'string') g[k] = '';
    for (const k of ['reviewed', 'drill', 'spots', 'spotDone', 'bonusDone', 'coach']) if (k in g && !thing(g[k])) delete g[k];
    if (g.key && !Array.isArray(g.keyPlies)) g.key = false;
    if (g.ev && !(thing(g.ev) && g.moves.every((_, i) => thing(g.ev[i])))) { delete g.ev; delete g.evFrom; delete g.fair; }      // numbers with gaps: the engine can work them out again
    return g;
  }

  function load() {
    for (const k of Object.keys(games)) delete games[k];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key.startsWith(PREFIX)) {
        try { const g = mend(JSON.parse(localStorage.getItem(key))); if (g) games[g.id] = fair(g); } catch { /* skip a damaged entry */ }
      }
    }
    try { settings = JSON.parse(localStorage.getItem(SETTINGS)); } catch { /* damaged: start again */ } if (!thing(settings)) settings = {};
  }
  function save(g) {
    games[g.id] = g;
    localStorage.setItem(PREFIX + g.id, JSON.stringify(g));   // throws if the browser's storage is full
    changed();
  }
  function remove(id) { delete games[id]; localStorage.removeItem(PREFIX + id); changed(); }
  // A full storage must never stop the site from working. The choice then only lasts until you close the page.
  function set(key, value) { settings[key] = value; try { localStorage.setItem(SETTINGS, JSON.stringify(settings)); } catch { /* storage is full */ } }

  const noteCount = g => Object.values(g.notes).filter(n => n.t || n.tag || n.threat).length;
  const hasWriting = g => !!(noteCount(g) || g.summary || g.takeaway || Object.keys(g.coach || {}).length);

  // Add a freshly imported game without ever touching notes already written on it.
  function add(g) {
    const old = games[g.id];
    if (!old) { save(g); return true; }
    if (g.ev && old.evFrom !== 'Lichess') save({ ...old, ev: g.ev, evFrom: g.evFrom });
    return false;
  }
  const exportAll = () => JSON.stringify({ app: 'chess-notebook', version: 1, savedAt: new Date().toISOString(), settings, games }, null, 1);
  function open(text) {
    const data = JSON.parse(text);
    if (!thing(data) || data.app !== 'chess-notebook' || !thing(data.games)) throw new Error('not a backup');
    const all = Object.values(data.games), good = all.map(g => mend(g, true)).filter(Boolean);
    return { settings: thing(data.settings) ? data.settings : {}, games: good, left: all.length - good.length };
  }
  // Is the copy in the backup worth bringing back? Yes if the game is not here, or has more notes there.
  const better = g => !games[g.id] || noteCount(g) > noteCount(games[g.id]);
  const missingFrom = text => open(text).games.filter(better).length;
  // Games with as many notes there as here, but not the same words. The site asks you which ones to keep.
  const words = g => JSON.stringify([Object.entries(g.notes).filter(([, n]) => n.t || n.tag || n.threat).map(([p, n]) => [p, n.t || '', n.tag || '', n.threat || '']), g.summary || '', g.takeaway || '']);
  const changedSince = text => open(text).games.filter(g => games[g.id] && noteCount(g) === noteCount(games[g.id]) && words(g) !== words(games[g.id])).length;
  function importAll(text, onlyBetter = false) {
    const data = open(text);
    let n = 0, kept = 0;
    for (const g of data.games) {
      // A restore never replaces a game you have more notes on here.
      if (onlyBetter && !better(g)) continue;
      if (games[g.id] && noteCount(games[g.id]) > noteCount(g)) { kept++; continue; }
      save(fair(g)); n++;
    }
    if (!settings.username && data.settings.username) set('username', data.settings.username);
    return { n, kept, left: data.left };
  }
  const onOtherTab = fn => addEventListener('storage', e => {
    if (e.key === SETTINGS) { const was = settings.folderAt; try { settings = JSON.parse(e.newValue) || settings; } catch { /* keep ours */ } if (settings.folderAt !== was) fn(null); }      // or this tab would later undo what the other one saved
    if (!e.key || !e.key.startsWith(PREFIX)) return;
    const id = e.key.slice(PREFIX.length);
    let g = null; try { g = e.newValue && mend(JSON.parse(e.newValue)); } catch { /* damaged */ }
    if (g) games[id] = fair(g); else delete games[id];
    fn(id);
  });

  load();
  // Never read localStorage earlier than here (in the page's head, say). On a page opened from a file, that sometimes
  // makes the browser show an empty storage after a refresh, as if every game were gone.
  document.documentElement.dataset.mode = settings.mode || 'light';      // light or dark: the page stays hidden until this is known
  return { FAIR, plain, games, get settings() { return settings; }, set, save, add, remove, noteCount, hasWriting, exportAll, importAll, missingFrom, changedSince, onOtherTab, onChange: fn => { changed = fn; } };
})();
