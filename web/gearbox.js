/* The running gearbox, differential or whole drive line: one on top, one that lights up the part you read about, one that keeps changing gear. */
(() => {
  const $$ = (s, r = document) => [...r.querySelectorAll(s)], $ = (s, r = document) => r.querySelector(s);
  const { kind, scene, files } = JSON.parse($('#scene').textContent), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const box = Object.fromEntries($$('canvas[data-e]').map((c) => [c.dataset.e, c])), on = {};
  const runB = $('#run'), slider = $('.rev input'), views = $$('[data-view]'), foci = $$('[data-focus]'), modes = $$('[data-mode]'), lines = $$('[data-line]'), parts = $$('.pt');
  const nowT = $('#now'), nowX = $('#nowx'), slowT = $('#slow'), strip = new Map($$('.strip [data-c]').map((d) => [d.dataset.c, { d, u: $('u', d), b: $('b', d) }]));
  let run = !calm, view = 'all', focus = '', mode = 'straight', line = 0, lit = '', gear = kind === 'drive' ? scene.lines[0].start : scene.start;
  const spec = () => (scene.lines ? scene.lines[line].spec : scene.spec), boxSpec = () => (kind === 'drive' ? spec().gearbox : spec());
  const SPEED = { main: () => +slider.value, part: () => 1200, one: () => 2000 };
  const num = (n) => Math.round(Math.abs(n)).toLocaleString('en-US'), put = (el, t) => { if (el && el.textContent !== t) el.textContent = t; }, scale = (s, v) => { if (s) s.u.style.transform = 'scaleX(' + Math.max(0, Math.min(1, v)).toFixed(3) + ')'; };
  const title = (g) => (g === 'N' ? 'Neutral' : g === 'R' ? 'Reverse' : 'Gear ' + g), stepsOf = () => (scene.lines ? scene.lines[line].steps : scene.steps) || [];
  const said = (s) => (s.say || '').replace(/^[^:]*: */, (m) => (m.length < 24 ? '' : m)).replace(/^./, (c) => c.toUpperCase());

  // ---- the words and bars under the running picture
  let told = 0;
  function gearWords(s) {
    if (s.next != null) { const steps = stepsOf(), w = steps.length === s.steps.length ? steps[s.step] : null, name = w ? w[0] : s.steps[s.step] || title(s.next); put(nowT, name); put(nowX, w ? w[1] : ''); return; }
    // in a bend or on ice the sentence is about the wheels, not the gear
    if (kind === 'drive' && s.say && s.mode && s.mode !== 'straight') { const b = modes.find((m) => m.dataset.mode === s.mode); put(nowT, b ? b.textContent : ''); return put(nowX, said(s)); }
    put(nowT, title(s.gear)); const t = performance.now(); if (t - told < 180) return; told = t;
    if (String(s.gear) === 'N') return put(nowX, 'No gear holds, so the propshaft gets no drive.');
    const r = Math.abs(s.ratio), out = num(s.wO);
    put(nowX, s.gear === 'R' ? `The engine turns ${r.toFixed(2)} times for each turn of the propshaft, which runs backwards at ${out} rpm.` : Math.abs(r - 1) < .004 ? `Engine and propshaft turn at the same speed, ${out} rpm.` : `The engine turns ${r.toFixed(2)} times for each turn of the propshaft, which runs at ${out} rpm.`);
  }
  function gearBars(s) {
    if (s.on) { for (const k in s.on) scale(strip.get(k), s.on[k]); scale(strip.get('lock'), s.lock || 0); return; }
    if (s.c1 != null) { scale(strip.get('c1'), s.c1); scale(strip.get('c2'), s.c2); return; }
    for (let i = 0; i < 5; i++) { const x = strip.get(String(i)); if (x) { x.d.toggleAttribute('data-on', s.step === i); scale(x, s.next != null && s.step >= i ? 1 : 0); } }
  }
  // the knob goes through neutral, as the lever does
  let where = '';
  function knob(s) {
    const g = $$('.gate').find((x) => x.offsetParent), k = g && $('.knob', g); if (!k) return;
    const at = (v) => { const b = g.querySelector(`[data-gear="${v}"]`); return b ? [+b.dataset.x, +b.dataset.y] : [50, 50]; }, a = at(s.gear), b = s.next != null ? at(s.next) : a;
    const p = s.next == null || s.step < 1 ? a : s.step > 2 ? b : [s.k < .42 ? a[0] : b[0], 50], w = p.join() + line; if (w !== where) { where = w; k.style.left = p[0] + '%'; k.style.top = p[1] + '%'; }
  }
  function diffBars(s) {
    for (const [k, w, t] of [['tL', s.wL, s.tL], ['tR', s.wR, s.tR]]) { const x = strip.get(k); if (!x) continue; scale(x, Math.abs(w) < 1 && !s.wP ? 0 : t * (s.pull == null ? 1 : s.pull)); if (performance.now() - told > 150) put(x.b, num(w)); }
    if (performance.now() - told > 150) told = performance.now();
    scale(strip.get('lock'), s.wP ? s.lock : 0);
    const b = modes.find((m) => m.dataset.mode === s.mode); if (b) put(nowT, b.textContent); if (s.say) put(nowX, said(s));
  }
  // a line that drives all four wheels has more to look at, and other names for what the car does
  const plain = modes.map((b) => b.textContent), byView = (v) => views.find((b) => b.dataset.view === v), hide = (x, h) => { if (x && x.hidden !== h) x.hidden = h; };
  function fit() {
    if (kind !== 'drive') return; const four = !!spec().xdrive;
    hide(byView('side'), !spec().photo); hide(byView('transfer'), !four); hide(byView('front'), !four); put(byView('diff'), four ? 'Rear differential' : 'Differential');
    const turns = !!spec().rear_steer; hide(byView('rear'), !turns); hide(byView('above'), !turns); hide($('[data-drawn]'), !turns);
    modes.forEach((b, i) => { put(b, (four && { corner: 'Very tight bend', ice: 'Rear wheels on ice' }[b.dataset.mode]) || plain[i]); if (/swerve|fault/.test(b.dataset.mode)) hide(b, !turns); });
    if (byView(view).hidden) look('all'); const m = modes.find((b) => b.dataset.mode === mode); if (m && m.hidden) { mode = 'straight'; press(modes, modes[0]); }
  }
  let shown = 0;
  function chain(s) {
    const t = performance.now(); if (t - shown < 120) return; shown = t;
    const L = scene.lines[line], top = +slider.max, set = (k, v, m) => { const x = strip.get(k); if (x) { put(x.b, num(v)); scale(x, v / m); } };
    set('engine', s.wE, top); set('shaft', s.wO, top); set('wheel', s.wC, top / 2); const road = strip.get('road'); if (road) { hide(road.d, !L.tyre); set('road', s.kmh, 300); }
    const turns = s.aR != null; for (const [k, v] of [['turnf', s.aF], ['turnr', s.aR]]) { const x = strip.get(k); if (!x) continue; hide(x.d, !turns); if (turns) { put(x.b, Math.abs(v).toFixed(1)); scale(x, Math.abs(v) / 6); } } if (strip.get('turnr')) hide(strip.get('shaft').d, turns);
    const four = s.tF != null, share = strip.get('share'), plates = strip.get('clutch'); if (!share) return;
    hide(share.d, !four); hide(plates.d, !four); hide(strip.get('shaft').d, four); if (!four) return;
    const f = Math.round(s.tF * 100); put(share.b, `${f} : ${100 - f}`); scale(share, s.tF); put(plates.b, String(Math.round(s.clutch * 100))); scale(plates, s.clutch);
  }
  function tick(k, e) {
    const s = e.state();
    if (k === 'one') return change(e, s);
    if (k !== 'main') return;
    put(slowT, String(Math.round(e.slow())));
    if (kind === 'diff') return diffBars(s);
    gearWords(s); knob(s); if (kind === 'drive') chain(s); else gearBars(s);
    const want = String(s.next != null ? s.next : s.gear); if (want !== shownGear) { shownGear = want; markGear(want); }
  }
  let shownGear = '';
  const markGear = (g) => { for (const b of $$('[data-gear]')) b.setAttribute('aria-pressed', b.dataset.gear === g); };

  // ---- the gear change: it goes up through the gears and down again, and draws what happens
  const step = $('#step'), stepX = $('#stepx'), pair = $('#pair'), fline = $('.gch .fline'), marks = $('#marks'), draw = $$('.gch polyline'), rows = $$('tr[data-row]'), up = kind === 'gearbox' ? Object.keys(scene.spec.ratios).filter((g) => g !== 'R').map(Number).sort((a, b) => a - b) : [];
  let way = 1, wait = 1.2, last = 0, pts = [[], [], []], was = null, wasStep = -1, hold = false, from = null;
  function change(e, s) {
    const t = performance.now(), dt = Math.min(.1, (t - last) / 1000); last = t;
    if (s.next == null) {
      if (was != null) { was = null; wait = 1.7; }
      if (!run || calm || hold) return; wait -= dt; if (wait > 0) return;
      const i = up.indexOf(Number(s.gear)); if (i < 0) return e.select(up[0]); if (i + way < 0 || i + way >= up.length) way = -way; e.select(up[i + way]); return;
    }
    if (was !== s.next) { was = s.next; wasStep = -1; from = s.gear; pts = [[], [], []]; marks.textContent = ''; put(pair, `${title(s.gear)} to ${title(s.next).toLowerCase()}`); for (const r of rows) r.classList.toggle('is', r.dataset.row === String(s.next)); }
    const x = Math.min(100, s.k * 100), y = (v) => (96 - 92 * Math.max(0, Math.min(1, v))).toFixed(1), rpm = 2600;
    const v = s.on ? [s.wE / rpm, max(s.on, s.lets, from), max(s.on, s.takes, s.next)] : s.c1 != null ? [s.wE / rpm, s.c1, s.c2] : [s.wE / rpm, Math.abs(s.wI) / rpm, s.c];
    v.forEach((q, i) => { pts[i].push(x.toFixed(1) + ',' + y(q)); draw[i].setAttribute('points', pts[i].join(' ')); }); fline.style.left = x + '%';
    if (s.step !== wasStep && s.step >= 0) {
      wasStep = s.step; const steps = stepsOf(), w = steps.length === s.steps.length ? steps[s.step] : [s.steps[s.step], '']; put(step, w[0]); put(stepX, w[1]);
      if (s.step) { const l = document.createElementNS('http://www.w3.org/2000/svg', 'path'); l.setAttribute('d', `M${x} 0V100`); marks.append(l); }
    }
  }
  const max = (o, l) => (l && l.length ? Math.max(...l.map((k) => o[k] || 0)) : 0);

  // ---- the scenes
  function start(k) {
    const c = box[k]; if (on[k]) return; let e;
    try { e = on[k] = window.Drive3D(c, spec(), { rpm: SPEED[k](), top: spec().top || +slider.max, calm, view: k === 'one' ? 'one' : 'all', onTick: (x) => tick(k, x) }); } catch (x) { console.error(x); if (k === 'main') gone(); return; }
    if (kind !== 'diff') e.snapTo(k === 'one' ? String(up[1] || up[0]) : gear); if (kind !== 'gearbox') e.mode(mode);
    if (k === 'main') { e.view(view); if (focus) e.focus(focus); } if (k === 'part' && lit) e.focus(lit);
    if (run) e.run(SPEED[k]()); e.snap(); c.classList.add('go');
    c.addEventListener('webglcontextlost', (v) => { v.preventDefault(); if (box[k] !== c) return; drop(k); again(k); }, { once: true });
  }
  // the browser can take a picture away, for example after sleep or with many pages open: draw it again, three times in a minute at most
  const tries = {}, lost = {}; let io = null;
  function again(k) { const t = performance.now(); if (t - (lost[k] || 0) > 6e4) tries[k] = 0; lost[k] = t; tries[k] = (tries[k] || 0) + 1; if (tries[k] > 3) { console.error('the picture was lost too often: ' + k); if (k === 'main') gone(); return; } setTimeout(() => io.observe(box[k]), 500 * tries[k]); }
  function drop(k) { const e = on[k], c = box[k]; if (!e) return; e.dispose(); delete on[k]; const n = c.cloneNode(); n.classList.remove('go'); c.replaceWith(n); box[k] = n; }
  const script = (src) => new Promise((ok, no) => { if (document.querySelector(`script[src="${src}"]`)) return ok(); const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.append(s); });
  const gone = (why) => { if (why) console.error(why); const s = $('.gs'); if (kind === 'drive') $('#drive').hidden = true; else if (s) runB.hidden = true; };
  let ready = null;
  const load = () => (ready = ready || files.reduce((p, f) => p.then(() => script(f)), Promise.resolve()).then(() => { if (!window.Drive3D.kinds[spec().kind]) throw new Error('no scene for ' + spec().kind); }));
  function begin() {
    // each scene starts when its part of the page comes near; the files load with the first one
    io = new IntersectionObserver((l) => { for (const e of l) if (e.isIntersecting) { io.unobserve(e.target); const k = e.target.dataset.e; load().then(() => start(k)).catch(gone); } }, { rootMargin: (kind === 'drive' ? 250 : 500) + 'px 0px' });
    Object.values(box).forEach((c) => io.observe(c));
  }
  // a page that is built ahead of time waits with the heavy work until somebody opens it
  if (document.prerendering) document.addEventListener('prerenderingchange', begin, { once: true }); else begin();

  // ---- controls
  const each = (f) => { for (const k in on) f(on[k], k); };
  const say = () => { runB.textContent = run ? 'Stop' : 'Run'; put($('#rpm'), (+slider.value).toLocaleString('en-US')); };
  const go = (r) => { run = r; each((e, k) => e.run(run ? SPEED[k]() : 0)); say(); };
  runB.addEventListener('click', () => go(!run));
  slider.addEventListener('input', () => { if (!run) go(true); if (on.main) on.main.run(+slider.value); say(); });
  const look = (v) => { view = v; press(views, views.find((b) => b.dataset.view === v)); if (on.main) on.main.view(v); };
  for (const b of views) b.addEventListener('click', () => look(b.dataset.view));
  for (const b of foci) b.addEventListener('click', () => { focus = focus === b.dataset.focus ? '' : b.dataset.focus; press(foci, focus ? b : null); if (view !== 'all') look('all'); if (on.main) on.main.focus(focus); });
  for (const b of modes) b.addEventListener('click', () => { mode = b.dataset.mode; press(modes, b); each((e) => e.mode(mode)); });
  for (const b of $$('[data-gear]')) b.addEventListener('click', () => { gear = b.dataset.gear; markGear(gear); shownGear = gear; if (!run) go(true); if (on.main) on.main.select(gear); });
  for (const b of $$('[data-show]')) b.addEventListener('click', () => { hold = true; if (!run) go(true); if (on.one) on.one.select(b.dataset.show); for (const r of rows) r.classList.toggle('is', r.dataset.row === b.dataset.show); });
  for (const b of lines) b.addEventListener('click', () => {
    if (+b.dataset.line === line) return; line = +b.dataset.line; press(lines, b); for (const x of $$('[data-of]')) x.hidden = +x.dataset.of !== line;
    fit();
    if (kind === 'drive') { if (!boxSpec().ratios[gear] && gear !== 'N') gear = scene.lines[line].start; markGear(gear); } where = ''; if (on.main) { drop('main'); start('main'); }
  });
  for (const b of $$('[data-look]')) b.addEventListener('click', () => { look(b.dataset.look); $('.gs').scrollIntoView({ behavior: calm ? 'auto' : 'smooth' }); });
  fit(); say();

  // ---- parts: the one in the middle of the screen lights up
  const pick = (p) => { for (const x of parts) x.setAttribute('aria-current', x === p); lit = p.dataset.shows; if (on.part) on.part.focus(lit); };
  const io2 = new IntersectionObserver((l) => { const e = l.find((x) => x.isIntersecting); if (e) pick(e.target); }, { rootMargin: '-38% 0px -56% 0px' });
  for (const p of parts) { io2.observe(p); $('h3 button', p).addEventListener('click', () => { pick(p); p.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'center' }); }); }
})();
