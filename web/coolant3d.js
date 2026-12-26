/* Coolant3D: the coolant on its way through the running engine (mm). One closed jacket round the cylinders of each bank, one in each head, holes in the gasket between them,
   threads of moving light that follow the coolant round every bore and past the valve seats and the spark plug, then thermostat, radiator and the way back.
   attach() gets the pump from PumpLine3D and reads spec.pumps.water: head = along, feed, cross, diagonal or valley; from = ex or in, the side on which the coolant enters the head. */
(function () {
  const T = window.THREE, U = .01, PI = Math.PI, TAU = PI * 2, D = PI / 180, mix = (a, b, k) => a + (b - a) * k, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), ease = (k) => k * k * (3 - 2 * k);

  /* everything wet is one mesh. s: way in mm, h: heat, w: strength, c: round the tube or height of the jacket, k: 0 thread, 1 jacket, 2 pipe, g: 1 only when the thermostat is open, 2 only when it is shut, p: start of the light */
  const VERT = 'attribute float s,h,w,c,k,g,p;varying float S,H,W,C,A,Q,X;varying vec3 n,v;uniform float O,warm,Z,xr;void main(){vec4 e=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);v=normalize(-e.xyz);S=s;C=c;A=k;X=p;Q=g>1.5?1.-O:g>.5?O:1.;W=w*(g>1.5?mix(.1,1.,1.-O):g>.5?mix(.22,1.,O):1.);W*=mix(1.,smoothstep(xr-.45,xr,position.x),Z);H=mix(.03,h,warm)*(g>.5&&g<1.5?mix(.12,1.,O):1.);gl_Position=projectionMatrix*e;}';
  const FRAG = `uniform float t,K;varying float S,H,W,C,A,Q,X;varying vec3 n,v;
vec3 heat(float x){vec3 a=vec3(.02,.22,.95),b=vec3(.10,.42,.90),c=vec3(.62,.36,.62),d=vec3(1.,.42,.10),e=vec3(1.,.16,.03);return x<.25?mix(a,b,x*4.):x<.5?mix(b,c,x*4.-1.):x<.75?mix(c,d,x*4.-2.):mix(d,e,x*4.-3.);}
void main(){float f=abs(dot(normalize(n),normalize(v))),rim=pow(1.-f,2.4);vec3 y=heat(clamp(H,0.,1.));float b,a;
if(A<.5){float u=fract((S-t)/120.+X);b=pow(u,2.6)*smoothstep(1.,.94,u)*Q;y=y*(.34+1.25*b)+vec3(.9,.95,1.)*pow(b,3.)*.45;a=(.2+.8*b);}
else if(A<1.5){float l=sin(C*.19+sin(S*.021+X*6.)*1.3)*.5+.5,u=sin((S-t*.72)*.0393+C*.05+l*3.)*.5+.5;b=pow(u,5.)*l;y=y*(.55+.85*b)+vec3(.55,.68,.76)*rim*.5;a=.12+.26*b+.36*rim;}
else{float l=C*TAU2*2.,u=sin((S-t)*.0571+sin(l)*1.1+X*6.)*.5+.5;b=u*u*Q;y=y*(.34+.85*b)*(.55+.45*f)+vec3(.6,.7,.78)*rim*.4;a=.3+.45*b*mix(f,1.,.45)+.25*rim;}
a=clamp(a*W,0.,1.)*K;gl_FragColor=vec4(y*a,a*.86);}`.replace(/TAU2/g, '6.2831853');

  function Wet() {
    const P = [], N = [], A = { s: [], h: [], w: [], c: [], k: [], g: [], p: [] }, I = [], set = (o) => { for (const q in A) A[q].push(o[q] || 0); };
    return {
      /* pts: [x, y, z, heat, strength]; r: radius or [from, to]; o: k, g, s, p, flat (wider along z) */
      tube(pts, r, o) {
        o = o || {}; const V = pts.map((p) => new T.Vector3(p[0], p[1], p[2])), cv = new T.CatmullRomCurve3(V, false, 'centripetal'), n = V.length, rad = o.rad || (o.k === 2 ? 14 : 5), L = [], R = Array.isArray(r) ? r : [r, r];
        for (let i = 0; i < n - 1; i++) { const m = Math.max(1, Math.ceil(V[i].distanceTo(V[i + 1]) / (o.step || 8))); for (let j = 0; j < m; j++) { const f = j / m, q = pts[i], e = pts[i + 1]; L.push({ p: cv.getPoint((i + f) / (n - 1)), h: mix(q[3], e[3], f), w: mix(q[4] == null ? 1 : q[4], e[4] == null ? 1 : e[4], f) }); } } const z = pts[n - 1]; L.push({ p: V[n - 1], h: z[3], w: z[4] == null ? 1 : z[4] });
        const tan = L.map((q, i) => L[Math.min(L.length - 1, i + 1)].p.clone().sub(L[Math.max(0, i - 1)].p).normalize()); let nn = new T.Vector3(0, 1, 0); if (Math.abs(tan[0].y) > .8) nn.set(1, 0, 0); let s = o.s || 0; const base = P.length / 3, f0 = o.fade == null ? 1 : o.fade;
        L.forEach((q, i) => { nn.addScaledVector(tan[i], -nn.dot(tan[i])).normalize(); const bb = new T.Vector3().crossVectors(tan[i], nn), rr = mix(R[0], R[1], i / (L.length - 1)); if (i) s += q.p.distanceTo(L[i - 1].p); for (let j = 0; j <= rad; j++) { const a = j / rad * TAU, d = nn.clone().multiplyScalar(Math.cos(a)).addScaledVector(bb, Math.sin(a)); P.push((q.p.x + d.x * rr) * U, (q.p.y + d.y * rr) * U, (q.p.z + d.z * rr * (o.flat || 1)) * U); N.push(d.x, d.y, d.z); set({ s, h: q.h, w: q.w * (o.w || 1) * (i && i < L.length - 1 ? 1 : f0), c: j / rad, k: o.k || 0, g: o.g || 0, p: o.p || 0 }); } });
        for (let i = 0; i < L.length - 1; i++) for (let j = 0; j < rad; j++) { const a = base + i * (rad + 1) + j, b = a + rad + 1; I.push(a, b, a + 1, b, b + 1, a + 1); } return s;
      },
      /* a wall that stands on a closed line: ring(i) = [x, z, nx, nz, s]; `at` turns it into the engine */
      wall(ring, y0, y1, at, heat, o) { const rows = 5, base = P.length / 3, m = ring.length; for (let j = 0; j <= rows; j++) { const y = mix(y0, y1, j / rows); ring.forEach(([x, z, nx, nz, s]) => { const p = at(x, y, z), n = at(nx, 0, nz); P.push(p[0] * U, p[1] * U, p[2] * U); N.push(...n); set({ s: o.dir > 0 ? s : -s, h: heat(x, y, z), w: o.w || 1, c: y, k: 1, p: o.p || 0 }); }); } for (let j = 0; j < rows; j++) for (let i = 0; i < m; i++) { const a = base + j * m + i, b = base + j * m + (i + 1) % m; I.push(a, b, a + m, b, b + m, a + m); } },
      mesh() { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); for (const q in A) g.setAttribute(q, new T.Float32BufferAttribute(A[q], 1)); g.setIndex(I); const m = new T.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, premultipliedAlpha: true, side: T.DoubleSide, toneMapped: false, uniforms: { t: { value: 0 }, K: { value: 0 }, O: { value: 0 }, warm: { value: 0 }, Z: { value: 0 }, xr: { value: 0 } } }), q = new T.Mesh(g, m); q.renderOrder = 7; q.visible = false; return q; },
      count: () => I.length / 3
    };
  }

  function attach({ M, root, mat, frontX, rearX, pump }) {
    const F = pump.flow, how = F.head || 'along', G = new T.Group(); root.add(G); const wet = Wet(), L0 = M.pins[0].x - M.sp * .56, L1 = M.pins[M.pins.length - 1].x + M.sp * .56, B = M.bore / 2, deck = M.deck, roof = M.diesel || M.va < 4 ? 0 : M.bore * .15, own = pump.kind === 'electric';
    const RS = B + 6.4, RJ = B + 9.5, yb = deck - M.stroke - 10, ym = deck - M.stroke * .55, yh = deck + roof * .8 + 9, ytop = deck + roof + 30, dx = Math.cos(52 * D) * (B + 6), zh = Math.sin(52 * D) * (B + 6), lines = []; let seed = 0; const rnd = () => (seed = (seed + .618034) % 1);
    const banks = [...new Set(M.cyl.map((c) => c.bank))].map((b) => { const L = M.cyl.filter((c) => c.bank === b).sort((p, q) => p.x - q.x), a = L[0].b * D, cs = Math.cos(a), sn = Math.sin(a); return { L, xs: L.map((c) => c.x), q: M.sideIn ? M.sideIn(b) : 1, at: (x, y, z) => [x, y * cs - z * sn, y * sn + z * cs] }; });
    const thin = M.n > 8 ? 1 : 1.12, slim = 2.05;
    const T0 = pump.thermo, out = [];
    banks.forEach((bk) => {
      const { xs, at, q } = bk, n = xs.length, ex = -q, inS = F.from === 'in' ? q : ex, outS = -inS, xa = xs[0] - RJ, xe = xs[n - 1] + RJ;
      const env = (x, R) => { let m = 0; xs.forEach((c) => { const d = R * R - (x - c) ** 2; if (d > m) m = d; }); return Math.max(Math.sqrt(m), x > xs[0] && x < xs[n - 1] ? R * .56 : 0); }, P3 = (x, y, z, h, w) => [...at(x, y, z), h, w == null ? 1 : w], put = (pts, r, o) => wet.tube(pts, (r || slim) * thin, Object.assign({ p: rnd(), fade: .15 }, o));
      // the two jackets: walls of clear glass that follow the row of bores
      const ring = (R) => { const one = [], N = 22 * n; for (let i = 0; i <= N; i++) { const x = mix(xs[0] - R, xs[n - 1] + R, .5 - .5 * Math.cos(PI * i / N)); one.push([x, env(x, R)]); } const loop = one.concat(one.slice(1, -1).reverse().map(([x, z]) => [x, -z])); return loop.map((p, i) => { const a = loop[(i + loop.length - 1) % loop.length], b = loop[(i + 1) % loop.length], d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d) || 1; return [p[0], p[1], -d[1] / l, d[0] / l, p[0] - xs[0]]; }); };
      const warmB = how === 'feed' ? (x, y) => .5 + .16 * clamp((y - yb) / (deck - yb), 0, 1) : (x, y) => .1 + .42 * clamp((y - yb) / (deck - yb), 0, 1) + .08 * clamp((x - xa) / (xe - xa), 0, 1), warmH = how === 'feed' ? (x, y, z) => mix(.82, .28, clamp((x - xa) / (xe - xa), 0, 1)) + (z * ex > 0 ? .08 : 0) : (x, y, z) => (z * ex > 0 ? .86 : .7);
      wet.wall(ring(RJ), yb, deck - 2.5, at, warmB, { dir: how === 'feed' ? -1 : 1, w: how === 'feed' ? .8 : 1 }); wet.wall(ring(RJ + 2), deck + 2.5, ytop, at, warmH, { dir: -1, p: .4 });
      // ---- pieces of the way: along the wall, up through a hole, over the chamber
      const hug = (a, b, s, y1, y2, h1, h2, w) => { const k = Math.max(2, Math.round(Math.abs(b - a) / 13)), O = []; for (let i = 0; i <= k; i++) { const x = mix(a, b, i / k); O.push(P3(x, mix(y1, y2, ease(i / k)), s * Math.max(env(x, RS), 6), mix(h1, h2, i / k), w)); } return O; };
      const xv = M.four ? M.bore * .225 : 0, rv = M.four ? 0 : M.ev / 2 + 6;
      const across = (c, k, s, h1, h2) => (M.four ? [P3(c + k * dx * .45, yh + 1, s * (zh + 1), h1), P3(c + k * 2.6, yh + 5, s * M.zv, mix(h1, h2, .5)), P3(c + k * 12, yh + 9, 0, h2), P3(c + k * 2.6, yh + 5, -s * M.zv, h2), P3(c + k * 8, yh + 2, -s * (B + 3), h2 - .06)] : [P3(c + k * rv, yh + 1, s * M.zv * 1.1, h1), P3(c + k * (rv - 2), yh + 7, s * 4, mix(h1, h2, .6)), P3(c + k * (M.iv / 2 + 5), yh + 5, -s * M.zv * 1.05, h2), P3(c + k * rv * .7, yh + 2, -s * (B + 3), h2 - .06)]);
      // along the head to the front: outside the valves, or past the spark plugs
      const lane = (from, to, kind, s, y, h1, h2) => { const O = [], fwd = to < from ? -1 : 1, S = xs.filter((c) => (c - from) * fwd > -2 && (to - c) * fwd > -2); if (fwd < 0) S.reverse(); const H = (x) => mix(h1, h2, clamp((x - from) / ((to - from) || 1), 0, 1)); if (kind === 'side') { const k = Math.max(2, Math.round(Math.abs(to - from) / 18)); for (let i = 1; i <= k; i++) { const x = mix(from, to, i / k); O.push(P3(x, y, s * (Math.max(env(x, B + 6), B * .72)), H(x))); } } else S.forEach((c) => { const g = 13; O.push(P3(c - fwd * M.sp * .34, y + 1, s * 2.5, H(c))); O.push(P3(c - fwd * g, y + 5, s * 5, H(c))); O.push(P3(c, y + 7, s * 13, H(c) + .05)); O.push(P3(c + fwd * g, y + 5, s * 5, H(c))); }); return O; };
      const hole = (x, s) => { lines.push([at(x, deck, s * zh), 5.2, bk]); return [P3(x, deck - 7, s * zh, .42), P3(x, deck + 7, s * zh, .55)]; };
      const door = P3(L0 - 4, deck + 20, 0, .93), exit = (h) => [P3(xs[0] - B * .75, yh + 6, 0, h || .92), door], inlet = P3(xa + 2, ym + 4, 0, .06);
      bk.door = door; bk.inlet = inlet;
      if (how === 'feed') {   // a duct leads to the back of the head; the block only gets a part through the holes
        const zf = q * (B + 25); bk.feed = [P3(L0 - 2, deck + 12, zf, .06), P3(L0 + 20, deck + 12, zf, .06), P3(xe - 12, deck + 12, zf, .1), P3(xe + 6, deck + 14, zf * .8, .12), P3(xe + 7, yh + 4, zf * .3, .14)];
        const st = [xe + 5, yh + 4]; [['side', ex, -3], ['side', ex, 6], ['mid', ex, 0], ['mid', q, 0], ['side', q, -3], ['side', q, 6], ['mid', ex, 7], ['mid', q, 7]].forEach(([k, s, dy]) => put([P3(st[0], st[1], q * 14, .14), P3(xe - 9, yh + 4 + dy, s * (k === 'side' ? B * .55 : 6), .18), ...lane(xe - 14, xs[0] - 8, k, s, yh + dy, .22, s === ex ? .92 : .82), ...exit()]));
        xs.forEach((c) => [1, -1].forEach((s) => { const lo = mix(yb, deck, .3); lines.push([at(c + dx, deck, s * zh), 4.2, bk], [at(c - dx, deck, s * zh), 4.2, bk]); put([P3(c + dx, deck + 12, s * zh, .45, .8), P3(c + dx, deck - 6, s * zh, .5, .8), ...hug(c + dx * .95, c - dx * .95, s, lo + 14, lo, .55, .64, .8).map((p, i, A) => { const k = Math.sin(PI * (i + .5) / A.length), y = mix(deck - 14, lo, Math.pow(k, .6)); const x = p[0]; return P3(x, y, s * env(x, RS), .54 + .1 * i / A.length, .8); }), P3(c - dx, deck - 6, s * zh, .66, .8), P3(c - dx, deck + 12, s * zh, .68, .8), P3(c - dx - 14, yh + 2, s * B * .8, .7, .6)], slim * .9); }));
      } else if (how === 'valley') {   // the pipe in the V leads to the back; up outside, across, down inside, back into the V
        bk.back = P3(xe + 4, ym + 6, ex * 12, .08); xs.forEach((c, i) => [1, -1].forEach((k) => { const x = c + k * dx, y = mix(yb + 16, ym + 14, (i * 2 + (k + 1) / 2) / (2 * n - 1)); put([bk.back, P3(xe - 6, ym, ex * RS * .6, .09), ...hug(xe - 14, x + 4, ex, ym, y, .1, .3), ...hole(x, ex), ...across(c, k, ex, .62, .95), P3(x * .5 + c * .5, deck + 8, q * (zh + 2), .84), P3(x, deck - 8, q * zh, .82), ...hug(x - 3, xa + 10, q, deck - 24, ym, .8, .84).slice(1), P3(xa + 1, ym + 10, q * 16, .85)]); lines.push([at(x, deck, q * zh), 5.2, bk]); }));
        bk.door = P3(xa, ym + 10, q * 16, .85);
      } else if (how === 'cross' || how === 'diagonal') {   // from one side of the head to the other, over every chamber
        xs.forEach((c, i) => [1, -1].forEach((k) => { const x = c + k * dx, r = (i * 2 + (k + 1) / 2) / (2 * n - 1), y = mix(ym + 16, yb + 16, r); const up = how === 'diagonal' ? [...hug(xa + 8, xe - 8, inS, ym, mix(yb + 14, ym, r), .08, .34), P3(xe - B * .7, deck - 7, inS * zh, .42), P3(xe - B * .7, deck + 7, inS * zh, .5), ...lane(xe - B * .8, x + 14, 'side', inS, yh - 3 + 9 * r, .54, .62)] : [...hug(xa + 8, x - 4, inS, ym, y, .08, .34), ...hole(x, inS)]; put([inlet, ...up, ...across(c, k, inS, .66, .96), ...lane(c - 6, xs[0] - 6, 'side', outS, yh + 9 * (r - .3), .9, .92), ...exit()]); }));
        if (how === 'diagonal') lines.push([at(xe - B * .7, deck, inS * zh), 7, bk]);
        [0, 1].forEach((j) => put([inlet, ...hug(xa + 8, xe - 8, outS, mix(yb, ym, .3 + .7 * j), mix(yb, ym, .4 + .5 * j), .08, .3), P3(xe - 2, mix(yb, ym, .5 + .4 * j), 0, .32), P3(xe - B * .5, deck - 16, inS * RS * .82, .38), ...(j ? hole(xs[n - 1] + dx, inS) : hole(xs[n - 1] - dx, inS)), ...across(xs[n - 1], j ? 1 : -1, inS, .66, .95), ...lane(xs[n - 1] - 6, xs[0] - 6, 'side', outS, yh + 12, .9, .92), ...exit()]));
      } else {   // through the block to every cylinder, up there, then along the head to the front
        xs.forEach((c, i) => [1, -1].forEach((s) => { const x = c + dx * (i % 2 ? -1 : 1), r = i / Math.max(1, n - 1), y = mix(ym + 18, yb + 16, r), side = (i + (s > 0 ? 1 : 0)) % 2; put([inlet, ...hug(xa + 8, x - 4, s, ym, y, .08, .34), ...hole(x, s), P3(x - 8, yh, s * zh * .9, .66), ...lane(x - 14, xs[0] - 6, side ? 'side' : 'mid', s, yh + 8 * r - 2, s === ex ? .78 : .66, .93), ...exit()]); }));
        [1, -1].forEach((s) => { const x = xs[n - 1] + dx, y = yb + 8; put([inlet, ...hug(xa + 8, xe - 8, s, yb + 30, y, .08, .32), ...hole(x, s), P3(x - 4, yh + 2, s * zh * .8, .62), ...lane(x - 10, xs[0] - 6, 'mid', s, yh + 6, .7, .94), ...exit()]); });
      }
      out.push(bk);
    });

    // ================= outside the engine: pump, thermostat, radiator, heater
    const pipe = (P, r, o) => wet.tube(P, r, Object.assign({ k: 2, step: 11, p: rnd() }, o)), XR = frontX - 120, top = T0[1] + 24, bot = M.bot + 24, RW = Math.min(205, M.halfW + 84), way = (A, h, w) => A.map((p) => [...p, h, w == null ? 1 : w]);
    // corners of a hose: points close to the bend, so that the curve stays near the line
    const bend = (A, r) => { const O = [A[0]]; for (let i = 1; i < A.length - 1; i++) { const p = A[i], a = A[i - 1], b = A[i + 1], f = (c) => { const l = Math.hypot(...c.map((x, k) => x - p[k])) || 1, m = Math.min(r, l * .45); return p.map((x, k) => x + (c[k] - x) / l * m); }, u = f(a), w = f(b); O.push(u, p.map((x, k) => (u[k] + w[k]) / 4 + x / 2), w); } O.push(A[A.length - 1]); return O; };
    const at3 = (p) => p.slice(0, 3), P = pump.out, fr = out[0];
    if (P) {
      if (how === 'feed') { pipe([...way(bend([P, [P[0] + 1, mix(P[1], fr.feed[0][1], .5), mix(P[2], fr.feed[0][2], .5)], at3(fr.feed[0])], 20), .06), ...fr.feed.slice(1)], 9); }
      else if (how === 'valley') { const y = Math.max(pump.y + 6, (B + 20) / Math.sin(Math.max(25, M.beta / 2) * D) + 14), e = out.map((b) => at3(b.back)), xb = Math.max(...e.map((p) => p[0])) + 6; pipe(way(bend([P, [L0 + 6, y, 0], [xb, y, 0]], 26), .06), 11); e.forEach((p) => pipe(way(bend([[xb, y, 0], [xb + 4, y + 6, p[2] * .4], p], 14), .07), 9)); }
      else out.forEach((b) => pipe(way(bend([P, mix3(P, at3(b.inlet), .5), at3(b.inlet)], 14), .06), M.v ? 9 : 11));
    }
    function mix3(a, b, k) { return a.map((x, i) => mix(x, b[i], k)); }
    const Tm = [T0[0] + 20, T0[1], T0[2]]; out.forEach((b) => { const p = at3(b.door); pipe(way(bend([p, [Tm[0] + 24, mix(p[1], T0[1], .75), mix(p[2], T0[2], .75)], Tm], 20), how === 'valley' ? .86 : .93), M.v ? 9 : 11); });
    const N = 13, s1 = pipe(way(bend([[T0[0] - 18, T0[1], T0[2]], [XR + 40, T0[1] + 6, T0[2]], [XR, top, T0[2]]], 30), .95), 11, { g: 1 });
    for (let i = 0; i < N; i++) { const z = mix(-RW + 9, RW - 9, i / (N - 1)); pipe([[XR, top - 6, z, .94], [XR, mix(top, bot, .33), z, .62], [XR, mix(top, bot, .66), z, .3], [XR, bot + 6, z, .07]], 2.4, { g: 1, s: s1, rad: 8, flat: 2.7, step: 26, p: .1, w: .95 }); }
    pipe(way([[XR, top, -RW], [XR, top, 0], [XR, top, RW]], .95), 11, { g: 1, w: .9 }); pipe(way([[XR, bot, -RW], [XR, bot, 0], [XR, bot, RW]], .06), 11, { g: 1, w: .9 });
    const J = pump.inn; if (J) { const z = pump.low; pipe(way(bend([[XR, bot, z], [XR + 46, bot, z], [J[0], bot + 10, z], [J[0], J[1], z], J], 30), .06), 10.5, { g: 1, s: s1 + 300 }); pipe(way(bend(pump.short, 16), .93), 6.5, { g: 2 }); }
    // the thermostat: a plate that leaves its seat
    pipe(way([[T0[0] + 24, T0[1], T0[2]], [T0[0], T0[1], T0[2]], [T0[0] - 22, T0[1], T0[2]]], .95), 20, { rad: 22 }); const plate = new T.Mesh(new T.CylinderGeometry(15 * U, 15 * U, 3 * U, 28).rotateZ(PI / 2), mat('waterpump', 'gold', { color: 0xc9a96f, roughness: .3 })); plate.position.set(T0[0] * U, T0[1] * U, T0[2] * U); plate.visible = false; G.add(plate);
    // lines: gasket with its holes, frame of the radiator
    const Q = [], circle = (o, r, bk, n) => { for (let i = 0; i < n; i++) [i, i + 1].forEach((k) => { const a = k / n * TAU, u = [Math.cos(a) * r, Math.sin(a) * r], d = bk.at(0, 0, u[1]); Q.push((o[0] + u[0]) * U, (o[1] + d[1]) * U, (o[2] + d[2]) * U); }); }; lines.forEach(([p, r, bk]) => circle(p, r, bk, 14)); banks.forEach((bk) => { bk.xs.forEach((c) => circle(bk.at(c, deck, 0), B + 1, bk, 40)); const a = bk.xs[0] - B - 17, b = bk.xs[bk.xs.length - 1] + B + 17, z = B + 15, C = [[a, -z], [b, -z], [b, z], [a, z]]; C.forEach((p, i) => [p, C[(i + 1) % 4]].forEach(([x, w]) => Q.push(...bk.at(x, deck, w).map((v) => v * U)))); });
    const frame = [], bx = (y, h) => { const g = new T.EdgesGeometry(new T.BoxGeometry(38 * U, h * U, RW * 2 * U).translate(XR * U, y * U, 0)); frame.push(...g.attributes.position.array); }; bx(top, 30); bx(bot, 30); const gap = (RW * 2 - 18) / (N - 1); for (let i = 0; i < N - 1; i++) for (let y = top - 20, k = 0; y > bot + 20; y -= 9, k++) { const z = -RW + 9 + gap * i; frame.push(XR * U, y * U, (z + (k % 2 ? gap - 7 : 7)) * U, XR * U, (y - 9) * U, (z + (k % 2 ? 7 : gap - 7)) * U); }
    const seg = (A, c, op) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(A, 3)); const m = new T.LineBasicMaterial({ color: c, transparent: true, opacity: 0, depthWrite: false }); const l = new T.LineSegments(g, m); l.renderOrder = 6; l.visible = false; l.full = op; G.add(l); return l; }, L = [seg(Q, 0xdfe9ee, .5), seg(frame, 0xb9cbd6, .26)];
    const mesh = wet.mesh(); G.add(mesh); const u = mesh.material.uniforms; u.xr.value = (frontX + 4) * U; const S = { warm: 0, open: 0, t: 0, on: false, v: 0, rest: 0 };
    return {
      state: S, triangles: wet.count, cam: { t: [mix(XR, rearX, .46), (M.top + M.bot) / 2, 0], az: -38, el: 13, w: (rearX - XR) * .97 + M.halfW * .8, h: (M.top - M.bot) * 1.3 },
      /* cold at first: the small round, then the thermostat opens. An electric pump runs on for a while when the engine stops */
      step(dt, rpm) { if (!S.on) return; const run = rpm > 1; S.rest = run ? 0 : S.rest + dt; const want = own ? (run ? .5 + rpm / 14000 : S.rest < 25 ? .4 : 0) : run ? .22 + rpm / 7000 : 0; S.v += (want - S.v) * (1 - Math.exp(-dt * 2)); if (S.v > .02) { S.clock = (S.clock || 0) + dt; S.warm = Math.min(1, S.warm + dt / 6); if (S.clock > 6.5) S.open = Math.min(1, S.open + dt / 3.5); } S.t = (S.t + S.v * 330 * dt) % 132000; u.t.value = S.t; u.O.value = ease(S.open); u.warm.value = mix(.12, 1, ease(S.warm)); plate.position.x = (T0[0] - 10 + 13 * u.O.value) * U; },
      /* `near`: the reader looks at the pump, so the radiator in front of it steps back */
      tint(k, on, dim, near) { u.Z.value += ((near ? 1 : 0) - u.Z.value) * k; if (on && !S.on) { S.on = true; if (u.K.value < .05) { S.warm = S.open = S.clock = 0; u.O.value = 0; u.warm.value = .12; } } u.K.value += ((on ? 1 : 0) * dim - u.K.value) * k; mesh.visible = plate.visible = u.K.value > .012; if (!on && !mesh.visible) S.on = false; L.forEach((l) => { l.material.opacity += ((on && !(near && l === L[1]) ? l.full : 0) * dim - l.material.opacity) * k; l.visible = l.material.opacity > .01; }); }
    };
  }
  window.Coolant3D = { attach };
})();
