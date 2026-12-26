/* Intake3D: the way of the air from the filter to the intake valves (mm), hung on a running Engine3D. Needs THREE (global).
   attach({ M, root, mat, parts, spec, light, big }) reads spec.intake and gives back { step, tint, show, pick, part, cam, state }; it also sets M.intake,
   where the pipe from a turbo ends.
   Axes: x runs along the crankshaft, front at -x; y is up; +z is the left side of the car. In a bank's own axes z points to the intake side. */
(function () {
  const U = 0.01, D = Math.PI / 180, T = window.THREE, TAU = Math.PI * 2;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mix = (a, b, k) => a + (b - a) * k, soft = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, wrap = (a, m) => ((a % m) + m) % m;
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.hypot(a[0], a[1], a[2]), unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

  // ---------- a smooth line through points, cut into even steps: place, direction and distance of each step
  function line(P, step) {
    const c = new T.CatmullRomCurve3(P.map((p) => new T.Vector3(p[0], p[1], p[2])), false, 'centripetal'); c.arcLengthDivisions = P.length * 24;
    const L = c.getLength(), n = Math.max(2, Math.round(L / (step || 9))), out = [];
    for (let i = 0; i <= n; i++) { const u = i / n, p = c.getPointAt(u), t = c.getTangentAt(u); out.push({ p: [p.x, p.y, p.z], t: [t.x, t.y, t.z], s: u * L, u }); }
    return { L, a: out };
  }
  const along = (r, u) => { if (typeof r === 'number') return r; const x = u * (r.length - 1), i = Math.min(r.length - 2, Math.floor(x)); return mix(r[i], r[i + 1], x - i); };
  /* the radius of a rounded box in a given direction: half height a (up), half width b */
  const boxR = (n, sec, t) => { const up = Math.abs(t[1]) > .8 ? [1, 0, 0] : [0, 1, 0], v = Math.abs(dot(n, up)) / sec[0], w = Math.sqrt(Math.max(0, 1 - dot(n, up) ** 2)) / sec[1]; return Math.pow(v ** 5 + w ** 5, -.2); };

  // ---------- walls: pipes with a real thickness, cut open towards the reader
  class Walls {
    constructor() { this.p = []; this.n = []; this.c = []; this.i = []; }
    v(p, n, c) { this.p.push(p[0] * U, p[1] * U, p[2] * U); this.n.push(n[0], n[1], n[2]); this.c.push(c[0], c[1], c[2]); return this.p.length / 3 - 1; }
    f(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
    /* o: open = width of the gap in degrees, eye = where the gap looks, wall, sec = [half height, half width] of a box, col = [outside, inside, cut face], cap */
    tube(P, rad, o) {
      const { open = 0, eye = [0, 1, 0], wall = 3, sec, col, seg = 26, cap } = o, A = line(P, o.step).a, g = open / 2 * D, rows = []; let last = null;
      A.forEach((q) => {
        let d = add(eye, q.t, -dot(eye, q.t)); const l = len(d); d = l < .3 && last ? add(last, q.t, -dot(last, q.t)) : d; if (last && l < .5) d = unit(add(unit(d), last, 1.4)); d = unit(add(d, q.t, -dot(d, q.t))); last = d;
        const e = cross(q.t, d), r = along(rad, q.u), R = []; for (let k = 0; k <= seg; k++) { const f = g + (TAU - 2 * g) * k / seg, n = add([d[0] * Math.cos(f), d[1] * Math.cos(f), d[2] * Math.cos(f)], e, Math.sin(f)), x = sec ? boxR(n, sec, q.t) * r : r; R.push([add(q.p, n, x), add(q.p, n, x + wall), n]); } rows.push([R, q]);
      });
      const W = (k, sg, c) => rows.map(([R]) => R.map((v) => this.v(v[k], [v[2][0] * sg, v[2][1] * sg, v[2][2] * sg], c)));
      const out = W(1, 1, col[0]), inn = W(0, -1, col[1]); for (let i = 0; i + 1 < rows.length; i++) for (let k = 0; k < seg; k++) { this.f(out[i][k], out[i + 1][k], out[i + 1][k + 1], out[i][k + 1]); this.f(inn[i][k], inn[i][k + 1], inn[i + 1][k + 1], inn[i + 1][k]); }
      if (open) [0, seg].forEach((k) => { let a = null; rows.forEach(([R, q]) => { const n = unit(cross(q.t, R[k][2])).map((x) => x * (k ? 1 : -1)), b = [this.v(R[k][0], n, col[2]), this.v(R[k][1], n, col[2])]; if (a) this.f(a[0], a[1], b[1], b[0]); a = b; }); });
      [[0, -1], [rows.length - 1, 1]].forEach(([i, sg]) => { const [R, q] = rows[i], n = q.t.map((x) => x * sg); let a = null; R.forEach((v) => { const b = [this.v(v[0], n, col[2]), this.v(v[1], n, col[2])]; if (a) this.f(a[0], a[1], b[1], b[0]); a = b; }); if (cap && cap[i ? 1 : 0]) { const off = (p) => add(p, n, .9), m = this.v(off(R[0][1]), n, col[0]); let w = null; R.slice(1).forEach((v) => { const b = this.v(off(v[1]), n, col[0]); if (w != null) this.i.push(m, w, b); w = b; }); } });
      return this;
    }
    /* a flat ring segment across the shaft, from angle a to b (0 = up, 90 = +z) */
    plate(x, cy, cz, r0, r1, a, b, w, c) {
      const n = Math.max(3, Math.round((b - a) / 9)), P = (m, r, dx) => [x + dx, cy + m[1] * r, cz + m[2] * r];
      for (const e of [-1, 1]) { let q = null; for (let i = 0; i <= n; i++) { const f = mix(a, b, i / n) * D, m = [0, Math.cos(f), Math.sin(f)], s = [this.v(P(m, r0, e * w / 2), [e, 0, 0], c), this.v(P(m, r1, e * w / 2), [e, 0, 0], c)]; if (q) this.f(q[0], q[1], s[1], s[0]); q = s; } }
      let q = null; for (let i = 0; i <= n; i++) { const f = mix(a, b, i / n) * D, m = [0, Math.cos(f), Math.sin(f)], s = [this.v(P(m, r1, -w / 2), m, c), this.v(P(m, r1, w / 2), m, c)]; if (q) this.f(q[0], q[1], s[1], s[0]); q = s; }
      return this;
    }
    geo() { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); return g; }
  }

  // ---------- air: glowing pipes inside the walls. q = [s: distance from the start, d: distance to the valve, cylinder, gate], z = [zone, height in the cylinder, turn]
  const RING = 1000;                                       // on an engine with a ring every pipe starts at this distance, so one number can shut the unused part
  class Air {
    constructor() { this.p = []; this.n = []; this.q = []; this.z = []; this.i = []; }
    /* o: c cylinder (-1 = still air), s0 = distance at the start, end = distance to the valve at the end, g gate, plate = distance at which the throttle plate stands, hi(p) = height inside the cylinder */
    tube(P, rad, o) {
      const A = line(P, o.step || 10), seg = o.seg || 12, s0 = o.s0 || 0, end = o.end || 0, base = this.p.length / 3, sec = o.sec; let last = [0, 1, 0];
      A.a.forEach((q, i) => {
        let d = add(last, q.t, -dot(last, q.t)); if (len(d) < .1) d = add([1, 0, 0], q.t, -q.t[0]); d = unit(d); last = d; const e = cross(q.t, d), r = along(rad, q.u), s = s0 + q.s, zone = o.plate == null ? (o.zone == null ? 1 : o.zone) : s < o.plate ? 0 : 1, y = o.hi ? o.hi(q.p) : 1e5;
        for (let k = 0; k <= seg; k++) { const f = k / seg * TAU, n = add([d[0] * Math.cos(f), d[1] * Math.cos(f), d[2] * Math.cos(f)], e, Math.sin(f)), p = add(q.p, n, sec ? boxR(n, sec, q.t) * r : r); this.p.push(p[0] * U, p[1] * U, p[2] * U); this.n.push(...n); this.q.push(s, end + A.L - q.s, o.c, o.g || 0); this.z.push(zone, y, k / seg); if (i && k) { const a = base + i * (seg + 1) + k; this.i.push(a - 1, a - seg - 1, a, a - 1, a - seg - 2, a - seg - 1); } }
      });
      return A.L;
    }
    geo() { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3)); g.setAttribute('q', new T.Float32BufferAttribute(this.q, 4)); g.setAttribute('z', new T.Float32BufferAttribute(this.z, 3)); g.setIndex(this.i); return g; }
  }
  /* C[cyl] = [flow, how far the air has moved, place of the wave, strength of the wave]; X[cyl] = [piston height, extra air, chosen, -]; G = gates; dn = pressure behind the plate;
     S0 = where the open part of a ring pipe begins; A0 = height of the ring's shaft and its angle (zone 2 turns with the ring) */
  const airMat = () => new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.FrontSide, blending: T.AdditiveBlending, uniforms: { C: { value: Array.from({ length: 12 }, () => new T.Vector4()) }, X: { value: Array.from({ length: 12 }, () => new T.Vector4(0, 0, 1, 0)) }, G: { value: new T.Vector4(1, 0, 0, 0) }, A0: { value: new T.Vector2() }, dn: { value: 1 }, blur: { value: 0 }, K: { value: 1 }, S0: { value: 0 }, still: { value: .5 } },
    vertexShader: `attribute vec4 q;attribute vec3 z;uniform vec4 C[12];uniform vec4 X[12];uniform vec4 G;uniform vec2 A0;uniform float S0;varying vec4 a;varying vec4 b;varying vec4 w;varying vec3 n,v;
void main(){int i=int(q.z+.5);vec4 c=vec4(0.),x=vec4(1e4,0.,1.,0.);if(q.z>-.5){c=C[i];x=X[i];}
float g=q.w,o=1.;vec3 P=position,N=normal;a=vec4(q.x,q.y,z.x,z.z);
if(z.x>1.5){float s=g,k=cos(A0.y),j=sin(A0.y);vec2 d=vec2(P.y-A0.x,P.z*s),e=vec2(N.y,N.z*s);P.y=A0.x+d.x*k+d.y*j;P.z=s*(d.y*k-d.x*j);N.y=e.x*k+e.y*j;N.z=s*(e.y*k-e.x*j);a.x=q.x+S0;}
else{float y=1./(1.+G.y+G.z);o=g>2.5?G.y:g>1.5?G.z*y:g>.5?G.y*y:g<-1.5?y:g<-.5?1.-G.y:1.;}
b=c;w=vec4(x.xy,x.z*o,z.y);if(q.z<-.5)w.z=-o;
vec4 p=modelViewMatrix*vec4(P,1.);n=normalize(normalMatrix*N);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}`,
    fragmentShader: `uniform float dn,blur,K,S0,still;varying vec4 a;varying vec4 b;varying vec4 w;varying vec3 n,v;
void main(){if(w.w<w.x||(a.z<1.5&&a.x>${RING}.&&a.x<S0))discard;float f=pow(max(0.,dot(normalize(n),normalize(v))),1.35),den=a.z<.5?1.:dn;
float l=(a.x-b.y)*.0872665,s=.5+.5*sin(l+1.6*sin(l*.25+a.w*6.2832));s=mix(smoothstep(.12,.95,s),.52,blur);
float go=b.x*(.14+.86*s)*mix(.5,.92,den)*(a.z<.5?.62:1.),e=(a.y-b.z)/36.,wv=b.w*exp(-e*e),ex=w.y*b.x*exp(-a.y/150.);
float air=w.z<0.?still*den:.26*den*still;vec3 c=mix(vec3(.10,.38,1.),vec3(.36,.72,1.),clamp(den*.55+go*.5,0.,1.));c=mix(c,vec3(.90,.98,1.),clamp(wv*.95+ex*.7,0.,1.));
gl_FragColor=vec4(c,clamp((air+go+wv*1.25+ex*.9)*abs(w.z)*f*K,0.,1.));}` });

  const hex = (h) => { const c = new T.Color(h); return [c.r, c.g, c.b]; }, dim = (h) => { const c = new T.Color(h).convertSRGBToLinear(); return [c.r, c.g, c.b]; };
  const LOOK = { plastic: [dim(0x4b545b), dim(0x727e87), hex(0x9fb0bb)], metal: [hex(0x9aa1a5), hex(0x6f787e), hex(0xe3e8ea)], head: [hex(0x7d8488), hex(0x596066), hex(0xc4ccd0)], rubber: [dim(0x2b2f33), dim(0x3c4348), dim(0x7d8890)], alu: [hex(0xc4cacd), hex(0x8b9398), hex(0xf0f3f4)], sleeve: [hex(0xf2b632), hex(0x9a7420), hex(0xffe09a)] };

  // ---------- where the pipes run, for every kind of intake. Everything in mm and in the axes of the engine
  function plan(M, I, alone) {
    const V = M.pairs, flat = M.layout === 'flat', y0 = M.deck + (M.four ? 36 : 40), tw = M.tw, z0 = tw + 6, bh = M.bore / 2 + 17, zv = M.zv, xv = M.four ? M.bore * .225 : 0, rr = I.r || clamp(M.bore * (M.four ? .215 : .2), 14, 20), xs = M.cyl.map((c) => c.x), xa = Math.min(...xs), xb = Math.max(...xs), sp = M.sp, n = M.n;
    const at = (c, x, y, z) => { const f = c.b * D, s = M.sideIn(c.bank) * z; return [x, y * Math.cos(f) - s * Math.sin(f), y * Math.sin(f) + s * Math.cos(f)]; }, F = (c, dy, dz, x) => at(c, x == null ? c.x : x, y0 + dy, z0 + dz);     // F: from the flange of the head
    const P = { runs: [], tubes: [], th: [], flaps: [], sleeves: [], still: [], inlets: [], rr, y0, z0, groups: null, C: null }, one = M.cyl[0], fl = F(one, 0, 0), yf = fl[1], zf = Math.abs(fl[2]), side = (c) => Math.sign(F(c, 0, 0)[2]) || 1;
    const tube = (part, p, r, o) => P.tubes.push(Object.assign({ part, p, r }, o)), still = (p, r, o) => P.still.push(Object.assign({ p, r }, o)), gulp = (from, dir, r, l) => tube('filter', [add(from, dir, -(l || 96)), add(from, dir, -40), add(from, dir, -2)], [r + 3, r + 1, r], { look: 'rubber', open: 0 });
    const plateAt = (p, dir, r, o) => P.th.push(Object.assign({ p, d: unit(dir), r }, o)), inlet = (at, dir, r, bank, plate) => P.inlets.push({ at, dir, r, bank, plate: plate !== false });
    // a pipe that runs forward must pass above the units on the belt: h = how far it has to climb, x = where the first unit ends at the back
    const SIZE = { alt: [66, 130], ac: [58, 156], steer: [45, 80] }, over = (p, r) => { let h = 0, x = -1e9; ((M.belts || {}).runs || []).forEach((q) => q.C.forEach((c) => { const z = SIZE[c.kind], w = z && z[0] + r + 12, d = Math.abs(p[2] - c.u); if (!z || d >= w || c.v > p[1] + w) return; const t = c.v + Math.sqrt(w * w - d * d) - p[1]; if (t > 0) { h = Math.max(h, t); x = Math.max(x, q.x + z[1]); } })); return { h, x }; };
    // the last part, through the head: the pipe parts in two when there are two intake valves
    P.port = (c) => {
      const a = I.port === 'top' ? [at(c, c.x, M.deck + 128, 4), at(c, c.x, M.deck + 74, 6), at(c, c.x, M.deck + 34, zv * .8)] : [F(c, 0, 0), at(c, c.x, y0 - 1, (z0 + bh) / 2 - 2), at(c, c.x, M.deck + 29, zv + 17)], xx = M.four ? [-xv, xv] : [0];
      return { a, v: xx.map((x) => [at(c, c.x + x * .45, M.deck + 21, zv + 9), at(c, c.x + x, M.deck + 9, zv), at(c, c.x + x, M.deck - 3, zv - 1)]), r: [rr, rr * .97, rr * (M.four ? .95 : .9)], rv: M.four ? M.iv * .4 : M.iv * .42, jets: xx.map((x) => [at(c, c.x + x, M.deck - 1, zv), at(c, c.x + x * 1.1, M.deck - 16, zv * .9), at(c, c.x + x * .9, M.deck - 60, zv * .5), at(c, c.x + x * .5, M.deck - 128, 0)]) };
    };
    const run = (c, p, o) => P.runs.push(Object.assign({ c, p, r: [rr * 1.34, rr * 1.06, rr, rr] }, o));                         // p: from the mouth to the flange

    // --- one box with a pipe to each cylinder. off = [up, out] steps from the flange, box = [up, out, radius]
    const log = (list, off, box, o) => {
      const X = list.map((c) => c.x), a = Math.min(...X) - rr - 12, b = Math.max(...X) + rr + 12, c0 = list[0], fan = o.fan || 1, cx = (a + b) / 2, mx = (x) => cx + (x - cx) * fan, B = (x) => F(c0, box[0], box[1], x), r = box[2], A = o.at || 'front', x0 = mx(a), x1 = mx(b), ax = mix(x0, x1, o.tx == null ? .8 : o.tx);
      const out = unit(sub(F(c0, box[0], box[1] + 10, 0), F(c0, box[0], box[1], 0))), dir = A === 'front' ? [1, 0, 0] : A === 'rear' ? [-1, 0, 0] : out.map((v) => -v), tr = o.tr || 30, mouth = A === 'front' ? add(B(x0), dir, -44) : A === 'rear' ? add(B(x1), dir, -44) : add(B(ax), dir, -(r + 40));
      tube('plenum', [B(x0), B(cx), B(x1)], r, { cap: [A !== 'front', A !== 'rear'], look: o.look }); still([B(x0 + 4), B(cx), B(x1 - 4)], r * .92);
      tube('plenum', [mouth, add(mouth, dir, 24), add(mouth, dir, A === 'side' ? 48 : 46)], [tr, tr, Math.min(r, tr + 3)], { look: o.look }); if (o.plate !== false) plateAt(add(mouth, dir, 8), dir, tr); if (!o.noGulp) gulp(mouth, dir, tr);
      inlet(add(mouth, dir, -4), dir, tr, c0.bank, o.plate);
      list.forEach((c) => { const m = mx(c.x), p = off.map(([y, z], i) => F(c, y, z, mix(c.x, m, i / (off.length - 1)))).reverse(), e = p[0], k = add(e, sub(B(m), e), .62), s0 = add(mouth, dir, -92), th = add(mouth, dir, 8), door = A === 'side' ? ax : A === 'front' ? x0 : x1, w = A === 'side' ? [add(B(ax), dir, -r * .5), B(mix(ax, m, .5))] : [add(mouth, dir, 60), B(mix(door, m, .55))]; run(c, p, { feed: Math.abs(m - door) < 40 ? [s0, th, k] : [s0, th, ...w, k], plate: 100, look: o.look }); });
    };
    const K = I.form;
    if (K === 'plain' || K === 'charged' || K === 'diesel') {
      const charged = K !== 'plain', LAY = { short: [[[0, 0], [3, 24], [18, 48]], [42, 66, 30]], mid: [[[0, 0], [8, 34], [34, 60], [62, 66]], [94, 64, 33]], long: [[[0, 0], [5, 40], [34, 78], [84, 90], [124, 70]], [146, 34, 34]] }, high = (q) => (V ? 0 : over(F(one, q[1][0], q[1][1], 0), q[1][2]).h), S = I.shape || (charged ? 'short' : 'mid'), L0 = S === 'short' && high(LAY.short) ? LAY.mid : LAY[S], h0 = high(L0),       // the alternator sits high on some engines: then the box goes above it
        OFF = h0 || L0 !== LAY[S] ? [[[0, 0], [12, 5], [32, 9], [56, 20], [70 + h0, 44]], [L0[1][0] + h0, L0[1][1], L0[1][2]]] : L0, o = { at: I.at, tx: I.tx, fan: I.fan, tr: I.tr, look: I.look, plate: I.plate === 'none' ? false : undefined, noGulp: charged && !alone };
      if (!V) log(M.cyl, OFF[0], OFF[1], o);
      else if (I.boxes === 2) [0, 1].forEach((b) => log(M.cyl.filter((c) => c.bank === b), I.inside ? (I.deep ? [[0, 0], [9, 15], [28, 25]] : [[0, 0], [14, 12], [36, 6]]) : OFF[0], I.inside ? (I.deep ? [50, 38, 24] : [66, -4, 26]) : OFF[1], I.deep ? Object.assign({}, o, { tr: 22 }) : o));
      else if (I.boxes === 'outer') [0, 1].forEach((b) => { // V12: a box above each cylinder head, its pipes dive into the valley
        const L = M.cyl.filter((c) => c.bank === b), f = Math.abs(L[0].b) * D, sg = side(L[0]) * (-Math.sign(L[0].b) === side(L[0]) ? 1 : -1), Y = M.topY * Math.cos(f) + tw * .2 + 40, Z = (M.topY * Math.sin(f) + 26) * sg, X = L.map((c) => c.x), a = Math.min(...X) - 34, e = Math.max(...X) + 30, B = (x) => [x, Y, Z], m = B(a - 44), dir = [1, 0, 0];
        tube('plenum', [B(a), B((a + e) / 2), B(e)], 33, { cap: [false, true], look: I.look }); still([B(a + 4), B((a + e) / 2), B(e - 4)], 30); tube('plenum', [m, B(a - 20), B(a + 2)], [28, 28, 32], { look: I.look }); plateAt(B(a - 36), dir, 28); gulp(m, dir, 28); inlet(B(a - 48), dir, 28, b);
        L.forEach((c) => { const g = F(c, 0, 0), p = [[c.x, Y + 20, Z - sg * 34], [c.x, Y + 26, mix(Z, g[2], .55)], [c.x, mix(Y, g[1], .22), mix(Z, g[2], .9)], [c.x, mix(Y, g[1], .66), g[2] + sg * 5], g]; run(c, p, { feed: [B(a - 136), B(a - 36), B(mix(a, c.x, .5)), [c.x, Y + 8, Z - sg * 6]], plate: 100, look: I.look }); });
      });
      else { // V8: one box between the banks, the pipes go up and over into it
        const cy = yf + 74, B = (x) => [x, cy, 0], a = xa - 34, e = xb + 34, r = Math.min(40, zf * .42), front = I.at !== 'rear', dir = front ? [1, 0, 0] : [-1, 0, 0], m = front ? B(a - 46) : B(e + 46);
        tube('plenum', [B(a), B(0), B(e)], r, { cap: [!front, front], look: I.look }); still([B(a + 4), B(0), B(e - 4)], r * .92); tube('plenum', [m, add(m, dir, 26), add(m, dir, 48)], [34, 34, r], { look: I.look }); plateAt(add(m, dir, 8), dir, 34); gulp(m, dir, 34); inlet(add(m, dir, -4), dir, 34, 0);
        M.cyl.forEach((c) => { const g = F(c, 0, 0), sg = Math.sign(g[2]), h = cy + r + rr + 10; run(c, [[c.x, cy + r * .72, sg * r * .55], [c.x, h - 4, sg * (r * .55 + 14)], [c.x, h - 6, sg * (r + rr + 8)], [c.x, cy + 4, sg * (r + rr + 16)], [c.x, mix(cy, g[1], .7), mix(sg * (r + rr + 14), g[2], .6)], g], { feed: [add(m, dir, -92), add(m, dir, 8), B(mix(front ? a : e, c.x, .5)), [c.x, cy + r * .2, sg * r * .1]], plate: 100, look: I.look }); });
      }
      if (I.swirl) M.cyl.forEach((c) => P.flaps.push({ p: F(c, 0, 14, c.x + rr * .48), n: unit(sub(F(c, 0, 20), F(c, 0, 0))), ax: [1, 0, 0], a: rr * .9, b: rr * .45, id: 1, cyl: c.c, small: true }));
    } else if (K === 'disa' && n === 6 && !V) { // two groups of three with one flap between them; the strong N52 has a second flap in a pipe further out
      const three = I.flaps && I.flaps.length === 2, off = three ? [[0, 0], [9, 26], [16, 48]] : [[0, 0], [15, 30], [52, 50], [90, 72], [104, 104]], box = three ? [20, 74, 27] : [78, 136, 27], B = (x) => F(one, box[0], box[1], x), a = xa - rr - 14, e = xb + rr + 14;
      const low = three ? [[20, 74], [22, 122], [-26, 150], [-92, 146], [-138, 118]] : [[78, 136], [40, 166], [-14, 164], [-58, 140]], end = low[low.length - 1], J = (x) => F(one, end[0], end[1], x), tx = three ? sp * .62 : sp * 1.02;
      [[a, -2], [2, e]].forEach(([p, r], i) => { tube('plenum', [B(p), B((p + r) / 2), B(r)], box[2], { cap: [i === 0, i === 1] }); still([B(p + 3), B((p + r) / 2), B(r - 3)], box[2] * .92); });
      [-1, 1].forEach((s) => { const X = s * tx, p = low.map(([y, z], i) => F(one, y, z, i === low.length - 1 ? X * .72 : X)); tube('pipe', p.map((v, i) => (i ? v : add(v, sub(p[1], v), .5))), three ? 27 : 23); still(p, three ? 24 : 20.5); });
      const jr = three ? 26 : 25; tube('pipe', [J(-tx * .95), J(0), J(tx * .95)], jr, { cap: [true, true] }); still([J(-tx * .9), J(0), J(tx * .9)], jr * .9);
      const dir = [1, 0, 0], tz = end[1] + (three ? 40 : 34), ty = end[0] - (three ? 34 : 26), up = over(F(one, ty, tz, 0), 31), hy = ty + up.h, mo = F(one, hy, tz, a - 6), rise = up.h ? [F(one, hy, tz, up.x + 4), F(one, ty + up.h * .5, tz, up.x + 48), F(one, ty + up.h * .06, tz, up.x + 92)] : [F(one, ty, tz, a + 40)], elbow = [mo, ...rise, F(one, ty + 2, tz - 4, -46), F(one, end[0] - 6, end[1] + 12, 0)]; tube('pipe', elbow, [31, ...rise.map(() => 31), 30, 27]); still(elbow, 27); plateAt(F(one, hy, tz, a + 4), dir, 31); gulp(mo, dir, 31); inlet(F(one, hy, tz, a - 10), dir, 31, 0);
      P.flaps.push({ p: B(0), n: [1, 0, 0], ax: [0, 1, 0], a: box[2] * .93, b: box[2] * .93, id: 1 }); if (three) { const ov = [-1, 0, 1].map((s) => F(one, -56, 150, s * tx)); tube('pipe', ov, 20); still(ov, 18); P.flaps.push({ p: ov[1], n: [1, 0, 0], ax: [0, 1, 0], a: 18.6, b: 18.6, id: 2 }); }
      M.cyl.forEach((c) => {
        const s = c.x < 0 ? -1 : 1, p = off.map(([y, z]) => F(c, y, z)).reverse(), k = B(mix(c.x, s * tx, .3)), start = [F(one, hy, tz, a - 98), ...elbow], way = (t) => [...start.slice(0, -1), J(t * tx * .4), ...low.slice(1, -1).reverse().map(([y, z]) => F(one, y, z, t * tx)), B(t * tx)];
        run(c, p, { feed: [...way(s), k], plate: 100, g: -2 }); P.runs.push({ c, p, second: true, gate: 1, feed: [...way(-s), B(0), k], plate: 100 });
        if (three) P.runs.push({ c, p, second: true, gate: 2, feed: [...start.slice(0, -1), J(-s * tx * .4), F(one, -92, 146, -s * tx), F(one, -56, 150, -s * tx * .9), F(one, -56, 150, 0), F(one, -56, 150, s * tx * .9), F(one, 10, 134, s * tx), B(s * tx), k], plate: 100 });
      });
      P.groups = [[1, 2, 3], [4, 5, 6]];
    } else if (K === 'disa') { // four cylinders: two pairs, each with its own long pipe to the box
      const A = [92, 104], B = [46, 146], Ax = (x) => F(one, A[0], A[1], x), Bx = (x) => F(one, B[0], B[1], x), x = M.cyl.map((c) => c.x), box = (t) => F(one, 196, 104, t), pr = 22, look = I.look;
      tube('plenum', [box(-6), box(56), box(118)], 40, { cap: [true, true], look }); still([box(0), box(56), box(112)], 36.5); [[Ax, x[0], x[3]], [Bx, x[1], x[2]]].forEach(([f, p, e]) => { tube('pipe', [f(p - rr - 6), f(0), f(e + rr + 6)], pr, { cap: [true, true], look }); still([f(p - rr), f(0), f(e + rr)], pr * .9); });
      const pa = [Ax(-18), F(one, 128, 132, -34), F(one, 168, 140, -22), box(6)], pb = [Bx(26), F(one, 34, 196, 40), F(one, 92, 232, 56), F(one, 158, 204, 74), box(80)]; [pa, pb].forEach((p) => { const z = p.length - 1; tube('pipe', [add(p[0], sub(p[1], p[0]), .4), ...p.slice(1, -1), add(p[z], sub(p[z - 1], p[z]), .5)], pr, { look }); still(p, pr * .88); });
      const st = [Ax(0), Bx(0)], mid = add(st[0], sub(st[1], st[0]), .5), nn = unit(sub(st[1], st[0])); tube('pipe', [add(st[0], nn, pr * .7), mid, add(st[1], nn, -pr * .7)], 17, { look }); P.flaps.push({ p: mid, n: nn, ax: [1, 0, 0], a: 16, b: 16, id: 1 });
      const dir = [0, 0, -1], mo = F(one, 196, 104 + 84, 30); tube('plenum', [mo, add(mo, dir, 24), add(mo, dir, 50)], 30, { look }); plateAt(add(mo, dir, 8), dir, 30); gulp(mo, dir, 30); inlet(add(mo, dir, -4), dir, 30, 0);
      M.cyl.forEach((c, i) => { const outer = i === 0 || i === 3, f = outer ? Ax : Bx, e = f(c.x), off = outer ? [[0, 0], [16, 34], [50, 62], [76, 86]] : [[0, 0], [2, 40], [14, 86], [34, 126]], p = off.map(([y, z]) => F(c, y, z)).reverse(), own = outer ? pa : pb, oth = outer ? pb : pa, start = [add(mo, dir, -92), add(mo, dir, 8), box(30)]; run(c, p, { feed: [...start, ...own.slice().reverse().slice(1), e], plate: 100, look, g: -2 }); P.runs.push({ c, p, second: true, gate: 1, feed: [...start, ...oth.slice().reverse().slice(1), (outer ? Bx : Ax)(0), mid, f(0), e], plate: 100 }); });
      P.groups = [[1, 4], [2, 3]];
    } else if (K === 'ring' || K === 'sleeve') { // the pipe winds round the box in the middle
      const R = V ? 84 : 72, cy = V ? yf + (K === 'ring' ? 100 : 96) : y0 + 68, cz = V ? 0 : z0 + 126, r = V ? Math.min(19, sp / 4 - 3.5) : rr, sd = (c) => (V ? side(c) : -1), pt = (c, th, rad, x) => [x, cy + rad * Math.sin(th * D), cz + sd(c) * rad * Math.cos(th * D)], from = V ? -8 : 22, to = V ? 262 : 296, cut = I.cut || (V ? 92 : 118), core = V ? 38 : 33, slides = K === 'sleeve' && !!I.switch, X = (c) => (V ? M.pins[c.pos].x + (c.bank ? 1 : -1) * sp / 4 : c.x);
      P.C = { cy, cz, R, r, from, to, side: sd, X, core, pt }; const a = xa - sp * .62, e = xb + sp * .62, m = [a - 46, cy, cz], dir = [1, 0, 0];
      if (K === 'sleeve') { tube('plenum', [[a, cy, cz], [0, cy, cz], [e, cy, cz]], core, { cap: [false, true] }); still([[a + 4, cy, cz], [0, cy, cz], [e - 4, cy, cz]], core * .9); } else still([[a + 4, cy, 0], [0, cy, 0], [e - 4, cy, 0]], 52);
      tube('plenum', [m, [a - 20, cy, cz], [a + 2, cy, cz]], [34, 34, K === 'ring' ? 40 : core]); plateAt([a - 38, cy, cz], dir, 33); gulp(m, dir, 34); inlet([a - 50, cy, cz], dir, 34, 0);
      M.cyl.forEach((c) => {
        const x = X(c), g = F(c, 0, 0), arc = []; for (let t = to; t > from; t -= 24) arc.push(pt(c, t, K === 'sleeve' && t > to - 60 ? mix(R - 16, R, (to - t) / 60) : R, x)); arc.push(pt(c, from, R, x)); const e9 = arc[arc.length - 1], p = [...arc, V ? [e9[0], mix(e9[1], g[1], .55), mix(e9[2], g[2], .62)] : F(c, 12, 20), g], start = [[a - 138, cy, cz], [a - 38, cy, cz], [mix(a, x, .5), cy, cz]]; if (V) p[p.length - 2][0] = mix(x, c.x, .5);
        run(c, p, { r: [r * 1.12, r, r, r, r, rr], feed: [...start, [x, cy + 6, cz], ...(K === 'ring' ? [] : [pt(c, to + 26, R * .42, x)])], plate: 100, ring: K === 'ring', cut: slides ? cut : null, g: slides ? -1 : 0 });
        if (slides) { const i = arc.findIndex((_, j) => to - j * 24 <= cut - 6), tail = [pt(c, cut, R, x), ...p.slice(i)]; P.runs.push({ c, p: tail, second: true, gate: 3, feed: [...start, [x, cy + 6, cz], pt(c, cut + 22, R * .62, x)], plate: 100 }); P.sleeves.push({ c }); }
      });
    } else if (K === 'itb') { // one plate for each cylinder, right before the head, and open pipes into one large box
      const tr = I.tr || rr + 3, ends = [];
      if (!V) {
        const sec = [56, 54], B = (x) => F(one, 26, 128, x), a = xa - sp * .72, e = xb + sp * .62;
        M.cyl.forEach((c) => { const p = [F(c, 20, 96), F(c, 11, 66), F(c, 3, 34), F(c, 0, 14), F(c, 0, 0)]; plateAt(F(c, 2, 30), sub(F(c, 0, 0), F(c, 3, 34)), tr, { cyl: c.c }); run(c, p, { r: [tr * 1.62, tr * 1.08, tr, rr * 1.03, rr], feed: [B(xa - 160), B(mix(xa - 60, c.x, .5)), F(c, 26, 134)], late: 30, stub: true }); });
        const cut = xb - sp * 1.5; tube('plenum', [B(a), B((a + cut) / 2), B(cut)], 1, { sec, cap: [true, false], open: 228, eye: [0, Math.cos(14 * D), Math.sin(14 * D)], look: I.look }); tube('plenum', [B(cut), B((cut + e) / 2), B(e)], 1, { sec, cap: [false, true], open: 150, look: I.look }); still([B(a + 6), B(0), B(e - 6)], .93, { sec, zone: 0 }); ends.push([B(a), 0]); if (I.resflap) P.flaps.push({ p: B(0), n: [1, 0, 0], ax: [0, 1, 0], a: 50, b: 48, id: 1 });
      } else {
        const two = I.boxes === 2, b = zf + (two ? 74 : 62), Y = yf + (two ? 138 : I.mouths === 1 ? 146 : 116), zt = zf > 70 ? zf - 40 : zf + 8, a = xa - sp * .8, e = xb + sp * .72;
        M.cyl.forEach((c) => { const g = F(c, 0, 0), sg = Math.sign(g[2]), dn = unit(sub(F(c, 0, 0), F(c, 0, 30))), p1 = add(g, dn, -14), p2 = add(g, dn, -32), last = (c.pos === 0 && I.back) ? [c.x + 34, Y + 14, sg * (zt - 4)] : [c.x, Y + 16, sg * (zt - (zf > 70 ? 14 : -10))], ez = two ? sg * b * .52 : sg * 40; plateAt(add(g, dn, -26), dn, tr, { cyl: c.c }); run(c, [last, [c.x, Y - 16, sg * zt], [c.x, mix(p2[1], Y, .42), sg * mix(Math.abs(p2[2]), zt, .8)], p2, p1, g], { r: [tr * 1.6, tr * 1.12, tr, tr, rr], feed: [[xa - 170, Y + 10, two ? sg * b * .7 : I.mouths === 1 ? 0 : sg * 52], [mix(xa - 70, c.x, .45), Y + 26, ez], [last[0], last[1] + 22, last[2] * .92]], late: 26, stub: true }); });
        (two ? [-1, 1] : [0]).forEach((s) => { const Z = s * (b * .5 + 2), B = (x) => [x, Y + 10, Z], sec = [46, two ? b * .5 - 2 : b]; tube('plenum', [B(a), B(0), B(e)], 1, { sec, cap: [true, true], open: 168, look: I.look }); still([B(a + 6), B(0), B(e - 6)], .92, { sec, zone: 0 }); (two ? [s * b * .52] : I.mouths === 1 ? [0] : [-52, 52]).forEach((z) => ends.push([[a, Y + 8, z], z < 0 ? 0 : 1])); });
      }
      ends.forEach(([p, b]) => { const dir = [1, 0, 0]; tube('filter', [add(p, dir, -102), add(p, dir, -56), add(p, dir, 2)], [33, 32, 34], { look: 'rubber', open: 0 }); inlet(add(p, dir, -102), dir, 32, b); });
    } else if (K === 'carb') { // carburettors: the air passes a narrow throat, picks up fuel there, then the plate
      const tr = I.tr || 19, top = I.port === 'top', wide = V || flat; P.jets = [];
      if (I.slide) M.cyl.forEach((c) => { const Z = (z) => F(c, 0, z), dir = unit(sub(Z(0), Z(10))), m = Z(120); tube('throttle', [m, Z(96), Z(74), Z(52), Z(30), Z(4)], [tr * 1.4, tr * 1.02, tr * .8, tr * .98, tr, tr], { look: 'alu', wall: 6 }); tube('filter', [Z(170), Z(146), m], [tr * 2.4, tr * 2.4, tr * 1.6], { look: 'metal', open: 150 }); inlet(Z(170), dir, tr, 0); P.slide = { p: Z(74), r: tr }; P.jets.push(Z(74)); run(c, [Z(40), Z(18), Z(0)], { r: [tr, tr, rr], feed: [Z(150), Z(110), Z(74)], plate: 76, look: 'alu', stub: true }); });
      else (I.carbs || [M.cyl.map((c) => c.c)]).forEach((cs) => {
        const L = cs.map((k) => M.cyl.find((c) => c.c === k)), X = L.map((c) => c.x), mean = (a) => a.reduce((p, q) => p + q, 0) / a.length, cx = mean(X), G = L.map((c) => (top ? P.port(c).a[0] : F(c, 0, 0))), gy = mean(G.map((g) => g[1])), gz = mean(G.map((g) => g[2])), by = top ? gy + 34 : wide ? Math.max(...G.map((g) => g[1])) + (flat ? 40 : 34) : gy + 20, own1 = flat && X.length === 1, bz = own1 ? gz * .5 : wide ? 0 : top ? gz : gz + 52, a = Math.min(...X) - rr, e = Math.max(...X) + rr;
        if (X.length > 1) { tube('plenum', [[a - 4, by, bz], [cx, by, bz], [e + 4, by, bz]], rr + 3, { cap: [true, true], look: 'metal' }); still([[a, by, bz], [cx, by, bz], [e, by, bz]], rr + 1); }
        const base = by + rr, m = [cx, base + 104, bz], dir = [0, -1, 0]; tube('throttle', [m, [cx, base + 78, bz], [cx, base + 56, bz], [cx, base + 34, bz], [cx, base + 12, bz], [cx, base - 4, bz]], [tr * 1.5, tr * 1.02, tr * .68, tr * .96, tr, tr], { look: 'alu', wall: 6 }); tube('filter', [[cx, base + 150, bz], [cx, base + 130, bz], m], [tr * 2.5, tr * 2.5, tr * 1.6], { look: 'metal', open: 150 }); plateAt([cx, base + 14, bz], dir, tr); inlet([cx, base + 150, bz], dir, tr, 0); P.jets.push([cx, base + 58, bz]);
        L.forEach((c, i) => { const g = G[i], w = own1 ? [[c.x, by + 2, mix(bz, g[2], .12)], [c.x, mix(by, g[1], .35), mix(bz, g[2], .7)]] : wide ? [[mix(cx, c.x, .8), by, g[2] * .3], [c.x, mix(by, g[1], .4), g[2] * .72]] : top ? [[c.x, by - 4, bz]] : [[c.x, by, bz], [c.x, mix(by, g[1], .5) + 2, mix(bz, g[2], .55)]]; run(c, [...w, g], { r: [rr * 1.08, rr, rr], feed: [m, [cx, base + 56, bz], [cx, base + 8, bz], [mix(cx, c.x, .45), by, bz]], plate: 90, look: 'metal' }); });
      });
    }
    return P;
  }

  // ---------- the numbers behind the picture: when each cylinder draws, how far its air has moved, and where the wave is
  const TRAVEL = 432;                                     // one filling moves the air about one pipe length: bore and stroke against the width of the pipe
  /* how well a pipe helps at a given engine speed: 1 when the wave comes back just in time */
  const help = (n, best) => Math.exp(-((Math.log(n / best) / .34) ** 2));
  /* the engine speeds that suit each length. A change-over lies where the two curves cross */
  function tuned(I, top) {
    if (I.ring) return { long: I.ring[0], short: I.ring[1] }; const f = I.flaps || (I.switch ? [I.switch] : null); if (!f) return { long: I.best || top * (I.form === 'itb' ? .86 : .62) };   // short pipes of single throttles suit high revs
    const c = f.map((x) => (x[0] + x[1]) / 2); if (c.length === 2) { const m = Math.sqrt(c[0] * c[1]); return { long: c[0] * c[0] / m, mid: m, short: c[1] * c[1] / m }; } return { long: c[0] / 1.32, short: c[0] * 1.32 };
  }

  function attach(X) {
    const { M, root, mat, parts, spec, light, big } = X, I = spec.intake, top = I.top || 6500, P = plan(M, I, big), eye = unit(M.pairs ? [-.42, .80, .44] : I.form === 'carb' && M.layout === 'flat' ? [-.4, .7, .6] : I.port === 'top' ? [-.45, .5, .74] : [-.5, .52, .69]), W = {}, group = new T.Group(); root.add(group);
    const own = (m) => { m.userData.part = 'intake'; m.renderOrder = 5; (parts.intake = parts.intake || []).push(m); return m; }, wall = (k) => (W[k] = W[k] || new Walls()), OPEN = I.open || 152;
    const look = (k) => LOOK[k] || (I.metal ? LOOK.metal : LOOK.plastic), S = { open: .05, dn: .3, flap: [0, 0, 0, 0], want: [0, 0, 0, 0], ring: 0, sel: 0, rpm: 0, load: 0, len: 0, best: 0, gain: 0 }, seg = light ? 14 : big ? 34 : 24, step1 = light ? 18 : 9;
    P.tubes.forEach((t) => wall(t.part).tube(t.p, t.r, { open: t.open == null ? OPEN : t.open, eye: t.eye || eye, wall: t.wall || 3.4, sec: t.sec, col: look(t.look), seg, step: step1, cap: t.cap }));

    // ----- runners, ports and the air in them
    const air = new Air(), flow = airMat(), n = M.n, Ls = {}, fine = big ? 14 : 10;
    P.runs.forEach((r) => {
      const c = r.c, port = P.port(c), i = c.c - 1, col = look(r.look), W0 = { open: OPEN, eye, wall: 3, col, seg, step: step1 }; if (!r.second) {
        if (r.ring) { const k = Math.round((P.C.to - P.C.from) / 24); wall('runner').tube(r.p.slice(k - 3), r.r.slice(-2), W0); } else if (r.cut != null) { // a gap where the sleeve slides
          const Q = line(r.p, 6), ang = (q) => wrap(Math.atan2(q.p[1] - P.C.cy, (q.p[2] - P.C.cz) * P.C.side(c)) / D, 360), g = Math.max(4, Q.a.findIndex((q) => q.s > Q.L * .2 && ang(q) <= r.cut + 5)), cutOut = (a, b) => { const o = []; for (let j = a; j < b - 1; j += 4) o.push(Q.a[j].p); o.push(Q.a[b - 1].p); return o; };
          wall('runner').tube(cutOut(0, g - 2), r.r.slice(0, 3), W0).tube(cutOut(g + 2, Q.a.length), r.r.slice(-3), W0); const s = P.sleeves.find((q) => q.c === c); s.p = Q.a[g].p; s.t = Q.a[g].t; s.r = along(r.r, Q.a[g].u); }
        else wall('runner').tube(r.p, r.r, r.stub ? Object.assign({}, W0, { wall: 2.6 }) : W0);
        if (!light) { const H = Object.assign({}, W0, { wall: 3.4, col: LOOK.head }); wall('head').tube(port.a, port.r, H); port.v.forEach((v) => wall('head').tube([port.a[2], ...v.slice(0, 2)], [port.r[2] * .8, port.rv + 1, port.rv + 1.6], Object.assign({}, H, { wall: 2.6, seg: Math.round(seg * .8), step: 6 }))); }
      }
      if (light) return;
      const all = [...r.feed, ...r.p, ...port.a.slice(1)], join = line(all, 9), lf = line(r.ring ? r.feed : r.feed.concat([r.p[0]])).L, u0 = lf / join.L, s0 = r.ring ? RING - lf : 0, tail = line([...r.p, ...port.a.slice(1)]).L - line(r.p).L, plate = s0 + (r.late != null ? join.L - tail - r.late : r.plate), small = Math.min(r.r ? r.r[0] : P.rr, 15) * .8, last = line([port.a[2], ...port.v[0]], 6).L + 4;
      const rad = []; for (let k = 0; k <= 24; k++) { const u = k / 24; rad.push(u < u0 - .02 ? small * mix(.8, 1.05, u / u0) : (r.r ? along(r.r, clamp((u - u0) / Math.max(.05, 1 - u0 - .1), 0, 1)) : P.rr) * .84); }
      air.tube(all, rad, { c: i, g: r.gate || r.g || 0, seg: fine, step: big ? 8 : 11, plate, end: last, s0 }); if (r.second) return;
      Ls[c.c] = { mouth: join.L * (1 - u0) + last, all: join.L + last, plate };
      if (r.ring) { const C = P.C, x = C.X(c), p = [[x, C.cy + 2, C.cz], C.pt(c, 18, C.R * .5, x), C.pt(c, 7, C.R * .86, x), C.pt(c, -5, C.R, x)], l = line(p, 6).L; air.tube(p, [C.r * 1.25, C.r * 1.1, C.r * .92, C.r * .84], { c: i, g: C.side(c), seg: fine, step: 7, zone: 2, s0: -l, end: 1e4 }); }
      port.v.forEach((v, k) => { air.tube([port.a[2], ...v], [port.r[2] * .7, port.rv * .84, port.rv * .8, port.rv * .78], { c: i, seg: fine, step: 6, s0: s0 + join.L, end: 4 }); air.tube(port.jets[k], [port.rv * .86, port.rv * 1.12, port.rv * 1.3, port.rv * 1.36], { c: i, seg: fine, step: 9, s0: s0 + join.L + last, hi: (p) => { const f = c.b * D; return p[1] * Math.cos(f) + p[2] * Math.sin(f); } }); });
    });
    if (!light) P.still.forEach((t) => air.tube(t.p, t.r, { c: -1, seg: big ? 22 : 16, step: 22, sec: t.sec, zone: t.zone }));
    const airMesh = light ? null : new T.Mesh(air.geo(), flow); if (airMesh) { airMesh.renderOrder = 6; airMesh.frustumCulled = false; group.add(airMesh); }

    // ----- the housing with a round wall: the drum of the N62 with its turning ring
    let ring = null; if (I.form === 'ring') {
      const C = P.C, Ro = C.R + C.r + 1, X0 = M.cyl.map((c) => C.X(c)), a = Math.min(...X0) - M.sp / 4, e = Math.max(...X0) + M.sp / 4, w = wall('plenum'); w.tube([[a, C.cy, 0], [(a + e) / 2, C.cy, 0], [e, C.cy, 0]], Ro, { open: 176, eye, wall: 4.5, col: LOOK.metal, seg: light ? 24 : 48, step: 40 });
      const f0 = Math.atan2(eye[2], eye[1]) / D; for (let k = 0; k <= n; k++) w.plate(a + (e - a) * k / n, C.cy, 0, C.R - C.r - 1, Ro, f0 + 88, f0 + 272, 3, k % n ? LOOK.metal[1] : LOOK.metal[2]);
      const m0 = mat('intake', 'w_rotor', { vertexColors: true, color: 0xffffff, side: T.DoubleSide, metalness: .8, roughness: .34, opacity: .12 }), r0 = C.R - C.r - 2, hw = M.sp / 4 - 3;
      const rot = [0, 1].map((b) => {
        const g = new Walls(), L = M.cyl.filter((c) => c.bank === b), s = C.side(L[0]), dir = (t) => [0, Math.sin(t * D), s * Math.cos(t * D)];
        L.forEach((c) => {
          const x = C.X(c); let q = null; for (let t = 0; t >= -250; t -= 10) { const d = dir(t), z = [[-hw, r0], [hw, r0], [-hw, r0 - 3], [hw, r0 - 3]].map(([dx, r], j) => g.v([x + dx, d[1] * r, d[2] * r], d.map((v) => v * (j < 2 ? 1 : -1)), LOOK.alu[j < 2 ? 0 : 1])); if (q) { g.f(q[0], q[1], z[1], z[0]); g.f(q[2], q[3], z[3], z[2]); } q = z; }   // the wall between the pipe and the box
          q = null; for (let k = 0; k <= 9; k++) { const u = k / 9, t = 3 + 26 * (1 - u) ** 2, r = mix(r0 - 16 * (1 - u), C.R + C.r - 2, u ** 1.3), d = dir(t), z = [-hw, hw].map((dx) => g.v([x + dx, d[1] * r, d[2] * r], [0, Math.cos(t * D), -s * Math.sin(t * D)], LOOK.sleeve[k > 6 ? 0 : 2])); if (q) g.f(q[0], q[1], z[1], z[0]); q = z; }   // the lip that leads the air in and shuts the rest of the pipe
          g.plate(x, 0, 0, 9, r0 - 2, -20, 20, 3, LOOK.alu[1]); g.plate(x, 0, 0, 9, r0 - 2, 160, 200, 3, LOOK.alu[1]);
        }); g.tube([[a - 6, 0, 0], [0, 0, 0], [e + 14, 0, 0]], 5, { wall: 4, col: LOOK.alu, seg: 14, step: 60 });
        const h = new T.Group(); h.position.y = C.cy * U; h.add(own(new T.Mesh(g.geo(), m0))); group.add(h); return { h, s };
      });
      ring = { m: m0, turn(k) { const th = mix(C.to - 8, 78, k); rot.forEach((r) => { r.h.rotation.x = -r.s * th * D; }); flow.uniforms.A0.value.set(C.cy * U, th * D); flow.uniforms.S0.value = RING + C.R + (C.to - th) * D * C.R; return th; } };
    }
    if (I.cooler && big) { const t = P.tubes.find((q) => q.part === 'plenum'), a = t.p[0], b = t.p[t.p.length - 1], f0 = Math.atan2(eye[2], eye[1]) / D, w = wall('cooler'); for (let x = a[0] + 16; x < b[0] - 12; x += 7) w.plate(x, a[1], a[2], 9, t.r * .84, f0 + 84, f0 + 276, 1.6, LOOK.alu[0]); w.tube([[a[0] + 8, a[1], a[2]], [(a[0] + b[0]) / 2, a[1], a[2]], [b[0] - 6, a[1], a[2]]], 6.5, { wall: 2.5, col: LOOK.alu, seg: 16, step: 60 }); }
    const shellM = {}, shell = (k) => (shellM[k] = shellM[k] || mat('intake', 'w_' + k, { vertexColors: true, color: 0xffffff, side: T.DoubleSide, metalness: k === 'head' || k === 'throttle' || I.metal ? .85 : .35, roughness: k === 'throttle' ? .36 : .48, opacity: .12 }));
    if (!light && P.th.length && I.form !== 'carb') P.th.forEach((t) => wall('throttle').tube([add(t.p, t.d, -13), t.p, add(t.p, t.d, 13)], t.r + 1, { open: OPEN, eye, wall: 5, col: LOOK.alu, seg, step: 13 }));
    for (const k in W) group.add(own(new T.Mesh(W[k].geo(), shell(k))));

    // ----- plates, flaps and sleeves
    const one = new T.Vector3(1, 1, 1), qa = new T.Quaternion(), qb = new T.Quaternion(), mx = new T.Matrix4(), pv = new T.Vector3(), XA = new T.Vector3(1, 0, 0), basis = (nn, ax) => { const y = new T.Vector3(...nn), x = new T.Vector3(...ax); x.addScaledVector(y, -x.dot(y)).normalize(); return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, new T.Vector3().crossVectors(x, y))); };
    const join2 = (a, b) => { const A = a.toNonIndexed(), B = b.toNonIndexed(), g = new T.BufferGeometry(); ['position', 'normal'].forEach((k) => g.setAttribute(k, new T.Float32BufferAttribute([...A.attributes[k].array, ...B.attributes[k].array], 3))); return g; }, shaft = (r, l) => { const s = new T.CylinderGeometry(r * U, r * U, l * U, 12); s.rotateZ(Math.PI / 2); return s; };
    const moveM = mat('intake', 'w_plate', { color: 0xe9eef1, metalness: .9, roughness: .26, opacity: .16, side: T.DoubleSide }), flapM = mat('intake', 'w_flap', { color: 0xffb81f, metalness: .55, roughness: .42, opacity: .16, side: T.DoubleSide });
    let plates = null; if (P.th.length) { const r = P.th[0].r; plates = own(new T.InstancedMesh(join2(new T.CylinderGeometry((r - .8) * U, (r - .8) * U, 1.8 * U, 40), shaft(3, r * 2 + 12)), moveM, P.th.length)); plates.frustumCulled = false; group.add(plates); P.th.forEach((t) => { t.q = basis(t.d, Math.abs(t.d[0]) > .8 ? [0, 1, 0] : [1, 0, 0]); }); }
    const setPlates = (o) => { const a = mix(4, 86, o) * D; P.th.forEach((t, i) => { qa.copy(t.q).multiply(qb.setFromAxisAngle(XA, a)); plates.setMatrixAt(i, mx.compose(pv.set(t.p[0] * U, t.p[1] * U, t.p[2] * U), qa, one)); }); plates.instanceMatrix.needsUpdate = true; };
    P.flaps.forEach((f) => { f.m = own(new T.Mesh(join2(f.small ? new T.BoxGeometry(f.a * 1.9 * U, 1.6 * U, f.b * 2.2 * U) : new T.CylinderGeometry(f.a * U, f.a * U, 2.6 * U, 36), shaft(f.small ? 1.6 : 3.2, f.a * 2 + (f.small ? 4 : 26))), flapM)); f.q = basis(f.n, f.ax); f.m.position.set(f.p[0] * U, f.p[1] * U, f.p[2] * U); group.add(f.m); });
    let slide = null; if (P.slide) { slide = own(new T.Mesh(new T.CylinderGeometry((P.slide.r + 2) * U, (P.slide.r + 2) * U, P.slide.r * 2.6 * U, 32), moveM)); slide.position.set(P.slide.p[0] * U, 0, P.slide.p[2] * U); group.add(slide); }
    const setFlap = (f, o) => { f.m.quaternion.copy(f.q).multiply(qb.setFromAxisAngle(XA, o * 88 * D)); };
    let sleeve = null; if (P.sleeves.length) { sleeve = own(new T.InstancedMesh(new Walls().tube([[0, -15, 0], [0, 0, 0], [0, 15, 0]], P.sleeves[0].r + 3.6, { eye: [1, 0, 0], wall: 3, col: LOOK.sleeve, seg: 30, step: 15 }).geo(), mat('intake', 'w_sleeve', { vertexColors: true, color: 0xffffff, metalness: .5, roughness: .4, opacity: .16, side: T.DoubleSide }), P.sleeves.length)); sleeve.frustumCulled = false; group.add(sleeve); P.sleeves.forEach((s) => { s.q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(...s.t)); }); }
    const setSleeve = (o) => { P.sleeves.forEach((s, i) => { const p = add(s.p, s.t, 26 * o); sleeve.setMatrixAt(i, mx.compose(pv.set(p[0] * U, p[1] * U, p[2] * U), s.q, one)); }); sleeve.instanceMatrix.needsUpdate = true; };

    // ----- cameras
    const pts = [], grow = (p, r) => pts.push([p, r]); P.tubes.forEach((t) => (t.part === 'filter' ? t.p.slice(1) : t.p).forEach((p) => grow(p, t.sec ? t.sec[0] : 26))); if (ring) [-1, 1].forEach((s) => [-1, 1].forEach((q) => grow([s * M.sp * 2, P.C.cy, q * (P.C.R + P.C.r)], 20))); P.runs.forEach((r) => r.p.forEach((p) => grow(p, 18))); P.th.forEach((t) => grow(add(t.p, t.d, -20), 34)); M.cyl.forEach((c) => { const f = c.b * D; grow([c.x, M.deck * Math.cos(f), M.deck * Math.sin(f)], 40); });
    const AZ = M.pairs ? -40 : -34, EL = M.pairs ? 40 : 25, see = (az, el) => { const a = az * D, e = el * D, R = [Math.cos(a), 0, -Math.sin(a)], Up = [-Math.sin(a) * Math.sin(e), Math.cos(e), -Math.cos(a) * Math.sin(e)], C = [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)], Q = pts.map(([p, r]) => [dot(p, R), dot(p, Up), dot(p, C), r]), span = (i, z, d) => Q.reduce((m, q) => { const k = d / Math.max(d * .2, d - (q[2] - z)); return [Math.min(m[0], (q[i] - q[3]) * k), Math.max(m[1], (q[i] + q[3]) * k)]; }, [1e9, -1e9]), zs = span(2, 0, 1e9), z = (zs[0] + zs[1]) / 2; let d = 1e9, a0, a1; for (let i = 0; i < 6; i++) { a0 = span(0, z, d); a1 = span(1, z, d); d = Math.max((a1[1] - a1[0]) / 2, (a0[1] - a0[0]) / 2 / (big ? 1 : 1.7)) / Math.tan(11 * D); } return { t: add(add(add([0, 0, 0], R, (a0[0] + a0[1]) / 2 + (big || M.pairs ? 0 : (a0[1] - a0[0]) * .035)), Up, (a1[0] + a1[1]) / 2), C, z), az, el, w: (a0[1] - a0[0]) * (big ? 1.1 : 1.5), h: (a1[1] - a1[0]) * 1.08 }; }, all = (() => { if (big) { const x = M.pins[M.pins.length - 1].x + M.sp * .6, low = -(M.cw + 58) * .8; [-1, 1].forEach((s) => { grow([s * x, low, M.cw + 16], 6); grow([s * x, low, -M.cw - 16], 6); M.cyl.filter((c) => c.pos === 0).forEach((c) => [-1, 1].forEach((q) => { const f = c.b * D; grow([s * x, M.topY * Math.cos(f) - q * M.tw * Math.sin(f), M.topY * Math.sin(f) + q * M.tw * Math.cos(f)], 4); })); }); } return see(AZ, EL); })(), mid = all.t, cam = Object.assign({}, all), shot = (t, w, h, az, el) => ({ t, w, h, az: az == null ? AZ : az, el: el == null ? EL : el });
    const c1 = M.cyl[Math.min(1, n - 1)], r1 = P.runs.find((r) => r.c === c1 && !r.second), mR = r1.p[Math.floor(r1.p.length / 2)], pp = P.port(c1), many = P.th.length > 3, th = P.th.length ? P.th[many ? Math.floor(P.th.length / 2) - 1 : 0] : null, fp = P.flaps.length ? P.flaps[0].p : P.sleeves.length ? P.sleeves[Math.min(1, P.sleeves.length - 1)].p : ring ? [mid[0], P.C.cy, 0] : null, V = M.pairs;
    const cams = { filter: shot(add(P.inlets[0].at, P.inlets[0].dir, 60), 420, 330), throttle: th ? shot(th.p, many ? 330 : 280, 240) : all, plenum: all, flap: fp ? shot(fp, ring ? 400 : 320, 270, V ? -56 : null) : all, runner: shot(mR, 330, 290, V ? -60 : -50), port: shot(pp.a[1], 230, 200, V ? -66 : -56, V ? 34 : 16), valve: shot(add(pp.v[0][1], [0, -26, 0], 1), 230, 210, V ? -66 : -56, V ? 26 : 8), wave: shot(add(mR, sub(pp.a[1], mR), .35), 400, 340, V ? -60 : -46), length: all };
    const LIT = { filter: ['filter'], throttle: ['throttle', 'plate'], plenum: ['plenum', 'pipe', 'cooler'], flap: ['flap', 'sleeve', 'rotor'], runner: ['runner'], port: ['head', 'runner'], valve: ['head'], wave: ['runner', 'head'], length: ['runner', 'pipe', 'plenum', 'flap', 'rotor', 'sleeve'] }; let part = '', shown = true;

    // ----- one moment: a = crank angle, o = { rpm, load }
    const T0 = tuned(I, top), itb = I.form === 'itb', lift = I.plate === 'lift', free = lift || I.plate === 'open' || I.plate === 'none', lag = itb ? .07 : free ? .2 : .55, u0 = Math.min(0, (M.ic - M.idur / 2 - 360) * .4), dur = M.ic + M.idur / 2 - 360 - u0, rest = 720 - dur; let wasA = null, setP = -1, setS = -1, setR = -1; const setF = P.flaps.map(() => -1);
    const sw = I.flaps || (I.switch ? [I.switch] : []), go = (id, w, dt) => { S.flap[id] += clamp(w - S.flap[id], -dt * 2.4, dt * 2.4); }, turnOn = (x, id, rpm, dt) => { if (!x) return; if (rpm > x[1]) S.want[id] = 1; else if (rpm < x[0]) S.want[id] = 0; go(id, S.want[id], dt); };
    function moves(dt, rpm, load) {
      const want = I.plate === 'none' ? 1 : free ? (load < .02 ? .5 : .97) : mix(.05, 1, load); S.open += (want - S.open) * (1 - Math.exp(-dt * 7)); S.load += (load - S.load) * (1 - Math.exp(-dt * 9)); const dn = free ? 1 : mix(.2, 1, Math.pow(S.open, .8)); S.dn += (dn - S.dn) * (1 - Math.exp(-dt / lag)); S.rpm = rpm;
      if (I.swirl) { const x = I.swirl === true ? [1800, 2600] : I.swirl; S.flap[1] += (soft(x[0], x[1], rpm) - S.flap[1]) * (1 - Math.exp(-dt * 4)); } else if (I.resflap) go(1, load > .9 && (rpm < I.resflap[0] || rpm > I.resflap[1]) ? 0 : 1, dt); else if (sw.length === 2) { turnOn(sw[0], 2, rpm, dt); turnOn(sw[1], 1, rpm, dt); } else turnOn(sw[0], 1, rpm, dt);
      if (I.ring) S.ring += (clamp((rpm - I.ring[0]) / (I.ring[1] - I.ring[0]), 0, 1) - S.ring) * (1 - Math.exp(-dt * 3));
      if (slide) slide.position.y = (P.slide.p[1] + P.slide.r * mix(.35, 2.1, S.open)) * U; if (plates && Math.abs(S.open - setP) > .002) { setP = S.open; setPlates(setP); } P.flaps.forEach((q, i) => { const v = S.flap[q.id]; if (Math.abs(v - setF[i]) > .002) { setF[i] = v; setFlap(q, v); } }); if (sleeve && Math.abs(S.flap[1] - setS) > .002) { setS = S.flap[1]; setSleeve(setS); } if (ring && Math.abs(S.ring - setR) > .001) { setR = S.ring; S.th = ring.turn(setR); }
      const k = !T0.short ? 0 : I.ring ? S.ring : T0.mid ? (S.flap[2] + S.flap[1]) / 2 : S.flap[1]; S.best = !T0.short ? T0.long : I.ring ? clamp(rpm, T0.long, T0.short) : T0.mid ? (k < .5 ? mix(T0.long, T0.mid, k * 2) : mix(T0.mid, T0.short, k * 2 - 1)) : mix(T0.long, T0.short, k); S.len = k; S.gain = help(Math.max(300, rpm), S.best);
    }
    function step(dt, a, o) {
      const rpm = o && o.rpm != null ? o.rpm : S.rpm; moves(dt, rpm, o && o.load != null ? clamp(o.load, 0, 1) : .1); if (light) return; const u = flow.uniforms, d = wasA == null ? 0 : Math.abs(wrap(a - wasA + 1440, 2880) - 1440); wasA = a; u.blur.value += (soft(12, 34, d) - u.blur.value) * .2; u.dn.value = S.dn; u.G.value.set(1, S.flap[1], S.flap[2], S.flap[3]);
      const force = lift ? mix(.4, 1, S.load) : free ? 1 : mix(.42, 1, S.dn);
      M.cyl.forEach((c) => {
        const q = u.C.value[c.c - 1], x = u.X.value[c.c - 1], turn = a - c.a - 360 - u0, rel = wrap(turn, 720), k = clamp(rel / dur, 0, 1), L = Ls[c.c]; q.x = k < 1 ? Math.pow(Math.sin(Math.PI * k), .8) * force : 0; q.y = TRAVEL * (wrap(Math.floor(turn / 720), 4) + .5 - .5 * Math.cos(Math.PI * k));
        // the bump at the shut valve runs up the pipe and comes back. It is drawn as one trip; at the right speed it is back when the valve opens again
        const way = I.form === 'ring' ? mix(L.mouth, L.mouth * .45, S.ring) : I.form === 'sleeve' ? mix(L.mouth, L.mouth * .5, S.flap[1]) : I.form === 'disa' ? mix(L.all - L.plate - 60, L.mouth, S.len) : L.mouth, after = rel - dur, tt = after / (rest * Math.max(.25, rpm / S.best)), pass = Math.floor(tt), w = tt - pass;
        q.z = way * (w < .5 ? w * 2 : 2 - w * 2); q.w = after >= 0 && rpm > 1 && pass < 3 ? .85 * force * Math.pow(.42, pass) * soft(0, 12, after) * (1 - soft(rest - 14, rest, after) * (1 - S.gain) * .6) : 0;
        x.y = k < 1 ? S.gain * soft(.25, .9, S.dn) * (1 - soft(.25, .9, k)) : 0; const f = (a + c.phi - c.b) * D, pz = M.r * Math.sin(f); x.x = M.r * Math.cos(f) + Math.sqrt(M.L * M.L - pz * pz) + M.CH + 1; x.z += ((!S.sel || S.sel === c.c ? 1 : .1) - x.z) * Math.min(1, dt * 7);
      });
    }
    // ----- how strong the parts show: faint over the whole engine, solid when the reader looks at them
    const FAINT = { head: .07, filter: .1, plate: .5, flap: .6, sleeve: .5, rotor: .3, throttle: .2 };
    const looksAt = (view, focus) => big || view === 'intake' || focus === 'intake';
    function tint(k, q) {
      const near = looksAt(q.view, q.focus) || (q.view === 'outside' && !q.focus), off = q.focus && q.focus !== 'intake' && !big, lit = near && part ? LIT[part] : null, base = (key) => (near ? (lit && !lit.includes(key) ? .2 : .97) : FAINT[key] || .22), u = flow.uniforms;
      for (const key in shellM) shellM[key].userData.base = base(key); moveM.userData.base = base('plate'); flapM.userData.base = base('flap'); if (sleeve) sleeve.material.userData.base = base('sleeve'); if (ring) ring.m.userData.base = base('rotor');
      u.K.value += ((off ? .06 : near ? 1 : .62) * q.dim - u.K.value) * k; u.still.value += ((near ? .28 : .12) - u.still.value) * k; if (airMesh) airMesh.visible = u.K.value > .02;
    }
    /* how much of its strength each other part of the engine keeps while the reader looks at the intake */
    const KEEP = { intake: 1, valves: 1, pistons: .85, cams: .3, block: .5, turbo: .3, cooler: .3 }, weight = (p, view, focus) => (looksAt(view, focus) ? KEEP[p] || .1 : 1);
    M.intake = { inlet: P.inlets[0].at, inlets: P.inlets, runners: P.runs.filter((r) => !r.second).map((r) => ({ cyl: r.c.c, pts: r.p, r: P.rr })), plenum: P.tubes.filter((t) => t.part === 'plenum').map((t) => ({ p: t.p, r: t.r })), side: M.pairs ? 0 : 1 };
    moves(5, light ? 2500 : 800, light ? .6 : 0);
    return { cam, cams, plan: P, state: S, tuned: T0, step, tint, weight, group: () => group, show: (b) => { shown = b; group.visible = shown; }, pick: (c) => { S.sel = c || 0; return S.sel; }, part(p) { part = p || ''; Object.assign(cam, cams[part] || all); } };
  }

  // ---------- the section on the engine page: the intake alone, large, with its controls, a sketch of the wave and the steps in words
  const WORDS = {
    disa: (I, s) => (I.flaps && I.flaps.length === 2 ? (s.flap[1] > .5 ? ['Stage three: both flaps open', 'All pipes are joined. The column of air that swings is as short as it gets. That suits high revs.'] : s.flap[2] > .5 ? ['Stage two: one flap open', 'The far flap joins the two large pipes. The column of air is now of middle length.'] : ['Stage one: both flaps shut', 'The two groups of three breathe apart, each through its own long way. That suits low revs.']) : s.flap[1] > .5 ? ['Flap open: the short way', 'The flap joins the two groups. A shorter column of air swings, and it swings faster. That suits high revs.'] : ['Flap shut: the long way', 'The two groups breathe apart, each through its own long pipe. The long column of air swings slowly. That suits low revs.']),
    ring: (I, s) => (s.ring < .03 ? ['The long way', 'The ring stands so that the air must go most of the way round. That suits low revs.'] : s.ring > .97 ? ['The short way', 'The ring has turned all the way. The air enters close to the valves. That suits high revs.'] : ['The ring turns', 'The faster the engine runs, the shorter the ring makes the pipes. So the wave always comes back in time.']),
    sleeve: (I, s) => (s.flap[1] > .5 ? ['Sleeves open: the short way', 'A gap has opened half way along each pipe. The air takes the short cut. That suits high revs.'] : ['Sleeves shut: the long way', 'The air must go round the whole pipe. That suits low revs.']),
    plain: (I, s) => (s.gain > .6 ? ['The pipe helps', 'At these revs the wave is back just as the valve opens. It pushes extra air in.'] : s.rpm < s.best ? ['Too slow for this pipe', 'The wave is back too soon. It has run up and down more than once and is weak when the valve opens.'] : ['Too fast for this pipe', 'The valve opens before the wave is back, so it helps less.']),
    itb: (I, s) => (s.load < .3 ? ['The plates are nearly shut', 'Each cylinder has its own plate, right before the head. Only a short piece of pipe behind it is empty of air.'] : ['The plates are open', 'All plates open together. The full air is right there, so the engine answers at once.']),
    charged: (I, s) => (s.load < .3 ? ['Little air asked for', 'The turbo gives hardly any pressure yet.'] : ['Air under pressure', 'The turbo presses the air into the box. Short pipes are enough, and they fill fast.']),
    diesel: (I, s) => (!I.swirl ? ['Air without a brake', 'The turbo presses the air in. The driver sets the power with the fuel, not with the air.'] : s.flap[1] < .5 ? ['One way shut', 'At low revs a small flap shuts one of the two ways to each cylinder. The air comes in through the other and spins, so the fuel mixes well.'] : ['Both ways open', 'At higher revs the flaps are open and the cylinder gets all the air it can.']),
    slide: (I, s) => (s.load < .3 ? ['The slide is nearly down', 'A little air passes under it and draws a little fuel along.'] : ['The slide is up', 'The air runs fast below the slide and sucks fuel out of a small pipe. Air and fuel go on together.']),
    carb: (I, s) => (s.load < .3 ? ['The plate is nearly shut', 'A little air passes and draws a little fuel along.'] : ['The plate is open', 'The air runs fast through the narrow throat and sucks fuel out of a small pipe. Air and fuel go on together.'])
  };
  const WAVES = { plain: 1, disa: 1, ring: 1, sleeve: 1, itb: 1 };      // the kinds with a sketch of the wave
  function idle(I) { return I.plate === 'lift' ? ['Idle', 'The throttle stays open. The valves themselves open only a crack, and that holds the air back.'] : I.form === 'diesel' ? ['Idle', 'A diesel takes in all the air it can, even at idle. Only the fuel is cut back.'] : I.slide ? ['Idle', 'The slide is almost down, so only a little air comes in.'] : I.form === 'itb' ? ['Idle', 'The plates are almost shut, so only a little air comes in.'] : ['Idle', 'The throttle is almost shut, so only a little air comes in.']; }
  function page(units, spec, calm) {
    const root = document.getElementById('intake'), $ = (q) => root.querySelector(q), $$ = (q) => [...root.querySelectorAll(q)], text = (q, t) => { const n = typeof q === 'string' ? $(q) : q; if (n.textContent !== t) n.textContent = t; }, NS = 'http://www.w3.org/2000/svg';
    const modes = $$('[data-imode]'), tabs = $$('[data-iunit]'), cyls = $$('[data-icyl]'), rev = $('#inpanel .rev input'), foot = $('#inload'), runB = $('#inrun'), chart = $('#inchart');
    let u = 0, I = null, api = null, run = !calm, mode = 'idle', load = .02, tour = !calm, step = '', wait = 0, clock = 0, seen = false, draw = null, sel = 0, keep = 20;
    const top = () => I.top || +rev.max, B = () => tuned(I, top()), hundred = (x) => Math.round(x / 100) * 100, speed = (k) => { const b = B(); return clamp(hundred({ idle: 800, low: b.short ? b.long : top() * .35, mid: b.mid || (b.short ? Math.min(b.short, top() * .72) : I.form === 'itb' ? top() * .6 : b.long), high: top() * .94 }[k]), 500, top()); };
    const slowAt = (n) => (calm ? 60 : 60 - 42 * clamp((n - 800) / Math.max(1, top() - 800), 0, 1));

    // ---- the sketch: how much the wave adds at each engine speed
    function plot() {
      if (!chart) return () => {}; const H = 200, W = 600, n0 = 500, b = B(), x = (n) => (n - n0) / (top() - n0) * W, y = (h) => (H - 10 - h * (H - 34)).toFixed(1), el = (n, a) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); return e; }, curve = (f) => { let s = ''; for (let i = 0; i <= 90; i++) { const n = mix(n0, top(), i / 90); s += (i ? 'L' : 'M') + x(n).toFixed(1) + ' ' + y(f(n)); } return s; };
      chart.textContent = ''; const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', 'aria-hidden': 'true' }), best = (n) => (I.ring ? help(n, clamp(n, b.long, b.short)) : Math.max(help(n, b.long), b.mid ? help(n, b.mid) : 0, b.short ? help(n, b.short) : 0));
      svg.append(el('path', { class: 'over', d: curve(best) + `L${W} ${H}L0 ${H}Z` })); (I.switch ? [I.switch] : I.flaps || []).forEach((q) => svg.append(el('path', { class: 'top', d: `M${x((q[0] + q[1]) / 2)} 0V${H}` })));
      [[b.long, '#5b9fff'], [b.mid, '#a9c4b0'], [b.short, '#ffb81f']].forEach(([n, c]) => { if (n) svg.append(el('path', { d: curve((q) => help(q, n)), stroke: c })); }); chart.append(svg);
      const line = document.createElement('div'), dot = document.createElement('i'); line.className = 'fline'; dot.style.background = '#fff'; chart.append(dot, line);
      return (s) => { const p = clamp(x(Math.max(n0, s.rpm)) / W * 100, 0, 100).toFixed(2) + '%'; line.style.left = dot.style.left = p; dot.style.top = (y(help(Math.max(n0, s.rpm), s.best)) / H * 100).toFixed(2) + '%'; };
    }
    function tick(e) {
      const s = e.intake.state, now = performance.now(), dt = Math.min(.1, (now - clock) / 1000), rpm = e.state().rpm; clock = now; draw(s); const slow = slowAt(rpm); e.setSlow(slow); text('#inslow', String(Math.round(slow)));
      const w = rpm < 40 ? null : rpm < 1100 && s.load < .2 ? idle(I) : (WORDS[I.slide ? 'slide' : I.form === 'sleeve' && !I.switch ? 'plain' : I.form] || WORDS.plain)(I, s); if (w) { text('#innow', w[0]); text('#insay', w[1]); } const o = s.open; text('#inopen', I.plate === 'none' ? '' : o > .93 ? 'open' : o < .08 ? 'shut' : Math.round(o * 100) + '% open');
      if (!run || !seen) return; wait += dt;
      if (step === 'length' || step === 'flap') { const b = B(), hi = wait % 9 > 4.5; e.run(b.short ? (hi ? Math.min(b.short * 1.08, top()) : b.long) : hi ? top() * .9 : b.long * .8); load = 1; } else if (step === 'throttle') { load = .5 - .5 * Math.cos(wait * 1.1); e.run(mix(1200, 3200, load)); }
      else if (tour && !step && wait > 7.5) { wait = 0; set(modes[(modes.findIndex((b) => b.dataset.imode === mode) + 1) % modes.length].dataset.imode); }
    }
    const go = () => { if (!api) return; load = step ? 1 : foot.value / 100; api.run(run ? (step === 'wave' || step === 'valve' || step === 'port' ? speed('mid') : step ? speed('low') : +rev.value) : 0); }, words = () => { text(runB, run ? 'Stop' : 'Run'); text('#inrpm', (+rev.value).toLocaleString('en-US')); }, mark = () => modes.forEach((b) => b.setAttribute('aria-pressed', b.dataset.imode === mode));
    function set(k) { mode = k; rev.value = speed(k); foot.value = k === 'idle' ? 2 : 100; mark(); words(); go(); }
    function one(c) { sel = c; cyls.forEach((b) => b.setAttribute('aria-pressed', +b.dataset.icyl === sel)); if (api) api.pick(sel); }
    function start() {
      if (api) { keep = api.angle(); api.dispose(); } api = null; const old = $('#incanvas'), c = old.cloneNode(); c.classList.remove('go'); old.replaceWith(c); I = Object.assign({}, units[u], { top: spec.intake.top }); rev.max = top(); draw = plot(); if (chart) { const w = !!WAVES[I.form], b = !!B().short, k = chart.parentNode.querySelectorAll('.key span'); chart.parentNode.hidden = !w; text(k[0], b ? 'Long pipe' : 'What the wave adds to the pull'); k[1].hidden = !b; } clock = performance.now();
      api = window.Engine3D(c, Object.assign({}, spec, { intake: I }), { only: 'intake', slow: 60, calm, angle: keep, load: () => load, onTick: tick }); go(); one(sel); api.intakePart(step); api.snap(); c.classList.add('go'); draw(api.intake.state);
      if (window.Again) window.Again('intake', c, { drop: () => { keep = api.angle(); api.dispose(); api = null; }, start });
    }
    const mine = () => { tour = false; };
    modes.forEach((b) => b.addEventListener('click', () => { mine(); run = true; set(b.dataset.imode); }));
    cyls.forEach((b) => b.addEventListener('click', () => { const c = +b.dataset.icyl; one(sel === c ? 0 : c); }));
    tabs.forEach((b) => b.addEventListener('click', () => { mine(); u = +b.dataset.iunit; tabs.forEach((x) => x.setAttribute('aria-pressed', x === b)); $$('[data-iof]').forEach((x) => { x.hidden = +x.dataset.iof !== u; }); step = ''; start(); set(mode); watch(); }));
    runB.addEventListener('click', () => { mine(); run = !run; words(); go(); });
    rev.addEventListener('input', () => { mine(); run = true; const n = +rev.value; mode = n < 1100 ? 'idle' : n > top() * .85 ? 'high' : n > top() * .5 ? 'mid' : 'low'; if (mode !== 'idle' && +foot.value < 20) foot.value = 100; mark(); words(); go(); });
    foot.addEventListener('input', () => { mine(); go(); });

    // ---- the step in the middle of the screen lights up its part
    let io = null;
    const pick = (a) => { $$('.wks').forEach((x) => x.setAttribute('aria-current', x === a)); const to = a ? a.dataset.lit : ''; if (to !== step) { step = to; wait = 0; if (api) { api.intakePart(step); go(); } } };
    function watch() { if (io) io.disconnect(); io = new IntersectionObserver((l) => { const e = l.find((x) => x.isIntersecting); if (e) pick(e.target.classList.contains('wks') ? e.target : null); }, { rootMargin: '-46% 0px -48% 0px' }); io.observe($('#inpanel')); $$('[data-iof]:not([hidden]) .wks').forEach((x) => io.observe(x)); }
    $$('.wks').forEach((a) => a.querySelector('button').addEventListener('click', () => { pick(a); a.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'center' }); }));
    new IntersectionObserver((e) => { seen = e[0].isIntersecting; }, { threshold: .2 }).observe($('.xst'));
    start(); set('idle'); watch(); window.Intake3D.api = () => api;
  }

  window.Intake3D = { attach, plan, help, tuned, page };
})();
