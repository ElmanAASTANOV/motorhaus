/* The pages of one car: compare before and after, pick a colour, a side, an interior, options. */
(() => {
  const $$ = (s, r = document) => [...r.querySelectorAll(s)], $ = (s, r = document) => r.querySelector(s);
  const data = (id) => { const e = document.getElementById(id); return e && JSON.parse(e.textContent); };

  // ---- models: only one fuel
  const rows = $$('tr[data-fuel]'), fuels = $$('button[data-fuel]');
  for (const b of fuels) b.addEventListener('click', () => { press(fuels, b); for (const r of rows) r.hidden = !!b.dataset.fuel && r.dataset.fuel !== b.dataset.fuel; });

  // ---- before and after
  for (const c of $$('.cmp')) {
    const input = $('input', c), set = (v) => { const p = Math.max(0, Math.min(100, v)); c.style.setProperty('--pos', p + '%'); input.value = p; };
    const at = (e) => { const r = c.getBoundingClientRect(); set((e.clientX - r.left) / r.width * 100); };
    let drag = false;
    c.addEventListener('pointerdown', (e) => { drag = true; c.setPointerCapture(e.pointerId); at(e); });
    c.addEventListener('pointermove', (e) => { if (drag) at(e); });
    for (const n of ['pointerup', 'pointercancel']) c.addEventListener(n, () => { drag = false; });
    input.addEventListener('input', () => set(+input.value));
  }
  const dots = $$('.dot');
  const flip = $('.cmp.paintable'), sides = $$('#sides .chip');
  const show = (img, src) => { img.removeAttribute('srcset'); img.src = src; };
  for (const b of sides) b.addEventListener('click', () => { press(sides, b); show($('.bef', flip), b.dataset.a); show($('.aft', flip), b.dataset.b); });
  if (flip) for (const d of dots) d.addEventListener('click', () => { press(dots, d); flip.style.setProperty('--paint', d.dataset.paint); });

  // ---- your car: body, version, side and colour; the address keeps the choice
  const views = data('views');
  if (views) {
    const stage = $('#shot'), pick = Object.fromEntries(new URLSearchParams(location.search)), first = views.find((v) => v.side === 'fq') || views[0];
    let body = pick.body || first.body, version = pick.version || first.version, side = pick.side || first.side, dot = dots.find((d) => pick.paint && d.dataset.code === pick.paint) || dots[0], cur = first;
    const NEAR = { fq: ['fq', 'f', 's', 'rq', 'r'], f: ['f', 'fq', 's', 'rq', 'r'], s: ['s', 'fq', 'rq', 'f', 'r'], rq: ['rq', 'r', 's', 'fq', 'f'], r: ['r', 'rq', 's', 'fq', 'f'] };
    // the photo that fits best what was asked for: body first, then version, then side
    const best = () => { const l = views.filter((v) => v.body === body), v = l.filter((x) => x.version === version), u = v.length ? v : l; return (NEAR[side] || NEAR.fq).map((n) => u.find((x) => x.side === n)).find(Boolean) || first; };
    const has = (b, v, s) => views.some((x) => x.body === b && (!v || x.version === v) && (!s || x.side === s));
    const draw = (keep) => {
      const v = best(), paint = dot.dataset;
      if (v !== cur) {
        const old = $('img', stage), img = old.cloneNode();
        img.srcset = v.set; img.src = v.src; img.alt = v.name + ', ' + v.look.toLowerCase();
        cur = v; stage.append(img);
        img.decode().catch(() => {}).then(() => { if (old.isConnected) old.remove(); });
      }
      stage.style.background = paint.paint;
      const both = has(v.body, 'pre') && has(v.body, 'lci');
      $('#said').textContent = v.name + (both ? (v.version === 'lci' ? ' after the facelift' : ' before the facelift') : '') + ', ' + paint.name;
      $('#pname').textContent = paint.name + (paint.code ? ', ' + paint.code : ''); $('#is').textContent = v.is || '';
      for (const b of $$('[data-side]')) { b.setAttribute('aria-pressed', b.dataset.side === v.side); b.disabled = !has(v.body, v.version, b.dataset.side); }
      for (const b of $$('[data-body]')) b.setAttribute('aria-pressed', b.dataset.body === v.body);
      for (const b of $$('[data-version]')) { b.setAttribute('aria-pressed', b.dataset.version === v.version); b.disabled = !has(v.body, b.dataset.version); }
      press(dots, dot);
      if (!keep) history.replaceState(null, '', '?' + new URLSearchParams({ body: v.body, version: v.version, side: v.side, paint: paint.code || '' }));
    };
    $('#choices').addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.side) side = b.dataset.side; if (b.dataset.body) body = b.dataset.body; if (b.dataset.version) version = b.dataset.version; if (b.dataset.paint) dot = b;
      draw();
    });
    draw(true);
  }

  // ---- whole interiors
  const inside = $$('.ith button');
  for (const b of inside) b.addEventListener('click', () => {
    press(inside, b);
    const old = $('#ihero img'), img = old.cloneNode();
    img.srcset = b.dataset.set; img.src = b.dataset.src; img.alt = b.textContent; $('#ihero').append(img);
    img.decode().catch(() => {}).then(() => old.remove());
  });

  // ---- options: the list follows the car you pick, your own list follows you
  const offers = data('offers');
  if (offers) {
    const cars = $$('[data-ocar]'), bodies = $$('[data-obody]'), opts = $$('.opt'), field = $('.ofind'), none = $('.none'), bar = $('#mybar'), mine = $('#mine'), key = 'mine:' + location.pathname;
    let car = cars.findIndex((c) => c.getAttribute('aria-pressed') === 'true'), only = false, my = new Set();
    try { const s = JSON.parse(localStorage[key]); if (cars[s.car]) { car = s.car; my = new Set(s.my.filter((i) => offers[i])); } } catch { /* nothing kept yet */ }
    const flat = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), eur = (n) => n.toLocaleString('en-US');
    const say = (p) => !p ? '' : p[1] === 0 ? 'No charge' : '€' + (p[0] === p[1] ? eur(p[0]) : eur(p[0]) + ' to ' + eur(p[1]));
    const price = (o) => o.alt[car] || o.price;
    const words = opts.map((o) => flat(o.dataset.w));
    const draw = () => {
      const q = flat(field.value.trim()), c = cars[car].dataset, name = c.m + ' ' + bodies.find((b) => b.dataset.obody === c.b).textContent;
      for (const x of cars) { x.hidden = x.dataset.b !== c.b; x.setAttribute('aria-pressed', x === cars[car]); }
      for (const x of bodies) x.setAttribute('aria-pressed', x.dataset.obody === c.b);
      opts.forEach((el, k) => {
        const i = +el.dataset.i, o = offers[i], std = o.std.includes(car), on = my.has(i), b = $('.add', el);
        el.hidden = !o.fits.includes(car) || (q && !words[k].includes(q)) || (only && !on);
        if (el.hidden) return;
        $('.pr', el).textContent = std ? '' : o.note || say(price(o)); $('.std', el).hidden = !std; b.hidden = std;
        b.setAttribute('aria-pressed', on); b.textContent = on ? 'Added' : 'Add'; b.setAttribute('aria-label', (on ? 'Remove ' : 'Add ') + ($('.nm2, .h3', el).textContent));
      });
      let seen = 0;
      for (const g of $$('.og, .packs')) { const n = $$('.opt:not([hidden])', g).length, t = $('.count', g); g.hidden = !n; seen += n; if (t) t.textContent = n + (n === 1 ? ' option' : ' options'); }
      none.hidden = seen > 0; none.textContent = only ? 'None of your picks fit the ' + name + '.' : 'No option for the ' + name + ' fits “' + field.value + '”.';
      const l = [...my].filter((i) => offers[i].fits.includes(car) && !offers[i].std.includes(car)).map((i) => offers[i].note ? null : price(offers[i])), sum = l.reduce((a, p) => p ? [a[0] + p[0], a[1] + p[1]] : a, [0, 0]), open = l.filter((p) => !p).length;
      bar.hidden = !my.size; $('#carname').textContent = name;
      $('#sum').textContent = l.length + (l.length === 1 ? ' option' : ' options') + (sum[1] ? ', ' + say(sum) : '') + (open ? ', ' + open + ' without a known price' : '');
      mine.setAttribute('aria-pressed', only); mine.textContent = only ? 'All options' : 'My list';
      try { localStorage[key] = JSON.stringify({ car, my: [...my] }); } catch { /* the list then lives until you leave */ }
    };
    for (const b of cars) b.addEventListener('click', () => { car = +b.dataset.ocar; only = false; draw(); });
    for (const b of bodies) b.addEventListener('click', () => {
      const m = cars[car].dataset.m, l = cars.filter((c) => c.dataset.b === b.dataset.obody);
      car = cars.indexOf(l.find((c) => c.dataset.m === m) || l.find((c) => c.dataset.m.slice(0, 3) === m.slice(0, 3)) || l[0]); only = false; draw();
    });
    $('#olist').addEventListener('click', (e) => { const b = e.target.closest('.add'); if (!b) return; const i = +b.closest('.opt').dataset.i; if (!my.delete(i)) my.add(i); if (!my.size) only = false; draw(); });
    field.addEventListener('input', draw);
    mine.addEventListener('click', () => { only = !only; draw(); });
    $('#clear').addEventListener('click', () => { my.clear(); only = false; draw(); });
    draw();
  }
})();
