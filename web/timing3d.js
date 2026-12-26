/* Timing3D: what ties the camshafts to the crank. Chains with real links, wheels whose teeth fit them, guide rails and a cut-open tensioner; toothed belts with a roller; gears.
   All in mm in the plane u = z (across the engine), v = y (up). Seen this way a crank that turns forward runs clockwise. Needs THREE and Make3D (piston3d.js). */
(function () {
  const T = window.THREE, U = 0.01, D = Math.PI / 180, PI = Math.PI, TAU = PI * 2; const { Geo, turned, tube, alongX, mtx, clamp, smooth, mix } = window.Make3D;
  const mod = (a, m) => ((a % m) + m) % m, even = (x) => 2 * Math.round(x / 2);
  /* What the engine must know before it builds its cams: which way each one turns. `from` = the cam that has the chain when a pair of gears turns the other one, `back` = that other one, which turns the other way */
  function plan(M, spec) {
    const S = Object.assign({}, spec.timing), was = M.timing_drive || '', ohv = M.cams === 'ohv', two = M.cams === 'dohc' || (!M.cams && M.four); S.kind = S.kind || (/belt/.test(was) ? 'belt' : /gear/.test(was) ? 'gear' : 'chain'); S.rows = S.rows || (/double/.test(was) ? 2 : 1); S.links = S.links || (/tooth-roller/.test(was) ? 'sleeve' : 'roller');
    S.path = S.path || (ohv ? 'both' : M.v ? (two ? 'vee-each' : 'vee-one') : M.timing_side === 'rear' ? 'shaft-then-cams' : 'both'); if (ohv) S.path = 'both'; if (!two && S.path === 'exhaust-then-intake') S.path = 'both'; if (S.kind === 'belt' && S.path === 'shaft-then-cams') S.path = 'both';
    const g = two && S.kind !== 'gear' && (S.cam_gears || /gear$/.test(S.path)); S.from = g ? S.gear_from || S.to || S.cam || 'intake' : null; if (S.path === 'vee-each-gear') S.path = 'vee-each'; if (S.path === 'intake-gear') S.path = 'both'; S.back = g ? (S.from === 'intake' ? 'e' : 'i') : null; S.reverse = S.kind === 'gear' && ohv; return S;
  }
  // ---------- the way of a chain: circles it runs round (s = 1) and circles that press on it from outside (s = -1)
  const left = (h) => [-Math.sin(h), Math.cos(h)];
  function heading(A, B) { const du = B.u - A.u, dv = B.v - A.v, d = Math.hypot(du, dv); return Math.atan2(dv, du) - Math.asin(clamp((A.s * A.r - B.s * B.r) / d, -1, 1)); }
  function route(list, p) {
    const C = list.map((n) => n.z ? Object.assign(n, { r: n.z * p / TAU, s: 1 }) : n), n = C.length;
    C.forEach((c, i) => {
      if (!c.rail) return; const A = C[mod(i - 1, n)], B = C[(i + 1) % n], h = heading(A, B), L = left(h), a = [A.u + A.s * A.r * L[0], A.v + A.s * A.r * L[1]], b = [B.u + B.s * B.r * L[0], B.v + B.s * B.r * L[1]], span = Math.hypot(b[0] - a[0], b[1] - a[1]), f = c.at || .5, half = span * Math.min(f, 1 - f), pen = c.pen * span, q = c.touch || .74;
      c.r = (q - q * q / 2) * half * half / pen; c.s = c.inside ? 1 : -1; const k = c.inside ? -(c.r - pen) : c.r - pen; c.u = mix(a[0], b[0], f) + L[0] * k; c.v = mix(a[1], b[1], f) + L[1] * k; c.span = span;
    });
    const H = C.map((c, i) => heading(c, C[(i + 1) % n])), seg = []; let s = 0;
    C.forEach((c, i) => { const h0 = H[mod(i - 1, n)], h1 = H[i]; let t = c.s > 0 ? mod(h0 - h1, TAU) : mod(h1 - h0, TAU); if (t > TAU * .93) t = 0; const l = t * c.r; c.s0 = s; c.turn = t; c.h0 = h0; c.th0 = h0 + (c.s > 0 ? PI / 2 : -PI / 2); if (l > 1e-6) { seg.push({ c, s, l, h: h0 }); s += l; } const B = C[(i + 1) % n], L = left(h1), a = [c.u + c.s * c.r * L[0], c.v + c.s * c.r * L[1]], b = [B.u + B.s * B.r * L[0], B.v + B.s * B.r * L[1]], d = Math.hypot(b[0] - a[0], b[1] - a[1]); seg.push({ s, l: d, h: h1, a }); s += d; });
    return { C, seg, len: s };
  }
  function at(q, s) { if (q.c) { const c = q.c, d = (s - q.s) / c.r, th = c.th0 - c.s * d; return [c.u + c.r * Math.cos(th), c.v + c.r * Math.sin(th), q.h - c.s * d]; } const d = s - q.s; return [q.a[0] + Math.cos(q.h) * d, q.a[1] + Math.sin(q.h) * d, q.h]; }
  // the links must fill the way exactly: the pitch gives a little until an even number fits
  function fit(list, p, z) { let R = route(list, p); const N = z || even(R.len / p); for (let i = 0; i < 40; i++) { p = mix(p, R.len / N, .8); R = route(list, p); } return Object.assign(R, { p: R.len / N, N }); }

  // ---------- shapes that lie in the u-v plane and reach from x0 to x1
  function slab(P, x0, x1, holes, bev, seg) { const pt = (p) => new T.Vector2(-p[0] * U, p[1] * U), s = new T.Shape(P.map(pt)); (holes || []).forEach((h) => s.holes.push(new T.Path(h.map(pt)))); bev = bev || 0; const g = new T.ExtrudeGeometry(s, { depth: Math.max(.05, x1 - x0 - 2 * bev) * U, bevelEnabled: bev > 0, bevelSize: bev * U, bevelThickness: bev * U, bevelOffset: -bev * U, bevelSegments: 1, curveSegments: seg || 6 }); g.translate(0, 0, (x0 + bev) * U); g.rotateY(PI / 2); return g; }
  const ringP = (r, n, u, v, from, span) => { const P = [], c = span ? 1 : 0; for (let i = 0; i < n + c; i++) { const a = (from || 0) + (span || TAU) * i / n; P.push([(u || 0) + r * Math.cos(a), (v || 0) + r * Math.sin(a)]); } return P; };
  /* outline of a toothed wheel with a gap at angle 0 (roller, tooth chain) or a tooth at angle 0 (gears) */
  function wheel(kind, z, p, light) {
    const r = z * p / TAU, d = TAU / z, P = [], put = (q, a) => P.push([q * Math.cos(a), q * Math.sin(a)]);
    for (let i = 0; i < z; i++) { const a = i * d;
      if (kind === 'chain') { const rr = p * .335, n = light ? 3 : 6; for (let k = 0; k <= n; k++) { const b = (-66 + 132 * k / n) * D, x = r - rr * Math.cos(b), y = rr * Math.sin(b); P.push([x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]); } put(r + p * .24, a + d * .4); put(r + p * .3, a + d * .46); put(r + p * .3, a + d * .54); put(r + p * .24, a + d * .6); }
      else if (kind === 'tooth') { put(r - p * .5, a - d * .1); put(r - p * .5, a + d * .1); put(r - p * .02, a + d * .36); put(r + p * .04, a + d * .42); put(r + p * .04, a + d * .58); put(r - p * .02, a + d * .64); }
      else if (kind === 'belt') { put(r - p * .36, a - d * .2); put(r - p * .36, a + d * .2); put(r - p * .08, a + d * .3); put(r - p * .08, a + d * .7); }
      else { const h = p * .3; put(r + h, a - d * .1); put(r + h, a + d * .1); put(r + h * .3, a + d * .2); put(r - h * .4, a + d * .28); put(r - h * 1.2, a + d * .36); put(r - h * 1.2, a + d * .64); put(r - h * .4, a + d * .72); put(r + h * .3, a + d * .8); } }
    return P;
  }

  function build(X) {
    const { M, root, parts, spec, crank, bankG, camOf, banks, x0, x1, rear, light, S } = X, out = rear ? 1 : -1, groups = [], loops = [], mids = [], rims = [];
    const mt = (n, o) => X.mat('chain', n, o), spr = mt('spr', { color: 0xaeb6bb, roughness: .4, metalness: .62 }), hubM = mt('hub', { color: 0x808a90, roughness: .45, metalness: .6 }), boltM = mt('bolt', { color: 0x3a3f43, roughness: .4 }), oilM = mt('oil', { color: 0xe08a12, metalness: 0, roughness: .16, opacity: .55, emissive: 0x9a4a00, emissiveIntensity: .6 }), steel = mt('steel', { color: 0xdde2e5, roughness: .16 }), blue = mt('spring', { color: 0x6f8fb8, roughness: .3 }), body = mt('body', { color: 0x9fb0bb, roughness: .4, metalness: .6, side: T.DoubleSide });
    const plateO = mt('link', { color: 0xb4bcc1, roughness: .3, metalness: .72 }), plateI = mt('link2', { color: 0x59636a, roughness: .36, metalness: .72 }), liner = mt('liner', { color: 0xdccfae, metalness: 0, roughness: .42 }), rail = mt('rail', { color: S.rails === 'metal' ? 0xc3c9cc : 0x34393d, metalness: S.rails === 'metal' ? 1 : .15, roughness: S.rails === 'metal' ? .36 : .5 }), rubber = mt('belt', { color: 0x17191c, metalness: 0, roughness: .78 }), white = mt('mark', { color: 0xf2efe6, metalness: 0, roughness: .6 });
    const add = (parent, g, m, x) => { const q = new T.Mesh(g.build ? g.build() : g, m); q.position.x = (x || 0) * U; q.userData.part = 'chain'; parent.add(q); (parts.chain = parts.chain || []).push(q); groups.push(q); return q; };
    const belt = S.kind === 'belt', gears = S.kind === 'gear', tooth = S.links === 'tooth', p0 = belt ? 8 : S.pitch || (tooth ? 7.4 : S.links === 'sleeve' ? 8 : 9.525), two = S.rows === 2 && !belt;
    const wR = belt ? 18 : tooth ? 9.6 : p0 * (S.links === 'sleeve' ? .62 : .58), t = p0 * .15, pt = p0 * 1.08, one = belt ? 18 : tooth ? 9.6 : wR + 4 * t + .4, W = one + (two ? pt : 0), step = W + 5, hp = p0 * (tooth ? .62 : .86);        // widths: between the plates, one plate, one strand, whole chain; hp = height of a plate
    // ---------- wheels
    const place = (k) => { const w = new T.Vector3(0, k.y, k.z); if (!k.low) w.applyAxisAngle(new T.Vector3(1, 0, 0), bankG[k.bank].rotation.x); return { u: w.z, v: w.y, k, host: k.w || k.g, open: k.open, base: k.low ? 0 : bankG[k.bank].rotation.x, reach: rear ? k.rear : k.front }; };
    function disc(n, p, big, plain) {
      const r = n.z * p / TAU, kind = belt ? 'belt' : tooth ? 'tooth' : 'chain', g = new Geo(), P = wheel(kind, n.z, p, light), w = belt ? wR + 1 : tooth ? wR - 2 : wR * .86, rows = two && !plain ? [-pt / 2, pt / 2] : [0], hole = n.open ? r - p * .6 - 4.5 : big ? Math.max(12, r * .3) : Math.min(r * .62, M.mainR * .6), H = [ringP(hole, 28).reverse()], root0 = r - p * .6;
      if (big && !n.open && root0 - hole > 15) { const n2 = 5, a = hole + 5, b = root0 - 4.5; for (let i = 0; i < n2; i++) { const c = i / n2 * TAU, w0 = TAU / n2 * .33, q = []; for (let k = 0; k <= 8; k++) q.push([b * Math.cos(c - w0 + 2 * w0 * k / 8), b * Math.sin(c - w0 + 2 * w0 * k / 8)]); for (let k = 0; k <= 5; k++) q.push([a * Math.cos(c + w0 * .72 - 1.44 * w0 * k / 5), a * Math.sin(c + w0 * .72 - 1.44 * w0 * k / 5)]); H.push(q.reverse()); } }
      rows.forEach((x) => { const s = slab(P, x - w / 2, x + w / 2, H, light ? 0 : .5); g.add(s); }); if (belt) [-1, 1].forEach((q) => g.add(slab(ringP(r + 1.6, 64), q * (w / 2 + 1) - .8, q * (w / 2 + 1) + .8, [ringP(r - 4.6, 64).reverse()], .3)));
      const m = new T.Mesh(g.build(), spr), hub = new Geo(), hw = W * (big ? .62 : .5) + (big ? 3 : 1.5); hub.add(alongX(tube(big ? hole + 3.5 : r * .7, big ? 0 : Math.min(r * .5, M.mainR * .58), -hw, hw, 40, .8).build())); return { m, hub: hub.build(), hw, hole };
    }
    function bolts(n, r, x, big) { const g = new Geo(), hex = (R0, h, u, v) => { const c = new T.CylinderGeometry(R0 * U, R0 * U, h * U, 6); c.rotateZ(PI / 2); g.add(c, mtx(x + out * h / 2, v, u)); }; for (let i = 0; i < n; i++) { const a = i / n * TAU + .3; hex(2.7, 3, r * Math.cos(a), r * Math.sin(a)); } if (big) hex(big, 7, 0, 0); return g.build(); }
    function mount(n, X0, p, plain) {        // sets a wheel on its shaft, turned so that its gaps meet the pins of the chain
      const big = n.big !== false, d = disc(n, p, big, plain), host = n.host, k = Math.ceil(n.s0 / p - 1e-6) * p, th = n.th0 - (k - n.s0) / n.r, q = add(host, d.m.geometry, spr, X0); q.rotation.x = -th - (n.base || 0); q.position.x = X0 * U; if (n.open || light) rims.push({ k: n.k, x: X0, r: n.r, hole: d.hole, hw: (two && !plain ? pt / 2 : 0) + wR * .5 }); if (n.open) return;      // a cam that VANOS turns: only the toothed ring, vanosline3d.js fills it
      add(host, d.hub, hubM, X0); if (big) add(host, bolts(light ? 0 : 6, d.hole * .62, X0 + out * d.hw, Math.min(8, d.hole * .34)), boltM);
    }
    // ---------- links
    const eight = (p, h, up, dn) => { const P = [], a = h / 2, n = light ? 3 : 5; for (let i = 0; i <= n; i++) { const q = PI / 2 + PI * i / n; P.push([-p / 2 + a * Math.cos(q), a * Math.sin(q)]); } P.push([0, -a * (dn || .74)]); for (let i = 0; i <= n; i++) { const q = -PI / 2 + PI * i / n; P.push([p / 2 + a * Math.cos(q), a * Math.sin(q)]); } P.push([0, a * (up || .74)]); return P; };
    const fang = (p) => { const h = p * .62; return [[-p / 2 - h * .34, h * .3], [-p / 2, h * .52], [p / 2, h * .52], [p / 2 + h * .34, h * .3], [p / 2 + h * .36, -h * .1], [p / 2 + p * .02, -h * .98], [p / 2 - p * .12, -h * .98], [p * .06, -h * .16], [-p * .06, -h * .16], [-p / 2 + p * .12, -h * .98], [-p / 2 - p * .02, -h * .98], [-p / 2 - h * .36, -h * .1]]; };
    const cyl = (r, a, b, n) => { const c = new T.CylinderGeometry(r * U, r * U, (b - a) * U, n); c.rotateZ(PI / 2); c.translate((a + b) / 2 * U, 0, 0); return c; };
    function linkPair(p, rows) {
      const A = new Geo(), B = new Geo(), bev = light ? 0 : t * .22, n = light ? 5 : 9;
      if (tooth) { const l = wR / 7; for (let i = 0; i < 7; i++) (i % 2 ? B : A).add(slab(fang(p), -wR / 2 + i * l + .06, -wR / 2 + (i + 1) * l - .06, null, light ? 0 : .12)); [-1, 1].forEach((q) => A.add(cyl(p * .15, -wR / 2 - .7, wR / 2 + .7, n), mtx(0, 0, q * p / 2))); return [A, B]; }
      const O = eight(p, hp), rr = p * (S.links === 'sleeve' ? .27 : .325); rows.forEach((x) => [-1, 1].forEach((q) => { const i0 = wR / 2 + .1, o0 = i0 + t + .15, sl = (g, a) => g.add(slab(O, Math.min(q * a, q * (a + t)) + x, Math.max(q * a, q * (a + t)) + x, null, bev)); sl(B, i0); sl(A, o0); B.add(cyl(rr, x - wR / 2, x + wR / 2, light ? 7 : 11), mtx(0, 0, q * p / 2)); }));
      const e = W / 2 + t * .5; [-1, 1].forEach((q) => A.add(cyl(p * .16, -e, e, n), mtx(0, 0, q * p / 2))); return [A, B];
    }
    // ---------- guide rails: a pale running face on a stiff back
    function railShape(c, X0, o) {
      const s = c.inside ? 1 : -1, back = hp / 2 + .15, sweep = Math.max(c.turn, .02), e = 7 / c.r, n = light ? 14 : 30, w = W / 2 + 2.6, Rf = (q) => { const over = Math.max(0, -q, q - 1) * sweep / e; return (c.inside ? c.r - back : c.r - back) - (c.inside ? 1 : 1) * over * over * 3.4; };
      const pt2 = (q, r) => { const th = c.th0 - c.s * q * sweep; return [c.u + r * Math.cos(th), c.v + r * Math.sin(th)]; }, ql = -e / sweep, qh = 1 + e / sweep, Q = [], ne = light ? 3 : 7; for (let i = 0; i < ne; i++) Q.push(mix(ql, 0, i / ne)); for (let i = 0; i < n; i++) Q.push(i / n); for (let i = 0; i <= ne; i++) Q.push(mix(1, qh, i / ne)); void s;
      const th1 = o.bow ? (q) => 5 + 8.5 * Math.pow(Math.sin(PI * clamp((q - ql) / (qh - ql), 0, 1)), .8) : () => 6.4, face = 2.6, band = (a, b, qs) => qs.map((q) => pt2(q, a(q))).concat(qs.slice().reverse().map((q) => pt2(q, b(q))));
      add(root, slab(band(Rf, (q) => Rf(q) - face, Q), X0 - w, X0 + w, null, light ? 0 : .5), liner); const lip = band((q) => Rf(q) + hp * .3, (q) => Rf(q) - .4, Q), lg = new Geo(); [-1, 1].forEach((q) => lg.add(slab(lip, Math.min(q * w, q * (w - 1.3)) + X0, Math.max(q * w, q * (w - 1.3)) + X0))); add(root, lg, liner);
      const f0 = (q) => Rf(q) - face, f1 = (q) => Rf(q) - face - th1(q), holes = [], cells = light ? 0 : Math.max(2, Math.round((qh - ql) * sweep * c.r / 24)); for (let i = 0; i < cells; i++) { const a = mix(ql, qh, (i + .5) / cells), b = (qh - ql) / cells * .5 - 1.2 / (sweep * c.r), qs = [-1, -.5, 0, .5, 1].map((k) => a + b * k); if (th1(a) > 5) holes.push(band((q) => f0(q) - 1.5, (q) => f1(q) + 1.7, qs)); }
      const bg = new Geo(), P = band(f0, f1, Q), hs = holes.map((h) => T.ShapeUtils.area(h.map((p) => new T.Vector2(-p[0], p[1]))) > 0 ? h.reverse() : h); bg.add(slab(P, X0 - w + .6, X0 + w - .6, hs, 0)); if (cells) bg.add(slab(P, X0 - 1.2, X0 + 1.2)); add(root, bg, rail);
      const eye = (q, r) => { const [u, v] = pt2(q, f1(q) + (o.bow ? 1.5 : 3)), g = new Geo(), b = new Geo(); g.add(alongX(tube(r, 3.6, X0 - w, X0 + w, 28, .6).build()), mtx(0, v, u)); b.add(cyl(3.5, X0 - w - 6, X0 + w + 1, 14), mtx(0, v, u)); const h = new T.CylinderGeometry(5.6 * U, 5.6 * U, 4 * U, 6); h.rotateZ(PI / 2); b.add(h, mtx(X0 + out * (w + 2), v, u)); add(root, g, rail); add(root, b, boltM); };
      if (o.bow) eye(o.pivot ? qh - .02 : ql + .02, 7.4); else { eye(.2, 6); eye(.8, 6); }
      return { foot: (q) => { const r = f1(q), th = c.th0 - c.s * q * sweep; return { p: pt2(q, r), d: [-Math.cos(th), -Math.sin(th)] }; } };
    }
    /* the tensioner, cut open: oil and a spring press a small piston against the rail; a ball lets oil in but not out */
    function tensioner(f, X0, o) {
      const g = new T.Group(); g.position.set(X0 * U, f.p[1] * U, f.p[0] * U); g.rotation.x = Math.atan2(f.d[0], f.d[1]); root.add(g); const k = (o && o.size) || 1, r = 13 * k, ri = 8.6 * k, gap = 15 * k, L = 50 * k, cut = rear ? PI / 2 : -PI / 2, open = { from: cut + 62 * D, span: 236 * D, loop: true }, seg = light ? 24 : 44; g.scale.set(1, 1, 1);
      add(g, turned([[ri, gap], [r - .6, gap], [r, gap + .6], [r, gap + L - 6], [r + 2.4, gap + L - 6], [r + 2.4, gap + L], [3, gap + L], [3, gap + L - 8 * k], [ri, gap + L - 8 * k]], seg, open), body); const hx = new T.CylinderGeometry((r + .6) * U, (r + .6) * U, 9 * U, 6); hx.translate(0, (gap + L + 4.4) * U, 0); add(g, hx, body);
      const pb = gap + 25 * k; add(g, turned([[0, 0], [5 * k, .6], [ri - 1.4, 2.4], [ri - .15, 5], [ri - .15, pb], [ri - 2.6, pb], [ri - 2.6, 9 * k], [0, 9 * k]], seg, light ? {} : { from: cut + 40 * D, span: 280 * D }), steel);
      const y0 = 9.4 * k, y1 = gap + L - 13 * k, n = 6.5, P = []; for (let i = 0; i <= 120; i++) { const a = i / 120 * n * TAU, rr = (ri - 4.1) * U; P.push(new T.Vector3(Math.cos(a) * rr, mix(y0, y1, i / 120) * U, Math.sin(a) * rr)); } add(g, new T.TubeGeometry(new T.CatmullRomCurve3(P), light ? 90 : 190, 1.05 * k * U, 6), blue);
      const og = turned([[0, y0 - .2], [ri - 2.8, y0 - .2], [ri - 2.8, pb], [ri - .2, pb + .2], [ri - .2, gap + L - 8.2 * k], [0, gap + L - 8.2 * k]], seg, {}); const oil = add(g, og, oilM); oil.renderOrder = 4; add(g, (() => { const b = new T.SphereGeometry(3.4 * k * U, 20, 14); b.translate(0, (gap + L - 10.4 * k) * U, 0); return b; })(), steel);
      return g;
    }
    // a smaller one that presses the upper short chain apart, between the two cams
    function pad(c, X0) { const f = railShape(c, X0, { bow: false }).foot(.5); const g = new T.Group(); g.position.set(X0 * U, f.p[1] * U, f.p[0] * U); g.rotation.x = Math.atan2(f.d[0], f.d[1]); root.add(g); add(g, tube(6.4, 0, 0, 14, 28, 1), steel); add(g, tube(11, 6.6, 9, 27, 32, 1), body); }

    // ---------- one loop: way, links, wheels, rails
    function loop(list, X0, o) {
      const R = fit(list, o.p || p0), p = R.p, N = R.N, plain = o.plain; const L = { R, p, N, X: X0, r0: list[0].r, rate: o.rate || 1, start: 0 };
      list.forEach((n) => { if (n.z && n.host) mount(n, X0, p, plain); });
      if (belt) {
        const ring = (d) => { const P = [], n = 420; let j = 0; for (let i = 0; i < n; i++) { const s = i / n * R.len; while (R.seg[j].s + R.seg[j].l < s) j++; const [u, v, h] = at(R.seg[j], s), l = left(h); P.push([u + l[0] * d, v + l[1] * d]); } return P; }; add(root, slab(ring(1.9), X0 - wR / 2, X0 + wR / 2, [ring(-.5).reverse()]), rubber); const g = new Geo(); g.add(slab([[-p * .3, 0], [-p * .19, -p * .32], [p * .19, -p * .32], [p * .3, 0]], -wR / 2, wR / 2)); const w = new Geo(); w.add(slab([[-p * 1.1, 1.92], [p * 1.1, 1.92], [p * 1.1, 2.05], [-p * 1.1, 2.05]], -wR * .28, wR * .28)); L.im = [inst(g, rubber, N, X0)]; L.marks = inst(w, white, Math.max(3, Math.round(N / 14)), X0);
        list.filter((n) => n.roll).forEach((n) => { const g2 = new T.Group(); g2.position.set(X0 * U, n.v * U, n.u * U); root.add(g2); add(g2, alongX(turned([[8, -11], [n.r - 1, -11], [n.r - 1, -10], [n.r - 2, -9], [n.r - 2, 9], [n.r - 1, 10], [n.r - 1, 11], [8, 11], [8, 7], [n.r - 7, 6], [n.r - 7, -6], [8, -7]].map(([r, y]) => [r, y]), 56, { loop: true }).build()), spr); const b = new Geo(); for (let i = 0; i < 9; i++) { const c = new T.SphereGeometry(2.6 * U, 12, 8), a = i / 9 * TAU; b.add(c, mtx(out * 8.4, Math.sin(a) * 12.6, Math.cos(a) * 12.6)); } add(g2, b, steel); const bolt = new Geo(); bolt.add(cyl(7.4, -14, 14, 6)); add(g2, bolt, boltM); const arm = [n.u + (n.arm || [26, -30])[0], n.v + (n.arm || [26, -30])[1]], dx = arm[0] - n.u, dv = arm[1] - n.v, l = Math.hypot(dx, dv), nx = -dv / l, nv = dx / l; add(root, slab([...ringP(10, 10, n.u, n.v, Math.atan2(nv, nx), PI), ...ringP(8, 10, arm[0], arm[1], Math.atan2(-nv, -nx), PI)], X0 - out * 13 - 3, X0 - out * 13 + 3, null, .8), rail); (L.rolls = L.rolls || []).push({ g: g2, r: n.r }); });
      } else {
        const [A, B] = linkPair(p, two && !plain ? [-pt / 2, pt / 2] : [0]); L.im = [inst(A, plateO, N / 2, X0), inst(B, plateI, N / 2, X0)]; const c = new T.Color(1, 1, 1), g = new T.Color(1.9, 1.2, .3); for (let i = 0; i < N / 2; i++) L.im[0].setColorAt(i, i === 0 || i === Math.round(N / 6) || i === Math.round(N / 3) ? g : c);   // three brass links, so that the eye can follow the chain
        list.forEach((n) => { if (!n.rail || n.turn < .004) return; if (n.pad) { pad(n, X0); return; } const q = railShape(n, X0, { bow: n.tight, pivot: n.pivot }); if (n.tight && S.tensioner !== 'none') tensioner(q.foot(n.pivot ? .34 : .66), X0, { size: n.size }); });
      }
      L.pins = new Float32Array((N + 1) * 2); loops.push(L); boxes.push({ C: list.filter((n) => n.z || n.roll).map((n) => ({ u: n.u, v: n.v, r: n.r || n.z * p / TAU })), x: X0 }); return L;
    }
    function inst(g, m, n, X0) { const im = new T.InstancedMesh(g.build(), m, n); im.position.x = X0 * U; im.frustumCulled = false; im.userData.part = 'chain'; root.add(im); (parts.chain = parts.chain || []).push(im); groups.push(im); return im; }
    const boxes = [];      // the room each chain or gear set takes, for the cover around it
    // where wheel, chain and shaft lie along the engine
    const Z0 = rear ? x1 + 26 + W / 2 + 1 : x0 - 6 - W / 2, at0 = (i) => Z0 + out * step * i, crankN = (z) => ({ u: 0, v: 0, z, host: crank, big: false }), far = new Map(), use = (c, x) => far.set(c.k, rear ? Math.max(far.get(c.k) || -1e9, x) : Math.min(far.has(c.k) ? far.get(c.k) : 1e9, x));
    const clock = (L) => { const c = L.reduce((a, q) => [a[0] + q.u / L.length, a[1] + q.v / L.length], [0, 0]), k = Math.atan2(L[0].v - c[1], L[0].u - c[0]); return [L[0], ...L.slice(1).sort((a, b) => mod(k - Math.atan2(a.v - c[1], a.u - c[0]), TAU) - mod(k - Math.atan2(b.v - c[1], b.u - c[0]), TAU))]; };
    const tight = (o) => Object.assign({ rail: 1, tight: 1, pen: .055 }, o), guide = (o) => Object.assign({ rail: 1, pen: .02, touch: .8 }, o), roll = (A, B, p) => { const h = heading(Object.assign({ r: A.z * p / TAU, s: 1 }, A), Object.assign({ r: B.z * p / TAU, s: 1 }, B)), l = left(h), r = 23, f = .42, a = [A.u + A.z * p / TAU * l[0], A.v + A.z * p / TAU * l[1]], b = [B.u + B.z * p / TAU * l[0], B.v + B.z * p / TAU * l[1]]; return { roll: 1, r, s: -1, u: mix(a[0], b[0], f) + l[0] * (r - 9), v: mix(a[1], b[1], f) + l[1] * (r - 9), arm: [l[0] * 34 + 6, l[1] * 34 - 22] }; };
    const gapOf = (a, b) => Math.hypot(a.u - b.u, a.v - b.v), base = Math.min(29, M.mainR * .98), teeth = (r, k) => (S.teeth && S.teeth[0]) || Math.max(16, Math.round(TAU * r / p0 * (k || 1)));
    const all = []; if (M.cams === 'ohv') all.push([place(camOf[0].i)]); else banks.forEach((b) => all.push([...new Set([camOf[b].i, camOf[b].e])].map(place)));

    if (gears && M.cams !== 'ohv') all.forEach((L, i) => train(L, at0(i))); else if (gears) {
      const c = all[0][0], d = gapOf({ u: 0, v: 0 }, c), z = 24, p = TAU * (d / 3) / z, dir = Math.atan2(c.v, c.u), P1 = wheel('gear', z, p), P2 = wheel('gear', z * 2, p); const a = add(crank, slab(P1, -7, 7, [ringP(M.mainR * .5, 28).reverse()], .5), spr, Z0); a.rotation.x = -dir; const h = []; for (let i = 0; i < 5; i++) h.push(ringP(d * .13, 20, d * .36 * Math.cos(i * TAU / 5), d * .36 * Math.sin(i * TAU / 5)).reverse()); const b = add(c.host, slab(P2, -6, 6, h, .5), spr, Z0); b.rotation.x = -(dir + PI) + PI / (z * 2) - c.base; add(c.host, alongX(tube(17, 0, -9, 9, 36, 1).build()), hubM, Z0); use(c, Z0); boxes.push({ C: [{ u: 0, v: 0, r: d / 3 }, { u: c.u, v: c.v, r: d * 2 / 3 }], x: Z0 });
    } else if (M.cams === 'ohv' || (!M.v && all[0].length === 1 && S.path !== 'shaft-then-cams')) {
      const c = all[0][0], lim = gapOf({ u: 0, v: 0 }, c), z = teeth(Math.min(base, (lim - 7) / 3)), short = lim < 170, n = Object.assign(c, { z: z * 2 }), k = crankN(z); const fitP = Math.min(p0, (lim - 6) / 3 * TAU / z); use(c, Z0);
      loop(belt ? [k, roll(k, n, fitP), n] : short ? [k, n] : [k, tight(), n, guide()], Z0, { p: fitP });
    } else if (!M.v || S.path === 'vee-each') {
      all.forEach((L0, i) => {
        let L = L0, X0 = at0(i); if (S.from && L.length === 2) { const drv = S.from === 'intake' ? L[0] : L[1], fol = drv === L[0] ? L[1] : L[0]; pair(drv, fol, gapOf(drv, fol), at0(M.v || S.path === 'shaft-then-cams' ? 2 : 1)); L = [drv]; }
        if (S.path === 'exhaust-then-intake' && L.length === 2) {
          const e = L[1], q = L[0], d = gapOf(e, q), z = teeth(Math.min(base, (d - 14) / 2)), p = Math.min(p0, (d - 14) / 2 * TAU / z), k = crankN(z); loop([k, tight(), Object.assign(e, { z: z * 2 }), guide()], X0, { p }); use(e, X0); const X1 = X0 + out * step, z2 = Math.round((d - 9) / 2 * TAU / (p0 * .84)), a = place(q.k), b = place(e.k); a.z = b.z = z2; const o = clock([b, a]); loop([o[0], { rail: 1, inside: 1, pad: 1, pen: .035, touch: .55 }, o[1]], X1, { p: (d - 9) / 2 * TAU / z2, rate: .5, plain: 1 }); use(e, X1); use(q, X1); return;
        }
        if (S.path === 'shaft-then-cams') {
          const top = Math.min(...L.map((c) => c.v)), m = S.mid || [M.diesel ? .13 : 0, .44], d = L0.length > 1 ? gapOf(L0[0], L0[1]) - (L.length > 1 ? 0 : 8) : 1e3, zc = 2 * Math.round(Math.min(30, (d - 9) * PI / p0) / 2), z1 = Math.round(Math.min(base, 27) * TAU / p0), u = m[0] * top, v = m[1] * top, za = Math.round(z1 * 1.25), zb = Math.max(14, Math.round(za / z1 * zc / 2)), zcc = Math.round(2 * z1 * zb / za), g = new T.Group(); g.position.set(0, v * U, u * U); root.add(g); const X1 = X0 + out * step, A = { u, v, z: za, host: g }, B = { u, v, z: zb, host: g, big: false }; mids.push({ g, rate: z1 / za }); add(g, alongX(tube(10, 0, Math.min(X0, X1) - 12, Math.max(X0, X1) + 9, 30, 1).build()), steel);
          loop([crankN(z1), tight({ size: .72, pen: .05 }), A, guide()], X0, {}); L.forEach((c) => { c.z = zcc; use(c, X1); }); const o = clock([B, ...L]); loop(o.length > 2 ? [o[0], tight({ size: .8 }), o[1], guide({ pen: .03, touch: .6 }), o[2], guide()] : [o[0], tight({ size: .8 }), o[1], guide()], X1, { rate: z1 / za, p: Math.min(p0, (d - 7) / 2 * TAU / zcc) }); return;
        }
        const d = L.length > 1 ? (gapOf(L[0], L[1]) - 7) / 4 : L0.length > 1 ? (gapOf(L0[0], L0[1]) - 15) / 2 : 1e3, z = teeth(Math.min(base, d)), p = Math.min(p0, d * TAU / z), k = crankN(z); L.forEach((c) => { c.z = z * 2; use(c, X0); }); const o = clock([k, ...L]);
        loop(o.length > 2 ? (belt ? [o[0], roll(o[0], o[1], p), o[1], o[2]] : [o[0], tight(), o[1], guide({ pen: .035, touch: .6 }), o[2], guide()]) : (belt ? [o[0], roll(o[0], o[1], p), o[1]] : [o[0], tight(), o[1], guide()]), X0, { p });
      });
    } else {        // one chain round both banks
      const inn = all.map((L) => L.length > 1 ? L[0] : L[0]), z = teeth(base), k = crankN(z); inn.forEach((c) => { c.z = z * 2; use(c, Z0); }); const lim = gapOf(inn[0], inn[1]), p = Math.min(p0, (lim - 12) / 4 * TAU / z), o = clock([k, ...inn]); loop(belt ? [o[0], roll(o[0], o[1], p), o[1], o[2]] : [o[0], tight(), o[1], guide({ pen: .13, touch: .62 }), o[2], guide()], Z0, { p });
      all.forEach((L) => { if (L.length < 2) return; const d = gapOf(L[0], L[1]), X1 = at0(1), z2 = Math.round((d - 9) / 2 * TAU / (p0 * .84)), a = place(L[0].k), b = place(L[1].k); a.z = b.z = z2; loop([a, { rail: 1, inside: 1, pad: 1, pen: .035, touch: .55 }, b], X1, { p: (d - 9) / 2 * TAU / z2, rate: .5, plain: 1 }); use(a, X1); use(b, X1); });
    }
    /* cams driven by gears alone: from the crank over three idle wheels, the last of which turns both cams */
    function train(L, X1) {
      const a = L[0], b = L[1] || L[0], g = gapOf(a, b), rc = b === a ? 46 : Math.min(54, g / 2 - 4), z1 = 22, p = TAU * rc / 2 / z1, r1 = rc / 2, mu = (a.u + b.u) / 2, mv = (a.v + b.v) / 2, H = Math.hypot(mu, mv), up = [mu / H, mv / H], R = (z) => z * p / TAU; let z = 20, top = 0; for (; z < 90; z++) { const q = R(z); top = H - Math.sqrt(Math.max(0, (rc + q) ** 2 - g * g / 4)); if (r1 + q * 5 >= top + 1) break; }
      const q = R(z), P = [{ u: 0, v: 0, z: z1, r: r1 }], T3 = [up[0] * top, up[1] * top], bend = (k) => { const c = Math.cos(k), s = Math.sin(k); return [(up[0] * c - up[1] * s) * (r1 + q), (up[0] * s + up[1] * c) * (r1 + q)]; }; let k = 0, A = bend(0), d = 0; for (; k < 1.2; k += .002) { A = bend(k); d = Math.hypot(T3[0] - A[0], T3[1] - A[1]); if (d >= 4 * q - .3 || k > 1.19) break; if (d > 4 * q * .985) break; }
      const m = [(A[0] + T3[0]) / 2, (A[1] + T3[1]) / 2], h = Math.sqrt(Math.max(0, 4 * q * q - d * d / 4)), n = [-(T3[1] - A[1]) / d, (T3[0] - A[0]) / d]; P.push({ u: A[0], v: A[1], z, r: q }, { u: m[0] - n[0] * h, v: m[1] - n[1] * h, z, r: q }, { u: T3[0], v: T3[1], z, r: q });
      const face = (z0, r) => { const H2 = [ringP(Math.min(12, r * .45), 24).reverse()]; if (r > 30) for (let i = 0; i < 6; i++) H2.push(ringP(r * .16, 18, r * .6 * Math.cos(i * TAU / 6), r * .6 * Math.sin(i * TAU / 6)).reverse()); return slab(wheel('gear', z0, p), -5.5, 5.5, H2, light ? 0 : .4); };
      const c0 = add(crank, face(z1, r1), spr, X1); c0.rotation.x = 0; let from = P[0], ph = 0, sg = 1; const mesh = (F, G, f, s) => { const dir = Math.atan2(G.v - F.v, G.u - F.u), x = (dir + f) / (TAU / F.z), off = (x - Math.round(x)) * TAU / F.z; void s; return -(dir + PI) + PI / G.z - off * F.z / G.z; };      // f = how far wheel F is turned (rotation.x) at the start; a tooth of F meets a gap of G
      for (let i = 1; i < 4; i++) { const G = P[i], w = new T.Group(); w.position.set(0, G.v * U, G.u * U); root.add(w); const f = mesh(from, G, ph, sg); sg = -sg; const q2 = add(w, face(G.z, G.r), spr, X1); q2.rotation.x = f; add(w, alongX(tube(Math.min(12, G.r * .45) + 3, 0, -8, 8, 32, 1).build()), hubM, X1); mids.push({ g: w, rate: sg * z1 / G.z }); ph = f; from = G; }
      boxes.push({ C: P.concat(L.map((c) => ({ u: c.u, v: c.v, r: rc }))).map((c) => ({ u: c.u, v: c.v, r: c.r })), x: X1 });
      L.forEach((c) => { const G = { u: c.u, v: c.v, z: z1 * 2, r: rc }, m2 = add(c.host, face(G.z, rc), spr, X1); m2.rotation.x = mesh(from, G, ph, sg) - c.base; add(c.host, alongX(tube(15, 0, -8, 8, 32, 1).build()), hubM, X1); add(c.host, bolts(0, 0, X1 + out * 8, 7), boltM); use(c, X1); });
    }
    // two gears that join the cams of one head
    function pair(A, B, d, X1) { boxes.push({ C: [A, B].map((c) => ({ u: c.u, v: c.v, r: d / 2 })), x: X1 }); const z = 38, p = d * PI / z, dir = Math.atan2(B.v - A.v, B.u - A.u), rimR = d / 2 - p * .36 - 5, hole = [ringP(A.open ? rimR : 9, A.open ? 48 : 24).reverse()]; if (!A.open) for (let i = 0; i < 6; i++) hole.push(ringP(d * .075, 16, d * .3 * Math.cos(i * TAU / 6), d * .3 * Math.sin(i * TAU / 6)).reverse()); const a = add(A.host, slab(wheel('gear', z, p), -5, 5, hole, .4), spr, X1), b = add(B.host, slab(wheel('gear', z, p), -5, 5, hole, .4), spr, X1); a.rotation.x = -dir - A.base; b.rotation.x = -(dir + PI) + PI / z - B.base; [A, B].forEach((c) => { use(c, X1); if (c.open || light) rims.push({ k: c.k, x: X1, r: d / 2, hole: rimR, hw: 5 }); if (c.open) return; add(c.host, alongX(tube(14, 0, -7, 7, 32, 1).build()), hubM, X1); add(c.host, bolts(0, 0, X1 + out * 7, 7), boltM); }); }
    // the shafts reach out to their wheels
    far.forEach((x, k) => { const from = rear ? k.rear : k.front, a = Math.min(from, x), b = Math.max(from, x), g = new T.CylinderGeometry(11 * U, 11 * U, (b - a + 8) * U, 28); g.rotateZ(PI / 2); const m = new T.Mesh(g, X.mat('cams', 'shaft', {})); m.position.x = (a + b) / 2 * U; m.userData.part = 'cams'; k.g.add(m); (parts.cams = parts.cams || []).push(m); });

    // ---------- movement
    let last = 0, tot = 0;
    function lay(im, E, s0, gapS, n, L) { const seg = L.R.seg, len = L.R.len, a = im.instanceMatrix.array; for (let i = 0; i < n; i++) { const s = mod(s0 + i * gapS, len); let j = 0; while (j < seg.length - 1 && seg[j].s + seg[j].l < s) j++; const q = at(seg[j], s); put(a, i, q[0], q[1], q[2]); } im.instanceMatrix.needsUpdate = true; }
    function put(a, i, u, v, h) { const c = Math.cos(h), s = -Math.sin(h), k = i * 16; a[k] = 1; a[k + 1] = a[k + 2] = a[k + 3] = a[k + 4] = 0; a[k + 5] = c; a[k + 6] = s; a[k + 7] = a[k + 8] = 0; a[k + 9] = -s; a[k + 10] = c; a[k + 11] = a[k + 12] = 0; a[k + 13] = v * U; a[k + 14] = u * U; a[k + 15] = 1; }
    function step2(a) {
      tot += mod(a - last + 1440, 2880) - 1440; last = a; mids.forEach((m) => { m.g.rotation.x = tot * m.rate * D; });
      loops.forEach((L) => {
        const { R, p, N } = L, seg = R.seg, len = R.len, off = mod(tot * D * L.rate * L.r0, len);
        if (belt) { lay(L.im[0], 0, off + p / 2 * 0, p, N, L); lay(L.marks, 0, off, len / L.marks.count, L.marks.count, L); (L.rolls || []).forEach((q) => { q.g.rotation.x = -tot * D * L.r0 / q.r; }); return; }
        const P = L.pins; let j = 0; let s = off; for (let i = 0; i < N; i++) { if (s >= len) { s -= len; j = 0; } while (j < seg.length - 1 && seg[j].s + seg[j].l < s) j++; if (seg[j].s > s) j = 0; while (j < seg.length - 1 && seg[j].s + seg[j].l < s) j++; const q = at(seg[j], s); P[i * 2] = q[0]; P[i * 2 + 1] = q[1]; s += p; } P[N * 2] = P[0]; P[N * 2 + 1] = P[1];
        for (let i = 0; i < N; i++) { const k = i * 2, u = P[k], v = P[k + 1], x = P[k + 2], y = P[k + 3]; put(L.im[i % 2].instanceMatrix.array, i >> 1, (u + x) / 2, (v + y) / 2, Math.atan2(y - v, x - u)); } L.im[0].instanceMatrix.needsUpdate = L.im[1].instanceMatrix.needsUpdate = true;
      });
    }
    const vs = all.flat().map((c) => c.v), us = all.flat().map((c) => Math.abs(c.u)), topV = Math.max(...vs, 60) + 62, lowV = Math.min(...vs, 0) - (Math.min(...vs, 0) < -20 ? 62 : 0), wide = Math.max(...us, 40) + 80; step2(0);
    return { rear, step: step2, show: (b) => groups.forEach((m) => { m.visible = b; }), loops, rims, boxes, wide: W, end: rear ? at0(all.length) + W / 2 : at0(all.length) - W / 2, view: { v: (topV - 40 + lowV) / 2, h: (topV + 40 - lowV) * 1.12, w: wide * 2 } };
  }
  window.Timing3D = { plan, build, kit: { route, at, slab, ringP } };
})();
