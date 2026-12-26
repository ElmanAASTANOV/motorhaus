/* Rear steering: the rule both the running line and the comparison use, and the comparison itself: two cars do the same swerve,
   one with rear steering and one without. A car is a beam on two axles; its tyres hold less and less the more they slide. */
(() => {
  const D = Math.PI / 180, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  /* how far the rear wheels turn (degrees) when the front ones turn by f, at v km/h. Below `from` they stay straight. */
  const rear = (s, v, f) => { const a = v * v, b = s.from * s.from; return clamp((v <= s.from ? 0 : .62 * (a - b) / (a + 54 * 54)) * f, -s.max, s.max); };
  /* the car after 2 seconds of steering left and right by A degrees: [time, x, y, heading, slide of the tail, front, rear] */
  function drive(s, c, v, A, sec) {
    const { m, L, a, I } = c, b = L - a, V = v / 3.6, dt = .002, Gf = .95 * m * 9.81 * b / L, Gr = .95 * m * 9.81 * a / L; let vy = 0, r = 0, p = 0, x = 0, y = 0, dr = 0; const out = [];
    for (let i = 0; i <= sec / dt; i++) {
      const t = i * dt, df = t < 2 ? A * Math.sin(Math.PI * t) * D : 0; dr += ((s ? rear(s, v, df / D) * D : 0) - dr) * (1 - Math.exp(-dt / .05));
      if (i % 5 === 0) out.push([t, x, y, p, Math.atan(vy / V) / D, df / D, dr / D]);
      const Yf = Gf * Math.tanh(c.Cf * (df - Math.atan((vy + a * r) / V)) / Gf), Yr = Gr * Math.tanh(c.Cr * (dr - Math.atan((vy - b * r) / V)) / Gr);
      vy += ((Yf + Yr) / m - V * r) * dt; r += (a * Yf - b * Yr) / I * dt; p += r * dt; x += (V * Math.cos(p) - vy * Math.sin(p)) * dt; y += (V * Math.sin(p) + vy * Math.cos(p)) * dt;
    }
    return out;
  }
  /* as much steering as the car with rear steering needs to move over by one lane */
  function both(s, c, v, sec) {
    let lo = .2, hi = 14; for (let i = 0; i < 18; i++) { const A = (lo + hi) / 2, q = drive(s, c, v, A, 2.6); if (q[q.length - 1][2] < 3.6) lo = A; else hi = A; }
    const A = (lo + hi) / 2, w = drive(s, c, v, A, sec), o = drive(null, c, v, A, sec), most = (l) => Math.max(...l.map((q) => Math.abs(q[4]))); return { A, w, o, sw: most(w), so: most(o) };
  }
  window.RearSteer = { rear, drive, both };

  // ---------- the picture
  const cv = document.querySelector('canvas[data-swerve]'); if (!cv) return;
  const box = cv.closest('.swv'), J = JSON.parse(cv.dataset.swerve), s = J.steer, car = { m: J.kg, L: J.wheelbase / 1000, a: J.wheelbase / 1000 * .473, I: J.kg * 1.8, Cf: 125e3, Cr: 155e3 }, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const slider = box.querySelector('input'), $ = (k) => box.querySelector(`[data-s="${k}"]`), put = (el, t) => { if (el && el.textContent !== t) el.textContent = t; }, g = cv.getContext('2d'), SEC = 5; let v = +slider.value, R = null, t = 0, last = 0, seen = false, W = 0, H = 0, wait = 0;
  const WITH = '#6fb7ff', WITHOUT = '#ff7a4a';
  const fresh = () => { v = +slider.value; R = both(s, car, v, SEC); t = calm ? 2.4 : 0; wait = 0; put($('v'), String(v)); put($('with'), R.sw.toFixed(1)); put($('without'), R.so.toFixed(1)); draw(); };
  const size = () => { const r = Math.min(devicePixelRatio || 1, 2), w = cv.clientWidth, h = cv.clientHeight; if (!w) return; cv.width = w * r; cv.height = h * r; W = w; H = h; g.setTransform(r, 0, 0, r, 0, 0); if (R) draw(); };
  /* the car from above, nose to the right, in metres */
  function body(q, col, k, a) {
    const l = J.length / 1000, w = J.width / 1000, f = J.nose / 1000; g.save(); g.globalAlpha = a; g.rotate(-q[3]); const at = car.L - car.a, x1 = l - at - (l - car.L - f), x0 = x1 - l, y = w / 2;
    g.beginPath(); g.moveTo((x0 + .16) * k, -y * .82 * k); g.bezierCurveTo((x0 + .5) * k, -y * k, (x0 + 1) * k, -y * k, (x0 + 1.4) * k, -y * k); g.lineTo((x1 - 1.3) * k, -y * k); g.bezierCurveTo((x1 - .5) * k, -y * .97 * k, (x1 - .1) * k, -y * .74 * k, x1 * k, -y * .4 * k); g.lineTo(x1 * k, y * .4 * k); g.bezierCurveTo((x1 - .1) * k, y * .74 * k, (x1 - .5) * k, y * .97 * k, (x1 - 1.3) * k, y * k); g.lineTo((x0 + 1.4) * k, y * k); g.bezierCurveTo((x0 + 1) * k, y * k, (x0 + .5) * k, y * k, (x0 + .16) * k, y * .82 * k); g.quadraticCurveTo((x0 - .03) * k, 0, (x0 + .16) * k, -y * .82 * k); g.closePath();
    g.fillStyle = 'rgba(12,17,21,.92)'; g.fill(); g.strokeStyle = col; g.lineWidth = 1.6; g.stroke(); g.fillStyle = col; g.globalAlpha = a * .16; g.fill(); g.globalAlpha = a * .8;
    const pane = (p, o) => { g.beginPath(); p.forEach(([X, Y], i) => (i ? g.lineTo((x0 + X) * k, Y * y * k) : g.moveTo((x0 + X) * k, Y * y * k))); g.closePath(); g.globalAlpha = a * o; g.fill(); }; pane([[l * .56, -.72], [l * .64, -.8], [l * .665, 0], [l * .64, .8], [l * .56, .72], [l * .575, 0]], .55); pane([[l * .2, -.66], [l * .31, -.66], [l * .32, 0], [l * .31, .66], [l * .2, .66], [l * .175, 0]], .55);
    g.globalAlpha = a; const wh = (X, Y, d) => { g.save(); g.translate(X * k, Y * k); g.rotate(-d * D * 3); g.fillStyle = '#eef4f8'; g.fillRect(-.32 * k, -.13 * k, .64 * k, .26 * k); g.restore(); }; [-1, 1].forEach((e) => { wh(car.a, e * (y - .16), q[5]); wh(-(car.L - car.a), e * (y - .16), q[6]); }); g.restore();
  }
  function draw() {
    if (!R || !W) return; g.clearRect(0, 0, W, H); const i = Math.min(R.w.length - 1, Math.round(t / SEC * (R.w.length - 1))), A = R.w[i], B = R.o[i], small = W < 620, span = small ? 24 : 40, h = H * .7, k = Math.min(W / span, h / 11), left = W / k * (small ? .5 : .42), cx = A[1], X = (x) => (x - cx + left) * k, sy = k, Y = (y) => h * .72 - y * sy;
    // the road slides past: lines, kerbs, and what stands in the way
    g.fillStyle = 'rgba(255,255,255,.035)'; g.fillRect(0, Y(7.2), W, Y(-1.8) - Y(7.2)); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1.5; [[7.2, 0], [-1.8, 0], [1.8, 1], [5.4, 1]].forEach(([y, d]) => { if (y === 5.4) return; g.setLineDash(d ? [3 * k, 4.5 * k] : []); g.lineDashOffset = d ? cx * k : 0; g.beginPath(); g.moveTo(0, Y(y)); g.lineTo(W, Y(y)); g.stroke(); }); g.setLineDash([]);
    const block = v / 3.6 * 1.55; g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(X(block), Y(1.15), 4.2 * k, 2.3 * sy); g.strokeStyle = 'rgba(255,255,255,.4)'; g.strokeRect(X(block), Y(1.15), 4.2 * k, 2.3 * sy);
    [[R.o, WITHOUT], [R.w, WITH]].forEach(([l, c]) => { g.beginPath(); for (let j = 0; j <= i; j += 2) g.lineTo(X(l[j][1]), Y(l[j][2])); g.strokeStyle = c; g.lineWidth = 2.4; g.globalAlpha = .75; g.stroke(); g.globalAlpha = 1; });
    [[B, WITHOUT, .9], [A, WITH, 1]].forEach(([q, c, a]) => { g.save(); g.translate(X(q[1]), Y(q[2])); body(q, c, k, a); g.restore(); });
    // how far the tail hangs out, over time
    const y0 = H * .87, hh = H * .1, x0 = small ? 12 : 24, x1 = W - x0, top = Math.max(4, Math.min(12, R.so * 1.1)), T = (q) => x0 + (x1 - x0) * q[0] / SEC, S = (q) => y0 - clamp(q[4] / top, -1, 1) * hh; g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y0); g.stroke();
    [[R.o, WITHOUT], [R.w, WITH]].forEach(([l, c]) => { g.strokeStyle = c; [[l.length, .22, 1.2], [i + 1, 1, 2.2]].forEach(([n, a, w]) => { g.globalAlpha = a; g.lineWidth = w; g.beginPath(); for (let j = 0; j < n; j += 2) g.lineTo(T(l[j]), S(l[j])); g.stroke(); }); g.globalAlpha = 1; const q = l[i]; g.fillStyle = c; g.beginPath(); g.arc(T(q), S(q), 3.4, 0, 7); g.fill(); });
    g.fillStyle = 'rgba(255,255,255,.6)'; g.font = '500 12px Archivo, system-ui, sans-serif'; g.fillText('How far the tail swings out', x0, y0 - hh - 7);
  }
  function tick(n) { if (!seen || document.hidden) { last = 0; return; } requestAnimationFrame(tick); const dt = last ? Math.min(.05, (n - last) / 1000) : 0; last = n; if (calm) return; if (t >= SEC) { wait += dt; if (wait > 1.2) { t = 0; wait = 0; } return; } t = Math.min(SEC, t + dt * .6); draw(); }
  slider.addEventListener('input', fresh); new ResizeObserver(size).observe(cv); new IntersectionObserver((e) => { const on = e[0].isIntersecting; if (on && !seen) { seen = true; if (!R) { size(); fresh(); } last = 0; requestAnimationFrame(tick); } else seen = on; }).observe(cv); document.addEventListener('visibilitychange', () => { if (!document.hidden && seen) { last = 0; requestAnimationFrame(tick); } });
})();
