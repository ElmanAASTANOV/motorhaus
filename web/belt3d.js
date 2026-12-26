/* Belt3D: the front of the engine. The crank pulley with its vibration damper, the ribbed belts or V-belts, their rollers and tensioners, and what they drive:
   water pump pulley, alternator, steering pump, air conditioning compressor. All in mm in the plane u = z (to the right seen from the front), v = y (up); the crank turns clockwise.
   spec.belts = { style, bolts, windows, runs: [{ ribs | vee, double, run: [[kind, u, v, r, flag]] }] }; a run goes round clockwise and starts at the crank. Rollers and tensioners press from outside, so do kinds with the flag 'back'.
   plan() is called before anything is built and tells where the water pump sits. Needs THREE, Make3D (piston3d.js) and Timing3D.kit (timing3d.js). */
(function () {
  const T = window.THREE, U = .01, D = Math.PI / 180, PI = Math.PI, TAU = PI * 2, { Geo, turned, tube, alongX, mtx, clamp, mix } = window.Make3D, { route, at, slab, ringP } = window.Timing3D.kit;
  const PK = 3.56, RIB = 2.35, BACK = 1.9, NAME = { crank: 'Crank pulley', tens: 'Tensioner', roller: 'Roller', water: 'Water pump', alt: 'Alternator', dynamo: 'Dynamo', steer: 'Steering pump', ac: 'Air conditioning', fric: 'Friction wheel' };
  const wide = (r) => (r.vee ? 11 : (r.ribs || 6) * PK), mod = (a, m) => ((a % m) + m) % m, dir = (a, r) => [r * Math.cos(a), r * Math.sin(a)];

  function plan(M, spec) {
    const S = spec.belts, x0 = M.pins[0].x - M.pinW / 2 - M.webW; if (!S || !S.runs || !S.runs.length) return { none: true, X: x0 - 72, x0, R: Math.min(74, M.bore * .8), style: S && S.style || 'plain', bolts: 6, runs: [], water: null };
    const bowl = S.style === 'bowl', B = { style: S.style || 'open', bolts: S.bolts || 6, windows: S.windows || 0, x0, X: x0 - 72, R: S.runs[0].run[0][3], runs: [], water: null }; let x = B.X, last = 0;
    S.runs.forEach((r, i) => { const w = wide(r); const thin = bowl && i && r.run[0][3] < B.R - 15; if (thin) B.sand = i; if (i) x -= (last + w) / 2 + (r.vee ? 5 : thin ? 30 : 5.5); last = w;
      const C = r.run.map(([kind, u, v, rad, flag]) => { const out = kind === 'tens' || kind === 'roller' || flag === 'back', smooth = kind === 'tens' || kind === 'roller' || flag === 'smooth' || (out && !r.double); return { kind, u, v, R: rad, flag, smooth, s: out ? -1 : 1, r: r.vee ? rad - .5 : rad + (out ? BACK + (r.double && smooth ? RIB : 0) : 0) }; });
      const P = route(C, 8); C.forEach((c) => { c.turn1 = c.s * C[0].r / c.r; if (c.kind === 'water') B.water = { u: c.u, v: c.v, r: c.R, x, turn: c.turn1 }; }); B.runs.push({ C, P, x, w, vee: !!r.vee, ribs: r.ribs || 6, double: !!r.double, elastic: !!r.elastic }); });
    if (S.friction) { const f = S.friction, a = f.at * D, r0 = B.runs[0].C[0].r + BACK, d1 = r0 + f.r, d2 = d1 + f.r + f.pump, w = dir(a, d1), q = dir(a, d2); B.friction = { u: w[0], v: w[1], r: f.r }; B.water = { u: q[0], v: q[1], r: f.pump, x: B.X, turn: r0 / f.pump, friction: true }; }      // N13: a small wheel between the belt and the pump
    B.front = x - last / 2 - (bowl && !B.sand ? 26 : 8); return B;
  }

  // ---------- profiles. A rim with grooves for a ribbed belt, or one V
  const rib = (R, n, x) => { const w = n * PK, P = []; for (let i = 0; i < n; i++) { const y = x - w / 2 + i * PK; P.push([R - .15, y + .18], [R - 2.55, y + PK / 2 - .42], [R - 2.55, y + PK / 2 + .42], [R - .15, y + PK - .18]); } return P; };
  const rimP = (R, r, light) => { const w = r.w, e = w / 2 + 2.3; if (r.vee) return [[R + 1.2, -e - .6], [R + 1.2, -w / 2 + .2], [R - 9.4, -2.7], [R - 9.4, 2.7], [R + 1.2, w / 2 - .2], [R + 1.2, e + .6]]; return [[R + 1.3, -e], [R + 1.3, -w / 2 - .7], ...(light ? [[R - 1.3, -w / 2], [R - 1.3, w / 2]] : rib(R, r.ribs, 0)), [R + 1.3, w / 2 + .7], [R + 1.3, e]]; };
  const spin = (P, seg, o) => alongX(turned(P, seg || 72, Object.assign({ loop: true }, o)).build());
  const ring = (ro, ri, a, b, seg, bev, o) => alongX(tube(ro, ri, a, b, seg || 48, bev, o).build());
  const hexG = (R, a, b, n) => { const g = new T.CylinderGeometry(R * U, R * U, (b - a) * U, n || 6); g.rotateZ(PI / 2); g.translate((a + b) / 2 * U, 0, 0); return g; };
  /* bolts on a circle, heads towards the front; torx heads are round with a dark star */
  function heads(g, n, r, x, R, h, turn) { for (let i = 0; i < n; i++) { const [u, v] = dir((turn || 0) + i / n * TAU, r); g.add(ring(R * 1.5, 0, x - 1.6, x, 20, .3), mtx(0, v, u)); g.add(hexG(R, x - 1.6 - h, x - 1.6), mtx(0, v, u, i * .7)); } }
  const kidney = (ri, ro, a, half, n) => { const P = [], c = n || 7, k = Math.min(.12, half * .3); for (let i = 0; i <= c; i++) P.push(dir(a - half + 2 * half * i / c, ro)); for (let i = 0; i <= c; i++) P.push(dir(a + half - k - 2 * (half - k) * i / c, ri)); return P; };
  const web = (ro, ri, a, b, N, half, r1, r2, bev) => slab(ringP(ro, 72), a, b, [ringP(ri, 32).reverse(), ...Array.from({ length: N }, (_, i) => kidney(r1, r2, i / N * TAU + .3, half).reverse())], bev == null ? .5 : bev);
  const hull = (a, b, n) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]), h = Math.atan2(b[1] - a[1], b[0] - a[0]), q = Math.acos(clamp((a[2] - b[2]) / d, -1, 1)), P = []; n = n || 12; for (let i = 0; i <= n; i++) { const t = h + q + (TAU - 2 * q) * i / n; P.push([a[0] + a[2] * Math.cos(t), a[1] + a[2] * Math.sin(t)]); } for (let i = 0; i <= n; i++) { const t = h - q + 2 * q * i / n; P.push([b[0] + b[2] * Math.cos(t), b[1] + b[2] * Math.sin(t)]); } return P; };   // the outline round two circles

  // ---------- the crank pulley. It is the vibration damper too: hub, rubber, heavy ring
  function damper({ M, crank, mat, put, light }) {
    const B = M.belts, R = B.R, X = B.X, iron = mat('damper', 'iron', { color: 0x2f3438, roughness: .46, metalness: .8 }), face = mat('damper', 'face', { color: 0xa9b0b4, roughness: .26 }), hub = mat('damper', 'hub', { color: 0x7d868b, roughness: .36 }), rub = mat('damper', 'rubber', { color: 0x08090a, roughness: .92, metalness: 0 }), bolt = mat('damper', 'bolt', { color: 0xcdb98a, roughness: .3 }), paint = mat('damper', 'paint', { color: 0xf4f1e6, roughness: .6, metalness: 0 });
    const G = {}, add = (k, m, g, x, v, u) => { (G[k] = G[k] || { m, g: new Geo() }).g.add(g, mtx(x || 0, v || 0, u || 0)); }, runs = B.runs, seg = light ? 48 : 96, bore = M.mainR * .62;
    if (B.none) {        // no belt: a turned disc on the end of the crank
      add('hub', hub, spin([[R, -8], [R, 8], [R - 14, 8], [R - 18, 3], [bore + 14, 3], [bore + 10, 10], [bore, 10], [bore, -12], [bore + 10, -12], [bore + 14, -3], [R - 18, -3], [R - 14, -8]], seg), X); add('bolt', bolt, hexG(bore * .8, -22, -12), X); add('bolt', bolt, ring(bore * 1.15, 0, -14, -12, 32, .4), X);
    } else if (B.style === 'vee') {
      const xs = runs.map((r) => r.x), f = Math.min(...xs) - 9;
      runs.forEach((r) => { const q = r.C[0].R; add('iron', iron, spin([...rimP(q, r, light), [q - 13, 8.4], [q - 13, -8.4]], seg), r.x); });
      add('iron', iron, web(R - 12, bore, X - 3.4, X + 3.4, B.windows || 6, .3, bore + 17, R - 18), 0); add('hub', hub, spin([[bore, f + 6], [bore + 7, f + 6], [bore + 9, f + 8], [bore + 13, X - 6], [bore + 13, X + 9], [bore, X + 9]], 48), 0); if (runs.length > 1) add('iron', iron, ring(R - 13, R - 18, f + 8, X, seg, .5), 0);
      if (M.n > 4) { const q = Math.min(86, R + 18), a = X + 8.6, b = X + 14.6; add('face', face, ring(q, q - 13, a, b, seg, 1), 0); add('rub', rub, ring(q - 13, q - 17, a + .6, b - .6, seg, .2), 0); add('hub', hub, ring(q - 17, bore, a + .8, b - .8, seg, .4), 0); add('paint', paint, slab([[q - 11, -1.1], [q - .8, -1.1], [q - .8, 1.1], [q - 11, 1.1]], a - .3, a + .1), 0); }
      add('bolt', bolt, ring(bore * 1.22, 0, f + 2.4, f + 6, 36, .5), 0); add('bolt', bolt, hexG(bore * .8, f - 8, f + 3), 0); add('iron', iron, ring(bore * .3, 0, f - 8.3, f - 7.9, 20, .1), 0);
    } else if (B.style === 'bowl') {        // the belt runs behind the heavy ring; a deep cup reaches back to the crank
      const e = runs[B.sand ? B.sand - 1 : runs.length - 1], f = e.x - e.w / 2 - 3, back = X + runs[0].w / 2 + 3, small = B.sand ? runs[B.sand].C[0].R : 0, Ri = R - 9, rq = Ri - 1, c = small ? small - 11 : rq - 5.5, fr = f - 21, w0 = X + 5, tr = Math.min(30, c * .52), nb = B.bolts;
      runs.forEach((r, i) => { const q = B.sand && i >= B.sand ? small - 9 : Ri; add(q === Ri ? 'iron' : 'hub', q === Ri ? iron : hub, spin([...rimP(r.C[0].R, r, light), [q, r.w / 2 + 2.3], [q, -r.w / 2 - 2.3]], seg), r.x); });
      if (small) { const r = runs[B.sand]; add('hub', hub, spin([[small - 2, r.x + r.w / 2 + 2], [small - 2, fr + 6], [rq - 1, fr + 6], [rq - 1, fr + 9], [small - 9.5, fr + 9], [small - 9.5, r.x - r.w / 2 - 2.2], [small - 8.8, r.x - r.w / 2 - 2.2], [small - 8.8, r.x + r.w / 2 + 2]], seg), 0); }
      add('iron', iron, spin([[R + 13, fr + 2.5], [R + 13, f - 1], [R + 11.5, f + .5], [Ri, f + .5], [Ri, fr + 5], [R - 4, fr + 5], [R - 2, fr], [R + 10.5, fr]], seg), 0); add('face', face, spin([[R - 2.2, fr + 1], [R - 4.4, fr + 5.2], [Ri + .1, fr + 5.2], [Ri + .1, fr + 3], [R - 5.4, fr + 3]], seg), 0);
      add('rub', rub, ring(Ri, rq - 3, fr + 5.6, back - 1, seg, .4), 0);
      add('hub', hub, spin([[small ? small - 9.4 : rq - 3, small ? fr + 8 : fr + 6.2], [small ? small - 9.4 : rq - 3, back - 4], [c - 1.5, back], [c - 9, w0 + 9], [tr + 16, w0 + 5], [bore, w0 + 5], [bore, w0], [tr + 15, w0], [c - 11, w0 + 3.5], [c - 3.5, back - 5], [c, back - 9], [c, small ? fr + 8 : fr + 6.2]], seg), 0); if (small) add('hub', hub, ring(rq - 3, small - 10, back - 8, back - 3, seg, .6), 0);
      heads(G.bolt ? G.bolt.g : (G.bolt = { m: bolt, g: new Geo() }).g, nb, tr, w0, 5.2, 6.4); add('rub', rub, ring(tr - 10, 0, w0 - .4, w0 + 1.2, 32, .2), 0);
      if (B.windows) for (let i = 0; i < B.windows; i++) add('rub', rub, slab(kidney(tr + 13, c - 7, i / B.windows * TAU + .5, .34), w0 + 1.2, w0 + 2.4), 0);
      add('paint', paint, slab([[R + 1, -1.2], [R + 10, -1.2], [R + 10, 1.2], [R + 1, 1.2]], fr - .25, fr + .2), 0);
    } else {        // the grooved ring is the heavy ring; one can look past the spokes of the hub
      const e = runs[runs.length - 1], f = e.x - e.w / 2 - 4.6, back = X + runs[0].w / 2 + 2.3, Ri = R - 12, rq = Ri - 5, N = B.windows || 5, wm = X - 1, b0 = bore + 15;
      runs.forEach((r) => add('iron', iron, spin([...rimP(r.C[0].R, r, light), [r.C[0].R - 6, r.w / 2 + 2.3], [r.C[0].R - 6, -r.w / 2 - 2.3]], seg), r.x));
      add('iron', iron, ring(R - 5, Ri, f + 1.2, back, seg, .4), 0); add('face', face, spin([[R - 1.4, f], [R - 1.4, f + 2.6], [Ri + .2, f + 2.6], [Ri + .2, f + .8], [Ri + 1, f]], seg), 0);
      add('rub', rub, ring(Ri, rq, f + 2.2, back - .8, seg, .3), 0); add('hub', hub, ring(rq, rq - 5.5, f + 1.4, back - .4, seg, .8), 0);
      add('hub', hub, web(rq - 4, bore, wm - 4, wm + 4, N, .36, b0 + 5, rq - 10, 1), 0); add('hub', hub, spin([[b0 + 4, wm - 4], [b0, wm - 9], [b0, f + 9], [b0 - 2, f + 7], [bore, f + 7], [bore, back + 2], [b0, back + 2], [b0 + 3, wm + 4]].reverse(), 48), 0);
      if (!light) for (let i = 0; i < N * 2; i++) { const [u, v] = dir((i + .5) / N * PI + .3, (R - 1.4 + Ri) / 2); add('rub', rub, ring(2.1, 0, f - .12, f + .4, 12, .05), 0, v, u); }        // holes drilled to balance it
      if (B.bolts) heads((G.bolt = { m: bolt, g: new Geo() }).g, B.bolts, (b0 + bore) / 2 + 1.5, f + 7, 4.2, 4.6, .3); add('bolt', bolt, ring(bore + 1.5, 0, f + 2.4, f + 7, 36, .6), 0); add('bolt', bolt, hexG(bore * .84, f - 8, f + 2.4), 0); add('iron', iron, ring(bore * .4, 0, f - 8.3, f - 7.9, 6, .1), 0);
      add('paint', paint, slab([[Ri + 1.5, -1], [R - 1.6, -1], [R - 1.6, 1], [Ri + 1.5, 1]], f - .25, f + .2), 0);
    }
    for (const k in G) put('damper', crank, G[k].g.build(), G[k].m);
  }

  // ---------- the belt itself, with a skin that runs along it
  function skin(r) {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#1c1f22'; x.fillRect(0, 0, 1024, 64); x.fillStyle = '#202427'; for (let i = 0; i < 1024; i += 4) if (i % 8) x.fillRect(i, 0, 1, 32);
    x.fillStyle = '#c3c9cd'; if (r.vee) x.fillRect(80, 13, 70, 6); else { x.font = '600 21px Archivo, Arial, sans-serif'; x.textBaseline = 'middle'; x.fillText(r.ribs + 'PK', 80, 17); x.fillRect(134, 15, 60, 3); x.fillRect(600, 15, 26, 3); }
    x.fillStyle = '#121416'; x.fillRect(0, 32, 1024, 32); for (let i = 0; i < 1024; i += 128) { x.fillStyle = '#1f2327'; x.fillRect(i, 32, 44, 32); }
    const t = new T.CanvasTexture(c); t.wrapS = T.RepeatWrapping; t.encoding = T.sRGBEncoding; t.anisotropy = 4; return t;
  }
  function band(r, light) {
    const w = r.w / 2, S = [], add = (a, b, back) => S.push([a, b, back]);        // the cut through the belt: pieces from a to b, [x, height]
    if (r.vee) { add([5.3, 1], [-5.3, 1], 1); add([-5.3, 1], [-5.3, -.6]); add([-5.3, -.6], [-3.1, -7]); add([-3.1, -7], [3.1, -7]); add([3.1, -7], [5.3, -.6]); add([5.3, -.6], [5.3, 1]); }
    else { const row = (h, q) => { if (light) return add([-w * q, h - q * .9], [w * q, h - q * .9], h > 0); for (let i = 0; i < r.ribs; i++) { const x = (k) => q * (-w + (i + k) * PK); add([x(0), h], [x(.36), h - q * RIB]); add([x(.36), h - q * RIB], [x(.64), h - q * RIB]); add([x(.64), h - q * RIB], [x(1), h]); } };
      if (r.double) row(BACK, -1); else add([w, BACK], [-w, BACK], 1); add([-w, BACK], [-w, 0]); row(0, 1); add([w, 0], [w, BACK]); }
    const N = S.map(([a, b]) => { const dx = b[0] - a[0], dn = b[1] - a[1], l = Math.hypot(dx, dn); return [-dn / l * -1, dx / l * -1]; }), P = r.P, st = [];
    P.seg.forEach((q) => { const n = q.c ? Math.max(2, Math.ceil(q.l / q.c.r / ((light ? 12 : 6) * D))) : 1; for (let i = 0; i < n; i++) { const s = q.s + q.l * i / n, [u, v, h] = at(q, s); st.push([u, v, -Math.sin(h), Math.cos(h), s]); } }); const z = st[0]; st.push([z[0], z[1], z[2], z[3], P.len]);
    const per = P.len / Math.max(1, Math.round(P.len / 210)), pos = [], nor = [], uv = [];
    for (let i = 0; i < st.length - 1; i++) S.forEach(([a, b, back], j) => { const A = st[i], B = st[i + 1], n = N[j], pt = (q, c) => { pos.push(c[0] * U, (q[1] + q[3] * c[1]) * U, (q[0] + q[2] * c[1]) * U); nor.push(n[0], n[1] * q[3], n[1] * q[2]); uv.push(q[4] / per, back ? .52 + .46 * (c[0] / r.w + .5) : .25); }; pt(A, a); pt(B, a); pt(B, b); pt(A, a); pt(B, b); pt(A, b); });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); return { g, per };
  }

  function label(text) {
    const c = document.createElement('canvas'), x = c.getContext('2d'), f = '500 40px Archivo, system-ui, sans-serif'; x.font = f; c.width = Math.ceil(x.measureText(text).width) + 16; c.height = 56; const y = c.getContext('2d'); y.font = f; y.textBaseline = 'middle'; y.shadowColor = 'rgba(0,0,0,.9)'; y.shadowBlur = 8; y.fillStyle = '#eef3f6'; y.fillText(text, 8, 29);
    const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.minFilter = T.LinearFilter; const s = new T.Sprite(new T.SpriteMaterial({ map: t, transparent: true, opacity: 0, depthTest: false, depthWrite: false, sizeAttenuation: false, toneMapped: false })); s.userData.k = c.width / c.height; s.renderOrder = 30; s.visible = false; return s;
  }

  function attach({ M, root, mat, parts, spec, light, width }) {
    const B = M.belts; if (!B || !B.runs.length) return null; const G = new T.Group(), shutG = new T.Group(); root.add(G); G.add(shutG); shutG.visible = false; const turn = [], names = [], bands = [], hw = M.cw + 16;
    const put = (parent, geo, m, x, v, u) => { const q = new T.Mesh(geo.build ? geo.build() : geo, m); q.position.set((x || 0) * U, (v || 0) * U, (u || 0) * U); q.userData.part = 'belt'; parent.add(q); (parts.belt = parts.belt || []).push(q); return q; };
    const mt = (n, o) => mat('belt', n, o), steel = mt('steel', { color: 0xc8ced2, roughness: .24 }), stamp = mt('stamp', { color: 0x30363b, roughness: .4, metalness: .75 }), plastic = mt('plastic', { color: 0x15181a, roughness: .55, metalness: .1 }), alu = mt('alu', { color: 0xb3babe, roughness: .42, metalness: .85, side: T.DoubleSide }), lam = mt('lam', { color: 0x737c82, roughness: .5, metalness: .8 }), copper = mt('copper', { color: 0xd9824a, roughness: .3 }), claw = mt('claw', { color: 0x9aa3a8, roughness: .34 }), dark = mt('dark', { color: 0x0a0c0d, roughness: .7, metalness: .2 }), spring = mt('spring', { color: 0x6f8fb8, roughness: .3 });
    const wheel = (c, x) => { const g = new T.Group(); g.position.set(x * U, c.v * U, c.u * U); G.add(g); turn.push((a) => { g.rotation.x = a * c.turn1 * D; }); return g; }, seg = light ? 40 : 72;
    const pivotP = [], spots = B.runs.flatMap((r) => r.C.map((c) => [c.u, c.v, c.R])), lines = B.runs.map((r) => { const P = []; r.P.seg.forEach((q) => { const n = Math.max(1, Math.round(q.l / 9)); for (let i = 0; i < n; i++) P.push(at(q, q.s + q.l * i / n)); }); return P; });

    /* a roller: dark rim with fins, a bearing in the middle */
    function roller(g, R, w) {
      const a = new Geo(), b = new Geo(), hub = Math.min(19, R * .62), h = w / 2 + 1.6; a.add(ring(R, R - 3, -h, h, seg, .8)); a.add(ring(R - 2, hub, -1.6, 1.6, seg, .2)); a.add(ring(hub + 2.4, hub, -h + 1, h - 1, 32, .4));
      if (!light && R - 3 > hub + 5) for (let i = 0; i < 24; i++) { const t = i / 24 * TAU, q = new T.BoxGeometry((2 * h - 4) * U, 1.5 * U, (R - hub - 4) * U); q.translate(0, 0, (R + hub) / 2 * U); a.add(q, mtx(0, 0, 0, t)); }
      b.add(ring(hub, hub - 4, -h + 1.6, h - 1.6, 32, .4)); b.add(ring(hub - 5.5, 0, -h - 1.4, h - 1.6, 28, .8)); put(g, a, plastic); put(g, b, steel);
    }
    /* the arm of the tensioner turns on a drum with a coiled spring inside; it looks for the free spot next to its roller */
    function pivot(c, R0) {
      let best = null; for (let k = 0; k < 72; k++) for (const d of [c.R + R0 + 4, c.R + R0 + 12, c.R + R0 + 22]) { const [a, b] = dir(k * 5 * D, d), u = c.u + a, v = c.v + b; let q = 1e9; spots.forEach(([x, y, r]) => { if (x !== c.u || y !== c.v) q = Math.min(q, Math.hypot(u - x, v - y) - r); }); lines.forEach((L) => L.forEach((p) => { q = Math.min(q, Math.hypot(u - p[0], v - p[1]) - 5); })); pivotP.forEach((p) => { q = Math.min(q, Math.hypot(u - p[0], v - p[1]) - 30); }); q = Math.min(q, R0 + 9) - (d - c.R - R0) * .12; if (!best || q > best[0]) best = [q, u, v]; } pivotP.push([best[1], best[2]]); return { u: best[1], v: best[2], free: best[0] };
    }
    function tensioner(c, r, x) {
      const hyd = spec.belts.tension === 'hydraulic', R0 = hyd ? 15 : 27, p = pivot(c, R0), h = r.w / 2, a = new Geo(), x1 = x + h + 3, x2 = Math.min(B.x0 - 58, x1 + 9), deep = Math.min(B.x0 - 55, x + 17); a.add(slab(hull([p.u, p.v, R0], [c.u, c.v, 15]), x1, Math.max(x2, x1 + 5), [], 1.4));
      const n = p.free < R0 ? Math.max(13, p.free - 1) : R0; if (hyd) { const [u, v] = [p.u + (c.u - p.u) * .55, p.v + (c.v - p.v) * .55], q = Math.abs(p.u) + 1e-6, e = [p.u + Math.sign(p.u) * Math.min(50, q), p.v + 62]; put(G, strut([u, v], e, x1 - 7), alu); put(G, strut([mix(u, e[0], .02), mix(v, e[1], .02)], [mix(u, e[0], .55), mix(v, e[1], .55)], x1 - 7, 5), steel); put(G, coil([u, v], [mix(u, e[0], .52), mix(v, e[1], .52)], x1 - 7, 12), spring); }
      else { const s = new Geo(), y0 = x - h * .6, y1 = Math.max(deep, x1 + 6); a.add(alongX(tube(n, n - 3.4, y0 + 3, y1, 48, .6, { from: .5, span: TAU - 1.5 }).build()), mtx(0, p.v, p.u)); a.add(ring(n, n * .34, y0, y0 + 3.4, 48, .8), mtx(0, p.v, p.u)); s.add(ring(n * .3, 0, y0 - 3, y0 + 2, 6, .6), mtx(0, p.v, p.u)); const P = []; for (let i = 0; i <= 150; i++) { const t = i / 150 * TAU * 3.6; P.push(new T.Vector3(mix(y0 + 6, y1 - 2, i / 150) * U, (p.v + Math.sin(t) * (n - 6)) * U, (p.u + Math.cos(t) * (n - 6)) * U)); } if (!light) put(G, new T.TubeGeometry(new T.CatmullRomCurve3(P), 170, 1.9 * U, 7), spring); put(G, s, steel); }
      put(G, a, alu);
    }
    function strut(a, b, x, r) { const A = new T.Vector3(x * U, a[1] * U, a[0] * U), C = new T.Vector3(x * U, b[1] * U, b[0] * U), d = C.clone().sub(A), l = d.length(), g = new Geo(), q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()), m = (k) => new T.Matrix4().compose(A.clone().lerp(C, k), q, new T.Vector3(1, 1, 1)); if (r) g.add(new T.CylinderGeometry(r * U, r * U, l, 20), m(.5)); else { g.add(new T.CylinderGeometry(15 * U, 15 * U, l * .5, 28), m(.74)); g.add(new T.CylinderGeometry(16.5 * U, 16.5 * U, l * .06, 28), m(.5)); g.add(hexG(8, x - 9, x + 9, 24).translate(-x * U, 0, 0), new T.Matrix4().makeTranslation(C.x, C.y, C.z)); } return g; }
    function coil(a, b, x, r) { const A = new T.Vector3(x * U, a[1] * U, a[0] * U), C = new T.Vector3(x * U, b[1] * U, b[0] * U), d = C.clone().sub(A), n = d.clone().normalize(), e = new T.Vector3(1, 0, 0), f = n.clone().cross(e), P = []; for (let i = 0; i <= 110; i++) { const t = i / 110 * TAU * 6; P.push(A.clone().addScaledVector(d, i / 110).addScaledVector(e, Math.cos(t) * r * U).addScaledVector(f, Math.sin(t) * r * U)); } return new T.TubeGeometry(new T.CatmullRomCurve3(P), 150, 1.7 * U, 6); }

    // ---------- pulleys: a grooved rim, then what holds it
    const rim = (g, c, r) => { const R = c.R, wall = r.vee ? 12.5 : 5; if (c.smooth) g.add(ring(R, R - 4, -r.w / 2 - 2, r.w / 2 + 2, seg, .8)); else g.add(spin([...rimP(R, r, light), [R - wall, r.w / 2 + 2.3], [R - wall, -r.w / 2 - 2.3]], seg)); return R - wall + 1; };
    function dish(g, c, r, N, bolts) { const a = new Geo(), b = new Geo(), q = rim(a, c, r), hub = Math.min(20, q * .5); if (N && q - hub > 16) a.add(web(q, 6, -2.2, 1.4, N, .34, hub + 5, q - 5, .4)); else a.add(spin([[q, 1.4], [hub + 6, 5], [6, 5], [6, 1.6], [hub + 4, 1.6], [q, -2]], seg)); heads(b, bolts, hub * .72, N && q - hub > 16 ? -2.2 : 1.6, 3.6, 3.6); b.add(ring(6.5, 0, -4, 8, 24, .8)); put(g, a, stamp); put(g, b, steel); }
    const make = {
      water: (g, c, r) => dish(g, c, r, 0, 4), fric: () => {},
      steer: (g, c, r, x) => { dish(g, c, r, 3, 3); steering(c, x + r.w / 2 + 4); },
      alt: (g, c, r, x) => { const a = new Geo(), b = new Geo(), q = rim(a, c, r), f = -r.w / 2; a.add(ring(q + 1, 8, f + 3, r.w / 2 + 1, 40, .6)); b.add(ring(11, 8, f - 1, f + 4, 32, .5)); b.add(hexG(10, f - 5, f)); b.add(ring(5, 0, f - 8, f - 4, 20, .6)); put(g, a, stamp); put(g, b, steel); (r.vee && spec.belts.dynamo ? dynamo : alternator)(c, x + r.w / 2 + 4); },
      ac: (g, c, r, x) => { const a = new Geo(), b = new Geo(), q = rim(a, c, r), f = -r.w / 2 - 1; a.add(web(q, 8, f + 6, f + 9, 0, 0, 0, 0, .4)); b.add(ring(q * .86, 9, f + 1, f + 4.4, seg, .9)); b.add(ring(q * .4, 0, f - 1.6, f + 1.6, 40, .8)); for (let i = 0; i < 3; i++) { const [u, v] = dir(i / 3 * TAU, q * .28), [u2, v2] = dir(i / 3 * TAU + 1.05, q * .66); b.add(slab(hull([u, v, 5], [u2, v2, 5], 8), f - .8, f + .8)); b.add(ring(2.8, 0, f - 2.4, f, 14, .4), mtx(0, v2, u2)); } b.add(hexG(6, f - 6, f - 1)); put(g, a, stamp); put(g, b, steel); compressor(c, x + r.w / 2 + 4); },
    };
    const open = (c, half) => { const a = -Math.atan2(c.v * .4 + 90, c.u * .7); return { from: a + half, span: TAU - 2 * half, at: a, half }; };          // the cut faces up and away from the engine
    const box = (g, x0, x1, r0, r1, w0, w1) => { const P = [[x0, r0, w0 / 2], [x0, r1, w0 / 2], [x0, r1, -w0 / 2], [x0, r0, -w0 / 2], [x1, r0, w1 / 2], [x1, r1, w1 / 2], [x1, r1, -w1 / 2], [x1, r0, -w1 / 2]]; return (t) => { const s = Math.sin(t), c = Math.cos(t), Q = P.map(([x, r, w]) => [x, r * s + w * c, r * c - w * s]), F = [[0, 1, 2, 3], [7, 6, 5, 4], [1, 5, 6, 2], [4, 0, 3, 7], [4, 5, 1, 0], [3, 2, 6, 7]]; const mid = Q.reduce((m, p) => [m[0] + p[0] / 8, m[1] + p[1] / 8, m[2] + p[2] / 8], [0, 0, 0]); F.forEach((f) => { let [a, b, e, h] = f.map((i) => Q[i]); const n = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(new T.Vector3(e[0] - a[0], e[1] - a[1], e[2] - a[2])).normalize(); if ((a[0] - mid[0]) * n.x + (a[1] - mid[1]) * n.y + (a[2] - mid[2]) * n.z < 0) { [b, h] = [h, b]; n.negate(); } const m = [n.x, n.y, n.z]; g.quad(a, b, e, h, m, m, m, m); }); }; };
    const lugs = (g, c, R, x0, x1) => { const s = Math.atan2(-c.v * .3, -Math.sign(c.u || 1) * 60); [-.75, .75].forEach((q) => { const [u, v] = dir(s + q, R + 11); g.add(slab(hull([u, v, 9], [u * .8, v * .8, 14], 8), x0, x1, [ringP(4.4, 14, u, v).reverse()], .8)); }); };

    function alternator(c, x) {
      const R = 66, O = open(c, .95), g = new T.Group(); g.position.set(x * U, c.v * U, c.u * U); G.add(g); const s = new Geo(), l = new Geo(), k = new Geo(), n = light ? 8 : 12;
      s.add(web(R, 13, 2, 8, n, TAU / n * .3, 25, R - 9, .8)); s.add(ring(22, 9, -1, 9, 36, 1)); const sh = (a, b, r0, r1, o) => alongX(tube(r0, r1, a, b, seg, 1, o).build()); s.add(sh(7, 42, R, R - 4.5, O)); s.add(sh(82, 112, R, R - 4.5, O)); l.add(sh(41, 83, R + 1.5, R - 14, O)); s.add(web(R, 13, 108, 113, n, TAU / n * .3, 25, R - 9, .8)); lugs(s, c, R, 14, 34); lugs(s, c, R, 86, 104);
      k.add(ring(R - 18, 12, 113, 130, 48, 3)); put(g, s, alu); put(g, l, lam); put(g, k, plastic); if (light) return;
      const cu = new Geo(), N = 36; for (const [a, b] of [[27, 41], [83, 96]]) cu.add(alongX(tube(R - 7, R - 18, a, b, 72, 3.2, { from: O.from, span: O.span }).build())); for (let i = 0; i < N; i++) { const t = O.from + O.span * (i + .5) / N; [[41, -1], [83, 1]].forEach(([xx, q]) => { const h = new T.TorusGeometry(4.4 * U, 2.3 * U, 6, 8, PI); h.rotateZ(q > 0 ? -PI / 2 : PI / 2); cu.add(h, new T.Matrix4().makeRotationX(t).multiply(new T.Matrix4().makeTranslation((xx + q * 12) * U, 0, (R - 12) * U)).multiply(new T.Matrix4().makeRotationX(PI / 2 * .55))); }); } put(g, cu, copper);
      const ro = new T.Group(); g.add(ro); turn.push((a) => { ro.rotation.x = a * c.turn1 * D; }); const p = new Geo(), Ri = R - 15.4; for (let i = 0; i < 6; i++) { box(p, 42, 81, Ri - 9, Ri, 27, 11)(i / 6 * TAU); box(p, 83, 44, Ri - 9, Ri, 27, 11)((i + .5) / 6 * TAU); box(p, 40, 47, 16, Ri - 1, 29, 29)(i / 6 * TAU); box(p, 78, 85, 16, Ri - 1, 29, 29)((i + .5) / 6 * TAU); }
      put(ro, p, claw); const w = new Geo(); w.add(ring(Ri - 11, 14, 48, 77, 48, 2)); put(ro, w, copper); const sf = new Geo(); sf.add(ring(8, 0, -6, 124, 24, .8)); for (let i = 0; i < 11; i++) { box(sf, 28, 39, Ri - 14, Ri - 1, 2, 2)(i / 11 * TAU); box(sf, 86, 97, Ri - 14, Ri - 1, 2, 2)(i / 11 * TAU); } sf.add(ring(Ri - 2, 9, 39, 40.4, 48, .2)); sf.add(ring(Ri - 2, 9, 84.6, 86, 48, .2)); put(ro, sf, steel);
      const cl = new Geo(), q = { from: O.at - O.half, span: 2 * O.half }; cl.add(sh(7, 42, R, R - 4.5, q)); cl.add(sh(82, 112, R, R - 4.5, q)); const cm = new Geo(); cm.add(sh(41, 83, R + 1.5, R - 14, q)); [[cl, alu], [cm, lam]].forEach(([o, m]) => { const h = put(shutG, o, m, x, c.v, c.u); h.userData.lid = 1; });
      names.push([c, 'alt']);
    }
    function dynamo(c, x) { const g = new T.Group(); g.position.set(x * U, c.v * U, c.u * U); G.add(g); const s = new Geo(), k = new Geo(), R = 48; s.add(web(R + 1, 9, 0, 9, 6, .3, 20, R - 9, .8)); s.add(web(R + 1, 9, 172, 181, 6, .3, 20, R - 9, .8)); lugs(s, c, R, 0, 9); lugs(s, c, R, 172, 181); k.add(ring(R, R - 5, 9, 172, seg, .5)); k.add(ring(R + 1.4, R - 1, 146, 166, seg, .4)); put(g, s, alu); put(g, k, stamp); names.push([c, 'dynamo']); }
    function compressor(c, x) {
      const R = clamp(c.R + 2, 48, 58), O = open(c, .9), g = new T.Group(); g.position.set(x * U, c.v * U, c.u * U); G.add(g); const s = new Geo(), sh = (o) => alongX(tube(R, R - 5, 24, 126, seg, .8, o).build());
      s.add(spin([[R - 16, 0], [R - 4, 9], [R, 12], [R, 25], [12, 25], [12, 0]], seg)); s.add(sh(O)); s.add(ring(R, 8, 92, 98, seg, .4, light ? {} : { from: O.from, span: O.span })); s.add(ring(R + 1.5, 0, 126, 152, seg, 2.4)); lugs(s, c, R, 16, 34); lugs(s, c, R, 112, 130);
      const [pu, pv] = dir(-O.at + .25, R - 14); [-1, 1].forEach((q) => s.add(ring(9, 5, 0, 20, 24, 1), mtx(150, pv + q * 12, pu))); put(g, s, alu); const b = new Geo(); for (let i = 0; i < 6; i++) { const [u, v] = dir(i / 6 * TAU + .3, R - 6); b.add(hexG(3.4, 152, 156), mtx(0, v, u)); } put(g, b, steel); names.push([c, 'ac']); if (light) return;
      const ro = new T.Group(); g.add(ro); const f = new Geo(), tilt = 17 * D; f.add(ring(8, 0, 0, 92, 24, .8)); f.add(ring(R - 12, 8, -4, 4, 56, 1.4), new T.Matrix4().makeTranslation(60 * U, 0, 0).multiply(new T.Matrix4().makeRotationZ(tilt))); f.add(ring(18, 8, 28, 44, 32, 1)); put(ro, f, claw);
      const rp = R - 19, P = []; for (let i = 0; i < 7; i++) { const t = i / 7 * TAU, q = new Geo(); q.add(ring(9.6, 0, 14, 44, 28, 1)); q.add(ring(9.9, 8.6, 34, 36, 28, .2)); box(q, -8, 16, 3, 9, 12, 12)(0); box(q, -8, -5.4, -6, 9, 12, 12)(0); const m = put(g, q, steel, 60, Math.sin(t) * rp, Math.cos(t) * rp); m.rotation.x = -t; P.push([m, t]); }
      turn.push((a) => { const w = a * c.turn1 * D; ro.rotation.x = w; P.forEach(([m, t]) => { m.position.x = (60 - Math.tan(tilt) * rp * Math.sin(t + w)) * U; }); }); const cl = put(shutG, sh({ from: O.at - O.half, span: 2 * O.half }), alu, x, c.v, c.u); cl.userData.lid = 1;
    }
    function steering(c, x) { const s = new Geo(), b = new Geo(), sd = Math.sign(c.u || 1); s.add(ring(30, 8, 0, 14, 48, 2), mtx(0)); s.add(slab(hull([0, 4, 38], [0, -6, 36], 16), 12, 50, [], 2)); s.add(slab(hull([0, 4, 33], [0, -6, 31], 16), 50, 66, [], 3)); s.add(ring(9, 5, 0, 26, 24, 1), new T.Matrix4().makeTranslation(34 * U, 34 * U, sd * 6 * U).multiply(new T.Matrix4().makeRotationZ(PI / 2))); s.add(ring(7, 4, 0, 24, 24, 1), new T.Matrix4().makeTranslation(48 * U, 6 * U, sd * 28 * U).multiply(new T.Matrix4().makeRotationY(-sd * PI / 2))); for (let i = 0; i < 4; i++) { const [u, v] = dir(i / 4 * TAU + .78, 25); b.add(hexG(3.6, 66, 70), mtx(0, v, u)); } lugs(s, c, 34, 14, 32); put(G, s, alu, x, c.v, c.u); put(G, b, steel, x, c.v, c.u); names.push([c, 'steer']); }

    // ---------- cast arms that carry the units on the block
    const deck = M.deck * (M.v ? Math.cos(M.beta / 2 * D) : 1), anchor = (u, v) => [clamp(u, -hw + 10, hw - 10), clamp(v, -M.cw * .8, deck * .8)];
    function arm(c, x, r0) { const [u, v] = anchor(c.u, c.v), d = Math.hypot(u - c.u, v - c.v); if (d < 6) return; if (light || d < 40) { put(G, slab(hull([c.u, c.v, r0 * .6], [u, v, r0 * .7], 10), x, x + 10, [], 1.4), alu); return; } const h = Math.atan2(v - c.v, u - c.u), n = [-Math.sin(h), Math.cos(h)], w = (q, k, e) => [q[0] + n[0] * k, q[1] + n[1] * k, e], A = [c.u, c.v], E = [u, v], g = new Geo(), q0 = r0 * .95, q1 = r0 + 6; [-1, 1].forEach((s) => { g.add(slab(hull(w(A, s * q0, 7.5), w(E, s * q1, 9.5), 10), x, x + 14, [], 1.6)); g.add(ring(5.4, 0, -3.4, 0, 6, .4), mtx(x, v + n[1] * s * q1, u + n[0] * s * q1)); }); const at2 = (t, s) => w([mix(c.u, u, t), mix(c.v, v, t)], s * mix(q0, q1, t), 3); g.add(slab([w(A, q0, 0), w(E, q1, 0), w(E, -q1, 0), w(A, -q0, 0)].map((p) => [p[0], p[1]]), x + 6, x + 9, [], 0)); const N = Math.max(1, Math.round(d / 75)); for (let i = 0; i < N; i++) { g.add(slab(hull(at2(i / N, i % 2 ? 1 : -1), at2((i + 1) / N, i % 2 ? -1 : 1), 6), x + 1, x + 12, [], .5)); } put(G, g, alu); }

    // ---------- all wheels, then the belts
    B.runs.forEach((r, i) => {
      r.C.forEach((c, j) => {
        if (!j) return; const g = wheel(c, r.x), h = r.w / 2;
        if (c.kind === 'tens' || c.kind === 'roller') { roller(g, c.R, r.w); const e = Math.max(r.x + h + 6, B.x0 - 50); put(G, ring(8, 0, r.x + h, e, 24, .6), steel, 0, c.v, c.u); if (c.kind === 'tens') tensioner(c, r, r.x); else arm(c, B.x0 - 56, 13); names.push([c, c.kind]); return; }
        make[c.kind](g, c, r, r.x); if (c.kind === 'water') names.push([c, 'water']); else arm(c, r.x + h + 26, c.kind === 'steer' ? 26 : 30);
        if (r.vee && c.kind === 'alt' && !M.v) { const t = Math.atan2(c.v, c.u) + .9, [a, b] = dir(t, 96); put(G, slab(hull([c.u + a * .62, c.v + b * .62, 9], [c.u * .25 + a * .2, c.v + b * .75, 9], 8), r.x + 12, r.x + 17, [], .5), stamp); }        // the slotted strap: swing the alternator out and the belt is tight
      });
      const q = band(r, light), t = skin(r), m = mt('band' + i, { color: 0xffffff, metalness: 0, roughness: .62, map: t, emissive: i ? 0x2f7fe0 : 0xe0662a, emissiveIntensity: 0, side: T.DoubleSide }); put(G, q.g, m, r.x); bands.push(m); turn.push((a) => { t.offset.x = -mod(a * D * r.C[0].r / q.per, 1); });
    });
    if (B.friction) { const f = B.friction, c = { u: f.u, v: f.v, R: f.r, turn1: -(B.runs[0].C[0].r + BACK) / f.r }, r = B.runs[0], w = { u: B.water.u, v: B.water.v, R: B.water.r, turn1: B.water.turn, smooth: true }; roller(wheel(c, B.X), f.r, r.w); dish(wheel(w, B.X), w, r, 0, 4); names.push([c, 'fric'], [w, 'water']); }
    names.push([B.runs[0].C[0], 'crank']);

    // ---------- names, shown while the belt drive is lit; and the place of the camera
    const all = lines.flat(), us = all.map((p) => p[0]), vs = all.map((p) => p[1]), u0 = Math.min(...us), u1 = Math.max(...us), v0 = Math.min(...vs), v1 = Math.max(...vs), cu = (u0 + u1) / 2, cv = (v0 + v1) / 2, tags = [], tagsAt = [];
    if (!light) names.forEach(([c, k]) => { const s = label(NAME[k]); const a0 = k === 'crank' ? -PI * .75 : Math.atan2(c.v - cv, (c.u - cu) || .01), mm = ((v1 - v0) + 210) / 700, full = spots.map((s) => s.slice()).concat(names.filter((n) => n[1] === 'alt').map(([q]) => [q.u, q.v, 68])), own = k === 'alt' ? 70 : c.R, tw = (NAME[k].length * 7.4 + 12) * mm, th = 20 * mm; let a = a0, r = own + 10, least = 1e9; for (let j = 0; j < 32; j++) for (const q of [own + 10, own + 26, own + 48]) { const b = a0 + (j % 2 ? 1 : -1) * Math.ceil(j / 2) * PI / 16, [x, y] = dir(b, q), cx = Math.abs(Math.cos(b)) < .4 ? .5 : Math.cos(b) > 0 ? 0 : 1, l = c.u + x - tw * cx, m = c.v + y - th * (.5 - .5 * Math.sin(b)); let p = j * 1.6 + (q - own - 10) * .8; full.concat(tagsAt.slice(0, tags.length)).forEach((o) => { if (o.length === 3) { const g = Math.hypot(o[0] - clamp(o[0], l, l + tw), o[1] - clamp(o[1], m, m + th)); if (g < o[2] + 3) p += 60 + (o[2] + 3 - g) * 2; } else if (l < o[2] + 4 && l + tw > o[0] - 4 && m < o[3] + 4 && m + th > o[1] - 4) p += 400; }); if (p < least) { least = p; a = b; r = q; tagsAt[tags.length] = [l, m, l + tw, m + th]; } } const [u, v] = dir(a, r); s.position.set((B.front - 12) * U, (c.v + v) * U, (c.u + u) * U); s.center.set(Math.abs(Math.cos(a)) < .4 ? .5 : Math.cos(a) > 0 ? 0 : 1, .5 - .5 * Math.sin(a)); G.add(s); tags.push(s); });
    let K = 0; const cam = { t: [B.X + 10, cv, cu], az: -72, el: 8, w: (u1 - u0) + (width && width < 640 ? 440 : 330), h: (v1 - v0) + 210 }; let A = 0, was = null;
    const api = { cam, group: () => G, pose(a) { if (was === null) was = a; A += mod(a - was + 1440, 2880) - 1440; was = a; turn.forEach((f) => f(A)); }, show(b) { G.visible = b; },
      tint(k, { focus, view, dim, h, w }) { const on = focus === 'belt' ? 1 : 0; shutG.visible = view === 'outside'; K += (on - K) * k; bands.forEach((m) => { m.emissiveIntensity = K * .55; }); const y = (w && w < 640 ? 12 : 15) / Math.max(200, h || 700) * .39 * 1.4; tags.forEach((s) => { s.material.opacity = Math.max(0, K * 1.4 - .4) * dim; s.visible = s.material.opacity > .02; s.scale.set(y * s.userData.k, y, 1); }); } };
    api.pose(0); return api;
  }
  window.Belt3D = { plan, damper, attach };
})();
