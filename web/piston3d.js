/* Make3D: small tools that turn profiles and outlines (mm) into sharp-edged shapes. Piston3D: one piston, built from the measures of its engine. Needs THREE (global). */
(function () {
  const T = window.THREE, U = 0.01, D = Math.PI / 180, TAU = Math.PI * 2;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, mix = (a, b, t) => a + (b - a) * t;
  // ---------- a bag of triangles
  function Geo(uv) { this.p = []; this.n = []; this.uv = uv ? [] : null; }
  Geo.prototype = {
    tri(a, b, c, na, nb, nc, ua, ub, uc) { this.p.push(...a, ...b, ...c); this.n.push(...na, ...nb, ...nc); if (this.uv) this.uv.push(...(ua || [0, 0]), ...(ub || [0, 0]), ...(uc || [0, 0])); },
    quad(a, b, c, d, na, nb, nc, nd, ua, ub, uc, ud) { this.tri(a, b, c, na, nb, nc, ua, ub, uc); this.tri(a, c, d, na, nc, nd, ua, uc, ud); },
    /* takes in a finished three.js shape (already in scene units), moved by a matrix when given */
    add(g, m) { g = g.index ? g.toNonIndexed() : g; if (m) { g = g.clone(); g.applyMatrix4(m); } const P = g.attributes.position.array, N = g.attributes.normal.array; for (let i = 0; i < P.length; i++) { this.p.push(P[i] / U); this.n.push(N[i]); } if (this.uv) for (let i = 0; i < P.length / 3; i++) this.uv.push(0, 0); return this; },
    build() { const g = new T.BufferGeometry(), P = new Float32Array(this.p.length); for (let i = 0; i < P.length; i++) P[i] = this.p[i] * U; g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(this.n), 3)); if (this.uv) g.setAttribute('uv', new T.BufferAttribute(new Float32Array(this.uv), 2)); return g; },
  };
  /* a profile [r, y] turned about the y axis. Go round it with the metal on the left: outer wall up, top inwards, inner wall down.
     Corners sharper than 35 degrees stay sharp. `from` and `span` (radians) leave a part out; the open ends are closed. */
  function turned(pts, seg, o) {
    o = o || {}; const g = o.into || new Geo(), from = o.from || 0, span = o.span || TAU, open = span < TAU - 1e-6, n = Math.max(3, Math.round(seg * span / TAU)), S = [];
    for (let i = 0; i < pts.length - 1 + (o.loop ? 1 : 0); i++) { const a = pts[i], b = pts[(i + 1) % pts.length], dr = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dr, dy); if (l > 1e-6) S.push({ a, b, n: [dy / l, -dr / l] }); }
    const near = (p, q) => p && q && p.n[0] * q.n[0] + p.n[1] * q.n[1] > .82, avg = (p, q) => { const x = p.n[0] + q.n[0], y = p.n[1] + q.n[1], l = Math.hypot(x, y); return [x / l, y / l]; };
    S.forEach((s, i) => { const b = S[i - 1] || (o.loop ? S[S.length - 1] : null), e = S[i + 1] || (o.loop ? S[0] : null); s.na = near(b, s) ? avg(b, s) : s.n; s.nb = near(s, e) ? avg(s, e) : s.n; });
    const P = (q, sn, cs) => [q[0] * sn, q[1], q[0] * cs], N = (q, sn, cs) => [q[0] * sn, q[1], q[0] * cs];
    for (let k = 0; k < n; k++) { const a = from + span * k / n, b = from + span * (k + 1) / n, sa = Math.sin(a), ca = Math.cos(a), sb = Math.sin(b), cb = Math.cos(b); S.forEach((s) => { const A = P(s.a, sa, ca), B = P(s.a, sb, cb), C = P(s.b, sb, cb), E = P(s.b, sa, ca); if (s.a[0] > 1e-6) g.tri(A, B, C, N(s.na, sa, ca), N(s.na, sb, cb), N(s.nb, sb, cb)); if (s.b[0] > 1e-6) g.tri(A, C, E, N(s.na, sa, ca), N(s.nb, sb, cb), N(s.nb, sa, ca)); }); }
    if (open) { const V = pts.map((p) => new T.Vector2(p[0], p[1])), F = T.ShapeUtils.triangulateShape(V, []); [[from, -1], [from + span, 1]].forEach(([a, sd]) => { const s = Math.sin(a), c = Math.cos(a), nn = [c * sd, 0, -s * sd]; F.forEach((f) => { const q = f.map((i) => P(pts[i], s, c)); if (sd > 0) q.reverse(); const u = new T.Vector3().subVectors(new T.Vector3(...q[1]), new T.Vector3(...q[0])).cross(new T.Vector3().subVectors(new T.Vector3(...q[2]), new T.Vector3(...q[0]))); if (u.x * nn[0] + u.z * nn[2] < 0) q.reverse(); g.tri(q[0], q[1], q[2], nn, nn, nn); }); }); }
    return g;
  }
  const tube = (r, ri, a, b, seg, bev, o) => { const c = bev == null ? .6 : bev; return turned(ri > 0 ? [[ri + c, a], [r - c, a], [r, a + c], [r, b - c], [r - c, b], [ri + c, b], [ri, b - c], [ri, a + c]] : [[0, a], [r - c, a], [r, a + c], [r, b - c], [r - c, b], [0, b]], seg || 40, Object.assign({ loop: ri > 0 }, o)); };
  const alongX = (g) => { g.rotateZ(-Math.PI / 2); return g; };          // y becomes x
  const mtx = (x, y, z, rx, ry, rz) => new T.Matrix4().compose(new T.Vector3((x || 0) * U, (y || 0) * U, (z || 0) * U), new T.Quaternion().setFromEuler(new T.Euler(rx || 0, ry || 0, rz || 0)), new T.Vector3(1, 1, 1));
  window.Make3D = { Geo, turned, tube, alongX, mtx, clamp, smooth, mix };

  // ---------- the shape of the crown: height over the flat edge, in mm
  function crown(M, P, R) {
    const kind = P.crown, zv = M.zv0, xv = M.four ? M.bore * .225 : 0, va = M.va * D, dep = P.depth, L = [], n = P.pockets, tilt = Math.tan(Math.min(va, 24 * D));
    if (n) { const add = (x, sd, d) => { const z = sd * zv, far = Math.hypot(x, z), r = Math.min(d / 2 + 1.2, R - 2.4 - far); if (r > 4) L.push({ x, z, sd, r, c: Math.max(.9, 3.4 - r * tilt) }); }; [[1, M.iv], [-1, M.ev]].forEach(([sd, d]) => { if (n === 1 && sd < 0) return; (M.four ? [-xv, xv] : [0]).forEach((x) => add(x, sd * (M.inSide || 1), d)); }); }
    const base = (x, z) => {
      const q = Math.hypot(x, z) / R;
      if (kind === 'dish') return -dep * (1 - smooth(.42, .74, q));
      if (kind === 'dome') { const roof = 4.2 - Math.max(0, Math.abs(z) / R - .12) * 7.5, side = 1 - smooth(.6, .9, Math.abs(x) / R); return Math.max(0, Math.min(3.6, roof)) * side * (1 - smooth(.8, .93, q)); }
      if (kind === 'bowl') { const e = Math.hypot(x / .6, z / .5) / R; return .9 * smooth(1.22, 1.02, e) - (dep + .9) * (1 - smooth(.72, 1.02, e)); }
      if (kind === 'guide') { const e = Math.hypot(x, z - R * .26) / R; return 2.6 * Math.exp(-(((e - .5) / .07) ** 2)) * smooth(-.35, .1, -z / R + .1) - dep * (1 - smooth(.3, .47, e)); }
      if (kind === 'omega') { const t = q / .56; return t >= 1.06 ? 0 : -dep * (1 - smooth(.93, 1.05, t)) * (1 - .68 * Math.pow(Math.max(0, 1 - t / .74), 1.25)); }
      if (kind === 'swirl') { const a = Math.min(Math.hypot(x - R * .21, z - R * .36), Math.hypot(x + R * .21, z - R * .36)) / R, b = Math.hypot(x / 1.1, z - R * .62) / R; return -2.8 * (1 - smooth(.2, .235, a)) - 1.6 * (1 - smooth(.1, .13, b)) * smooth(.2, .235, a); }
      return 0;
    };
    return (x, z, w) => { w = w || .5; let h = base(x, z); for (const v of L) { const d = Math.hypot(x - v.x, z - v.z); if (d < v.r + .5) { const f = -v.c - (z - v.z) * v.sd * tilt; if (f < h) h = mix(f, h, smooth(v.r - w, v.r + .5, d)); } } return h; };
  }
  // the same shape as a picture of its slopes, so that edges look sharp on a light mesh; fine rings from the lathe where the top is flat
  function skins(H, R, N) {
    const h = new Float32Array(N * N), at = (i) => (i + .5) / N * 2 * R - R; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) h[j * N + i] = H(at(i), at(j));
    const g = (i, j) => h[clamp(j, 0, N - 1) * N + clamp(i, 0, N - 1)], nm = new Uint8Array(N * N * 4), cm = new Uint8Array(N * N * 4), px = 2 * R / N, far = Math.round(2.6 / px);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = at(i), z = at(j), q = Math.hypot(x, z), c = g(i, j); let sx = (g(i + 1, j) - g(i - 1, j)) / (2 * px), sz = (g(i, j + 1) - g(i, j - 1)) / (2 * px);
      const rip = Math.sin(q * TAU / 1.05) * .05; sx += rip * x / (q + .01); sz += rip * z / (q + .01); const l = 1 / Math.sqrt(1 + sx * sx + sz * sz), k = (j * N + i) * 4; nm[k] = (-sx * l * .5 + .5) * 255; nm[k + 1] = (l * .5 + .5) * 255; nm[k + 2] = (-sz * l * .5 + .5) * 255; nm[k + 3] = 255;
      const up = Math.max(0, (g(i + far, j) + g(i - far, j) + g(i, j + far) + g(i, j - far)) / 4 - c), b = 255 * (1 - Math.min(.5, up * .3)) * (c < -.4 ? .93 : 1); cm[k] = b; cm[k + 1] = b; cm[k + 2] = b; cm[k + 3] = 255;
    }
    return [nm, cm].map((d, i) => { const t = new T.DataTexture(d, N, N, T.RGBAFormat); t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; if (i) t.encoding = T.sRGBEncoding; t.needsUpdate = true; return t; });
  }
  // the skirt: bare metal with fine turning marks, and the dark graphite coat printed on it
  function print(coated, metal) {
    const mk = (f, srgb) => { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); f(x); const t = new T.CanvasTexture(c); t.anisotropy = 4; if (srgb) t.encoding = T.sRGBEncoding; return t; };
    const patch = (x, col) => { if (!coated) return; x.fillStyle = col; const a = 26, b = 34, w = 204, h = 190, r = 34; x.beginPath(); x.moveTo(a + r, b); x.lineTo(a + w - r, b); x.quadraticCurveTo(a + w, b, a + w, b + r); x.lineTo(a + w, b + h - r); x.quadraticCurveTo(a + w, b + h, a + w - r, b + h); x.lineTo(a + r, b + h); x.quadraticCurveTo(a, b + h, a, b + h - r); x.lineTo(a, b + r); x.quadraticCurveTo(a, b, a + r, b); x.fill(); };
    return { map: mk((x) => { x.fillStyle = '#e4e7e8'; x.fillRect(0, 0, 256, 256); patch(x, metal ? '#8d9498' : '#2c2f32'); }, true), rough: mk((x) => { x.fillStyle = 'rgb(0,104,255)'; x.fillRect(0, 0, 256, 256); patch(x, metal ? 'rgb(0,128,200)' : 'rgb(0,150,96)'); }), bump: mk((x) => { for (let i = 0; i < 256; i++) { const v = 128 + 100 * Math.sin(i / 256 * TAU * 32); x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(0, i, 256, 1); } }) };
  }
  /* The parts of one piston: [{ geo, mat }], centre of the pin at 0, pin along x, crown up. `mat(part, name, options)` makes the materials.
     spec.piston may say crown, pockets, skirt, coated, height, pin, rings; the rest follows from the kind of engine. */
  function build(M, spec, mat, light) {
    const S = spec.piston || {}, R = M.bore / 2 - .35, ch = M.CH, di = M.injection === 'direct', boost = !!spec.turbo, wr = M.wristR, many = M.n > 6, seg = light ? 40 : many ? 56 : 72;
    const P = { crown: S.crown || (M.diesel ? (di ? 'omega' : 'swirl') : di ? 'bowl' : M.four ? 'flat' : 'dish'), skirt: S.skirt || (M.four && !M.diesel ? 'slipper' : 'full') }; P.pockets = S.pockets != null ? S.pockets : M.diesel ? 0 : M.four ? 4 : 1;
    P.depth = P.crown === 'omega' ? clamp(ch - wr - 6 - 1 - 5, 5, 14) : P.crown === 'bowl' ? (boost ? 3.8 : 2.8) : P.crown === 'guide' ? 3 : 2.6; const metal = !S.coated && /iron|tin/.test(S.coat || ''), coated = metal || (S.coated != null ? S.coated : M.four);
    const H = crown(M, P, R), out = [], put = (geo, m) => out.push({ geo, mat: m }), al = mat('pistons', 'alu', { color: 0xe6e9ea, roughness: .33 }), cast = mat('pistons', 'cast', { color: 0xb3b9bc, roughness: .56 }), chrome = mat('pistons', 'ring1', { color: 0xe9edf0, roughness: .14 }), grey = mat('pistons', 'ring2', { color: 0x50565b, roughness: .38 }), gold = mat('pistons', 'ring3', { color: 0x8f7340, roughness: .42 }), gap = mat('pistons', 'groove', { color: 0x24282b, roughness: .7 }), steel = mat('pistons', 'steel', { color: 0xd3d8db, roughness: .2 });
    // top
    const edge = R - .9; { const g = new Geo(true), nr = light ? 14 : many ? 22 : 28, na = light ? 48 : many ? 80 : 104, V = (i, k) => { const q = Math.pow(i / nr, .85) * edge, a = k / na * TAU, x = q * Math.sin(a), z = q * Math.cos(a); return [x, ch + H(x, z, 4), z]; }, up = [0, 1, 0], uv = (v) => [v[0] / (2 * R) + .5, v[2] / (2 * R) + .5]; for (let i = 0; i < nr; i++) for (let k = 0; k < na; k++) { const a = V(i, k), b = V(i + 1, k), c = V(i + 1, k + 1), d = V(i, k + 1); if (i) g.quad(a, b, c, d, up, up, up, up, uv(a), uv(b), uv(c), uv(d)); else g.tri(a, b, c, up, up, up, uv(a), uv(b), uv(c)); }
      const tx = skins(H, R, light ? 256 : 640); put(g.build(), mat('pistons', 'top', { color: 0xe2e5e7, roughness: .3, map: tx[1], normalMap: tx[0], normalMapType: T.ObjectSpaceNormalMap })); }
    // ring belt with three grooves, and the hollow underneath
    const rh = S.rings && S.rings.length === 3 ? S.rings : M.diesel ? [2, 1.75, 3] : M.bore > 80 && !M.four ? [1.75, 1.75, 3.5] : [1.2, 1.5, 2], land = Math.min(24, ch * .72), want = (M.diesel ? 9 : 6.5) + 3.8 + 2.8 + 2.4, k = clamp((land - rh[0] - rh[1] - rh[2]) / want, .6, 1.3), y1 = ch - (M.diesel ? 9 : 6.5) * k, y2 = y1 - rh[0] - 3.8 * k, y3 = y2 - rh[1] - 2.8 * k, low = ch - land, gd = Math.min(4, M.bore * .042), under = P.crown === 'omega' ? ch - P.depth - 5.5 : ch - 7.5;
    const G = [[y1, rh[0]], [y2, rh[1]], [y3, rh[2]]], wall = [[0, under], [R * .52, under], [R - 10, Math.min(under + 1, ch - 8.5)], [R - 6.4, ch - 12], [R - 6, low], [R - .8, low], [R, low + .8]]; G.slice().reverse().forEach(([y, h]) => { wall.push([R, y - h - .25], [R - .3, y - h], [R - gd, y - h], [R - gd, y], [R - .3, y], [R, y + .25]); }); wall.push([R, ch - .9], [edge, ch]);
    const isGap = (a, b) => a[0] < R - .2 && b[0] < R - .2 && a[1] < ch - 2 && a[1] >= low - .1 && a[0] > R - gd - .1; const run = []; let cur = [wall[0]]; for (let i = 1; i < wall.length; i++) { const g = isGap(wall[i - 1], wall[i]) && wall[i - 1][0] >= R - gd - .01; if (run.length && run[run.length - 1].g === g) run[run.length - 1].p.push(wall[i]); else { run.push({ g, p: [wall[i - 1], wall[i]] }); } } void cur;
    const belt = new Geo(), dark = new Geo(); run.forEach((r) => turned(r.p, seg, { into: r.g ? dark : belt })); put(belt.build(), al); put(dark.build(), gap);
    // rings: each has its gap, a third of a turn apart
    const ro = M.bore / 2 - .04, ri = R - gd + .7, ringG = (y, h, a, slit, rOut, into) => turned([[ri, y - h], [rOut - .25, y - h], [rOut, y - h + .25], [rOut, y - .25], [rOut - .25, y], [ri, y]], seg, { from: a + slit / rOut, span: TAU - slit / rOut, loop: true, into });
    put(ringG(y1 - .08, rh[0] - .16, 40 * D, 1.5, ro).build(), chrome); put(ringG(y2 - .08, rh[1] - .16, 160 * D, 1.5, ro - .08).build(), grey); const t = Math.max(.42, rh[2] * .2), rails = new Geo(); ringG(y3 - .06, t, 262 * D, 1.6, ro, rails); ringG(y3 - rh[2] + t + .06, t, 298 * D, 1.6, ro, rails); put(rails.build(), chrome);
    { const g = new Geo(), n = light ? 32 : many ? 48 : 64, a0 = y3 - .06 - t - .05, b0 = y3 - rh[2] + t + .12; for (let i = 0; i < n; i++) turned([[ri, b0], [ro - 1.5, b0], [ro - 1.5, a0], [ri, a0]], 360, { from: (280 + 3 + i * 354 / n) * D, span: 354 / n * .74 * D, loop: true, into: g }); put(g.build(), gold); }
    // skirt and box walls: one outline drawn downwards, with a lower edge that rises towards the pin
    const kindS = P.skirt, ps = (kindS === 'full' ? 66 : kindS === 'box' ? 38 : 48) * D, xw = kindS === 'box' ? R * .5 : R * Math.sin(ps) - 5.5, zc = R * Math.cos(ps) - 3.2, sk = M.skirt, OL = [], nA = light ? 14 : 30, nW = light ? 14 : 28, boss = wr + 5.6;
    const yArc = (f) => -sk * (1 - .16 * Math.pow(Math.abs(f), 2.4)), yEdge = yArc(1), yWall = (z) => { const q = Math.abs(z) / zc; return q > .8 ? mix(-1, yEdge, smooth(.78, 1.02, q)) : mix(-wr * .7, -1, smooth(boss / zc * .8, Math.max(.76, boss / zc * .8 + .05), q)); };
    [1, -1].forEach((sd) => { for (let i = 0; i <= nA; i++) { const f = i / nA * 2 - 1, a = f * ps; OL.push({ x: sd * R * Math.sin(a), z: sd * R * Math.cos(a), y: yArc(f), u: f * .5 + .5, t: 3 }); } const x0 = sd * R * Math.sin(ps), z0 = sd * R * Math.cos(ps), x1 = sd * xw, z1 = sd * zc; for (let i = 1; i < 4; i++) { const q = i / 4; OL.push({ x: (1 - q) * (1 - q) * x0 + 2 * q * (1 - q) * mix(x0, x1, .3) + q * q * x1, z: (1 - q) * (1 - q) * z0 + 2 * q * (1 - q) * (z1 + (z0 - z1) * .1) + q * q * z1, y: yEdge, u: 0, t: 3.6 }); } for (let i = 0; i <= nW; i++) { const z = mix(z1, -z1, i / nW); OL.push({ x: x1, z, y: yWall(z), u: 0, t: 4.4 }); } for (let i = 3; i > 0; i--) { const q = i / 4; OL.push({ x: (1 - q) * (1 - q) * x0 + 2 * q * (1 - q) * mix(x0, x1, .3) + q * q * x1, z: -((1 - q) * (1 - q) * z0 + 2 * q * (1 - q) * (z1 + (z0 - z1) * .1) + q * q * z1), y: yEdge, u: 0, t: 3.6 }); } });
    { const n = OL.length; OL.forEach((p, i) => { const a = OL[(i + n - 1) % n], b = OL[(i + 1) % n], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz); p.nx = -dz / l; p.nz = dx / l; if (p.nx * p.x + p.nz * p.z < 0) { p.nx *= -1; p.nz *= -1; } }); const flip = (() => { const a = OL[0], b = OL[1]; return (b.x - a.x) * a.nz - (b.z - a.z) * a.nx < 0; })();
      const g = new Geo(true), inn = new Geo(), top = low + .2, rows = light ? 3 : 6, q = (A, B, C, E, nA2, nB2, u) => { const na = nA2, nb = nB2; if (flip) g.quad(E, C, B, A, na, nb, nb, na, u[3], u[2], u[1], u[0]); else g.quad(A, B, C, E, na, nb, nb, na, u[0], u[1], u[2], u[3]); };
      for (let i = 0; i < n; i++) { const a = OL[i], b = OL[(i + 1) % n], na = [a.nx, 0, a.nz], nb = [b.nx, 0, b.nz], ub = b.u === 0 && a.u > .9 ? 1 : b.u, ua = a.u === 0 && b.u > 0 && b.u < .1 ? 0 : a.u; for (let j = 0; j < rows; j++) { const f = j / rows, h = (j + 1) / rows, Y = (p, w) => mix(p.y, top, w), V = (p, w) => clamp((Y(p, w) + sk) / (top + sk), 0, 1); q([a.x, Y(a, f), a.z], [b.x, Y(b, f), b.z], [b.x, Y(b, h), b.z], [a.x, Y(a, h), a.z], na, nb, [[ua, V(a, f)], [ub, V(b, f)], [ub, V(b, h)], [ua, V(a, h)]]); }
        const ai = [a.x - a.nx * a.t, a.y, a.z - a.nz * a.t], bi = [b.x - b.nx * b.t, b.y, b.z - b.nz * b.t], ao = [a.x, a.y, a.z], bo = [b.x, b.y, b.z], dn = [0, -1, 0], ina = [-a.nx, 0, -a.nz], inb = [-b.nx, 0, -b.nz], at = [ai[0], top, ai[2]], bt = [bi[0], top, bi[2]]; if (flip) { inn.quad(ao, bo, bi, ai, dn, dn, dn, dn); inn.quad(ai, bi, bt, at, ina, inb, inb, ina); } else { inn.quad(ai, bi, bo, ao, dn, dn, dn, dn); inn.quad(at, bt, bi, ai, ina, inb, inb, ina); } }
      const tx = print(coated, metal); tx.bump.wrapS = tx.bump.wrapT = T.RepeatWrapping; put(g.build(), mat('pistons', 'skirt', { color: 0xffffff, roughness: 1, metalness: 1, map: tx.map, roughnessMap: tx.rough, metalnessMap: tx.rough, bumpMap: tx.bump, bumpScale: .0009, side: T.DoubleSide })); put(inn.build(), mat('pistons', 'inner', { color: 0xb3b9bc, roughness: .56, side: T.DoubleSide })); }
    // bosses that carry the pin, with a rib up to the crown; the pin is a tube, held by two spring clips
    const xi = M.rodW * .43 + 1.3, xo = Math.min(Math.sqrt(Math.max(0, R * R - boss * boss)) - 2.5, Math.max(xw + 1.5, R * .74)), b = new Geo(), pinL = xo - 2.4; [-1, 1].forEach((s) => { const g = alongX(tube(boss, wr + .15, s > 0 ? xi : -xo, s > 0 ? xo : -xi, light ? 28 : 48, 1).build()); b.add(g); const h = under - 1, w = xo - xi - 2.5, rib = new T.BoxGeometry(w * U, h * U, boss * 1.25 * U); b.add(rib, mtx(s * (xi + w / 2 + .6), h / 2 + boss * .25, 0)); }); put(b.build(), cast);
    const pi = wr * (M.diesel ? .5 : .58), pin = turned([[pi, -pinL + 6], [pi + 1.8, -pinL], [wr - .8, -pinL], [wr, -pinL + .8], [wr, pinL - .8], [wr - .8, pinL], [pi + 1.8, pinL], [pi, pinL - 6]], light ? 28 : 48, { loop: true }).build(); put(alongX(pin), steel);
    { const g = new Geo(); [-1, 1].forEach((s) => { const c = new T.TorusGeometry((wr - .1) * U, .75 * U, 6, 40, TAU * .86); g.add(c, mtx(s * (pinL + .9), 0, 0, 0, Math.PI / 2, 0)); }); put(g.build(), gap); }
    // the arrow that shows the way to the front of the engine
    if (!light) { const x = -R * .8, s = new T.Shape(), p = (a, c, m) => s[m ? 'moveTo' : 'lineTo'](a * U, c * U); p(4, 0, 1); p(0, 3.2); p(0, 1.1); p(-5, 1.1); p(-5, -1.1); p(0, -1.1); p(0, -3.2); s.closePath(); const g = new T.ExtrudeGeometry(s, { depth: .35 * U, bevelEnabled: false }), y = Math.max(H(x - 4, 0), H(x, 0), H(x + 4, 0)); g.rotateX(-Math.PI / 2); g.rotateY(Math.PI); g.translate(x * U, (ch + y - .05) * U, 0); if (Math.abs(H(x - 4, 0) - H(x + 5, 0)) < .4) put(g, grey); }
    out.kind = P; return out;
  }
  window.Piston3D = { build };
})();
