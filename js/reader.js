/* reader.js: shows a saved document inside the site, in a big window over the page, so there is no strange new tab.
   Documents and pictures are shown by the site itself. PDFs use the browser's own PDF viewer. */
const Reader = (() => {
  const box = document.querySelector('#reader'), OPEN = 420, SHUT = 260;
  let list = [], at = 0, url = null, turn = 0;
  const kind = f => f.name.split('.').pop().toLowerCase();
  const TEXT = { md: 1, txt: 1 }, PIC = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg' };

  // The window grows out of the folder at the top right, and goes back into it.
  function fromFolder(back) {
    if (calm()) return Promise.resolve();
    const f = $('#folder').getBoundingClientRect(), r = box.getBoundingClientRect(), small = `translate(${f.left + f.width / 2 - r.left - r.width / 2}px,${f.top + f.height * .6 - r.top - r.height / 2}px) scale(.04)`, steps = [{ transform: small, opacity: .2 }, { opacity: 1, offset: .35 }, { transform: 'none', opacity: 1 }];
    $('#folder').classList.add('inhaling'); setTimeout(() => $('#folder').classList.remove('inhaling'), back ? SHUT + 120 : 260);
    return box.animate(back ? steps.map(s => ({ ...s, ...(s.offset ? { offset: 1 - s.offset } : {}) })).reverse() : steps, { duration: back ? SHUT : OPEN, easing: back ? 'cubic-bezier(.6,0,.9,.5)' : 'cubic-bezier(.15,.75,.25,1)' }).finished;
  }
  // Read here, a document is light or dark like the ones on the Compile page. The file itself stays as you saved it.
  const coloured = t => { const dark = docOptions().dark; return !t.includes('name="chess-journal-game"') ? t : t.replace(/<body class="[^"]*"/, `<body class="${dark ? 'dark' : ''}"`).replace(/class="report( coach-page)? (?:paper)?"/g, (_, c = '') => `class="report${c} ${dark ? '' : 'paper'}"`); };
  const drop = () => { if (url) URL.revokeObjectURL(url); url = null; };
  async function paint() {
    const x = list[at], my = ++turn, many = list.length > 1;
    box.innerHTML = `<header><i>${ICON.doc}</i><div><h2>${esc(x.name.replace(/\.[^.]+$/, ''))}</h2><p class="soft">${x.when}</p></div>
      ${many ? `<div class="read-turn" role="group" aria-label="Other documents"><button class="round" data-by="-1" aria-label="Newer document" ${at ? '' : 'disabled'}>${ICON.back}</button><span>${at + 1} of ${list.length}</span><button class="round" data-by="1" aria-label="Older document" ${at < list.length - 1 ? '' : 'disabled'}>${ICON.next}</button></div>` : '<span></span>'}
      <button id="read-close">Close</button></header><div class="read-page"></div>`;
    $('#read-close').onclick = close; $$('[data-by]', box).forEach(b => b.onclick = async () => { at += +b.dataset.by; Sound.play('tap'); await paint(); slideIn($('.read-page > *', box), 40 * b.dataset.by); const again = $(`[data-by="${b.dataset.by}"]`, box); (again.disabled ? $('#read-close') : again).focus(); });
    const page = $('.read-page', box), k = kind(x); let file;
    try { file = await x.get(); } catch { page.innerHTML = '<p class="soft read-gone">That document can’t be opened. It may have been moved or deleted.</p>'; return; }
    const text = k === 'html' || TEXT[k] ? await file.text() : ''; if (my !== turn || !box.open) return;
    drop();
    if (TEXT[k] && !text.trim()) { page.innerHTML = '<p class="soft read-gone">This file is empty.</p>'; return; }
    if (TEXT[k]) { page.innerHTML = '<pre></pre>'; page.firstChild.textContent = text; return; }
    if (PIC[k]) { url = URL.createObjectURL(new Blob([file], { type: PIC[k] })); page.innerHTML = `<img src="${url}" alt="">`; page.firstChild.onerror = () => { page.innerHTML = '<p class="soft read-gone">This picture can’t be shown. The file may be damaged.</p>'; }; return; }
    const view = document.createElement('iframe'); view.title = x.name;
    if (k === 'html') { view.setAttribute('sandbox', 'allow-same-origin allow-popups'); view.srcdoc = coloured(text); view.onload = () => { try { view.contentDocument.addEventListener('keydown', e => { if (e.key === 'Escape') close(); }); } catch { /* Escape then only works outside the page */ } }; }      // sandbox: nothing inside a saved page can run
    else {
      url = URL.createObjectURL(new Blob([file], { type: 'application/pdf' }));
      if (navigator.pdfViewerEnabled === false) { page.innerHTML = `<div class="read-gone"><p class="soft">Your browser doesn’t show PDFs by itself.</p><a class="btn primary" href="${url}" download="${esc(x.name)}">Download it</a></div>`; return; }
      view.src = url + '#navpanes=0';      // without the strip of small pages down the side
    }
    page.append(view);
  }
  // docs: [{ name, when, get() }], and which one to start with.
  function open(docs, start = 0) {
    list = docs; at = start; if (!box.open) box.showModal(); Sound.play('folder'); fromFolder(false); return paint();
  }
  async function close() {
    if (!box.open || box.dataset.going) return; box.dataset.going = 1; Sound.play('vacuum');
    await fromFolder(true); delete box.dataset.going; turn++; box.close(); box.innerHTML = ''; drop(); $('#folder').focus({ preventScroll: true });
    if (!calm()) $('#folder').animate([{ transform: 'scale(1.14,.88)' }, { transform: 'scale(.95,1.07)' }, { transform: 'none' }], { duration: 260, easing: 'ease-out' });
  }
  box.addEventListener('cancel', e => { e.preventDefault(); close(); });
  box.addEventListener('click', e => { if (e.target === box) close(); });      // a click beside the window
  return { open, close };
})();
