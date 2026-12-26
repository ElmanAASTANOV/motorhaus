/* The landing page: the opening, then one car after the other in calm light. */
(() => {
  const $$ = (s, r = document) => [...r.querySelectorAll(s)], $ = (s) => document.querySelector(s);
  const root = document.documentElement, hall = $('#hall'), intro = $('#intro'), rail = $('.rail'), pause = $('#pause');
  const slides = $$('.slide', hall), says = $$('.says .say', hall), facts = $$('.facts .say', hall), segs = $$('.seg', hall), N = slides.length;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, T = {};
  let cur = -1, auto = !calm, busy = false;
  const later = (k, f, ms) => { clearTimeout(T[k]); T[k] = setTimeout(f, ms); };

  function light(n) {
    cur = n; busy = false;
    slides.forEach((s, i) => { s.classList.toggle('on', i === n); s.setAttribute('aria-hidden', i !== n); });
    for (const l of [says, facts]) l.forEach((x, i) => { x.hidden = i !== n; });
    segs.forEach((x, i) => x.setAttribute('aria-current', i === n));
    hall.style.setProperty('--c', slides[n].dataset.room);
    hall.classList.remove('dark'); hall.classList.add('up');
    rail.classList.toggle('auto', auto);
    plan();
  }
  // one car goes dark, then the light finds the next one
  function go(n) {
    if (n === cur) return;
    clearTimeout(T.auto); clearTimeout(T.go);
    if (cur < 0 || calm) return light(n);
    busy = true;
    slides[cur].classList.remove('on'); hall.classList.remove('up'); rail.classList.remove('auto');
    segs.forEach((x, i) => x.setAttribute('aria-current', i === n));
    hall.style.setProperty('--c', slides[n].dataset.room);
    later('go', () => light(n), 620);
  }
  const hand = () => { auto = false; pause.textContent = 'Play'; rail.classList.remove('auto'); };
  const step = (d, byHand) => { if (cur < 0) return; if (byHand) hand(); go((cur + d + N) % N); };
  function plan() { clearTimeout(T.auto); if (auto) later('auto', () => { if (!document.hidden && !document.querySelector('dialog[open]') && scrollY < innerHeight * .7) step(1); else plan(); }, 9000); }

  // the badge draws itself (all of that is in the styles), then the lights come up on the first car
  function enter() {
    root.classList.remove('seen');
    slides.forEach((s) => s.classList.remove('on')); hall.classList.remove('up'); hall.classList.add('dark'); cur = -1; clearTimeout(T.auto);
    for (const a of intro.getAnimations({ subtree: true })) { a.cancel(); a.play(); }
    later('in', () => go(0), 5300); later('out', skip, 6550);
  }
  function skip() { clearTimeout(T.in); clearTimeout(T.out); root.classList.add('seen'); try { sessionStorage.seen = 1; } catch { /* a private window may refuse */ } if (cur < 0) go(0); }
  const start = () => { if (calm || root.classList.contains('seen')) skip(); else enter(); };
  if (document.prerendering) document.addEventListener('prerenderingchange', start, { once: true }); else start();
  if (calm) pause.hidden = true;

  intro.addEventListener('click', skip);
  $('#again').addEventListener('click', () => { scrollTo(0, 0); enter(); });
  segs.forEach((b, i) => b.addEventListener('click', () => { hand(); go(i); }));
  pause.addEventListener('click', () => { auto = !auto; pause.textContent = auto ? 'Pause' : 'Play'; rail.classList.remove('auto'); clearTimeout(T.auto); if (auto) later('auto', () => step(1), 900); });
  addEventListener('keydown', (e) => {
    if (document.querySelector('dialog[open]')) return;
    if (!root.classList.contains('seen')) { if (e.key === 'Escape' || e.key === 'Enter') skip(); return; }
    if (scrollY > innerHeight * .7) return;
    if (e.key === 'ArrowRight') step(1, true); if (e.key === 'ArrowLeft') step(-1, true);
  });

  // a soft light follows the pointer, a little behind it
  let want, at, raf = 0;
  const follow = () => {
    at[0] += (want[0] - at[0]) * .07; at[1] += (want[1] - at[1]) * .07;
    hall.style.setProperty('--px', at[0].toFixed(2) + '%'); hall.style.setProperty('--py', at[1].toFixed(2) + '%');
    raf = Math.abs(want[0] - at[0]) + Math.abs(want[1] - at[1]) > .05 ? requestAnimationFrame(follow) : 0;
  };
  hall.addEventListener('pointermove', (e) => {
    const c = hall.querySelector('.on .auto-car');
    if (!c || e.pointerType === 'touch') return;
    const k = c.getBoundingClientRect();
    want = [(e.clientX - k.left) / k.width * 100, (e.clientY - k.top) / k.height * 100]; at ||= want.slice();
    hall.classList.add('near');
    if (!raf) raf = requestAnimationFrame(follow);
  }, { passive: true });
  let x0 = null;
  hall.addEventListener('pointerleave', () => { hall.classList.remove('near'); x0 = null; });
  hall.addEventListener('pointerdown', (e) => { x0 = e.clientX; });
  hall.addEventListener('pointerup', (e) => { if (x0 == null || busy) return; const d = e.clientX - x0; x0 = null; if (Math.abs(d) > 60) step(d < 0 ? 1 : -1, true); });

  // the list of series shows a car of the line you point at
  const peeks = $$('.peek'), name = $('#peekname'), see = (i) => { peeks.forEach((p, k) => p.classList.toggle('see', k === i)); if (peeks[i]) name.textContent = peeks[i].dataset.name; };
  $$('.rows .row').forEach((r, i) => { r.addEventListener('pointerenter', () => see(i)); r.addEventListener('focus', () => see(i)); });
  see(0);
})();
