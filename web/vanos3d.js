/* Vanos3D: the part that turns the cams against their chain wheels, at work (mm), built from the blocks in drive3d.js.
   Shafts lie along X, the front of the engine is at the left, +Z is the reader's side. The inlet cam is near, the exhaust cam behind it.
   Angles in the data are crank degrees; a cam turns half as far. "early" (e = 1) opens a valve sooner, "late" (e = 0) later. */
(function () {
  const { T, PI, TAU, D, U, clamp, mix, ease, at, Geo, turned, tube, sheet, teeth } = window.Drive3D.kit;
  const V3 = (x, y, z) => new T.Vector3(x * U, y * U, z * U);
  const RATE = 25.25 / 30;                                // mm of travel for one degree of cam, from BMW's paper on the S85

  // ---------- the lift curve: the same one shapes the cams and draws the chart
  const lift = (q, L) => (Math.abs(q) >= 1 ? 0 : L * Math.cos(PI / 2 * q) ** (1 + .9 * q * q));
  /* the outline of a cam that gives this lift: to a flat bucket, or to a roller of radius rr through a lever */
  function lobe(L, dur, rb, rr) {
    const P = [], half = dur / 4 * D, N = 150, R = (a) => rb + (rr || 0) + lift(a / half, L);
    for (let i = 0; i < N; i++) {
      const a = -PI + TAU * i / N, h = 1e-3, r = R(a), d = (R(a + h) - R(a - h)) / 2 / h, c = Math.cos(a), s = Math.sin(a); let y = r * c - d * s, z = r * s + d * c;
      if (rr) { const ny = d * s + r * c, nz = -d * c + r * s, l = Math.hypot(ny, nz); y = r * c - rr * ny / l; z = r * s - rr * nz / l; } P.push([y, z]);
    }
    return P;
  }
  /* an outline [y, z] pushed along the shaft, with soft shading round the edge */
  function prism(g, P, x0, x1, bore) {
    const n = P.length, N = P.map((p, i) => { const a = P[(i + n - 1) % n], b = P[(i + 1) % n], y = b[1] - a[1], z = -(b[0] - a[0]), l = Math.hypot(y, z) || 1; return [0, y / l, z / l]; }), c = .7;
    const cut = (p, i) => [p[0] - N[i][1] * c, p[1] - N[i][2] * c];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, p = P[i], q = P[j], pc = cut(p, i), qc = cut(q, j), a = Math.atan2(p[1], p[0]), b = Math.atan2(q[1], q[0]);
      g.quad([x0 + c, ...p], [x1 - c, ...p], [x1 - c, ...q], [x0 + c, ...q], N[i], N[i], N[j], N[j]);
      [[x0, x0 + c, -1], [x1, x1 - c, 1]].forEach(([x, y, s]) => { const m = (k) => [s * .7, N[k][1] * .7, N[k][2] * .7]; g.quad([x, ...pc], [y, ...p], [y, ...q], [x, ...qc], m(i), m(i), m(j), m(j)); g.quad([x, ...pc], [x, ...qc], at(x, bore, b), at(x, bore, a), [s, 0, 0]); });
    }
    return g;
  }
  /* a slice of a ring between two angles */
  function slice(g, x0, x1, r0, r1, a0, a1) {
    const n = Math.max(2, Math.ceil(Math.abs(a1 - a0) / .09)); if (a1 < a0) [a0, a1] = [a1, a0];
    for (let i = 0; i < n; i++) { const a = mix(a0, a1, i / n), b = mix(a0, a1, (i + 1) / n), o = (q, s) => [0, s * Math.cos(q), s * Math.sin(q)]; g.quad(at(x0, r1, a), at(x1, r1, a), at(x1, r1, b), at(x0, r1, b), o(a, 1), o(a, 1), o(b, 1), o(b, 1)); g.quad(at(x0, r0, a), at(x1, r0, a), at(x1, r0, b), at(x0, r0, b), o(a, -1), o(a, -1), o(b, -1), o(b, -1)); [x0, x1].forEach((x) => g.quad(at(x, r0, a), at(x, r1, a), at(x, r1, b), at(x, r0, b), [x === x0 ? -1 : 1, 0, 0])); }
    [[a0, -1], [a1, 1]].forEach(([a, s]) => g.quad(at(x0, r0, a), at(x1, r0, a), at(x1, r1, a), at(x0, r1, a), [0, -s * Math.sin(a), s * Math.cos(a)])); return g;
  }
  /* pointed teeth of a chain wheel */
  function sprocket(g, z, R, w, x, bore) { const P = [], q = TAU / z; for (let i = 0; i < z; i++) [[.0, -3.1], [.16, -2.6], [.3, -.6], [.43, 2.6], [.5, 3], [.57, 2.6], [.7, -.6], [.84, -2.6]].forEach(([k, r]) => { const a = (i + k) * q; P.push([(R + r) * Math.cos(a), (R + r) * Math.sin(a)]); }); return prism(g, P, x - w / 2, x + w / 2, bore); }
  /* a wire wound round the Y axis, from 0 up to h */
  function coil(r, h, n, w) { class C extends T.Curve { getPoint(t) { const a = t * n * TAU, k = clamp((t - .08) / .84, 0, 1); return new T.Vector3(Math.cos(a) * r * U, h * k * U, Math.sin(a) * r * U); } } return new T.TubeGeometry(new C(), Math.round(n * 30), w * U, 8); }

  // ---------- oil: it glows where the pressure is, light runs along where it flows
  const VERT = { line: 'varying vec3 n,v;varying float s;uniform float L;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);v=normalize(-p.xyz);s=uv.x*L;gl_Position=projectionMatrix*p;}',
    cell: 'varying vec3 n,v;varying float s;uniform float a0,a1;attribute float base;void main(){float a=base+mix(a0,a1,position.z);vec3 q=vec3(position.x,position.y*cos(a),position.y*sin(a)),m=vec3(normal.x,normal.y*cos(a)-normal.z*sin(a),normal.y*sin(a)+normal.z*cos(a));vec4 p=modelViewMatrix*vec4(q,1.);n=normalize(normalMatrix*m);v=normalize(-p.xyz);s=0.;gl_Position=projectionMatrix*p;}' };
  function oil(K, L, cell, part) {
    const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { fade: { value: 0 }, p: { value: .3 }, o: { value: 1 }, f: { value: 0 }, L: { value: L || 0 }, a0: { value: 0 }, a1: { value: 1 } }, vertexShader: cell ? VERT.cell : VERT.line,
      fragmentShader: 'uniform float p,o,f,L,fade;varying vec3 n,v;varying float s;void main(){float k=abs(dot(normalize(n),normalize(v)));vec3 c=mix(vec3(.10,.055,.02),vec3(1.,.36,.05),p);float b=L>0.?smoothstep(.45,1.,sin((s/1.-f)*6.2832)*.5+.5):0.;c=c*(.62+.5*(1.-k))+b*p*vec3(.75,.55,.28);gl_FragColor=vec4(c,o*(.42+.5*p)*(fade>0.?smoothstep(0.,fade,s):1.));}' });
    m.userData = { part: part || 'oil', to: .3, v: 0 }; (K.oils = K.oils || []).push(m); return m;
  }
  /* an oil line through a few points; its uniforms are its pressure p and the phase f of the light in it */
  function pipe(K, parent, pts, r, part) {
    const c = new T.CatmullRomCurve3(pts.map((p) => V3(...p)), false, 'catmullrom', .35), L = c.getLength() / U, m = oil(K, L / 15, false, part), q = new T.Mesh(new T.TubeGeometry(c, Math.round(L / 2.5), (r || 2.7) * U, 14), m); q.renderOrder = 4; q.frustumCulled = false; (parent.g || parent).add(q); return m;
  }
  /* a ring full of oil whose ends can move */
  function pool(K, parent, r0, r1) { const g = new Geo(); tube(g, 0, 1, r0, r1, .001, 56); const m = oil(K), q = new T.Mesh(g.build(), m); q.renderOrder = 3; q.frustumCulled = false; (parent.g || parent).add(q); return { m, set(a, b) { q.position.x = a * U; q.scale.x = Math.max(.05, b - a); } }; }

  // ---------- the scene
  window.Drive3D.kinds.vanos = (K, spec) => {
    const vane = spec.type === 'vane', cup = spec.type === 'cup', hub = spec.type === 'hub', geared = spec.drive === 'gear', inCam = vane || hub, Z0 = 56, roller = spec.tappet === 'roller', VA = roller ? 9 : 20, LEV = roller ? 1.62 : 1, RB = roller ? 15 : 17, RR = roller ? 9 : 0;
    const wedge = (z, a0, a1) => { const p = (y, q) => new T.Plane(new T.Vector3(0, y, q), -q * z * U); return [p(Math.sin(a0 * D), -Math.cos(a0 * D)), p(-Math.sin(a1 * D), Math.cos(a1 * D))]; };
    /* a part that is cut open: g = which cam, a0..a1 = the slice that is taken out */
    const cut = (g, part, look, a0, a1, key) => { const m = K.mat(part, look, (key || '') + '#' + g + a0 + a1, true); m.clippingPlanes = wedge(g === 'i' ? Z0 : -Z0, a0, a1); return m; };
    const S = { a: 0, rpm: 0, eI: 0, eE: 1, u: { i: 0, e: 0 }, lockI: 0, lockE: 0, cmd: { i: 0, e: 0 } }, C = { auto: true, load: 'part', i: 0, e: 1, demo: false }; let demo = 0, flow = 0, chainA = 0;
    const Z = 32, R = 9.525 * Z / TAU, sides = {}, upd = []; let FC = null;

    // ---- valve gear of one cam: cam, two valves, and what it presses on
    function camshaft(k) {
      const inlet = k === 'i', z0 = inlet ? Z0 : -Z0, o = inlet ? 1 : -1, d = !inlet && geared ? -1 : 1, L = inlet ? spec.li : spec.le, dur = inlet ? spec.di : spec.de, sp = inlet ? spec.i : spec.e, av = (180 + o * VA) * D;
      const peak = (e) => 360 + (inlet ? 1 : -1) * mix(sp[0], sp[1], e), Rc = Math.abs(sp[0] - sp[1]) / 2, moves = Rc > 0, rest = inlet ? 0 : 1;
      const W = K.node('wheel_' + k, null, 0, z0), cam = K.node('cam_' + k, null, 0, z0), P = lobe(L / LEV, dur, RB, RR), turn0 = av - d * peak(0) / 2 * D, face = (p, l, key) => K.mat(p, l, key || '');
      const g = new Geo(), LX = [66, 104]; turned(g, [[10, 0], [10, 15], [11, 16], [36, 16], [37, 15], [37, 12.4], [130, 12.4], [130, 15], [131, 16], [147, 16], [148, 15], [148, 0]], 56); if (inCam) [[17, 13.4], [29, 13.4]].forEach(([x, r]) => tube(g, x - 1.6, x + 1.6, r, 16.2, .2, 40)); K.put(cam, g, face('cam', 'gear'));
      const lg = new Geo(); LX.forEach((x) => prism(lg, P, x - 7.5, x + 7.5, 8)); K.put(cam, lg, face('cam', 'steel')).rotation.x = turn0;
      // where the cam would stand if nothing moved it
      if (moves) { const gh = new T.Group(); W.g.add(gh); gh.rotation.x = turn0 + d * rest * Rc * D; const lm = new T.LineBasicMaterial({ color: 0x9fd0ff, transparent: true, opacity: .85, depthWrite: false, toneMapped: false }); LX.forEach((x) => [-7.7, 7.7].forEach((q) => { const l = new T.LineLoop(new T.BufferGeometry().setFromPoints(P.map((p) => V3(x + q, p[0] * 1.012, p[1] * 1.012))), lm); l.renderOrder = 6; gh.add(l); })); const fm = new T.MeshBasicMaterial({ color: 0x6db4ff, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }), fg = new Geo(); LX.forEach((x) => prism(fg, P.map((p) => [p[0] * 1.012, p[1] * 1.012]), x - 7.7, x + 7.7, 12.6)); const fq = new T.Mesh(fg.build(), fm); fq.renderOrder = 5; fq.frustumCulled = false; gh.add(fq); upd.push((dt, f) => { const to = Math.abs(S[inlet ? 'eI' : 'eE'] - rest) < .03 ? 0 : !f || f.includes('cam') || f.includes('valves') ? .85 : .1; lm.opacity += (to - lm.opacity) * (1 - Math.exp(-dt * 5)); fm.opacity = lm.opacity * .34; }); }
      // cam sensor and its wheel
      const sw = new Geo(), pts = []; for (let i = 0; i < 90; i++) { const a = i / 90 * TAU, r = (a < 1.15 || (a > 1.75 && a < 3.6) || (a > 4.3 && a < 4.9)) ? 24 : 19; pts.push([r * Math.cos(a), r * Math.sin(a)]); } prism(sw, pts, 152, 155, 6); turned(sw, [[147, 0], [147, 6], [158, 6], [158, 0]], 24); K.put(cam, sw, face('sensor', 'dark'));
      const se = new Geo(); { const c = (r, h, y) => { const q = new T.CylinderGeometry(r * U, r * U, h * U, 28); q.translate(153.5 * U, y * U, 0); se.add(q); }; c(4.6, 14, 33.5); c(7.5, 9, 45); } const smat = face('sensor', 'block', 'sense'); K.put(K.root, se, smat, 0, 0, z0); { const l = new Geo(), q = new T.CylinderGeometry(4 * U, 4 * U, 2 * U, 24); q.translate(153.5 * U, 26 * U, 0); l.add(q); K.put(K.root, l, face('sensor', 'copper', 'sense'), 0, 0, z0); }
      // bearings that carry the cam, cut open
      const be = new Geo(); if (inCam) tube(be, 11.5, 35.5, 16.3, 21, 1, 56); tube(be, 131.5, 146.5, 16.3, 21, 1, 56); K.put(K.root, be, cut(k, 'cam', 'alu', -8, 118), 0, 0, z0);
      // valves
      const lv = []; LX.forEach((x) => {
        const G = new T.Group(); G.position.copy(V3(x, 0, z0)); G.rotation.x = o * VA * D; K.root.add(G); const vz = roller ? -o * 14 : 0, top = -(RB + (roller ? 2 * RR + 1 : 0)), mv = new T.Group(); mv.position.z = vz * U; G.add(mv); const len = 104, rh = inlet ? 16 : 14, y0 = top - 3;
        const vg = new Geo(), lay = (pts, seg) => { const q = new Geo(); turned(q, pts, seg || 32); const b = q.build(); b.rotateZ(PI / 2); vg.add(b); };        // turned round X, then stood up along Y
        lay([[y0 - len, 0], [y0 - len, rh], [y0 - len + 1.6, rh], [y0 - len + 5, rh * .62], [y0 - len + 13, 3.6], [y0 - len + 20, 2.8], [y0, 2.8], [y0, 0]]); K.put(mv, vg, face('valves', inlet ? 'steel' : 'gold'));
        const rg = new Geo(), lay2 = (pts, seg) => { const q = new Geo(); turned(q, pts, seg || 40); const b = q.build(); b.rotateZ(PI / 2); rg.add(b); }; lay2([[y0 - 13, 3], [y0 - 13, 12.5], [y0 - 10, 12.5], [y0 - 8, 5], [y0 - 8, 3]]); K.put(mv, rg, face('valves', 'dark'));
        if (!roller) { const b = new Geo(), q = new Geo(); turned(q, [[top - 25, 14.6], [top - 25, 16], [top - 1, 16], [top, 15], [top, 0], [top - 3, 0], [top - 3, 14.6]], 48); const w = q.build(); w.rotateZ(PI / 2); b.add(w); const m = cut(k, 'valves', 'alu', 999, 0); m.clippingPlanes = null; m.clipIntersection = false; m.transparent = true; m.userData.base = .5; m.opacity = .5; m.depthWrite = false; K.put(mv, b, m); }
        const seatY = y0 - 52, sh = 39, spg = new T.Mesh(coil(9.6, 1, 6.5, 1.25), face('valves', 'blue')); void sh; const long = y0 - 13 - seatY, sg = coil(9.6, long, 6.5, 1.25); spg.geometry = sg; spg.position.set(0, seatY * U, vz * U); spg.frustumCulled = false; G.add(spg); const st = new Geo(); { const q = new Geo(); turned(q, [[seatY - 4, 3.4], [seatY - 4, 14], [seatY - 1, 14], [seatY - 1, 3.4]], 36); turned(q, [[seatY - 22, 3], [seatY - 22, 5.2], [seatY - 4, 5.2], [seatY - 4, 3]], 24); turned(q, [[y0 - len + 1.2, rh - 2.2], [y0 - len + 1.2, rh + 2.4], [y0 - len + 6, rh + 2.4], [y0 - len + 6, rh - 3.4]], 44); const b = q.build(); b.rotateZ(PI / 2); st.add(b); } K.put(G, st, face('valves', 'brass'), 0, 0, vz);
        let arm = null; if (roller) { arm = new T.Group(); arm.position.set(0, (top - 2) * U, o * 21 * U); G.add(arm); const ag = new Geo(); { const s = new T.Shape(); const pt = [[0, -5], [35, -4], [38, 0], [34, 3], [22, 4], [8, 6], [0, 6], [-5, 1]]; pt.forEach(([a, b], i) => s[i ? 'lineTo' : 'moveTo'](a * U, b * U)); [-5.6, 3.8].forEach((e) => { const q = new T.ExtrudeGeometry(s, { depth: 1.8 * U, bevelEnabled: false }); q.translate(0, 0, e * U); q.rotateY(o * PI / 2); ag.add(q); }); const e = new T.BoxGeometry(11 * U, 3 * U, 7 * U); e.translate(0, -2.6 * U, -o * 34 * U); ag.add(e); } K.put(arm, ag, face('valves', 'alu')); const ro = new Geo(); tube(ro, -3.6, 3.6, 2.5, RR, .5, 40); K.put(arm, ro, face('valves', 'steel'), 0, RR + 1 + 2 - RR + 0, -o * 21); const pv = new Geo(); { const q = new Geo(); turned(q, [[top - 34, 0], [top - 34, 7], [top - 9, 7], [top - 7, 4], [top - 3, 4], [top - 1, 0]], 30); const b = q.build(); b.rotateZ(PI / 2); pv.add(b); } K.put(G, pv, face('valves', 'gear'), 0, 0, o * 21); }
        lv.push((l) => { mv.position.y = -l * U; spg.scale.y = (long - l) / long; if (arm) arm.rotation.x = -o * l / 35; });
      });
      const X = { k, z0, o, d, Rc, moves, W, cam, peak, dur, L, sp, rest, lv, lift: (c) => { let q = ((c - peak(S[inlet ? 'eI' : 'eE'])) % 720 + 1080) % 720 - 360; return lift(q / (dur / 2), L); } }; sides[k] = X; return X;
    }
    camshaft('i'); camshaft('e');

    // ---- a solenoid and the slide it moves, cut open. w = -1..1: which side gets the pressure
    function solenoid(X, x, y, z, up, key) {
      const G = new T.Group(); G.position.copy(V3(x, y, z)); K.root.add(G); const pl = [new T.Plane(new T.Vector3(0, Math.sin(-20 * D), -Math.cos(-20 * D)), 0), new T.Plane(new T.Vector3(0, -Math.sin(112 * D), Math.cos(112 * D)), 0)]; pl.forEach((p) => p.translate(V3(0, y, z)));
      const mt = (look, k2) => { const m = K.mat('valve', look, (k2 || '') + '#' + key, true); m.clippingPlanes = pl; return m; };
      const b = new Geo(); turned(b, [[-24, 7.4], [-24, 12], [-23, 13], [-20, 13], [-20, 10.4], [-13, 10.4], [-13, 13], [-5, 13], [-5, 10.4], [5, 10.4], [5, 13], [13, 13], [13, 10.4], [20, 10.4], [20, 13], [23, 13], [24, 12], [24, 7.4]], 48); K.put(G, b, mt('alu'));
      const h = new Geo(); turned(h, [[-58, 0], [-58, 14], [-56, 16], [-26, 16], [-24, 14], [-24, 7.4], [-27, 7.4], [-27, 13.6], [-55, 13.6], [-55, 0]], 48); K.put(G, h, mt('dark')); const w = new Geo(); for (let i = 0; i < 9; i++) [8.6, 11.4].forEach((r) => tube(w, -53 + i * 2.8, -50.4 + i * 2.8, r - 1.3, r + 1.3, .8, 40)); K.put(G, w, mt('copper', 'coil' + key));
      const s = new T.Group(); G.add(s); const sg = new Geo(); turned(sg, [[-46, 0], [-46, 6.4], [-30, 6.4], [-30, 2.6], [-15.2, 2.6], [-15.2, 7.2], [-6.2, 7.2], [-6.2, 2.8], [6.2, 2.8], [6.2, 7.2], [15.2, 7.2], [15.2, 2.6], [21, 2.6], [21, 0]], 40); K.put(s, sg, K.mat('valve', 'steel', 'spool')); const pr = pool(K, s, 2.9, 7.1); pr.set(-6, 6); pr.m.userData.to = 1; pr.m.userData.part = 'valve';
      const sp = new T.Mesh(coil(5, 9, 4, .8), K.mat('valve', 'blue')); sp.rotation.z = -PI / 2; sp.position.x = 14 * U; G.add(sp); void X;
      return { G, port: { a: [x - 10.6, y + up * 12, z], b: [x + 10.6, y + up * 12, z], p: [x, y - up * 12, z], t: [x + 21.5, y - up * 12, z] }, set(v, on) { s.position.x = -5.4 * v * U; sp.scale.y = 1; K.glow['coil' + key + '#' + key] = on; } };
    }

    // ---- the units
    const H = {};                                          // what each cam's unit does when it moves
    const rIn = 24.4, zc = (k) => (k === 'i' ? Z0 : -Z0);
    /* a double-acting piston in front of the cam; b = where the piston's cylinder ends on the right */
    function cylinder(X, b, trav, rodTo) {
      const k = X.k, w = 11, L = trav + w + 7, l = b - 8 - L, h = new Geo(); turned(h, [[l - 9, 0], [l - 9, 27], [l - 6, 31], [b - 2, 31], [b, 29], [b, 7.2], [b - 8, 7.2], [b - 8, rIn], [l, rIn], [l, 0]], 72); K.put(K.root, h, cut(k, 'house', 'cast', -8, 118), 0, 0, X.z0); const bo = new Geo(); for (let i = 0; i < 4; i++) { const a = (i * 90 + 200) * D, q = new T.CylinderGeometry(3.4 * U, 3.4 * U, 5 * U, 6); q.rotateZ(PI / 2); q.translate((l - 10) * U, Math.cos(a) * 21 * U, Math.sin(a) * 21 * U); bo.add(q); } K.put(K.root, bo, K.mat('house', 'dark', ''), 0, 0, X.z0);
      const M = new T.Group(); M.position.z = X.z0 * U; K.root.add(M); const p = new Geo(), x0 = l + 3; turned(p, [[x0, 0], [x0, 22], [x0 + 1.6, rIn - .4], [x0 + 3.4, rIn - .4], [x0 + 3.4, rIn - 2.4], [x0 + 7.6, rIn - 2.4], [x0 + 7.6, rIn - .4], [x0 + w - 1.6, rIn - .4], [x0 + w, 22], [x0 + w, 6.8], [rodTo, 6.8], [rodTo, 0]], 60); K.put(M, p, K.mat('piston', 'steel', '')); const ring = new Geo(); tube(ring, x0 + 3.5, x0 + 7.5, rIn - 2.4, rIn - .1, .4, 60); K.put(M, ring, K.mat('piston', 'brass', ''));
      const O = new T.Group(); O.position.z = X.z0 * U; K.root.add(O); const A = pool(K, O, .1, rIn - .3), B = pool(K, O, 7, rIn - .3); return { M, l, r: b - 8, set(s) { M.position.x = s * U; A.set(l + .1, x0 + s - .1); B.set(x0 + w + s + .1, b - 8.1); }, A: A.m, B: B.m, inA: l + 1.6, inB: b - 9.6 };
    }
    /* wheel, sleeve with slanting teeth outside and inside, cam: each pair of teeth gives half of the turn */
    function sleeve(X, hubbed) {
      const k = X.k, trav = X.Rc * RATE, d = X.d, kap = d * X.Rc / 2 * D / trav, w = hubbed ? 15 : 21, xa = hubbed ? -14 - trav - w / 2 - 5 : -7 - trav - w / 2, lo = xa - w / 2 - (hubbed ? 4 : 1.5), hi = xa + trav + w / 2 + (hubbed ? 4 : 1.5), wr = hi - lo, X1 = (lo + hi) / 2, zo = 30, zi = 22, ro = hubbed ? 34 : 28.5, ri = 19;
      const wg = new Geo(); teeth(wg, zo, ro, wr, { twist: kap * wr, x: X1, ro: ro + 6.5 }); if (hubbed) turned(wg, [[lo - 5, 9], [lo - 5, ro + 6], [lo, ro + 6.5], [lo, 9]], 72); K.put(X.W, wg, cut(k, 'wheel', 'lay', -8, 118));
      const cg = new Geo(); teeth(cg, zi, ri, wr, { twist: -kap * wr, x: X1, bore: 8 }); turned(cg, [[hi, 8], [hi, 14], [12, 14], [12, 8]], 40); if (hubbed) turned(cg, [[lo - 9, 0], [lo - 9, 7.5], [lo - 7, 9], [hi, 9], [hi, 0]], 30); K.put(X.cam, cg, K.mat('cam', 'gear', '')).rotation.x = kap * (2 * xa - 2 * X1);
      const sl = K.node('sl_' + k, null, 0, X.z0), a = new Geo(), mid = (ro + ri) / 2 + .4; teeth(a, zo, ro, w, { twist: kap * w, bore: mid }); K.put(sl, a, cut(k, 'piston', 'brass', hubbed ? 20 : 34, 118)); const b = new Geo(); teeth(b, zi, ri, w, { twist: -kap * w, ro: mid }); K.put(sl, b, cut(k, 'piston', 'gold', hubbed ? 20 : 34, 118));
      let P = null, pos = null; if (!hubbed) { const f = new Geo(); turned(f, [[-w / 2 - 5, 9], [-w / 2 - 5, mid + 1], [-w / 2, mid + 3], [-w / 2, ri + 2.6], [-w / 2 - 2, ri], [-w / 2 - 2, 9]], 60); K.put(sl, f, cut(k, 'piston', 'brass', 34, 118)); P = cylinder(X, lo - 8, trav, xa - w / 2 - 1.5); const br = new Geo(); for (let i = 0; i < 9; i++) { const q = new T.SphereGeometry(1.9 * U, 14, 10); q.translate((xa - w / 2 - 3.5) * U, Math.cos(i * 40 * D) * 8.6 * U, Math.sin(i * 40 * D) * 8.6 * U); br.add(q); } K.put(P.M, br, K.mat('piston', 'steel', '')); }
      else { const O = new T.Group(); O.position.z = X.z0 * U; K.root.add(O); const A = pool(K, O, ri + 1, ro - 1.4), B = pool(K, O, ri + 1, ro - 1.4); const hb = new Geo(); tube(hb, hi, hi + 4, 9.5, ro + 6.5, 1, 72); K.put(X.W, hb, cut(k, 'wheel', 'lay', -8, 118)); pos = { A: A.m, B: B.m, set(s) { A.set(lo + .1, xa + s - w / 2 - .1); B.set(xa + s + w / 2 + .1, hi - .1); } }; }
      const Q = P || pos; H[k] = { A: Q.A, B: Q.B, P: Q, lo, set(e, w0) { const s = e * trav; sl.turn(w0 + kap * (xa - X1) + kap * s); sl.g.position.x = (xa + s) * U; Q.set(s); } }; return { lo, hi, P };
    }
    /* high pressure: the shaft itself carries the slanting teeth (in the wheel) and straight ones (in the cam) */
    function splined(X) {
      const k = X.k, trav = X.Rc * RATE, d = X.d, kap = d * X.Rc * D / trav, w = 17, lo = -16 - trav - w, hi = -7, wr = hi - lo, X1 = (lo + hi) / 2, xa = lo + 2 + w / 2, z = 20, r = 18.5, rs = 11.5, zs = 16, sx = xa + w / 2 + 16;
      const wg = new Geo(); teeth(wg, z, r, wr, { twist: kap * wr, x: X1, ro: r + 7.5 }); K.put(X.W, wg, cut(k, 'wheel', 'lay', -8, 118)); const cg = new Geo(), c1 = sx + trav + 16; teeth(cg, zs, rs, c1 - 9, { x: (c1 + 9) / 2, ro: 18.5 }); K.put(X.cam, cg, cut(k, 'cam', 'steel', -8, 118));
      const sh = K.node('sh_' + k, null, 0, X.z0), a = new Geo(); teeth(a, z, r, w, { twist: kap * w, x: 0, bore: 5 }); const q = K.put(sh, a, K.mat('piston', 'brass', '')); q.rotation.x = 0; const b = new Geo(); teeth(b, zs, rs, 20, { x: sx - xa, bore: 0 }); turned(b, [[w / 2, 0], [w / 2, 8.5], [sx - xa - 10, 8.5], [sx - xa - 10, 0]], 30); turned(b, [[-w / 2 - 7, 0], [-w / 2 - 7, 11], [-w / 2, 11], [-w / 2, 0]], 30); const bm = K.put(sh, b, K.mat('piston', 'gold', ''));
      const P = cylinder(X, lo - 10, trav, xa - w / 2 - 7); H[k] = { A: P.A, B: P.B, P, lo, set(e, w0) { const s = e * trav; sh.turn(w0 + d * e * X.Rc * D); q.rotation.x = kap * (xa - X1); bm.rotation.x = 0; sh.g.position.x = (xa + s) * U; P.set(s); } }; return { lo, hi, P };
    }
    /* vanes in chambers: the outer ring turns with the chain, the inner part with the cam */
    function rotor(X) {
      const k = X.k, d = X.d, n = spec.vanes || 4, cell = 360 / n, rg = X.Rc, vw = n > 4 ? 10 : 15, web = cell - rg - vw, x0 = -38, x1 = -9, r0 = 21, r1 = 37, ro = 45, A = (q) => d * q * D, hs = new Geo(); tube(hs, x0, x1, r1, ro, 1, 90); K.put(X.W, hs, K.mat('wheel', 'gear', '')); const wb = new Geo(); for (let i = 0; i < n; i++) slice(wb, x0 + .3, x1, r0 + .3, r1 + .3, A(i * cell), A(i * cell + web)); K.put(X.W, wb, K.mat('wheel', 'gear', '')); const bk = new Geo(); turned(bk, [[x1, 10], [x1, ro], [x1 + 4, ro], [x1 + 4, 10]], 80); K.put(X.W, bk, K.mat('wheel', 'dark', ''));
      const bo = new Geo(); for (let i = 0; i < n; i++) { const a = A(i * cell + web / 2), q = new T.CylinderGeometry(3 * U, 3 * U, 4 * U, 6); q.rotateZ(PI / 2); q.translate((x0 - 3) * U, Math.cos(a) * 30 * U, Math.sin(a) * 30 * U); bo.add(q); } K.put(X.W, bo, K.mat('wheel', 'dark', ''));
      const cv = new T.Mesh((() => { const g = new Geo(); tube(g, x0 - 2.2, x0 - .4, 12, ro, .4, 80); return g.build(); })(), K.glass()); cv.renderOrder = 8; cv.frustumCulled = false; X.W.g.add(cv); K.ghosts.push({ o: 1, set: (v) => { cv.material.uniforms.k.value = .3 * v; } });
      const rt = new Geo(); tube(rt, x0 + .5, x1 - .4, 9.4, r0, .6, 72); for (let i = 0; i < n; i++) slice(rt, x0 + .5, x1 - .4, r0 - .5, r1 - .5, A(i * cell + web), A(i * cell + web + vw)); K.put(X.cam, rt, K.mat('piston', 'blue', '')); const tp = new Geo(); for (let i = 0; i < n; i++) slice(tp, x0 + .3, x1 - .3, r1 - 1.6, r1 - .05, A(i * cell + web + vw * .36), A(i * cell + web + vw * .64)); K.put(X.cam, tp, K.mat('piston', 'dark', ''));
      const nk = new Geo(); turned(nk, [[x1 - 1, 0], [x1 - 1, 9.4], [11, 9.4], [11, 0]], 40); K.put(X.cam, nk, K.mat('cam', 'gear', ''));
      // the chambers: a pattern slice whose two ends the picture moves
      const mk = () => { const g = new T.BufferGeometry(), P = [], N = [], B = [], ix = [], M = 10; for (let i = 0; i < n; i++) { const base = A(i * cell), face = (f) => { const s = P.length / 3; for (let j = 0; j <= M; j++) f(j / M).forEach(([x, r, nx, nr]) => { P.push(x * U, r * U, j / M); N.push(nx, nr, 0); B.push(base); }); for (let j = 0; j < M; j++) ix.push(s + j * 2, s + j * 2 + 1, s + j * 2 + 2, s + j * 2 + 1, s + j * 2 + 3, s + j * 2 + 2); }; face(() => [[x0 + .7, r0 + .2, -1, 0], [x0 + .7, r1 - .2, -1, 0]]); face(() => [[x0 + .7, r1 - .2, 0, 1], [x1 - .4, r1 - .2, 0, 1]]); } g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('base', new T.Float32BufferAttribute(B, 1)); g.setIndex(ix); const m = oil(K, 0, true), q = new T.Mesh(g, m); q.renderOrder = 3; q.frustumCulled = false; X.W.g.add(q); return m; }; const cA = mk(), cB = mk();
      // channels that bring the oil from the middle to both sides of every vane
      const ch = (off, w) => { const m = oil(K); for (let i = 0; i < n; i++) { const g = new Geo(); slice(g, x0 + .1, x0 + .5, 9.5, r0 + .1, A(i * cell + web + off), A(i * cell + web + off + w)); const q = new T.Mesh(g.build(), m); q.renderOrder = 5; q.frustumCulled = false; X.cam.g.add(q); } return m; }; const hA = ch(-2, 7), hB = ch(vw - 5, 7);
      // the pin that locks the unit while there is no pressure
      let pin = null; if (spec.pin) { const pa = A(web + vw / 2), at0 = X.rest, lock = pa, pg = new Geo(); tube(pg, x0 - 5, x0 + 12, 0, 3.6, 1, 24); pin = K.put(X.cam, pg, K.mat('pin', 'gold', 'pin'), 0, Math.cos(lock) * 29, Math.sin(lock) * 29); const hl = new Geo(); tube(hl, x0 - 6, x0 - 2.4, 4, 7, .5, 30); const ha = lock + A(at0 * rg); K.put(X.W, hl, K.mat('pin', 'gold', ''), 0, Math.cos(ha) * 29, Math.sin(ha) * 29); }
      // the spring that helps one way
      if ((spec.spring || '').includes(k)) { class Q extends T.Curve { getPoint(t) { const a = t * 3.4 * TAU * d, r = mix(12.5, 19.5, t); return V3(x0 - 4, Math.cos(a) * r, Math.sin(a) * r); } } const m = new T.Mesh(new T.TubeGeometry(new Q(), 150, 1.05 * U, 8), K.mat('spring', 'alu', '')); m.frustumCulled = false; X.W.g.add(m); }
      const b2 = new Geo(); if (spec.central) { turned(b2, [[x0 - 7, 7.4], [x0 - 7, 11], [x0 - 1, 12], [x0 + .4, 12], [x0 + .4, 9.2], [x1, 9.2], [x1, 7.4]], 40); K.put(X.cam, b2, cut(k, 'valve', 'alu', -20, 112)); } else { turned(b2, [[x0 - 6, 0], [x0 - 6, 9], [x0 - 5, 10], [x0, 10], [x0, 0]], 6); K.put(X.cam, b2, K.mat('piston', 'dark', '')); }
      H[k] = { A: cA, B: cB, more: [[hA, 0], [hB, 1]], lo: x0, set(e) { const v = web + e * rg; cA.uniforms.a0.value = A(web); cA.uniforms.a1.value = A(Math.max(v, web + .4)); cB.uniforms.a0.value = A(Math.min(v + vw, cell - .4)); cB.uniforms.a1.value = A(cell); }, lock(v) { if (pin) pin.position.x = (1 - v) * 9 * U; } }; return { lo: x0, hi: x1 + 4 };
    }
    const E = {}; for (const k of ['i', 'e']) { const X = sides[k]; if (X.moves) E[k] = vane ? rotor(X) : hub ? sleeve(X, true) : cup ? sleeve(X) : splined(X); }

    // ---- chain wheels, chain or gears between the cams
    const rows = spec.drive === 'two-e' ? { e: [0, 11], i: [11] } : spec.drive === 'two-i' ? { i: [0, 11], e: [11] } : geared ? { i: [0] } : { i: [0], e: [0] };
    for (const k of ['i', 'e']) { const X = sides[k], b = X.moves ? (vane ? 26 : hub ? 24 : 16.5) : 9, g = new Geo(), xs = inCam || !X.moves ? 0 : 0; (rows[k] || []).forEach((x) => sprocket(g, Z, R, 4.4, x + xs, b)); turned(g, [[-6, b], [-6, 33], [rows[k] && rows[k].length > 1 ? 14 : 5, 33], [rows[k] && rows[k].length > 1 ? 14 : 5, b]], 60); K.put(X.W, g, K.mat('wheel', 'lay', '')); if (!X.moves) { const h = new Geo(); turned(h, [[-14, 0], [-14, 9], [-10, 10], [-6, 14], [-6, 0]], 6); turned(h, [[-6, 0], [-6, 14], [12, 14], [12, 0]], 40); K.put(X.cam, h, K.mat('cam', 'dark', '')); }
      // a mark on the wheel and one on the cam: in line at rest, apart when VANOS has moved the cam
      if (X.moves) { const mk = (n, r0, r1, x, rot) => { const q = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ color: n ? 0xffffff : 0x9fd0ff, toneMapped: false, transparent: true, side: T.DoubleSide })); q.scale.set((r1 - r0) * U, 2.4 * U, 1); const h = new T.Group(); q.rotation.set(0, PI / 2, PI / 2); q.position.set(x * U, (r0 + r1) / 2 * U, 0); h.add(q); h.rotation.x = rot; return h; }; void mk; } }
    if (geared) { for (const k of ['i', 'e']) { const X = sides[k], g = new Geo(); teeth(g, 48, Z0, 9, { bore: vane ? 45 : 30, x: vane ? -18 : 14 }); const q = K.put(X.W, g, K.mat('wheel', 'gear', '')); if (k === 'e') q.rotation.x = PI / 48 + 0; } }
    const chains = []; {
      const p = TAU * R / Z, bot = -150, look = (l) => { const m = K.mat('wheel', l, 'chain', false); if (!m.userData.fade) { m.userData.fade = 1; m.onBeforeCompile = (s) => { s.vertexShader = 'varying float fy;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvec4 wq=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwq=instanceMatrix*wq;\n#endif\nfy=(modelMatrix*wq).y;'); s.fragmentShader = 'varying float fy;\n' + s.fragmentShader.replace('#include <output_fragment>', '#include <output_fragment>\nfloat fk=smoothstep(-1.4,-.5,fy);if(fk<.02)discard;gl_FragColor.a*=fk;'); }; m.customProgramCacheKey = () => 'fade'; } return m; };
      /* a chain over some wheels: pieces of [length, point at that length] */
      const lay = (x, segs, closed) => { const L = segs.reduce((a, s) => a + s.L, 0), n = Math.floor(L / p), plate = (h) => { const s = new T.Shape(), r = 3.5, q = p / 2; s.absarc(-q * U, 0, r * U, PI / 2, PI * 1.5, false); s.absarc(q * U, 0, r * U, -PI / 2, PI / 2, false); const g = new Geo(); [-h, h - 1.1].forEach((e) => { const u = new T.ExtrudeGeometry(s, { depth: 1.1 * U, bevelEnabled: false, curveSegments: 8 }); u.translate(0, 0, e * U); g.add(u); }); return g; }; const inn = plate(3.6), out = plate(4.9); [-.5, .5].forEach((q) => { const c = new T.CylinderGeometry(2.5 * U, 2.5 * U, 5 * U, 14); c.rotateX(PI / 2); c.translate(q * p * U, 0, 0); inn.add(c); const e = new T.CylinderGeometry(1.5 * U, 1.5 * U, 11 * U, 10); e.rotateX(PI / 2); e.translate(q * p * U, 0, 0); out.add(e); }); const N = Math.ceil(n / 2) + 1, I = [inn, out].map((g, i) => { const m = new T.InstancedMesh(g.build(), look(i ? 'steel' : 'gear'), N); m.frustumCulled = false; K.root.add(m); return m; }); const pt = (s) => { if (closed) s = ((s % L) + L) % L; for (const q of segs) { if (s <= q.L) return q.at(Math.max(0, s)); s -= q.L; } return segs[segs.length - 1].at(segs[segs.length - 1].L); }, O = new T.Object3D(); const k = closed ? L / Math.round(L / p / 2) / 2 : p, cnt = closed ? Math.round(L / k) : n;
        chains.push((run) => { const s0 = ((run % (2 * k)) + 2 * k) % (2 * k); I.forEach((m, j) => { let c = 0; for (let i = j; i < cnt && c < N; i += 2) { const a = pt(s0 + i * k), b = pt(s0 + (i + 1) * k); O.position.set(x * U, (a[0] + b[0]) / 2 * U, (a[1] + b[1]) / 2 * U); O.rotation.set(-Math.atan2(b[0] - a[0], b[1] - a[1]), -PI / 2, 0, 'YXZ'); const ang = Math.atan2(b[0] - a[0], b[1] - a[1]); O.quaternion.setFromAxisAngle(new T.Vector3(1, 0, 0), -ang).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), -PI / 2)); O.updateMatrix(); m.setMatrixAt(c++, O.matrix); } for (; c < N; c++) { O.scale.setScalar(0); O.position.set(0, 0, 0); O.updateMatrix(); m.setMatrixAt(c, O.matrix); O.scale.setScalar(1); } m.instanceMatrix.needsUpdate = true; }); }); };
      const line = (a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); return { L, at: (s) => [mix(a[0], b[0], s / L), mix(a[1], b[1], s / L)] }; }, arc = (z, a0, a1) => ({ L: R * Math.abs(a1 - a0), at: (s) => { const a = a0 + s / R; return [R * Math.cos(a), z + R * Math.sin(a)]; } });
      const over = (x, a, b) => lay(x, [line([bot, a - R], [0, a - R]), ...(a === b ? [arc(a, -PI / 2, PI / 2)] : [arc(a, -PI / 2, 0), line([R, a], [R, b]), arc(b, 0, PI / 2)]), line([0, b + R], [bot, b + R])]);
      if (spec.drive === 'two-e') { over(0, -Z0, -Z0); lay(11, [arc(-Z0, -PI, 0), line([R, -Z0], [R, Z0]), arc(Z0, 0, PI), line([-R, Z0], [-R, -Z0])], true); } else if (spec.drive === 'two-i') { over(0, Z0, Z0); lay(11, [arc(-Z0, -PI, 0), line([R, -Z0], [R, Z0]), arc(Z0, 0, PI), line([-R, Z0], [-R, -Z0])], true); } else if (geared) over(0, Z0, Z0); else over(0, -Z0, Z0);
    }

    // ---- oil supply: line in, valve, lines to both sides, drain
    const VV = {}, front = Math.min(...Object.values(E).map((e) => e.P ? e.P.l : e.lo));
    for (const k in E) {
      const X = sides[k], up = k === 'i' ? 1 : -1, h = H[k], z = X.z0; let L;
      if (spec.central) {
        // the slide sits in the bolt in the middle of the unit; a solenoid in the cover pushes it
        const G = new T.Group(); G.position.z = z * U; K.root.add(G); const c = new Geo(); turned(c, [[-86, 0], [-86, 17], [-84, 19], [-58, 19], [-56, 17], [-56, 5], [-59, 5], [-59, 16], [-83, 16], [-83, 0]], 48); K.put(G, c, cut(k, 'valve', 'dark', -8, 118)); const w = new Geo(); for (let i = 0; i < 8; i++) [9.6, 12.6].forEach((r) => tube(w, -81.5 + i * 2.7, -79 + i * 2.7, r - 1.3, r + 1.3, .8, 40)); K.put(G, w, cut(k, 'valve', 'copper', -8, 118, 'coil' + k)); const s = new T.Group(); G.add(s); const sg = new Geo(); turned(sg, [[-79, 0], [-79, 7], [-62, 7], [-62, 2.6], [-41, 2.6], [-41, 7], [-34, 7], [-34, 3], [-27, 3], [-27, 7], [-20, 7], [-20, 3], [-12, 3], [-12, 0]], 36); K.put(s, sg, K.mat('valve', 'steel', 'spool'));
        VV[k] = { set(v, on) { s.position.x = (v * .5 + .5) * 5 * U; K.glow['coil' + k + '#' + k + '-8118'] = on; } }; const sup = pipe(K, K.root, [[70, -44 * up, z + 40], [44, -46 * up, z + 26], [26, -38 * up, z + 8], [23, -21.5 * up, z]]), inn = pipe(K, X.cam, [[23, 0, 0], [6, 0, 0], [-20, 0, 0]], 4.6); sup.uniforms.fade.value = 1.6; L = { p: [sup, inn], a: [], b: [], t: [] };
      } else {
        const sx = inCam ? 20 : (h.P.inA + h.P.inB) / 2, sy = inCam ? -up * 74 : -up * 70, v = VV[k] = solenoid(X, sx, sy, z, up, k), q = v.port, mid = sy + up * 26; const ia = inCam ? [17, -up * 16.5, z] : [h.P.inA, -up * 26, z], ib = inCam ? [29, -up * 16.5, z] : [h.P.inB, -up * 26, z];
        const st = spec.store && k === 'i' ? [[sx + 8, sy - 27, z], [-46, sy - 27, z]] : [[sx + 30, sy - up * 24, z + 30], [sx + 62, sy - up * 24, z + 44]]; L = { a: [pipe(K, K.root, [q.a, [q.a[0], mid, z], [ia[0], mid + up * 8, z], ia])], b: [pipe(K, K.root, [q.b, [q.b[0], mid, z], [ib[0], mid + up * 8, z], ib])], p: [pipe(K, K.root, [q.p, [q.p[0], q.p[1] - up * 9, z + 2], [(q.p[0] + st[0][0]) / 2, st[0][1], (z + st[0][2]) / 2], ...st].reverse(), 3)].map((m) => { m.uniforms.fade.value = spec.store && k === 'i' ? 0 : 1.6; return m; }), t: [pipe(K, K.root, [q.t, [q.t[0] + 2, q.t[1] - up * 7, z], [q.t[0] + 9, q.t[1] - up * 14, z - 6]], 2.3)] };
        if (inCam) { L.a.push(pipe(K, X.cam, [[17, 0, 5], [0, 0, 5], [-36, 0, 5]], 2.2)); L.b.push(pipe(K, X.cam, [[29, 0, -5], [0, 0, -5], [-36, 0, -5]], 2.2)); }
        if (spec.store && k === 'i') { const g = new Geo(); turned(g, [[-50, 0], [-50, 6], [-45, 7], [-41, 15], [-38, 16.5], [16, 16.5], [22, 13], [24, 0]], 48); K.put(K.root, g, K.mat('store', 'blue', ''), 0, sy - 27, z); }
      }
      h.lines = L;
    }
    // the outline of the housing in front of the engine
    if (!inCam) { const Q = Object.keys(E), l = Math.min(...Q.map((k) => H[k].P.l)) - 12, r = Math.max(...Q.map((k) => E[k].lo)) - 5, c = []; Q.forEach((k) => { const z = zc(k), s = k === 'i' ? -1 : 1; c.push([0, z, 36], [s * 70, z, 19]); }); K.house([{ x: l, c: c.map((q) => [q[0], q[1], q[2] - 4]) }, { x: l + 5, c }, { x: r, c }], null, [0, 2], .2); }

    // ---------- what the engine asks for. Our own simple rule, not BMW's table
    function wish(k, n) {
      const X = sides[k]; if (!X.moves) return X.rest; if (n <= 0) return X.rest; const top = spec.top, idle = 1 - ease((n - 1000) / 700);
      if (k === 'i') { if (spec.steps) return n > 1300 && n < 5000 ? 1 : 0; const hi = ease((n - top * .5) / (top * .42)), full = C.load === 'full'; return clamp((1 - idle) * mix(full ? 1 : .85, full ? .12 : .3, hi), 0, 1); }
      const hi = ease((n - top * .45) / (top * .35)), late = (C.load === 'full' ? .35 : .9) * (1 - idle) * mix(1, .1, hi); return 1 - late;
    }
    function step(dt, target, slow) {
      S.rpm = target; const f = 6 * D * dt / slow; S.a = (S.a + target * f / D) % 720; const c = S.a, w = c / 2 * D; chainA += target * f / 2; flow += dt; demo += dt;
      for (const k in sides) {
        const X = sides[k], n = k === 'i' ? 'eI' : 'eE'; if (X.moves) {
          let to = C.demo ? (Math.floor(demo / 4.2) % 2 ? X.rest : 1 - X.rest) : C.auto ? wish(k, target) : C[k]; if (spec.steps) to = to > .5 ? 1 : 0; const e = S[n], err = to - e, need = Math.abs(err) > .004 ? Math.sign(err) * clamp(Math.abs(err) * 9, .12, 1) : 0, off = C.auto && !C.demo && target <= 0 && Math.abs(e - X.rest) < .01; S['lock' + n[1]] += ((off ? 1 : 0) - S['lock' + n[1]]) * (1 - Math.exp(-dt * 7)); const held = S['lock' + n[1]] > .25 && to !== e;
          S.u[k] += (need - S.u[k]) * (1 - Math.exp(-dt * 9)); const v = held ? 0 : clamp(S.u[k], -1, 1) * dt / 2.4, nx = clamp(e + v, 0, 1); S[n] = Math.abs(err) < .012 && (err === 0 || Math.sign(err) !== Math.sign(to - nx) || Math.abs(err) < .004) ? to : nx; S.cmd[k] = to; const q = S.u[k], rest = target <= 0 && C.auto && !C.demo, still = spec.steps ? (e > .5 ? 1 : -1) : 0, h = H[k], push = Math.abs(q) > .06 ? Math.sign(q) : still, pa = rest ? .06 : push > 0 ? 1 : push < 0 ? .06 : .42, pb = rest ? .06 : push < 0 ? 1 : push > 0 ? .06 : .42; const vis = spec.steps ? (Math.abs(q) > .06 ? Math.sign(q) : still) : clamp(q * 1.6, -1, 1); S['s' + k] = (S['s' + k] || 0) + (vis - (S['s' + k] || 0)) * (1 - Math.exp(-dt * 10));
          VV[k].set(S['s' + k], rest ? 0 : spec.steps ? (to !== X.rest ? 1 : 0) : clamp(.45 + .55 * (X.rest ? -q : q), 0, 1)); h.A.userData.to = pa; h.B.userData.to = pb; (h.more || []).forEach(([m, i]) => { m.userData.to = i ? pb : pa; }); const run = Math.abs(q) > .06 ? Math.sign(q) * Math.min(1, Math.abs(q) + .3) : 0; h.lines.a.forEach((m) => { m.userData.to = pa; m.userData.v = run; }); h.lines.b.forEach((m) => { m.userData.to = pb; m.userData.v = -run; }); h.lines.p.forEach((m) => { m.userData.to = rest ? .08 : .85; m.userData.v = Math.abs(run); }); h.lines.t.forEach((m) => { m.userData.to = run ? .28 : .08; m.userData.v = Math.abs(run); }); if (h.lock) h.lock(S['lock' + n[1]]);
          h.set(S[n], X.d * w);
        }
        X.W.turn(X.d * w); X.cam.turn(X.d * w + X.d * S[n] * X.Rc * D); const l = X.lift(c); S['l' + k.toUpperCase()] = l; X.lv.forEach((q) => q(l)); S['p' + k.toUpperCase()] = X.peak(S[n]);
      }
      K.glow.sense = target > 0 && (sides.i.cam.a / TAU % 1) < .2 ? .6 : 0; chains.forEach((q) => q(chainA * R));
      const I = sides.i, X2 = sides.e; S.open = S.pI - I.dur / 2; S.shut = S.pE + X2.dur / 2; S.both = Math.max(0, S.shut - S.open); S.spI = S.pI - 360; S.spE = 360 - S.pE;
    }
    const F = (parts, cam) => ({ parts, cam }), un = (Math.max(...Object.values(E).map((e) => e.hi)) + front) / 2, both = E.i && E.e, uz = both ? 0 : E.i ? Z0 : -Z0, L0 = front - 12, vx = inCam ? (spec.central ? -40 : 0) : un;
    const all = { t: [(L0 + 150) / 2 + 4, inCam ? -22 : -24, 0], az: vane ? -52 : -46, el: 22, w: inCam ? 300 : 340, h: inCam ? 262 : 292 };
    return {
      step, sides, S, C, fast: () => Z * S.rpm / 120, select() { }, snap() { step(.0001, S.rpm, 60); }, state: () => S, mode(m) { if (m.demo && !C.demo) demo = 0; Object.assign(C, m); }, wish: (k, n) => wish(k, n),
      after(dt, focus) { const k = 1 - Math.exp(-dt * 6), p = focus && FC[focus] ? FC[focus].parts : null; K.oils.forEach((m) => { const u = m.userData, on = !p || p.includes(u.part); m.uniforms.p.value += (u.to - m.uniforms.p.value) * k; m.uniforms.o.value += ((on ? 1 : .1) - m.uniforms.o.value) * k; m.uniforms.f.value = (m.uniforms.f.value + u.v * dt * 1.5) % 64; }); upd.forEach((q) => q(dt, p)); },
      views: { all }, focus: FOCUS()
    };
    function FOCUS() {
      const mid = [un + 6, 0, uz], wide = both ? (vane ? 226 : 250) : 170; return (FC = {
        wheel: F(['wheel'], { t: [0, -14, 0], az: -58, el: 18, w: 300, h: 236 }), unit: F(['piston', 'wheel', 'cam'], { t: [mid[0] + 8, 0, uz], az: vane ? -66 : -30, el: vane ? 14 : 30, w: wide, h: both ? 190 : 140 }), piston: F(['piston', 'oil', 'house'], { t: mid, az: vane ? -70 : -34, el: vane ? 12 : 26, w: wide, h: both ? 190 : 150 }), valve: F(['valve', 'oil'], spec.central ? { t: [-46, 0, 0], az: -36, el: 16, w: 210, h: 170 } : { t: [vx - 4, both ? 0 : -34, uz], az: -30, el: 16, w: both ? 260 : 200, h: both ? 230 : 180 }), oil: F(['oil', 'piston', 'valve'], { t: [un + 6, both ? 0 : -24, uz], az: vane ? -62 : -36, el: 20, w: 270, h: 225 }),
        cam: F(['cam', 'piston'], { t: [40, -4, uz * .6], az: -44, el: 24, w: 260, h: 190 }), valves: F(['valves', 'cam'], { t: [84, -42, 0], az: -50, el: 14, w: 210, h: 190 }), sensor: F(['sensor', 'cam'], { t: [126, 10, 0], az: 34, el: 20, w: 210, h: 170 }), pin: F(['pin', 'piston', 'spring'], { t: [mid[0] - 10, 0, uz], az: -76, el: 8, w: wide, h: both ? 190 : 130 }), spring: F(['spring', 'piston'], { t: [mid[0] - 10, 0, uz], az: -76, el: 8, w: wide, h: both ? 190 : 130 }), store: F(['store', 'valve', 'oil'], { t: [un - 6, -20, 20], az: -26, el: 12, w: 270, h: 240 })
      });
    }
  };

  // ---------- the section on the engine page: controls, the chart of the valve lift, and the steps that light up their part
  const SAY = {
    off: ['The engine stands still', () => 'There is no oil pressure. The cams go back to their rest position' + ' and wait for the next start.'],
    idle: ['Idle', (m) => (m.e[0] === m.e[1] ? 'The intake cam stands late' : 'The intake cam stands late, the exhaust cam early') + '. The valves are hardly open together, so little burnt gas comes back and the engine runs smoothly.'],
    part: ['Part load', (m) => (m.e[0] === m.e[1] ? 'The intake cam goes early. Its valves shut sooner, so less of the fresh charge is pushed back out: more torque.' : 'The intake cam goes early, the exhaust cam late. Some burnt gas stays in the cylinder: that saves fuel and keeps the exhaust cleaner.')],
    full: ['Full power from low revs', (m) => 'The intake cam goes early. Its valves shut soon after the piston has turned, so the fresh charge cannot flow back: more torque.' + (m.e[0] === m.e[1] ? '' : ' The exhaust cam moves less.')],
    high: ['High revs', () => 'The intake cam goes back towards late. The air now flows so fast that it still fills the cylinder while the piston already rises: more power.'],
    hand: ['By hand', () => 'You turn the cams. Watch the coloured area: the later the exhaust valves shut and the sooner the intake valves open, the longer both are open.']
  };
  function page(units, calm) {
    const root = document.getElementById('vanos'), $ = (q) => root.querySelector(q), $$ = (q) => [...root.querySelectorAll(q)], text = (q, t) => { const n = typeof q === 'string' ? $(q) : q; if (n.textContent !== t) n.textContent = t; };
    const modes = $$('[data-vmode]'), tabs = $$('[data-vunit]'), cams = $$('[data-cam]').map((l) => ({ k: l.dataset.cam, l, r: l.querySelector('input'), b: l.querySelector('b') })), rev = $('#vnpanel .rev input'), runB = $('#vnrun'), chart = $('#vnchart'), NS = 'http://www.w3.org/2000/svg';
    let u = 0, m = units[0], api = null, run = !calm, mode = 'idle', auto = true, tour = !calm, step = '', wait = 0, clock = 0, seen = false, held = null, draw = null, keep = null;
    const speed = () => ({ idle: 800, part: Math.round(m.top * .38 / 100) * 100, full: Math.round(m.top * .33 / 100) * 100, high: Math.round(m.top * .93 / 100) * 100 }[mode]);

    // ---- the chart: 540 degrees of the crank round the moment the piston is at the top between exhaust and intake
    function plot() {
      const H = 200, top = Math.max(m.li, m.le) * 1.12, y = (l) => (H - l / top * (H - 6)).toFixed(1), curve = (L, dur, c) => { let s = ''; for (let i = 0; i <= 60; i++) { const q = i / 30 - 1; s += (i ? 'L' : 'M') + (c + q * dur / 2).toFixed(1) + ' ' + y(lift(q, L)); } return s; }, el = (n, a) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); return e; };
      chart.textContent = ''; const svg = el('svg', { viewBox: '-270 0 540 ' + H, preserveAspectRatio: 'none', 'aria-hidden': 'true' }); [-180, 0, 180].forEach((x) => svg.append(el('path', { class: 'top', d: `M${x} 0V${H}` }))); const over = el('path', { class: 'over' }), I = '#5b9fff', E = '#c2a878', ci = curve(m.li, m.di, 0), ce = curve(m.le, m.de, 0); svg.append(over);
      if (m.i[0] !== m.i[1]) svg.append(el('path', { class: 'was', d: ci, stroke: I, transform: `translate(${m.i[0]} 0)` })); if (m.e[0] !== m.e[1]) svg.append(el('path', { class: 'was', d: ce, stroke: E, transform: `translate(${-m.e[1]} 0)` })); const gi = el('path', { d: ci, stroke: I }), ge = el('path', { d: ce, stroke: E }); svg.append(ge, gi); chart.append(svg);
      const line = document.createElement('div'); line.className = 'fline'; const dot = [E, I].map((c) => { const d = document.createElement('i'); d.style.background = c; chart.append(d); return d; }); chart.append(line); let was = '';
      return (s) => {
        const a = s.spI, b = -s.spE, key = a.toFixed(1) + b.toFixed(1); if (key !== was) { was = key; gi.setAttribute('transform', `translate(${a.toFixed(2)} 0)`); ge.setAttribute('transform', `translate(${b.toFixed(2)} 0)`); const x0 = a - m.di / 2, x1 = b + m.de / 2; let d = ''; if (x1 > x0) { d = `M${x0} ${H}`; for (let i = 0; i <= 40; i++) { const x = mix(x0, x1, i / 40); d += `L${x.toFixed(1)} ${y(Math.min(lift((x - a) / (m.di / 2), m.li), lift((x - b) / (m.de / 2), m.le)))}`; } d += `L${x1} ${H}Z`; } over.setAttribute('d', d); text('#vnboth', x1 - x0 >= 1 ? `Both open for ${Math.round(x1 - x0)} degrees` : 'Never open together'); }
        let x = s.a - 360; const on = Math.abs(x) <= 270; line.style.opacity = on ? 1 : 0; line.style.left = ((x + 270) / 5.4).toFixed(2) + '%'; [s.lE, s.lI].forEach((l, i) => { const n = dot[i].style; n.opacity = on && l > .02 ? 1 : 0; n.left = line.style.left; n.top = (y(l) / H * 100).toFixed(2) + '%'; });
      };
    }
    function say(s) {
      const k = !auto ? 'hand' : s.rpm <= 0 ? 'off' : s.rpm < 1100 ? 'idle' : s.rpm > m.top * .78 ? 'high' : mode === 'full' ? 'full' : mode === 'high' ? 'full' : 'part'; text('#vnnow', SAY[k][0]); text('#vnsay', SAY[k][1](m));
    }
    function tick(e) {
      const s = e.state(), now = performance.now(), dt = Math.min(.1, (now - clock) / 1000); clock = now; draw(s); text('#vnslow', String(Math.round(e.slow())));
      cams.forEach((c) => { const v = s[c.k === 'i' ? 'eI' : 'eE'], sp = m[c.k], d = Math.round(Math.abs(sp[0] - sp[1]) * (c.k === 'i' ? v : 1 - v)); if (held !== c.k && auto) c.r.value = v * 100; text(c.b, d ? d + (c.k === 'i' ? '° sooner' : '° later') : 'at rest'); });
      if (!step) say(s);
      // the page shows the four states one after the other until somebody takes over
      if (tour && run && seen && !step) { wait += dt; if (wait > 7.5) { wait = 0; set(modes[(modes.findIndex((b) => b.dataset.vmode === mode) + 1) % modes.length].dataset.vmode); } }
      if (step === 'pin' && run) { wait += dt; if (wait > 4) wait = -4; e.run(wait < 0 ? 0 : 900); }
    }
    const go = () => { if (!api) return; api.mode({ auto, load: mode === 'full' || mode === 'high' ? 'full' : 'part', demo: ['unit', 'valve', 'piston', 'cam', 'valves', 'oil', 'store'].includes(step) }); api.run(run ? (step ? 900 : +rev.value) : 0); };
    const words = () => { text(runB, run ? 'Stop' : 'Run'); text('#vnrpm', (+rev.value).toLocaleString('en-US')); };
    function set(k) { mode = k; auto = true; rev.value = speed(); modes.forEach((b) => b.setAttribute('aria-pressed', b.dataset.vmode === k)); words(); go(); }
    function start() {
      const was = keep || (api && api.unit === u ? Object.assign({}, api.state()) : null); keep = null; if (api) api.dispose(); api = null; const old = $('#vncanvas'), c = old.cloneNode(); c.classList.remove('go'); old.replaceWith(c); m = units[u]; rev.max = m.top; cams.forEach((q) => { q.l.hidden = m[q.k][0] === m[q.k][1]; q.r.step = m.steps ? 100 : 1; }); draw = plot();
      api = window.Drive3D(c, Object.assign({}, m, { type: m.type, kind: 'vanos' }), { calm, top: m.top, onTick: tick }); clock = performance.now(); api.unit = u;
      if (was) for (const k of ['a', 'eI', 'eE']) api.state()[k] = was[k]; if (!auto) api.mode({ i: api.state().eI, e: api.state().eE }); go(); api.focus(step); api.snap(); c.classList.add('go'); draw(api.state());
      if (window.Again) window.Again('vanos', c, { drop: () => { keep = Object.assign({}, api.state()); api.dispose(); api = null; }, start });
    }
    const mine = () => { tour = false; };
    modes.forEach((b) => b.addEventListener('click', () => { mine(); if (!run) run = true; set(b.dataset.vmode); }));
    tabs.forEach((b) => b.addEventListener('click', () => { mine(); keep = null; u = +b.dataset.vunit; tabs.forEach((x) => x.setAttribute('aria-pressed', x === b)); $$('[data-vof]').forEach((x) => { x.hidden = +x.dataset.vof !== u; }); step = ''; start(); set(mode); watch(); }));
    runB.addEventListener('click', () => { mine(); run = !run; words(); go(); });
    rev.addEventListener('input', () => { mine(); run = true; if (auto) { const n = +rev.value, k = n < 1100 ? 'idle' : n > m.top * .78 ? 'high' : mode === 'full' ? 'full' : 'part'; mode = k; modes.forEach((b) => b.setAttribute('aria-pressed', b.dataset.vmode === k)); } words(); go(); });
    cams.forEach((c) => { c.r.addEventListener('input', () => { mine(); if (!api) return; if (auto) { const s = api.state(); auto = false; api.mode({ i: s.eI, e: s.eE }); modes.forEach((b) => b.setAttribute('aria-pressed', false)); } held = c.k; api.mode({ [c.k]: c.r.value / 100 }); go(); }); c.r.addEventListener('change', () => { held = null; }); });

    // ---- the step in the middle of the screen lights up its part
    let io = null;
    const pick = (a) => { const steps = $$('.wks'); steps.forEach((x) => x.setAttribute('aria-current', x === a)); const to = a ? a.dataset.lit : ''; if (to !== step) { step = to; wait = 0; if (api) { api.focus(step); go(); } } };
    function watch() { if (io) io.disconnect(); io = new IntersectionObserver((l) => { const e = l.find((x) => x.isIntersecting); if (e) pick(e.target.classList.contains('wks') ? e.target : null); }, { rootMargin: '-46% 0px -48% 0px' }); io.observe($('#vnpanel')); $$('[data-vof]:not([hidden]) .wks').forEach((x) => io.observe(x)); }
    $$('.wks').forEach((a) => a.querySelector('button').addEventListener('click', () => { pick(a); a.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'center' }); }));
    new IntersectionObserver((e) => { seen = e[0].isIntersecting; }, { threshold: .2 }).observe($('#vnpanel'));
    rev.max = m.top; rev.value = 800; words(); start(); watch(); window.Vanos3D.api = () => api;
  }
  window.Vanos3D = { lift, page };
})();
