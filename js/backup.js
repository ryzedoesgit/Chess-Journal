/* backup.js: keeps a copy of everything in a folder on your computer, by itself.
   Works in Chrome and Edge. You choose the folder once, and the browser remembers it.
   Inside that folder it makes "backups", with:
     chess-journal-latest.json        always the newest copy
     chess-journal-2026-12-26.json    one for each day you use the site, so you can go back
   Two rules keep your notes safe: an empty journal is never backed up, and a backup that is already in the
   folder is never replaced without asking you first. */
const Backup = (() => {
  const FOLDER = 'backups', LATEST = 'chess-journal-latest.json';
  const DAYS = 14;            // how many daily copies to keep
  const WAIT = 4000;          // how long after your last change to write, in thousandths of a second
  const supported = 'showDirectoryPicker' in window;
  // off: never turned on. on: working. paused: the browser wants permission again. lost: folder moved or forgotten. error: could not write.
  let state = supported ? 'off' : 'unsupported', folder = null, changes = 0, timer = null, running = null, tell = () => {};

  const become = (s, justSaved = false) => { state = s; tell(justSaved); };

  /* The chosen folder is remembered in the browser's own small database. */
  const db = () => new Promise((ok, no) => { const q = indexedDB.open('chess-journal', 1); q.onupgradeneeded = () => q.result.createObjectStore('backup'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
  async function memory(mode, work) {
    const d = await db();
    try { return await new Promise((ok, no) => { const t = d.transaction('backup', mode), q = work(t.objectStore('backup')); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error); }); }
    finally { d.close(); }
  }
  const remember = f => memory('readwrite', s => s.put(f, 'folder')), recall = () => memory('readonly', s => s.get('folder')), forget = () => memory('readwrite', s => s.delete('folder'));

  const place = f => f.name === FOLDER ? f : f.getDirectoryHandle(FOLDER, { create: true });
  async function write(dir, name, text) {      // the browser writes to a spare file and swaps it in, so a crash cannot leave half a backup
    const w = await (await dir.getFileHandle(name, { create: true })).createWritable();
    try { await w.write(text); await w.close(); } catch (e) { await w.abort().catch(() => {}); throw e; }
  }
  async function read(dir, name) {
    try { return await (await (await dir.getFileHandle(name)).getFile()).text(); } catch (e) { if (e.name === 'NotFoundError') return null; throw e; }
  }
  const pad = n => String(n).padStart(2, '0'), day = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

  function failed(e) { become(e.name === 'NotFoundError' ? 'lost' : e.name === 'NotAllowedError' ? 'paused' : 'error'); }

  // Write the backup now. If one is already being written, do another straight after it.
  async function now() {
    clearTimeout(timer);
    if (running) { await running; if (!Store.settings.backupDue) return; }
    if (state !== 'on' && state !== 'error') return;
    if (!Object.keys(Store.games).length) return;                      // never back up an empty journal
    running = (async () => {
      const seen = changes;
      const job = async () => {
        const dir = await place(folder), text = Store.exportAll();
        await write(dir, LATEST, text);
        await write(dir, `chess-journal-${day(new Date())}.json`, text);
        const old = [];
        for await (const name of dir.keys()) if (/^chess-journal-\d{4}-\d\d-\d\d\.json$/.test(name)) old.push(name);
        for (const name of old.sort().slice(0, -DAYS)) await dir.removeEntry(name).catch(() => {});
      };
      try {
        await (navigator.locks ? navigator.locks.request('chess-journal-backup', job) : job());   // two tabs take turns
        Store.set('backupAt', Date.now()); if (seen === changes) Store.set('backupDue', false);
        become('on', true);
      } catch (e) { failed(e); }
    })();
    await running; running = null;
  }
  // Something was saved or deleted. Wait for a quiet moment, then back it up.
  function changed() {
    changes++; if (!Store.settings.backupDue) Store.set('backupDue', true);
    if (state === 'on' || state === 'error') { clearTimeout(timer); timer = setTimeout(now, WAIT); }
  }

  // Ask which folder to use. ask(n) decides what to do about n games that are in an old backup but not here.
  async function turnOn(ask) {
    let f;
    try { f = await window.showDirectoryPicker({ id: 'chess-journal', mode: 'readwrite' }); }
    catch (e) { if (e.name === 'AbortError') return null; throw e; }
    clearTimeout(timer); if (running) await running;                   // finish the copy that is being written to the folder you had
    const dir = await place(f), was = await before(dir);
    if (was.same && state === 'on') return { back: 0, same: true };
    const found = await read(dir, LATEST);
    let back = 0;
    if (found) {
      let n = 0; try { n = Store.missingFrom(found); } catch { /* not readable as a backup: keep it aside below */ n = -1; }
      if (n > 0 && ask(n)) back = Store.importAll(found, true).n;
      else if (n) { const d = new Date(); await write(dir, `chess-journal-before-${day(d)}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}.json`, found); }
    }
    folder = f; Store.set('autoBackup', true); Store.set('backupFolder', f.name);
    await remember(f).catch(() => {}); Store.set('folderAt', Date.now());                                 // if it cannot be remembered, it still works until you close the page
    const moved = await bring(was.docs, dir);
    become('on'); await now();
    const left = was.docs.length - moved; return { back, moved, left, old: left ? null : was.old };
  }
  // The folder you had until now: its documents, whether it is the same one, and its name if you could safely delete its backups folder.
  async function before(dir) {
    const none = { docs: [], same: false, old: null };
    if (!folder || !['on', 'error'].includes(state)) return none;
    try {
      const from = await place(folder), inside = await from.resolve(dir), docs = await files();
      return { docs, same: await from.isSameEntry(dir), old: inside ? null : folder.name };      // the new one can be inside the old one: then nothing may be deleted
    } catch { return none; }                                           // it was moved or deleted, so there is nothing to bring
  }
  // Copy the saved documents to the new folder. Returns how many came along.
  async function bring(docs, dir) {
    let n = 0;
    for (const d of docs) try {
      const f = await d.handle.getFile(), id = /\.html$/i.test(d.name) && (/name="chess-journal-game" content="[^"]*"/.exec(await f.slice(0, 600).text()) || [])[0], [, base, end] = /^(.*?)(\.[^.]*)?$/s.exec(d.name);
      for (let k = 1; ; k++) {
        const as = k > 1 ? `${base} (${k})${end || ''}` : d.name; let there = null;
        try { there = await (await dir.getFileHandle(as)).getFile(); } catch (e) { if (e.name !== 'NotFoundError') throw e; }
        const mine = there && id && (await there.slice(0, 600).text()).includes(id);
        if (there && !mine && there.size !== f.size) continue;         // another document with the same name
        if (!there || (mine && there.lastModified < f.lastModified)) await write(dir, as, f);
        if (id && as !== d.name) for (const g of Object.values(Store.games)) if (g.kept && g.kept.name === d.name && id.includes(`"${g.id}"`)) { g.kept.name = as; Store.save(g); }
        n++; break;
      }
    } catch { /* this one stays in the old folder */ }
    return n;
  }
  async function resume() {
    if (await folder.requestPermission({ mode: 'readwrite' }) !== 'granted') return false;
    become('on'); await now(); return state === 'on';
  }
  async function turnOff() { clearTimeout(timer); Store.set('autoBackup', false); folder = null; become('off'); await forget().catch(() => {}); Store.set('folderAt', Date.now()); }

  // Everything in the backups folder that is not one of the site's own copies, for the folder button.
  async function files() {
    const list = [];
    for await (const h of (await place(folder)).values()) if (h.kind === 'file' && !h.name.startsWith('chess-journal-')) list.push({ name: h.name, at: (await h.getFile()).lastModified, handle: h });
    return list;
  }

  // Put one document in the folder. A game always replaces its own document, never the one of another game with the same name.
  async function keep(name, id, text) { try { return await put(name, id, text); } catch (e) { failed(e); throw e; } }
  async function put(name, id, text) {
    const dir = await place(folder), mine = `name="chess-journal-game" content="${id}"`;
    for (let n = 1; ; n++) { const as = `${name}${n > 1 ? ` (${n})` : ''}.html`, old = await read(dir, as); if (old === null || old.slice(0, 600).includes(mine)) { await write(dir, as, text); return as; } }
  }

  async function start(listener) {
    tell = listener;
    if (!supported) return tell();
    if (!Store.settings.autoBackup) { clearTimeout(timer); folder = null; return become('off'); }
    try {
      folder = await recall();
      if (!folder) return become('lost');
      if (await folder.queryPermission({ mode: 'readwrite' }) !== 'granted') return become('paused');
      for await (const k of (await place(folder)).keys()) break;       // is it still there?
      become('on'); if (Store.settings.backupDue) await now();
    } catch (e) { failed(e); }
  }
  return { start, turnOn, resume, turnOff, changed, now, files, keep, place: () => place(folder), get state() { return state; } };
})();
