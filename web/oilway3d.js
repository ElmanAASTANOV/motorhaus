/* OilWay3D: the oil inside the moving parts of the running engine (mm): through the drilled crankshaft to every rod bearing, off its sides, from the jets in the block
   to the underside of the pistons (or into the channel inside the crown), and the drops that fall back. PumpLine3D draws the way before it and the head, and calls attach().
   jets: type = hook (a nozzle of its own), seat (in the seats of the main bearings), double (one body for two cylinders); side = ex, in or empty (the side of the long channel);
   open, close = pressure in bar; channel = a ring inside the crown; second = jets on the other side that the engine computer switches. */
(function () {
  const T = window.THREE, U = .01, PI = Math.PI, TAU = PI * 2, D = PI / 180, mix = (a, b, k) => a + (b - a) * k, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), sub = (a, b) => a.map((x, i) => x - b[i]), wrap = (a, m) => ((a % m) + m) % m;

  /* s: way in mm, w: strength, c: round the pipe */
  const VERT = 'attribute float s,w,c;uniform float x0,x1;varying float S,W,C;varying vec3 n,v;void main(){vec4 p=modelViewMatrix*vec4(position,1.);S=s;C=c;W=w*step(x0,position.x)*step(position.x,x1);n=normalize(normalMatrix*normal);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}';
  const FRAG = 'uniform float t,K,J;varying float S,W,C;varying vec3 n,v;void main(){float f=abs(dot(normalize(n),normalize(v))),rim=pow(1.-f,2.4),u=sin((S-t)*.105+sin(C*6.2832)*.7)*.5+.5,b=u*u;vec3 y=mix(vec3(.80,.36,.04),vec3(1.,.66,.16),b);y=y*(.5+.75*b)*(.6+.4*f)+vec3(1.,.86,.55)*rim*.3;float a=clamp((.42+.5*b+.25*rim)*W,0.,1.)*K*J;gl_FragColor=vec4(y*a,a*.92);}';
  const JETV = 'uniform float J;varying float S,H;varying vec3 n,v;void main(){float l=length(modelMatrix[1].xyz)*100.;H=position.y;S=position.y*l;vec3 q=position;q.xz*=mix(1.,1.7,position.y)*mix(.4,1.,J);vec4 p=modelViewMatrix*vec4(q,1.);n=normalize(normalMatrix*vec3(normal.x,0.,normal.z));v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}';
  const JETF = 'uniform float t,K,J;varying float S,H;varying vec3 n,v;void main(){float f=abs(dot(normalize(n),normalize(v))),u=fract((S-t*2.2)/26.),b=smoothstep(0.,.5,u)*smoothstep(1.,.7,u);vec3 y=mix(vec3(.92,.46,.06),vec3(1.,.84,.42),b);float a=(.34+.5*b)*(.35+.65*f)*smoothstep(J*1.02,J*.9,H)*smoothstep(0.,.05,J)*K;gl_FragColor=vec4(y*a,a*.8);}';
  const DROPV = 'varying vec3 n,v;void main(){vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}';
  const DROPF = 'uniform float K;varying vec3 n,v;void main(){float f=abs(dot(normalize(n),normalize(v)));vec3 h=normalize(vec3(-.4,.8,.5));float g=pow(max(0.,dot(normalize(n),h)),18.);gl_FragColor=vec4((mix(vec3(.72,.30,.03),vec3(1.,.68,.18),f)+g*.7)*K,K);}';

  function Liquid() {
    const P = [], N = [], S = [], W = [], C = [], I = [], put = (p, n, s, w, c) => { P.push(p[0] * U, p[1] * U, p[2] * U); N.push(n[0], n[1], n[2]); S.push(s); W.push(w); C.push(c); };
    const grid = (a, m) => { for (let i = 0; i < m; i++) { const p = a + i, q = p + m + 1; I.push(p, q, p + 1, q, q + 1, p + 1); } }, me = {
      /* straight pipes from point to point */
      pipe(L, r, o) { o = o || {}; let s = o.s || 0; const w = o.w == null ? 1 : o.w, m = o.seg || 10; for (let k = 0; k < L.length - 1; k++) { const a = new T.Vector3(...L[k]), b = new T.Vector3(...L[k + 1]), d = b.clone().sub(a), l = d.length(); if (l < .5) continue; d.normalize(); const e = new T.Vector3(Math.abs(d.x) > .8 ? 0 : 1, Math.abs(d.x) > .8 ? 1 : 0, 0).cross(d).normalize(), f = d.clone().cross(e), n = Math.max(1, Math.round(l / 14)), base = P.length / 3; for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const t = j / m * TAU, q = e.clone().multiplyScalar(Math.cos(t)).addScaledVector(f, Math.sin(t)), p = a.clone().lerp(b, i / n).addScaledVector(q, r); put([p.x, p.y, p.z], [q.x, q.y, q.z], s + l * i / n, w, j / m); } for (let i = 0; i < n; i++) grid(base + i * (m + 1), m); s += l; } return s; },
      /* a film round a journal that lies along x */
      film(x, y, z, r, width, o) { const m = 44, base = P.length / 3; for (let i = 0; i <= 1; i++) for (let j = 0; j <= m; j++) { const t = j / m * TAU, n = [0, Math.cos(t), Math.sin(t)]; put([x + (i - .5) * width, y + n[1] * r, z + n[2] * r], n, (o.s || 0) + Math.round(TAU * r / 59.84) * 59.84 * j / m, o.w, i * .5); } grid(base, m); },
      /* half a ring that lies flat, from angle a on */
      arc(y, R, r, a, span, o) { const m = 9, n = 30, base = P.length / 3; for (let i = 0; i <= n; i++) { const t = a + span * i / n, c = Math.cos(t), q = Math.sin(t); for (let j = 0; j <= m; j++) { const e = j / m * TAU, k = Math.cos(e), h = Math.sin(e); put([(R + r * k) * c, y + r * 1.25 * h, (R + r * k) * q], [k * c, h, k * q], (o.s || 0) + Math.abs(span) * R * i / n, o.w == null ? 1 : o.w, j / m); } } for (let i = 0; i < n; i++) grid(base + i * (m + 1), m); },
      /* oil that spreads under the crown from where the jet hits */
      disc(x, y, z, R, w) { const m = 36, n = 5, base = P.length / 3; for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const t = j / m * TAU, q = R * (.06 + .94 * i / n); put([x + Math.cos(t) * q, y, z + Math.sin(t) * q], [0, 1, 0], q, w * (1 - i / n) ** .7, 0); } for (let i = 0; i < n; i++) grid(base + i * (m + 1), m); },
      build() { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('s', new T.Float32BufferAttribute(S, 1)); g.setAttribute('w', new T.Float32BufferAttribute(W, 1)); g.setAttribute('c', new T.Float32BufferAttribute(C, 1)); g.setIndex(I); return g; }
    }; return me;
  }

  function attach({ M, G, mat, parts, cyls, jets, bar, gallery, mains, piston }) {
    const t = { value: 0 }, K = { value: 0 }, one = { value: 1 }, x0 = { value: -1e3 }, x1 = { value: 1e3 }, big = { x0: { value: -1e3 }, x1: { value: 1e3 } }, all = [], R = M.bore / 2 - .35, Rb = M.pinR + 8.5, Rs = M.wristR + 6;
    const liquid = (J, r) => new T.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, premultipliedAlpha: true, side: T.DoubleSide, toneMapped: false, uniforms: { t, K, J, x0: r ? x0 : big.x0, x1: r ? x1 : big.x1 } });
    const add = (parent, geo, m, order) => { const q = new T.Mesh(geo, m); q.renderOrder = order || 7; q.visible = false; parent.add(q); all.push(q); return q; };
    // ---------- the crank as clear glass, and the oil inside it
    const clear = (r) => new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false, uniforms: { K, x0: r ? x0 : big.x0, x1: r ? x1 : big.x1 }, vertexShader: 'varying vec3 n,v;varying float X;void main(){vec4 p=modelViewMatrix*vec4(position,1.);X=position.x;n=normalize(normalMatrix*normal);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}', fragmentShader: 'uniform float K,x0,x1;varying vec3 n,v;varying float X;void main(){float f=1.-abs(dot(normalize(n),normalize(v)));gl_FragColor=vec4(.62,.72,.78,(.045+.55*pow(f,2.2))*' + (M.v ? '.42' : '.9') + '*K*step(x0,X)*step(X,x1));}' });
    const merge = (list, top) => { const P = [], N = []; list.forEach((m) => { const e = new T.Matrix4(); m.updateMatrix(); e.copy(m.matrix); for (let p = m.parent; p && p !== top; p = p.parent) { p.updateMatrix(); e.premultiply(p.matrix); } const g = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(e); for (const v of g.attributes.position.array) P.push(v); for (const v of g.attributes.normal.array) N.push(v); }); const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); return g; };
    const inside = (m, top) => { for (let p = m.parent; p; p = p.parent) if (p === top) return true; return false; }, was = M.crankG.rotation.x; M.crankG.rotation.x = 0;
    add(M.crankG, merge((parts.crank || []).filter((m) => inside(m, M.crankG) && m.isMesh && !m.isInstancedMesh && m.position.x / U > mains[0] - 30), M.crankG), clear(true), 6);
    if (cyls[0]) { const g = merge((parts.rods || []).filter((m) => inside(m, cyls[0].rod)), cyls[0].rod), m = clear(); cyls.forEach((o) => add(o.rod, g, m, 6)); }
    M.crankG.rotation.x = was;
    const cq = Liquid(); M.pins.forEach((p, i) => { const u = [Math.cos(p.phi * D), Math.sin(p.phi * D)], v = [-u[1], u[0]], P = (x, a, b) => [x, u[0] * a + v[0] * b, u[1] * a + v[1] * b], xm = mains[i], rr = Math.max(2.4, M.pinR * .11);
      cq.pipe([P(xm, 0, -M.mainR), P(xm, 0, M.mainR)], rr, { w: .85 }); const s = cq.pipe([P(xm, 0, 0), P(p.x, M.r, 0)], rr, { s: M.mainR }); (M.pairs ? [-1, 1] : [0]).forEach((q) => { const x = p.x + q * (M.rodW / 2 + .5); cq.pipe([P(p.x, M.r, 0), P(x, M.r + M.pinR * .72, M.pinR * .69)], rr * .85, { s }); }); cq.film(p.x, u[0] * M.r, u[1] * M.r, M.pinR + .7, M.pinW - 2, { s, w: .62 }); });
    add(M.crankG, cq.build(), liquid(one, true));
    // ---------- the rod: oil gets to the pin through a hole in the small end
    const rq = Liquid(); rq.pipe([[0, M.L + Rs + 1.5, 0], [0, M.L + M.wristR, 0]], 2.1, { w: .9 }); rq.film(0, M.L, 0, M.wristR + .5, M.rodW * .84, { w: .5 }); const rg = rq.build(), rm = liquid(one); cyls.forEach((o) => add(o.rod, rg, rm));
    // ---------- the jets
    const land = Math.min(24, M.CH * .72), kind = piston || '', deep = kind === 'omega' ? clamp(M.CH - M.wristR - 12, 5, 14) + 5.5 : 7.5, under = M.CH - deep, sets = [];
    if (jets) {
      const web = M.pinW / 2 + M.webW, seat = jets.type === 'seat', ch = jets.channel, rc = R - 9.5, J0 = { value: 0 }, list = [{ J: J0, open: jets.open, close: jets.close, flip: 1 }]; if (jets.second) list.push({ J: { value: 0 }, flip: -1 });
      list.forEach((set) => {
        set.jm = new T.ShaderMaterial({ vertexShader: JETV, fragmentShader: JETF, transparent: true, depthWrite: false, premultipliedAlpha: true, side: T.DoubleSide, toneMapped: false, uniforms: { t, K, J: set.J } }); set.wet = liquid(set.J); set.jets = []; set.balls = []; sets.push(set); const jg = new T.CylinderGeometry(1.35 * U, 1.35 * U, 1, 10, 6, true).translate(0, .5, 0), steel = mat('oilpump', 'steel', { color: 0xd3d8db, roughness: .2 }), alu = mat('oilpump', 'alu', { color: 0xc9ced1, roughness: .36, side: T.DoubleSide }), bg = new T.SphereGeometry(2.7 * U, 16, 12);
        cyls.forEach((o) => {
          const c = o.c, pin = M.pins.reduce((a, p) => (Math.abs(p.x - c.x) < Math.abs(a.x - c.x) ? p : a)), off = c.x - pin.x, dx = off ? Math.sign(off) : 1, q = M.sideIn(c.bank), cs = Math.cos(c.b * D), sn = Math.sin(c.b * D), here = (x, y, z) => [x - c.x, y * cs + z * sn, -y * sn + z * cs], valley = c.b > .1 ? -1 : c.b < -.1 ? 1 : gallery.side, sd = (jets.side === 'ex' ? -q : jets.side === 'in' ? q : valley) * set.flip;
          let x = web + 2.5 - Math.abs(off), z, y, lean, tz; if (ch) { x = Math.min(x, rc * .88); z = Math.sqrt(rc * rc - x * x); } else z = Math.min(R * .5, Math.sqrt(Math.max(60, (R - 2) ** 2 - x * x)));
          if (seat) { x = Math.min(M.sp / 2 - 5, web + 6) - Math.abs(off); y = M.mainR + 15; z = Math.max(15, M.wristR + 8); lean = -.17; tz = 0; } else { y = Math.max(M.L - M.r - M.skirt - 4, M.mainR + 22); lean = ch ? 0 : -(x - 13) / (2 * M.r + M.CH + M.skirt); tz = 0; }
          x *= dx; lean *= dx; z *= sd; const tip = [x, y, z], xo = (seat ? x : dx * Math.max(Math.abs(x), web + 5 - Math.abs(off)));
          // feed: from the long channel to the foot of the jet, past a ball that a spring holds shut
          const g0 = here(c.x + xo, gallery.y, gallery.z), yv = y - (seat ? 7 : 22), foot = [xo, yv, z + sd * (seat ? 0 : 5)], F = Liquid(); if (seat) F.pipe([here(c.x + xo, M.mainR + 3, 0), foot, [x, y, z]], 1.8, { w: .8 }); else F.pipe([g0, [xo, yv, g0[2]], [xo, yv, foot[2]], [xo, y - 5, foot[2]], [x, y - 4, z], tip], 2.3, {});
          const fm = add(o.g, F.build(), liquid(one)); void fm;
          const body = new T.LatheGeometry([[3.4, 0], [6.2, 0], [6.2, 15], [3.2, 17], [3.2, 15.4], [4.6, 13.6], [4.6, 2], [3.4, 2]].map(([r, h]) => new T.Vector2(r * U, h * U)), 26, PI * .5, PI * 1.45), bits = [[body, alu, [xo, yv - 1, foot[2]]]]; const hook = new T.CatmullRomCurve3([[xo, yv + 14, foot[2]], [xo, y - 6, foot[2]], [x, y - 4, z], [tip[0] + lean * 1, tip[1], tip[2]]].map((p) => new T.Vector3(...p.map((k) => k * U)))); if (!seat) bits.push([new T.TubeGeometry(hook, 14, 2.9 * U, 10), mat('oilpump', 'jet', { color: 0xc9ced1, roughness: .3, opacity: .55, side: T.DoubleSide }), [0, 0, 0]]); else bits[0] = [new T.CylinderGeometry(4 * U, 5 * U, 9 * U, 20), alu, [x, y - 5, z]];
          bits.forEach(([g, m, p]) => { const b = new T.Mesh(g, m); b.position.set(...p.map((k) => k * U)); o.g.add(b); (parts.oilpump = parts.oilpump || []).push(b); });
          if (!seat) { const b = new T.Mesh(bg, steel); b.position.set(xo * U, (yv + 4) * U, foot[2] * U); b.userData.y = yv + 4; o.g.add(b); (parts.oilpump).push(b); set.balls.push(b); }
          const j = add(o.g, jg, set.jm, 8), dir = new T.Vector3(lean, 1, tz); j.position.set(...tip.map((k) => k * U)); j.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.clone().normalize()); set.jets.push({ o, j, tip, lean, len: dir.length(), hit: ch ? M.CH - land + 1 : under });
          // on the piston: the ring inside the crown, or oil that spreads under it
          const wq = Liquid(); if (ch) { const a = Math.atan2(z, x), yr = M.CH - 15.5, e = [Math.cos(a) * rc, Math.sin(a) * rc]; wq.pipe([[e[0], M.CH - land - 1, e[1]], [e[0], yr, e[1]]], 2.6); [1, -1].forEach((k) => wq.arc(yr, rc, 3, a, k * PI, { s: 8 })); wq.pipe([[-e[0], yr, -e[1]], [-e[0], M.CH - land - 1, -e[1]]], 2.6, { s: 8 + PI * rc }); (o.fall = o.fall || []).push([-e[0], M.CH - land - 2, -e[1], 2.5]); }
          else { const mid = [x + lean * (M.L - y + under) * .9, z]; wq.disc(mid[0], under - 1.6, mid[1], R * .62, 1); (o.fall = o.fall || []).push([mid[0] * .6, under - 3, mid[1] * .7, R * .42]); }
          add(o.pis, wq.build(), set.wet);
        });
      });
    }
    // ---------- drops: thrown off at the sides of the big end, and falling from the piston
    const PR = 6, PF = jets ? 6 : 0, n = cyls.length * (PR + PF), dm = new T.ShaderMaterial({ vertexShader: DROPV, fragmentShader: DROPF, transparent: true, depthWrite: false, premultipliedAlpha: true, toneMapped: false, uniforms: { K } }), drops = new T.InstancedMesh(new T.IcosahedronGeometry(U, 2), dm, Math.max(1, n)), O = new T.Object3D(), L = Array.from({ length: n }, (_, i) => ({ c: cyls[Math.floor(i / (PR + PF))], fall: i % (PR + PF) >= PR, wait: (i * .618034 % 1) * 1.6, on: false, p: [0, 0, 0], v: [0, 0, 0], r: 1.3 + (i * .7548777 % 1) * 1.1, k: i })); drops.frustumCulled = false; drops.renderOrder = 8; drops.visible = false; G.add(drops); O.scale.setScalar(0); O.updateMatrix(); L.forEach((_, i) => drops.setMatrixAt(i, O.matrix));
    let seed = .37; const rnd = () => (seed = (seed * 16807.13 + .1234) % 1), floor = -(M.cw + 26), hw = M.cw + 8; let ang = 0, last = null, solo = false, on = false;
    const p0 = bar && bar[0] ? bar[0] * 1.4 : 1.2, p1 = bar ? bar[2] || bar[1] : 4.2, press = (rpm) => (rpm < 1 ? 0 : mix(p0, p1, clamp((rpm - 800) / 2800, 0, 1)));
    function step(dt, rpm) {
      const w = last == null || dt <= 0 ? 0 : clamp((wrap(ang - last + 360, 720) - 360) * D / dt, -60, 60); last = ang; const run = rpm > 1, p = press(rpm); if (run) t.value = (t.value + (60 + Math.min(260, rpm * .035)) * dt) % 5984;
      sets.forEach((s) => { const J = s.J, go = run && (s.open == null || p > (J.value > .5 ? s.close : s.open)) ? 1 : 0; J.value += (go - J.value) * (1 - Math.exp(-dt * 5)); s.balls.forEach((b) => { b.position.y = (b.userData.y + 3.4 * J.value) * U; }); });
      if (K.value < .012) return; const J = sets.length ? Math.max(...sets.map((s) => s.J.value)) : 0;
      L.forEach((d, i) => {
        const o = d.c, c = o.c;
        if (!d.on) { d.wait -= dt; if (d.wait > 0 || !run || (d.fall && J < .6) || (solo && o !== cyls[0])) return; d.on = true; d.age = 0;
          if (d.fall) { const f = o.fall[d.k % o.fall.length], a = rnd() * TAU, q = Math.sqrt(rnd()) * f[3], y = o.pis.position.y / U + f[1], z = f[2] + Math.sin(a) * q, cs = Math.cos(c.b * D), sn = Math.sin(c.b * D); d.p = [c.x + f[0] + Math.cos(a) * q, y * cs - z * sn, y * sn + z * cs]; d.v = [0, -20 * cs, -20 * sn]; }
          else { const e = (ang + c.phi) * D, h = rnd() * TAU, P = [M.r * Math.cos(e), M.r * Math.sin(e)], q = Rb * .92, vt = w * M.r; d.p = [c.x + (rnd() < .5 ? -1 : 1) * (M.rodW / 2 + 1.5), P[0] + Math.cos(h) * q, P[1] + Math.sin(h) * q]; d.v = [(rnd() - .5) * 30, -Math.sin(e) * vt * .8 + Math.cos(h) * 34, Math.cos(e) * vt * .8 + Math.sin(h) * 34]; } }
        d.age += dt; d.v[1] -= 210 * dt; for (let j = 0; j < 3; j++) d.p[j] += d.v[j] * dt; const out = d.p[1] < floor || (d.p[1] < M.cw && Math.abs(d.p[2]) > hw) || d.age > 3; if (out) { d.on = false; d.wait = .1 + rnd() * .5; } O.position.set(d.p[0] * U, d.p[1] * U, d.p[2] * U); O.scale.setScalar(out ? 0 : d.r * clamp(d.age * 9, 0, 1)); O.scale.y *= 1.15; O.updateMatrix(); drops.setMatrixAt(i, O.matrix);
      }); drops.instanceMatrix.needsUpdate = true;
    }
    return {
      press, state: () => ({ bar: press, open: sets.map((s) => s.J.value) }), step,
      pose(a) { ang = a; if (!on) return; sets.forEach((s) => s.jets.forEach((q) => { const l = (q.o.pis.position.y / U + q.hit - q.tip[1]) * q.len; q.j.scale.y = Math.max(2, l) * U; })); },
      /* only the first cylinder is on the screen */
      solo(b) { solo = b; x0.value = b ? (cyls[0].c.x - M.sp * .56) * U : -1e3; x1.value = b ? (cyls[0].c.x + M.sp * .56) * U : 1e3; if (b) L.forEach((d, i) => { if (d.c !== cyls[0]) { d.on = false; O.scale.setScalar(0); O.updateMatrix(); drops.setMatrixAt(i, O.matrix); } }); },
      tint(k, want) { K.value += (want - K.value) * k; const b = K.value > .012; if (b !== on) { on = b; all.forEach((m) => { m.visible = b; }); drops.visible = b; if (b) this.pose(ang); } }
    };
  }
  window.OilWay3D = { attach };
})();
