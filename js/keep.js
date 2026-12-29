/* keep.js: "Save in my folder" on the document page. It turns the document into one file that opens in any browser,
   puts it in your backups folder, and lets the folder at the top right swallow it.
   A website cannot make a PDF by itself, so the saved document is a web page. Save as PDF is still there. */
const Keep = (() => {
  const FLY = 520;                                        // how long the page takes to fly to the folder
  const BOX = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM12 10.8v5M9.7 13.6l2.3 2.3 2.3-2.3"/></svg>';
  let turn = 0, busy = false;                              // only the newest answer counts, and nothing repaints the button while it saves
  const sum = t => { let h = 5381; for (let i = 0; i < t.length; i++) h = h * 33 + t.charCodeAt(i) | 0; return (h >>> 0).toString(36); };      // tells whether anything changed since you saved it

  // Light or dark only counts as a change when you chose it with the Dark page switch, not when the document follows the site.
  const markOf = d => sum(d.html.replaceAll('class="report paper"', 'class="report "').replaceAll('coach-page paper"', 'coach-page "') + ((Store.settings.doc || {}).page || ''));

  // One file with everything in it. Every piece is put in once, and each board points to it.
  function file(g, name, html, dark) {
    const seen = new Map();
    const body = html.replace(/<image href="([^"]+)" x="([^"]+)" y="([^"]+)"[^>]*\/>/g, (_, href, x, y) => { if (!seen.has(href)) seen.set(href, 'p' + seen.size); return `<use href="#${seen.get(href)}" x="${x}" y="${y}"/>`; });
    const data = href => { const n = href.split('/').pop().replace('.png', ''); return PAPER.pieces[n] ? 'data:image/png;base64,' + PAPER.pieces[n] : href; };
    return `<!DOCTYPE html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="chess-journal-game" content="${esc(g.id)}"><title>${esc(name)}</title>
<style>${PAPER.css}</style></head><body class="${dark ? 'dark' : ''}"><svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${[...seen].map(([href, id]) => `<image id="${id}" width="45" height="45" href="${data(href)}"/>`).join('')}</defs></svg><main>${body}</main></body></html>`;
  }

  // A copy of the first page lifts off, shrinks, and is swallowed by the folder. The document itself stays where it is.
  async function fly() {
    const from = $('.sheets .report'), into = $('#folder'); if (!from || calm() || !into.checkVisibility()) return;
    const r = from.getBoundingClientRect(), f = into.getBoundingClientRect(), top = Math.max(r.top, 100), H = Math.min(r.height, r.width * 1.25), w = Math.min(250, r.width * .5), k = w / r.width, h = H * k, x = Math.max(12, Math.min(innerWidth - w - 14, f.left + f.width / 2 - w * .62)), y = f.bottom + 26;
    const page = document.createElement('div'), inner = from.cloneNode(true); page.className = 'keep-page'; page.setAttribute('aria-hidden', true); page.inert = true; inner.removeAttribute('id');
    while (inner.children.length > 8) inner.lastElementChild.remove();
    inner.style.cssText = `width:${r.width}px;height:${H}px;transform:scale(${k});transform-origin:0 0;margin:0`; page.append(inner);
    page.style.cssText = `position:fixed;left:${x}px;top:${y}px;width:${w}px;height:${h}px`; document.body.append(page);
    await page.animate([{ transform: `translate(${r.left - x}px,${top - y}px) scale(${1 / k})` }, { transform: 'none' }], { duration: FLY, easing: 'cubic-bezier(.45,.05,.2,1)' }).finished;
    Sound.play('vacuum'); Folder.swallow(page, into); await new Promise(ok => setTimeout(ok, 600)); page.remove();
    const tick = document.createElement('span'); tick.className = 'keep-tick'; tick.innerHTML = ICON.tick; tick.setAttribute('aria-hidden', true); into.append(tick); setTimeout(() => tick.remove(), 2200);
  }

  // The button and the line under it. make() gives the document as it looks now: { name, html, dark }.
  async function wire(g, make) {
    const b = $('#keep'), line = $('#keep-line'), my = ++turn; if (!b || busy) return;
    const here = () => b.isConnected, now = make(), mark = markOf(now), s = Backup.state, kept = g.kept;
    const say = (label, text, icon = BOX, rest = false) => { b.innerHTML = icon + label; b.disabled = rest; b.classList.toggle('kept', rest); line.innerHTML = text; };
    if (s === 'unsupported') say('Save this document', 'It goes to your Downloads. In Chrome or Edge it can go straight to a folder you choose.');
    else if (s === 'lost') say('Choose the folder again', 'The folder can’t be found. It may have been moved, renamed or deleted.');
    else if (s === 'paused') say('Save in my folder', 'Your browser first asks if the site may use the folder.');
    else if (s === 'off' && !Store.settings.autoBackup) say('Save in my folder', 'You choose the folder once. After that it’s one click.');
    else {
      let there = false; if (kept && s === 'on') try { there = (await Backup.files()).some(f => f.name === kept.name); } catch { /* the folder will say what is wrong */ }
      if (!here() || my !== turn || busy) return;
      if (there && kept.mark === mark) say('Saved', `In your folder since ${clockTime(kept.at)}`, ICON.tick, true);
      else if (there) say('Save the new version', `It changed since you saved it ${clockTime(kept.at)}`);
      else say('Save in my folder', 'It stays on your computer.');
    }
    b.onclick = async () => {
      const doc = make(), { name, html, dark } = doc, text = file(g, name, html, dark);
      if (Backup.state === 'unsupported') { Sound.play('answer'); return download(name + '.html', text, 'text/html'); }
      if (Backup.state !== 'on') { await (['off', 'lost'].includes(Backup.state) ? connectBackup() : fixBackup()); if (Backup.state !== 'on' || !here()) return; }
      if (busy) return; busy = true; b.disabled = true;
      try { const as = await Backup.keep(name, esc(g.id), text); g.kept = { name: as, at: Date.now(), mark: markOf(doc) }; Store.save(g); }
      catch { busy = false; b.disabled = false; wire(g, make); return refuse(Backup.state === 'lost' ? 'The folder can’t be found. Choose it again.' : 'It could not be saved in the folder. Try again.'); }
      Sound.play('answer'); try { await fly(); } finally { busy = false; } if (here()) await wire(g, make); else if (view === 'report') showReport.keep();
    };
  }

  /* ---------- the reminder on the home page ---------- */
  const LATER = 3 * 864e5;                                // "Later" hides it for 3 days
  // Only when there is something to lose, and nothing keeps it safe yet.
  const needed = () => !Store.settings.autoBackup && ['off', 'unsupported'].includes(Backup.state) && Date.now() > (Store.settings.remindAt || 0) && allGames().some(Store.hasWriting);
  const card = () => needed() ? `<section class="card safe-card" id="safe-card">${Folder.SHAPE}<div><h3>Keep your notes safe</h3><p class="soft">${Backup.state === 'off' ? 'They only live in this browser. Choose a folder once, and everything you write is copied there.' : 'They only live in this browser. Save a copy now and then.'}</p><div class="row"><button class="primary" id="safe-yes">${Backup.state === 'off' ? 'Choose a folder' : 'Download a backup'}</button><button class="plain" id="safe-later">Later</button></div></div></section>` : '';
  function wireCard() {
    const c = $('#safe-card'); if (!c) return;
    const hide = () => { Store.set('remindAt', Date.now() + LATER); };
    $('#safe-later').onclick = async () => { Sound.play('tap'); hide(); if (!calm()) await c.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(14px)' }], { duration: 260, easing: 'ease-in', fill: 'forwards' }).finished; c.remove(); };
    $('#safe-yes').onclick = async () => {
      c.dataset.busy = 1;
      if (Backup.state === 'unsupported') { saveNow(); Sound.play('answer'); download(`chess-journal-backup-${new Date().toLocaleDateString('sv')}.json`, Store.exportAll(), 'application/json'); hide(); return c.remove(); }
      await connectBackup(); if (Backup.state !== 'on' || !c.isConnected) { delete c.dataset.busy; return; }
      c.classList.add('on'); c.innerHTML = `<span class="ok-dot">${ICON.tick}</span><div><h3>Your notes are safe</h3><p class="soft">Everything you write is now copied to <b>${esc(Store.settings.backupFolder)} › backups</b>, by itself. <button class="link" id="safe-change">Wrong folder?</button></p></div>`; slideIn(c, 0, 10);
      $('#safe-change').onclick = async () => { await Folder.change(); if (c.isConnected && $('b', c)) $('b', c).textContent = `${Store.settings.backupFolder} › backups`; };
    };
  }
  const asking = () => { const c = $('#safe-card'); return !!c && !c.dataset.busy; };
  return { wire, file, card, wireCard, asking };
})();
