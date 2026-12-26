/* The working engine: one on top, one that lights up the part you read about, one cylinder for the firing chart. */
(() => {
  const $$ = (s, r = document) => [...r.querySelectorAll(s)], $ = (s, r = document) => r.querySelector(s);
  const D = JSON.parse($('#engine').textContent), STEP = D.steps, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const box = Object.fromEntries($$('canvas[data-e]').map((c) => [c.dataset.e, c])), eng = {};
  const runB = $('#run'), slider = $('.rev input'), views = $$('[data-view]'), foci = $$('[data-focus]'), parts = $$('#parts .pt'), line = $('.fline'), step = $('#step'), stepx = $('#stepx');
  const strip = new Map($$('.strip [data-c]').map((d) => [+d.dataset.c, { d, u: $('u', d), t: $('span', d) }]));
  const SPEED = { main: () => +slider.value, one: () => 620, part: () => 900 };
  // at idle one real second takes a minute; towards full revs the picture speeds up, to 3.3 times that pace
  const SLOW = 60, FAST = 18, top = +slider.max, idle = +slider.defaultValue, bars = $('.strip');
  const slowAt = (rpm) => (calm ? SLOW : SLOW - (SLOW - FAST) * Math.min(1, Math.max(0, (rpm - idle) / Math.max(1, top - idle))));
  let run = !calm, view = 'all', focus = '', lit = '', stroke = 0, gas = null, turbos = D.turbos || 0, sec = null;

  // ---- what follows the engine while it turns
  const show = (q) => { if (q === stroke) return; stroke = q; step.className = 'fstep q' + q; step.textContent = STEP[q][0]; stepx.textContent = STEP[q][1]; };
  const at = (e) => { const a = e.state(); line.style.left = (a.a / 7.2).toFixed(2) + '%'; show(Math.floor(a.cyl[0].f / 180) % 4); };
  function tick(k, e) {
    if (k === 'one') return at(e);
    if (k !== 'main') return;
    const now = e.state(), slow = slowAt(now.rpm), fast = now.rpm / slow > 60;
    e.setSlow(slow);
    if (bars) bars.classList.toggle('fast', fast);
    if (gas) gas.tick(now.rpm / slow * 6);
    for (const { c, f } of now.cyl) {
      const s = strip.get(c); if (!s) continue;
      // too fast to read words: every bar lights up as its cylinder fires, then fades
      if (fast) { s.u.style.transform = ''; s.u.style.opacity = ((1 - f / 720) ** 2).toFixed(2); continue; }
      s.u.style.opacity = '';
      const q = Math.floor(f / 180) % 4;
      if (s.d.dataset.q !== String(q)) { s.d.dataset.q = q; s.t.textContent = STEP[q][0]; }
      s.u.style.transform = 'scaleX(' + ((f % 180) / 180).toFixed(3) + ')';
    }
  }
  /* The browser can take a picture away, for example after sleep or with many pages open. Then a fresh canvas takes the place of the
     old one and the scene is drawn again when it is near the screen, three times in a minute at most. drop(canvas) ends the old scene,
     start(canvas) begins the new one and must call again() for it. Every scene on this page uses this. */
  const tries = {}, lost = {};
  const again = window.Again = (key, c, { drop, start, fail }) => c.addEventListener('webglcontextlost', (v) => {
    v.preventDefault(); if (!c.isConnected) return;
    const n = c.cloneNode(), t = performance.now(); n.classList.remove('go'); c.replaceWith(n); drop(n);
    if (t - (lost[key] || -1e6) > 6e4) tries[key] = 0; lost[key] = t; tries[key] = (tries[key] || 0) + 1;
    if (tries[key] > 3) { console.error('the picture was lost too often: ' + key); if (fail) fail(); return; }
    const near = new IntersectionObserver((l) => { if (l.some((x) => x.isIntersecting)) { near.disconnect(); if (n.isConnected) start(n); } }, { rootMargin: '500px 0px' });
    setTimeout(() => near.observe(n), 500 * tries[key]);
  }, { once: true });
  function start(k) {
    const c = box[k]; if (eng[k]) return;
    let e;
    try { e = eng[k] = window.Engine3D(c, D.spec, { slow: SLOW, calm, angle: k === 'one' ? 30 : 20, set: turbos, onTick: (x) => tick(k, x) }); } catch (x) { console.error(x); return; }
    if (k === 'one') e.view('one');
    if (k === 'main') { if (view !== 'all') e.view(view); if (focus) e.focus(focus); if (e.turbo) gas = window.Turbo3D.stage(e, { look: (v) => { focus = ''; press(foci, null); e.focus(''); look(v); }, speed, bars: strip, order: D.order, steps: D.tour, top, idle, calm }); }
    if (k === 'part' && lit) e.focus(lit);
    if (run) e.run(SPEED[k]());
    e.snap(); c.classList.add('go');
    again(k, c, { drop: (n) => { e.dispose(); delete eng[k]; box[k] = n; }, start: () => start(k) });
  }
  const had = {}, script = (src) => had[src] = had[src] || new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.append(s); });
  const three = () => (three.p = three.p || script(D.three));
  const engine = () => (engine.p = engine.p || three().then(() => script(D.engine)));
  function begin() {
    engine().then(() => {
      // each engine starts when its part of the page comes near
      const io = new IntersectionObserver((l) => { for (const e of l) if (e.isIntersecting) { io.unobserve(e.target); start(e.target.dataset.e); } }, { rootMargin: '500px 0px' });
      Object.values(box).forEach((c) => io.observe(c));
    }).catch((x) => { console.error(x); runB.hidden = true; });
  }
  // a page that is built ahead of time waits with the heavy work until somebody opens it
  if (document.prerendering) document.addEventListener('prerenderingchange', begin, { once: true }); else begin();

  // ---- controls
  const say = () => { runB.textContent = run ? 'Stop' : 'Run'; $('#rpm').textContent = (+slider.value).toLocaleString('en-US'); $('#slow').textContent = Math.round(slowAt(+slider.value)); };
  runB.addEventListener('click', () => { run = !run; for (const k in eng) eng[k].run(run ? SPEED[k]() : 0); say(); });
  slider.addEventListener('input', () => { if (!run) { run = true; for (const k in eng) eng[k].run(SPEED[k]()); } if (eng.main) eng.main.run(+slider.value); say(); });
  // the view of a pump lights its own liquid; the next view brings back what was lit before
  const OWN = { oilpump: 'oil', oilway: 'oil', waterpump: 'water', vanos: 'vanos' }; let kept = null;
  const light = (f) => { focus = f; press(foci, foci.find((x) => x.dataset.focus === f)); if (eng.main) eng.main.focus(f); };
  // a line that leads to the section about what is shown now
  const leads = $$('[data-with]'), lead = () => { for (const a of leads) a.hidden = a.dataset.with !== view && a.dataset.with !== focus; };
  const look = (v) => { if (OWN[v]) { if (!OWN[view]) kept = focus; light(OWN[v]); } else if (OWN[view] && focus === OWN[view] && kept !== null) { light(kept); kept = null; } view = v; press(views, views.find((b) => b.dataset.view === v)); if (eng.main) eng.main.view(v); if (gas) gas.view(v, focus); lead(); };
  const speed = (v) => { if (+slider.value === v) return; slider.value = v; slider.dispatchEvent(new Event('input')); };
  // "Whole engine" also lets go of the part that was picked; its button is lit only when nothing is picked
  const whole = views.find((b) => b.dataset.view === 'all');
  for (const b of views) b.addEventListener('click', () => { if (b === whole && focus) { light(''); kept = null; } look(b.dataset.view); });
  for (const b of foci) b.addEventListener('click', () => { focus = focus === b.dataset.focus ? '' : b.dataset.focus; press(foci, focus ? b : null); kept = null; if (view !== 'all') look('all'); press(views, focus ? null : whole); if (eng.main) eng.main.focus(focus); if (gas) gas.view(view, focus); lead(); });
  // a link further down can show its subject in the running engine on top
  for (const l of $$('[data-show]')) l.addEventListener('click', (e) => { if (l.dataset.look) { e.preventDefault(); look(l.dataset.look); scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' }); return; } const b = foci.find((x) => x.dataset.focus === l.dataset.show); if (!b) return; e.preventDefault(); if (focus !== l.dataset.show) b.click(); scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' }); });
  say();

  // ---- parts: the one in the middle of the screen lights up
  const pick = (p) => { for (const x of parts) x.setAttribute('aria-current', x === p); lit = p.dataset.shows; if (eng.part) eng.part.focus(lit); };
  const io2 = new IntersectionObserver((l) => { const e = l.find((x) => x.isIntersecting); if (e) pick(e.target); }, { rootMargin: '-38% 0px -56% 0px' });
  for (const p of parts) { io2.observe(p); $('h3 button', p).addEventListener('click', () => { pick(p); p.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'center' }); }); }

  // ---- drag across the chart to turn the engine by hand
  const chart = $('.fch');
  if (chart) {
    let held = false;
    const turn = (e) => { const r = chart.getBoundingClientRect(), a = Math.max(0, Math.min(719, (e.clientX - r.left) / r.width * 720)); if (eng.one) { eng.one.turn(a); at(eng.one); } };
    chart.addEventListener('pointerdown', (e) => { held = true; chart.setPointerCapture(e.pointerId); turn(e); });
    chart.addEventListener('pointermove', (e) => { if (held) turn(e); });
    for (const n of ['pointerup', 'pointercancel']) chart.addEventListener(n, () => { held = false; if (run && eng.one) eng.one.run(620); });
  }

  // ---- one, two or more turbos: the switch on top and the one in the section are the same
  const tabs = $$('[data-tbset]');
  for (const b of tabs) b.addEventListener('click', () => {
    turbos = +b.dataset.tbset; for (const x of tabs) x.setAttribute('aria-pressed', +x.dataset.tbset === turbos); for (const x of $$('[data-tbof]')) x.hidden = +x.dataset.tbof !== turbos;
    for (const k in eng) if (eng[k].turbo) { eng[k].turbo.set(turbos); eng[k].turboPart(''); }
    if (gas) gas.again(); if (sec) sec.set(turbos);
  });

  // ---- the turbo alone: starts when the reader comes near
  const tb = $('#tbcanvas');
  if (tb) {
    const io4 = new IntersectionObserver((l) => {
      if (!l.some((x) => x.isIntersecting)) return;
      io4.disconnect(); engine().then(() => { sec = window.Turbo3D.page({ spec: D.spec, order: D.order, top, idle, calm, set: turbos }); }).catch((x) => { console.error(x); tb.hidden = true; });
    }, { rootMargin: '700px 0px' }), go = () => io4.observe(tb);
    if (document.prerendering) document.addEventListener('prerenderingchange', go, { once: true }); else go();
  }

  // ---- the intake alone: starts when the reader comes near
  const inl = $('#incanvas');
  if (inl) {
    const V = JSON.parse($('#intakedata').textContent), io5 = new IntersectionObserver((l) => {
      if (!l.some((x) => x.isIntersecting)) return;
      io5.disconnect(); engine().then(() => window.Intake3D.page(V.units, D.spec, calm)).catch((x) => { console.error(x); inl.hidden = true; });
    }, { rootMargin: '700px 0px' }), go = () => io5.observe(inl);
    if (document.prerendering) document.addEventListener('prerenderingchange', go, { once: true }); else go();
  }
  // a cylinder in the strip shows only its own pipe; with a turbo that click belongs to the gas as well (Turbo3D.stage)
  // a click on a cylinder shows only its intake pipe. A turbo engine has its own answer to that click, except while the reader looks at the intake
  if (D.spec.intake) { const inlet = () => view === 'intake' || focus === 'intake', pipe = (s, on) => { for (const x of strip.values()) { x.d.classList.toggle('in-sel', on && x === s); x.d.classList.toggle('in-dim', on && x !== s); } };
    for (const [c, s] of strip) s.d.addEventListener('click', (ev) => { if (D.tour) { if (!inlet()) return; ev.stopImmediatePropagation(); } const on = !s.d.classList.contains('in-sel'); pipe(s, on); if (on && !inlet()) foci.find((b) => b.dataset.focus === 'intake').click(); if (eng.main) eng.main.pick(on ? c : 0); }, true);
    if (D.tour) for (const b of [...views, ...foci]) b.addEventListener('click', () => { if ([...strip.values()].some((x) => x.d.classList.contains('in-sel'))) { pipe(null, false); if (eng.main) eng.main.pick(0); } }, true); }

  // ---- the pumps: each scene loads when the reader comes near
  for (const [id, k] of [['#opcanvas', 'oil'], ['#wpcanvas', 'water']]) {
    const c = $(id); if (!c) continue;
    const V = JSON.parse($('#pumpsdata').textContent), io6 = new IntersectionObserver((l) => {
      if (!l.some((x) => x.isIntersecting)) return;
      io6.disconnect(); V.files.reduce((p, f) => p.then(() => script(f)), three()).then(() => window.Pumps3D[k](V[k], calm)).catch((x) => { console.error(x); c.hidden = true; });
    }, { rootMargin: '700px 0px' }), go = () => io6.observe(c);
    if (document.prerendering) document.addEventListener('prerenderingchange', go, { once: true }); else go();
  }

  // ---- VANOS: its scene loads when the reader comes near
  const vn = $('#vncanvas');
  if (vn) {
    const V = JSON.parse($('#vanosdata').textContent), io3 = new IntersectionObserver((l) => {
      if (!l.some((x) => x.isIntersecting)) return;
      io3.disconnect(); V.files.reduce((p, f) => p.then(() => script(f)), three()).then(() => window.Vanos3D.page(V.units, calm)).catch((x) => { console.error(x); vn.hidden = true; });
    }, { rootMargin: '700px 0px' }), go = () => io3.observe(vn);
    if (document.prerendering) document.addEventListener('prerenderingchange', go, { once: true }); else go();
  }
})();
