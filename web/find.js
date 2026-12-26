/* The search: by model, engine, code, kind of engine, fuel, body or year. Every key press is answered in the browser. */
(() => {
  let CARS = [], ENG = {}, PARTS = [];
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  const span = (a, b) => !a ? '' : a === b ? String(a) : a + (b ? ' to ' + b : ' to now');
  // a model: 0 name, 1 engine, 2 from, 3 to, 4 fuel, 5 engine family, 6 address
  const layoutOf = (m) => m[4] === 3 ? 'Electric' : (ENG[m[5]] || [''])[0];
  const WORDS = [[/\b(straight|inline|in-line)[ -]?(six|6)\b|\b(six|6)[ -]?cyl\w*|\b[il]6\b/g, '@straightsix'], [/\b(straight|inline|in-line)[ -]?(four|4)\b|\b(four|4)[ -]?cyl\w*|\b[il]4\b(?=$| )/g, '@straightfour'],
    [/\b(straight|inline|in-line)[ -]?(three|3)\b|\b(three|3)[ -]?cyl\w*|\b[il]3 engine\b/g, '@straightthree'], [/\bv[ -]?(8|10|12)\b/g, '@v$1'], [/\b(electric|ev|bev)\b/g, '#3'], [/\b(plug-?in|hybrid|phev)\b/g, '#2'], [/\bdiesels?\b/g, '#1'], [/\b(petrol|gasoline)\b/g, '#0'],
    [/\b(estate|wagon|tourer)\b/g, 'touring'], [/\b(cabrio\w*|cabriolet)\b/g, 'convertible'], [/\bsaloon\b/g, 'sedan'], [/\b([1-8])[ -]?(series|er)\b/g, '=$1series'], [/\bm sport\b/g, 'msport']];
  function parse(q) {
    let s = ' ' + q.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '') + ' ';
    for (const [a, b] of WORDS) s = s.replace(a, b);
    return s.split(/[\s,]+/).filter(Boolean);
  }
  /* Does one word fit this car, or one of its models? Gives [points for the car itself, test for a model]. */
  function word(t, c) {
    if (t[0] === '@') return [0, (m) => norm(layoutOf(m)) === t.slice(1) ? 60 : 0];
    if (t[0] === '#') return [0, (m) => m[4] === +t[1] ? 60 : 0];
    if (t[0] === '=') return [norm(c.series) === t.slice(1) ? 70 : 0, () => 0];
    const n = norm(t); if (!n) return [1, () => 0];
    let p = 0;
    for (const k of c.codes) { const x = norm(k); if (x === n) p = Math.max(p, 100); else if (n.length > 1 && x.startsWith(n)) p = Math.max(p, 45); }
    if (norm(c.name) === n || norm(c.series) === n) p = Math.max(p, 92); else if (n.length > 2 && c.name.toLowerCase().split(/[ -]/).some((w) => norm(w).startsWith(n))) p = Math.max(p, 40);
    if (n.length > 4 && c.bodies.some((b) => norm(b).includes(n))) p = Math.max(p, 30);
    const yr = /^(19[2-9]\d|20[0-3]\d)$/.test(n) ? +n : 0;
    if (yr && c.from <= yr && yr <= (c.to || 2099)) p = Math.max(p, 20);
    const eng = /^[a-z]\d{2}/.test(n);
    return [p, (m) => {
      const x = norm(m[0]);
      if (x === n) return 90;
      if (n.length > 1 && x.startsWith(n) && !(/\d$/.test(n) && /\d/.test(x[n.length]))) return 60;
      if (n.length > 1 && !/^\d+$/.test(n) && m[0].toLowerCase().split(/[ -]/).some((w) => norm(w) === n)) return 55;
      return eng && norm(m[1]).startsWith(n) ? 75 : 0;
    }];
  }
  function find(q) {
    const T = parse(q), out = [];
    if (!T.length) return { cars: out, engines: [], parts: [] };
    for (const c of CARS) {
      const W = T.map((t) => word(t, c)), hit = [];
      const own = W.every((w) => w[0]) ? W.reduce((a, w) => a + w[0], 0) / W.length : 0;
      let best = 0;
      for (const m of c.models) {
        let sum = 0, ok = true, real = false;
        for (const w of W) { const a = w[1](m), p = Math.max(a, w[0]); if (a) real = true; if (!p) { ok = false; break; } sum += p; }
        if (ok && real) { hit.push(m); best = Math.max(best, sum / W.length); }
      }
      const p = Math.max(own, best);
      if (p) out.push({ c, p, hit });
    }
    out.sort((a, b) => b.p - a.p || a.c.from - b.c.from);
    // engines the words name, with the number of cars that had them
    const E = new Map(), code = T.filter((t) => /^[a-z]\d{2}/.test(norm(t))).map(norm), lay = T.filter((t) => t[0] === '@').map((t) => t.slice(1));
    if (code.length || lay.length) {
      for (const f of Object.keys(ENG)) if (code.some((x) => norm(f).startsWith(x) || x.startsWith(norm(f)))) E.set(f, new Set());
      for (const r of out) for (const m of r.hit) if (ENG[m[5]] && (E.has(m[5]) || lay.includes(norm(layoutOf(m))))) (E.get(m[5]) || E.set(m[5], new Set()).get(m[5])).add(r.c.slug);
    }
    // gearboxes and differentials: every word begins a word of the name, or is the code of a car that had it
    const Q = q.toLowerCase().split(/[\s,]+/).map(norm).filter(Boolean), at = (l, w) => l.some((x) => x.startsWith(w));
    const parts = PARTS.filter((x) => { const own = (x[1] + ' ' + x[2] + ' ' + x[1].replace(/[^a-z0-9]+/gi, '')).split(/[\s,()/-]+/).map(norm).filter(Boolean), cars = x[5].map(norm); return Q.some((w) => w.length > 2 && at(own, w)) && Q.every((w) => at(own, w) || cars.includes(w)); });
    return { cars: out, parts, engines: [...E].map(([f, s]) => ({ f, n: s.size })).sort((a, b) => b.n - a.n) };
  }
  window.find = find;

  function card({ c, hit }) {
    // the car opens on the model that was asked for when only one fits
    const l = hit.slice(0, 3).map((m) => esc(m[0]) + (m[1] ? ', ' + esc(m[1]) : '')), more = hit.length - l.length, to = '/cars/' + c.slug + (hit.length === 1 ? '/models/' + hit[0][6] : '');
    return `<li><a class="card" href="${esc(to)}"><span class="shot" style="--c:${esc(c.tone)}"><span class="bc" style="font-size:min(${c.fs}cqw,44cqh)">${esc(c.big)}</span>${c.img ? `<span class="cc" style="width:${Math.min(86, 64 * c.ar / 1.5).toFixed(1)}%;aspect-ratio:${c.ar}"><img src="${esc(c.img)}" alt="${esc(c.alt)}" loading="lazy" decoding="async"></span>` : ''}</span><span class="cap"><span class="nm">${esc(c.name)}</span><span class="yr">${span(c.from, c.to)}</span><span class="nt">${l.length ? l.join(' · ') + (more > 0 ? ' and ' + more + ' more' : '') : plural(c.models.length, 'model')}</span></span></a></li>`;
  }

  window.Search = (data) => {
    const d = document.createElement('dialog');
    d.className = 'sheet'; d.setAttribute('aria-label', 'Search every BMW');
    d.innerHTML = `<div><div class="shead"><label for="find">Search by model, engine, code or year</label><button class="ghost" data-shut>Close</button></div>
<div class="sfield"><input id="find" type="search" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="330i" enterkeyhint="search"></div>
<div class="stips" role="group" aria-label="Examples">${['330i', 'S54', 'V10', 'E30', 'M5', 'Diesel touring', 'V12', 'Electric', '1972'].map((t) => `<button class="tip">${t}</button>`).join('')}<span aria-live="polite"></span></div>
<ul class="sengs" aria-label="Engines, gearboxes and differentials"></ul><p class="snone" hidden></p><ul class="cards" aria-label="Cars"></ul><button class="ghost more" hidden></button></div>`;
    document.body.append(d);
    const $ = (s) => d.querySelector(s), input = $('input'), cards = $('.cards'), engs = $('.sengs'), none = $('.snone'), more = $('.more'), count = $('.stips span');
    let all = false, loaded = false;
    const show = () => {
      const q = input.value.trim(), r = q && loaded ? find(q) : { cars: [], engines: [], parts: [] }, l = all ? r.cars : r.cars.slice(0, 18);
      cards.innerHTML = l.map(card).join('');
      engs.innerHTML = r.engines.slice(0, 4).map(({ f, n }) => { const e = ENG[f]; return `<li><a href="/engines/${encodeURIComponent(f)}">${esc(f)}</a><span class="soft">${esc(e[0])}${e[1] ? ', turbo' : ''}${e[3] ? ', ' + esc(e[3]) : ''}</span><span class="mut">${esc(e[4])}, ${esc(e[2])}</span><span class="right">${n ? 'in ' + plural(n, 'car') : ''}</span><a class="solid" href="/engines/${encodeURIComponent(f)}">See it run</a></li>`; }).join('') + r.parts.slice(0, 6).map(([to, name, what, years, n]) => `<li><a href="${esc(to)}">${esc(name)}</a><span class="soft">${esc(what)}</span><span class="mut">${esc(years)}</span><span class="right">${n ? 'in ' + plural(n, 'car') : ''}</span><a class="solid" href="${esc(to)}">See it run</a></li>`).join('');
      none.hidden = !q || !loaded || r.cars.length + r.engines.length + r.parts.length > 0;
      none.textContent = 'No BMW fits that. Try a model like 330i, an engine like S54 or a code like E30.';
      more.hidden = r.cars.length <= l.length; more.textContent = 'Show all ' + r.cars.length + ' cars';
      count.textContent = r.cars.length ? plural(r.cars.length, 'car') : '';
    };
    data.then((x) => { CARS = x.cars; ENG = x.engines; PARTS = x.parts || []; loaded = true; show(); }).catch(() => { none.hidden = false; none.textContent = 'The search list did not load. Close this and try again.'; });
    input.addEventListener('input', () => { all = false; show(); });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const a = d.querySelector('.sengs a, .cards a'); if (a) a.click(); } });
    d.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.classList.contains('tip')) { input.value = b.textContent; all = false; show(); input.focus(); } else if (b === more) { all = true; show(); } else d.close();
    });
    return { open(q) { input.value = q || ''; all = false; show(); if (!d.open) d.showModal(); d.scrollTop = 0; input.focus(); } };
  };
})();
