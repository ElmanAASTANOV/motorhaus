/* Turbo3D: the turbochargers of an engine, built from simple measures (mm) and hung on a running Engine3D. Needs THREE (global).
   attach({ M, root, mat, parts, spec, light, frontX, rearX }) reads spec.turbo and gives back the things listed in `api`.
   The puffs are tied to the crank: one leaves a cylinder when its exhaust valves open, is strongest at first, then weaker while the piston pushes the rest out.
   Local measures of one turbo: x runs along its shaft (the fresh air comes in at -x, the exhaust leaves at +x), th = 0 is up, th = 90 looks away from the engine. */
(function () {
  const U = 0.01, D = Math.PI / 180, T = window.THREE, TAU = Math.PI * 2;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mix = (a, b, k) => a + (b - a) * k, soft = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit3 = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const rgb = (h) => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255];

  // ---------- metal: triangles with their own colour, all in one mesh
  function Geo() {
    const P = [], N = [], C = []; let m = null, nm = null, col = [1, 1, 1];
    const v = new T.Vector3(), tp = (p) => { if (!m) return p; v.set(p[0], p[1], p[2]).applyMatrix4(m); return [v.x, v.y, v.z]; }, tn = (n) => { if (!nm) return n; v.set(n[0], n[1], n[2]).applyMatrix3(nm).normalize(); return [v.x, v.y, v.z]; };
    const g = {
      at(q) { m = q || null; nm = q ? new T.Matrix3().getNormalMatrix(q) : null; return g; }, color(h) { col = rgb(h); return g; }, empty: () => !P.length, count: () => P.length / 9,
      tri(a, b, c, na, nb, nc, k) { a = tp(a); b = tp(b); c = tp(c); na = tn(na); nb = tn(nb); nc = tn(nc); if (dot(cross(sub(b, a), sub(c, a)), na) < 0) { [b, c] = [c, b]; [nb, nc] = [nc, nb]; } k = k || col; P.push(...a, ...b, ...c); N.push(...na, ...nb, ...nc); C.push(...k, ...k, ...k); },
      quad(a, b, c, d, na, nb, nc, nd, k) { g.tri(a, b, c, na, nb, nc, k); g.tri(a, c, d, na, nc, nd, k); },
      mesh(mat) { const q = new T.BufferGeometry(); q.setAttribute('position', new T.Float32BufferAttribute(P.map((x) => x * U), 3)); q.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); q.setAttribute('color', new T.Float32BufferAttribute(C, 3)); return new T.Mesh(q, mat); },
    };
    return g;
  }
  // a closed outline [r, x] carried round the shaft; `poly(i)` may change on the way, `cap` closes both ends
  function sweep(g, poly, ths, cap, inner, cutCol) {
    const own = rgb(0xffffff); void own; let last = null;
    const shape = (p) => { let area = 0; const n = p.length; for (let i = 0; i < n; i++) { const a = p[i], b = p[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; } const s = area > 0 ? 1 : -1; const e = p.map((a, i) => { const b = p[(i + 1) % n], dr = b[0] - a[0], dx = b[1] - a[1], l = Math.hypot(dr, dx) || 1; return [dx / l * s, -dr / l * s]; }); return p.map((a, i) => { const h = e[i], q = e[(i + n - 1) % n], r = e[(i + 1) % n], av = (u, w) => (u[0] * w[0] + u[1] * w[1] > .72 ? [(u[0] + w[0]) / 2, (u[1] + w[1]) / 2] : u); return [av(h, q), av(h, r)]; }); };
    const P3 = (q, c, s) => [q[1], q[0] * c, q[0] * s], N3 = (q, c, s) => unit3([q[1], q[0] * c, q[0] * s]);
    ths.forEach((th, j) => {
      const p = poly(j / Math.max(1, ths.length - 1), th), c = Math.cos(th * D), s = Math.sin(th * D), nr = last && last.p === p ? last.nr : shape(p), now = { p, c, s, nr };
      if (last) for (let i = 0; i < p.length; i++) { const k = (i + 1) % p.length; g.quad(P3(last.p[i], last.c, last.s), P3(last.p[k], last.c, last.s), P3(p[k], c, s), P3(p[i], c, s), N3(last.nr[i][0], last.c, last.s), N3(last.nr[i][1], last.c, last.s), N3(nr[i][1], c, s), N3(nr[i][0], c, s), inner && inner(i)); }
      if (cap && (j === 0 || j === ths.length - 1)) { const nv = [0, -s, c].map((x) => x * (j ? 1 : -1) * Math.sign(ths[ths.length - 1] - ths[0])), pts = p.map((q) => new T.Vector2(q[0], q[1])); T.ShapeUtils.triangulateShape(pts, []).forEach((f) => g.tri(P3(p[f[0]], c, s), P3(p[f[1]], c, s), P3(p[f[2]], c, s), nv, nv, nv, cutCol)); }
      last = now;
    });
  }
  const steps = (a, b, d) => { const n = Math.max(1, Math.round(Math.abs(b - a) / d)); return Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n); };
  const prism = (g, poly, x0, x1) => { let A = 0; const n = poly.length; poly.forEach((a, i) => { const b = poly[(i + 1) % n]; A += a[0] * b[1] - b[0] * a[1]; }); const s = A > 0 ? 1 : -1; poly.forEach((a, i) => { const b = poly[(i + 1) % n], nn = unit3([0, (b[1] - a[1]) * s, -(b[0] - a[0]) * s]); g.quad([x0, ...a], [x0, ...b], [x1, ...b], [x1, ...a], nn, nn, nn, nn); }); T.ShapeUtils.triangulateShape(poly.map((q) => new T.Vector2(q[0], q[1])), []).forEach((f) => [[x0, -1], [x1, 1]].forEach(([x, e]) => g.tri([x, ...poly[f[0]]], [x, ...poly[f[1]]], [x, ...poly[f[2]]], [e, 0, 0], [e, 0, 0], [e, 0, 0]))); };
  const box = (g, cx, cy, cz, sx, sy, sz) => prism(g, [[cy - sy / 2, cz - sz / 2], [cy + sy / 2, cz - sz / 2], [cy + sy / 2, cz + sz / 2], [cy - sy / 2, cz + sz / 2]], cx - sx / 2, cx + sx / 2);
  const rod = (g, a, b, r, n) => { const d = unit3(sub(b, a)), u = unit3(Math.abs(d[1]) < .9 ? cross(d, [0, 1, 0]) : cross(d, [1, 0, 0])), w = cross(d, u); n = n || 10; const at = (o, i, q) => o.map((x, k) => x + q * (u[k] * Math.cos(i / n * TAU) + w[k] * Math.sin(i / n * TAU))), nn = (i) => u.map((x, k) => x * Math.cos(i / n * TAU) + w[k] * Math.sin(i / n * TAU)); for (let i = 0; i < n; i++) { g.quad(at(a, i, r), at(a, i + 1, r), at(b, i + 1, r), at(b, i, r), nn(i), nn(i + 1), nn(i + 1), nn(i)); [[a, -1], [b, 1]].forEach(([o, e]) => { const q = d.map((x) => x * e); g.tri(o, at(o, i, r), at(o, i + 1, r), q, q, q); }); } };
  const ringAt = (g, o, dir, r, w, h) => { const d = unit3(dir), u = unit3(Math.abs(d[1]) < .9 ? cross(d, [0, 1, 0]) : cross(d, [1, 0, 0])), v = cross(d, u), n = 18, P = (i, q, k) => o.map((x, j) => x + d[j] * k + q * (u[j] * Math.cos(i / n * TAU) + v[j] * Math.sin(i / n * TAU))), Nn = (i, e) => u.map((x, j) => e * (x * Math.cos(i / n * TAU) + v[j] * Math.sin(i / n * TAU))); for (let i = 0; i < n; i++) { g.quad(P(i, r + h, -w / 2), P(i + 1, r + h, -w / 2), P(i + 1, r + h, w / 2), P(i, r + h, w / 2), Nn(i, 1), Nn(i + 1, 1), Nn(i + 1, 1), Nn(i, 1)); [-1, 1].forEach((e) => { const q = d.map((x) => x * e); g.quad(P(i, r, e * w / 2), P(i + 1, r, e * w / 2), P(i + 1, r + h, e * w / 2), P(i, r + h, e * w / 2), q, q, q, q); }); } };

  /* half a pipe along a curve, open towards `open` (a way, or a function of the place 0..1): the wall has an outside, an inside and clean cut edges.
     at: places 0..1 along the curve, rr(u): inside radius, gap: half of the opening in degrees */
  function trough(g, cv, at, rr, wall, open, gap, n) {
    const L = cv.getLength(); let last = null;
    at.forEach((u, j) => {
      const q = cv.getPointAt(u), t = cv.getTangentAt(u), p = [q.x, q.y, q.z], d = [t.x, t.y, t.z], w = typeof open === 'function' ? open(u) : open, o = unit3(w.map((x, k) => x - d[k] * dot(w, d))), b = cross(d, o), r = rr(u), e = .004, sl = (rr(Math.min(1, u + e)) - rr(Math.max(0, u - e))) / ((Math.min(1, u + e) - Math.max(0, u - e)) * L), now = [];
      for (let i = 0; i <= n; i++) { const a = (gap + (360 - 2 * gap) * i / n) * D, m = o.map((x, k) => x * Math.cos(a) + b[k] * Math.sin(a)), nn = unit3(m.map((x, k) => x - d[k] * clamp(sl, -1.5, 1.5))); now.push({ a: p.map((x, k) => x + m[k] * (r + wall)), i: p.map((x, k) => x + m[k] * r), n: nn, m, s: o.map((x, k) => (i ? 1 : -1) * (-x * Math.sin(a) + b[k] * Math.cos(a))) }); }
      const rim = (z) => { const f = d.map((x) => x * z); for (let i = 0; i < n; i++) g.quad(now[i].a, now[i + 1].a, now[i + 1].i, now[i].i, f, f, f, f); }; if (!j) rim(-1); if (j === at.length - 1) rim(1);
      if (last) { const neg = (v) => v.map((x) => -x); for (let i = 0; i < n; i++) { const A = last[i], B = last[i + 1], C = now[i + 1], E = now[i]; g.quad(A.a, B.a, C.a, E.a, A.n, B.n, C.n, E.n); g.quad(A.i, B.i, C.i, E.i, neg(A.n), neg(B.n), neg(C.n), neg(E.n)); } [0, n].forEach((i) => { const s = now[i].s; g.quad(last[i].a, now[i].a, now[i].i, last[i].i, s, s, s, s); }); }
      last = now;
    });
  }
  // the honeycomb in the can, cut along its middle: many fine channels side by side. a, b: its two ends, o: the open side
  function comb(g, a, b, R, o, wallC, holeC, fine) {
    const d = unit3(sub(b, a)); o = unit3(o.map((x, k) => x - d[k] * dot(o, d))); const s = cross(d, o), P = (e, y, z) => e.map((x, k) => x + s[k] * y - o[k] * z), n = fine ? 13 : 7, w = 2 * R / n, A = rgb(wallC), H = rgb(holeC), nd = d.map((x) => -x);
    for (let i = 0; i < n; i++) { const y0 = -R + w * i, y1 = y0 + w * .26, y2 = y0 + w; [[y0, y1, A], [y1, y2, H]].forEach(([p, q, c]) => g.quad(P(a, p, 1), P(a, q, 1), P(b, q, 1), P(b, p, 1), o, o, o, o, c)); }
    [[a, nd], [b, d]].forEach(([e, nn]) => { for (let i = 0; i < n; i++) { const y = -R + w * (i + .5), h = Math.sqrt(Math.max(0, R * R - y * y)), m = Math.max(1, Math.round(h / w)); g.quad(P(e, y - w / 2, 1), P(e, y + w / 2, 1), P(e, y + w / 2, h), P(e, y - w / 2, h), nn, nn, nn, nn, A); const f = e.map((x, k) => x + nn[k] * .4); if (fine) for (let j = 0; j < m; j++) { const z = 1 + (h - 1) * (j + .5) / m, v = (h - 1) / m * .37, k = w * .37; g.quad(P(f, y - k, z - v), P(f, y + k, z - v), P(f, y + k, z + v), P(f, y - k, z + v), nn, nn, nn, nn, H); } } });
  }

  // ---------- gas and air: pipes of glass with light that moves along them
  /* q: place along the pipe, crank angle at which the valve opens (or a code below 0), strength, number of a flap; y: the cylinder, or minus the number of its channel.
     F holds the opening angles of all cylinders of each channel, eight at most; W: degrees of the crank for each mm of pipe, slower than real gas, so that the eye can follow one puff */
  const VERT = `attribute vec3 c;attribute vec4 q;attribute float y;varying vec3 vc,n,v;varying vec3 w;
uniform float t,a,P,E,W,sel,selF,selG,selH;uniform vec3 G;uniform vec4 F[16];
float puff(float h){return smoothstep(0.,16.,h)*(.3+.95*exp(-h/44.))*(1.-smoothstep(E-60.,E,h));}
void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);v=normalize(-p.xyz);vc=c;gl_Position=projectionMatrix*p;
float m=.5+.5*sin((q.x-t)*.0571);m*=m;float g=1.,b=.28+.62*m,on=1.;
if(sel>.5&&y!=0.)on=y>0.?step(abs(y-sel),.5):max(step(abs(-y-selG),.5),step(abs(-y-selH),.5));
if(q.y>=0.){
#ifdef IN
float h=mod(a-q.y,720.);b=(smoothstep(0.,50.,h)*(1.-smoothstep(E-60.,E,h)))*(.45+.75*m)+.05;b=mix(b,.3+.45*m,sel>.5?0.:P);
#else
float z=0.;if(y>0.)z=puff(mod(a-q.y-q.x*W,720.));else if(sel>.5)z=puff(mod(a-selF-q.x*W,720.));else{int j=int(-y-.5)*2;for(int i=0;i<4;i++){float f=F[j][i];if(f>=0.)z+=puff(mod(a-f-q.x*W,720.));f=F[j+1][i];if(f>=0.)z+=puff(mod(a-f-q.x*W,720.));}}
b=min(1.25,z)+.03;b=mix(b,.42+.42*m,sel>.5?0.:P);
#endif
}
if(q.w>.5)g=q.w<1.5?G.x:q.w<2.5?G.y:G.z;
w=vec3(b,g*mix(.05,1.,on)*q.z,q.z*mix(.35,1.,on));}`;
  const FRAG = `uniform float K,B;varying vec3 vc,n,v;varying vec3 w;
void main(){float f=abs(dot(normalize(n),normalize(v)));float core=pow(f,1.2)*w.y,rim=pow(1.-f,3.);vec3 gas=vc*(.16+1.02*w.x)*B;float k=K*min(1.,w.z*1.6);
gl_FragColor=vec4((gas*core*.95+vec3(.6,.7,.78)*rim*.34*w.z)*K,clamp((core*(.05+.72*w.x)+rim*.24*w.z)*k,0.,1.));}`;
  const PACE = 0.4;
  const curve = (pts) => new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(p[0], p[1], p[2])), false, 'centripetal'), lengthOf = (pts) => curve(pts).getLength();
  function Flow(rad, fine) {
    const P = [], N = [], C = [], Q = [], Y = [], I = [];
    return {
      count: () => I.length / 3,
      /* pts in mm; r: radius or a list of radii; o.c colours along the way, o.f: crank angle at which a puff starts (-1 even light, 0 for a channel), o.gate: 1 to 3 behind a flap, o.k strength along the way,
         o.s where the pipe starts on the way of the puff, o.S how long it counts, o.id cylinder or channel, o.flat: [half width, half height, 1 when the tube runs along x] of a flat tube along z or x */
      tube(pts, r, o) {
        o = o || {}; const cv = curve(pts), L = cv.getLength(), S = o.S || L, sg = Math.max(3, Math.round((o.seg || L / 13) * fine)), fr = o.flat ? null : cv.computeFrenetFrames(sg, false), rd = o.rad || rad, base = P.length / 3, c = (o.c || [0xffffff]).map(rgb), k = o.k || [1], s0 = o.s || 0, R = Array.isArray(r) ? r : [r, r];
        const along = (A, u, f) => { if (A.length === 1) return A[0]; const x = u * (A.length - 1), i = Math.min(A.length - 2, Math.floor(x)); return f(A[i], A[i + 1], x - i); };
        for (let j = 0; j <= sg; j++) { const u = j / sg, p = cv.getPointAt(u), rr = along(R, u, mix), cc = along(c, u, (a, b, z) => a.map((x, i) => mix(x, b[i], z))), kk = along(k, u, mix); for (let i = 0; i <= rd; i++) { const a = i / rd * TAU, ca = Math.cos(a), sa = Math.sin(a); let x, y, z, X, Yy, Z; if (o.flat) { const [h, l, ax] = o.flat; X = ax ? 0 : ca * h; Z = ax ? ca * h : 0; Yy = sa * l; [x, y, z] = [ax ? 0 : ca, sa, ax ? ca : 0]; } else { const A = fr.normals[j], E = fr.binormals[j]; x = A.x * ca + E.x * sa; y = A.y * ca + E.y * sa; z = A.z * ca + E.z * sa; X = x * rr; Yy = y * rr; Z = z * rr; } P.push((p.x + X) * U, (p.y + Yy) * U, (p.z + Z) * U); N.push(x, y, z); C.push(...cc); Q.push(s0 + u * S, o.f == null ? -1 : o.f, kk, o.gate || 0); Y.push(o.id || 0); } }
        for (let j = 0; j < sg; j++) for (let i = 0; i < rd; i++) { const a = base + j * (rd + 1) + i, b = a + rd + 1; I.push(a, b, a + 1, b, b + 1, a + 1); }
        return s0 + S;
      },
      mesh(mat) { const q = new T.BufferGeometry(), set = (n, A, k) => q.setAttribute(n, new T.Float32BufferAttribute(A, k)); set('position', P, 3); set('normal', N, 3); set('c', C, 3); set('q', Q, 4); set('y', Y, 1); q.setIndex(I); const m = new T.Mesh(q, mat); m.renderOrder = 7; m.frustumCulled = false; return m; },
    };
  }
  const flowMat = (inside) => new T.ShaderMaterial({ transparent: true, depthWrite: false, premultipliedAlpha: true, side: T.DoubleSide, toneMapped: false, defines: inside ? { IN: 1 } : {}, vertexShader: VERT, fragmentShader: FRAG, uniforms: { t: { value: 0 }, a: { value: 0 }, K: { value: 0 }, P: { value: 0 }, B: { value: 1 }, E: { value: 250 }, W: { value: PACE }, sel: { value: 0 }, selF: { value: 0 }, selG: { value: 0 }, selH: { value: 0 }, F: { value: Array.from({ length: 16 }, () => new T.Vector4(-1, -1, -1, -1)) }, G: { value: new T.Vector3(0, 0, 0) } } });
  // a name plate beside a turbo; it keeps its size on the screen however far away the camera stands
  const plate = (txt) => { const c = document.createElement('canvas'), x = c.getContext('2d'), F = '600 42px Archivo, sans-serif'; x.font = F; const w = Math.ceil(x.measureText(txt).width) + 56; c.width = w; c.height = 76; x.font = F; x.fillStyle = 'rgba(8,11,13,.86)'; x.beginPath(); x.arc(38, 38, 35, Math.PI / 2, Math.PI * 1.5); x.arc(w - 38, 38, 35, -Math.PI / 2, Math.PI / 2); x.closePath(); x.fill(); x.lineWidth = 4; x.strokeStyle = '#fff'; x.stroke(); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, w / 2, 41); const s = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(c), transparent: true, depthTest: false, depthWrite: false, opacity: 0, toneMapped: false, sizeAttenuation: false })), h = .0175; s.scale.set(h * w / 76, h, 1); s.renderOrder = 21; return s; };
  // a cylinder number on a small disc
  const label = (txt, size) => { const c = document.createElement('canvas'); c.width = c.height = 96; const x = c.getContext('2d'); x.fillStyle = 'rgba(8,11,13,.86)'; x.beginPath(); x.arc(48, 48, 44, 0, TAU); x.fill(); x.lineWidth = 5; x.strokeStyle = '#fff'; x.stroke(); x.fillStyle = '#fff'; x.font = '600 50px Archivo, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, 48, 52); const s = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(c), transparent: true, depthTest: false, depthWrite: false, opacity: 0, toneMapped: false })); s.scale.setScalar(size * U); s.renderOrder = 20; return s; };

  // ---------- one wheel: R radius, h0/s0 hub and tip radius at the eye, xe/xb eye and back along the shaft, b width at the rim
  function wheel(g, w, fine, col) {
    const sg = Math.sign(w.xe - w.xb), nT = Math.max(4, Math.round(9 * fine)), P = (t, h, ph) => { const c = Math.cos(t * Math.PI / 2), s = Math.sin(t * Math.PI / 2), r = mix(w.R - (w.R - w.h0) * c, w.R - (w.R - w.s0) * c, h), x = mix(w.xe + (w.xb - w.xe) * s, w.xe + (w.xb + sg * w.b - w.xe) * s, h), a = ph + w.eye * (1 - t) * (1 - t) + w.back * t * t; return [x, r * Math.cos(a), r * Math.sin(a)]; };
    g.color(col); const nB = w.n + (w.split || 0);
    for (let i = 0; i < nB; i++) {
      const ph = i / nB * TAU, t0 = w.split && i % 2 ? .4 : 0; for (let j = 0; j < nT; j++) for (let k = 0; k < 2; k++) { const u = (a) => t0 + (1 - t0) * a / nT, n = (t, h) => { const e = .02; return unit3(cross(sub(P(Math.min(1, t + e), h, ph), P(Math.max(0, t - e), h, ph)), sub(P(t, 1, ph), P(t, 0, ph)))); }, a = [u(j), k / 2], b = [u(j + 1), k / 2], c = [u(j + 1), (k + 1) / 2], d = [u(j), (k + 1) / 2]; const na = n(...a), nb = n(...b), nc = n(...c), nd = n(...d); if (fine < .9) { g.quad(P(...a, ph), P(...b, ph), P(...c, ph), P(...d, ph), na, nb, nc, nd); continue; } [1, -1].forEach((e) => { const o = (q, m) => { const p = P(...q, ph); return p.map((x, z) => x + m[z] * e * .55); }, f = (m) => m.map((x) => x * e); g.quad(o(a, na), o(b, nb), o(c, nc), o(d, nd), f(na), f(nb), f(nc), f(nd)); }); }
    }
    const hub = [[.01, w.xe + sg * 3]]; for (let i = 0; i <= 10; i++) { const p = P(i / 10, 0, 0); hub.push([Math.hypot(p[1], p[2]), p[0]]); } hub.push([w.R, w.xb - sg * 1.3], [w.R * .5, w.xb - sg * 2.4], [6, w.xb - sg * 3.4], [.01, w.xb - sg * 3.4]); sweep(g, () => hub, steps(0, 360, fine < .6 ? 24 : 12), false);
  }

  // ---------- colours follow the heat: blue is cool, orange is hot, the exhaust is the hottest
  const mixHex = (a, b, k) => { const A = rgb(a), E = rgb(b); return A.reduce((h, x, i) => h * 256 + Math.round(mix(x, E[i], k) * 255), 0); };
  const C_COOL = 0x3f92ff, C_HOT = 0xffa257, C_EX = 0xff7626, C_EX2 = 0xff5212, C_MID = [C_HOT, 0xf3b896, 0xb9b2dc, 0x6fa8ff, C_COOL], W_COLD = 0x19c9dc, W_WARM = 0xe0a184;
  // ---------- one turbocharger
  const HOT = { out: 0x857a73, in: 0xc65a2c, cut: 0xcfae98 }, COLD = { out: 0xc7cdd1, in: 0x5f97d8, cut: 0xf2f5f7 };
  function charger(B, o) {
    const s = o.s, vnt = o.vanes, m = new T.Matrix4().makeTranslation(o.x, o.y, o.z).multiply(new T.Matrix4().makeScale(s, s, s * o.dir)); const { hot, cold, ex, air, fine } = B, dth = fine > .9 ? 7 : fine > .6 ? 11 : 18, rs = fine > .9 ? 11 : fine > .6 ? 8 : 6;
    const w = (x, r, th) => { const v = new T.Vector3(x, r * Math.cos(th * D), r * Math.sin(th * D)).applyMatrix4(m); return [v.x, v.y, v.z]; }, wd = (x, r, th) => { const v = new T.Vector3(x, r * Math.cos(th * D), r * Math.sin(th * D)).transformDirection(m); return [v.x, v.y, v.z]; };
    const [c0, c1] = o.cut, full = steps(c1, c0 + 360, dth), open = steps(0, 360, dth);
    // the stretches of a scroll that starts at angle a and runs `span` degrees backwards, without the cut
    const runs = (a, span) => { const out = []; let u0 = 0; const cuts = []; for (let k = -2; k <= 2; k++) { const u1 = (a - (c1 + 360 * k)) / span, u2 = (a - (c0 + 360 * k)) / span; if (u2 > 0 && u1 < 1) cuts.push([Math.max(0, u1), Math.min(1, u2)]); } cuts.sort((p, q) => p[0] - q[0]).forEach(([p, q]) => { if (p > u0 + .01) out.push([u0, p]); u0 = q; }); if (u0 < .99) out.push([u0, 1]); return out; };
    const scroll = (g, C, S) => { runs(S.a, S.span).forEach(([u0, u1]) => { const ths = steps(S.a - S.span * u0, S.a - S.span * u1, dth), n = rs; g.color(C.out); const I = rgb(C.in), O = rgb(C.out), K = rgb(C.cut); sweep(g, (_, th) => { const u = (S.a - th) / S.span, r = mix(S.r1, S.r0, u), Rc = S.R0 + r, p = []; for (let i = 0; i <= n; i++) { const q = (38 + (360 - 76) * i / n) * D; p.push([Rc - Math.cos(q) * (r + S.w), S.x + Math.sin(q) * (r + S.w)]); } for (let i = n; i >= 0; i--) { const q = (38 + (360 - 76) * i / n) * D; p.push([Rc - Math.cos(q) * r, S.x + Math.sin(q) * r]); } return p; }, ths, true, (i) => (i < n ? O : i > n && i < 2 * n + 1 ? I : K), K); }); };
    const round = (g, C, poly, inner) => { const O = rgb(C.out), I = rgb(C.in); g.color(C.out); sweep(g, () => poly, full, true, (i) => (inner && inner(i) ? I : O), rgb(C.cut)); };
    // --- the cold side
    cold.at(m); const Rc = 27, Rd = 41, CI = o.airOut, cs = { a: CI, span: 350, x: -24, R0: Rd - 1, r1: 14, r0: 5, w: 3 };
    scroll(cold, COLD, cs); round(cold, COLD, [[Rd + 2, -27], [28.4, -27], [24, -30], [21, -37], [20.4, -46], [21, -54], [24, -62], [28, -62], [28, -57], [25, -53], [26, -46], [32, -36], [Rd + 2, -31]], (i) => i > 0 && i < 6); round(cold, COLD, [[10, -19], [Rd + 3, -19], [Rd + 3, -15], [25, -14], [10, -14]]);
    // --- the middle: bearings, oil and water
    round(cold, { out: 0x7d8488, in: 0x7d8488, cut: 0xb9c0c4 }, [[9.4, -14], [25, -14], [25, -9], [18, -6], [16.5, 1], [18, 8], [25, 12], [25, 17], [9.4, 17]]);
    cold.color(0xc99a4a); [[-11, -3], [5, 13]].forEach(([a, b]) => { sweep(cold, () => [[4.9, a], [8.8, a], [8.8, b], [4.9, b]], full, true, null, rgb(0xe2b765)); });
    if (fine > .6) { cold.color(0x9aa1a5); rod(cold, [1, 15, 0], [1, 34, 0], 6, 12); rod(cold, [1, -15, 0], [1, -38, 0], 8, 12); }
    // --- the hot side
    hot.at(m); const R0 = vnt ? 41 : 29.5, two = o.scrolls === 2, a1 = two ? 11.5 : 15, GI = o.gasIn, sc = []; (two ? [-1, 1] : [0]).forEach((q) => { const S = { a: GI, span: 350, x: 24.5 + (two ? q * 11 + 3 : 0), R0: R0 - (two ? 2 : 0), r1: a1, r0: two ? 5 : 6, w: 3.4 }; sc.push(S); scroll(hot, HOT, S); });
    round(hot, HOT, [[R0 + 3, 29], [26.5, 29], [23, 34], [21.4, 44], [21.4, 52], [vnt ? 24 : 38, vnt ? 60 : 53], [vnt ? 31 : 38, 92], [vnt ? 41 : 44, 92], [vnt ? 41 : 44, 87], [vnt ? 34 : 41, 84], [vnt ? 28 : 41, vnt ? 56 : 50], [27, 47], [30, 40], [R0 + 3, 34]], (i) => i > 0 && i < 6); round(hot, HOT, [[10, 18.2], [R0 + 3, 18.2], [R0 + 3, 15], [24, 14.5], [10, 14.5]]);
    // --- moving things sit in a group of their own
    const G = new T.Group(); G.matrixAutoUpdate = false; G.matrix.copy(m); G.matrix.elements[12] *= U; G.matrix.elements[13] *= U; G.matrix.elements[14] *= U; B.group.add(G); const u = { G, o, m, w, wd, s, spin: 0, ang: Math.random() * 6, open: -1 };
    const key = 'r' + (two ? 1 : 1), rg = B.shared[key] || (B.shared[key] = (() => { const g = Geo(); wheel(g, { R: Rc, h0: 6.2, s0: 19.6, xe: -46, xb: -21, b: 4.2, n: 6, split: 6, eye: -.95, back: .5 }, fine, 0xe9edef); wheel(g, { R: 25, h0: 6.6, s0: 20.6, xe: 45, xb: 20, b: 7.6, n: 11, eye: .95, back: 0 }, fine, 0x9a7763); g.color(0xd6dadd); sweep(g, () => [[.01, -19], [4.5, -19], [4.5, 19], [.01, 19]], open, false); g.color(0x7b8286); sweep(g, () => [[.01, -54], [4.4, -54], [5.2, -52.6], [5.2, -48], [.01, -48]], steps(0, 360, 60), false); return g; })());
    u.rotor = rg.mesh(B.m.rotor); G.add(u.rotor); B.own(u.rotor);
    const wt = o.gate; const gy = (r, th) => [r * Math.cos(th * D), r * Math.sin(th * D)];
    const can = (x0, x1, y, z) => { const mm = m.clone().multiply(new T.Matrix4().makeTranslation(0, y, z)); cold.at(mm); if (o.drive === 'electric') { cold.color(0x34383b); sweep(cold, () => [[.01, x0], [13, x0], [15, x0 + 3], [15, x1], [.01, x1]], open, false); box(cold, x1 + 6, 4, 0, 16, 40, 32); cold.color(0x9aa1a5); box(cold, x1 + 15, 4, 0, 3, 44, 36); } else { cold.color(0xb8a879); sweep(cold, () => [[.01, x0], [15, x0], [20, x0 + 6], [22, x0 + 11], [22, x0 + 13], [20, x0 + 14], [18, x1], [.01, x1]], open, false); cold.color(0x5a6064); rod(cold, [x0 - 12, 0, 0], [x0, 0, 0], 3.4, 8); } cold.at(m); cold.color(0x9aa1a5); };
    if (wt != null) {
      const [py, pz] = gy(41, wt), [ly, lz] = gy(64, wt), [cy, cz] = gy(80, wt), [hy, hz] = gy(29.5, wt), t = [0, -Math.sin(wt * D), Math.cos(wt * D)];
      hot.color(0x3a2d27); { const q = [0, hy, hz], n = 14; for (let i = 0; i < n; i++) { const e = (k) => [53.2, q[1] + 6.6 * Math.cos(k / n * TAU), q[2] + 6.6 * Math.sin(k / n * TAU)]; hot.tri([53.2, q[1], q[2]], e(i), e(i + 1), [1, 0, 0], [1, 0, 0], [1, 0, 0]); } }
      const g = Geo().color(0xd9cfc6); const pv = [57, py, pz]; { const r = 9.4, n = 18, e = (x, k, q) => [x - pv[0], hy - py + q * Math.cos(k / n * TAU), hz - pz + q * Math.sin(k / n * TAU)]; for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU, na = [0, Math.cos(a), Math.sin(a)], nb = [0, Math.cos(b), Math.sin(b)]; g.quad(e(53.8, i, r), e(53.8, i + 1, r), e(57, i + 1, r), e(57, i, r), na, nb, nb, na); [[53.8, -1], [57, 1]].forEach(([x, q]) => g.tri(e(x, 0, 0), e(x, i, r), e(x, i + 1, r), [q, 0, 0], [q, 0, 0], [q, 0, 0])); } } g.color(0x9b9189); rod(g, [0, 0, 0], [0, hy - py, hz - pz], 2.6, 8); rod(g, t.map((x) => x * -9), t.map((x) => x * 9), 3.4, 10); rod(g, [0, 0, 0], [-3, ly - py, lz - pz], 2.8, 8);
      u.flap = new T.Group(); u.flap.position.set(pv[0] * U, pv[1] * U, pv[2] * U); u.flap.add(B.own(g.mesh(B.m.move))); G.add(u.flap); u.axis = new T.Vector3(...t);
      const r = Geo().color(0xd9dee1); rod(r, [54, ly, lz], [-20, cy, cz], 2.2, 8); u.rod = B.own(r.mesh(B.m.move)); G.add(u.rod); can(-52, -28, cy, cz); cold.color(0x8d9498); rod(cold, gy(52, wt).reduce((a, q) => [...a, q], [-38]), [-38, cy, cz], 4, 8);
    }
    if (vnt) {
      const N = 11, g = Geo().color(0xd8c3b2); prism(g, [[0, -8.4], [1.5, -3], [1.5, 2], [0, 8], [-1.1, 2], [-1.1, -3]], 20.4, 27.6); rod(g, [15, 0, 0], [30, 0, 0], 1.7, 8); const im = new T.InstancedMesh(g.mesh(B.m.move).geometry, B.m.move, N); u.vanes = B.own(im); im.frustumCulled = false; G.add(im);
      hot.color(0xa99c92); sweep(hot, () => [[37.6, 17.2], [40.4, 17.2], [40.4, 19.6], [37.6, 19.6]], full, true);
      const th = 150, [ly, lz] = gy(56, th), [ry, rz] = gy(39, th), [cy, cz] = gy(80, th), r = Geo().color(0xd9dee1); rod(r, [16, ry, rz], [14, ly, lz], 3, 8); rod(r, [14, ly, lz], [-20, cy, cz], 2.2, 8); u.rod = B.own(r.mesh(B.m.move)); G.add(u.rod); can(-52, -28, cy, cz);
    }
    // --- light in the scrolls
    const inScroll = (S, F, r, q) => runs(S.a, S.span).forEach(([u0, u1]) => { const pts = steps(S.a - S.span * u0, S.a - S.span * u1, 24).map((th) => { const k = (S.a - th) / S.span; return w(S.x, S.R0 + mix(S.r1, S.r0, k), th); }); if (pts.length < 3) return; F.tube(pts, [mix(S.r1, S.r0, u0) * r * s, mix(S.r1, S.r0, u1) * r * s], q(u0, u1)); });
    const warm = (q) => mixHex(C_HOT, C_COOL, soft(.35, 1, q)); u.fill = (i, s0, f) => { const S = sc[i], way = (q) => q * S.span * D * (S.R0 + 8) * s; inScroll(S, ex, .8, (a, b) => Object.assign({ c: [C_EX, C_EX2], k: [.95], f: -1 }, f, { s: s0 + way(a), S: way(b) - way(a) })); }; inScroll(cs, air, .8, (a, b) => ({ c: [warm(a), warm((a + b) / 2), warm(b)], k: [mix(.8, .45, a), mix(.8, .45, b)] }));
    // the way past the wheel, behind the flap
    u.pass = (s0, f) => { if (o.gate == null) return; const g = o.gate; ex.tube([w(25, R0 + 12, g), w(38, R0 + 9, g), w(48, 32, g), w(60, 28, g), w(78, 20, g), w(96, 6, g)], [6 * s, 7.5 * s, 11 * s, 15 * s], Object.assign({ c: [0xffa040, 0xff9234, 0xff6a1e], k: [1.4, 1.5, .9], rad: 9, gate: 1 }, f, { s: s0 })); };
    air.tube([w(-100, 0, 0), w(-70, 0, 0), w(-50, 0, 0)], [22 * s, 19 * s], { c: [C_COOL], k: [.8, .55] }); ex.tube([w(54, 0, 0), w(75, 0, 0), w(94, 0, 0)], [22 * s, (vnt ? 28 : 34) * s], { c: [0xb14a24, 0x8a3a22], k: [.35, .6] });
    if (B.oil) { B.oil.tube([w(1, 44, 0), w(1, 24, 0), w(1, 10, 0)], 3.4 * s, { c: [0xffb43c], rad: 6 }); B.oil.tube([w(1, 10, 180), w(1, 28, 180), w(1, 50, 180)], [4 * s, 5.4 * s], { c: [0xffa02c], rad: 6 }); B.oil.tube([w(-9, 7, 0), w(1, 9.5, 0), w(11, 7, 0)], 2 * s, { c: [0xffb43c], rad: 6 }); if (o.water) { const a = steps(c1 + 4, c0 + 356, 30).map((th) => w(3, 13, th)); B.oil.tube(a, 3 * s, { c: [0x2fa8ff], rad: 6 }); } }
    u.in = { gas: sc.map((S) => ({ p: w(S.x, S.R0 + S.r1, S.a), d: wd(0, 1, S.a + 90), r: S.r1 * s })), air: { p: w(-100, 0, 0), r: 22 * s } }; u.out = { air: { p: w(cs.x, cs.R0 + cs.r1, cs.a), d: wd(0, 1, cs.a - 90), r: cs.r1 * s }, gas: { p: w(94, 0, 0), r: (vnt ? 28 : 34) * s } }; hot.at(null); cold.at(null);
    return u;
  }

  // 1, 2 and 3 become "1 to 3"; 1, 4, 6 and 7 stay as they are
  const span = (l) => (l.length > 2 && l.every((x, i) => !i || x === l[i - 1] + 1) ? l[0] + ' to ' + l[l.length - 1] : l.length < 2 ? String(l[0]) : l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1]);
  // ---------- the whole set on one engine
  function attach(X) {
    const { M, root, mat, parts, spec, light } = X, cfg = spec.turbo, sets = cfg.sets || [cfg], fineQ = light ? .5 : X.big ? 1 : .72; let cur = null, idx = sets[X.set] ? X.set : 0, zoom = -1, shown = true, part = '', time = 0, crank = 0, load = 0;
    const U3 = (o) => Object.assign({ vertexColors: true, color: 0xffffff, side: T.DoubleSide }, o), mats = { hot: mat('turbo', 'hot', U3({ metalness: .75, roughness: .5, emissive: 0xff4a12, emissiveIntensity: 0 })), cold: mat('turbo', 'cold', U3({ metalness: .9, roughness: .36 })), move: mat('turbo', 'move', U3({ metalness: .9, roughness: .3 })), core: mat('cooler', 'core', U3({ metalness: .6, roughness: .62, opacity: .3, color: light ? 0x6c777d : 0xffffff })) }, wheelMat = (i) => (mats['rotor' + i] = mat('turbo', 'rotor' + i, U3({ metalness: .95, roughness: .26, emissive: 0xff6a22, emissiveIntensity: 0 })));
    const exM = flowMat(), airM = flowMat(), inM = flowMat(true), oilM = flowMat(), watM = flowMat(), flows = [exM, airM, inM, oilM, watM], cams = {}, cam = { t: [0, 0, 0], az: -142, el: 12, w: 460, h: 330 };
    const st = { boost: 0, r: 0, wg: 0, vane: 0, spin: [], now: 0, ch: 0, unit: 0, sel: 0, merged: 0 };
    const half = Math.max(1, Math.round(M.n / 2)), y34 = M.deck + 34, tw = M.tw || M.bore * .5 + 40, bh = M.bore / 2 + 17, hw = M.cw + 16;
    const turn = (b, y, z) => { const c = Math.cos(b * D), s = Math.sin(b * D); return [y * c - z * s, y * s + z * c]; };
    // from the valve seat out through the wall of the head
    const port = (c, exhaust, out) => { const e = (exhaust ? -1 : 1) * M.sideIn(c.bank), P = (y, z) => [c.x, ...turn(c.b, y, z * e)]; return [P(M.deck + 10, M.zv), P(M.deck + 30, bh - 6), P(y34 + 2, tw + (out == null ? 12 : out))]; };
    const cylOf = (n) => M.cyl.find((c) => c.c === n), wrap = (a) => ((a % 720) + 720) % 720, opens = (c) => wrap(c.a + M.ec - M.edur / 2), draws = (c) => wrap(c.a + M.ic - M.idur / 2);
    exM.uniforms.E.value = M.edur; inM.uniforms.E.value = M.idur;

    function build(i) {
      const S = Object.assign({}, cfg, sets[i]), q8 = light ? .5 : 1, B = { fine: fineQ, group: new T.Group(), shared: {}, m: Object.assign({}, mats), hot: Geo(), cold: Geo(), core: Geo(), ex: Flow(light ? 7 : 11, q8), air: Flow(light ? 7 : 11, q8), inn: Flow(light ? 6 : 10, light ? .45 : .9), oil: light ? null : Flow(6, 1), wat: light ? null : Flow(8, 1), own: (m) => { m.userData.part = 'turbo'; (parts.turbo = parts.turbo || []).push(m); return m; } };
      const IN = S.cooler === 'none' ? C_HOT : C_COOL, us = [], valves = [], tags = [], lists = [], chans = [], reach = {}; const { ex, air, inn, cold, core, wat } = B, F = exM.uniforms.F.value; F.forEach((v) => v.set(-1, -1, -1, -1));
      const add = (o) => { B.m.rotor = wheelMat(us.length); const u = charger(B, Object.assign({ s: 1, dir: 1, cut: [18, 138], gasIn: 270, airOut: 270, scrolls: 1, drive: S.drive, gate: S.vanes ? null : 158, vanes: S.vanes, water: S.water }, o)); u.glow = B.m.rotor; u.push = 0; us.push(u); return u; };
      const group = (list) => { const k = lists.findIndex((l) => l.join() === list.join()); if (k >= 0) return k + 1; lists.push(list); list.slice(0, 8).forEach((n, j) => { F[(lists.length - 1) * 2 + (j >> 2)].setComponent(j % 4, opens(cylOf(n))); }); return lists.length; };
      /* one pipe for each cylinder of a list, all of the same length for the puff, joined at J. Then on into scroll k of turbo u. */
      const join = (list, J, u, k, via, way) => {
        const W = list.map((n) => { const c = cylOf(n), p = port(c, true, way ? 4 : null), dx = J[0] - c.x, d = Math.sign(dx), P = p.slice(); if (way) P.push(way(c, p)); else if (Math.abs(dx) > 40) { const r = list.filter((m) => { const e = J[0] - cylOf(m).x; return e * d > 40 && Math.abs(e) < Math.abs(dx) - 1; }).length, o = Math.sign(p[2][2] - p[1][2]), y = p[2][1] - 6 - 19 * r, z = J[2] + o * (8 + 17 * r); P.push([c.x + d * 20, y, z], [J[0] - d * 30, mix(y, J[1], .45), mix(z, J[2], .35)]); } P.push(J); return { c, p, P }; }), L = Math.max(...W.map((w) => lengthOf(w.P))) * 1.04;
        W.forEach(({ c, p, P }) => { ex.tube(P, way ? [13, 14, 14] : [14, 15.5, 15], { c: [C_EX], f: opens(c), k: [.55, 1], S: L, id: c.c }); if (light) return; const q = unit3(sub(p[2], p[1])); cold.color(0x54595c); ringAt(cold, p[2].map((x, j) => x - q[j] * 9), q, 15.5, 5, 3.4); tags.push({ c, at: p[2].map((x, j) => x + q[j] * 15 + (j === 1 ? 15 : 0)) }); });
        const id = group(list); if (!u) return { s: L, id }; const g = u.in.gas[k], P = [J, ...(via || []), g.p.map((x, j) => x - g.d[j] * 34), g.p], s = ex.tube(P, [15, g.r], { c: [C_EX], s: L, f: 0, id: -id }); u.fill(k, s, { f: 0, id: -id }); list.forEach((n) => { reach[n] = { s: s + 40, unit: us.indexOf(u), ch: id, all: id }; }); chans.push({ id, list, unit: us.indexOf(u), k: k + 1 }); return { s, id };
      };
      // both channels of one turbo share the way past its wheel
      const past = (u, all) => { const id = group(all), s = Math.max(...all.map((n) => reach[n].s)); all.forEach((n) => { reach[n].all = id; }); u.pass(s - 20, { f: 0, id: -id }); };
      // the box of the air filter: a frame, pleated paper, and the air of outside that goes in
      const filter = ([x, y, z]) => { cold.color(0x3a4247); const v = M.v ? .74 : 1, h = 36 * v, w = 46 * v, a = x - 92, b = x + 4; [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([p, q]) => { rod(cold, [a, y + p * h, z + q * w], [b, y + p * h, z + q * w], 2.4, 6); }); [a, b].forEach((k) => { [1, -1].forEach((p) => { rod(cold, [k, y + p * h, z - w], [k, y + p * h, z + w], 2.4, 6); rod(cold, [k, y - h, z + p * w], [k, y + h, z + p * w], 2.4, 6); }); }); cold.color(0xe9d9ae); const n = 18, zs = (k) => z - w + 4 + (2 * w - 8) * k / n, xs = (k) => (k % 2 ? x - 34 : x - 66); for (let k = 0; k < n; k++) { const nn = unit3([zs(k + 1) - zs(k), 0, xs(k) - xs(k + 1)]); cold.quad([xs(k), y - h + 3, zs(k)], [xs(k + 1), y - h + 3, zs(k + 1)], [xs(k + 1), y + h - 3, zs(k + 1)], [xs(k), y + h - 3, zs(k)], nn, nn, nn, nn); } [-22 * v, 0, 22 * v].forEach((p) => [-28 * v, 0, 28 * v].forEach((q) => { air.tube([[x - 168, y + p, z + q], [x - 110, y + p, z + q], [x - 62, y + p, z + q]], 5, { c: [C_COOL], k: [0, .7, .6], rad: 6, seg: 8 }); air.tube([[x - 40, y + p, z + q], [x - 16, y + p * .7, z + q * .6], [x + 6, y + p * .3, z + q * .25]], [5, 7], { c: [C_COOL], k: [.5, .7], rad: 6, seg: 6 }); })); };
      const freshIn = (u, from, shared) => { if (!light && !shared) filter(from[0]); const p = light ? from.slice(-1) : from; air.tube([...p, u.in.air.p], [18 * u.s, u.in.air.r], { c: [C_COOL], k: [light ? 0 : .75, .8] }); };
      /* a cooler, cut open: flat tubes carry `flow` from one end tank to the other, `across` blows or runs through the gaps between them.
         at: middle and size, ax: the way of the tubes ('x' or 'z'), dir: +1 or -1 along it */
      const stack = (at, dir, flow, c, gap, n) => {
        const X1 = at.ax === 'x', L = X1 ? at.sx : at.sz, dp = X1 ? at.sz : at.sx, H = at.sy, tank = Math.min(28, L * .16), P = (l, y, d) => (X1 ? [at.x + l, at.y + y, at.z + d] : [at.x + d, at.y + y, at.z + l]), bx = (l, y, d, sl, sy, sd) => { const p = P(l, y, d); box(core, p[0], p[1], p[2], X1 ? sl : sd, sy, X1 ? sd : sl); }, e = L / 2 - tank, pitch = H / n, th = pitch * .48, hg = pitch - th;
        core.color(0x59636a); [-1, 1].forEach((q) => { if (gap === 'air' || q < 0) bx(0, q * (H / 2 + 1.5), 0, L, 3, dp); else [-1, 1].forEach((w) => bx(0, H / 2 + 1.5, w * (dp / 2 - 2), L, 3, 4)); bx(q * (L / 2 - 1.5), 0, 0, 3, H, dp); });
        const ys = Array.from({ length: n }, (_, k) => -H / 2 + pitch * (k + .5)); core.color(0x4d585f); ys.forEach((y) => [-1, 1].forEach((q) => bx(0, y + q * th / 2, 0, 2 * e, 1.5, dp)));
        for (let k = 0; k <= n; k++) { const y = -H / 2 + pitch * k, a = k ? hg : hg / 2, yy = k ? (k === n ? y - hg / 4 : y) : y + hg / 4, hh = k && k < n ? a : hg / 2; core.color(0x4a5359); [-1, 1].forEach((q) => bx(q * e, yy, 0, 2, hh, dp)); if (gap !== 'air') continue; core.color(0x7c878e); const m = Math.round(2 * e / 9), z = (j) => -e + 2 * e * j / m, up = (j) => yy + (j % 2 ? .5 : -.5) * (hh - 1); for (let j = 0; j < m; j++) { const a0 = [z(j), up(j)], b0 = [z(j + 1), up(j + 1)], nn = unit3(X1 ? [-(b0[1] - a0[1]), b0[0] - a0[0], 0] : [0, b0[0] - a0[0], -(b0[1] - a0[1])]); core.quad(P(a0[0], a0[1], -dp / 2), P(b0[0], b0[1], -dp / 2), P(b0[0], b0[1], dp / 2), P(a0[0], a0[1], dp / 2), nn, nn, nn, nn); } }
        ys.forEach((y) => flow.tube([P(-e * dir, y, 0), P(-e * .3 * dir, y, 0), P(e * .3 * dir, y, 0), P(e * dir, y, 0)], 1, { flat: [dp / 2 * 1.03, th / 2 * .86, X1 ? 1 : 0], c, k: [1.45], seg: 14, rad: 12 }));
        const tk = L / 2 - tank / 2; [[-1, c[0]], [1, c[c.length - 1]]].forEach(([q, cc]) => flow.tube([P(q * dir * tk, H / 2 - 3, 0), P(q * dir * tk, 0, 0), P(q * dir * tk, -H / 2 + 3, 0)], Math.min(tank * .46, dp * .46), { c: [cc], k: [.75], rad: 10 }));
        return { P, e, tk, H, dp, pitch, n, hot: P(-dir * tk, 0, 0), cool: P(dir * tk, 0, 0) };
      };
      // the wind of the road, from the front to the back through the fins: the nearer to the hot side, the warmer it leaves
      const wind = (K, dir, m) => { for (let k = 1; k < K.n; k++) for (let j = 0; j < m; j++) { const l = -K.e + 2 * K.e * (j + .5) / m, y = -K.H / 2 + K.pitch * k, h = .5 - .5 * dir * l / K.e, w = mixHex(W_COLD, W_WARM, .55 + .45 * h), d = K.dp / 2; air.tube([K.P(l, y, -d - 74), K.P(l, y, -d - 20), K.P(l, y, 0), K.P(l, y, d + 24), K.P(l, y, d + 84)], [3, 3.4], { c: [W_COLD, W_COLD, mixHex(W_COLD, w, .5), w, w], k: [0, .85, .9, .85, 0], rad: 5, seg: 14 }); } };
      const tealW = 0x1fd0b4, sandW = 0xd9a878, waterC = [sandW, 0xb0b98f, tealW];
      // the water of a charge-air cooler: out of the cooler, through a radiator of its own low in the front, pump, and back
      const loop = (coolers, rad) => {
        const dir = rad.dir || 1, R = stack(rad, dir, wat, waterC, 'air', 4); wind(R, dir, Math.max(4, Math.round(rad.sz / 40))); const r = 7, px = rad.x + 60, py = rad.y - rad.sy / 2 + 6, pz = rad.z + dir * (rad.sz / 2 - 60);
        cold.color(0x34383b); rod(cold, [px - 4, py, pz], [px + 40, py, pz], 17, 14); cold.color(0x9aa1a5); rod(cold, [px - 20, py, pz], [px - 4, py, pz], 20, 14); rod(cold, [px + 40, py, pz], [px + 47, py, pz], 11, 10);
        wat.tube([[R.cool[0] + 12, py + 4, R.cool[2]], [px - 40, py, mix(R.cool[2], pz, .5)], [px - 18, py, pz]], r, { c: [tealW], k: [.9] });
        coolers.forEach(({ out, back, vo, vi }) => { wat.tube([out, ...(vo || []), [R.hot[0] + 46, R.hot[1] + 10, R.hot[2]], [R.hot[0] + 10, R.hot[1], R.hot[2]]], r, { c: [sandW], k: [.9] }); wat.tube([[px - 10, py + 18, pz], [px + 4, py + 42, pz], ...(vi || []), back], r, { c: [tealW], k: [.9] }); });
      };
      // a cooler that works with water: air in the flat tubes, water the other way in the gaps
      const wet = (at, dir) => { const n = light ? 3 : Math.max(3, Math.round(at.sy / 30)), K = stack(at, dir, air, C_MID, 'water', n); if (light) return {}; for (let k = 1; k < n; k++) { const y = -K.H / 2 + K.pitch * k; wat.tube([K.P(K.e * dir, y, 0), K.P(0, y, 0), K.P(-K.e * dir, y, 0)], 1, { flat: [K.dp / 2 * .9, K.pitch * .22, at.ax === 'x' ? 1 : 0], c: [tealW, 0xb0b98f, sandW], k: [.8], seg: 16, rad: 10 }); } return { K, out: K.P(-(K.e - 12) * dir, -K.H / 2, 0), back: K.P((K.e - 12) * dir, -K.H / 2, 0) }; };
      // pipe and box on the intake side, then one short pipe to each cylinder. Somebody else may have drawn them already
      const plenum = (list, from, o, bank) => {
        if (M.intake) { const L = M.intake.inlets && M.intake.inlets.length ? M.intake.inlets : [M.intake.inlet], a = L.find((q) => q && q.bank === bank) || L[bank || 0] || L[0]; if (from && a) air.tube([...from.slice(0, -1), a.at.map((x, k) => x - a.dir[k] * 46), a.at], [16, a.r || 18], { c: [IN], k: [.8] }); return; }
        const cs = list.map(cylOf), xs = cs.map((c) => c.x), a = Math.min(...xs) - 34, b = Math.max(...xs) + 26, [y, z] = o; if (from) { air.tube([...from, [a - 26, y, z], [a, y, z]], [16, 18, 20], { c: [IN], k: [.8, .8, .55] }); if (!M.diesel && !light && !(side === 'outside' && S.cooler === 'water')) valves.push(flapAt(B, [a - 34, y, z], [1, 0, 0], 19, 'thr')); }
        inn.tube([[a - 4, y, z], [(a + b) / 2, y, z], [b, y, z]], [25, 27, 25], { c: [IN], k: [.7] }); cs.forEach((c) => { const p = port(c, false, 10).reverse(); inn.tube([[c.x, y, z], [c.x, mix(y, p[0][1], .5), mix(z, p[0][2], .62)], ...p], [18, 14, 13], { c: [IN], k: [.7, .95], f: draws(c), id: c.c }); });
      };
      /* the downpipe of one turbo: clamp or flange, probe, catalyst (and particle filter) in a can that is cut open, flex piece, then back under the gearbox to a clean cut.
         way: { a, b: the ends of the can, on: the points after it, open: which side is cut away, end: the same for the far end, R: radius of the can } */
      const after = S.after || 'cat', filterIn = after === 'filter', old = S.drive === 'pressure';
      const down = (u, way) => {
        const p = u.out.gas.p, r0 = u.out.gas.r, r = way.r || 26, can = after !== 'none' && !way.none, { a, b } = way, d = unit3(sub(b, a)), go = (o, k) => o.map((x, j) => x + d[j] * k), pts = [p, [p[0] + 16, p[1], p[2]], go(a, -30), a, a.map((x, j) => (x + b[j]) / 2), b, go(b, 26), ...(light ? [go(b, 44)] : way.on)], cv = curve(pts), L = cv.getLength(), R = way.R || 54, near = (q) => { let best = 1e9, k = 0; for (let i = 0; i <= 400; i++) { const v = cv.getPointAt(i / 400), h = Math.hypot(v.x - q[0], v.y - q[1], v.z - q[2]); if (h < best) { best = h; k = i / 400; } } return k; }, ua = near(a), ub = near(b), mm = (k) => k / L, uf = ub + mm(can ? 46 : 60), fl = !light && after !== 'none' ? mm(64) : 0;
        const rr = (x) => { if (can) { if (x >= ua && x <= ub) return R; if (x > ua - mm(26) && x < ua) return mix(r, R, soft(ua - mm(26), ua, x)); if (x > ub && x < ub + mm(24)) return mix(R, r, soft(ub, ub + mm(24), x)); } if (fl && x > uf && x < uf + fl) return r + 3 + 2.6 * Math.cos((x - uf) / fl * TAU * 8); return mix(r0, r, soft(0, mm(40), x)); };
        const o1 = way.end || way.open, open = (x) => way.open.map((v, k) => mix(v, o1[k], soft(.5, .8, x))), at = new Set([0, 1]), gapL = light ? 40 : 17; for (let x = 0; x < L; x += gapL) at.add(x / L); if (can) { [ua - mm(26), ua - mm(18), ua - mm(9), ua, ub, ub + mm(8), ub + mm(16), ub + mm(24)].forEach((x) => at.add(clamp(x, 0, 1))); } if (fl) for (let i = 0; i <= 32; i++) at.add(uf + fl * i / 32);
        const list = [...at].sort((x, y) => x - y).filter((x) => !(can && x > ua && x < ub)), pipe = [0xa39d97, 0x8f8b88]; cold.color(pipe[0]); trough(cold, cv, list, rr, 2.4, open, 84, light ? 7 : fineQ > .9 ? 14 : 11);
        // the joint at the turbine: a band with a bolt, on the old engines a flange with three bolts
        const joint = (q, dir, rad) => { cold.color(0xc9ced1); ringAt(cold, q, dir, rad + 1, old ? 9 : 12, old ? 12 : 6); if (light) return; const n = unit3(dir), e = unit3(Math.abs(n[1]) < .9 ? cross(n, [0, 1, 0]) : cross(n, [1, 0, 0])), f = cross(n, e); if (old) [20, 140, 260].forEach((g) => { const c = q.map((x, k) => x + (rad + 8) * (e[k] * Math.cos(g * D) + f[k] * Math.sin(g * D))); cold.color(0x8d959a); rod(cold, c.map((x, k) => x - n[k] * 9), c.map((x, k) => x + n[k] * 9), 4.4, 6); }); else { const c = q.map((x, k) => x - f[k] * (rad + 11)); cold.color(0x8d959a); rod(cold, c.map((x, k) => x - e[k] * 15), c.map((x, k) => x + e[k] * 15), 3.6, 6); } };
        joint([p[0] + 5, p[1], p[2]], [1, 0, 0], r0 + 2);
        if (can) {
          const op = unit3(open(ua).map((x, k) => x - d[k] * dot(open(ua), d))), sd = cross(d, op), len = lengthOf([a, b]), brick = (f0, f1, w, h) => comb(cold, go(a, len * f0), go(a, len * f1), R - 1, op, w, h, !light); if (filterIn) { brick(.03, .36, 0xd9c49a, 0x6e5a3c); brick(.44, .97, 0x8a8580, 0x35322f); } else brick(.05, .95, 0xd9c49a, 0x6e5a3c);
          if (!light) { cold.color(0xc9ced1); [a, b].forEach((q) => trough(cold, curve([go(q, -3), q, go(q, 3)]), [0, 1], () => R + 2.4, 2.4, op, 84, 14)); }
          // the probe that smells how much oxygen is left, with its cable
          if (!light && !(M.diesel && !filterIn)) [[-15, 1], ...(M.diesel ? [] : [[len + 14, 1]])].forEach(([k, q]) => { const out = unit3(sd.map((x, j) => (x * (sd[1] > 0 ? 1 : -1) * q - op[j] * .35))), c = go(a, k), P = (h) => c.map((x, j) => x + out[j] * h); cold.color(0xd8d2c4); rod(cold, P(30), P(40), 7, 8); cold.color(0x9aa1a5); rod(cold, P(40), P(48), 10, 6); cold.color(0xc7cdd1); rod(cold, P(48), P(74), 6, 8); cold.color(0x24282b); const w = [P(74), P(92), [P(100)[0] - 12, P(100)[1] + 16, P(100)[2]], [P(100)[0] - 40, P(100)[1] + 34, P(100)[2]]]; w.slice(1).forEach((x, j) => rod(cold, w[j], x, 2.4, 6)); });
        }
        if (fl) { cold.color(0xc9ced1); [uf, uf + fl].forEach((x) => { const q = cv.getPointAt(x), t = cv.getTangentAt(x); trough(cold, curve([[q.x - t.x * 5, q.y - t.y * 5, q.z - t.z * 5], [q.x, q.y, q.z], [q.x + t.x * 5, q.y + t.y * 5, q.z + t.z * 5]]), [0, 1], () => r + 2.6, 4, open(x), 84, 12); }); }
        // the gas: hot at the wheel, darker the farther it gets, and open at the end
        const gr = Array.from({ length: 41 }, (_, i) => { const x = rr(i / 40); return x > r + 8 ? Math.min(x * .5, 30) : x * .86; }); ex.tube(pts, gr, { c: [0xc9562a, 0xa04a2c, 0x7d3f2e, 0x5e382e], k: light ? [.7, .6] : [1.1, 1, .85, .7], seg: Math.max(30, L / 13) });
      };
      // a plain piece of exhaust pipe that runs into another one
      const link = (pts, r0, r1, open) => { const cv = curve(pts), n = Math.max(4, Math.round(cv.getLength() / (light ? 42 : 18))); cold.color(0xa39d97); trough(cold, cv, Array.from({ length: n + 1 }, (_, i) => i / n), (x) => mix(r0, r1, soft(0, .4, x)), 2.4, open, 84, light ? 7 : 11); ex.tube(pts, [r0 * .86, r1 * .86], { c: [0xa84a26, 0x87402a], k: [1, .95] }); };
      const under = M.bot - 10, back = X.rearX + 220;
      // straight engines and the banks of a wide V: the can stands beside the block and leans back, the pipe runs on below. in: how far from the middle the pipe ends
      const beside = (u, o) => { const p = u.out.gas.p, q = Math.sign(p[2]) || -1, tight = light && Math.abs(p[2]) < 230, len = Math.min(tight ? 100 : 999, o.len || (filterIn ? 176 : 112)), R = Math.min(tight ? 48 : 99, o.R || (filterIn ? 60 : 54)), a = [p[0] + Math.min(tight ? 46 : 99, o.near || 62), p[1] - 26, p[2]], room = tight ? X.rearX - 4 - R - a[0] : 1e3; if (room < 6) return down(u, { none: true, a: [p[0] + 30, p[1] - 30, p[2]], b: [p[0] + 38, p[1] - 90, p[2]], open: [-.3, .3, q] });
        const dx = Math.min(room, Math.sqrt(Math.max(0, len * len - clamp(a[1] - (M.bot + 58), len * .35, len * (o.steep || .84)) ** 2))), dy = Math.sqrt(len * len - dx * dx), b = [a[0] + dx, a[1] - dy, p[2] - q * 6], zi = q * (o.in || 70), far = Math.max(back, b[0] + 215); down(u, { a, b, R, open: o.open || [-.3, .3, q], end: [0, .45, q], on: [[b[0] + dx * .34 + 34, Math.max(under + 6, b[1] - 58), mix(b[2], zi, .12)], [Math.max(b[0] + 120, X.rearX - 40), under + 2, mix(b[2], zi, .5)], [far - 90, under, mix(b[2], zi, .9)], [far, under, zi]] }); };
      const fx = X.frontX, low = M.bot + 84, all = M.cyl.map((c) => c.c), wc = Math.max(210, M.halfW + 70), side = S.place, order = S.feed;
      const front = () => { const at = { x: fx - 100, y: low, z: 0, sx: 60, sy: 156, sz: wc * 2, ax: 'z' }; if (!light) { const K = stack(at, 1, air, C_MID, 'air', 6); wind(K, 1, 9); } cams.cooler = { t: [at.x, low, 0], az: -64, el: 17, w: wc * 2.5, h: 250 }; cams.wind = { t: [at.x, low, 0], az: -128, el: 22, w: wc * 2.3, h: 240 }; return { x: at.x, hot: [[at.x + 62, low + 22, -wc + 14], [at.x + 14, low + 22, -wc + 14]], cool: [[at.x + 14, low + 22, wc - 14], [at.x + 62, low + 22, wc - 14]] }; };
      const straightRow = { t: [0, M.deck - 6, -20], az: -148, el: 12, w: M.len + 130, h: 300 };

      if (side === 'hotv') {
        const s = S.size || .82, r = 72 * s, z = r + 13, nx = -.703, ny = .711, by = turn(M.beta / 2, y34 - 8, -tw), ty = Math.max(by[0] + r + 24, by[0] + (r + 6 - (z - Math.abs(by[1])) * nx) / ny) - 6, tx = 6, over = S.over || [1, 0], FF = order || [[all.slice(half)], [all.slice(0, half)]], wets = [];
        FF.forEach((groups, k) => {
          const bank = over[k], q = Math.sign(cylOf(bank ? half + 1 : 1).b) || 1, u = add({ x: tx, y: ty, z: z * q, s, dir: q, cut: q > 0 ? [-66, 66] : [-120, 50], gasIn: 90, airOut: 90, gate: 232, scrolls: groups.length });
          groups.forEach((g, i) => { const e = u.in.gas[i], J = [e.p[0], e.p[1] - 46 * s - 6, e.p[2] - q * 10]; join(g, J, u, i, null, (c, p) => [mix(p[2][0], J[0], .5), mix(p[2][1], J[1], .5) + (Math.sign(c.b) === q ? 0 : 14), mix(p[2][2], J[2], .6)]); }); past(u, groups.flat());
          { // in the V: the cans lie behind the turbos, the pipes run over the back of the engine and down on both sides
            const p = u.out.gas.p, xr = X.rearX, zz = z * q, a = [p[0] + 54, p[1] + 2, zz * 1.12], b = [Math.max(p[0] + 150, Math.min(xr - 60, p[0] + 166)), p[1] + 6, zz * 1.3]; down(u, { a, b, R: Math.min(50, Math.abs(zz) * 1.1 - 8), open: [-.2, 1, q * .25], end: [0, .3, q], on: [[xr + 26, p[1] - 26, zz * 1.7], [xr + 78, mix(p[1], under, .36), q * 156], [xr + 104, mix(p[1], under, .74), q * 150], [xr + 158, under + 4, q * 122], [back + 40, under, q * 104]] }); }
          freshIn(u, [[fx - 70, ty + 158, q * 128], [fx + 20, ty + 120, q * 118], [fx + 84, ty + 46, q * (z + 22)]]);
          const cz = q * M.halfW * .74, cx = fx - 34, cy = M.deck * .3, at = { x: cx, y: cy, z: cz, sx: 74, sy: 120, sz: 190, ax: 'z' }; { const w = wet(at, q); if (!light) { w.vo = [[w.out[0], low - 6, w.out[2]]]; w.vi = [[cx + 10, low - 34, q * 40], [w.back[0], low + 6, w.back[2]]]; wets.push(w); } } const o = u.out.air; air.tube([o.p, [o.p[0] - 10, o.p[1] + 26, o.p[2]], [fx + 44, ty + 6, q * (z + 66)], [cx + 40, cy + 110, cz - q * 84], [cx + 34, cy + 40, cz - q * 82], [cx + 8, cy + 20, cz - q * 82]], [o.r, 15, 15], { c: [C_HOT], k: [.85] });
          const pl = turn(q * M.beta / 2, y34 + 6, q * (tw + 52)); plenum(all.slice(bank ? half : 0, bank ? all.length : half), [[cx + 8, cy + 20, cz + q * 82], [cx + 60, cy + 34, cz + q * 84]], pl, bank);
        });
        if (!light) loop(wets, { x: fx - 150, y: low - 60, z: 0, sx: 40, sy: 96, sz: M.halfW * 1.7, ax: 'z' });
        Object.assign(cam, { t: [tx + 30, ty - 6, 0], az: -62, el: 46, w: 480, h: 330 }); cams.close = { t: [tx, ty, z], az: -30, el: 44, w: 230, h: 190 }; cams.gate = { t: [tx + 46 * s, ty - 6, -z], az: 30, el: 34, w: 230, h: 180 }; cams.cooler = { t: [fx - 60, M.deck * .06, 0], az: -76, el: 14, w: M.halfW * 2.7, h: 380 }; cams.wind = cams.cooler; cams.gas = { t: [fx * .42, mix(M.bot, M.top, .5) + 24, 0], az: -58, el: 29, w: M.len + M.halfW * 2.5, h: (M.top - M.bot) * 1.72 }; cams.pipe = { t: [0, ty - 30, 0], az: -20, el: 52, w: M.len + 140, h: 330 }; cams.cyl = cams.pipe; cams.intake = { t: [0, M.deck * .8, M.halfW * .5], az: -24, el: 20, w: M.len + 260, h: 380 }; cams.back = cams.intake;
      } else if (side === 'outside') {
        const s = S.size || .85; let near = null; const wets = [];
        [0, 1].forEach((bank) => {
          const list = all.slice(bank ? half : 0, bank ? all.length : half), q = Math.sign(cylOf(list[0]).b) || 1, pe = port(cylOf(list[0]), true)[2], ty = pe[1] - 104 - 72 * s, tz = pe[2] + q * 40, tx = 10;
          const u = add({ x: tx, y: ty, z: tz, s, dir: q }); if (q > 0) near = u; const e = u.in.gas[0]; join(list, [e.p[0], pe[1] - 66, pe[2] + q * 12], u, 0); past(u, list); beside(u, { in: 104, open: [-.75, .35, q] });
          freshIn(u, [[fx - 110, ty + 120, tz + q * 20], [fx + 20, ty + 84, tz + q * 14], [tx - 190 * s, ty + 40, tz + q * 10]]); const o = u.out.air;
          const zi = q * (M.beta < 80 ? 46 : 52), yi = turn(q * M.beta / 2, y34, -q * tw)[0] + (M.beta < 80 ? 74 : 52);
          if (S.cooler === 'water') { const cy = M.top + 60, cx = X.rearX - 130; { const w = wet({ x: cx, y: cy, z: q * 96, sx: 210, sy: 84, sz: 130, ax: 'x' }, -1); if (!light) { w.vo = [[w.out[0] + 60, cy - 60, q * 150], [fx * .4, low + 40, q * (M.halfW + 60)], [fx - 20, low - 20, q * (M.halfW + 10)]]; w.vi = [[fx - 20, low - 40, q * (M.halfW - 20)], [fx * .5, low + 10, q * (M.halfW + 46)], [w.back[0] - 60, cy - 66, q * 150]]; wets.push(w); } } air.tube([o.p, [o.p[0] - 20, ty - 48, o.p[2] + q * 4], [tx + 110, ty - 60, pe[2] + q * 6], [cx + 150, pe[1] + 10, pe[2] + q * 30], [cx + 158, cy - 10, q * 126], [cx + 90, cy, q * 100]], [o.r, 15, 15], { c: [C_HOT], k: [.85] }); if (!light) valves.push(flapAt(B, [o.p[0] - 6, o.p[1] - 20, o.p[2] + q * 1], [-.3, -1, q * .05], 18, 'thr')); plenum(list, [[cx - 90, cy, q * 96], [cx - 140, cy - 6, q * 80], [cx - 200, mix(cy, yi, .4), zi], [Math.min(...list.map((n) => cylOf(n).x)) - 90, yi + 30, zi]], [yi, zi], bank); cams.cooler = { t: [cx - 20, cy - 10, 40], az: 14, el: 20, w: 470, h: 290 }; cams.wind = { t: [fx - 90, low, 0], az: -64, el: 16, w: M.halfW * 2.4, h: 300 }; }
          else { const c = bank ? null : front(), xx = fx - 100; void c; air.tube(light ? [o.p, [o.p[0] - 20, ty - 50, o.p[2]], [fx * .7, low + 60, q * (wc - 40)]] : [o.p, [o.p[0] - 20, ty - 50, o.p[2]], [fx + 10, low + 40, q * (wc - 40)], [xx + 62, low + 22, q * (wc - 14)], [xx + 14, low + 22, q * (wc - 14)]], [o.r, 15, 14], { c: [C_HOT], k: light ? [.8, .5, 0] : [.85] }); plenum(list, light ? null : [[xx + 14, low + 60, q * 40], [fx - 10, M.deck * .8, q * 60], [fx + 30, yi, zi]], [yi, zi], bank); }
        });
        if (wets.length) loop(wets, { x: fx - 110, y: low - 20, z: 0, sx: 44, sy: 110, sz: M.halfW * 1.6, ax: 'z' });
        const o = near.o; Object.assign(cam, X.big ? { t: [o.x + 6, o.y + 14, o.z], az: -30, el: 14, w: 460, h: 330 } : { t: [o.x - 40, o.y + 50, 0], az: -76, el: 33, w: o.z * 2 + 250, h: 440 }); cams.close = { t: [o.x, o.y, o.z], az: -24, el: 12, w: 270, h: 210 }; cams.gate = { t: [o.x + 44 * o.s, o.y - 12, o.z], az: 24, el: 14, w: 250, h: 200 }; cams.gas = { t: [fx * .42, mix(M.bot, M.top, .5) + (S.cooler === 'water' ? 44 : 6), 0], az: -80, el: 27, w: M.halfW * 3.4, h: (M.top - M.bot) * (S.cooler === 'water' ? 1.78 : 1.62) }; cams.pipe = { t: [0, o.y + 60, o.z], az: -14, el: 16, w: M.len + 120, h: 330 }; cams.cyl = cams.pipe; cams.intake = { t: [0, M.top - 20, 0], az: -30, el: 46, w: M.len + 200, h: 380 }; cams.back = cams.intake;
      } else {
        // a straight engine: everything on the exhaust side, away from the pipes that bring the air in
        const e = -1, zx = -(tw + 26), s = S.size || 1; let o1 = null, tz, ty; const top = y34 - 16, outs = [];
        const charge = (u, y, z) => { const o = u.out.air; outs.push([o.p, [o.p[0] - 18 * u.s, o.p[1] - 44 * u.s, o.p[2] - 8], [o.p[0] - 80, y == null ? o.p[1] - 74 * u.s : y, z == null ? o.p[2] - 16 : z], o.r]); };
        if (S.kind === 'stages') {
          const nH = S.high || 1, nL = S.low || 1, sH = S.sizeHigh || .66, sL = S.sizeLow || (nL > 1 ? .78 : 1), yH = top - 74 - 72 * sH, zH = -(bh + 22 + 72 * sH), yL = yH - 72 * sH - 72 * sL + 2, zL = -(Math.max(bh, hw) + 24 + 72 * sL), hx = nH > 1 ? [-118, 96] : [26], lx = nL > 1 ? [-112, 98] : [-40];
          const H = hx.map((x) => add({ x, y: yH, z: zH, s: sH, dir: e, vanes: S.vanesHigh, gate: null, role: 'high' })), Lw = lx.map((x) => add({ x, y: yL, z: zL, s: sL, dir: e, vanes: S.vanesLow, gate: S.vanesLow || S.lowGate === false ? null : 158, role: 'low' }));
          const J = [mix(hx[0], hx[hx.length - 1], .5) + 8, top - 44, zx], { s: s0, id } = join(all, J), P1 = { f: 0, id: -id }; let sH1 = 0;
          H.forEach((u, k) => { const g = u.in.gas[0], w = k ? { gate: 3 } : {}, a = ex.tube([J, [mix(J[0], g.p[0], .7), top - 58, zx], g.p.map((x, j) => x - g.d[j] * 16), g.p], [15, g.r], { c: [C_EX], s: s0, ...P1, ...w }); u.fill(0, a, { ...P1, ...w }); if (!k) sH1 = a; });
          all.forEach((n) => { reach[n] = { s: sH1 + 30, unit: 0, ch: id, all: id }; }); chans.push({ id, list: all, unit: 0, k: 1 }); const s2 = sH1 + 150; let s3 = s2;
          Lw.forEach((l, k) => { const g = l.in.gas[0], h = H[Math.min(k, H.length - 1)], p = h.out.gas.p, w = H.length > 1 && k ? { gate: 3 } : {}; s3 = ex.tube([p, [p[0] + 26, p[1] - 12, p[2]], [mix(p[0], g.p[0], .4) + 18, g.p[1] + 62 * sL, mix(p[2], g.p[2], .6)], g.p.map((x, j) => x - g.d[j] * 20), g.p], [h.out.gas.r * .8, 15, g.r], { c: [0xf0602a, 0xd85024], s: s2, k: [.8], ...P1, ...w }); l.fill(0, s3, { ...P1, k: [.8], ...w }); l.pass(s3, P1); });
          if (H.length > Lw.length) { const p = H[1].out.gas.p, g = Lw[0].in.gas[0]; ex.tube([p, [p[0] + 20, p[1] - 30, p[2]], [mix(p[0], g.p[0], .4), g.p[1] + 70, g.p[2]], [g.p[0] + 10, g.p[1] + 44, g.p[2]]], [H[1].out.gas.r * .7, 14], { c: [0xf0602a, 0xd85024], s: s2, ...P1, gate: 3 }); }
          // the way past the small turbo, with its flap
          { const g = Lw[Lw.length - 1].in.gas[0], bx = Math.max(...hx) + 132 * sH + 20; ex.tube([J, [J[0] + 60, top - 40, zx - 6], [bx, top - 50, zx - 6], [bx + 4, mix(top, g.p[1], .55), mix(zx, g.p[2], .6)], [mix(bx, g.p[0], .6), g.p[1] + 42, g.p[2]], g.p], [14, 14, g.r], { c: [C_EX, 0xf0602a], s: s0, ...P1, gate: 2 }); valves.push(flapAt(B, [bx + 2, top - 84, zx - 10], [0, 1, .1], 17, 'ex')); cams.gate = { t: [bx - 20, top - 60, zx], az: -160, el: 8, w: 260, h: 220 }; }
          // air: large first, then small, then the cooler; and the way past the small one
          const hin = H[0].in.air.p, WARM = 0xe3b09a; Lw.forEach((l) => { const o = l.out.air; air.tube([o.p, [o.p[0] - 14, o.p[1] - 34, o.p[2] - 6], [lx[0] - 128 * sL, yL - 40, zL + 30], [hin[0] - 60, mix(yL, yH, .5), mix(zL, zH, .6)], [hin[0] - 34, yH, zH], hin], [o.r, 15, H[0].in.air.r], { c: [WARM], k: [.8] }); freshIn(l, [[fx - 170, yL + 150, zL - 20], [fx + 10, yL + 96, zL - 50], [l.o.x - 190 * sL, yL + 26, zL - 40]]); });
          if (H.length > 1) { const p = H[1].in.air.p; air.tube([[hin[0] - 40, yH + 4, zH], [hin[0], yH + 30, zH - 66], [p[0] - 60, yH + 30, zH - 60], [p[0] - 24, yH, zH], p], [13, H[1].in.air.r], { c: [WARM], gate: 3 }); }
          H.forEach((u, k) => { const o = u.out.air; outs.push([o.p, [o.p[0] - 10, o.p[1] - 26, o.p[2] + 2], [hin[0] - 34, yH - 40, zH + 46], o.r, k ? 3 : 0]); }); { const q = [hin[0] - 58, mix(yL, yH, .5), mix(zL, zH, .6)]; air.tube([q, [q[0] - 30, q[1] + 6, q[2] + 40], [hin[0] - 80, yH - 46, zH + 46]], [14, 14], { c: [C_HOT], gate: 2 }); valves.push(flapAt(B, [q[0] - 28, q[1] + 4, q[2] + 24], [-.3, .1, 1], 16, 'air')); }
          Lw.forEach((l) => l.o.x === Math.max(...lx) ? beside(l, { near: nL > 1 ? 50 : 62 }) : (() => { const p = l.out.gas.p, e = Lw[Lw.length - 1].out.gas.p, y = yL - 72 * sL - 34; link([p, [p[0] + 18, p[1] - 4, p[2]], [p[0] + 52, mix(p[1], y, .7), p[2] - 4], [mix(p[0], e[0], .5), y, p[2] - 4], [e[0] - 6, y + 6, p[2] - 2], [e[0] + 34, e[1] - 22, e[2]]], l.out.gas.r, 24, [-.3, .3, -1]); })()); ty = mix(yH, yL, .5); tz = zL; o1 = H[0]; Object.assign(cam, { t: [mix(hx[0], hx[hx.length - 1], .5) + (nH > 1 ? 10 : 0), ty, zH], az: -148, el: 10, w: nH > 1 ? 640 : 540, h: nH > 1 ? 410 : 450 }); cams.close = { t: [H[0].o.x, yH, zH], az: -148, el: 12, w: 230, h: 190 };
        } else {
          const FF = order || (S.count === 2 ? [[all.slice(0, half)], [all.slice(half)]] : [S.scrolls === 2 ? (M.n === 4 ? [[1, 4], [2, 3]] : [all.slice(0, half), all.slice(half)]) : [all]]), two = FF.length === 2; ty = top - 78 - 72 * s; tz = -(bh + 26 + 72 * s);
          FF.forEach((groups, k) => {
            const xs = groups.flat().map((n) => cylOf(n).x), tx = two ? (Math.min(...xs) + Math.max(...xs)) / 2 - 16 * s : (S.x == null ? -10 : S.x), u = add({ x: tx, y: ty, z: tz, s, dir: e, scrolls: groups.length }); if (!k) o1 = u;
            groups.forEach((g, i) => { const q = u.in.gas[i]; join(g, [q.p[0] + (groups.length > 1 ? (i ? 5 : -5) : 0), top - 48, zx - (i ? 0 : 4)], u, i); }); past(u, groups.flat());
            beside(u, two ? (k ? { in: 58, len: 96, R: 47 } : { in: 128, len: 96, R: 47, near: 48, steep: .97 }) : {});
            if (k) freshIn(u, [[fx - 168, ty + 118, tz - 6], [fx - 60, ty + 104, tz - 70], [-140, ty + 72, tz - 108], [tx - 190 * s, ty + 44, tz - 74], [tx - 128 * s, ty + 6, tz - 8]], true); else freshIn(u, [[fx - 170, ty + 128, tz + 8], [fx + 10, ty + 96, tz - 6], [tx - 190 * s, ty + 34, tz - 6]]);
            charge(u, two && k ? ty - 92 * s : null, null);
          });
          Object.assign(cam, two ? { t: [0, ty + 34, tz], az: -146, el: 13, w: 640, h: 400 } : { t: [o1.o.x + 4, ty + 44, tz], az: -146, el: 13, w: 500, h: 400 }); cams.close = { t: [o1.o.x + 4, ty, tz], az: -150, el: 10, w: 250, h: 200 }; cams.gate = { t: [o1.o.x + 40 * s, ty - 14 * s, tz - 16], az: -205, el: 16, w: 240, h: 190 };
        }
        const yi = y34 + 14, zi = tw + 62, xf = Math.min(...M.cyl.map((c) => c.x)); let at0; const zc = Math.min(...outs.map((o) => o[2][2])) + 6, far = light && S.cooler === 'air';
        const push = (rest) => outs.forEach((o) => air.tube(far ? o.slice(0, 3) : [o[0], o[1], o[2], ...rest], [o[3], 15, 16], { c: [C_HOT], k: far ? [.8, .5, 0] : [.85], gate: o[4] }));
        const bh2 = (M.top - M.bot); cams.gas = { t: [fx * .56, mix(M.bot, M.top, .5) - 22, -14], az: -122, el: 19, w: M.len + 560, h: bh2 * 1.62 };
        if (S.cooler === 'air') { const c = front(); push([[fx - 30, low + 60, zc], ...c.hot]); at0 = [...c.cool, [fx - 40, low + 110, wc - 46], [fx + 12, yi - 40, zi + 10]]; }
        else if (S.cooler === 'none') { push([[fx - 34, low + 150, zc + 30], [fx - 40, M.deck * .7, 0], [fx - 26, yi - 30, zi - 30]]); at0 = [[fx - 26, yi - 30, zi - 30], [fx + 10, yi - 6, zi]]; }
        else if (S.coolerAt === 'top') { const cy = M.top + 52, cx = xf + 60; { const w = wet({ x: cx, y: cy, z: 0, sx: 150, sy: 84, sz: 250, ax: 'z' }, 1); if (!light) { w.vo = [[cx - 60, cy - 60, w.out[2] - 20], [fx - 30, M.deck * .5, w.out[2] - 60], [fx - 30, low, -wc + 30]]; w.vi = [[fx - 26, low + 40, wc - 60], [fx - 30, M.deck * .6, w.back[2] + 50], [cx - 60, cy - 60, w.back[2] + 20]]; loop([w], { x: fx - 100, y: low - 10, z: 0, sx: 44, sy: 120, sz: wc * 1.8, ax: 'z' }); } } push([[fx - 60, ty - 10, zc + 10], [fx - 96, mix(ty, cy, .55), zc + 20], [fx - 60, cy - 30, -160], [cx - 70, cy + 2, -154], [cx, cy, -112]]); at0 = [[cx, cy, 112], [cx - 20, cy - 14, 156], [xf - 60, yi + 20, zi + 6]]; cams.gas = Object.assign({}, cams.gas, { t: [fx * .56, mix(M.bot, cy + 60, .5) - 14, -14], h: (cy + 60 - M.bot) * 1.46 }); cams.cooler = { t: [cx, cy - 14, 0], az: -66, el: 11, w: 470, h: 270 }; cams.wind = { t: [fx - 90, low, 0], az: -64, el: 16, w: wc * 2.3, h: 300 }; }
        else { const cx = xf - 26, cz = zi + 4; { const w = wet({ x: cx, y: yi, z: cz, sx: 150, sy: 104, sz: 84, ax: 'x' }, 1); if (!light) { w.vo = [[w.out[0] - 30, yi - 90, cz + 20], [fx - 30, low + 60, wc - 20]]; w.vi = [[fx - 20, low - 40, 0], [fx - 14, low + 20, wc - 70], [w.back[0], yi - 100, cz + 30]]; loop([w], { x: fx - 100, y: low - 10, z: 0, sx: 44, sy: 120, sz: wc * 1.8, ax: 'z', dir: -1 }); if (!M.diesel) valves.push(flapAt(B, [cx - 104, yi, cz], [1, 0, 0], 19, 'thr')); } } push([[fx - 34, low + 150, zc + 30], [fx - 56, M.deck * .66, -20], [fx - 60, yi - 20, zi - 50], [cx - 118, yi, cz - 4], [cx - 62, yi, cz]]); at0 = null; air.tube([[cx + 62, yi, cz], [cx + 90, yi, cz], [cx + 112, yi, zi]], [20, 24], { c: [C_COOL], k: [.8, .5] }); cams.cooler = { t: [cx, yi - 14, zi], az: -24, el: 9, w: 380, h: 240 }; cams.wind = { t: [fx - 90, low, 0], az: -64, el: 16, w: wc * 2.3, h: 300 }; }
        plenum(all, far ? null : at0, [yi, zi], 0); cams.cyl = straightRow; cams.pipe = { t: [0, y34 - 10, zx], az: -158, el: 13, w: M.len + 60, h: 270 }; cams.intake = { t: [0, yi - 20, zi - 20], az: -34, el: 22, w: M.len + 160, h: 300 }; cams.back = { t: [0, M.deck - 10, 20], az: -30, el: 12, w: M.len + 120, h: 320 };
      }
      if (cams.close) { cams.hot = Object.assign({}, cams.close, { az: cams.close.az - (M.v ? -24 : 16) }); cams.cold = Object.assign({}, cams.close, { az: cams.close.az + (M.v ? -24 : 16) }); }
      B.group.add(B.own(B.hot.mesh(mats.hot)), B.own(cold.mesh(mats.cold))); if (!core.empty()) { const q = core.mesh(mats.core); q.userData.part = 'cooler'; (parts.cooler = parts.cooler || []).push(q); q.renderOrder = 6; B.group.add(q); B.coreMesh = q; } B.group.add(ex.mesh(exM), air.mesh(airM)); if (inn.count()) B.group.add(inn.mesh(inM)); if (B.oil && B.oil.count()) B.group.add(B.oil.mesh(oilM)); if (wat && wat.count()) B.group.add(wat.mesh(watM));
      // each puff needs about a quarter turn from its valve to the wheel, whatever the length of the pipes: so its cylinder is still in its exhaust stroke when it pushes
      const far1 = Math.max(...Object.values(reach).map((q) => q.s)); B.W = Math.min(PACE, 95 / far1); exM.uniforms.W.value = B.W;
      tags.forEach((t) => { t.m = label(String(t.c.c), M.n > 8 ? 30 : 34); t.m.position.set(t.at[0] * U, t.at[1] * U, t.at[2] * U); B.group.add(t.m); });
      crew(S, us, chans); if (us.length > 1 && !light) us.forEach((u) => { const { x, y, z, s, role } = u.o, up = role === 'high' || side === 'hotv'; u.tag = plate(u.short); u.tag.position.set(x * U, (y + (up ? 72 * s + 16 : -72 * s - 24)) * U, z * U); B.group.add(u.tag); });
      us.forEach((u, i) => { const { x, y, z, s } = u.o, q = Math.sign(z) || 1; cams['u' + i] = side === 'hotv' ? { t: [x, y, z], az: q > 0 ? -30 : -150, el: 44, w: 230, h: 190 } : { t: [x + 4, y, z], az: side === 'outside' && q > 0 ? -24 : side === 'outside' ? -156 : -148, el: 12, w: 170 + 90 * s, h: 130 + 80 * s }; });
      root.add(B.group); cams.all = Object.assign({}, cam); return { B, S, us, valves, tags, chans, reach, sets: sets.length };
    }
    // each turbo by name: what it is, which cylinders feed it, and from which revs to which it works
    function crew(S, us, chans) {
      const cap = (t) => t[0].toUpperCase() + t.slice(1), n = { high: us.filter((u) => u.o.role === 'high').length, low: us.filter((u) => u.o.role === 'low').length }, k = { high: 0, low: 0 }, a = S.at || [1500, 3250, 4200], rpm = (v) => v.toLocaleString('en-US') + ' rpm';
      us.forEach((u, i) => {
        const r = u.o.role; u.feed = [...new Set(chans.filter((c) => c.unit === i).flatMap((c) => c.list))].sort((p, q) => p - q); u.from = 0; u.to = 1e9;
        if (!r) { u.short = us.length < 2 ? 'Turbo' : M.v ? (u.o.z > 0 ? 'Left' : 'Right') : u.o.x < 0 ? 'Front' : 'Rear'; u.say = us.length < 2 ? 'turbo' : u.short.toLowerCase() + ' turbo'; u.title = cap(u.say); u.note = 'Cylinders ' + span(u.feed); return; }
        const j = ++k[r], many = n[r] > 1, w = r === 'high' ? 'small' : 'large'; u.short = cap(w) + (many ? ' ' + j : ''); u.say = (many ? ['first ', 'second '][j - 1] : '') + w + ' turbo'; u.title = cap(w) + ' turbo' + (many ? ' ' + j : '');
        if (r === 'high') { if (j > 1) u.from = a[1]; else if (n.high === 1) u.to = a[1]; } else if (!S.lowAll) u.from = a[0];
        u.note = (r === 'high' ? 'High pressure. ' : 'Low pressure. ') + (u.from ? 'Joins at about ' + rpm(u.from) : u.to < 1e9 ? 'Works up to about ' + rpm(u.to) : 'Works at all revs');
      });
    }
    const works = (u) => st.r >= u.from && st.r < u.to;
    // a small flap in a ring: the valve that lets gas or air past the small turbo
    function flapAt(B, p, dir, r, k) { B.cold.color(0xaab1b5); ringAt(B.cold, p, dir, r - 1, 12, 5); const g = Geo().color(0xd9cfc6), n = 16; for (let i = 0; i < n; i++) { const a = (q) => [Math.cos(q / n * TAU) * (r - 3), 0, Math.sin(q / n * TAU) * (r - 3)]; [1, -1].forEach((e) => g.tri([0, e, 0], [a(i)[0], e, a(i)[2]], [a(i + 1)[0], e, a(i + 1)[2]], [0, e, 0], [0, e, 0], [0, e, 0])); } rod(g, [-r - 8, 0, 0], [r + 8, 0, 0], 2.2, 8); const m = B.own(g.mesh(mats.move)), h = new T.Group(); h.position.set(p[0] * U, p[1] * U, p[2] * U); h.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(...unit3(dir))); h.add(m); B.group.add(h); return { m, k }; }

    // ---------- how hard each turbo works at a given share of the top speed
    function aims(S, L) {
      if (S.kind === 'stages') {
        const top = S.top || 5000, r = L * top, H = S.high || 1, a = S.at || [1500, 3250, 4200];                                    // a: large one joins, small one or second small one changes, valve at the large one opens
        const join = soft(a[0] * .6, a[1] * .95, r);
        if (H === 1) return { spin: [mix(.35, 1, soft(500, a[0], r)) * mix(1, .3, soft(a[1] * .9, a[1] * 1.08, r)), mix(.18, 1, join)], gate: [soft(a[2] * .97, top, r), soft(a[0], a[1], r), 1], vane: soft(700, a[1], r), wg: soft(a[2] * .97, top, r), boost: soft(700, a[0] * 1.35, r), byp: soft(a[1] * .96, a[1] * 1.04, r) };
        const two = soft(a[1] * .94, a[1] * 1.1, r), lo = Array.from({ length: S.low || 1 }, (_, i) => mix(.18, 1, i && !S.lowAll ? two : soft(a[0] * .7, a[1], r)));
        return { spin: [mix(.35, 1, soft(500, a[0], r)), mix(.05, 1, two), ...lo], gate: [soft(a[2] * .97, top, r), soft(a[0] * .9, a[1], r) * .8, two], vane: soft(700, top, r), vane2: two * .8, wg: soft(a[2] * .97, top, r), boost: soft(700, a[0] * 1.35, r), byp: soft(a[2], top, r) };
      }
      const wg = S.vanes ? 0 : soft(.42, 1, L), sp = mix(.14, 1, soft(.04, S.vanes || S.scrolls === 2 ? .42 : .52, L)); return { spin: [sp, sp], gate: [wg, 1, 1], vane: soft(.12, 1, L), wg, boost: soft(.1, S.vanes || S.scrolls === 2 ? .36 : .46, L) };
    }
    const puffAt = (h) => soft(0, 16, h) * (.3 + .95 * Math.exp(-h / 44)) * (1 - soft(M.edur - 60, M.edur, h));
    const q0 = new T.Quaternion(), mx = new T.Matrix4(), one = new T.Vector3(1, 1, 1), ax = new T.Vector3(1, 0, 0), pv = new T.Vector3(), ORANGE = new T.Color(0xffa257), PALE = new T.Color(0xaeb8be); let boost = 0;
    function step(dt, L, angle) {
      load = L; const S = cur.S, A = aims(S, clamp(L, 0, 1)); st.r = clamp(L, 0, 1) * (S.top || 5000); time = (time + dt * mix(46, 330, L)) % 11004; crank = angle; const lag = S.lag || 1.1, merged = soft(.35, .85, L); st.merged = merged;
      // whose puff is at the wheel now
      let best = 1e9; st.now = 0; const push = cur.us.map(() => 0); for (const n in cur.reach) { if (st.sel && +n !== st.sel) continue; const q = cur.reach[n], h = wrap(angle - opens(cylOf(+n)) - q.s * cur.B.W); push[q.unit] += puffAt(h); if (h < best) { best = h; if (h < 138) { st.now = +n; st.ch = q.ch; st.unit = q.unit; } } }
      cur.us.forEach((u, i) => {
        const want = A.spin[i] == null ? A.spin[0] : A.spin[i], big = u.o.role === 'high' ? .5 : u.o.role === 'low' ? 1.5 : 1; u.spin += (want - u.spin) * (1 - Math.exp(-dt * 2.6 / (lag * big))); st.spin[i] = u.spin;
        // each puff gives the wheel a push: a little faster and brighter, then it runs on
        const p = u.o.role === 'low' ? .35 : Math.min(1, push[i]) * (1 - merged) + .35 * merged; u.push += (p - u.push) * (1 - Math.exp(-dt * 9)); u.glow.emissiveIntensity = .02 + .3 * u.push * mix(1, .5, merged);
        u.ang -= dt * TAU * Math.min(2.6, mix(.22, 2.4, Math.pow(u.spin, 1.25)) * Math.pow(u.s, -.3) * (.78 + .62 * u.push)); if (Math.abs(u.ang) > 1e4) u.ang %= TAU; u.rotor.rotation.x = u.ang;
        if (u.flap) { u.flap.quaternion.setFromAxisAngle(u.axis, A.wg * 38 * D); u.rod.position.x = A.wg * -8 * U; }
        if (u.vanes) { const v = i && A.vane2 != null && u.o.role === 'high' ? A.vane2 : A.vane; if (Math.abs(v - u.open) > .002) { u.open = v; for (let k = 0; k < 11; k++) { const th = (k / 11) * TAU, dl = mix(9, 58, v) * D; q0.setFromAxisAngle(ax, th - dl); pv.set(0, 33.4 * Math.cos(th) * U, 33.4 * Math.sin(th) * U); u.vanes.setMatrixAt(k, mx.compose(pv, q0, one)); } u.vanes.instanceMatrix.needsUpdate = true; u.rod.position.x = (v - .5) * -9 * U; } }
      });
      cur.valves.forEach((v) => { v.m.rotation.x = (v.k === 'thr' ? mix(.16, 1, soft(.05, .8, L)) : v.k === 'ex' ? A.gate[1] : A.byp || 0) * 84 * D; });
      boost += ((A.boost * (cur.us.reduce((a, u) => Math.max(a, u.spin), 0) > .3 ? 1 : .4)) - boost) * (1 - Math.exp(-dt * 2.2 / lag)); st.boost = boost; st.wg = A.wg; st.vane = A.vane; st.byp = A.byp || 0; st.gate = A.gate;
      exM.uniforms.G.value.set(A.gate[0], A.gate[1], A.gate[2]); airM.uniforms.G.value.set(A.gate[0], A.byp || 0, A.gate[2]);
      for (const m of flows) { m.uniforms.t.value = time; m.uniforms.a.value = angle; m.uniforms.P.value = merged; } oilM.uniforms.t.value = time * .4; watM.uniforms.t.value = time * .5; exM.uniforms.B.value = mix(.85, 1.15, L); airM.uniforms.B.value = mix(.66, 1.05, boost); inM.uniforms.B.value = mix(.7, 1.05, boost); mats.hot.emissiveIntensity = mix(.015, .2, L * L);
      for (const t of cur.tags) { const hot = st.now === t.c.c && merged < .7; t.m.material.color.lerp(hot ? ORANGE : PALE, Math.min(1, dt * 12)); }
    }
    // only one cylinder: its puff keeps its light, the others go dim
    function pick(n) { const c = n && cur.reach[n] ? n : 0, q = cur.reach[c]; st.sel = c; exM.uniforms.sel.value = c; inM.uniforms.sel.value = c; if (c) { exM.uniforms.selF.value = opens(cylOf(c)); exM.uniforms.selG.value = q.ch; exM.uniforms.selH.value = q.all; } }
    // in a drive line nobody tells the speed of the engine: it is read from how fast the crank turns on the screen
    let was = null, seen = 0; function follow(dt, a) { if (was == null || dt <= 0) { was = a; return; } const d = ((a - was) % 2880 + 4320) % 2880 - 1440; was = a; const v = dt > .5 ? 0 : clamp((Math.abs(d) / dt - 90) / 880, 0, 1.05); seen += (v - seen) * Math.min(1, dt * 5); step(Math.min(dt, .1), seen < .004 ? 0 : seen, a); }
    // follows the fading of the engine: k is how far to go this frame
    const WANT = { cyl: { ex: 1, air: .08, inn: .1, oil: 0, wat: 0 }, pipe: { ex: 1, air: .08, inn: .05, oil: 0, wat: 0 }, hot: { ex: 1, air: .12, inn: .05, oil: .1, wat: 0 }, shaft: { ex: .35, air: .3, inn: .05, oil: 1, wat: 0 }, cold: { ex: .12, air: 1, inn: .1, oil: .1, wat: 0 }, cooler: { ex: .06, air: 1, inn: .15, oil: 0, wat: 1 }, wind: { ex: .06, air: 1, inn: .1, oil: 0, wat: 1 }, intake: { ex: .06, air: .7, inn: 1, oil: 0, wat: .1 }, back: { ex: .1, air: .3, inn: 1, oil: 0, wat: .05 }, gate: { ex: 1, air: .12, inn: .05, oil: .1, wat: 0 }, lag: { ex: 1, air: .6, inn: .2, oil: .2, wat: .2 } }, FULL = { ex: 1, air: 1, inn: .9, oil: .8, wat: .9 }, BACK = { ex: 1, air: .22, inn: .1, oil: .8, wat: .1 };
    const OWN = { gas: 1, turbo: 1, cooler: 1 }, main = (view, f) => OWN[view] || (view === 'all' && (f === 'turbo' || f === 'cooler'));
    function tint(k, q) {
      const f = q.focus, on = !f || f === 'turbo' || f === 'cooler', own = main(q.view, f) || X.big, w = (own && WANT[part]) || (own && !part && q.view === 'turbo' && !X.big && cur.S.place === 'outside' && zoom < 0 ? BACK : 0) || (own && (q.view === 'cooler' || f === 'cooler') ? WANT.cooler : FULL), to = (m, v) => { m.uniforms.K.value += (v - m.uniforms.K.value) * k; }, b = (on ? (own ? 1 : .62) : .05) * q.dim, r = own ? 1 : .5; to(exM, b * w.ex); to(airM, b * w.air); to(inM, b * w.inn * (own ? 1 : .6)); to(oilM, b * w.oil * r); to(watM, b * w.wat * r); mats.core.userData.base = own ? 1 : light ? .55 : .3;
      if (cur.B.coreMesh) cur.B.coreMesh.visible = q.view !== 'front' && !(q.view === 'turbo' && !part && !X.big && cur.S.place === 'outside'); const tg = own && q.dim > .5 && !['cooler', 'wind', 'cold', 'shaft', 'intake', 'gate'].includes(part) && q.view !== 'cooler' && f !== 'cooler' ? 1 : 0; for (const u of cur.us) if (u.tag) { const o = u.tag.material, w = own && q.dim > .5 && zoom < 0 && !['cooler', 'wind', 'intake', 'back'].includes(part) && q.view !== 'cooler' && f !== 'cooler' ? (works(u) ? 1 : .5) : 0; o.opacity += (w - o.opacity) * k; u.tag.visible = o.opacity > .02; o.color.lerp(works(u) ? ORANGE : PALE, k); } for (const t of cur.tags) { const o = t.m.material; o.opacity += (tg * (st.sel && st.sel !== t.c.c ? .25 : 1) - o.opacity) * k; t.m.visible = o.opacity > .02; }
    }
    // how strongly the rest of the engine shows while the gas and the air are the subject
    const LESS = { gas: { cams: .14, chain: .08, rods: .2, crank: .22, flywheel: .12, block: .3, valves: .75, pistons: .6, ignition: .12 }, turbo: { cams: .3, chain: .2, rods: .3, crank: .3, flywheel: .2, block: .4, valves: .7, pistons: .5, ignition: .2 }, cooler: { cams: .06, chain: .04, rods: .08, crank: .08, flywheel: .05, block: .1, valves: .12, pistons: .12, ignition: .05, turbo: .4 } }, weight = (p, view, f) => { if (!main(view, f)) return 1; const w = part === 'cooler' || part === 'wind' ? LESS.cooler : part ? LESS.gas : LESS[view === 'all' ? f : view]; return w && w[p] != null ? w[p] : 1; };
    const look = (view, f) => { if (!main(view, f) && !X.big) return null; if (part && cams[SHOT[part] || part]) return cams[SHOT[part] || part]; if (zoom >= 0 && cams['u' + zoom]) return cams['u' + zoom]; return view === 'gas' ? cams.gas : view === 'cooler' || f === 'cooler' ? cams.cooler || cams.all : cams.all; }, SHOT = { shaft: 'close', lag: 'all' };
    const drop = () => { cur.B.group.traverse((o) => { if (o.geometry && !o.isSprite) o.geometry.dispose(); if (o.isSprite) { o.material.map.dispose(); o.material.dispose(); } }); root.remove(cur.B.group); parts.turbo = []; parts.cooler = []; for (const k in cams) delete cams[k]; };
    cur = build(idx); step(.001, 0, 0); cur.us.forEach((u) => { u.spin = .2; });
    const listed = (l) => (l.length < 2 ? 'cylinder ' : 'cylinders ') + span(l);
    // turbos of two sizes: who works at these revs, and why
    function stages() {
      const S = cur.S, a = S.at || [1500, 3250, 4200], r = st.r, H = S.high || 1;
      if (H < 2) return r < a[0] ? ['The small turbo works', 'Little gas flows, but the light wheels of the small turbo speed up fast.'] : r < a[1] ? ['Both turbos work', 'A flap sends more and more gas straight to the large one.'] : ['The large turbo takes over', 'The gas goes past the small one.'];
      if (S.lowAll) return r < a[1] ? ['One small turbo and both large ones work', 'The second small one waits for more gas.'] : ['All four turbos work', 'A flap lets gas through to the second small one.'];
      return r < a[0] ? ['The first small turbo works', 'The large one and the second small one wait for more gas.'] : r < a[1] ? ['The first small turbo and the large one work', 'The second small one waits for more gas.'] : ['All three turbos work', 'A flap lets gas through to the second small one.'];
    }
    // what happens at this moment, in words
    function says(order) {
      const S = cur.S, out = [], us = cur.us, ch = cur.chans.find((c) => c.id === st.ch), mates = ch ? cur.chans.filter((c) => c.unit === ch.unit) : [], W = S.kind === 'stages' ? stages() : null, fast = (order || st.merged > .6) && !st.sel;
      // more than one turbo: name the ones at work
      if (W) { const to = ch && (works(us[ch.unit]) ? us[ch.unit] : us.find((u) => u.o.role === 'low')); return fast ? [W[0] + '.', W[1]] : [st.now && ch ? 'Cylinder ' + st.now + ' pushes the ' + to.say + ' now.' : 'No puff at the turbine now. The wheel runs on.', W[0] + '. ' + W[1]]; }
      if (us.length > 1 && fast) out.push('Both turbos work: cylinders ' + us.map((u, i) => span(u.feed) + (i ? ' the ' : ' push the ') + u.short.toLowerCase() + ' one').join(', ') + '.'); else
      if (st.merged < .6 && order && !st.sel) out.push('The cylinders push in turn: ' + order.join(', ') + '.');
      else if (st.merged > .6 && !st.sel) out.push('The puffs now come so fast that they run into one stream.');
      else if (st.now && ch) out.push('Cylinder ' + st.now + ' pushes the ' + (us.length > 1 ? us[ch.unit].say : 'turbine') + ' now' + (mates.length > 1 ? ', through channel ' + ch.k + ' (' + listed(ch.list) + ').' : '.'));
      else out.push('No puff at the turbine now. The wheel runs on.');
      out.push(S.vanes ? (st.vane < .35 ? 'The vanes stand narrow. The gas hits the wheel fast.' : 'The vanes stand wide. There is gas enough.') : st.wg > .06 ? 'The flap is open. Part of the gas goes past the wheel.' : 'The flap is shut. All the gas goes through the wheel.'); return out;
    }
    const api = { cam, cams, sets, state: st, tint, step, follow, pick, says, look, weight, slow: () => !!part, /* moves the picture aside: for the words of the tour on the left, and for the controls below */ shift: (view, f, asp) => (asp < 1.25 || X.big || !main(view, f) ? [0, 0] : [part ? .13 : cur.us.length > 1 && view !== 'all' ? .08 : 0, view === 'all' ? .055 : cur.sets > 1 ? .085 : .06]), units: () => cur.us, channels: () => cur.chans, setup: () => cur.S, show: (b) => { shown = b; cur.B.group.visible = b; }, set(i) { if (i === idx || !sets[i]) return; idx = i; zoom = -1; drop(); cur = build(i); cur.B.group.visible = shown; pick(st.sel); step(.001, load, crank); }, index: () => idx, part(p) { part = p || ''; }, zoom(i) { zoom = i; }, works, group: () => cur.B.group, mats };
    return api;
  }

  // ---------- the turbos by name, for an engine with more than one: who feeds it, when it works, how fast its wheels turn. A press brings the camera close
  function roster(box, get) {
    let rows = [], who = null, at = -1; const mark = () => rows.forEach((r) => r.b.setAttribute('aria-pressed', r.i === at));
    return {
      draw() {
        const T3 = get().turbo, us = T3.units(); who = us; at = -1; rows = []; box.replaceChildren(); box.classList.toggle('none', us.length < 2); if (us.length < 2) return;
        const h = document.createElement('p'); h.className = 'mut'; h.textContent = us[0].o.role ? 'In the order they come in' : 'Which cylinders feed which turbo'; box.append(h);
        rows = us.map((u, i) => ({ u, i })).sort((p, q) => p.u.from - q.u.from || p.i - q.i).map(({ u, i }) => { const b = document.createElement('button'), t = document.createElement('b'), bar = document.createElement('i'), f = document.createElement('u'), n = document.createElement('span'); t.textContent = u.title; n.textContent = u.note; b.title = 'See it close'; bar.append(f); b.append(t, bar, n); b.addEventListener('click', () => { at = at === i ? -1 : i; get().turbo.zoom(at); get().turboPart(''); mark(); }); box.append(b); return { u, i, b, f, on: null }; }); mark();
      },
      far() { if (at < 0) return; at = -1; get().turbo.zoom(-1); mark(); },
      tick() { const T3 = get().turbo; if (T3.units() !== who) this.draw(); for (const r of rows) { const on = T3.works(r.u); if (on !== r.on) { r.on = on; r.b.classList.toggle('on', on); } r.f.style.transform = 'scaleX(' + clamp(on ? r.u.spin : r.u.spin * .5, .02, 1).toFixed(3) + ')'; } },
    };
  }
  // ---------- the stage of the engine page: what happens now, one cylinder alone, and the run of steps that follows the gas
  let ST = null;
  function stage(e, o) {
    const $ = (s) => document.querySelector(s), box = $('#tbx'); if (!box || !e.turbo) return null; if (ST) { ST.e = e; ST.again(); return ST; }
    const now = $('#tbnow'), flap = $('#tbflap'), run = $('#tbrun'), go = $('#tbgo'), dots = $('#tbdots'), title = $('#tbt'), text = $('#tbs'), bars = o.bars, order = o.order, mem = {}; let view = 'all', focus = '', at = -1, timer = 0, was = 0, lit = 0, sel = 0, kind = 0; const crewB = $('#tbu'), crew = crewB && roster(crewB, () => ST.e), side = () => { if (crewB) crewB.hidden = !own() || at >= 0 || crewB.classList.contains('none'); };
    const put = (el, k, v) => { if (mem[k] !== v) { mem[k] = v; el.textContent = v; } }, own = () => ['gas', 'turbo', 'cooler'].includes(view) || (view === 'all' && (focus === 'turbo' || focus === 'cooler'));
    const mark = () => { for (const [n, s] of bars) { s.d.classList.toggle('tb-sel', sel === n); s.d.classList.toggle('tb-dim', !!sel && sel !== n); s.d.setAttribute('aria-pressed', sel === n); } };
    const me = ST = {
      e, steps: () => o.steps[e2().index()] || o.steps[0],
      // a fresh picture or another number of turbos: the tour stays at the same step
      again() { tell(); if (crew) crew.draw(); side(); if (at >= 0) { const p = (o.steps[kind] || o.steps[0])[at], i = p ? me.steps().findIndex((q) => q.part === p.part) : at; me.go(i < 0 ? at : i); } kind = e2().index(); },
      view(v, f) { if (at >= 0 && v !== 'gas') me.stop(true); view = v; focus = f || ''; box.hidden = !own(); if (crew) { crew.far(); me.e.turboPart(at >= 0 ? me.steps()[at].part : ''); } side(); if (!own() && sel) pick(0); },
      /* deg: how fast the crank turns on the screen, in degrees a second */
      tick(deg) { const s = e2().state, quick = deg * order.length / 720 > 2.4, n = own() && !quick ? s.now : 0; if (n !== lit) { lit = n; for (const [c, b] of bars) b.d.classList.toggle('tb-now', c === n); } if (box.hidden) return; if (crewB && !crewB.hidden) crew.tick(); const t = performance.now(), L = e2().says(quick ? order : null); if (t - was < 260 && L[0].startsWith('No ')) return; was = t; put(now, 'a', L[0]); put(flap, 'b', L[1]); },
      go(i) { const S = me.steps(); if (i >= S.length) return me.stop(); i = Math.max(0, i); const q = S[i], first = at < 0; at = i; if (first) o.look('gas'); if (sel) pick(0); me.e.turboPart(q.part); o.speed(q.rev ? Math.round(o.idle + (o.top - o.idle) * q.rev) : o.idle); run.hidden = false; side(); go.textContent = 'Stop the tour'; go.setAttribute('aria-pressed', 'true'); title.textContent = q.name; text.textContent = q.text; dots.replaceChildren(...S.map((x, k) => { const b = document.createElement('button'); b.textContent = k + 1; b.title = x.name; b.setAttribute('aria-label', 'Step ' + (k + 1) + ', ' + x.name); if (k === i) b.setAttribute('aria-current', 'step'); b.onclick = () => me.go(k); return b; })); clearTimeout(timer); if (!o.calm) timer = setTimeout(() => me.go(at + 1), 10500); },
      stop(quiet) { clearTimeout(timer); at = -1; run.hidden = true; side(); go.textContent = 'Follow the gas'; go.setAttribute('aria-pressed', 'false'); me.e.turboPart(''); o.speed(o.idle); if (!quiet) o.look('gas'); },
    };
    const e2 = () => me.e.turbo, tell = () => (me.e.pick ? me.e.pick(sel) : e2().pick(sel)); function pick(n) { sel = sel === n ? 0 : n; tell(); mark(); if (sel && !own()) o.look('gas'); }
    for (const [n, s] of bars) { s.d.addEventListener('click', () => pick(n)); s.d.addEventListener('keydown', (k) => { if (k.key === 'Enter' || k.key === ' ') { k.preventDefault(); pick(n); } }); }
    go.addEventListener('click', () => (at < 0 ? me.go(0) : me.stop())); $('#tbprev').addEventListener('click', () => me.go(at - 1)); $('#tbnext').addEventListener('click', () => me.go(at + 1)); $('#tbstop').addEventListener('click', () => me.stop()); mark(); if (crew) crew.draw(); kind = e2().index(); return me;
  }
  // ---------- the section about the turbo: the same parts alone and larger, from low revs to full boost, and the steps in words
  function page(o) {
    const root = document.getElementById('turbo'), $ = (q) => root.querySelector(q), $$ = (q) => [...root.querySelectorAll(q)], text = (q, t) => { const n = $(q); if (n && n.textContent !== t) n.textContent = t; };
    const crewB = $('#tbpu'), crew = crewB && roster(crewB, () => api), rev = $('#tbrev'), runB = $('#tbprun'), kick = $('#tbkick'), bar = $('#tbboost'), slow = (r) => (o.calm ? 60 : 60 - 42 * clamp((r - o.idle) / Math.max(1, o.top - o.idle), 0, 1)); let api = null, set = o.set || 0, run = !o.calm, step = '', t0 = 0, was = 0, demo = 0;
    const words = () => { runB.textContent = run ? 'Stop' : 'Run'; text('#tbprpm', (+rev.value).toLocaleString('en-US')); text('#tbpslow', String(Math.round(slow(+rev.value)))); }, go = (v) => { if (v != null) rev.value = v; words(); if (api) api.run(run ? +rev.value : 0); };
    function tick(e) { const s = e.state(), T = e.turbo, now = performance.now(), sl = slow(s.rpm); e.setSlow(sl); bar.style.transform = 'scaleX(' + clamp(T.state.boost, 0, 1).toFixed(3) + ')'; if (now - was > 260) { was = now; const L = T.says(s.rpm / sl * 6 * o.order.length / 720 > 2.4 ? o.order : null); text('#tbpnow', L[0]); text('#tbpflap', L[1]); } if (crew && api) crew.tick();
      // the lag: the foot goes down again and again, and the boost follows a moment later
      if (demo && run && now - t0 > 5200) { t0 = now; demo = 3 - demo; go(demo === 1 ? o.idle : Math.round(o.top * .5 / 100) * 100); } }
    const show = (part, r) => { step = part; demo = part === 'lag' && !o.calm ? 1 : 0; t0 = performance.now(); if (api) api.turboPart(part === 'lag' ? '' : part); if (r != null) go(Math.round((o.idle + (o.top - o.idle) * r) / 100) * 100); };
    function start() { const old = $('#tbcanvas'), c = old.cloneNode(); c.classList.remove('go'); old.replaceWith(c); if (api) api.dispose(); api = window.Engine3D(c, o.spec, { only: 'turbo', slow: 60, calm: o.calm, angle: 200, onTick: tick, set }); api.view('turbo'); if (step && step !== 'lag') api.turboPart(step); go(); api.snap(); c.classList.add('go'); if (window.Again) window.Again('turbo', c, { drop: () => { api.dispose(); api = null; }, start }); }
    let io = null; function watch() { if (io) io.disconnect(); const box = $('[data-tbof="' + set + '"]'), arts = [...box.querySelectorAll('.wks')], pick = (a) => { arts.forEach((x) => x.setAttribute('aria-current', x === a)); if (a) show(a.dataset.lit, +a.dataset.rev); else if (step) show('', 0); }; io = new IntersectionObserver((l) => { const a = l.find((x) => x.isIntersecting); if (a) pick(a.target === $('#tbpanel') ? null : a.target); }, { rootMargin: '-38% 0px -56% 0px' }); io.observe($('#tbpanel')); arts.forEach((a) => { io.observe(a); a.querySelector('button').onclick = () => { pick(a); a.scrollIntoView({ behavior: o.calm ? 'auto' : 'smooth', block: 'center' }); }; }); }
    runB.addEventListener('click', () => { run = !run; demo = 0; go(); }); rev.addEventListener('input', () => { demo = 0; run = true; go(); });
    kick.addEventListener('click', () => { run = true; demo = 0; go(o.idle); setTimeout(() => { if (api) go(Math.round(o.top * .55 / 100) * 100); }, 900); }); words(); start(); watch();
    return { set(i) { set = i; if (api) { api.turbo.set(set); api.turboPart(''); step = ''; } watch(); } };
  }
  // how much slower than life the wheels turn on the screen when the real ones do `rpm`
  window.Turbo3D = { attach, stage, page, slowed: (rpm) => Math.round(rpm / (2.4 * 60) / 100) * 100 };
})();
