/* lichess.js: turns Lichess games (or pasted PGN) into the game format in store.js.
   Lichess's public API needs no login or key for public games. */
const Lichess = (() => {
  const API = 'https://lichess.org';

  async function get(path, accept) {
    let r;
    try { r = await fetch(API + path, { headers: { Accept: accept }, credentials: 'omit' }); }
    catch { throw new Error('Could not reach Lichess. Check your internet connection and try again.'); }
    if (r.status === 404) throw new Error('Lichess could not find that. Check the spelling and try again.');
    if (r.status === 429) throw new Error('Lichess is asking for a pause. Wait a minute, then try again.');
    if (!r.ok) throw new Error(`Lichess answered with an error (${r.status}). Try again shortly.`);
    return r.text();
  }

  function sideOf(g, username) {
    const u = (username || '').toLowerCase();
    return !u ? null : g.white.name.toLowerCase() === u ? 'w' : g.black.name.toLowerCase() === u ? 'b' : null;
  }

  function fromJson(j, username) {
    const player = p => ({
      name: p.user ? p.user.name : p.aiLevel ? `Stockfish level ${p.aiLevel}` : p.name || 'Anonymous', rating: p.rating || null });
    const startFen = j.initialFen || null;
    const { moves, positions } = tidy(j.moves ? j.moves.split(' ') : [], startFen);
    const g = {
      id: j.id, source: 'Lichess', url: `${API}/${j.id}`, white: player(j.players.white), black: player(j.players.black),
      winner: j.winner ? j.winner[0] : null, status: j.status, date: j.createdAt, speed: j.speed,
      clock: j.clock ? `${+(j.clock.initial / 60).toFixed(1)}+${j.clock.increment}` : '',
      opening: j.opening ? j.opening.name : '', startFen, moves, clocks: j.clocks || [], notes: {}, summary: '', takeaway: '' };
    g.side = sideOf(g, username);
    if (j.analysis && j.analysis.length) {
      g.ev = { 0: { cp: 15 } }; g.evFrom = 'Lichess';
      j.analysis.forEach((a, i) => {
        const e = a.mate !== undefined ? { mate: a.mate } : { cp: a.eval };
        if (a.mate === 0) e.w = i % 2 === (positions[0].turn === 'w' ? 0 : 1) ? 1 : -1;
        if (a.judgment) e.j = a.judgment.name;
        g.ev[i + 1] = e;
        if (a.variation) { g.ev[i].line = a.variation; g.ev[i].best = a.variation.split(' ')[0]; }
      });
    }
    // Lichess gives no number for a final checkmate, so fill it in.
    const end = positions[positions.length - 1], n = moves.length;
    if (g.ev && !g.ev[n] && Chess.inCheck(end) && !Chess.moves(end).length) g.ev[n] = { mate: 0, w: end.turn === 'w' ? -1 : 1 };
    return g;
  }

  // Is there a player with this name? For the first screen.
  async function player(typed) {
    const name = (/lichess\.org\/@\/([\w-]+)/i.exec(typed) || [])[1] || typed.replace(/^@/, '');      // a link to your profile, or @name, is fine too
    if (!/^[\w-]*$/.test(name)) throw new Error('A Lichess name only has letters, numbers, - and _.');
    if (name.length < 2 || name.length > 30) throw new Error(`Lichess names have 2 to 30 letters. This one has ${name.length}.`);
    let j; try { j = JSON.parse(await get(`/api/user/${encodeURIComponent(name)}`, 'application/json')); } catch (e) { throw /could not find/.test(e.message) ? new Error(`Lichess has no player called “${name}”. Check the spelling.`) : e; }
    if (j.disabled) throw new Error(`The Lichess account “${name}” is closed.`);
    const [speed, best] = ['rapid', 'blitz', 'bullet', 'classical', 'correspondence'].map(k => [k, (j.perfs || {})[k]]).filter(([, x]) => x && x.games).sort((a, b) => b[1].games - a[1].games)[0] || [];
    return { name: j.username, games: (j.count && j.count.all) || 0, speed: speed ? speed[0].toUpperCase() + speed.slice(1) : '', rating: best ? best.rating : null };
  }

  // Check every move is legal and store it in one consistent spelling.
  function tidy(sans, startFen) {
    const { positions, played } = Chess.replay(sans, startFen || undefined);
    return { positions, moves: played.slice(1).map((m, i) => Chess.toSan(positions[i], m)) };
  }

  async function userGames(username, { max = 20, until } = {}) {
    const q = new URLSearchParams({ max, opening: true, clocks: true, evals: true });
    if (until) q.set('until', until);
    const text = await get(`/api/games/user/${encodeURIComponent(username)}?${q}`, 'application/x-ndjson');
    const rows = text.split('\n').filter(Boolean).map(l => JSON.parse(l));
    const ok = rows.filter(j => (j.variant === 'standard' || j.variant === 'fromPosition') && j.moves);
    return { games: ok.map(j => fromJson(j, username)), skipped: rows.length - ok.length };
  }

  // Finds the game in any style of link: lichess.org/ID, https://lichess.org/game/ID, /game/export/ID, /embed/game/ID,
  // /ID/black#12 and so on. A game ID is 8 characters. A player's own link has 4 more, which are not needed.
  function gameId(link) {
    const NOT_GAMES = ['analysis', 'training', 'practice', 'streamer', 'insights', 'password'];
    const path = link.trim().replace(/^[a-z]+:\/\//i, '').replace(/[?#].*$/, '').replace(/\.pgn$/i, '');
    const parts = path.split('/').filter(Boolean);
    if (/\./.test(parts[0] || '')) { if (!/(^|\.)lichess\.org$/i.test(parts.shift())) return null; }
    if (parts.includes('@') || ['analysis', 'training', 'practice', 'study', 'broadcast', 'tournament', 'swiss', 'simul', 'forum', 'team', 'puzzle'].includes(parts[0])) return null;      // a page on Lichess, but not a game
    const id = parts.find(p => /^([A-Za-z0-9]{8}|[A-Za-z0-9]{12})$/.test(p) && !NOT_GAMES.includes(p));
    return id ? id.slice(0, 8) : null;
  }

  async function oneGame(link, username) {
    const id = gameId(link);
    if (!id) throw new Error('That does not look like a Lichess game link. Open the game on Lichess and copy the address from the top of the browser. It looks like lichess.org/AbCd1234.');
    const j = JSON.parse(await get(`/game/export/${id}?opening=true&clocks=true&evals=true`, 'application/json'));
    if (j.variant !== 'standard' && j.variant !== 'fromPosition') throw new Error('That game is a chess variant. Only standard chess is supported.');
    if (!j.moves) throw new Error('That game has no moves in it.');
    return fromJson(j, username);
  }

  function fromPgn(text, username) {
    const list = Chess.parsePgn(text);
    if (!list.length) throw new Error('No moves found in that text. Paste the whole PGN, including the moves.');
    const wrong = [], games = list.map(one => { try { return read(one); } catch (e) { wrong.push(e); return null; } }).filter(Boolean);
    if (!games.length) throw wrong[0];                  // with several games, one that cannot be read does not stop the others
    return Object.assign(games, { left: wrong.length });
    function read({ tags, sans, end }) {
      if (tags.Variant && !/^(standard|from position|chess)$/i.test(tags.Variant)) throw new Error('That game is a chess variant. Only standard chess is supported.');
      if (/lichess\.org\//i.test(sans[0])) throw new Error('That is a link. Press Link above and paste it there.');
      const startFen = tags.FEN || null, { positions, moves } = tidy(sans, startFen), last = positions[positions.length - 1], stuck = !Chess.moves(last).length;
      const result = /^(1-0|0-1|1\/2-1\/2)$/.test(tags.Result) ? tags.Result : end || (!stuck ? '' : !Chess.inCheck(last) ? '1/2-1/2' : last.turn === 'w' ? '0-1' : '1-0');
      const key = [tags.White, tags.Black, tags.UTCDate || tags.Date, tags.UTCTime, tags.Round, startFen, moves.join(' ')].join('|');
      let h = 5381; for (const c of key) h = (h * 33 ^ c.charCodeAt(0)) >>> 0;
      const site = (tags.GameId || (tags.Site || '').match(/lichess\.org\/([A-Za-z0-9]{8})/)?.[1]);
      const when = Date.parse((tags.UTCDate || tags.Date || '').replace(/\./g, '-'));
      const known = v => v && v !== '?' ? v : '';
      const g = {
        id: site || 'pgn' + h.toString(36), source: 'PGN', url: site ? `${API}/${site}` : '',
        white: { name: known(tags.White) || 'White', rating: +tags.WhiteElo || null },
        black: { name: known(tags.Black) || 'Black', rating: +tags.BlackElo || null },
        winner: result === '1-0' ? 'w' : result === '0-1' ? 'b' : null,
        status: result === '1/2-1/2' ? (stuck ? 'stalemate' : 'draw') : stuck && Chess.inCheck(last) ? 'mate' : known(tags.Termination), date: when || null, speed: '', clock: known(tags.TimeControl) === '-' ? '' : known(tags.TimeControl),
        opening: known(tags.Opening), startFen, moves, clocks: [], notes: {}, summary: '', takeaway: '' };
      if (!result) g.status = 'unfinished';
      g.side = sideOf(g, username);
      return g;
    }
  }

  return { player, userGames, oneGame, fromPgn, gameId, sideOf };
})();
