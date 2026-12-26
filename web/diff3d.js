/* Diff3D: running rear differentials (mm), built from the blocks in drive3d.js. The propshaft comes from the left along X, the
   axle lies along Z, +Z is the left wheel. Kit.diff can be put into any scene; kinds.diff is the scene of the differential page. */
(function () {
  const { T, PI, TAU, D, U, clamp, mix, part, at, Geo, turned, tube, sheet, teeth, disc, wheel, bevel, mesh, flange } = window.Drive3D.kit;
  const HALF = PI / 2;

  /* the tooth counts that give a published ratio, when nobody has printed them */
  function pick(f) { let b = null; for (let p = 9; p <= 17; p++) for (let c = 37; c <= 50; c++) { const e = Math.abs(c / p / f - 1) + Math.abs(c - 43) * 1e-5; if (!b || e < b.e) b = { e, t: [c, p] }; } return b.t; }

  // ---------- shapes that only a differential needs
  /* round off the shading where faces meet at a blunt angle, so curved teeth do not show their facets */
  function soft(g, lim) {
    const at3 = new Map(), c = Math.cos((lim || 34) * D), P = g.p, N = g.n, M = N.slice(); for (let i = 0; i < P.length; i += 3) { const k = Math.round(P[i] * 2e4) + ',' + Math.round(P[i + 1] * 2e4) + ',' + Math.round(P[i + 2] * 2e4); (at3.get(k) || at3.set(k, []).get(k)).push(i); }
    at3.forEach((L) => L.forEach((i) => { let x = 0, y = 0, z = 0; L.forEach((j) => { if (N[i] * N[j] + N[i + 1] * N[j + 1] + N[i + 2] * N[j + 2] > c) { x += N[j]; y += N[j + 1]; z += N[j + 2]; } }); const l = Math.hypot(x, y, z) || 1; M[i] = x / l; M[i + 1] = y / l; M[i + 2] = z / l; })); g.n = M; return g;
  }
  /* a ring whose face carries V grooves; the cross pins sit in them and push the ring aside */
  function rampRing(g, x1, ri, ro, edge) {
    const N = 192, P = []; for (let i = 0; i <= N; i++) { const a = i / N * TAU; P.push([edge(a), a]); }
    for (let i = 0; i < N; i++) {
      const [x, a] = P[i], [y, b] = P[i + 1], n = (q, s) => [0, s * Math.cos(q), s * Math.sin(q)], l = Math.hypot(y - x, (b - a) * ro), t = (a + b) / 2, f = [-(b - a) * ro / l, -Math.sin(t) * (y - x) / l, Math.cos(t) * (y - x) / l]; if (x1 < x) { f[0] = -f[0]; f[1] = -f[1]; f[2] = -f[2]; }
      g.quad(at(x, ro, a), at(x1, ro, a), at(x1, ro, b), at(y, ro, b), n(a, 1), n(a, 1), n(b, 1), n(b, 1)); g.quad(at(x, ri, a), at(x1, ri, a), at(x1, ri, b), at(y, ri, b), n(a, -1), n(a, -1), n(b, -1), n(b, -1));
      g.quad(at(x, ri, a), at(x, ro, a), at(y, ro, b), at(y, ri, b), f); g.quad(at(x1, ri, a), at(x1, ro, a), at(x1, ro, b), at(x1, ri, b), [Math.sign(x1 - x), 0, 0]);
    }
    return g;
  }
  const bolts = (g, x, r, n, s, h, a0) => { for (let i = 0; i < n; i++) { const a = (a0 || 0) + i / n * TAU, c = new T.CylinderGeometry(s * U, s * U, h * U, 6); c.rotateZ(PI / 2); c.translate(x * U, Math.cos(a) * r * U, Math.sin(a) * r * U); g.add(c); } return g; };
  const pin = (g, a, r0, r1, q) => { const c = new T.CylinderGeometry(q * U, q * U, (r1 - r0) * U, 28); c.translate(0, (r0 + r1) / 2 * U, 0); c.rotateX(a); g.add(c); return g; };

  /* the housing: only light is added, so the page behind it stays as it is */
  const glass = (K, ...a) => { const m = K.house(...a); m.material.fragmentShader = m.material.fragmentShader.replace('vec4(c*f*k,1.)', 'vec4(c,f*k)'); return m; };
  /* a housing drawn with soft curves between its stations */
  function shell(K, st, parent, lines, k0) {
    const m = Math.max(...st.map((s) => s.c.length)), P = st.map((s) => ({ x: s.x, c: Array.from({ length: m }, (_, i) => s.c[Math.min(i, s.c.length - 1)]) })), out = [], idx = [], n = P.length, slope = (f, i) => { const a = i > 0 ? (f(P[i]) - f(P[i - 1])) / (P[i].x - P[i - 1].x) : null, b = i < n - 1 ? (f(P[i + 1]) - f(P[i])) / (P[i + 1].x - P[i].x) : null; return a == null ? b : b == null ? a : a * b <= 0 ? 0 : 2 * a * b / (a + b); };
    for (let i = 0; i < n - 1; i++) { idx.push(out.length); const h = P[i + 1].x - P[i].x, N = Math.abs(h) < 9 ? 3 : 8; for (let q = 0; q < N; q++) { const u = q / N, g = (f) => { const a = f(P[i]), b = f(P[i + 1]), ma = slope(f, i) * h, mb = slope(f, i + 1) * h, u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * a + (u3 - 2 * u2 + u) * ma + (3 * u2 - 2 * u3) * b + (u3 - u2) * mb; }; out.push({ x: P[i].x + h * u, c: P[i].c.map((_, c) => [0, 1, 2].map((v) => g((s) => s.c[c][v]))) }); } }
    idx.push(out.length); out.push(P[n - 1]); return glass(K, out, parent, (lines || P.map((_, i) => i)).map((i) => idx[i]), k0);
  }

  // ---------- the differential itself
  /* spec: {type, final, teeth:[crown, pinion]}. o: {parent, x, y, z, side: 1|-1 (which side the reader looks from), cutCrown, axle: half width to the wheel} */
  function diff(K, spec, o) {
    o = o || {}; const type = spec.type || 'open', [nc, np] = spec.teeth || pick(spec.final || 3.15), side = o.side || -1, pre = o.pre || '';
    const G = new T.Group(); G.position.set((o.x || 0) * U, (o.y || 0) * U, (o.z || 0) * U); (o.parent || K.root).add(G);
    const ax = new T.Group(), pg = new T.Group(); ax.rotation.y = -HALF; pg.rotation.y = PI; G.add(ax, pg);   // axle frame: x = left wheel, z = front; pinion frame: x = towards the engine

    // cutting planes: one wedge round the axle, one round the pinion shaft. They stand still in the world.
    const wedge = (a0, a1) => [new T.Plane(new T.Vector3(0, Math.sin(a0), -Math.cos(a0)), 0), new T.Plane(new T.Vector3(0, -Math.sin(a1), Math.cos(a1)), 0)];
    const L1 = o.back ? wedge(-104 * D, 38 * D) : wedge(-38 * D, 104 * D), L2 = side < 0 ? wedge(-8 * D, 112 * D) : wedge(-112 * D, 8 * D), W1 = L1.map((p) => p.clone()), W2 = L2.map((p) => p.clone());
    const place = () => { G.updateWorldMatrix(true, true); L1.forEach((p, i) => W1[i].copy(p).applyMatrix4(ax.matrixWorld)); L2.forEach((p, i) => W2[i].copy(p).applyMatrix4(pg.matrixWorld)); };
    const mat = (p, look, key) => K.mat(pre + p, look, key || ''), cut = (p, look, key) => { const m = K.mat(pre + p, look, key || 'D_', true); m.clippingPlanes = W1; return m; }, cutP = (look) => { const m = K.mat(pre + 'case', look, 'DP_', true); m.clippingPlanes = W2; return m; };

    // ---- pinion and crown wheel on one cone point
    const dp = Math.atan(np / nc), dc = HALF - dp, Rc = 105, Re = Rc / Math.sin(dc), b = 30, SP = .62, spin = [];
    const pn = K.node('dpn', pg); const pt = soft(bevel(np, dp, Re, b, { spiral: SP })), [pi, po] = pt.root; K.put(pn, pt, mat('pinion', 'gear', 'Dp'));
    const X1 = Math.ceil(po[0]) + 5, B1 = X1 + 18, B2 = B1 + 62, XF = B2 + 44; const ps = new Geo();
    turned(ps, [[pi[0] - 2.5, 0], [pi[0] - 2.5, pi[1] - 5], [pi[0], pi[1]], [po[0], po[1]], [X1 - 1, po[1] - 1], [X1, 25], [X1, 23], [B1 + 14, 23], [B1 + 14, 20], [B2 - 13, 20], [B2 - 13, 17], [XF + 6, 17], [XF + 6, 0]], 60); K.put(pn, ps, mat('pinion', 'steel', 'Dp'));
    { const s = new Geo(); sheet(s, [[B1 + 14, 21.5], [B1 + 24, 21.5], [B1 + 31, 26], [B1 + 38, 21.5], [B2 - 13, 21.5]], 2.2, 48); K.put(pn, s, mat('pinion', 'brass', '')); const f = new Geo(); flange(f, XF, 46); K.put(pn, f, mat('pinion', 'steel', 'Dp')); const nt = new Geo(); bolts(nt, XF + 10, 0, 1, 19, 9); K.put(pn, nt, mat('pinion', 'dark', '')); }
    /* taper roller bearing; wide = -1: the wide end points to -x */
    const taper = (inner, still, x, ri, ro, w, wide, m, key, cage) => {
      const s = -wide, e = (q) => x + s * q, mid = (ri + ro) / 2, t = (ro - ri) * .15, g = new Geo(); turned(g, [[e(-w / 2), ri], [e(-w / 2), mid - t * .1], [e(-w / 2 + 3), mid - t * .1], [e(-w / 2 + 3), mid - t * 1.0], [e(w / 2 - 3), ri + (ro - ri) * .2], [e(w / 2 - 3), ri + (ro - ri) * .27], [e(w / 2), ri + (ro - ri) * .27], [e(w / 2), ri]], 56); K.put(inner, g, mat('case', 'steel', ''));
      const c = new Geo(); turned(c, [[e(-w / 2 + 3), ro], [e(-w / 2 + 3), ro - 2.5], [e(w / 2), ro - (ro - ri) * .32], [e(w / 2), ro]], 64); K.put(still, c, m);
      const rn = K.node('drl' + spin.length, still), r = new Geo(), n = Math.round(PI * (ri + ro) / 2 / ((ro - ri) * .42)), L = w - 8, a1 = mid + (ro - ri) * .08, a2 = mid - (ro - ri) * .06, q = Math.atan2(a1 - a2, L); for (let i = 0; i < n; i++) { const c0 = new T.CylinderGeometry((ro - ri) * .185 * U, (ro - ri) * .15 * U, L * U, 16); c0.rotateZ(s * (HALF - 0)); c0.rotateZ(-s * q); c0.translate(x * U, (a1 + a2) / 2 * U, 0); c0.rotateX(i / n * TAU); r.add(c0); } K.put(rn, r, mat('case', 'alu', '')); spin.push([rn, cage]);
    };
    taper(pn, pg, B1, 23, 52, 27, -1, cutP('steel'), '', 'p'); taper(pn, pg, B2, 17, 42, 23, 1, cutP('steel'), '', 'p');

    // ---- the cage: crown wheel, outer drum, end walls and necks
    const cage = K.node('dcg', ax), ct = soft(bevel(nc, dc, Re, b, { spiral: -SP })), [ci, co] = ct.root, xb = Math.max(co[0] + 14, 52), CR = o.cutCrown ? cut : mat;
    K.put(cage, ct, CR('crown', 'gear', 'Dp')); { const g = new Geo(); turned(g, [ci, co, [co[0] + 1.5, Rc + 2], [xb - 2, Rc + 2], [xb, Rc], [xb, 70], [ci[0] + 5, 70], [ci[0], 73]], 110); K.put(cage, g, CR('crown', 'gear', 'Dp')); }
    const RO = 66, RI = 58, wide = type === 'plates' ? [-64, 64] : type === 'viscous' ? [-90, 40] : type === 'variable-m' ? [-96, 40] : [-40, 40], w0 = wide[0] - 10, w1 = Math.max(wide[1] + 10, xb + 12), xf = xb + .2;
    const n0 = w0 - 27, n1 = w1 + 27, act = type === 'active-m', dpc = type === 'dpc', long = act || dpc ? 16 : 0;
    { const g = new Geo(); turned(g, [[n0 - long, 21], [n0 - long, 31], [w0 - 3, 31], [w0 - 3, 42], [w0, RO - 3], [w0 + 3, RO], [xf, RO], [xf, 97], [xf + 2, 99], [xf + 10, 99], [xf + 12, 97], [xf + 12, RO + 6], [w1, RO - 6], [w1 + 3, 42], [w1 + 3, 31], [n1 + (dpc ? long : 0), 31], [n1 + (dpc ? long : 0), 21], [wide[1], 21], [wide[1], RI], [wide[0], RI], [wide[0], 21]], 100); K.put(cage, g, cut('cage', 'cast', 'Dg')); const q = new Geo(); bolts(q, xf + 15, 85, 10, 7.4, 7); K.put(cage, q, CR('cage', 'steel', '')); }
    taper(cage, ax, w1 + 16, 31, 60, 24, 1, cut('case', 'steel', 'D_b'), '', 'c'); taper(cage, ax, w0 - 16, 31, 60, 24, -1, cut('case', 'steel', 'D_b'), '', 'c');

    // ---- inside: small gears on a cross, one large gear for each wheel
    const zs = 16, zp = 10, ds = Math.atan(zs / zp), Rs = 41, Rq = Rs / Math.sin(ds), bb = 17, four = type === 'plates', pins = four ? [0, 1, 2, 3] : [0, 2], small = [];
    { const g = new Geo(); pins.forEach((k) => pin(g, k * HALF, 0, four ? 57 : RO - 1, 7.6)); if (four) tube(g, -8, 8, 0, 12, 1); K.put(cage, g, mat('bevels', 'steel', 'Dc')); }
    const sg = bevel(zp, HALF - ds, Rq, bb), [si, so] = sg.root; turned(sg, [[si[0] - .5, 8], [si[0], si[1]], [so[0], so[1]], [so[0] + 1.5, so[1] - 1], [so[0] + 4, so[1] - 6], [so[0] + 5, so[1] - 10], [so[0] + 5, 8]], 40); const sgb = sg.build();
    pins.forEach((k) => { const h = new T.Group(); h.rotation.set(k * HALF, 0, HALF); cage.g.add(h); const n = K.node('dsm' + k, h); const c = sgb.clone(); K.put(n, c, mat('bevels', 'lay', 'Dc')); small.push([n, k * HALF]); });
    const big = bevel(zs, ds, Rq, bb), [bi, bo] = big.root; const hub = (s) => { const e = s < 0 ? -wide[0] : wide[1]; return Math.max(38, e - 2); };
    const out = [1, -1].map((s) => {
      const n = K.node(s > 0 ? 'dL' : 'dR', ax), f = new T.Group(), key = s > 0 ? 'DL' : 'DR'; if (s < 0) f.rotation.y = PI; n.g.add(f); n.f = f; const g = new Geo(); teethAdd(g, big); turned(g, [[bi[0] - .5, 14], bi, bo, [bo[0] + 1.5, bo[1]], [36, bo[1] - 3], [36, 28], [hub(s), 28], [hub(s), 14]], 60); K.put(f, g, mat('bevels', 'gear', key)); return n;
    });
    function teethAdd(g, src) { g.p.push(...src.p); g.n.push(...src.n); }
    const [nL, nR] = out;

    // ---- flanges on the outside; with o.axle also joints, shafts and wheel hubs
    const EL = n1 + (dpc ? 116 : 34), ER = -n0 + (act ? 128 : dpc ? 116 : 34), ends = [EL, ER], half = o.axle || 0, hubs = [];
    out.forEach((n, i) => { const e = ends[i], key = i ? 'DR' : 'DL', g = new Geo(); turned(g, [[12, 0], [12, 14], [e - 4, 14], [e - 4, 0]], 40); if (dpc || (act && i)) turned(g, [[hub(i ? -1 : 1) - 2, 14], [hub(i ? -1 : 1) - 2, 17.5], [e - 26, 17.5], [e - 26, 14]], 40); K.put(n.f, g, mat('shafts', 'steel', key)); if (o.through && !i) return; const f = new Geo(); flange(f, e, 45); K.put(n.f, f, mat('shafts', 'steel', key));
      if (!o.plain) { const q = new Geo(); if (!half) { // the joint housing that bolts to the flange, with a stub of the shaft
          turned(q, [[e + 6, 10], [e + 6, 45], [e + 12, 46], [e + 32, 46], [e + 36, 43], [e + 36, 38], [e + 14, 38], [e + 14, 10]], 60); for (let k = 0; k < 6; k++) { const a = (k + .5) / 6 * TAU, s = new T.SphereGeometry(8.4 * U, 18, 12); s.translate((e + 25) * U, Math.cos(a) * 30.5 * U, Math.sin(a) * 30.5 * U); q.add(s); } turned(q, [[e + 16, 13], [e + 16, 26], [e + 34, 26], [e + 34, 13]], 36); K.put(n.f, q, mat('shafts', 'steel', key)); const st = new Geo(); turned(st, [[e + 14, 0], [e + 14, 13.5], [e + 92, 13.5], [e + 93, 12.5], [e + 93, 0]], 36); K.put(n.f, st, mat('shafts', 'lay', key)); }
        else { joint(q, e + 6, 1); turned(q, [[e + 26, 0], [e + 26, 13.5], [half - 74 - 20, 13.5], [half - 74 - 20, 0]], 36); const hb = o.steer ? new Geo() : q; joint(hb, half - 74, -1); turned(hb, [[half - (o.steer ? 76 : 52), 0], [half - (o.steer ? 76 : 52), 16], [half, 16], [half, 0]], 36); turned(hb, [[half - 14, 16], [half - 14, 30], [half - 5, 34], [half - 5, 72], [half + 4, 72], [half + 4, 34], [half + 16, 34], [half + 16, 16]], 56); bolts(hb, half + 9, 60, 5, 8.5, 14); if (o.steer) K.put(hub2(i ? -1 : 1), hb, mat('shafts', 'steel', key)); K.put(n.f, q, mat('shafts', 'steel', key)); const bt = new Geo(); [[e + 40, 1], [half - 108, -1]].forEach(([x, s]) => { const P = []; for (let k = 0; k <= 10; k++) P.push([x + s * k * 5, (k % 2 ? 31 : 38) - k * 1.7]); sheet(bt, P, 1.6, 40); }); K.put(n.f, bt, mat('shafts', 'rubber', '')); } }
    });
    /* a hub that can steer: it hangs on the outer joint, so the shaft drives it at an angle */
    function hub2(s) { const pv = new T.Group(), h = new T.Group(), f = new T.Group(), x = s * (half - 94) * U; pv.position.x = x; h.position.x = -x; ax.add(pv); pv.add(h); const n = K.node(s > 0 ? 'dHL' : 'dHR', h); if (s < 0) f.rotation.y = PI; n.g.add(f); hubs.push({ pivot: pv, host: h, node: n, x: s * (half - 94) }); return f; }
    function joint(q, x, s) { turned(q, [[x, 10], [x, 44], [x + s * 4, 46], [x + s * 32, 46], [x + s * 35, 43], [x + s * 35, 36], [x + s * 8, 36], [x + s * 8, 10]], 56); }

    // ---- what holds the two wheels together
    const packs = [], extra = []; let lock = 0, fluid = null, ramp = null;
    const fluidMat = () => { const m = new T.MeshStandardMaterial({ color: 0xffa62b, emissive: 0xff7a10, emissiveIntensity: .12, roughness: .12, metalness: 0, transparent: true, opacity: .42, side: T.DoubleSide, depthWrite: false, clippingPlanes: W1, clipIntersection: true }); return m; };
    /* plates between x0 and x1 (axle frame); every second one turns with the cage. pull = where the plates are pressed to */
    const plates = (hostO, hostI, x0, x1, r0, r1, n, tk, holes, slack, key) => {
      const P = [], one = (ri, ro, look) => { const g = new Geo(); if (holes) disc(g, 0, tk, ri, ro, 14, 3.4, (ri + ro) / 2 + 2); else tube(g, -tk / 2, tk / 2, ri, ro, .25, 72); return g; }, dir = Math.sign(x1 - x0), L = Math.abs(x1 - x0), wO = one(r0 + 4, r1, 'steel').build(), wI = one(r0, r1 - 4, 'lining').build();
      for (let i = 0; i < n * 2; i++) { const inn = i % 2 === 1; P.push(K.put(inn ? hostI : hostO, (inn ? wI : wO).clone(), cut('plates', inn ? (holes ? 'copper' : 'lining') : 'steel', key || 'Dk'))); }
      const h = { P, set(p) { const open = L / P.length, shut = holes ? open : Math.min(open, tk + slack), s = mix(open, shut, p); P.forEach((q, i) => { q.position.x = (x0 + dir * (L - s * P.length + (i + .5) * s)) * U; }); return dir * (L - s * P.length); } }; packs.push(h); return h;
    };
    const splines = (host, x0, x1, r, n, key, look, p) => { const g = new Geo(); teeth(g, n || 36, r, Math.abs(x1 - x0), { bore: 26, x: (x0 + x1) / 2 }); K.put(host, g, mat(p || 'bevels', look || 'gear', key)); };
    if (type === 'plates') {
      const ring = [1, -1].map((s) => { const g = new Geo(), edge = (a) => { let d = 9; for (let k = 0; k < 4; k++) { let q = Math.abs(((a - k * HALF) % TAU + TAU) % TAU); q = Math.min(q, TAU - q); d = Math.min(d, q * 52); } return s * Math.max(2, 11.2 - d * 1.0); }; rampRing(g, s * 37, 47.5, 57, edge); turned(g, [[s * 33, 30], [s * 33, 47.6], [s * 37, 47.6], [s * 37, 30]], 72); return K.put(cage, g, cut('plates', 'alu', 'Dr')); });
      plates(cage, nL, 63, 40, 29, 57, 4, 2.1, 0, .12); plates(cage, nR, -63, -40, 29, 57, 4, 2.1, 0, .12); splines(nL.f, 39, 62, 29, 32, 'DL'); splines(nR.f, 39, 62, 29, 32, 'DR');
      extra.push((p) => { ring[0].position.x = p * 1.5 * U; ring[1].position.x = -p * 1.5 * U; });
    } else if (type === 'viscous') {
      plates(cage, nR, -86, -44, 30, 57, 8, 1.1, 1, 0); splines(nR.f, 43, 87, 29, 32, 'DR'); const g = new Geo(); turned(g, [[-87, 29.5], [-87, 57.6], [-43, 57.6], [-43, 29.5]], 72); fluid = new T.Mesh(g.build(), fluidMat()); fluid.frustumCulled = false; fluid.renderOrder = 6; cage.g.add(fluid); const s = new Geo(); [-41.5, -88.5].forEach((x) => tube(s, x - 1.4, x + 1.4, 28.5, 58, .2, 72)); K.put(cage, s, cut('plates', 'dark', 'D_'));
    } else if (type === 'variable-m') {
      plates(cage, nR, -40, -62, 30, 57, 4, 2.1, 0, .1); splines(nR.f, 39, 94, 29, 32, 'DR');
      const pis = new Geo(); turned(pis, [[-70, 32], [-70, 56], [-67, 57.4], [-64.6, 57.4], [-64.6, 50], [-63.6, 49], [-63.6, 38], [-64.6, 37], [-64.6, 32]], 72); const pq = K.put(cage, pis, cut('pump', 'alu', 'Dk'));
      const h = new Geo(); turned(h, [[-93, 31], [-93, 57.4], [-73, 57.4], [-73, 52], [-75.5, 50], [-75.5, 33], [-73, 31.5], [-73, 30.6], [-78, 30.6], [-78, 52.6], [-88, 52.6], [-88, 31]], 72); K.put(cage, h, cut('pump', 'blue', 'D_'));
      const v = new Geo(); disc(v, -83, 5, 28.5, 51.5, 8, 5.2, 41); K.put(nR, v, cut('pump', 'steel', 'Dk')); const g = new Geo(); turned(g, [[-87.8, 31], [-87.8, 52.4], [-78.2, 52.4], [-78.2, 31]], 72); fluid = new T.Mesh(g.build(), fluidMat()); fluid.frustumCulled = false; fluid.renderOrder = 6; cage.g.add(fluid); const g2 = new Geo(); turned(g2, [[-75.2, 33.5], [-75.2, 56], [-70.2, 56], [-70.2, 33.5]], 72); const f2 = new T.Mesh(g2.build(), fluid.material); f2.frustumCulled = false; f2.renderOrder = 6; cage.g.add(f2); extra.push((p) => { pq.position.x = p * 4.4 * U; f2.scale.x = 1; f2.position.x = p * 2 * U; });
    }
    /* an electric motor that turns a ball ramp: the ring rides up its balls and presses the plates. x = where the ring stands, s = side it pushes from */
    const rampUnit = (host, x, tag, a0) => {
      const kd = 'Dm' + tag, zr = 72, rr = 70, R = K.node('drm' + tag, host), g = new Geo(); teeth(g, zr, rr, 9, { bore: 60, x: x + 5 }); turned(g, [[x, 40], [x, 60.2], [x + 9.5, 60.2], [x + 9.5, 40]], 72); const rq = K.put(R, g, cut('motor', 'steel', kd)); const st = new Geo(); turned(st, [[x + 17, 38], [x + 17, 64], [x + 26, 64], [x + 26, 38]], 72); K.put(host, st, cut('motor', 'cast', 'D_')); const bn = K.node('drb' + tag, host), bg = new Geo(); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, s = new T.SphereGeometry(5.6 * U, 20, 14); s.translate((x + 13.2) * U, Math.cos(a) * 51 * U, Math.sin(a) * 51 * U); bg.add(s); } tube(bg, x + 12.4, x + 14, 49.6, 52.4, .3, 60); K.put(bn, bg, mat('motor', 'brass', ''));
      const th = new Geo(); turned(th, [[x - 7, 34], [x - 7, 57], [x - 3.4, 57], [x - 3.4, 34]], 72); const tq = K.put(host, th, cut('motor', 'alu', kd)); const nb = new Geo(); for (let i = 0; i < 26; i++) { const a = i / 26 * TAU, c = new T.CylinderGeometry(1.7 * U, 1.7 * U, 12 * U, 8); c.translate((x - 1.7) * U, 48 * U, 0); c.rotateX(a); nb.add(c); } tube(nb, x - 2.4, x - 1, 41.6, 43, .3, 60); tube(nb, x - 2.4, x - 1, 53, 54.4, .3, 60); const nq = K.put(host, nb, mat('motor', 'alu', ''));
      const zi = 26, ri = rr * zi / zr, zm = 12, rm = rr * zm / zr, ii = K.node('dri' + tag, host, Math.cos(a0) * (rr + ri), Math.sin(a0) * (rr + ri)), a1 = a0 + .62, my = Math.cos(a0) * (rr + ri) + Math.cos(a1) * (ri + rm), mz = Math.sin(a0) * (rr + ri) + Math.sin(a1) * (ri + rm), mo = K.node('dmo' + tag, host, my, mz);
      K.put(ii, wheel(zi, ri, 9, 6, {}), mat('motor', 'gear', kd), x + 5); const ax1 = new Geo(); tube(ax1, x - 6, x + 26, 0, 6); K.put(ii, ax1, mat('motor', 'steel', '')); K.put(mo, wheel(zm, rm, 11, 4, {}), mat('motor', 'brass', kd), x + 5); const ms = new Geo(); tube(ms, x - 60, x + 14, 0, 4.4); K.put(mo, ms, mat('motor', 'steel', ''));
      const H = new T.Group(); H.position.set(0, my * U, mz * U); (host.g || host).add(H); const b0 = x - 8, mg = new Geo(); turned(mg, [[b0, 6], [b0, 24], [b0 - 4, 28], [b0 - 58, 28], [b0 - 66, 24], [b0 - 66, 12], [b0 - 72, 11], [b0 - 72, 0.01], [b0 - 70, .01], [b0 - 70, 6]], 48); K.put(H, mg, mat('motor', 'dark', '')); const fin = new Geo(); for (let i = 0; i < 7; i++) tube(fin, b0 - 12 - i * 7, b0 - 9.4 - i * 7, 27, 31, .4, 48); K.put(H, fin, mat('motor', 'cast', '')); const con = new T.BoxGeometry(22 * U, 16 * U, 18 * U); con.translate((b0 - 50) * U, 34 * U, 0); K.put(H, con, mat('motor', 'rubber', ''));
      if (!o.bare) glass(K, [{ x: x - 6, c: [[0, 0, 74], [Math.cos(a0) * (rr + ri), Math.sin(a0) * (rr + ri), ri + 5], [my, mz, rm + 7]] }, { x: x + 28, c: [[0, 0, 74], [Math.cos(a0) * (rr + ri), Math.sin(a0) * (rr + ri), ri + 5], [my, mz, rm + 7]] }], host.g || host, [0, 1], .2);
      return (p) => { const a = p * 1.05; R.turn(a); bn.turn(a / 2); const q = -p * 4.2 * U; rq.position.x = q; tq.position.x = q; nq.position.x = q; const aI = mesh(a, zr, a0, zi); ii.turn(aI); mo.turn(mesh(aI, zi, a1, zm)); return p * 4.2; };
    };
    const flip = () => { const g = new T.Group(); g.rotation.y = PI; ax.add(g); return g; };   // a group whose +x points to the right wheel
    if (act) {
      const x0 = n0 - 16, dr = new Geo(); sheet(dr, [[x0 + 4, 27], [x0 - 3, 30], [x0 - 5, 36], [x0 - 5, 56], [x0 - 9, 59.6], [x0 - 48, 59.6]], 3.4, 90); K.put(cage, dr, cut('cage', 'cast', 'Dg'));
      const hb = new Geo(); teeth(hb, 34, 33, 34, { bore: 17, x: x0 - 28 }); K.put(nR, hb, mat('plates', 'gear', 'DR')); plates(cage, nR, x0 - 9, x0 - 45, 34, 57.5, 5, 2.4, 0, .1); const F = flip(), ru = rampUnit(F, -x0 + 53.5, '', -.43); ramp = ru; extra.push((p) => ru(p));
    }
    const units = [];
    if (dpc) {
      const A = 28, Pa = 17, B = 27, Pb = 18, k = A / Pa * Pb / B, cd = 45 * 1.0, mo = cd * 2 / (A + Pa);
      [1, -1].forEach((s, i) => {
        const host = s > 0 ? ax : flip(), x0 = s > 0 ? n1 + 16 : -n0 + 16, sa = K.node('dsa' + i, host), sb = K.node('dsb' + i, host), cr = K.node('dcr' + i, host);
        const g = new Geo(); teeth(g, A, mo * A / 2, 13, { bore: 19, x: x0 + 9 }); turned(g, [[x0 - 14, 21], [x0 - 14, 26], [x0 + 3, 26], [x0 + 3, 21]], 40); K.put(sa, g, mat('sets', 'gear', 'Dc')); const g2 = new Geo(); teeth(g2, B, mo * B / 2, 13, { bore: 15, x: x0 + 26 }); K.put(sb, g2, mat('sets', 'gear', s > 0 ? 'DL' : 'DR'));
        const pl = [0, 1, 2].map((q) => { const a = q / 3 * TAU + .5, y = Math.cos(a) * cd, z = Math.sin(a) * cd, na = K.node('dpa' + i + q, cr, y, z), nb = K.node('dpb' + i + q, cr, y, z), h = new Geo(), h2 = new Geo(); teeth(h, Pa, mo * Pa / 2, 12, { bore: 7, x: x0 + 9 }); K.put(na, h, mat('sets', 'brass', 'Du' + i)); teeth(h2, Pb, mo * Pb / 2, 12, { bore: 7, x: x0 + 26 }); tube(h2, x0 + 14, x0 + 21, 7, 13); K.put(nb, h2, mat('sets', 'brass', 'Du' + i)); return [na, nb, a]; });
        const cg = new Geo(); pl.forEach(([, , a]) => { const c = new T.CylinderGeometry(6 * U, 6 * U, 42 * U, 20); c.rotateZ(HALF); c.translate((x0 + 17) * U, Math.cos(a) * cd * U, Math.sin(a) * cd * U); cg.add(c); }); K.put(cr, cg, mat('sets', 'steel', 'Du' + i)); const cp = new Geo(); turned(cp, [[x0 - 3, 30], [x0 - 3, 67], [x0 + 37, 67], [x0 + 37, 33], [x0 + 33.6, 33], [x0 + 33.6, 63.4], [x0 + .4, 63.4], [x0 + .4, 30]], 90); K.put(cr, cp, cut('sets', 'cast', 'Du' + i)); const sp = new Geo(); teeth(sp, 60, 68, 24, { bore: 66, x: x0 + 14 }); K.put(cr, sp, cut('sets', 'cast', 'Du' + i));
        const bk = plates(host, cr, x0 + 1, x0 + 27, 69, 90, 4, 2.2, 0, .1, 'Dk' + i), dr = new Geo(); turned(dr, [[x0 - 6, 72], [x0 - 6, 93], [x0 + 31, 93], [x0 + 31, 90.4], [x0 - 2.6, 90.4], [x0 - 2.6, 72]], 90); K.put(host, dr, cut('case', 'dark', 'D_')); packs.pop(); const rg = new Geo(); turned(rg, [[x0 + 28.5, 71], [x0 + 28.5, 89], [x0 + 33, 89], [x0 + 40, 60], [x0 + 45, 58], [x0 + 45, 52], [x0 + 38, 52], [x0 + 30, 71]], 80); const rq = K.put(host, rg, cut('motor', 'alu', 'Dm' + i)); const ru = rampUnit(host, x0 + 53, '' + i, s > 0 ? -.95 : .95);
        units.push({ s, k, set(p) { bk.set(p); rq.position.x = -p * 4 * U; ru(p); }, pose(ac, ao) { const c = (k * ac - ao) / (k - 1); sa.turn(s * ac); sb.turn(s * ao); cr.turn(s * c); pl.forEach(([na, nb, a]) => { na.turn(mesh(s * (ac - c), A, a, Pa)); nb.turn(mesh(s * (ao - c), B, a, Pb)); }); }, carrier: (wc, wo) => (k * wc - wo) / (k - 1), p: 0 });
      });
    }

    // ---- the housing: a glass body, two necks for the axle, cooling fins, and the oil the crown wheel dips into
    const zl = w1 + 22, zr = w0 - 22; if (!o.bare) {
      const zb = Math.max(-36, w0 + 34); shell(K, [{ x: -XF + 24, c: [[0, 0, 34]] }, { x: -XF + 34, c: [[0, 0, 50]] }, { x: -B2 + 4, c: [[0, 0, 55]] }, { x: -B1 + 8, c: [[0, 4, 64], [0, 0, 64]] }, { x: -88, c: [[0, xb - 22, 88], [0, zb, 72]] }, { x: -44, c: [[0, xb - 10, 110], [0, zb, 86]] }, { x: 20, c: [[0, xb - 8, 116], [0, zb, 92]] }, { x: 84, c: [[0, xb - 9, 110], [0, zb, 88]] }, { x: 116, c: [[0, xb - 16, 92], [0, zb + 6, 74]] }, { x: 126, c: [[0, xb - 26, 72], [0, zb + 12, 56]] }], G, [1, 3, 6, 8]);
      const big2 = dpc || act; [[1, w1 - 2, zl + 8, dpc ? EL - 34 : 0], [-1, w0 + 2, zr - 8, big2 ? -(ER - 34) : 0]].forEach(([s, a, b0, e]) => { shell(K, e ? [{ x: a, c: [[0, 0, 74]] }, { x: b0 - s * 6, c: [[0, 0, 75]] }, { x: b0 + s * 6, c: [[0, 0, dpc ? 99 : 80]] }, { x: e - s * 8, c: [[0, 0, dpc ? 99 : 80]] }, { x: e, c: [[0, 0, 84]] }, { x: e + s * 6, c: [[0, 0, 44]] }] : [{ x: a, c: [[0, 0, 78]] }, { x: b0, c: [[0, 0, 68]] }, { x: b0 + s * 5, c: [[0, 0, 40]] }], ax); });
      for (let i = 0; i < 7; i++) { const z = mix(zb - 34, xb + 34, i / 6); glass(K, [{ x: 118, c: [[62, z, 1.6], [-72, z, 1.6]] }, { x: 142, c: [[46, z, 1.2], [-60, z, 1.2]] }], G, [1], .22); }
    }
    let oil = null; if (!o.bare) { const y = -66, sh = new T.Shape(), a0 = Math.max(-36, w0 + 34) - 55, a1 = xb + 82, am = (a0 + a1) / 2, e = (a1 - a0) / 2; for (let i = 0; i <= 60; i++) { const u = i / 60 * TAU, q = (v) => Math.sign(v) * Math.pow(Math.abs(v), .62), X = 18 + 84 * q(Math.cos(u)), Z = am + (X < 0 ? 4 * (X / 60) : 0) + (e - (X < 0 ? 10 * (X / 66) ** 2 : 0)) * q(Math.sin(u)); if (i) sh.lineTo(X * U, Z * U); else sh.moveTo(X * U, Z * U); } const g = new T.ShapeGeometry(sh, 24); g.rotateX(HALF); g.translate(0, y * U, 0); oil = new T.Mesh(g, new T.MeshStandardMaterial({ color: 0xc98524, roughness: .06, metalness: .25, transparent: true, opacity: .3, side: T.DoubleSide, depthWrite: false })); oil.renderOrder = 7; G.add(oil); }

    // ---- movement
    const api = {
      G, ax, nL, nR, hubs, cage, type, teeth: [nc, np], ratio: nc / np, k: units[0] ? units[0].k : 0, flangeX: -XF - 6, half: { left: EL, right: ER }, wheelZ: half || Math.max(EL, ER) + 93, radius: Rc, oil, fluid, place,
      box: { x0: -XF - 14, x1: 142, z0: -(ER + 93), z1: EL + 93, y0: -118, y1: 118 },
      /* aP = propshaft, aL and aR = wheels (only their difference counts: the cage turns at the mean) */
      pose(aP, aL, aR) {
        const d = (aL - aR) / 2, ac = mesh(-aP, np, -HALF, nc, HALF); pn.turn(-aP); cage.turn(ac); nL.turn(ac + d); nR.turn(ac - d); if (hubs.length) { hubs[0].node.turn(ac + d); hubs[1].node.turn(ac - d); } small.forEach(([n, th]) => n.turn(mesh(d, zs, th, zp, PI)));
        spin.forEach(([n, w]) => n.turn(w === 'p' ? -aP * .42 : ac * .43)); units.forEach((u) => u.pose(ac, u.s > 0 ? ac + d : ac - d));
      },
      /* p = how hard the lock holds; for dpc a pair [left, right] */
      lock(p) { if (Array.isArray(p)) { units.forEach((u, i) => u.set(p[i])); lock = Math.max(...p); return; } if (Math.abs(p - lock) < 1e-4 && api.done) return; api.done = 1; lock = p; packs.forEach((q) => q.set(p)); extra.forEach((f) => f(p)); if (fluid) fluid.material.emissiveIntensity = .12 + p * .75; },
      /* v = how much power flows, tL + tR = 1, grip = how hard the lock works */
      light(v, tL, tR, grip, sides) { const k = K.glow; tL = tL == null ? .5 : tL; tR = tR == null ? .5 : tR; k.Dp = v; k.Dc = v * .62; k.Dg = v * .24; k.DL = clamp(v * tL * 2, 0, 1); k.DR = clamp(v * tR * 2, 0, 1); k.Dk = k.Dr = k.Dm = (grip == null ? lock : grip) * Math.min(1, v * 1.2); (sides || [0, 0]).forEach((q, i) => { k['Du' + i] = k['Dk' + i] = k['Dm' + i] = q * v; }); },
      units, fast: (wP) => np * Math.abs(wP) / 60
    };
    place(); api.lock(0); units.forEach((u) => u.set(0)); api.pose(0, 0, 0); return api;
  }

  // ---------- the three things a differential has to cope with
  const SAY = {
    straight: 'Straight on: both wheels turn at the same speed. The small gears stand still and push both sides.',
    corner: 'In a bend: the outer wheel turns faster. The small gears roll and make up the difference.',
    ice: { open: 'One wheel on ice: it spins, the other wheel stands still.', plates: 'One wheel on ice: the plates carry part of the force to the wheel with grip.', viscous: 'One wheel on ice: the thick oil drags the other wheel along.', 'variable-m': 'One wheel on ice: the pump builds pressure and presses the plates.', 'active-m': 'One wheel on ice: the motor presses the plates and both wheels turn together.', dpc: 'One wheel on ice: the unit on the other side takes hold and turns the wheel with grip.' },
    dpcCorner: 'In a bend: the unit on the outer side takes hold and sends more force to the outer wheel.'
  };
  /* ice: how far the spin comes down (e), who gets the force, how much of it moves the car */
  const ICE = { open: [1, .5, .1, 0], plates: [.5, .625, .7, 1], viscous: [.16, .8, .9, .85], 'variable-m': [.05, .9, 1, 1], 'active-m': [0, .92, 1, 1], dpc: [.02, .9, .95, 1] };

  const kit = window.Drive3D.kit; kit.diff = diff; kit.pickTeeth = pick;
  /* speeds and shares of force; w = speed of the propshaft when something else drives it */
  const brain = (B, type) => {
    const S = { mode: 'straight', wP: 0, wC: 0, wL: 0, wR: 0, iced: type === 'dpc' ? 'L' : 'R', outer: 'R', lock: 0, tL: .5, tR: .5, pull: 1, say: SAY.straight }, ice = ICE[type], dpc = type === 'dpc'; let aP = 0, d = 0, e = 0, t = 9, v = 0, two = [0, 0];
    const go = (a, b, k) => a + (b - a) * k;
    const step = (dt, target, slow, w) => {
      t += dt; const q = (s) => 1 - Math.exp(-dt / s); let E = 0, L = 0, tl = .5, pl = 1, U2 = [0, 0];
      if (S.mode === 'straight') { L = type === 'plates' ? .8 : 0; }
      else if (S.mode === 'corner') { E = dpc ? .082 : .15; if (type === 'plates') { L = .8; tl = .625; } else if (type === 'viscous') { L = .18; tl = .54; } else if (type === 'variable-m') { L = .15; tl = .54; } else if (dpc) { U2 = [0, 1]; tl = .26; L = 1; } }
      else { const k = part(t, 1.3, 2.6); E = go(1, ice[0], k); L = ice[3] * (type === 'plates' ? .8 + .2 * k : part(t, .9, 2.0)); tl = go(.5, ice[1], k); pl = go(.16, ice[2], k); if (dpc) { E = -E; tl = 1 - tl; U2 = [0, part(t, .9, 2.0)]; } }
      e = go(e, E, q(S.mode === 'ice' ? .28 : .4)); S.lock = go(S.lock, L, q(.18)); S.tL = go(S.tL, tl, q(.3)); S.tR = 1 - S.tL; S.pull = go(S.pull, pl, q(.3)); two = two.map((x, i) => go(x, U2[i], q(.18)));
      S.wP = w == null ? go(S.wP, target, q(.7)) : w; S.wC = S.wP / B.ratio; S.wL = S.wC * (1 - e); S.wR = S.wC * (1 + e); const f = 6 * D * dt / slow; aP += S.wP * f; d -= S.wC * e * f; v = go(v, target ? 1 : 0, q(.25));
      if (dpc) { B.lock(two); S.unit = two.slice(); } else B.lock(clamp(S.lock, 0, 1)); B.pose(aP, d, -d); B.light(v * (.3 + .7 * S.pull), S.tL, S.tR, S.lock, two);
    };
    return { S, step, mode(m) { if (m === S.mode) return; S.mode = m; t = 0; S.say = m === 'ice' ? SAY.ice[type] : m === 'corner' && dpc ? SAY.dpcCorner : SAY[m]; } };
  };
  kit.diffBrain = brain;
  window.Drive3D.kinds.diff = (K, spec) => {
    const type = spec.type || 'open', B = diff(K, spec, { side: -1 }), bx = B.box, dpc = type === 'dpc', { S, step, mode } = brain(B, type);
    const parts = { pinion: ['pinion'], crown: ['crown', 'pinion'], cage: ['cage'], bevels: ['bevels'], plates: ['plates'], shafts: ['shafts'], case: ['case'], pump: ['pump', 'plates'], motor: ['motor'], sets: ['sets'] };
    const zc = (bx.z0 + bx.z1) / 2, W = bx.z1 - bx.z0, xc = (bx.x0 + bx.x1) / 2; const foc = {}, cam = { pinion: { t: [-120, 0, 0], az: -150, el: 16, w: 300, h: 210 }, crown: { t: [-20, 0, 20], az: -158, el: 14, w: 330, h: 260 }, cage: { t: [0, 0, zc * .5], az: -140, el: 22, w: 320, h: 240 }, bevels: { t: [0, 0, 0], az: -142, el: 30, w: 210, h: 150, near: 80 }, plates: { t: [0, 0, type === 'plates' ? 0 : -60], az: -136, el: 28, w: 230, h: 170, near: 80 }, shafts: { t: [0, 0, zc], az: -128, el: 16, w: W * .9, h: 240 }, case: { t: [xc, 0, zc], az: -142, el: 18, w: 520, h: 330 }, pump: { t: [0, 0, -72], az: -134, el: 28, w: 190, h: 140, near: 80 }, motor: { t: [0, 20, dpc ? zc : bx.z0 + 150], az: -120, el: 24, w: dpc ? W * .8 : 280, h: 250 }, sets: { t: [0, 0, zc], az: -118, el: 26, w: W * .8, h: 240 } };
    const has = { plates: type !== 'open', pump: type === 'variable-m', motor: type === 'active-m' || dpc, sets: dpc }; for (const k in cam) if (has[k] !== false) foc[k] = { parts: parts[k], cam: cam[k] };
    return {
      B, step, fast: () => B.fast(S.wP), select() { }, snap() { }, mode, state: () => S,
      after(dt, focus, view) { const on = !focus || focus === 'case', k = 1 - Math.exp(-dt * 4); if (B.oil) B.oil.material.opacity += ((on && view !== 'one' ? .3 : .05) - B.oil.material.opacity) * k; if (B.fluid) { const m = B.fluid.material, a = !focus || focus === 'pump' || focus === 'plates' ? .42 : .05; m.opacity += (a - m.opacity) * k; } },
      views: { all: { t: [xc + 26, 0, zc], az: -140, el: 21, w: Math.max(470, W * .86), h: dpc || type === 'active-m' ? 330 : 292 }, front: { t: [xc, 0, zc], az: -90, el: 10, w: W * 1.02, h: 300 }, side: { t: [xc, 0, 0], az: -180, el: 5, w: 480, h: 290 }, one: { t: [0, 0, type === 'open' ? 0 : dpc ? -(B.half.right - 90) : type === 'active-m' ? -120 : type === 'plates' ? 0 : -45], az: -138, el: 30, w: 230, h: 170, near: 80 } }, focus: foc
    };
  };
})();
