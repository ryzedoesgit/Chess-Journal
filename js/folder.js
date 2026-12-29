/* folder.js: the folder at the top right. It lists the documents you saved in your backups folder, newest first.
   A website cannot open a File Explorer window. "Open the folder" uses the closest thing browsers allow:
   the Windows window for choosing a file, starting inside your backups folder. */
const Folder = (() => {
  const VACUUM = 560;                                     // how long the list takes to get sucked into the folder
  const SHOW = /\.(html|pdf|md|txt|png|jpe?g)$/i;
  const SHAPE = '<svg class="fold" viewBox="0 0 48 40" aria-hidden="true"><path class="f-back" d="M3 8a5 5 0 0 1 5-5h9.2a5 5 0 0 1 3.6 1.5L24 8h16a5 5 0 0 1 5 5v19a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5z"/><rect class="f-page" x="9" y="9" width="30" height="20" rx="2.5"/><path class="f-front" d="M3 18a4 4 0 0 1 4-4h34a4 4 0 0 1 4 4v14a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5z"/></svg>';
  let button, panel, files = [], going = null, news = '';

  function when(t) {
    const d = new Date(t), days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5), time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    return days === 0 ? `Today at ${time}` : days === 1 ? `Yesterday at ${time}` : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  }
  const label = f => when(f.at) + (/\.pdf$/i.test(f.name) ? ' · PDF' : '');
  function read(list, i) { panel.hidden = true; button.setAttribute('aria-expanded', false); Reader.open(list, i); }

  /* ---------- the list ---------- */
  async function paint() {
    const s = Backup.state, name = Store.settings.backupFolder; let list = null;
    if (s === 'on' || s === 'error') try { list = (await Backup.files()).filter(f => SHOW.test(f.name)).sort((a, b) => b.at - a.at); } catch { list = null; }
    if (panel.hidden) return;
    files = list || [];
    const body = list ? (list.length
        ? `<ul>${list.map((f, i) => `<li><button data-file="${i}"><i>${ICON.doc}</i><span><b>${esc(f.name.replace(/\.[^.]+$/, ''))}</b><small>${label(f)}</small></span>${ICON.next}</button></li>`).join('')}</ul>`
        : '<p class="soft fold-empty">Nothing here yet. Compile a document and press <b>Save in my folder</b>.</p>') + '<button class="primary" data-window>Open the folder</button>'
      : s === 'unsupported' ? '<p class="soft fold-empty">This needs Chrome or Edge on a computer.</p>'
      : s === 'paused' ? '<p class="soft fold-empty">Your browser wants permission to use the folder again. Choose “Allow on every visit” if it offers that.</p><button class="primary" data-fix>Allow the folder</button><button class="plain" data-change>Choose another folder</button>'
      : `<p class="soft fold-empty">${s === 'off' ? 'Choose where your backups are kept, and the documents you save there show up here.' : 'The folder can’t be found. It may have been moved or renamed.'}</p><button class="primary" data-fix>Choose the folder</button>`;
    const saved = Store.settings.backupAt;
    panel.innerHTML = `<header><h3>Your saved documents</h3>${list ? `<p class="soft">${name === 'backups' ? 'backups' : `${esc(name || '')} › backups`}<button class="link" data-change>Change folder</button></p>` : ''}</header>${news ? `<p class="fold-news" role="status">${news}</p>` : ''}${body}
      <footer>${s === 'on' ? `<p class="safe-line"><span class="ok">${ICON.tick}</span>${saved ? `Notes backed up ${clockTime(saved)}` : 'Your notes are backed up here'}</p>` : ''}${backupButtons()}</footer>`;
    wireBackup(panel);
    const at = q => $(q, panel);
    $$('[data-file]', panel).forEach(b => b.onclick = () => {
      read(files.map(f => ({ name: f.name, when: label(f), get: () => f.handle.getFile() })), +b.dataset.file);
    });
    if (at('[data-change]')) at('[data-change]').onclick = change;
    if (at('[data-window]')) at('[data-window]').onclick = pick;
    if (at('[data-fix]')) at('[data-fix]').onclick = async () => { await (s === 'off' ? connectBackup() : fixBackup()); paint(); };
  }
  // For when you chose the wrong one. Your documents come along, and nothing in the old folder is deleted.
  async function change() {
    Sound.play('tap'); const r = await connectBackup(); if (!r || Backup.state !== 'on') return paint();
    const to = `<b>${esc(Store.settings.backupFolder)}</b>`;
    news = r.same ? `You are already using ${to}.` : `Now using ${to}.${r.moved ? ` Your ${plural(r.moved, 'document')} came along.` : ''}${r.left ? ` ${plural(r.left, 'document')} could not be copied, so keep the old folder.` : ''}${!r.old ? '' : r.old === 'backups' ? ' You can delete the old <b>backups</b> folder if you don’t need it.' : ` You can delete the <b>backups</b> folder in <b>${esc(r.old)}</b> if you don’t need it.`}`;
    if (panel.hidden) openUp(news); else paint();
  }
  async function pick() {
    Sound.play('tap');
    try {
      const [h] = await window.showOpenFilePicker({ startIn: await Backup.place(), types: [{ description: 'Documents', accept: { 'application/pdf': ['.pdf'], 'text/plain': ['.md', '.txt'], 'image/*': ['.png', '.jpg', '.jpeg'] } }] });
      const file = await h.getFile(); read([{ name: file.name, when: label({ name: file.name, at: file.lastModified }), get: async () => file }], 0);
    } catch (e) { if (e.name !== 'AbortError') refuse('That folder can’t be opened. Try again.'); }      // AbortError: closed without choosing
  }

  /* ---------- opening and closing ---------- */
  function openUp(tell = '') {
    if (going) going();
    news = tell; panel.hidden = false; button.setAttribute('aria-expanded', true); Sound.play('folder'); paint();
  }
  function close() {
    if (panel.hidden) return;
    button.setAttribute('aria-expanded', false); Sound.play('vacuum');
    if (panel.contains(document.activeElement)) button.focus({ preventScroll: true });
    if (calm()) panel.hidden = true; else vacuum();
  }
  // Cut a picture of the list into thin strips. The strips nearest the folder get narrow first, then all of them are pulled up into it.
  function vacuum(panel = $('#folder-panel'), button = $('#folder')) {      // the guide uses it too, with its own folder
    const r = panel.getBoundingClientRect(), f = button.getBoundingClientRect(), H = r.height, STRIP = 5, count = Math.ceil(H / STRIP);
    const mouthX = f.left + f.width / 2 - r.left, mouthY = f.top + f.height * .55 - r.top, narrow = 26 / r.width, box = document.createElement('div'), strips = [];
    box.className = 'vacuum'; box.inert = true; box.setAttribute('aria-hidden', true); box.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${H}px`;
    const scrolled = $('ul', panel) ? $('ul', panel).scrollTop : 0;
    for (let i = 0; i < count; i++) {
      const s = document.createElement('div'), copy = panel.cloneNode(true);
      s.style.cssText = `top:${i * STRIP}px;height:${STRIP + 1}px;transform-origin:${mouthX}px 0`; copy.style.cssText = `top:${-i * STRIP}px;width:${r.width}px;height:${H}px`;
      s.append(copy); box.append(s); strips.push(s);
    }
    document.body.append(box); if (scrolled) $$('ul', box).forEach(u => u.scrollTop = scrolled);
    panel.hidden = true; button.classList.add('inhaling');
    const start = performance.now(), smooth = x => x * x * (3 - 2 * x), clamp = x => Math.max(0, Math.min(1, x)); let frame;
    const end = () => { cancelAnimationFrame(frame); box.remove(); button.classList.remove('inhaling'); going = null; };
    going = end;
    (function step(now) {
      const t = clamp((now - start) / VACUUM), pinch = smooth(clamp(t / .5)), pull = Math.pow(clamp((t - .12) / .88), 2.1) * (H - mouthY);
      strips.forEach((s, i) => {
        const y = i * STRIP - pull, near = clamp((y - mouthY) / (H - mouthY)), wide = 1 + (narrow + (1 - narrow) * smooth(near) - 1) * pinch;
        s.style.visibility = y < mouthY ? 'hidden' : ''; s.style.transform = `translateY(${-pull}px) scaleX(${wide})`;
      });
      if (t < 1) { frame = requestAnimationFrame(step); return; }
      end(); button.animate([{ transform: 'scale(1.14,.88)' }, { transform: 'scale(.95,1.07)' }, { transform: 'none' }], { duration: 260, easing: 'ease-out' });      // gulp
    })(start);
  }

  function start() {
    button = $('#folder'); panel = $('#folder-panel'); button.innerHTML = SHAPE;
    button.onclick = () => panel.hidden ? openUp() : close();
    addEventListener('pointerdown', e => { if (!e.target.closest('.folder')) close(); });
    addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  }
  return { SHAPE, change, swallow: (from, into) => { if (!from) return; if (calm()) { from.hidden = true; return; } if (going) going(); vacuum(from, into); }, start, refresh: () => { if (panel && !panel.hidden) paint(); } };
})();
