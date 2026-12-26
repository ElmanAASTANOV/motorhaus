/* The long lists: every car, every engine, every gearbox, every rim. */
(() => {
  const $$ = (s, r = document) => [...r.querySelectorAll(s)], $ = (s, r = document) => r.querySelector(s);

  // ---- every BMW: one series; the address keeps it
  const picks = $$('[data-pick]'), groups = $$('[data-series]');
  if (picks.length) {
    const show = (k) => { const b = picks.find((x) => x.dataset.pick === k) || picks[0]; press(picks, b); for (const g of groups) g.hidden = !!b.dataset.pick && g.dataset.series !== b.dataset.pick; };
    for (const b of picks) b.addEventListener('click', () => { history.replaceState(null, '', '#' + b.dataset.pick); show(b.dataset.pick); });
    addEventListener('hashchange', () => show(location.hash.slice(1)));
    show(location.hash.slice(1));
  }

  // ---- lists with a bar on top
  const list = $('#list');
  if (!list) return;
  const items = $$('[data-w]', list), kinds = $$('button[data-kind]', list), field = $('input.ofind', list), car = $('#bycar'), count = $('.count', list);
  let kind = '';
  const flat = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), words = items.map((x) => flat(x.dataset.w));
  const draw = () => {
    const q = flat(field.value.trim()).replace(/^style /, '').split(/\s+/); let n = 0;
    items.forEach((x, i) => {
      const ok = (!kind || x.dataset.kind.split('|').includes(kind)) && (!car || !car.value || x.dataset.cars.split(' ').includes(car.value)) && q.every((w) => words[i].includes(w));
      x.hidden = !ok; n += ok;
    });
    count.textContent = n + ' ' + (n === 1 ? list.dataset.one : list.dataset.many);
  };
  for (const b of kinds) b.addEventListener('click', () => { kind = b.dataset.kind; press(kinds, b); draw(); });
  field.addEventListener('input', draw);
  if (car) car.addEventListener('change', draw);

  // ---- one rim, large
  const box = $('#one');
  if (!box) return;
  const R = JSON.parse($('#rims').textContent), part = (s) => $(s, box);
  let at = -1;
  const el = (tag, text, more) => Object.assign(document.createElement(tag), { textContent: text }, more);
  const open = (i) => {
    const r = R[i]; if (!r) return; at = i;
    part('.disc').replaceChildren(Object.assign(new Image(), { src: r.img, alt: 'Style ' + r.s, className: r.round ? 'round' : '' }));
    part('h2').textContent = r.s; part('.n').textContent = r.n || '';
    part('.dl').replaceChildren(...r.facts.map(([k, v]) => { const d = document.createElement('div'); d.append(el('dt', k), el('dd', v)); return d; }));
    part('.row1').replaceChildren(...r.cars.map(([k, s]) => el('a', k, { className: 'solid', href: '/cars/' + s })));
    part('.fine').textContent = r.by ? 'Photo from ' + r.by : '';
    if (!box.open) box.showModal();
    box.scrollTop = 0; history.replaceState(null, '', '#' + encodeURIComponent(r.s));
  };
  const step = (d) => { const l = items.filter((x) => !x.hidden).map((x) => +x.dataset.i), k = l.indexOf(at); if (l.length) open(l[(k + d + l.length) % l.length]); };
  list.addEventListener('click', (e) => { const a = e.target.closest('.rim'); if (a) { e.preventDefault(); open(+a.dataset.i); } });
  box.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) b.dataset.step ? step(+b.dataset.step) : box.close(); });
  box.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1); });
  box.addEventListener('close', () => history.replaceState(null, '', location.pathname));
  const asked = decodeURIComponent(location.hash.slice(1));
  if (asked) open(R.findIndex((r) => r.s === asked));
})();
