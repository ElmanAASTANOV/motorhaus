/* VanosLine3D: the units that turn the cams, at their place on the running engine (mm). The section "VANOS" (vanos3d.js) shows the same parts alone and larger;
   both read data/vanos.json, use the same colours and follow the same rule. Needs THREE and Make3D (piston3d.js).
   split() runs before the timing drive is built: a cam that VANOS turns gets a wheel group `w` of its own, so wheel and cam can stand apart.
   attach() builds the units and gives back { step, delta, tint, weight, show, cam, state, set }.
   A unit has its own axes: x = 0 is the plane of the outer wheel, -x points away from the engine, angles go from "up" to +z. */
(function () {
  const T = window.THREE, U = 0.01, D = Math.PI / 180, PI = Math.PI, TAU = PI * 2; const { Geo, turned, tube, alongX, mtx, clamp, smooth, mix } = window.Make3D;
  const RATE = 25.25 / 30;                                // mm of travel for one degree of cam, from BMW's paper on the S85
  const LOOK = { steel: { color: 0xcdd3d6, roughness: .23 }, gear: { color: 0xa9b1b6, roughness: .38 }, lay: { color: 0x969da2, roughness: .34 }, alu: { color: 0xe2e6e8, roughness: .36 }, dark: { color: 0x33383c, roughness: .42, metalness: .9 }, brass: { color: 0xd9a441, roughness: .27 }, cast: { color: 0x8f979c, roughness: .5, metalness: .85 }, cut: { color: 0xdfe5e8, roughness: .34, metalness: .7 }, copper: { color: 0xd07a3c, roughness: .28 }, blue: { color: 0x4f7ea6, roughness: .5, metalness: .6 }, gold: { color: 0xc9b184, roughness: .29 }, plug: { color: 0x17191c, roughness: .6, metalness: .1 } };
  const moves = (v, k) => v[k][0] !== v[k][1];

  // ---------- shapes along x
  const at = (x, r, a) => [x, r * Math.cos(a), r * Math.sin(a)];
  function face(g, a, b, c, d, na, nb, nc, nd) { nb = nb || na; nc = nc || na; nd = nd || na; const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], w = (u[1] * v[2] - u[2] * v[1]) * na[0] + (u[2] * v[0] - u[0] * v[2]) * na[1] + (u[0] * v[1] - u[1] * v[0]) * na[2]; if (w >= 0) g.quad(a, b, c, d, na, nb, nc, nd); else g.quad(a, d, c, b, na, nd, nc, nb); }
  const lathe = (P, seg, o) => alongX(turned(P.map(([x, r]) => [r, x]), seg || 48, o).build());                        // [x, r]: outer wall towards +x, then inwards
  const ring = (x0, x1, r0, r1, bev, seg) => alongX(tube(r1, r0, x0, x1, seg || 56, bev).build());
  /* a slice of a ring between two angles */
  function slice(g, x0, x1, r0, r1, a0, a1) {
    if (a1 < a0) [a0, a1] = [a1, a0]; const n = Math.max(2, Math.ceil((a1 - a0) / .1)), o = (q, s) => [0, s * Math.cos(q), s * Math.sin(q)];
    for (let i = 0; i < n; i++) { const a = mix(a0, a1, i / n), b = mix(a0, a1, (i + 1) / n); face(g, at(x0, r1, a), at(x1, r1, a), at(x1, r1, b), at(x0, r1, b), o(a, 1), o(a, 1), o(b, 1), o(b, 1)); face(g, at(x0, r0, a), at(x1, r0, a), at(x1, r0, b), at(x0, r0, b), o(a, -1), o(a, -1), o(b, -1), o(b, -1)); [x0, x1].forEach((x) => face(g, at(x, r0, a), at(x, r1, a), at(x, r1, b), at(x, r0, b), [x === x0 ? -1 : 1, 0, 0])); }
    [[a0, -1], [a1, 1]].forEach(([a, s]) => face(g, at(x0, r0, a), at(x1, r0, a), at(x1, r1, a), at(x0, r1, a), [0, -s * Math.sin(a), s * Math.cos(a)])); return g;
  }
  /* teeth round a shaft (o.bore) or inside a sleeve (o.ro); kap = how far they lean, in radians for each mm. A tooth of the first meets a gap of the second at angle 0 */
  function teeth(g, z, rp, x0, x1, kap, o) {
    const m = 2 * rp / z, inner = o.ro != null, ra = rp + m * .9 + (inner ? .3 : 0), rf = rp - m * 1.05 + (inner ? .45 : 0), q = TAU / z, e = inner ? .025 : 0, P = [], n = Math.max(1, Math.ceil(Math.abs(kap) * (x1 - x0) / .14)), s = inner ? -1 : 1, mid = (x0 + x1) / 2;
    for (let i = 0; i < z; i++) [[rf, -.33 - e], [ra, -.13 - e], [ra, .13 + e], [rf, .33 + e]].forEach(([r, a]) => P.push([r, (i + a) * q]));
    for (let i = 0; i < P.length; i++) {
      const p = P[i], w = P[(i + 1) % P.length], wa = w[1] < p[1] - 1 ? w[1] + TAU : w[1], y0 = p[0] * Math.cos(p[1]), z0 = p[0] * Math.sin(p[1]), y1 = w[0] * Math.cos(wa), z1 = w[0] * Math.sin(wa); let ny = (z1 - z0) * s, nz = -(y1 - y0) * s; const l = Math.hypot(ny, nz) || 1; ny /= l; nz /= l;
      for (let j = 0; j < n; j++) { const a = mix(x0, x1, j / n), b = mix(x0, x1, (j + 1) / n), ta = kap * (a - mid), tb = kap * (b - mid), N = (t) => [0, ny * Math.cos(t) - nz * Math.sin(t), ny * Math.sin(t) + nz * Math.cos(t)]; face(g, at(a, p[0], p[1] + ta), at(b, p[0], p[1] + tb), at(b, w[0], wa + tb), at(a, w[0], wa + ta), N(ta), N(tb), N(tb), N(ta)); }
      const rim = inner ? o.ro : o.bore || 0; [[x0, -1], [x1, 1]].forEach(([x, d]) => { const t = kap * (x - mid); face(g, at(x, p[0], p[1] + t), at(x, w[0], wa + t), at(x, rim, wa + t), at(x, rim, p[1] + t), [d, 0, 0]); });
    }
    if (inner) g.add(alongX(turned([[o.ro, x0], [o.ro, x1]], 72).build())); return g;
  }
  const hex = (r, h) => { const c = new T.CylinderGeometry(r * U, r * U, h * U, 6); c.rotateZ(PI / 2); return c; }, rod = (r, h, n) => { const c = new T.CylinderGeometry(r * U, r * U, h * U, n || 20); c.rotateZ(PI / 2); return c; };
  /* a plug on a solenoid: a neck, a rounded body, two ribs; it leans away from the engine. y = where the neck starts */
  function plug(x, y, up) { const g = new Geo(), s = new T.Shape(), a = 8.5 * U, b = 6 * U, r = 2.4 * U; s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.quadraticCurveTo(a, -b, a, -b + r); s.lineTo(a, b - r); s.quadraticCurveTo(a, b, a - r, b); s.lineTo(-a + r, b); s.quadraticCurveTo(-a, b, -a, b - r); s.lineTo(-a, -b + r); s.quadraticCurveTo(-a, -b, -a + r, -b);
    const box = (k, h, y0) => { const q = new T.ExtrudeGeometry(s, { depth: h * U, bevelEnabled: true, bevelSize: .6 * U, bevelThickness: .6 * U, bevelSegments: 2, curveSegments: 4 }); q.scale(k, k, 1); q.translate(0, 0, y0 * U); q.rotateX(-PI / 2); return q; }, L = mtx(x, Math.cos(up) * y, Math.sin(up) * y, up, 0, 0), lean = L.clone().multiply(mtx(0, 7, 0, 0, 0, 38 * D)); g.add(box(.8, 8, -2), L); g.add(box(1, 15, 1), lean); g.add(box(1.14, 2.2, 3), lean); g.add(box(1.14, 2.2, 11), lean); const c = new T.CylinderGeometry(2.6 * U, 3.4 * U, 7 * U, 14); c.translate(0, 19 * U, 0); g.add(c, lean); return g; }
  function coil(r, h, n, w) { const P = []; for (let i = 0; i <= n * 14; i++) { const t = i / n / 14, a = t * n * TAU, k = clamp((t - .08) / .84, 0, 1); P.push(new T.Vector3(h * k * U, Math.cos(a) * r * U, Math.sin(a) * r * U)); } return new T.TubeGeometry(new T.CatmullRomCurve3(P), Math.round(n * 20), w * U, 6); }

  // ---------- oil: it glows where the pressure is, light runs along where it flows (as in vanos3d.js)
  const VERT = { line: 'varying vec3 n,v;varying float s;uniform float L;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);v=normalize(-p.xyz);s=uv.x*L;gl_Position=projectionMatrix*p;}',
    cell: 'varying vec3 n,v;varying float s;uniform float a0,a1;attribute float base;void main(){float a=base+mix(a0,a1,position.z);vec3 q=vec3(position.x,position.y*cos(a),position.y*sin(a)),m=vec3(normal.x,normal.y*cos(a),normal.y*sin(a));vec4 p=modelViewMatrix*vec4(q,1.);n=normalize(normalMatrix*m);v=normalize(-p.xyz);s=0.;gl_Position=projectionMatrix*p;}' };
  const oilM = (L, cell) => { const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { fade: { value: 0 }, p: { value: .3 }, o: { value: 1 }, f: { value: 0 }, L: { value: L || 0 }, a0: { value: 0 }, a1: { value: 1 } }, vertexShader: cell ? VERT.cell : VERT.line, fragmentShader: 'uniform float p,o,f,L,fade;varying vec3 n,v;varying float s;void main(){float k=abs(dot(normalize(n),normalize(v)));vec3 c=mix(vec3(.10,.055,.02),vec3(1.,.36,.05),p);float b=L>0.?smoothstep(.45,1.,sin((s/1.-f)*6.2832)*.5+.5):0.;c=c*(.62+.5*(1.-k))+b*p*vec3(.75,.55,.28);gl_FragColor=vec4(c,o*(.42+.5*p)*(fade>0.?smoothstep(0.,fade,s):1.));}' }); m.userData = { to: .3, v: 0 }; return m; };
  const glassM = () => new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { c: { value: new T.Color(0x9fc3d8) }, k: { value: .3 } }, vertexShader: 'varying vec3 n,v;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}', fragmentShader: 'uniform vec3 c;uniform float k;varying vec3 n,v;void main(){float f=pow(1.-abs(dot(normalize(n),normalize(v))),2.2);gl_FragColor=vec4(c,(.06+f)*k);}' });

  /* What the engine asks for: 0 = late, 1 = early. Our own simple rule, not BMW's table; vanos3d.js has the same one (wish) */
  function wish(S, k, n, full) {
    const rest = k === 'i' ? 0 : 1; if (!moves(S, k) || n <= 0) return rest; const e = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }, idle = 1 - e((n - 1000) / 700);
    if (k === 'i') { if (S.steps) return n > 1300 && n < 5000 ? 1 : 0; const hi = e((n - S.top * .5) / (S.top * .42)); return clamp((1 - idle) * mix(mix(.85, 1, full), mix(.3, .12, full), hi), 0, 1); }
    return 1 - mix(.9, .35, full) * (1 - idle) * mix(1, .1, e((n - S.top * .45) / (S.top * .35)));
  }

  function split(spec, camOf, bankG) {
    Object.keys(camOf).forEach((b) => ['i', 'e'].forEach((k) => { const c = camOf[b][k]; if (!moves(spec.vanos, k) || c.low || c.w || camOf[b].i === camOf[b].e) return; c.w = new T.Group(); c.w.position.copy(c.g.position); bankG[b].add(c.w); c.open = true; }));
  }

  function attach(X) {
    const { M, root, bankG, camOf, chain, parts, spec, light } = X, S = spec.vanos, vane = S.type === 'vane', hub = S.type === 'hub', cup = S.type === 'cup', out = chain.rear ? 1 : -1, turbo = !!spec.turbo, list = [], oils = [], glasses = [], all = [];
    const look = (name) => X.mat('vanos', name, Object.assign({ metalness: 1 }, LOOK[name]));
    const put = (parent, g, m, x, y, z) => { const q = new T.Mesh(g.build ? g.build() : g, typeof m === 'string' ? look(m) : m); q.position.set((x || 0) * U, (y || 0) * U, (z || 0) * U); q.userData.part = 'vanos'; parent.add(q); (parts.vanos = parts.vanos || []).push(q); all.push(q); return q; };
    const group = (parent, x, y, z) => { const g = new T.Group(); g.position.set((x || 0) * U, (y || 0) * U, (z || 0) * U); parent.add(g); return g; };
    const turnOf = (g) => { let a = 0; for (let p = g; p && p !== root; p = p.parent) a += p.rotation.x; return a; };
    const oilQ = (parent, g, m, o) => { const q = new T.Mesh(g, m); q.renderOrder = o || 3; q.frustumCulled = false; parent.add(q); all.push(q); return q; };
    const glass = (parent, g, k) => { const m = glassM(); m.userData = { k: k || .3 }; glasses.push(m); const q = new T.Mesh(g, m); q.renderOrder = 8; parent.add(q); all.push(q); return q; };
    const pool = (parent, r0, r1) => { const m = oilM(0); oils.push(m); const q = oilQ(parent, ring(0, 1, r0, r1, .001, 48), m); return { m, set(a, b) { q.position.x = a * U; q.scale.x = Math.max(.05, b - a); } }; };
    const pipe = (parent, pts, r, fade) => { const c = new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(p[0] * U, p[1] * U, p[2] * U)), false, 'catmullrom', .35), L = c.getLength() / U, m = oilM(L / 15); m.uniforms.fade.value = fade || 0; oils.push(m); oilQ(parent, new T.TubeGeometry(c, Math.max(8, Math.round(L / 3)), (r || 2.4) * U, 12), m, 4); return m; };

    // ---------- the units in a drive line: only their housings, on the cam
    if (light) {
      Object.keys(camOf).forEach((b) => ['i', 'e'].forEach((k) => { const c = camOf[b][k]; if (!moves(S, k) || camOf[b].i === camOf[b].e) return; const rims = chain.rims.filter((r) => r.k === c), R = rims.sort((p, q) => out * (q.x - p.x))[0]; if (!R) return; const host = vane || hub ? c.g : bankG[b], q = group(host, R.x, vane || hub ? 0 : c.y, vane || hub ? 0 : c.z); q.scale.x = -out; const r = Math.min(45, R.r - 9);
        if (vane || hub) { put(q, lathe([[-24, 0], [-24, 9], [-21, 9], [-21, r - 2], [-19, r], [-4, r], [-4, 0]], 40), 'gear'); return; }
        const l = -26 - Math.abs(S[k][0] - S[k][1]) / 2 * RATE * 1.4 - 34; put(q, lathe([[l, 0], [l, 26], [l + 3, 31], [-24, 31], [-20, 36], [-14, 36], [-14, 0]], 40), 'cast'); }));
      return { step() { }, delta: () => 0, tint() { }, weight: () => 1, show() { }, state: {} };
    }

    // ---------- the window cut into the housings: it faces the reader and closes for the view from outside
    const view0 = Math.atan2(Math.cos((turbo && !M.v ? -140 : -38) * D), .36), mid0 = view0 * .74, HALF = 63 * D, upright = mid0 - Math.sign(mid0) * 1.2, wedges = []; root.updateMatrixWorld(true); let shut = 0;
    /* materials that a wedge is taken out of, round an axis through `node`; name = a look */
    function wedge(node, turn, half) {
      const p = new T.Vector3(); node.updateWorldMatrix(true, false); node.getWorldPosition(p); const pl = [new T.Plane(), new T.Plane()], own = {}, W = { mid: mid0 + (turn || 0), h: half || HALF, pl, caps: [], base: 0, set(k) { const h = W.h * k, a0 = W.mid - h, a1 = W.mid + h; pl[0].normal.set(0, Math.sin(a0), -Math.cos(a0)); pl[1].normal.set(0, -Math.sin(a1), Math.cos(a1)); pl.forEach((q) => { q.constant = -q.normal.dot(p) + (k < .02 ? 50 : 0); }); W.caps.forEach(([q, s]) => { q.rotation.x = (s < 0 ? a0 : a1) - W.base; q.visible = k > .02; }); },
        m(name) { if (!own[name]) { const m = X.mat('vanos', name + '#' + wedges.length, Object.assign({ metalness: 1 }, LOOK[name], { side: T.DoubleSide })); m.clippingPlanes = pl; m.clipIntersection = true; own[name] = m; } return own[name]; } }; wedges.push(W); return W;
    }
    /* the bright faces where a turned part is cut: its outline [x, r] shown at both ends of the window */
    function faces(W, parent, P, base) { W.base = base; const s = new T.Shape(P.map(([x, r]) => new T.Vector2(x * U, r * U))), g = new T.ShapeGeometry(s); const m = X.mat('vanos', 'cut', Object.assign({}, LOOK.cut, { side: T.DoubleSide })); [-1, 1].forEach((e) => { const q = put(parent, g, m); W.caps.push([q, e]); }); }

    // ---------- a solenoid and the slide it moves, cut open; it lies along x, its plug in front
    function solenoid(parent, x, y, z, up) {
      const G = group(parent, x, y, z); G.scale.setScalar(.8); const W = wedge(G, 0, 60 * D), b = [[-24, 7.4], [-24, 12], [-23, 13], [-20, 13], [-20, 10.4], [-13, 10.4], [-13, 13], [-5, 13], [-5, 10.4], [5, 10.4], [5, 13], [13, 13], [13, 10.4], [20, 10.4], [20, 13], [23, 13], [24, 12], [24, 7.4]]; put(G, lathe(b, 40, { loop: true }), W.m('alu'));
      put(G, lathe([[-58, 0], [-58, 14], [-56, 16], [-26, 16], [-24, 14], [-24, 7.4], [-27, 7.4], [-27, 13.6], [-55, 13.6], [-55, 0]], 40), W.m('dark')); const w = new Geo(); for (let i = 0; i < 9; i++) [8.6, 11.4].forEach((r) => w.add(ring(-53 + i * 2.8, -50.4 + i * 2.8, r - 1.3, r + 1.3, .6, 30))); const cu = put(G, w, W.m('copper')).material; cu.emissive = new T.Color(0xff6418); cu.emissiveIntensity = 0;
      put(G, plug(-44, 16, up == null ? upright - turnOf(parent) : up), 'plug');
      const s = group(G), sg = lathe([[-46, 0], [-46, 6.4], [-30, 6.4], [-30, 2.6], [-15.2, 2.6], [-15.2, 7.2], [-6.2, 7.2], [-6.2, 2.8], [6.2, 2.8], [6.2, 7.2], [15.2, 7.2], [15.2, 2.6], [21, 2.6], [21, 0]], 32); put(s, sg, 'steel'); const pr = pool(s, 2.9, 7.1); pr.set(-6, 6); pr.m.userData.to = 1; put(G, coil(5, 9, 4, .8), 'blue', 14); W.set(1);
      return { G, set(v, on) { s.position.x = -5.4 * v * U; cu.emissiveIntensity += (on * .9 - cu.emissiveIntensity) * .2; }, port: (i) => [x + (i === 'a' ? -10.6 : i === 'b' ? 10.6 : i === 't' ? 21 : 0) * .8, y, z] };
    }

    // ---------- one cam and its unit
    const gap = Math.hypot(camOf[0].i.y - camOf[0].e.y, camOf[0].i.z - camOf[0].e.z);
    /* how far in front of the wheel the timing cover stands: one lid for an engine in line, one over each chain of a V (as block3d.js draws it) */
    function cover(c, Xw) { const p = c.w.getWorldPosition(new T.Vector3()).multiplyScalar(1 / U), L = chain.boxes.filter((B) => !M.v || B.C.some((q) => Math.hypot(q.u - p.z, q.v - p.y) < 2)), x = Math.max(...L.map((B) => out * B.x)) + chain.wide / 2 + 9; return Math.max(8, Math.min(x, out < 0 ? 57 - (M.pins[0].x - M.pinW / 2 - M.webW) : 1e9) - out * Xw); }
    function unit(b, k) {
      const c = camOf[b][k], d = c.dir || 1, Rc = Math.abs(S[k][0] - S[k][1]) / 2, rims = chain.rims.filter((r) => r.k === c).sort((p, q) => out * (q.x - p.x)), R0 = rims[0], Xw = R0.x, base = bankG[b].rotation.x, plane = cover(c, Xw);
      const St = group(bankG[b], Xw, c.y, c.z), W = group(c.w, Xw), C = group(W); [St, W].forEach((g) => { g.scale.x = -out; });          // what stands still, what turns with the wheel, what turns with the cam
      const N = { b, k, c, d, Rc, St, W, C, plane, hw: R0.hw, hole: R0.hole, rims, base, lines: { a: [], b: [], p: [] }, more: [] }, other = camOf[b][k === 'i' ? 'e' : 'i'], side = Math.sign(other.z - c.z) || 1; N.side = side; N.span = Math.abs(other.z - c.z);
      // plates that carry the toothed rings: from the drum of the unit out to each ring
      N.webs = (r0, first) => rims.forEach((q, i) => { if (!i && !first) return; const g = new Geo(), xx = Math.abs(q.x - Xw); g.add(ring(xx - 2, xx + 2, r0 - .4, q.hole + .4, .4, 72)); for (let j = 0; j < 6; j++) { const a = j / 6 * TAU + .3, r = (r0 + q.hole) / 2; g.add(hex(2.6, 3), mtx(xx - 3.2, r * Math.cos(a), r * Math.sin(a))); } put(W, g, 'lay'); });
      N.back = Math.max(0, ...rims.map((q) => Math.abs(q.x - Xw)));
      if (vane) rotor(N); else if (hub) sleeve(N, true); else if (cup) sleeve(N); else splined(N); return N;
    }

    /* vanes in chambers: the outer ring turns with the chain, the inner part with the cam */
    function rotor(N) {
      const { W, C, St, d } = N, n = S.vanes || 4, cell = 360 / n, rg = N.Rc, vw = n > 4 ? 10 : 15, web = cell - rg - vw, ro = Math.min(46, N.hole + .6), f = ro / 45, x1 = Math.min(3, N.hw - 2), x0 = x1 - 25, r0 = 21 * f, r1 = 37 * f, A = (q) => d * q * D, back = !!chain.rear;
      const hs = new Geo(); hs.add(ring(x0, x1, r1, ro, .8, 80)); for (let i = 0; i < n; i++) { slice(hs, x0 + .3, x1, r0 + .3, r1 + .3, A(i * cell), A(i * cell + web)); } put(W, hs, 'gear');
      if (back) glass(W, ring(x1, x1 + 2, 14, ro, .3, 72), .5); else put(W, ring(x1, x1 + 3.5, 12, ro, .6, 72), 'dark');
      const bo = new Geo(); for (let i = 0; i < n; i++) { const a = A(i * cell + web / 2); bo.add(hex(3 * f, 4), mtx(x0 - 3.4, Math.cos(a) * 29 * f, Math.sin(a) * 29 * f)); if (back) bo.add(hex(3 * f, 3), mtx(x1 + 3, Math.cos(a) * 29 * f, Math.sin(a) * 29 * f)); } put(W, bo, 'dark'); glass(W, ring(x0 - 1.8, x0 - .3, 12, ro, .3, 72), .3);
      if (N.back > 1) { put(W, ring(x1 + 3, N.back + 3, 14, 23, .6, 44), 'dark'); N.webs(23); }
      const rt = new Geo(); rt.add(ring(x0 + .5, x1 - .4, 9.4, r0, .6, 64)); for (let i = 0; i < n; i++) slice(rt, x0 + .5, x1 - .4, r0 - .5, r1 - .5, A(i * cell + web), A(i * cell + web + vw)); put(C, rt, 'blue'); const tp = new Geo(); for (let i = 0; i < n; i++) slice(tp, x0 + .3, x1 - .3, r1 - 1.6, r1 - .05, A(i * cell + web + vw * .36), A(i * cell + web + vw * .64)); put(C, tp, 'dark');
      // the chambers: a pattern slice whose two ends the picture moves
      const mk = () => { const g = new T.BufferGeometry(), P = [], Q = [], B = [], ix = [], J = 10; for (let i = 0; i < n; i++) { const bs = A(i * cell), sheet = (L) => { const s = P.length / 3; for (let j = 0; j <= J; j++) L.forEach(([x, r, nx, nr]) => { P.push(x * U, r * U, j / J); Q.push(nx, nr, 0); B.push(bs); }); for (let j = 0; j < J; j++) ix.push(s + j * 2, s + j * 2 + 1, s + j * 2 + 2, s + j * 2 + 1, s + j * 2 + 3, s + j * 2 + 2); }; const x = back ? x1 - .7 : x0 + .7; sheet([[x, r0 + .2, back ? 1 : -1, 0], [x, r1 - .2, back ? 1 : -1, 0]]); if (back) sheet([[x0 + .7, r0 + .2, -1, 0], [x0 + .7, r1 - .2, -1, 0]]); sheet([[x0 + .7, r1 - .2, 0, 1], [x1 - .4, r1 - .2, 0, 1]]); }
        g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(Q, 3)); g.setAttribute('base', new T.Float32BufferAttribute(B, 1)); g.setIndex(ix); const m = oilM(0, true); oils.push(m); oilQ(W, g, m); return m; }; N.A = mk(); N.B = mk();
      // channels that bring the oil from the middle to both sides of every vane
      const ch = (off, w) => { const m = oilM(0); oils.push(m); const g = new Geo(); for (let i = 0; i < n; i++) slice(g, x0 + .1, x0 + .5, 9.5, r0 + .1, A(i * cell + web + off), A(i * cell + web + off + w)); oilQ(C, g.build(), m, 5); return m; }; N.more = [[ch(-2, 7), 0], [ch(vw - 5, 7), 1]];
      if (S.pin) { const a = A(web + vw / 2), q = put(C, ring(x0 - 4, x0 + 12, 0, 3.4 * f, .8, 20), 'gold', 0, Math.cos(a) * 29 * f, Math.sin(a) * 29 * f); N.lock = (v) => { q.position.x = (1 - v) * 8 * U; }; }
      if ((S.spring || '').includes(N.k)) { const P = []; for (let i = 0; i <= 90; i++) { const t = i / 90, a = t * 3.4 * TAU * d, r = mix(12.5, 19.5, t); P.push(new T.Vector3((x0 - 3.4) * U, Math.cos(a) * r * U, Math.sin(a) * r * U)); } put(W, new T.TubeGeometry(new T.CatmullRomCurve3(P), 130, 1.05 * U, 6), 'alu'); }
      N.front = x0 - 6;
      N.set = (e) => { const v = web + e * rg; N.A.uniforms.a0.value = A(web); N.A.uniforms.a1.value = A(Math.max(v, web + .4)); N.B.uniforms.a0.value = A(Math.min(v + vw, cell - .4)); N.B.uniforms.a1.value = A(cell); };
      if (S.central) {
        // the slide sits in the bolt in the middle of the unit; a solenoid in the cover pushes it
        put(C, lathe([[x0 - 6, 6], [x0 - 6, 11], [x0 - 1, 12], [x0 + .4, 12], [x0 + .4, 9.2], [x0 + 12, 9.2], [x0 + 12, 6]], 6, { loop: true }), 'alu'); const xs = x0 - 9, V = wedge(group(St)), G = group(St, xs); put(G, lathe([[-30, 0], [-30, 17], [-28, 19], [-3, 19], [0, 17], [0, 6], [-3, 6], [-3, 16], [-27, 16], [-27, 0]], 44), V.m('dark')); put(G, ring(-7, -3.4, 18.6, 23, .5, 44), V.m('alu')); const w = new Geo(); for (let i = 0; i < 8; i++) [9.6, 12.6].forEach((r) => w.add(ring(-25.5 + i * 2.7, -23 + i * 2.7, r - 1.3, r + 1.3, .6, 30))); const cu = put(G, w, V.m('copper')).material; cu.emissive = new T.Color(0xff6418); cu.emissiveIntensity = 0;
        put(G, plug(-16, 19, upright - N.base), 'plug');
        const s = group(G); put(s, lathe([[-22, 0], [-22, 7], [-5, 7], [-5, 2.6], [9, 2.6], [9, 5.6], [17, 5.6], [17, 0]], 28), 'steel'); V.set(1); N.valve = { set(v, on) { s.position.x = (v * .5 + .5) * 4 * U; cu.emissiveIntensity += (on * .9 - cu.emissiveIntensity) * .2; } }; N.front = xs - 32; N.cap = [ro + 7, x0 - 6]; feed(N); return;
      }
      put(C, lathe([[x0 - 5, 0], [x0 - 5, 9], [x0 - 4, 10], [x0, 10], [x0, 0]], 6), 'lay'); N.cap = [ro + 7, x0 - 7]; feed(N);
      // the solenoid stands in the head and reaches out through the cover: below the cams, inside the loop of the chain
      const zz = N.span * .5 * N.side - N.side * 16, yy = -Math.max(62, R0y(N)), xs = -N.plane + (S.drive === 'gear' ? 2 : 21); N.valve = solenoid(St, xs, yy, zz, PI); valveLines(N, N.valve, xs, yy, zz);
    }
    const R0y = (N) => Math.sqrt(Math.max(0, (N.rims[0].r + 20) ** 2 - (N.span / 2 - 16) ** 2));
    // oil reaches the unit through the cam: two collars behind the wheel, from the valve
    function feed(N) { const x = N.back + N.hw + 7; N.fx = x; const g = new Geo(); [x, x + 11].forEach((q) => g.add(ring(q - 3.4, q + 3.4, 11.4, 17, .8, 40))); put(N.St, g, 'alu'); if (S.central) { const a = mid0 - N.base; N.lines.p.push(pipe(N.St, [[x, Math.cos(a + 2.4) * 40, Math.sin(a + 2.4) * 40], [x, Math.cos(a + 2.2) * 28, Math.sin(a + 2.2) * 28], [x, Math.cos(a + 2) * 16, Math.sin(a + 2) * 16]], 2.4, 1.2)); } }
    function valveLines(N, v, xs, y, z) { const near = S.drive === 'gear', zi = near ? z * .5 : z, x = N.fx, a = v.port('a'), b = v.port('b'), l = Math.hypot(y, z), n = [y / l, z / l]; [['a', a, x], ['b', b, x + 11]].forEach(([k, p, q]) => { const xi = Math.max(p[0], N.back + N.hw + 5); N.lines[k].push(pipe(N.St, xi > p[0] + 12 ? [[p[0], y + 10, z], [p[0] + 8, y + (near ? 7 : 13), mix(z, zi, .5)], [xi, y + 14 - (near ? 6 : 0), zi], [q, y * .62, z * .7], [q, n[0] * 17, n[1] * 17]] : [[p[0], y + 10, z], [q, y * .66, z * .75], [q, n[0] * 17, n[1] * 17]], 2.1)); }); N.lines.p.push(pipe(N.St, [[xs + (near ? 14 : 26), y - 26, z], [xs + (near ? 5 : 10), y - 22, z], [xs, y - 9, z]], 2.4, 1.4)); }

    /* a double-acting piston in front of the cam; e = where its cylinder ends towards the engine */
    const rIn = 24.4;
    function cylinder(N, e, trav, rodTo) {
      const { St } = N, w = 11, L = trav + w + 5, l = e - 8 - L, V = wedge(St), way = Math.atan2(N.side * Math.cos(N.base), -N.side * Math.sin(N.base)), up = mid0 - HALF - 24 * D, sol = Math.abs(Math.atan2(Math.sin(up - way), Math.cos(up - way))) > .8 ? up : mid0 + HALF + 24 * D, P = [[l - 1, rIn], [l - 1, 30.5], [l, 31.5], [e - 9, 31.5], [e - 7, 34], [e - 7, 38], [e - 6, 39], [e, 39], [e, 7.2], [e - 8, 7.2], [e - 8, rIn]], Q = [[l - 8, 0], [l - 8, 11], [l - 6.6, 13], [l - 6.6, 28], [l - 5, 31.5], [l - 1.3, 31.5], [l - 1.3, rIn], [l, rIn], [l, 0]];
      N.V = V; put(St, lathe(P, 64, { loop: true }), V.m('cast')); put(St, lathe(Q, 64), V.m('cast')); faces(V, St, P, N.base); faces(V, St, Q, N.base); N.e = e; N.l = l;
      const bo = new Geo(), lug = new Geo(); for (let i = 0; i < 4; i++) { const a = V.mid - N.base + PI + (i - 1.5) * 52 * D; lug.add(alongX(tube(7, 0, l - 7, e - 12, 20, 1).build()), mtx(0, Math.cos(a) * 29, Math.sin(a) * 29)); bo.add(hex(4.4, 4), mtx(l - 9, Math.cos(a) * 29, Math.sin(a) * 29)); lug.add(alongX(tube(8, 0, e - 7, e, 20, .8).build()), mtx(0, Math.cos(a + .4) * 40, Math.sin(a + .4) * 40)); bo.add(hex(4.4, 4), mtx(e - 9, Math.cos(a + .4) * 40, Math.sin(a + .4) * 40)); } put(St, lug, 'cast'); put(St, bo, 'dark');
      const I = group(St), x0 = l + 2; put(I, lathe([[x0, 0], [x0, 22], [x0 + 1.6, rIn - .4], [x0 + 3.4, rIn - .4], [x0 + 3.4, rIn - 2.4], [x0 + 7.6, rIn - 2.4], [x0 + 7.6, rIn - .4], [x0 + w - 1.6, rIn - .4], [x0 + w, 22], [x0 + w, 6.8], [rodTo, 6.8], [rodTo, 0]], 52), 'steel'); put(I, ring(x0 + 3.5, x0 + 7.5, rIn - 2.4, rIn - .1, .4, 52), 'brass');
      const A = pool(St, .1, rIn - .3), B = pool(St, 7, rIn - .3); N.A = A.m; N.B = B.m; N.push = (s) => { I.position.x = s * U; A.set(l + .1, x0 + s - .1); B.set(x0 + w + s + .1, e - 8.1); }; N.I = I; N.front = l - 10;
      // the valve lies on the cylinder, in a block cast with it; two short lines lead into the two chambers
      const an = sol - N.base, xm = (l + e - 8) / 2, r = 47, y = r * Math.cos(an), z = r * Math.sin(an); N.valve = solenoid(St, xm, y, z); const bk = new Geo(); [-18.5, 0, 18.5].forEach((q) => bk.add(new T.BoxGeometry(5 * U, 12 * U, 17 * U), mtx(xm + q * .8, (r - 13) * Math.cos(an), (r - 13) * Math.sin(an), an, 0, 0))); put(St, bk, 'cast');
      const Y = (q, r2, t) => [q, r2 * Math.cos(an + (t || 0)), r2 * Math.sin(an + (t || 0))], xa = l + 1.6, xb = e - 9.6; N.lines.a.push(pipe(St, [Y(xm - 8.5, r - 7), Y((xm - 8.5 + xa) / 2, r - 11), Y(xa, r - 14), Y(xa, rIn - 1)], 2.2)); N.lines.b.push(pipe(St, [Y(xm + 8.5, r - 7), Y((xm + 8.5 + xb) / 2, r - 11), Y(xb, r - 14), Y(xb, rIn - 1)], 2.2)); N.solAt = [xm, y, z]; N.sol = an; N.low = sol !== up;
    }
    /* wheel, sleeve with slanting teeth outside and inside, cam: each pair of teeth gives half of the turn */
    function sleeve(N, hubbed) {
      const { W, C, St, d } = N, trav = N.Rc * RATE, kap = d * N.Rc / 2 * D / trav, w = hubbed ? 15 : 18, zo = 30, zi = 22, ro = hubbed ? 34 : 28.5, ri = 19, wr = trav + w + (hubbed ? 6 : 3), hi = hubbed ? N.back + N.hw : N.hw + 1, lo = hi - wr, xa = lo + (hubbed ? 3 : 1.5) + w / 2, X1 = (lo + hi) / 2, mid = (ro + ri) / 2 + .4, R1 = ro + (hubbed ? 5.5 : 6.5), V = wedge(St), V2 = wedge(St, 6 * D, 50 * D);
      const wg = new Geo(); teeth(wg, zo, ro, lo, hi, kap, { ro: R1 }); if (hubbed) wg.add(lathe([[lo - 4, 9], [lo - 4, R1 - 1], [lo - 3, R1], [lo, R1], [lo, 9]], 64, { loop: true })); if (N.back > 1 && !hubbed) wg.add(ring(hi, N.back + 3, R1 - 6, R1, .5, 64)); put(W, wg, V.m('lay')); N.webs(R1, true);
      const cg = new Geo(); teeth(cg, zi, ri, lo, hi, -kap, { bore: 8 }); if (hubbed) cg.add(lathe([[lo - 8, 0], [lo - 8, 7.5], [lo - 6, 9], [hi, 9], [hi, 0]], 30)); put(C, cg, 'gear').rotation.x = kap * (2 * xa - 2 * X1);
      const s1 = group(W), a = new Geo(), b = new Geo(); teeth(a, zo, ro, -w / 2, w / 2, kap, { bore: mid }); put(s1, a, V2.m('brass')); teeth(b, zi, ri, -w / 2, w / 2, -kap, { ro: mid }); put(s1, b, V2.m('gold')); let P = null;
      if (hubbed) { const A = pool(St, ri + 1, ro - 1.4), B = pool(St, ri + 1, ro - 1.4); N.A = A.m; N.B = B.m; P = (s) => { A.set(lo + .1, xa + s - w / 2 - .1); B.set(xa + s + w / 2 + .1, hi - .1); }; N.front = lo - 9; N.cap = [R1 + 12, lo - 9]; feed(N); const zz = N.side * N.span * .55, xs = Math.min(-N.plane, lo - 6) - 20; N.valve = solenoid(St, xs, -26, zz); const p = N.valve.port; N.lines.a.push(pipe(St, [[p('a')[0], -16, zz], [p('a')[0], -8, zz * .7], [lo - 9, -3, zz * .3], [lo - 7, -3, 2]], 2.1)); N.lines.b.push(pipe(St, [[p('b')[0], -16, zz], [p('b')[0], -2, zz * .72], [lo - 12, 3, zz * .3], [lo - 7, 3, 2]], 2.1)); N.lines.p.push(pipe(St, [[xs + 30, -44, zz], [xs + 14, -44, zz], [xs, -35, zz]], 2.4, 1.4)); V.set(1); V2.set(1); }
      else { put(s1, lathe([[-w / 2 - 5, 9], [-w / 2 - 5, mid + 1], [-w / 2, mid + 3], [-w / 2, ri + 2.6], [-w / 2 - 2, ri], [-w / 2 - 2, 9]], 52, { loop: true }), V2.m('brass')); cylinder(N, lo - 7, trav, xa - w / 2 - 1.5); balls(N, xa - w / 2 - 3.5); P = N.push; V.set(1); V2.set(1); N.V.set(1); }
      N.set = (e) => { const s = e * trav; s1.rotation.x = kap * (xa - X1) + kap * s; s1.position.x = (xa + s) * U; P(s); };
    }
    function balls(N, x) { const g = new Geo(); for (let i = 0; i < 9; i++) g.add(new T.SphereGeometry(1.9 * U, 12, 8), mtx(x, Math.cos(i * 40 * D) * 8.6, Math.sin(i * 40 * D) * 8.6)); put(N.I, g, 'steel'); }
    /* high pressure: the shaft itself carries the slanting teeth (in the wheel) and straight ones (in the cam) */
    function splined(N) {
      const { W, C, St, d } = N, trav = N.Rc * RATE, kap = d * N.Rc * D / trav, w = 17, hi = N.hw + 1, lo = hi - trav - w - 4, X1 = (lo + hi) / 2, xa = lo + 2 + w / 2, z = 20, r = 18.5, rs = 11.5, zs = 16, sx = xa + w / 2 + 16, V = wedge(St), R1 = r + 7.5;
      const wg = new Geo(); teeth(wg, z, r, lo, hi, kap, { ro: R1 }); if (N.back > 1) wg.add(ring(hi, N.back + 3, R1 - 5, R1, .5, 56)); put(W, wg, V.m('lay')); N.webs(R1, true); const cg = new Geo(), c1 = sx + trav + 16; teeth(cg, zs, rs, hi + 1, c1, 0, { ro: 17.5 }); put(C, cg, V.m('steel'));
      const s1 = group(W), a = new Geo(), b = new Geo(); teeth(a, z, r, -w / 2, w / 2, kap, { bore: 5 }); const g1 = put(s1, a, 'brass'); teeth(b, zs, rs, sx - xa - 10, sx - xa + 10, 0, { bore: 0 }); b.add(lathe([[w / 2, 0], [w / 2, 8.5], [sx - xa - 10, 8.5], [sx - xa - 10, 0]], 28)); b.add(lathe([[-w / 2 - 7, 0], [-w / 2 - 7, 11], [-w / 2, 11], [-w / 2, 0]], 28)); put(s1, b, 'gold'); g1.rotation.x = kap * (xa - X1);
      cylinder(N, lo - 9, trav, xa - w / 2 - 7); V.set(1); N.V.set(1); N.set = (e) => { const s = e * trav; s1.rotation.x = d * e * N.Rc * D; s1.position.x = (xa + s) * U; N.push(s); };
    }
    /* the box is one casting for both cams of a head: a bridge with ribs joins the two cylinders; the S engines carry a store for oil at high pressure on it */
    function bridge(P) {
      const [p, q] = P, one = p || q; if (!one || !one.V) return; const St = one.St, x0 = Math.max(p ? p.l : -1e9, q ? q.l : -1e9) + 2, x1 = Math.min(p ? p.e : 1e9, q ? q.e : 1e9) - 1, s = one.side, sp = one.span;
      if (p && q) { const arcP = (cz, dir) => { const L = []; for (let i = 0; i <= 10; i++) { const a = mix(-38, 38, i / 10) * D; L.push([cz + dir * Math.cos(a) * 31, Math.sin(a) * 31]); } return L; }, L = [...arcP(0, s), ...arcP(s * sp, -s).reverse()], sh = new T.Shape(L.map(([z, y]) => new T.Vector2(-z * U, y * U))), slab = (a, b) => { const g = new T.ExtrudeGeometry(sh, { depth: (b - a) * U, bevelEnabled: false, curveSegments: 4 }); g.rotateY(PI / 2); g.translate(a * U, 0, 0); return g; }, g = new Geo(); g.add(slab(x1 - 7, x1)); g.add(slab(x0 + 8, x0 + 12)); g.add(slab((x0 + x1) / 2, (x0 + x1) / 2 + 3)); g.add(new T.BoxGeometry((x1 - x0 - 8) * U, 5 * U, (sp - 56) * U), mtx((x0 + x1) / 2 + 4, 0, s * sp / 2)); put(St, g, 'cast'); }
      if (!S.store) return;
      const zw = (Q) => Q.St.getWorldPosition(new T.Vector3()).z, N = !p ? q : !q || zw(p) > zw(q) ? p : q, a = mid0 - N.base + (N.low ? 138 : 88) * D, r = 51, c = [Math.cos(a) * r, Math.sin(a) * r], xs = N.l - 2, g = lathe([[-12, 0], [-12, 6], [-8, 7], [-4, 14], [0, 16], [50, 16], [56, 12], [58, 0]], 44); const box = new Geo(); [8, 44].forEach((x) => box.add(ring(xs + x - 3, xs + x + 3, 15.8, 19, .8, 44), mtx(0, c[0], c[1]))); [8, 44].forEach((x) => box.add(new T.BoxGeometry(6 * U, 12 * U, 12 * U), mtx(xs + x, c[0] * .72, c[1] * .72, a, 0, 0))); put(N.St, g, 'blue', xs, c[0], c[1]); put(N.St, box, 'cast');
      P.filter(Boolean).forEach((Q) => { const z = Q === N ? 0 : N.side * N.span, v = Q.solAt, e = N.e - 3, back = Q.sol; Q.lines.p.push(pipe(N.St, [[xs + 57, c[0], c[1]], [e, c[0] * 1.02, c[1] * 1.02], ...route(N, a, back, e + 7, z), [v[0] + 13, v[1] + Math.cos(back) * 5, v[2] + z + Math.sin(back) * 5]], 2.6)); });
    }
    /* the line of the store runs round the outside of the flanges, always on the side away from the window */
    function route(N, a, b, x, z) {
      const top = mid0 - N.base, turn = (q) => { let r = q - top; while (r < 0) r += TAU; while (r >= TAU) r -= TAU; return top + r; }, L = [], arc = (p, q, zc) => { p = turn(p); q = turn(q); const n = Math.max(1, Math.ceil(Math.abs(q - p) / .6)); for (let i = 0; i <= n; i++) { const t = mix(p, q, i / n); L.push([x, Math.cos(t) * 48, Math.sin(t) * 48 + zc]); } };
      if (!z) { arc(a, b, 0); return L; } const w = z > 0 ? PI / 2 : -PI / 2, far = (s) => { const d = (q) => { const r = turn(q) - top; return Math.min(r, TAU - r); }; return Math.min(d(w + s * .9), d(w + PI - s * .9)); }, s = far(1) > far(-1) ? 1 : -1; arc(a, w + s * .9, 0); arc(w + PI - s * .9, b, z); return L;
    }

    Object.keys(camOf).forEach((b) => { const P = ['i', 'e'].map((k) => (camOf[b][k].w ? unit(b, k) : null)); P.forEach((N) => { if (N) list.push(N); }); if (!vane && !hub) bridge(P); });
    // round lids in the cover, and collars between cover and housing: only for the closed engine
    const lids = X.mat('vanos', 'lid', Object.assign({}, LOOK.cast, { opacity: 0 })); list.forEach((N) => { if (N.V && N.e < 1 - N.plane) { const q = put(N.St, ring(N.e - 1, 2 - N.plane, 34, 39, .6, 56), lids); q.visible = false; N.lid = q; } if (!N.cap) return; const [r, x] = N.cap, a = -N.plane + 2; if (x > a - 4) return; const q = put(N.St, lathe([[x - 4, S.central ? 19.5 : 0], [x - 4, r - 5], [x + 1, r], [a, r], [a, r - 3], [x + 2, r - 4], [x, S.central ? 19.5 : 0]], 56, S.central ? { loop: true } : {}), lids); q.visible = false; N.lid = q; });

    // ---------- movement
    const st = { i: 0, e: 1, u: { i: 0, e: 0 }, s: { i: 0, e: 0 }, lock: 0, hold: null }, has = { i: list.some((N) => N.k === 'i'), e: list.some((N) => N.k === 'e') };
    const place = () => list.forEach((N) => { N.C.rotation.x = N.d * st[N.k] * N.Rc * D; N.set(st[N.k]); if (N.lock) N.lock(st.lock); });
    function step(dt, rpm) {
      const full = smooth(S.top * .72, S.top * .8, rpm); st.lock += ((rpm <= 1 && !st.hold ? 1 : 0) - st.lock) * (1 - Math.exp(-dt * 7));
      ['i', 'e'].forEach((k) => {
        if (!has[k]) return; const rest = k === 'i' ? 0 : 1; let to = st.hold ? st.hold[k] : wish(S, k, rpm > 1 ? rpm : 0, full); if (S.steps) to = to > .5 ? 1 : 0; const err = to - st[k], need = Math.abs(err) > .004 ? Math.sign(err) * clamp(Math.abs(err) * 9, .12, 1) : 0;
        st.u[k] += (need - st.u[k]) * (1 - Math.exp(-dt * 9)); const nx = clamp(st[k] + clamp(st.u[k], -1, 1) * dt / 1.8, 0, 1); st[k] = Math.abs(err) < .012 && (Math.abs(err) < .004 || Math.sign(err) !== Math.sign(to - nx)) ? to : nx;
        const q = st.u[k], off = rpm <= 1 && !st.hold, still = S.steps ? (st[k] > .5 ? 1 : -1) : 0, push = Math.abs(q) > .06 ? Math.sign(q) : still, pa = off ? .06 : push > 0 ? 1 : push < 0 ? .06 : .42, pb = off ? .06 : push < 0 ? 1 : push > 0 ? .06 : .42, run = Math.abs(q) > .06 ? Math.sign(q) * Math.min(1, Math.abs(q) + .3) : 0, vis = S.steps ? push : clamp(q * 1.6, -1, 1); st.s[k] += (vis - st.s[k]) * (1 - Math.exp(-dt * 10));
        list.forEach((N) => { if (N.k !== k) return; N.A.userData.to = pa; N.B.userData.to = pb; N.more.forEach(([m, i]) => { m.userData.to = i ? pb : pa; }); N.lines.a.forEach((m) => { m.userData.to = pa; m.userData.v = run; }); N.lines.b.forEach((m) => { m.userData.to = pb; m.userData.v = -run; }); N.lines.p.forEach((m) => { m.userData.to = off ? .08 : .85; m.userData.v = Math.abs(run); }); N.valve.set(st.s[k], off ? 0 : S.steps ? (to !== rest ? 1 : 0) : clamp(.45 + .55 * (rest ? -q : q), 0, 1)); });
      });
      const f = 1 - Math.exp(-dt * 6); oils.forEach((m) => { const u = m.userData; m.uniforms.p.value += (u.to - m.uniforms.p.value) * f; m.uniforms.f.value = (m.uniforms.f.value + u.v * dt * 1.5) % 64; }); place();
    }
    // crank degrees by which the valves of a cam open later than the plain engine has them
    const delta = (k) => (has[k] ? (k === 'i' ? 360 + mix(S.i[0], S.i[1], st.i) - M.ic : 360 - mix(S.e[0], S.e[1], st.e) - M.ec) : k === 'i' ? 360 + S.i[0] - M.ic : 360 - S.e[0] - M.ec);
    const ref = look('gear'); let shown = true;
    function tint(k, q) {
      const o = ref.opacity, vis = shown && o > .015; all.forEach((m) => { if (m.userData.v !== vis) { m.userData.v = vis; m.visible = vis; } }); oils.forEach((m) => { m.uniforms.o.value = o * (1 - shut); }); glasses.forEach((m) => { m.uniforms.k.value = m.userData.k * o; });
      const to = q.view === 'outside' ? 1 : 0; if (Math.abs(shut - to) > .001) { shut += (to - shut) * k; if (Math.abs(shut - to) < .01) shut = to; wedges.forEach((W) => W.set(1 - shut)); } lids.opacity = o * shut; lids.depthWrite = lids.opacity > .6; list.forEach((N) => { if (N.lid) N.lid.visible = vis && shut > .02; }); if (vis) wedges.forEach((W) => W.caps.forEach(([c]) => { c.visible = shut < .98; }));
    }
    const LESS = { cams: .5, chain: .3 }, weight = (part, f) => (f === 'vanos' ? LESS[part] || 1 : 1);
    // ---------- the close view
    const close = M.v ? list.filter((N) => N.b === (N.St.getWorldPosition(new T.Vector3()).z > 0 ? N.b : -1)) : list, cs = close.map((N) => { const p = new T.Vector3((N.front + 12) * U, 0, 0); N.St.updateWorldMatrix(true, false); return N.St.localToWorld(p).multiplyScalar(1 / U); }), av = (f) => cs.reduce((s, p) => s + p[f], 0) / cs.length, zs = cs.map((p) => p.z), ys = cs.map((p) => p.y), wide = Math.max(...zs) - Math.min(...zs), high = Math.max(...ys) - Math.min(...ys), near = turbo && !M.v;
    const cam = { t: [av('x') - out * (vane ? -8 : 12) * -1, av('y') - (vane && !S.central ? 16 : 4), av('z')], az: chain.rear ? (near ? 128 : 58) : near ? -124 : -56, el: 17, w: wide * .92 + (vane ? 170 : 205), h: high + (vane ? 190 : 205) };
    step(.0001, 0); st.lock = 1; place();
    return { step, delta, tint, weight, cam, list, rule: (k, n, full) => wish(S, k, n, full), state: st, has, set: (v) => { st.hold = v; if (v) { st.i = v.i == null ? st.i : v.i; st.e = v.e == null ? st.e : v.e; } }, show: (b) => { shown = b; all.forEach((m) => { m.visible = b; m.userData.v = b; }); }, gap };
  }
  window.VanosLine3D = { split, attach, wish };
})();
