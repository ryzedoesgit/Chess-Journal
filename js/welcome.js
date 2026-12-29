/* welcome.js: the first screen, for people who have not said who they are yet, and changing your name on the home page. */
const EXAMPLE = ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6'];      // the board on the right: a mistake everyone understands
const CREDIT = `<p>Made by <a href="https://github.com/ryzedoesgit" target="_blank" rel="noopener"><b>ryzedoesgit</b></a>, <b>fully vibe-coded by Claude</b>, an AI. It can make mistakes.</p><p>Chess pieces by Uray M. János (<a href="https://greenchess.net" target="_blank" rel="noopener">greenchess.net</a>), based on the pieces from Wikipedia · <a href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noopener">CC BY-SA 3.0</a></p>`;
function setName(name) { ME = name; Store.set('username', name); }
function showWelcome() {
  const { positions, played } = Chess.replay(EXAMPLE), s = positions[EXAMPLE.length];
  main.innerHTML = `<div class="meet"><section><h2 class="grand">What were you thinking?</h2><p class="say">Write down your thoughts on your own games. Then a coach shows you which ones were right.</p>
      <button class="how" id="how"><i>?</i>Play the 2-minute guide</button><div class="ask-name" id="ask-name"></div></section>
    <section class="card demo" aria-label="An example">${Board.svg(s, { flip: true, last: played[EXAMPLE.length], arrows: [{ m: Chess.fromSan(s, 'Qxf7#'), colour: '#e5484d' }], label: 'An example position' })}
      <div class="you"><p class="lab">What you thought</p><p>I attack the queen with my knight.</p></div><div class="told"><p><span class="chip fix">Worth correcting</span></p><p>It allows checkmate on the next move: Qxf7#.</p></div></section></div>
    <div class="base">${CREDIT}</div>`;
  $('#how').onclick = () => Guide.open(0);
  askName();
}
function askName(name = '', wrong = '', other = false) {
  const box = $('#ask-name');
  box.innerHTML = `<form><label for="name">${other ? 'What name do you play under?' : 'What’s your Lichess name?'}</label><div class="name-row"><input id="name" placeholder="${other ? 'The name in your games' : 'Your username'}" value="${esc(name)}" autocomplete="off" spellcheck="false" maxlength="80" required><button class="round" aria-label="Continue">${ICON.next}</button></div>
    <p class="note ${wrong ? 'bad' : ''}" role="status">${wrong ? esc(wrong) : other ? 'Next, you paste a game as PGN. This name shows the site which side was yours.' : 'No password needed. Your notes stay on this computer.'}</p><button type="button" class="plain" id="other">${other ? 'I do use Lichess' : 'I don’t use Lichess'}</button></form>`;
  $('#other').onclick = () => { Sound.play('tap'); askName($('#name').value, '', !other); $('#name').focus(); };
  $('form', box).onsubmit = async e => {
    e.preventDefault(); const typed = $('#name').value.trim(); if (!typed) return;
    if (other) { Sound.play('added'); setName(typed); claimMyGames(); addWay = 'pgn'; return go('games'); }
    const n = $('.note', box); n.className = 'note'; n.textContent = 'Asking Lichess…'; $('.round', box).disabled = true;
    try { found(await Lichess.player(typed)); } catch (x) { if (!$('#ask-name')) return; Sound.play('locked'); askName(typed, x.message); $('#name').focus(); }
  };
}
// "Is this you?", so that a typo never brings in a stranger's games.
function found(p) {
  const box = $('#ask-name'); if (!box) return; let many = Store.settings.howMany || GAMES_STEP; Sound.play('answer');
  box.innerHTML = `<div class="found-me"><div class="me"><span class="face">${piece('knight')}</span><div><b>${esc(p.name)}</b><span>${[p.rating && `${p.speed} ${p.rating}`, `${plural(p.games, 'game')} on Lichess`].filter(Boolean).join(' · ')}</span></div></div>
    ${p.games ? `<div class="stepper" role="group" aria-label="How many games"><span>How many of your newest games?</span><button type="button" data-by="-1" aria-label="Fewer">−</button><b id="many">${many}</b><button type="button" data-by="1" aria-label="More">+</button></div>` : ''}
    <button class="primary" id="begin">${p.games ? 'Import and start' : 'That’s me'}</button><button class="plain" id="not-me">That’s not me</button><p class="note bad" role="status"></p></div>`;
  slideIn($('.found-me', box), 40); $('#begin').focus({ preventScroll: true });
  $$('[data-by]', box).forEach(b => b.onclick = () => { many = Math.max(GAMES_STEP, Math.min(50, many + b.dataset.by * GAMES_STEP)); $('#many').textContent = many; Sound.play('tap'); });
  $('#not-me').onclick = () => { Sound.play('tap'); askName(p.name); $('#name').focus(); $('#name').select(); };
  $('#begin').onclick = async () => {
    const b = $('#begin'); b.disabled = true;
    try {
      if (p.games) { b.textContent = 'Asking Lichess…'; const r = await Lichess.userGames(p.name, { max: many }), now = Date.now(); r.games.forEach(g => Store.add({ ...g, addedAt: now })); }
      setName(p.name); Store.set('howMany', many); claimMyGames(); Sound.play('added'); go(allGames().length ? 'home' : 'games');
    } catch (x) { b.disabled = false; b.textContent = 'Try again'; Sound.play('locked'); $('.found-me .note').textContent = x.name === 'QuotaExceededError' ? 'Your browser’s storage is full. Try fewer games.' : x.message; }
  };
}
// The small "Change name" under your name on the home page.
function wireName() {
  const box = $('.home-you header'), was = box.innerHTML, back = () => { box.innerHTML = was; wireName(); $('#rename').focus({ preventScroll: true }); };
  $('#rename').onclick = () => {
    Sound.play('tap');
    box.innerHTML = `<span class="face">${piece('knight')}</span><form class="name-edit"><div><input value="${esc(ME)}" aria-label="Your Lichess name" autocomplete="off" spellcheck="false" maxlength="40" required><button class="primary" aria-label="Save">${ICON.tick}</button><button type="button" aria-label="Cancel">${ICON.cross}</button></div><p>New games come from this name. The games you already have stay as they are.</p></form>`;
    const i = $('input', box); i.focus(); i.select(); $('[type=button]', box).onclick = back; i.onkeydown = e => { if (e.key === 'Escape') back(); };
    $('form', box).onsubmit = e => { e.preventDefault(); const n = i.value.trim(); if (!n || n === ME) return back(); setName(n); claimMyGames(); Sound.play('answer'); showHome(); $('#rename').focus({ preventScroll: true }); };
  };
}
