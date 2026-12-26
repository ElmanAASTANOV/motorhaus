/* On every page: load the next page early, open the search, let a pressed car move to its stage. */
(() => {
  const me = document.currentScript, root = document.documentElement;

  // Browsers without speculation rules get the page into their cache while the pointer rests on the link.
  const here = (a) => a && a.origin === location.origin && !a.hash && !('late' in a.dataset);
  if (!(HTMLScriptElement.supports && HTMLScriptElement.supports('speculationrules'))) {
    const done = new Set([location.href]);
    const early = (e) => {
      const a = e.target.closest && e.target.closest('a[href]');
      if (!here(a) || done.has(a.href)) return;
      done.add(a.href);
      fetch(a.href, { credentials: 'same-origin', priority: 'low' }).catch(() => done.delete(a.href));
    };
    addEventListener('pointerover', early, { passive: true });
    addEventListener('touchstart', early, { passive: true });
  }

  // A car that was pressed in a list is the same car as the one on the next page.
  addEventListener('click', (e) => {
    const a = e.target.closest('a.card'), img = a && a.pathname.startsWith('/cars/') && a.querySelector('.cc img');
    if (!img || !document.startViewTransition || e.metaKey || e.ctrlKey || e.shiftKey) return;
    for (const x of document.querySelectorAll('.it')) x.style.viewTransitionName = 'none';
    img.style.viewTransitionName = 'car';
  });
  addEventListener('pagereveal', (e) => { if (e.viewTransition) root.classList.add('arrived'); });
  addEventListener('pageshow', (e) => { if (e.persisted) for (const x of document.querySelectorAll('.cc img, .it')) x.style.viewTransitionName = ''; });

  // The row of tabs shows the page you are on, also on a phone.
  for (const on of document.querySelectorAll('.cnav [aria-current=page], .menu [aria-current=page]')) on.parentElement.scrollLeft = Math.max(0, on.offsetLeft - on.parentElement.clientWidth / 2 + on.offsetWidth / 2);

  // The search comes with its own script and list, fetched the first time somebody looks for something.
  let ready;
  const load = () => ready ||= new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = me.dataset.find; s.onload = ok; s.onerror = no; document.head.append(s);
  }).then(() => window.Search(fetch(me.dataset.index).then((r) => r.json())));
  const open = (q) => load().then((s) => s.open(q));
  addEventListener('pointerover', (e) => { if (e.target.closest('[data-find]')) load(); }, { passive: true });
  addEventListener('click', (e) => { const b = e.target.closest('[data-find]'); if (b) open(b.dataset.find); });
  addEventListener('keydown', (e) => {
    if (e.key === '/' && !e.metaKey && !e.ctrlKey && !/^(input|select|textarea)$/i.test(e.target.tagName) && !document.querySelector('dialog[open]')) { e.preventDefault(); open(''); }
  });

  /** One of a group of buttons is pressed. */
  window.press = (group, b) => { for (const x of group) x.setAttribute('aria-pressed', x === b); };
})();
