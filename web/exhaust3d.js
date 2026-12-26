/* Exhaust3D: the exhaust side of an engine without a turbo, in mm. Every exhaust port gets its own pipe; the pipes of a group join, pass the catalyst and run back under the engine.
   Exhaust3D.attach({M, root, spec, frontX, rearX, light}) draws it; spec.exhaust says which kind: tube, cast or log, the groups, the catalyst, the probes. Needs THREE.
   Each cylinder sends its own puff of gas when its exhaust valves open. The puff is tied to the crank angle and to the length of the pipe it has gone. */
(function () {
  const T = window.THREE, U = .01, PI = Math.PI, TAU = PI * 2, D = PI / 180, W = .4;            // W: degrees of the crank for each mm of pipe, as on the turbo engines
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t, wrap = (a, m) => ((a % m) + m) % m;
  const add = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => add(a, b, -1), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = (a) => Math.hypot(a[0], a[1], a[2]), unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, dist = (a, b) => len(sub(a, b));
  const rgb = (h) => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255], ramp = (L) => { const A = L.map(([s, h]) => [s, rgb(h)]); return (s) => { if (s <= A[0][0]) return A[0][1]; for (let i = 1; i < A.length; i++) if (s < A[i][0]) { const t = (s - A[i - 1][0]) / (A[i][0] - A[i - 1][0]); return A[i - 1][1].map((x, j) => mix(x, A[i][1][j], t)); } return A[A.length - 1][1]; }; };

  // ---------- a bag of triangles; every triangle is turned so that it faces its own normal
  function Bag() {
    const P = [], N = [], C = [], X = [], I = [];
    return {
      v(p, n, c, uv) { P.push(p[0] * U, p[1] * U, p[2] * U); N.push(n[0], n[1], n[2]); C.push(c[0], c[1], c[2]); X.push(uv ? uv[0] : 0, uv ? uv[1] : 0); return P.length / 3 - 1; },
      tri(a, b, c) { const q = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], A = q(a), f = cross(sub(q(b), A), sub(q(c), A)); if (f[0] * f[0] + f[1] * f[1] + f[2] * f[2] < 1e-14) return; if (f[0] * (N[a * 3] + N[b * 3] + N[c * 3]) + f[1] * (N[a * 3 + 1] + N[b * 3 + 1] + N[c * 3 + 1]) + f[2] * (N[a * 3 + 2] + N[b * 3 + 2] + N[c * 3 + 2]) < 0) I.push(a, c, b); else I.push(a, b, c); },
      quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); },
      flat(pts, n, c, uvs) { const k = pts.map((p, i) => this.v(p, n, c, uvs && uvs[i])); for (let i = 1; i < k.length - 1; i++) this.tri(k[0], k[i], k[i + 1]); },
      ring(A, B, n, c) { let p = null; A.forEach((a, i) => { const q = [this.v(a, n, c), this.v(B[i], n, c)]; if (p) this.quad(p[0], q[0], q[1], p[1]); p = q; }); },
      count: () => I.length / 3,
      mesh(m) { const g = new T.BufferGeometry(), f = (k, A, n) => g.setAttribute(k, new T.Float32BufferAttribute(A, n)); f('position', P, 3); f('normal', N, 3); f('color', C, 3); f('uv', X, 2); g.setIndex(I); return new T.Mesh(g, m); },
    };
  }

  // ---------- the middle line of a pipe: straight pieces with round bends, as a pipe bender makes them. pts: [x, y, z, radius of the bend]
  function route(pts, up) {
    const K = []; let tight = 1e9; const put = (p, t) => { const l = K[K.length - 1]; if (l && dist(l.p, p) < .05) return; K.push({ p, t, s: l ? l.s + dist(l.p, p) : 0 }); };
    pts = pts.filter((p, i) => !i || dist(p, pts[i - 1]) > .5); const n = pts.length; let d1 = unit(sub(pts[1], pts[0])); put(pts[0].slice(0, 3), d1);
    for (let i = 1; i < n - 1; i++) {
      const A = pts[i - 1], B = pts[i], C = pts[i + 1], d2 = unit(sub(C, B)), an = Math.acos(clamp(dot(d1, d2), -1, 1)); if (an < .012) { put(B.slice(0, 3), d1); d1 = d2; continue; }
      const h = Math.tan(an / 2), t = Math.min((B[3] || 60) * h, dist(A, B) * (i === 1 ? .97 : .5), dist(B, C) * (i === n - 2 ? .97 : .5)), r = t / h, a = add(B, d1, -t), nh = unit(sub(d2, add([0, 0, 0], d1, dot(d1, d2)))), o = add(a, nh, r), m = Math.max(3, Math.ceil(an / .1));
      tight = Math.min(tight, r); for (let k = 0; k <= m; k++) { const q = an * k / m, c = Math.cos(q), s = Math.sin(q); put(add(add(o, nh, -r * c), d1, r * s), unit(add(add([0, 0, 0], d1, c), nh, s))); } d1 = d2;
    }
    put(pts[n - 1].slice(0, 3), d1);
    let nn = up || (Math.abs(K[0].t[1]) < .9 ? [0, 1, 0] : [1, 0, 0]); K.forEach((k) => { nn = unit(add(nn, k.t, -dot(nn, k.t))); k.n = nn; });
    const L = K[K.length - 1].s; let j = 0;
    return {
      L, K, tight, at(s) { if (s < K[j].s) j = 0; while (j < K.length - 2 && K[j + 1].s < s) j++; const a = K[j], b = K[j + 1], f = (s - a.s) / (b.s - a.s || 1), p = add(a.p, sub(b.p, a.p), f), t = unit(add(a.t, sub(b.t, a.t), clamp(f, 0, 1))); let q = add(a.n, sub(b.n, a.n), clamp(f, 0, 1)); q = unit(add(q, t, -dot(q, t))); return { p, t, n: q, b: cross(t, q), s }; },
      find(fn) { for (let i = 0; i <= 400; i++) if (fn(this.at(L * i / 400).p)) return L * i / 400; return L; },
    };
  }
  const on = (F, r, a, k) => { const c = Math.cos(a) * r, s = Math.sin(a) * r; return [F.p[0] + F.n[0] * c + F.b[0] * s + F.t[0] * (k || 0), F.p[1] + F.n[1] * c + F.b[1] * s + F.t[1] * (k || 0), F.p[2] + F.n[2] * c + F.b[2] * s + F.t[2] * (k || 0)]; }, dirOf = (F, a) => { const c = Math.cos(a), s = Math.sin(a); return [F.n[0] * c + F.b[0] * s, F.n[1] * c + F.b[1] * s, F.n[2] * c + F.b[2] * s]; }, turn = (F, d) => Math.atan2(dot(d, F.b), dot(d, F.n));

  /* one pipe with a true wall. o.a, o.b: from and to; o.rho(angle, s): outer radius; o.wall; o.col(s, angle); o.win: windows {a, b, h: half angle, d: the side they look to}; o.seg: corners; o.step; o.more: extra places; o.in: colour of the inner wall */
  function pipe(bag, path, o) {
    const S = new Set(), a0 = o.a, b0 = o.b, step = o.step || 22, put = (s) => { if (s >= a0 && s <= b0) S.add(+s.toFixed(2)); }; put(a0); put(b0); const m = Math.max(1, Math.ceil((b0 - a0) / step)); for (let i = 1; i < m; i++) put(mix(a0, b0, i / m)); path.K.forEach((k) => put(k.s)); (o.more || []).forEach(put);
    const Wn = (o.win || []).map((w) => { const F = path.at((w.a + w.b) / 2), H = w.h, e = Math.min((w.b - w.a) / 2, H * o.rho(turn(F, w.d), (w.a + w.b) / 2) * 1.05); for (let i = 0; i <= 8; i++) { const c = e * (1 - Math.cos(i / 8 * PI / 2)); put(w.a + c); put(w.b - c); } return { a: w.a, b: w.b, H, e, f: turn(F, w.d) }; }).sort((p, q) => p.a - q.a);
    for (let i = 1; i < Wn.length; i++) Wn[i].f = Wn[i - 1].f + (wrap(Wn[i].f - Wn[i - 1].f + PI, TAU) - PI);
    const L = [...S].sort((p, q) => p - q), N = o.seg || 26, cut = o.cut || CUT, wall = o.wall || 1.8, hasIn = o.in !== null, inC = o.in || [.3, .2, .16]; let last = null;
    const face = (s) => { if (!Wn.length) return 0; if (s <= Wn[0].a) return Wn[0].f; for (let i = 0; i < Wn.length; i++) { if (s <= Wn[i].b) return Wn[i].f; if (i < Wn.length - 1 && s < Wn[i + 1].a) return mix(Wn[i].f, Wn[i + 1].f, (s - Wn[i].b) / (Wn[i + 1].a - Wn[i].b)); } return Wn[Wn.length - 1].f; };
    const half = (s) => { for (const w of Wn) if (s > w.a && s < w.b) { const q = Math.min(1, Math.min(s - w.a, w.b - s) / w.e); return w.H * Math.sqrt(1 - (1 - q) * (1 - q)); } return 0; };
    L.forEach((s, j) => {
      const F = path.at(s), h = half(s), f0 = face(s), now = { out: [], inn: [], h, F, s }, sl = (f) => (o.rho(f, Math.min(b0, s + 1)) - o.rho(f, Math.max(a0, s - 1))) / (Math.min(b0, s + 1) - Math.max(a0, s - 1));
      for (let i = 0; i <= N; i++) { const f = f0 + h + (TAU - 2 * h) * i / N, r = o.rho(f, s), e = dirOf(F, f), g = dirOf(F, f + PI / 2), dp = o.round ? 0 : (o.rho(f + .03, s) - o.rho(f - .03, s)) / .06 / r, n = unit(add(add(e, g, -dp), F.t, -sl(f))); now.out.push(bag.v(on(F, r, f), n, o.col(s, f))); if (hasIn) now.inn.push(bag.v(on(F, r - wall, f), [-n[0], -n[1], -n[2]], inC)); if (i === 0 || i === N) { const nn = dirOf(F, f + (i ? PI / 2 : -PI / 2)); now[i ? 'e1' : 'e0'] = [bag.v(on(F, r, f), nn, cut), bag.v(on(F, r - wall, f), nn, cut)]; } }
      if (last) { for (let i = 0; i < N; i++) { bag.quad(last.out[i], last.out[i + 1], now.out[i + 1], now.out[i]); if (hasIn) bag.quad(last.inn[i], last.inn[i + 1], now.inn[i + 1], now.inn[i]); } if (last.h > 0 || h > 0) ['e0', 'e1'].forEach((k) => bag.quad(last[k][0], last[k][1], now[k][1], now[k][0])); }
      if ((j === 0 && o.capA) || (j === L.length - 1 && o.capB)) { const A = [], B = []; for (let i = 0; i <= N; i++) { const f = i / N * TAU, r = o.rho(f, s); A.push(on(F, r, f)); B.push(on(F, r - wall, f)); } bag.ring(A, B, j ? F.t : F.t.map((x) => -x), cut); }
      last = now;
    });
  }
  const CUT = rgb(0xe2dcd2);
  // the outline of several round pipes side by side, seen from their middle
  const lobes = (cs, r, floor) => { const L = cs.map(([x, y]) => [Math.hypot(x, y), Math.atan2(y, x)]); return (f) => { let m = floor; for (const [d, a] of L) { const s = d * Math.sin(f - a); if (Math.abs(s) < r) { const q = d * Math.cos(f - a) + Math.sqrt(r * r - s * s); if (q > m) m = q; } } return m; }; };
  // a short turned part on an axis: profile [radius, height], colour for each step
  function lathe(bag, p, d, pts, col, n, w0) { const u = unit(Math.abs(d[1]) < .9 ? cross(d, [0, 1, 0]) : cross(d, [1, 0, 0])), F = { p, t: d, n: u, b: cross(d, u) }; n = n || 14; for (let i = 0; i < pts.length - 1; i++) { const [r0, h0] = pts[i], [r1, h1] = pts[i + 1], dr = r1 - r0, dh = h1 - h0, l = Math.hypot(dr, dh); if (l < .001) continue; let q = null; for (let k = 0; k <= n; k++) { const a = (w0 || 0) + k / n * TAU, e = dirOf(F, a), nn = unit(add(add([0, 0, 0], e, dh / l), d, -dr / l)), v = [bag.v(on(F, r0, a, h0), nn, col), bag.v(on(F, r1, a, h1), nn, col)]; if (q) bag.quad(q[0], q[1], v[1], v[0]); q = v; } } }
  function hex(bag, p, d, r, h, col) { const u = unit(Math.abs(d[1]) < .9 ? cross(d, [0, 1, 0]) : cross(d, [1, 0, 0])), F = { p, t: d, n: u, b: cross(d, u) }, c = r * .12; for (let k = 0; k < 6; k++) { const a = k / 6 * TAU, b = (k + 1) / 6 * TAU, nn = dirOf(F, (a + b) / 2); bag.flat([on(F, r, a), on(F, r, b), on(F, r, b, h - c), on(F, r, a, h - c)], nn, col); bag.flat([on(F, r, a, h - c), on(F, r, b, h - c), on(F, r - c * 1.6, b, h), on(F, r - c * 1.6, a, h)], unit(add(nn, d, 1)), col); } bag.flat(Array.from({ length: 6 }, (_, k) => on(F, r - c * 1.6, k / 6 * TAU, h)), d, col); }
  const NUT = rgb(0xb98d57), STUD = rgb(0x8d9397), ZINC = rgb(0xbdb9a8);
  // a flange across a pipe: a plate with an ear for every bolt; two plates with a seal between them when pair is set
  function flange(bag, path, s, r, o) {
    const n = o.bolts || 2, t = o.t || 9, ear = o.ear || 8.5, rb = r + ear + (o.gap || 3.5), f0 = o.turn || 0, cs = [[0, 0]].concat(Array.from({ length: n }, (_, i) => [Math.cos(f0 + i / n * TAU) * rb, Math.sin(f0 + i / n * TAU) * rb])), body = lobes([[0, 0]], r + 6.5, 0), ears = lobes(cs.slice(1), ear, 0), N = 96;
    const bridge = (f) => { let m = 0; for (let i = 0; i < n; i++) { const a = Math.abs(wrap(f - f0 - i / n * TAU + PI, TAU) - PI), top = rb + ear, w = Math.acos((r + 6.5) / top) * .98; if (a < w) { const e = Math.asin(ear / rb), lim = Math.max(e * .8, .001); m = Math.max(m, a < lim ? 0 : (r + 6.5) / Math.cos(Math.min(w - a, 1.3))); } } return m; }, out = (f) => Math.max(body(f), ears(f), bridge(f)); const col = o.col || rgb(0x9a9894);
    const plate = (a, b) => { const A = path.at(a), B = path.at(b), oa = [], ob = [], ia = [], ib = []; for (let i = 0; i <= N; i++) { const f = i / N * TAU, q = out(f); oa.push(on(A, q, f)); ob.push(on(B, q, f)); ia.push(on(A, r - 1, f)); ib.push(on(B, r - 1, f)); } let l = null; for (let i = 0; i <= N; i++) { const f = i / N * TAU, dq = (out(f + .02) - out(f - .02)) / .04 / out(f), nn = unit(add(dirOf(A, f), dirOf(A, f + PI / 2), -dq)), v = [bag.v(oa[i], nn, col), bag.v(ob[i], nn, col)]; if (l) bag.quad(l[0], l[1], v[1], v[0]); l = v; } bag.ring(oa, ia, A.t.map((x) => -x), col); bag.ring(ob, ib, B.t, col); };
    if (o.pair) { plate(s - t - .8, s - .8); plate(s + .8, s + t + .8); } else plate(s, s + t);
    const e0 = o.pair ? s - t - .8 : s, e1 = o.pair ? s + t + .8 : s + t, A = path.at(e0), B = path.at(e1); for (let i = 0; i < n; i++) { const f = f0 + i / n * TAU, a = on(A, rb, f), b = on(B, rb, f), k = A.t.map((x) => -x); hex(bag, a, k, 6.4, 5.6, o.nut || NUT); hex(bag, b, B.t, 6.4, 5.6, o.nut || NUT); lathe(bag, add(b, B.t, 5), B.t, [[3.4, 0], [3.4, 5], [2.4, 6], [0, 6]], STUD, 10); }
  }

  // ---------- pictures for the honeycomb: the open ends and the long channels
  let combs = null; function comb() {
    if (combs) return combs; const make = (fn) => { const c = document.createElement('canvas'); c.width = c.height = 128; fn(c.getContext('2d')); const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.encoding = T.sRGBEncoding; t.anisotropy = 8; return t; };
    combs = {
      ceramic: make((g) => { g.fillStyle = '#2e2013'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#fff'; for (let i = 0; i < 4; i++) { g.fillRect(i * 32, 0, 9, 128); g.fillRect(0, i * 32, 128, 9); } }),
      metal: make((g) => { g.fillStyle = '#2a1f15'; g.fillRect(0, 0, 128, 128); g.strokeStyle = '#fff'; g.lineWidth = 5; for (let r = 0; r < 4; r++) { g.beginPath(); g.moveTo(0, r * 32 + 2); g.lineTo(128, r * 32 + 2); g.stroke(); g.beginPath(); for (let x = -2; x <= 130; x += 2) { const y = r * 32 + 17 - 12 * Math.cos(x / 32 * TAU); x < 0 ? g.moveTo(x, y) : g.lineTo(x, y); } g.stroke(); } }),
      lines: make((g) => { for (let i = 0; i < 8; i++) { const q = g.createLinearGradient(0, i * 16, 0, i * 16 + 16); q.addColorStop(0, '#fff'); q.addColorStop(.2, '#e8e0d4'); q.addColorStop(.32, '#3a2a1a'); q.addColorStop(.8, '#5d4630'); q.addColorStop(1, '#fff'); g.fillStyle = q; g.fillRect(0, i * 16, 128, 16); } }),
    }; return combs;
  }

  // ---------- gas: light that runs along the inside of the pipes; same look as the exhaust of the turbo engines
  /* q: way gone in mm, angle at which the valve opens (-1: the joined gas of a group), strength, 1 on the cut face of a catalyst; y: the cylinder, or minus the number of the group. F: two rows of three opening angles for each group */
  const VERT = `attribute vec3 c;attribute vec4 q;attribute float y;varying vec3 vc,n,v;varying vec4 w;uniform float t,a,P,E,W,sel,selF,selG;uniform vec3 F[8];
float puff(float h){return smoothstep(0.,16.,h)*(.3+.95*exp(-h/44.))*(1.-smoothstep(E-60.,E,h));}
void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);v=normalize(-p.xyz);vc=c;gl_Position=projectionMatrix*p;float m=.5+.5*sin((q.x-t)*.0571);m*=m;float z=0.,on=1.;
if(y>0.)z=puff(mod(a-q.y-q.x*W,720.));else if(sel>.5)z=puff(mod(a-selF-q.x*W,720.));else{int j=int(-y-.5)*2;for(int i=0;i<3;i++){float f=F[j][i];if(f>-900.)z+=puff(mod(a-f-q.x*W,720.));f=F[j+1][i];if(f>-900.)z+=puff(mod(a-f-q.x*W,720.));}}
if(sel>.5)on=y>0.?step(abs(y-sel),.5):step(abs(-y-selG),.5);float b=min(1.25,z)+.03;b=mix(b,.42+.42*m,sel>.5?0.:P);w=vec4(b,mix(.05,1.,on)*q.z,q.z*mix(.35,1.,on),q.w);}`;
  const FRAG = `uniform float K,B;varying vec3 vc,n,v;varying vec4 w;
void main(){float f=abs(dot(normalize(n),normalize(v)));f=mix(f,1.,w.w);float core=pow(f,1.2)*w.y,rim=pow(1.-f,3.);vec3 gas=vc*(.16+1.02*w.x)*B;float k=K*min(1.,w.z*1.6);
gl_FragColor=vec4((gas*core*.95+vec3(.6,.7,.78)*rim*.34*w.z)*K,clamp((core*(.05+.72*w.x*(1.-.75*w.w))+rim*.24*w.z)*k,0.,1.));}`;
  function Gas() {
    const P = [], N = [], C = [], Q = [], Y = [], I = [];
    return {
      row(pts, ns, c, q, y) { const b = P.length / 3; pts.forEach((p, i) => { P.push(p[0] * U, p[1] * U, p[2] * U); N.push(...ns[i]); C.push(...c); Q.push(...q); Y.push(y); }); return b; },
      join(a, b, n) { for (let i = 0; i < n; i++) I.push(a + i, b + i, a + i + 1, b + i, b + i + 1, a + i + 1); },
      tube(path, a, b, rho, seg, col, s0, f, y, k, more) { const S = new Set([a, b]); const m = Math.ceil((b - a) / 26); for (let i = 1; i < m; i++) S.add(mix(a, b, i / m)); path.K.forEach((q) => { if (q.s > a && q.s < b) S.add(q.s); }); (more || []).forEach((s) => { if (s > a && s < b) S.add(s); }); let l = -1; [...S].sort((p, q) => p - q).forEach((s) => { const F = path.at(s), pt = [], nn = []; for (let i = 0; i <= seg; i++) { const u = i / seg * TAU; pt.push(on(F, rho(u, s), u)); nn.push(dirOf(F, u)); } const r = this.row(pt, nn, col(s0 + s), [s0 + s, f, k ? k(s) : 1, 0], y); if (l >= 0) this.join(l, r, seg); l = r; }); },
      empty: () => !I.length,
      mesh(m) { const g = new T.BufferGeometry(), f = (k, A, n) => g.setAttribute(k, new T.Float32BufferAttribute(A, n)); f('position', P, 3); f('normal', N, 3); f('c', C, 3); f('q', Q, 4); f('y', Y, 1); g.setIndex(I); const q = new T.Mesh(g, m); q.renderOrder = 7; q.frustumCulled = false; return q; },
    };
  }

  // ---------- the whole exhaust
  function attach(o) {
    const { M, root, spec, rearX, light } = o, X = spec.exhaust, kind = X.kind || 'tube', H = M.deck, flat = M.layout === 'flat', group = new T.Group(); root.add(group);
    const FACE = M.bore / 2 + 40, up = H + (M.four ? 36 : 32), r = X.r || clamp(M.bore * .235, 15, 23), wall = kind === 'cast' || X.iron ? 4.5 : kind === 'log' ? 2.6 : 1.8, out = X.out || (kind === 'cast' ? 26 : kind === 'log' ? 30 : 34), Rf = 150;
    const G = (X.groups || (M.v ? [0, 1].map((b) => M.cyl.filter((c) => c.bank === b).map((c) => c.c)) : [M.cyl.map((c) => c.c)])), byC = {}; M.cyl.forEach((c) => { byC[c.c] = c; });
    // the port of a cylinder in the space of the engine: middle of its face, the way out and the way up
    const port = (c) => { const q = c.b * D, z = -M.sideIn(c.bank), rot = (y, zz) => [0, y * Math.cos(q) - zz * Math.sin(q), y * Math.sin(q) + zz * Math.cos(q)], p = rot(up, z * FACE); p[0] = c.x; return { c, p, o: rot(0, z), u: rot(1, 0), x: c.x, open: wrap(c.a + M.ec - M.edur / 2, 720) }; };
    const bags = {}, side = (s) => { const k = light ? 0 : s; return bags[k] || (bags[k] = { s, steel: Bag(), iron: Bag(), soft: Bag(), face: Bag(), chan: Bag(), gas: Gas() }); };
    const HEAT = kind === 'log' ? ramp([[0, 0x9a8272], [160, 0xa39488], [420, 0xb3aeaa], [700, 0xbfc2c3]]) : ramp([[0, 0xb08a63], [70, 0xa9866e], [150, 0xa08f88], [280, 0xb1aca8], [520, 0xc0c3c4]]), IRON = [rgb(0x6d625b), rgb(0x5a534f)], HOTIN = rgb(0x8a4a2a);
    const GAS = ramp([[0, 0xff7626], [260, 0xff5212], [620, 0xd8501c], [900, 0xb14a24], [1300, 0x8a3a22]]), iron = (s, f) => { const q = .5 + .5 * Math.sin(s * .21 + f * 3.1) * Math.sin(s * .083 - f * 5.3); return IRON[0].map((x, i) => mix(x, IRON[1][i], q)); };
    const FA = Array.from({ length: 8 }, () => new T.Vector3(-999, -999, -999)), track = [], info = { min: 1e9, prims: [], fit: [] };
    const yb = M.bot - 10, near = {}, sides = {};
    G.forEach((g, gi) => {
      const ps = g.map((c) => port(byC[c])).sort((a, b) => a.x - b.x), k = ps.length, s = flat ? Math.sign(ps[0].u[2]) : Math.sign(ps[0].o[2]), mx = ps.reduce((q, p) => q + p.x, 0) / k, p0 = ps[0], O = p0.o, S = side(s), row = (sides[s] = sides[s] || []), rank = row.length; row.push(gi); near[s] = 1;
      const cast = kind === 'cast', log = kind === 'log', iro = cast || !!X.iron, metal = iro ? S.iron : S.steel, eye = M.v && !flat ? unit([-.45, -.05, s * .9]) : unit([-.42, .3, s * .86]), eyeLow = unit([-.25, .45, s * .86]), R = X.pipe || (k === 1 ? r : k === 2 ? r * 1.24 : k === 3 ? r * 1.4 : k === 4 ? r * 1.52 : r * 1.7), Rc = X.catR || clamp(R * 1.85, 40, 62), nG = G.length / (M.v ? 2 : 1);
      // ----- where the joined pipe starts and which way it goes
      const C0 = p0.p, lane = (() => { const need = Math.sqrt(Math.max(0, (Rf + 12) ** 2 - yb * yb)) + R; const base = Math.max(need, M.cw + 27 + R, 96); return base + (nG > 1 ? rank * (2 * R + 18) : 0); })(), end = [rearX + 220, yb, s * lane];
      const cat = X.cat || null, closeCat = cat && cat.at === 'near', nb = cat ? cat.bricks || 1 : 0, bl = cat ? cat.len || (nb > 1 ? 62 : 104) : 0, body = nb * bl + (nb - 1) * 16 + 18, cone = 38, catL = cat ? body + cone * 2 : 0; let path, Lc = 0, rhoA = null, slots = [];
      const a = unit(X.axis ? [X.axis[0], X.axis[1], X.axis[2] * s] : M.v && !flat ? [.8, -.46, -s * .3] : cast ? [.42, -.9, s * .06] : closeCat ? [.66, -.72, s * .2] : [.68, -.71, s * .1]);
      if (k === 1) { path = null; }
      else if (log) { const drop = X.drop || 34, zz = (p) => add(add(p.p, O, out + r), [0, -1, 0], drop); const A = zz(ps[0]), B = zz(ps[k - 1]); path = [add(A, [1, 0, 0], -r * 1.1), add(B, [1, 0, 0], 42)]; }
      else { const f = X.start || (M.v ? [52, -64, -14] : cast ? [6, -78, 40] : k > 3 ? [40, -138, 42] : closeCat ? [8, -92, 40] : [58, -132, 42]); path = [[mx + f[0], C0[1] + f[1], C0[2] + (M.v ? O[2] * 34 : 0) + s * f[2]]]; }
      // ----- the joining piece: pipes in a ring (tube) or side by side (cast)
      if (k > 1 && !log) {
        Lc = X.join || (cast ? 62 : 54 + k * 11); const C = path[0], n0 = unit(add([1, 0, 0], a, -a[0])), b0 = cross(a, n0), rr = r + (cast ? 1 : .8); let sl;
        if (cast) { const w = r * 1.5; sl = ps.map((_, i) => [(i - (k - 1) / 2) * w, 0]); }
        else { const rad = k === 2 ? r * 1.02 : r * 1.02 / Math.sin(PI / k), T0 = (off) => ps.map((_, i) => { const f = off + i / k * TAU; return [Math.cos(f) * rad, Math.sin(f) * rad]; }); let best = -1;
          for (let q = 0; q < 4; q++) { const Z = T0(q / 4 * TAU / k), line = ps.map((p) => Z.map((z) => { const A = lead(p, z, C, n0, b0), pts = []; for (let i = 0; i <= 14; i++) pts.push(A.at(A.L * .88 * i / 14).p); return { pts, L: A.L }; })), gap = {}; const D2 = (i, x, j, y) => { const key = i + ',' + x + ',' + j + ',' + y; if (gap[key] != null) return gap[key]; let m = 1e9; line[i][x].pts.forEach((A) => line[j][y].pts.forEach((B) => { const d = (A[0] - B[0]) ** 2 + (A[1] - B[1]) ** 2 + (A[2] - B[2]) ** 2; if (d < m) m = d; })); return (gap[key] = Math.sqrt(m)); };
            const go = (i, used, m, L0, L1) => { if (m <= best) return; if (i === k) { const sc = Math.min(m, r * 2.12) - (L1 - L0) * .01; if (sc > best) { best = sc; sl = used.map((x) => Z[x]); info.min = Math.min(info.min, m); info.last = m; } return; } for (let x = 0; x < k; x++) if (!used.includes(x)) { let q2 = m; for (let j = 0; j < i; j++) q2 = Math.min(q2, D2(j, used[j], i, x)); go(i + 1, used.concat(x), q2, Math.min(L0, line[i][x].L), Math.max(L1, line[i][x].L)); } }; go(0, [], 1e9, 1e9, 0); } }
        slots = sl; const shape = lobes(sl, rr, cast ? r * .9 : r * .7); rhoA = (f, q) => mix(shape(f), R, smooth(4, Lc, q)); path.up = n0;
      }
      /* X.past: the front pipe first runs back along the head, past the compressor or generator below it */
      function lead(p, z, C, n0, b0) { const Q = add(add(C, n0, z[0]), b0, z[1]), e = cast ? 34 : 46; const f1 = p === ps[0], A = add(p.p, O, (f1 && X.out_front || out) + (cast ? 4 : 8)); return route([[...p.p], [...A, cast ? 34 : r * 2.1], ...(f1 && X.past ? [[A[0] + X.past, A[1] - 6, A[2], r * 2.2]] : []), [...add(Q, a, -e), cast ? 36 : r * 2.6], add(Q, a, 9)], p.u); }
      // ----- the way back under the engine
      const pre = k === 1 ? 0 : log ? 70 : Lc + 26, hold = pre + (closeCat ? catL + 30 + (cat.gap || 0) : 0), P0 = k === 1 ? null : path[path.length - 1], xe = rearX + 34; let pts;
      if (k === 1) { const p = ps[0], za = s * (flat ? Math.max(lane, Math.abs(p.p[2]) * .82) : Rf + r + 6); pts = flat ? [[...p.p], [...add(p.p, p.o, 58), 46], [clamp(p.x + 130, 0, rearX), yb, za, 60]] : [[...p.p], [p.x, p.p[1], za, 46], [p.x + 34, yb, za, 60]]; pts.push([end[0], yb, za]); }
      else { const E = add(P0, a, hold + 30), fall = E[1] - yb, run = fall * .62, xb = Math.max(E[0] + 26, Math.min(xe, E[0] + run)); pts = (log ? [path[0], [...path[1], 90]] : [P0]); if (E[1] > yb + 12) pts.push([...E, 80], [xb, yb, end[2], 90], end); else { const q = (P0[1] - yb) / -a[1]; pts.push([...add(P0, a, q), 90], end); } }
      const way = route(pts, path && path.up); track.push({ way, R, Rc: closeCat ? Rc : R, s0: k === 1 ? 0 : log ? 0 : Lc });
      // ----- the shape of the joined pipe along its way
      const feats = [], cats = [], ribs = X.ribs, L = way.L, sx = (x) => way.find((p) => p[0] >= x), s0 = k === 1 ? 0 : log ? way.K.find((q) => q.p[0] >= ps[k - 1].x + 40).s : Lc;
      if (cat) { let c0; if (closeCat) c0 = s0 + (log ? 34 : 20) + (cat.gap || 0); else { const xs = cat.x != null ? cat.x : 24; c0 = sx(rearX + xs) - (cat.stagger ? (1 - rank) * cat.stagger : 0); const flatAt = (way.K.find((q) => q.s > s0 + 20 && Math.abs(q.t[1]) < .02) || { s: s0 }).s; info.fit.push(L - catL - 30 - flatAt - 12); c0 = Math.max(flatAt + 12, Math.min(c0, L - catL - 30)); } cats.push(c0); feats.push([c0 - 6, c0 + catL + 6]); }
      const dome = (q) => { const e = r * 1.15; return q < e ? Math.max(.06, Math.sqrt(1 - (1 - q / e) ** 2)) : 1; }, logR = (q) => (log ? dome(q) * mix(r * 1.12, R, smooth(0, s0, q)) + (q < s0 ? 2.6 * Math.cos((way.at(q).p[0] - ps[0].x) / M.sp * TAU) : 0) : R), catR = (q, c0) => { const u = q - c0; if (u < 0 || u > catL) return 0; const e = Math.min(u, catL - u); return e < cone ? (Rc - R) * smooth(0, cone, e) : Rc - R + (ribs ? 2.2 * (.5 - .5 * Math.cos((u - cone) / 17 * TAU)) * smooth(cone, cone + 8, e) : e < cone + 5 ? 1.2 : 0); };
      const flex = X.flex ? sx(rearX + 96) : null; if (flex) feats.push([flex - 4, flex + 78]); const bell = (q) => (flex && q > flex && q < flex + 74 ? 5 * smooth(flex, flex + 6, q) * (1 - smooth(flex + 68, flex + 74, q)) + 2.2 * Math.sin((q - flex) / 74 * TAU * 9) : 0);
      const rho = (f, q) => (rhoA && q < Lc ? rhoA(f, q) : logR(q) + bell(q) + (cats.length ? catR(q, cats[0]) : 0));
      // ----- flange, seen from below the engine or right behind a cast manifold
      const F = []; if (log && X.iron) F.push([s0 + 13, { bolts: X.studs || 3, t: 10, pair: true, turn: PI / 2, col: rgb(0x7a736d) }]); if (cast && k > 1) F.push([Lc + 13, { bolts: X.studs || 3, t: 10, pair: true, turn: PI / 2, col: rgb(0x7a736d) }]); if (X.flange !== false && !(iro && k > 1)) { let q = closeCat ? cats[0] + catL + 22 : log ? s0 + 26 : cat ? cats[0] - 22 : sx(rearX + 60); if (closeCat && way.at(q).p[0] < rearX - 60) q = Math.max(q, Math.min(L - 70, sx(rearX + 66))); q = clamp(q, s0 + 18, L - 40); F.push([q, { bolts: X.bolts || 2, t: X.flange_t || 9, pair: true, turn: turn(way.at(q), [0, 0, 1]) }]); } F.forEach(([q]) => feats.push([q - 24, q + 24]));
      // ----- windows in the free pieces of pipe
      const win = []; if (!light) { if (k > 1 && !cast && !log) win.push({ a: 12, b: Lc + 8, h: 52 * D, d: eye }); if (cats.length) win.push({ a: cats[0] + cone * .55, b: cats[0] + catL - cone * .55, h: 62 * D, d: closeCat ? eye : eyeLow, cat: 1 }); if (log) for (let i = 0; i < k - 1; i++) { const xa = ps[i].x + 24, xb = ps[i + 1].x - 24, A = sx(xa), B = sx(xb); if (B - A > 26) win.push({ a: A, b: B, h: 50 * D, d: eye }); }
        feats.sort((p, q) => p[0] - q[0]); let q = s0 + (log ? 0 : 20); feats.concat([[L - 14, L]]).forEach(([fa, fb]) => { while (fa - q > 74) { const w = Math.min(fa - 12, q + 210); win.push({ a: q + 12, b: w, h: 54 * D, d: way.at((q + w) / 2).p[1] < yb + 60 ? eyeLow : eye }); q = w + 34; } q = Math.max(q, fb); }); }
      const more = []; for (let i = 0; i <= 12; i++) more.push(Lc * i / 12); cats.forEach((c0) => { for (let i = 0; i <= 8; i++) more.push(c0 + cone * i / 8, c0 + catL - cone * i / 8); if (ribs) for (let q = cone; q < catL - cone; q += 3.4) more.push(c0 + q); }); if (flex) for (let q = 0; q <= 74; q += light ? 6 : 2.05) more.push(flex + q); if (log) { for (let i = 0; i <= k * 8; i++) more.push(s0 * i / (k * 8)); [.02, .06, .14, .25, .4, .58, .8, 1.04, 1.15].forEach((q) => more.push(r * q)); }
      const steelCol = (q) => HEAT((log ? 0 : k === 1 ? 0 : 230) + q), seg = light ? 16 : 40, base = { rho, wall, seg, win, more, cut: CUT, in: light ? null : HOTIN, step: 26 };
      const Li = log ? s0 : Lc; if (iro && k > 1) { pipe(S.iron, way, Object.assign({}, base, { a: 0, b: Li + 12, col: iron, win: win.filter((w) => w.b < Li + 12), round: log })); pipe(S.steel, way, Object.assign({}, base, { a: Li + 12, b: L, win: win.filter((w) => w.a > Li + 12), wall: 1.8, col: steelCol, round: 1, capB: 1 })); } else pipe(S.steel, way, Object.assign({}, base, { a: 0, b: L, wall: k === 1 ? 1.8 : wall, col: steelCol, round: k === 1 || log, capB: 1 }));
      if (k > 1) { const A = way.at(0), P = []; for (let i = 0; i < 48; i++) P.push(on(A, rho(i / 48 * TAU, 0), i / 48 * TAU)); metal.flat([A.p.slice()].concat(P, [P[0]]), A.t.map((x) => -x), iro ? IRON[1] : rgb(0x8f8a85)); if (!cast && !log && !light) pipe(S.steel, way, { a: -.01, b: 5, rho: (f, q) => rho(f, 0) + 1.6 * Math.sin(clamp(q / 5, 0, 1) * PI), wall: 1, seg: 48, col: () => rgb(0x7f7a78), in: null, more: [1, 2, 3, 4] }); }
      F.forEach(([q, f]) => flange(S.steel, way, q, rho(0, q) - .4, f)); if (light) { const A = way.at(L), P = []; for (let i = 0; i < 16; i++) P.push(on(A, R, i / 16 * TAU, -3)); S.soft.flat(P, A.t, rgb(0x14100e)); }
      if (!light) [[Lc + 1, iro || log || k === 1 ? 0 : 1], ...cats.flatMap((c0) => [[c0 + cone, 1], [c0 + catL - cone, 1], [c0, 1], [c0 + catL, 1]])].forEach(([q, y]) => { if (y && q > 0) pipe(S.steel, way, { a: q - 2.4, b: q + 2.4, rho: (f, z) => rho(f, z) + 1.5 * Math.cos(clamp((z - q) / 2.4, -1, 1) * PI / 2), wall: 1, seg: 40, col: () => rgb(0x857f7b), in: null, more: [q - 1.2, q, q + 1.2], round: 1, win: win.filter((w) => q > w.a && q < w.b).map((w) => ({ a: w.a, b: w.b, h: w.h, d: w.d })) }); });
      // ----- the honeycomb, cut open on the side of the window
      if (cats.length && !light) cats.forEach((c0) => { const wn = win.find((w) => w.cat), F0 = way.at(c0 + catL / 2), fw = turn(F0, wn.d), h = 62 * D, Rb = Rc - wall - 1, x0 = Rb * Math.cos(h); for (let b = 0; b < nb; b++) { const q0 = c0 + cone + 9 + b * (bl + 16), q1 = q0 + bl, A = way.at(q0), B = way.at(q1), arc = [], N = 40; for (let i = 0; i <= N; i++) arc.push(fw + h + (TAU - 2 * h) * i / N);
          const uv = (f, rr) => [Math.cos(f - fw) * rr / 15, Math.sin(f - fw) * rr / 15], coat = rgb(cat.stuff === 'metal' ? 0xc79a5e : 0xc9a878); [[A, -1], [B, 1]].forEach(([F1, e]) => { S.face.flat(arc.map((f) => on(F1, Rb, f)), F1.t.map((x) => x * e), coat, arc.map((f) => uv(f, Rb))); S.soft.ring(arc.map((f) => on(F1, Rb + .6, f, e * .4)), arc.map((f) => on(F1, Rb - 3.6, f, e * .4)), F1.t.map((x) => x * e), rgb(0xb7b0a3)); });
          const e0 = fw + h, e1 = fw - h, nn = dirOf(A, fw), w = 2 * Rb * Math.sin(h); S.chan.flat([on(A, Rb, e0), on(A, Rb, e1), on(B, Rb, e1), on(B, Rb, e0)], nn, coat, [[0, 0], [0, w / 24], [bl / 24, w / 24], [bl / 24, 0]]); { let l = -1; const n = 12; for (let i = 0; i <= n; i++) { const q = mix(q0, q1, i / n), Fq = way.at(q), rw = S.gas.row([on(Fq, Rb - 2, e0, 0), on(Fq, Rb - 2, e1, 0)].map((p) => add(p, nn, 1.2)), [nn, nn], GAS(q + 240), [q, -1, .5, 1], -(gi + 1)); if (l >= 0) S.gas.join(l, rw, 1); l = rw; } } } void x0; });
      // ----- probes: one before, one after the catalyst
      const probe = (q, ang, metalBag) => { const A = way.at(q), d = unit(add(dirOf(A, ang), A.t, .12)), p = on(A, rho(ang, q) - 3, ang), w = metalBag; lathe(w, p, d, [[11, 0], [11, 8], [10, 9.4], [0, 9.4]], rgb(0x9c9791), 20); hex(w, add(p, d, 9), d, 11.4, 8, ZINC); lathe(w, add(p, d, 17), d, [[7.6, 0], [7.6, 30], [6.4, 33], [6.4, 42], [4.6, 44], [0, 44]], rgb(0xc9ccce), 18); lathe(S.soft, add(p, d, 58), d, [[5.2, 0], [5.2, 10], [3.4, 14]], rgb(0x1d1d1f), 14); const e = add(p, d, 70), way2 = route([[...e], [...add(e, d, 26), 26], add(add(e, d, 34), unit([-.35, 1, 0]), 62)]); pipe(S.soft, way2, { a: 0, b: way2.L, rho: () => 3.2, wall: 1, seg: 10, col: () => rgb(0x222225), in: null, round: 1, capB: 1 }); };
      if (!light && X.probes) { const upA = (q, d) => turn(way.at(q), d), d1 = M.v && !flat ? [.1, .35, s] : [.25, .55, s * .8], q1 = X.probes === 'after' ? null : closeCat ? cats[0] - 6 : cats.length ? (X.probe_at === 'cat' ? cats[0] - 58 : Math.min(cats[0] - 60, s0 + 60)) : s0 + 50; if (q1 != null) probe(Math.max(q1, s0 * .8), upA(q1, [d1[0] + 1.1, d1[1] + .5, d1[2] * .5]), S.steel); if (X.probes !== 'before' && cats.length) { const q2 = Math.min(cats[0] + catL + (closeCat ? 6 : 14), L - 20); probe(q2, upA(q2, [d1[0] + .6, d1[1] + .8, d1[2] * .5]), S.steel); } }
      // ----- the single pipes, their flanges on the head and their gas
      const meet = k === 1 ? 0 : log ? s0 : 6, Lm = [];
      ps.forEach((p, i) => {
        const ov = (f, a1, b1, e) => { const c = Math.abs(Math.cos(f)), q = Math.abs(Math.sin(f)); return Math.pow(Math.pow(c / a1, e) + Math.pow(q / b1, e), -1 / e); }, rx = M.bore * .3, w = rx + 9, hh = 22, frame = { p: p.p, t: p.o, n: [1, 0, 0], b: cross(p.o, [1, 0, 0]) }, col = iro ? rgb(0x6a625d) : rgb(0xa79d94), t = iro ? 11 : 8, N = 64, pa = [], pb = [], ia = [], ib = [];
        // flange on the head: same outline as the face of the port, two nuts
        { let l = null; for (let j = 0; j <= N; j++) { const f = j / N * TAU, q = ov(f, w + 1, hh + 1, 2.8), n = unit(add(dirOf(frame, f), dirOf(frame, f + PI / 2), -(ov(f + .02, w, hh, 2.8) - ov(f - .02, w, hh, 2.8)) / .04 / q)); pa.push(on(frame, q, f, .6)); pb.push(on(frame, q, f, t)); ia.push(on(frame, r - 3, f, .6)); ib.push(on(frame, r - 3, f, t)); const v = [metal.v(pa[j], n, col), metal.v(pb[j], n, col)]; if (l) metal.quad(l[0], l[1], v[1], v[0]); l = v; } metal.ring(pb, ib, p.o, col); if (!light) { const ux = [1, 0, 0]; [-1, 1].forEach((q) => { const v = p.u, at = add(add(add(p.p, ux, q * (w - 5)), v, -q * 8), p.o, t); hex(metal === S.iron ? S.steel : metal, at, p.o, 6.6, 6, NUT); lathe(S.steel, add(at, p.o, 5), p.o, [[3, 0], [3, 5], [2.2, 6], [0, 6]], STUD, 10); }); } }
        if (k === 1) { Lm.push(0); return; }
        let q; if (log) { const zl = way.at(sx(p.x + 6)); q = route([[...p.p], [...add(p.p, O, out + r * .7), r * 1.9], add(zl.p, [0, 1, 0], 0)], p.u); } else q = lead(p, slots[i], path[0], path.up, cross(a, path.up)); info.prims.push({ q, r, g: gi, c: p.c.c });
        const e = turn(q.at(0), p.u), oval = (f, z) => { const u = smooth(0, 34, z); return u >= 1 ? r : mix(ov(f - e + PI / 2, rx * .8 + wall, 12 + wall, 2.6), r, u); }, fl = (f, z) => oval(f, z) + (cast ? 3.4 * (1 - smooth(8, 26, z)) + 3 * smooth(q.L - 40, q.L, z) : log ? 5 * smooth(q.L - r * 2.2, q.L - r * .6, z) : 0), LL = log ? q.L - r * .5 : q.L;
        pipe(metal, q, { a: t - 1, b: LL, rho: fl, wall, seg: light ? 14 : 28, step: 18, more: [14, 20, 26, 32, 40], col: iro ? iron : (z) => HEAT(z), in: light ? null : HOTIN, win: light ? [] : [{ a: Math.max(30, q.L * (log ? .3 : .24)), b: q.L * (log ? .72 : cast ? .74 : .8), h: 56 * D, d: eye }] });
        if (!light) { const zEnd = log ? sx(p.x + 6) : 0, rin = (f, z) => fl(f, z) - wall - .9; S.gas.tube(q, 1, log ? q.L : q.L - 3, rin, 20, GAS, 0, p.open, p.c.c); Lm.push(log ? q.L - zEnd : q.L - meet); if (log) { const u0 = zEnd; S.gas.tube(way, u0, s0, (f, z) => logR(z) - wall - 1.2, 22, (z) => GAS(z), q.L - u0, p.open, p.c.c, () => .72); } }
      });
      if (!light) { const list = ps.map((p, i) => (k === 1 ? p.open : p.open + Lm[i] * W)); list.forEach((f, i) => { FA[gi * 2 + (i > 2 ? 1 : 0)].setComponent(i % 3, f); }); const mean = Lm.reduce((q, x) => q + x, 0) / k, C2 = (z) => GAS(z + Math.max(0, mean));
        const kk = (q) => { if (!cats.length) return 1; let v = 1; for (let b = 0; b < nb; b++) { const c = cats[0] + cone + 9 + b * (bl + 16), d = c + bl; v *= 1 - smooth(c - 5, c, q) * (1 - smooth(d, d + 5, q)); } return v; }; S.gas.tube(way, meet, L - 1, (f, q) => rho(f, q) - wall - 1.1, 30, C2, 0, -1, -(gi + 1), kk, more.concat(cats.flatMap((c0) => Array.from({ length: nb }, (_, b) => c0 + cone + 9 + b * (bl + 16)).flatMap((c) => [c - 5, c, c + bl, c + bl + 5])))); }
      if (gi === 0) info.C = P0 || p0.p;
    });

    // ---------- materials: one set for each side of the engine, so that the near side can turn clear while the far side stays metal
    const sets = [], tint0 = (m) => { m.opacity = 0; return m; }, std = (q) => tint0(new T.MeshStandardMaterial(Object.assign({ transparent: true, vertexColors: true }, q))), uni = { t: { value: 0 }, a: { value: 0 }, P: { value: 0 }, E: { value: M.edur }, W: { value: W }, B: { value: 1 }, sel: { value: 0 }, selF: { value: 0 }, selG: { value: 0 }, F: { value: FA } };
    let tris = 0; Object.keys(bags).forEach((key) => {
      const b = bags[key], q = { s: b.s, mats: [], gas: null, k: 1, meshes: [] }, c = light ? null : comb(), put = (bag, m, ord) => { if (!bag.count()) return; tris += bag.count(); const me = bag.mesh(m); me.userData.part = 'exhaust'; if (ord) me.renderOrder = ord; group.add(me); q.mats.push(m); q.meshes.push(me); (o.parts.exhaust = o.parts.exhaust || []).push(me); };
      put(b.steel, std({ metalness: 1, roughness: .3 })); put(b.iron, std({ metalness: .82, roughness: .62 })); put(b.soft, std({ metalness: .1, roughness: .75 }));
      if (!light) { const st = (spec.exhaust.cat || {}).stuff === 'metal' ? c.metal : c.ceramic; put(b.face, std({ metalness: .25, roughness: .6, map: st })); put(b.chan, std({ metalness: .25, roughness: .55, map: c.lines })); q.core = 1; }
      if (!b.gas.empty()) { q.gas = new T.ShaderMaterial({ transparent: true, depthWrite: false, premultipliedAlpha: true, side: T.DoubleSide, toneMapped: false, vertexShader: VERT, fragmentShader: FRAG, uniforms: Object.assign({ K: { value: 0 } }, uni) }); const me = b.gas.mesh(q.gas); group.add(me); q.meshes.push(me); }
      sets.push(q);
    });

    // ---------- light, colour and time
    const WAYS = ['all', 'front', 'side', 'outside']; let shown = true, la = null, gate = 0;
    const cam = (() => { const lo = M.bot - 60; if (flat) return { t: [90, M.bot * .55, 0], az: -48, el: -5, w: (rearX - o.frontX) * .7 + M.halfW * 1.5, h: M.halfW * 1.35 }; if (M.v) return { t: [80, (M.top + M.bot) / 2 - 6, 40], az: -36, el: 3, w: (rearX + 250 - o.frontX) * 1.04, h: (M.top - M.bot) * 1.36 }; const hi = M.topY + 10; return { t: [80, (lo + hi) / 2, -70], az: -146, el: 9, w: (rearX + 250 - o.frontX) * .98, h: (hi - lo) * 1.1 }; })();
    return {
      cam, group: () => group, tris: () => tris, track, info,
      show(b) { shown = b; group.visible = b; },
      look: (view, focus) => (focus === 'exhaust' && (view === 'all' || view === 'exhaust') ? cam : null),
      weight: (part, view, focus) => (focus === 'exhaust' || view === 'exhaust' ? (part === 'block' ? .5 : part === 'pistons' || part === 'valves' ? .8 : .3) : 1),
      step(dt, ang, q) { if (la == null) la = ang; let d = ang - la; if (d < -1440) d += 2880; if (d > 1440) d -= 2880; la = ang; const rate = Math.abs(d) / Math.max(.001, dt), P = smooth(1500, 4600, rate); uni.P.value += (P - uni.P.value) * Math.min(1, dt * 4); uni.a.value = wrap(ang - (q && q.late || 0), 720); uni.t.value = (uni.t.value + dt * Math.min(rate / W, 520)) % 11004; gate = q && q.rpm != null ? smooth(0, 60, Math.abs(q.rpm)) : 1; const l = clamp(q && q.load != null ? q.load : .6, 0, 1); uni.B.value += (.72 + .42 * l - uni.B.value) * Math.min(1, dt * 3); void gate; },
      pick(n) { uni.sel.value = n || 0; if (n && byC[n]) { const g = G.findIndex((x) => x.includes(n)); uni.selG.value = g + 1; const i = G[g].map((c) => byC[c]).sort((a, b) => a.x - b.x).findIndex((c) => c.c === n); uni.selF.value = FA[g * 2 + (i > 2 ? 1 : 0)].getComponent(i % 3); } },
      /* az: where the camera stands. The side between the camera and the engine turns clear, so that the pistons stay in sight */
      tint(k, q) {
        const own = q.view === 'exhaust' || q.focus === 'exhaust', open = WAYS.includes(q.view), dim = q.dim == null ? 1 : q.dim, c = Math.cos((q.az || 0) * D);
        sets.forEach((s) => {
          let m = 1, g = 1; if (light) { m = dim; } else if (own) { m = 1; g = 1; } else if (q.view === 'outside') { m = 1; g = 1; } else if (open && !q.focus) { const f = smooth(-.12, .2, c * s.s); m = mix(1, .22, f); g = mix(.85, .8, f); } else { m = open ? .07 : .04; g = q.focus === 'valves' || q.focus === 'pistons' ? .3 : .06; }
          s.mats.forEach((x) => { x.opacity += (m * dim - x.opacity) * k; x.depthWrite = x.opacity > .6; }); if (s.gas) { const u = s.gas.uniforms.K; u.value += (g * dim * .95 - u.value) * k; } s.meshes.forEach((x) => { const op = x.material.uniforms ? x.material.uniforms.K.value : x.material.opacity; x.visible = op > .012; });
        });
      },
    };
  }
  window.Exhaust3D = { attach };
})();
