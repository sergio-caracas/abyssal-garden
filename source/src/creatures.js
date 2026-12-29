// ================================================================ the animals added in this fork
// clownfish, pufferfish, moray eel, squid, moon jellyfish, medusa, anemone, giant clam, sea snail
//
// Each kind is: a mesh builder here (mesh<Name>(q)), a vertex + fragment shader pair in W_CRE at the end of this file
// (vs<Name> / fs<Name>), 8 numbers per animal placed by makeWorld() in world.js, and one line in the KINDS table in main.js,
// which also culls them every frame and draws the near ones with the detailed mesh and the far ones with the simple one.
//
// q is the mesh quality: 2 = close up, 1 = close up on Low detail, 0 = the far version.
//
// Mesh conventions: swimmers face +x (nose at the +x end), +y is up; the ones that sit on a surface stand on y = 0 with +y the
// surface normal. A mesh is about one unit long or wide and the instance scale sets the real size.
//
// Vertex format (20 bytes): position, normal + weight, four extras
//   weight (-1..1)  how much the vertex moves with the animation; what that means is written at each mesh
//   part  (0..255)  which part of the animal (body, fin, eye...), so the shaders can treat them differently
//   u, v  (0..1)    a coordinate along and around (or across) the part, for painting patterns
//   id    (0..1)    a random number per strand, ray or spine, for giving each its own phase or shade

class CMesh {
  constructor() { this.p = []; this.w = []; this.x = []; this.i = []; }
  v(x, y, z, w = 0, part = 0, u = 0, v = 0, id = 0) { this.p.push(x, y, z); this.w.push(w); this.x.push(part, u, v, id); return this.p.length / 3 - 1; }
  tri(a, b, c) { this.i.push(a, b, c); }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  // rows x cols vertices from fn(i, j) -> [x, y, z, w, u, v, id]; wrap joins the last column to the first (a ring);
  // flip turns the faces round. Returns the grid of vertex numbers.
  grid(rows, cols, part, fn, wrap = false, flip = false) {
    const g = [];
    for (let i = 0; i < rows; i++) { const r = []; for (let j = 0; j < cols; j++) { const q = fn(i, j); r.push(this.v(q[0], q[1], q[2], q[3] || 0, part, q[4] || 0, q[5] || 0, q[6] || 0)); } g.push(r); }
    this.stitch(g, wrap, flip); return g;
  }
  stitch(g, wrap = false, flip = false) {
    const cols = g[0].length, n = wrap ? cols : cols - 1;
    for (let i = 0; i < g.length - 1; i++) for (let j = 0; j < n; j++) {
      const j2 = (j + 1) % cols, a = g[i][j], b = g[i][j2], c = g[i + 1][j2], d = g[i + 1][j];
      if (flip) this.quad(a, d, c, b); else this.quad(a, b, c, d);
    }
  }
  // close a ring of vertex numbers with a fan to a new centre vertex [x, y, z, w, u, v, id]
  fan(ring, c, part, flip = false) {
    const k = this.v(c[0], c[1], c[2], c[3] || 0, part, c[4] || 0, c[5] || 0, c[6] || 0), n = ring.length;
    for (let j = 0; j < n; j++) { const j2 = (j + 1) % n; if (flip) this.tri(ring[j2], ring[j], k); else this.tri(ring[j], ring[j2], k); }
    return k;
  }
  // round tube along the points pts; rad(k) radius at point k, wFn(k) weight; u runs along (0..1), v around; rounded tip
  tube(pts, rad, sides, part, wFn, id = 0, cap = true) {
    const rings = [], n = pts.length; let ux = 0.31, uy = 0.9, uz = 0.3;
    for (let k = 0; k < n; k++) {
      const p = pts[k], a = pts[max(k - 1, 0)], b = pts[min(k + 1, n - 1)];
      let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2]; const tl = hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
      let sx = uy * tz - uz * ty, sy = uz * tx - ux * tz, sz = ux * ty - uy * tx; const sl = hypot(sx, sy, sz) || 1; sx /= sl; sy /= sl; sz /= sl;
      ux = ty * sz - tz * sy; uy = tz * sx - tx * sz; uz = tx * sy - ty * sx;      // carried along, so the tube does not twist
      const r = rad(k), ring = [], w = wFn ? wFn(k) : 0;
      const u = p.length > 3 ? p[3] : k / (n - 1);                             // a point may bring its own u (unevenly spaced stations)
      for (let s = 0; s < sides; s++) { const an = s / sides * TAU; ring.push(this.v(p[0] + (sx * cos(an) + ux * sin(an)) * r, p[1] + (sy * cos(an) + uy * sin(an)) * r, p[2] + (sz * cos(an) + uz * sin(an)) * r, w, part, u, s / sides, id)); }
      rings.push(ring);
      if (cap && k === n - 1) this.fan(ring, [p[0] + tx * r * 0.8, p[1] + ty * r * 0.8, p[2] + tz * r * 0.8, w, 1, 0, id], part);
    }
    this.stitch(rings, true);
    return rings;
  }
  // -> { vb: 20 bytes per vertex, ib, nv }; normals are area-weighted, so vertices shared between faces come out smooth
  build() {
    const n = this.p.length / 3, P = this.p, I = this.i, N = new Float32Array(n * 3);
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      for (const k of [a, b, c]) { N[k] += nx; N[k + 1] += ny; N[k + 2] += nz; }
    }
    const vb = new ArrayBuffer(n * 20), dv = new DataView(vb);
    for (let k = 0; k < n; k++) {
      const nx = N[k * 3], ny = N[k * 3 + 1], nz = N[k * 3 + 2], l = hypot(nx, ny, nz) || 1, o = k * 20;
      dv.setFloat32(o, P[k * 3], true); dv.setFloat32(o + 4, P[k * 3 + 1], true); dv.setFloat32(o + 8, P[k * 3 + 2], true);
      dv.setInt8(o + 12, round(nx / l * 127)); dv.setInt8(o + 13, round(ny / l * 127)); dv.setInt8(o + 14, round(nz / l * 127)); dv.setInt8(o + 15, round(clamp(this.w[k], -1, 1) * 127));
      dv.setUint8(o + 16, clamp(round(this.x[k * 4]), 0, 255));
      for (let j = 1; j < 4; j++) dv.setUint8(o + 16 + j, round(clamp(this.x[k * 4 + j], 0, 1) * 255));
    }
    return { vb, ib: new Uint32Array(I), nv: n };
  }
}

// a smooth curve through the numbers ys at the places xs (Catmull-Rom), read at x; xs must rise
function curve(xs, ys, x) {
  const n = xs.length; let i = 0; while (i < n - 2 && x > xs[i + 1]) i++;
  const t = clamp((x - xs[i]) / (xs[i + 1] - xs[i]), 0, 1), y0 = ys[max(i - 1, 0)], y1 = ys[i], y2 = ys[i + 1], y3 = ys[min(i + 2, n - 1)];
  const m1 = (y2 - y0) / (xs[i + 1] - xs[max(i - 1, 0)]) * (xs[i + 1] - xs[i]), m2 = (y3 - y1) / (xs[min(i + 2, n - 1)] - xs[i]) * (xs[i + 1] - xs[i]);
  return (2 * t * t * t - 3 * t * t + 1) * y1 + (t * t * t - 2 * t * t + t) * m1 + (-2 * t * t * t + 3 * t * t) * y2 + (t * t * t - t * t) * m2;
}
const pick = (q, hi, mid, lo) => (q > 1 ? hi : q > 0 ? mid : lo);

// ---------------------------------------------------------------- anemone
// parts: 0 column, 1 oral disc, 2 tentacles. weight: how much it sways (0 at the foot, 1 at the tentacle tips).
// u on a tentacle runs from its root to its tip, id is a random number per tentacle. The disc is at y = .55; vsAnem stretches
// the column and the tentacles differently for each animal, so one mesh gives squat bubble-tips and tall long-armed ones alike.
function meshAnemone(q) {
  rseed(260);
  const m = new CMesh(), seg = pick(q, 18, 12, 8);
  // column from the flared foot (a little under the ground) up to the collar, then in over the disc to the mouth
  const prof = q ? [[0.6, -0.07], [0.57, 0.0], [0.48, 0.05], [0.41, 0.15], [0.375, 0.29], [0.39, 0.41], [0.46, 0.5], [0.5, 0.535], [0.47, 0.555], [0.36, 0.56], [0.22, 0.552], [0.09, 0.535], [0.03, 0.5]]
    : [[0.6, -0.07], [0.46, 0.06], [0.38, 0.3], [0.5, 0.53], [0.36, 0.56], [0.05, 0.52]];
  const disc = q ? 8 : 3;                                    // from this ring on it is the oral disc
  const mk = (i0, i1, part) => m.grid(i1 - i0 + 1, seg, part, (i, j) => { const [r, h] = prof[i0 + i], a = j / seg * TAU; return [cos(a) * r, h, sin(a) * r, 0.3 * sstep(0, 0.5, h), sstep(-0.07, 0.56, h), j / seg, 0]; }, true, true);
  mk(0, disc, 0);
  const d = mk(disc, prof.length - 1, 1);
  m.fan(d[d.length - 1], [0, 0.49, 0, 0.3, 1, 0, 0], 1, true);
  // tentacles: spread over the disc by the golden angle, the outer ones leaning out more
  const n = pick(q, 36, 24, 14), sides = pick(q, 5, 4, 3);
  const ST = pick(q, [0, 0.2, 0.4, 0.6, 0.76, 0.88, 0.95, 1], [0, 0.3, 0.6, 0.85, 1], [0, 0.5, 1]);   // stations along an arm, closer together toward the bulb
  const thick = (s) => (0.054 * (1 - 0.5 * s) + (q ? 0.026 * exp(-pow((s - 0.9) / 0.1, 2)) : 0)) * (s > 0.9 ? sqrt(max(1 - pow((s - 0.9) / 0.1, 2), 0.2)) : 1);
  for (let j = 0; j < n; j++) {
    const f = (j + 0.5) / n, rad = 0.13 + 0.34 * sqrt(f), a = j * 2.39996 + rr(-0.15, 0.15), lean = 0.12 + 0.95 * sqrt(f) + rr(-0.1, 0.1), len = rr(0.5, 0.7) * (0.82 + 0.18 * f), id = rnd();
    const dx = cos(a), dz = sin(a), curl = rr(-0.45, 0.45), sag = rr(0.14, 0.3) * (0.4 + lean);
    const pts = ST.map((s) => { const out = rad + sin(lean) * len * s + 0.12 * s * s, up = 0.545 + cos(lean) * len * s - sag * s * s, c = curl * s * s * 0.3; return [dx * out - dz * c, up, dz * out + dx * c, s]; });
    m.tube(pts, (k) => thick(ST[k]), sides, 2, (k) => 0.3 + 0.7 * ST[k], id);
  }
  return m;
}

// ---------------------------------------------------------------- giant clam
// Stands on its hinge with the opening upward, the way the real ones sit. parts: 0 shell, 1 mantle (the flesh across the gape).
// Shell: u runs along the hinge (0..1), v from the hinge up to the lip, weight = which valve (+1 the +z one, -1 the other);
// vsClam swings each valve about the hinge line (the x axis). Mantle: built for a shut shell (a strip along the lips);
// weight = where across the gape (-1..1), and vsClam spreads it to fill the gape as the shell opens.
function clamLip(u) { return 0.5 * pow(max(sin(PI * u), 0), 0.55) * (1 + 0.14 * cos(TAU * 4 * u + PI)); }   // height of the scalloped lip above the hinge
function meshClam(q) {
  const m = new CMesh(), nu = pick(q, 28, 18, 10), nt = pick(q, 9, 6, 3);
  for (const s of [1, -1]) {
    m.grid(nt + 1, nu + 1, 0, (i, j) => {
      const t = i / nt, u = j / nu, e = pow(max(sin(PI * u), 0), 0.4), fold = cos(TAU * 4 * u + PI);
      const x = (u - 0.5) * (0.6 + 0.42 * pow(t, 0.6)), y = clamLip(u) * pow(t, 0.9);
      const z = s * (0.25 * pow(sin(PI * pow(t, 0.72)), 0.85) * e * (1 + 0.24 * fold * t) + 0.004);
      return [x, y, z, s, u, t, 0];
    }, false, s < 0);
  }
  const mu = pick(q, 24, 14, 8), mv = pick(q, 8, 4, 2);
  m.grid(mv + 1, mu + 1, 1, (i, j) => {
    const v = i / mv * 2 - 1, u = 0.07 + 0.86 * j / mu;
    return [(u - 0.5) * 0.98, clamLip(u) * 0.9, v * 0.01, v, u, i / mv, 0];
  });
  return m;
}

// ---------------------------------------------------------------- sea snail
// parts: 0 shell, 1 body (foot and head), 2 the two feelers. Shell: u runs along the spiral from the tip to the opening,
// v round the tube (v = .5 is the side that faces the spiral's axis, the seam between the whorls). weight: 1 on the feelers.
function meshSnail(q) {
  const m = new CMesh(), N = pick(q, 84, 48, 20), sides = pick(q, 10, 7, 5), turns = 4.1, grow = Math.log(1.95) * turns;
  let A = [-0.42, 0.88, 0.2]; const al = hypot(...A); A = A.map((c) => c / al);                     // the spiral's axis: up, leaning back and a little to one side
  let U = [A[1], -A[0], 0]; const ul = hypot(...U); U = U.map((c) => c / ul);                       // two directions across the axis
  const V = [A[1] * U[2] - A[2] * U[1], A[2] * U[0] - A[0] * U[2], A[0] * U[1] - A[1] * U[0]];
  const ringAt = (s) => {
    const g = exp(grow * (s - 1)), th = s * turns * TAU + 2.2, rho = 0.2 * g, rt = 0.185 * g, h = 0.5 * (1 - g);
    const er = [0, 1, 2].map((k) => U[k] * cos(th) + V[k] * sin(th)), c = [0, 1, 2].map((k) => A[k] * h + er[k] * rho);
    return { c, er, rt };
  };
  const rings = [];
  for (let i = 0; i <= N; i++) {
    const s = i / N, { c, er, rt } = ringAt(s), ring = [];
    for (let k = 0; k < sides; k++) { const ph = k / sides * TAU, a = cos(ph) * rt, b = sin(ph) * rt * 1.18; ring.push(m.v(c[0] + er[0] * a + A[0] * b, c[1] + er[1] * a + A[1] * b, c[2] + er[2] * a + A[2] * b, 0, 0, s, k / sides, 0)); }
    rings.push(ring);
  }
  m.stitch(rings, true);
  const e = ringAt(1); m.fan(rings[N], [e.c[0], e.c[1], e.c[2], 0, 1, 0.5, 1], 0);                  // the opening, closed by a dark lid
  let lo = 1e9, cx = 0; for (let k = 0; k < m.p.length; k += 3) { lo = min(lo, m.p[k + 1]); cx += m.p[k]; }
  cx /= m.p.length / 3;
  for (let k = 0; k < m.p.length; k += 3) { m.p[k] += -0.06 - cx; m.p[k + 1] += 0.05 - lo; }       // rest the shell on the foot, a little behind the middle
  // the body: a long flat foot with a head lobe in front
  const X = [0.5, 0.46, 0.36, 0.2, 0, -0.2, -0.38, -0.5], Hh = [0.02, 0.075, 0.1, 0.095, 0.09, 0.08, 0.055, 0.015], Wd = [0.03, 0.09, 0.13, 0.15, 0.16, 0.14, 0.09, 0.02];
  const st = pick(q, 12, 8, 5), ar = pick(q, 10, 8, 6), xs = X.map((_, i) => i);
  m.grid(st + 1, ar, 1, (i, j) => { const f = i / st * (X.length - 1), a = j / ar * TAU, y = sin(a) * curve(xs, Hh, f); return [curve(xs, X, f), max(y, -0.004), cos(a) * curve(xs, Wd, f), 0, i / st, j / ar, 0]; }, true);
  if (q) for (const s of [-1, 1]) m.tube([[0.4, 0.07, s * 0.05], [0.47, 0.14, s * 0.075], [0.53, 0.2, s * 0.1], [0.57, 0.25, s * 0.115]], (k) => 0.022 - 0.004 * k, 4, 2, (k) => k / 3, s * 0.5 + 0.5);
  return m;
}

// two unit vectors across n
function perp2(n) {
  let t = abs(n[1]) < 0.9 ? [n[2], 0, -n[0]] : [1, 0, 0]; const l = hypot(...t); t = t.map((c) => c / l);
  return [t, [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]]];
}
// a small dome (an eye) of radius r at c, bulging along n: u runs from 0 in the middle to 1 at the edge
function dome(m, c, n, r, part, id = 0, w = 0) {
  const l = hypot(...n), d = n.map((k) => k / l), [t1, t2] = perp2(d), rings = [], seg = 8;
  for (const [f, h] of [[1, 0], [0.8, 0.5], [0.45, 0.85]]) {
    const ring = []; for (let s = 0; s < seg; s++) { const a = s / seg * TAU, x = cos(a) * r * f, y = sin(a) * r * f; ring.push(m.v(c[0] + t1[0] * x + t2[0] * y + d[0] * r * h, c[1] + t1[1] * x + t2[1] * y + d[1] * r * h, c[2] + t1[2] * x + t2[2] * y + d[2] * r * h, w, part, f, s / seg, id)); }
    rings.push(ring);
  }
  m.stitch(rings, true); m.fan(rings[2], [c[0] + d[0] * r, c[1] + d[1] * r, c[2] + d[2] * r, w, 0, 0, id], part);
}

// ---------------------------------------------------------------- corals: brain coral, sea fan, red cushion coral
// They sit on a surface like the anemones (y = 0 is the surface, +y its normal) and stay put; only the fan sways.

// Brain coral: a lumpy dome, wider than high, its foot a little under the surface. u = from the top (0) to the foot (1),
// v = round it. The maze of grooves is painted by the shader (fsBrain).
function meshBrain(q) {
  const m = new CMesh(), rows = pick(q, 16, 10, 5), cols = pick(q, 28, 16, 8);
  m.grid(rows, cols, 0, (i, j) => {
    const t = i / (rows - 1), a = j / cols * TAU, el = t * 1.75;                  // from the top down past the widest part
    const lump = 1 + 0.07 * sin(a * 3 + el * 4.1) + 0.05 * sin(a * 5 - el * 6.3 + 1.7) + 0.04 * cos(a * 2 + 2.2);
    return [cos(a) * sin(el) * lump, cos(el) * 0.62 * lump - 0.12, sin(a) * sin(el) * lump, 0, t, j / cols, 0];
  }, true);
  return m;
}
// Sea fan: a flat fan standing in the x-y plane (x across, y up from its foot), a little dished. u = how far out from the
// foot (0..1), v = across the fan (0..1); weight = how far out, for the sway. The lattice of branches is cut out of this
// sheet by the shader (fsFan), so the mesh stays small.
function meshFan(q) {
  const m = new CMesh(), rows = pick(q, 8, 6, 3), cols = pick(q, 13, 9, 5);
  m.grid(rows, cols, 0, (i, j) => {
    const t = i / (rows - 1), s = j / (cols - 1), a = (s - 0.5) * 2.3;              // 66 degrees to either side
    const r = 0.06 + 0.94 * t * (1 - 0.12 * pow(abs(s - 0.5) * 2, 3) + 0.05 * sin(s * 17) * t);   // a slightly uneven edge
    return [sin(a) * r, cos(a) * r - 0.04, 0.10 * t * t * cos(a * 1.4) - 0.03, t, t, s, 0];
  });
  return m;
}
// Red cushion coral: a low lumpy cushion. u = from the top (0) to the rim (1), v = round it. The rim is carried under the
// seat (the lower third of the shape is inside the rock), so that on a curved boulder no edge is left standing in the water.
function meshCushion(q) {
  const m = new CMesh(), rows = pick(q, 10, 7, 4), cols = pick(q, 18, 12, 6);
  m.grid(rows, cols, 0, (i, j) => {
    const t = i / (rows - 1), a = j / cols * TAU, el = t * 2.25;
    // the lumps go round it only as often as the columns can carry: 12 columns cannot draw 7 lumps without tearing the outline
    const bump = 0.16 * sin(a * 3 + 0.6) * sin(el * 2.2) + (cols >= 16 ? 0.10 * sin(a * 5 + el * 3) : 0) + 0.08 * cos(a * 2 - 1.1);
    const lump = 1 + bump;
    // weight slot: 1 on the top of a lump, towards 0 in the hollows between lumps and down at the rim (the shader shades by it)
    const open = clamp(0.62 + bump * 1.9, 0, 1) * clamp(1.25 - t * 1.05, 0, 1);
    return [cos(a) * sin(el) * lump, cos(el) * 0.62 * lump - 0.14, sin(a) * sin(el) * lump, open, t, j / cols, 0];
  }, true);
  return m;
}

// ---------------------------------------------------------------- clownfish
// parts: 0 body, 1 tail fin, 2 dorsal fin, 3 anal fin, 4 pelvic fins, 5 pectoral fins, 6 eyes.
// weight: how much the swimming wave moves the vertex (0 at the nose, 1 behind the tail). Body: u runs from nose to tail,
// v round it. Fins: u from the root to the edge, v along the fin.
const CLOWN = { X: [0.5, 0.47, 0.42, 0.34, 0.24, 0.12, 0, -0.12, -0.22, -0.3, -0.36, -0.41], H: [0.012, 0.062, 0.108, 0.158, 0.196, 0.216, 0.212, 0.19, 0.15, 0.105, 0.07, 0.052], W: [0.01, 0.042, 0.072, 0.097, 0.112, 0.116, 0.108, 0.092, 0.07, 0.048, 0.032, 0.022] };
// the body of a fish given as stations B (X falling from the nose): half height and half width at x
function fishAt(B, x) {
  const n = B.X.length, ks = B.X.map((_, i) => i); let lo = 0, hi = n - 1;
  for (let k = 0; k < 24; k++) { const f = (lo + hi) / 2; if (curve(ks, B.X, f) > x) lo = f; else hi = f; }
  return [curve(ks, B.H, lo), curve(ks, B.W, lo)];
}
function meshClown(q) {
  const m = new CMesh(), B = CLOWN, n = B.X.length, ks = B.X.map((_, i) => i), st = pick(q, 20, 13, 7), ar = pick(q, 14, 10, 6);
  const wave = (x) => pow(sstep(0.35, -0.66, x), 1.3);
  const g = m.grid(st + 1, ar, 0, (i, j) => { const f = i / st * (n - 1), x = curve(ks, B.X, f), a = j / ar * TAU, s = sin(a); return [x, curve(ks, B.H, f) * s * (s < 0 ? 0.95 : 1), curve(ks, B.W, f) * cos(a), wave(x), i / st, j / ar, 0]; }, true);
  m.fan(g[0], [0.508, 0, 0, 0, 0, 0, 0], 0, true); m.fan(g[st], [-0.415, 0, 0, wave(-0.415), 1, 0, 0], 0);
  const fr = pick(q, 3, 2, 1), fa = pick(q, 8, 5, 3);                              // fin rows (root to edge) and columns (along)
  // tail: a rounded fan behind the stalk
  m.grid(fr + 1, fa + 1, 1, (i, j) => { const r = i / fr, an = (j / fa * 2 - 1) * 1.15, x = mix(-0.4, -0.4 - 0.25 * cos(an * 0.75), r), y = mix(0.045 * (j / fa * 2 - 1), 0.26 * sin(an), r); return [x, y, 0, wave(x), r, j / fa, 0]; });
  // back fin: a spiny front lobe and a soft rear lobe with a notch between them
  const da = pick(q, 12, 8, 4);
  m.grid(fr + 1, da + 1, 2, (i, j) => { const r = i / fr, v = j / da, x = mix(0.27, -0.31, v), top = fishAt(B, x)[0], hD = (0.03 + 0.085 * exp(-pow((x - 0.14) / 0.09, 2)) + 0.105 * exp(-pow((x + 0.15) / 0.1, 2))) * pow(sin(PI * v), 0.4); return [x - 0.035 * r, top * 0.96 + hD * r, 0, wave(x), r, v, 0]; });
  // anal fin
  m.grid(fr + 1, fa + 1, 3, (i, j) => { const r = i / fr, v = j / fa, x = mix(-0.04, -0.31, v), bot = fishAt(B, x)[0] * 0.95, hA = 0.11 * pow(sin(PI * v), 0.5); return [x - 0.04 * r, -bot * 0.96 - hA * r, 0, wave(x), r, v, 0]; });
  if (q) for (const s of [-1, 1]) {
    // pelvic fins: two narrow blades under the chest; pectoral fins: round paddles on the sides, just behind the gills
    m.grid(fr + 1, 3, 4, (i, j) => { const r = i / fr, v = j / 2; return [0.15 - 0.05 * v - 0.13 * r, -0.185 - 0.13 * r + 0.02 * v * r, s * (0.035 + 0.035 * r)]; });
    m.grid(fr + 1, 5, 5, (i, j) => { const r = i / fr, v = j / 4, an = (v * 2 - 1) * 0.9, w0 = fishAt(B, 0.24)[1]; return [0.25 - r * 0.17 * cos(an * 0.6), -0.035 + 0.045 * (v * 2 - 1) + r * 0.11 * sin(an), s * (w0 * 0.96 + r * 0.1), 0, r, v, s * 0.5 + 0.5]; });
    const [eh, ew] = fishAt(B, 0.385); dome(m, [0.385, eh * 0.42, s * ew * 0.86], [0.25, 0.25, s], 0.036, 6);
  }
  return m;
}

// ---------------------------------------------------------------- pufferfish
// parts: 0 body, 1 spines, 2 tail, back and anal fins, 3 pectoral fins, 4 eyes.
// weight: 1 on a spine's tip (it stands up when the fish inflates), on a fin how much it flutters (0 at the root).
// id: the body's radius under the vertex, measured from the middle (x = .05) and divided by .6. vsPuffer blows every part
// up from the middle by the same rule, so fins, eyes and spines ride on the swelling skin.
const PUFF = { X: [0.5, 0.485, 0.43, 0.34, 0.2, 0.05, -0.1, -0.24, -0.34, -0.42, -0.47], H: [0.03, 0.1, 0.17, 0.23, 0.265, 0.275, 0.25, 0.19, 0.12, 0.07, 0.045], W: [0.03, 0.1, 0.165, 0.215, 0.25, 0.26, 0.235, 0.18, 0.11, 0.06, 0.035] };
function meshPuffer(q) {
  rseed(230);
  const m = new CMesh(), B = PUFF, n = B.X.length, ks = B.X.map((_, i) => i), st = pick(q, 20, 13, 7), ar = pick(q, 16, 12, 7);
  const surf = (f, a) => { const s = sin(a); return [curve(ks, B.X, f), curve(ks, B.H, f) * s * (s < 0 ? 1.08 : 0.92) - 0.015, curve(ks, B.W, f) * cos(a)]; };
  const rid = (p) => hypot(p[0] - 0.05, p[1] + 0.015, p[2]) / 0.6;
  const outAt = (f, a) => {                                                      // the skin's outward normal there, from two neighbours
    const p = surf(f, a), pu = surf(f + 0.05, a), pv = surf(f, a + 0.06);
    let nx = (pu[1] - p[1]) * (pv[2] - p[2]) - (pu[2] - p[2]) * (pv[1] - p[1]), ny = (pu[2] - p[2]) * (pv[0] - p[0]) - (pu[0] - p[0]) * (pv[2] - p[2]), nz = (pu[0] - p[0]) * (pv[1] - p[1]) - (pu[1] - p[1]) * (pv[0] - p[0]);
    const l = hypot(nx, ny, nz) || 1, sg = nx * (p[0] - 0.05) + ny * p[1] + nz * p[2] < 0 ? -1 : 1;
    return [nx * sg / l, ny * sg / l, nz * sg / l];
  };
  const g = m.grid(st + 1, ar, 0, (i, j) => { const p = surf(i / st * (n - 1), j / ar * TAU); return [p[0], p[1], p[2], 0, i / st, j / ar, rid(p)]; }, true);
  m.fan(g[0], [0.505, -0.015, 0, 0, 0, 0, 0.76], 0, true); m.fan(g[st], [-0.475, -0.015, 0, 0, 1, 0, 0.87], 0);
  if (q) for (let k = 0; k < (q > 1 ? 80 : 44); k++) {                           // spines: everywhere but the face and the tail
    const f = rr(1.7, n - 3.2), a = rnd() * TAU, p = surf(f, a), d = outAt(f, a), [t1, t2] = perp2(d), id = rid(p), e = 0.012, ring = [];
    for (let s = 0; s < 3; s++) { const b = s / 3 * TAU, c = cos(b) * e, w = sin(b) * e; ring.push(m.v(p[0] + t1[0] * c + t2[0] * w, p[1] + t1[1] * c + t2[1] * w, p[2] + t1[2] * c + t2[2] * w, 0, 1, 0, 0, id)); }
    const tip = m.v(p[0] + d[0] * 0.01 - 0.03, p[1] + d[1] * 0.01, p[2] + d[2] * 0.01, 1, 1, 1, 0, id);   // at rest the spine lies back along the skin
    for (let s = 0; s < 3; s++) m.tri(ring[s], ring[(s + 1) % 3], tip);
  }
  const fr = pick(q, 2, 2, 1), fa = pick(q, 6, 4, 2);
  m.grid(fr + 1, fa + 1, 2, (i, j) => { const r = i / fr, an = (j / fa * 2 - 1) * 1.1; return [mix(-0.465, -0.465 - 0.2 * cos(an * 0.7), r), mix(0.04 * (j / fa * 2 - 1), 0.17 * sin(an), r) - 0.015, 0, r, r, j / fa, 0.86]; });   // tail
  for (const s of [1, -1]) m.grid(fr + 1, fa + 1, 2, (i, j) => { const r = i / fr, v = j / fa, x = mix(-0.2, -0.36, v), a = s * PI / 2, p = surf(7.3 + v * 1.2, a); return [p[0] - 0.05 * r, p[1] + s * 0.12 * r * pow(sin(PI * (0.15 + 0.85 * v)), 0.6), 0, r, r, v, rid(p)]; });   // back fin and anal fin
  if (q) for (const s of [-1, 1]) {
    const pr = surf(4.1, s > 0 ? -0.12 : PI + 0.12), idp = rid(pr);
    m.grid(fr + 1, 5, 3, (i, j) => { const r = i / fr, v = j / 4, an = (v * 2 - 1) * 1.0; return [pr[0] - r * 0.13 * cos(an * 0.5), pr[1] + 0.05 * (v * 2 - 1) + r * 0.13 * sin(an), pr[2] + s * r * 0.15, r, r, v, idp]; });   // pectoral fin
    const a = s > 0 ? 0.62 : PI - 0.62, c = surf(2.75, a); dome(m, c, outAt(2.75, a), 0.055, 4, rid(c));
  }
  return m;
}

// ---------------------------------------------------------------- moray eel
// Lies along -x with the tip of the snout at x = 0, 2.6 units long; y = 0 is the line of the mouth. The outline is given
// above that line, below it and across (EEL_T, EEL_B, EEL_W at the places EEL_X along the animal): a blunt, deep snout, the
// swell of the jaw muscles behind the eye, a head about as deep as the body, a body a little deeper than wide that flattens
// into the tail. (The first version was a round tube with a thin pointed head and wide-open jaws: a beak, not a moray. A
// later one had a body with its fin fold 2.3 times as tall as its head: a ribbon with a small tip.)
// parts: 0 body, upper head and the two tube nostrils, 1 lower jaw, 2 inside of the mouth, 3 the eyes. The fin fold is not a separate
// sheet (that showed as a pale flat strip stuck on the back) but a ridge of the body itself: the skin's top line is raised
// from the nape to the tail tip, its bottom line from the tail tip forward to the vent. weight: 1 on the lower jaw and on
// the floor of the mouth (they swing about the hinge, across the body at x = -EEL_MOUTH). u runs from the snout to the tail
// tip, v round the body (0 on the +z side, .25 on top, .75 below).
const EEL_LEN = 2.6, EEL_MOUTH = 0.21;
const EEL_X = [0, 0.012, 0.03, 0.06, 0.1, 0.15, 0.21, 0.3, 0.42, 0.6, 1.3, 2.0, 2.4, 2.56, 2.6];
const EEL_T = [0.018, 0.042, 0.054, 0.063, 0.071, 0.084, 0.098, 0.108, 0.102, 0.094, 0.088, 0.066, 0.04, 0.018, 0.005];
const EEL_B = [0.014, 0.03, 0.039, 0.046, 0.052, 0.061, 0.072, 0.084, 0.086, 0.084, 0.08, 0.06, 0.036, 0.016, 0.005];
const EEL_W = [0.018, 0.034, 0.045, 0.053, 0.06, 0.07, 0.08, 0.086, 0.078, 0.07, 0.062, 0.04, 0.02, 0.008, 0.003];
function meshEel(q) {
  const m = new CMesh(), base = pick(q, 16, 8, 8);
  // angles round the body: evenly spaced, plus (on the near meshes) one close on either side of straight up and straight down,
  // so the fin fold that is raised there is a thin fleshy ridge and not a roof
  const ANG = []; for (let j = 0; j < base; j++) ANG.push(j / base * TAU);
  if (q) { const d = (q > 1 ? 9 : 13) * PI / 180; ANG.push(PI / 2 - d, PI / 2 + d, 3 * PI / 2 - d, 3 * PI / 2 + d); }
  ANG.sort((a, b) => a - b);
  const n = ANG.length, at = (a) => ANG.findIndex((x) => abs(x - a) < 1e-6), iTop = at(PI / 2), iPi = at(PI), iBot = at(3 * PI / 2);
  const sec = (x) => [curve(EEL_X, EEL_T, x), curve(EEL_X, EEL_B, x), curve(EEL_X, EEL_W, x)];
  // the fin fold: one fleshy ridge from the nape along the back, round the tip of the tail and forward along the belly to the vent
  const finUp = (x) => 0.03 * sstep(0.3, 0.62, x) * (1 - 0.3 * sstep(1.9, 2.6, x)), finDown = (x) => 0.022 * sstep(1.2, 1.5, x) * (1 - 0.05 * sstep(1.9, 2.6, x));
  // a point of the skin at x along the animal, at the j-th angle round it: [x, y, z, u, v]
  const pt = (x, j, drop = 0) => {
    const [T, B, W] = sec(x), a = ANG[j % n], sn = sin(a);
    return [-x, (sn >= 0 ? T : B) * sn + (j % n === iTop ? finUp(x) : j % n === iBot ? -finDown(x) : 0) - drop, W * cos(a), x / EEL_LEN, j === n ? 1 : a / TAU];
  };
  // stations: close together over the head, the last one of the mouth exactly on the hinge
  const head = pick(q, [0, 0.012, 0.03, 0.06, 0.1, 0.15, 0.21], [0, 0.02, 0.06, 0.13, 0.21], [0, 0.09, 0.21]), nb = pick(q, 32, 18, 9), xs = head.slice();
  for (let k = 1; k <= nb; k++) xs.push(EEL_MOUTH + (EEL_LEN - EEL_MOUTH) * pow(k / nb, 1.25));
  const hI = head.length - 1;
  // the body from the hinge back: whole rings, closed by the tip of the tail fin
  const rings = [];
  for (let k = hI; k < xs.length; k++) { const ring = []; for (let j = 0; j < n; j++) { const p = pt(xs[k], j); ring.push(m.v(p[0], p[1], p[2], 0, 0, p[3], p[4], 0)); } rings.push(ring); }
  m.stitch(rings, true); m.fan(rings[rings.length - 1], [-EEL_LEN - 0.03, 0, 0, 0, 1, 0, 0], 0);
  // the head in front of the hinge: an upper half and a lower half (the jaw), each closed by the roof or the floor of the mouth
  const back = [];
  for (const lower of [0, 1]) {
    const arcs = [], roof = [], j0 = lower ? iPi : 0, j1 = lower ? n : iPi;
    for (let k = 0; k <= hI; k++) {
      const arc = [], x = xs[k], [T, B, W] = sec(x);
      for (let j = j0; j <= j1; j++) {
        if (k === hI) arc.push(rings[0][j % n]);                                   // joins the first whole ring
        else { const p = pt(x, j, lower ? 0.003 : 0); arc.push(m.v(p[0], p[1], p[2], lower, lower, p[3], p[4], 0)); }
      }
      arcs.push(arc);
      // across the mouth: from one corner over an arched middle to the other (v runs 0..1 across, so the teeth can be painted along both edges)
      const sgn = lower ? -1 : 1, e0 = lower ? W : -W, row = [];
      for (let c = 0; c <= 2; c++) { const f = c / 2, z = mix(e0, -e0, f) * 0.93, y = sgn * (lower ? B : T) * 0.34 * sin(PI * f) * sstep(0, 0.07, x) - (lower ? 0.003 : 0); row.push(m.v(-x, y, z, k < hI ? lower : 0, 2, x / EEL_LEN, f, 0)); }
      roof.push(row);
    }
    m.stitch(arcs, false); m.stitch(roof, false, true); back.push(roof[hI]);
  }
  m.stitch([back[0], back[1].slice().reverse()], false);                           // the back of the mouth, so nobody looks down the throat into the hollow body
  // the eyes: small domes that stand out from the sides of the head, so they show from in front too (painted flat on the
  // skin, the face seen head-on was a blank oval). part 3; u = how far from the middle of the eye (0..1)
  {
    const EX = 0.1, EY = 0.04, [T, , W] = sec(EX), sn = EY / T, cs = sqrt(1 - sn * sn), R = 0.0125, seg = pick(q, 10, 7, 5);
    const nl = hypot(cs / W, sn / T), ny = sn / T / nl, nz = cs / W / nl;          // the skin's normal there (in the y-z plane)
    for (const sg of [1, -1]) {
      const at = (a, r, h) => [-EX + cos(a) * r * R, EY + sin(a) * r * R * nz + ny * h, sg * (W * cs - sin(a) * r * R * ny + nz * h)];
      const g = (q ? [1, 0.72, 0.4] : [1, 0.5]).map((r) => { const ring = []; for (let j = 0; j < seg; j++) { const c = at(j / seg * TAU, r, -0.003 + 0.008 * sqrt(1 - r * r)); ring.push(m.v(c[0], c[1], c[2], 0, 3, r, j / seg, 0)); } return ring; });
      m.stitch(g, true, sg < 0); const c = at(0, 0, 0.0055); m.fan(g[g.length - 1], [c[0], c[1], c[2], 0, 0, 0, 0], 3, sg < 0);
    }
  }
  // the two front nostrils: short tubes that stand out from the tip of the snout
  if (q) for (const sg of [1, -1]) m.tube([[-0.018, 0.03, sg * 0.016, 0], [-0.008, 0.035, sg * 0.019, 0], [0.003, 0.038, sg * 0.022, 0]], () => 0.0032, q > 1 ? 5 : 3, 0, null, 0);
  return m;
}

// ---------------------------------------------------------------- squid
// Swims mantle tip first: the tip is at x = .62, the arms trail at -x. parts: 0 mantle, 1 the two fins, 2 head, 3 arms,
// 4 the two long tentacles, 5 eyes. weight: mantle 1 (it squeezes with every jet), head .3, fins 0 at the root to 1 at the
// edge, arms and tentacles 0 at the root to 1 at the tip. id: a number per arm.
function meshSquid(q) {
  rseed(240);
  const m = new CMesh(), st = pick(q, 14, 9, 5), ar = pick(q, 14, 10, 6);
  const MX = [0.62, 0.585, 0.5, 0.38, 0.22, 0.06, -0.06, -0.13], MR = [0.006, 0.036, 0.066, 0.092, 0.106, 0.102, 0.09, 0.08], ks = MX.map((_, i) => i);
  const mr = (x) => { let lo = 0, hi = MX.length - 1; for (let k = 0; k < 24; k++) { const f = (lo + hi) / 2; if (curve(ks, MX, f) > x) lo = f; else hi = f; } return curve(ks, MR, lo); };
  const g = m.grid(st + 1, ar, 0, (i, j) => { const f = i / st * (MX.length - 1), a = j / ar * TAU, r = curve(ks, MR, f); return [curve(ks, MX, f), r * sin(a) * 0.9, r * cos(a), 1, i / st, j / ar, 0]; }, true);
  m.fan(g[0], [0.63, 0, 0, 1, 0, 0, 0], 0, true);
  const fa = pick(q, 12, 7, 3), fr = pick(q, 3, 2, 1);
  for (const s of [1, -1]) m.grid(fr + 1, fa + 1, 1, (i, j) => { const r = i / fr, v = j / fa, x = mix(0.58, 0.08, v), wf = 0.1 * pow(sin(PI * pow(v, 0.75)), 0.7); return [x, 0.004, s * (mr(x) * 0.95 + wf * r), r, r, v, 0]; }, false, s < 0);
  const HX = [-0.12, -0.16, -0.21, -0.26, -0.3], HR = [0.072, 0.078, 0.086, 0.074, 0.05], hs_ = pick(q, 6, 4, 2), kh = HX.map((_, i) => i);
  const hg = m.grid(hs_ + 1, ar, 2, (i, j) => { const f = i / hs_ * 4, a = j / ar * TAU, r = curve(kh, HR, f); return [curve(kh, HX, f), r * sin(a) * 0.92, r * cos(a), 0.3, i / hs_, j / ar, 0]; }, true);
  m.fan(hg[hs_], [-0.31, 0, 0, 0.3, 1, 0, 0], 2);
  if (q) for (const s of [-1, 1]) dome(m, [-0.21, 0.012, s * 0.078], [0, 0.15, s], 0.042, 5, 0, 0.3);
  const asd = pick(q, 5, 4, 3), ast = pick(q, 7, 4, 2);
  for (let j = 0; j < 8; j++) {                                                  // eight arms, held together in a cone
    const a = j / 8 * TAU + PI / 8, len = rr(0.36, 0.44), id = rnd(), pts = [];
    for (let k = 0; k <= ast; k++) { const s = k / ast, r = 0.04 * (1 - s) + 0.012 * s + 0.02 * sin(PI * s); pts.push([-0.29 - s * len, sin(a) * r, cos(a) * r]); }
    m.tube(pts, (k) => 0.021 * (1 - 0.8 * k / ast), asd, 3, (k) => k / ast, id);
  }
  for (const s of [-1, 1]) {                                                     // two long tentacles with a club at the end
    const tst = pick(q, 9, 5, 2), pts = [];
    for (let k = 0; k <= tst; k++) { const f = k / tst; pts.push([-0.29 - f * 0.68, -0.02 - 0.02 * sin(PI * f), s * (0.03 + 0.02 * sin(PI * f))]); }
    m.tube(pts, (k) => { const f = k / tst; return 0.011 + 0.011 * exp(-pow((f - 0.88) / 0.1, 2)) - 0.006 * f; }, asd, 4, (k) => k / tst, s * 0.5 + 0.5);
  }
  return m;
}

// ---------------------------------------------------------------- moon jellyfish
// The bell's axis is +y, its rim at y = 0 with radius 1. parts: 0 the bell's outer skin, 1 its inner skin (the four horseshoe
// organs and the canals are painted on it), 2 the fringe of fine tentacles round the rim (a ribbon: the strands are painted),
// 3 the four frilly mouth arms. weight: bell 0 at the top to 1 at the rim (the beat pulls the rim in); fringe and arms 0 at
// the root to 1 at the free end (they follow late). Bell: u = radius (0..1), v = angle / 2 pi. Fringe and arms: u down, v across.
function meshMoon(q) {
  const m = new CMesh(), seg = pick(q, 36, 24, 12), rg = pick(q, 9, 6, 4);
  const R = [0, 0.2, 0.4, 0.6, 0.78, 0.92, 1.0], Y = [0.36, 0.352, 0.32, 0.262, 0.18, 0.08, -0.01];
  const bell = (inner) => (i, j) => {
    const rr_ = pow(i / rg, 0.85), a = j / seg * TAU, lap = 1 + 0.035 * cos(8 * a) * sstep(0.8, 1, rr_);
    const r = rr_ * lap * (inner ? 0.985 : 1), y = curve(R, Y, rr_) - (inner ? 0.075 * (1 - rr_ * rr_) + 0.012 : 0);
    return [cos(a) * r, y, sin(a) * r, rr_, rr_, j / seg, 0];
  };
  m.grid(rg + 1, seg, 0, bell(0), true, true);
  m.grid(rg + 1, seg, 1, bell(1), true, false);
  m.grid(pick(q, 3, 2, 2), seg, 2, (i, j) => { const u = i / pick(q, 2, 1, 1), a = j / seg * TAU, r = 1 - 0.03 * u; return [cos(a) * r, -0.01 - 0.27 * u, sin(a) * r, u, u, j / seg, 0]; }, true);
  const al = pick(q, 8, 5, 3);
  for (let k = 0; k < 4; k++) m.grid(al + 1, 3, 3, (i, j) => {
    const u = i / al, a = k / 4 * TAU + 0.4, c = j - 1, out = 0.05 + 0.2 * sin(u * 2.2), tw = a + PI / 2 + u * 1.6, wid = 0.075 * (1 - 0.5 * u) * (1 + 0.5 * sin(u * 19 + k)) * abs(c);
    return [cos(a) * out + cos(tw) * wid * c, 0.2 - u * 0.62 - abs(c) * 0.03 * sin(u * 23 + k), sin(a) * out + sin(tw) * wid * c, u, u, j / 2, k / 4];
  });
  return m;
}

// ---------------------------------------------------------------- medusa (a large deep-water jellyfish)
// parts: 0 outer skin of the bell, 1 inner skin, 2 the dark stomach seen through the bell, 3 the long tentacles, 4 the four
// frilled mouth arms. weights and u, v as for the moon jellyfish; id: a number per tentacle or arm.
function meshMedusa(q) {
  rseed(251);
  const m = new CMesh(), seg = pick(q, 32, 20, 12), rg = pick(q, 8, 6, 4);
  const R = [0, 0.22, 0.45, 0.66, 0.83, 0.94, 1.0], Y = [0.95, 0.93, 0.85, 0.7, 0.5, 0.27, 0.02];
  const bell = (inner) => (i, j) => {
    const rr_ = pow(i / rg, 0.8), a = j / seg * TAU, rib = 1 + 0.035 * cos(16 * a) * sstep(0.15, 0.7, rr_);
    const r = rr_ * rib * (inner ? 0.9 : 1), y = curve(R, Y, rr_) - (inner ? 0.09 * (1 - rr_ * rr_) + 0.02 : 0);
    return [cos(a) * r, y, sin(a) * r, rr_, rr_, j / seg, 0];
  };
  m.grid(rg + 1, seg, 0, bell(0), true, true);
  m.grid(rg + 1, seg, 1, bell(1), true, false);
  const cs = pick(q, 7, 5, 3), ca = pick(q, 12, 8, 6);                            // the stomach: an egg hanging in the middle
  m.grid(cs + 1, ca, 2, (i, j) => { const f = i / cs, a = j / ca * TAU, r = 0.25 * sin(PI * f); return [cos(a) * r, 0.78 - 0.56 * f, sin(a) * r, 0.2, f, j / ca, 0]; }, true, true);
  const nt = pick(q, 16, 12, 8), ts = pick(q, 10, 6, 3), tsd = pick(q, 4, 3, 3);
  for (let j = 0; j < nt; j++) {
    const a = j / nt * TAU + rr(-0.05, 0.05), len = rr(2.2, 3.4), id = rnd(), pts = [];
    for (let k = 0; k <= ts; k++) { const s = k / ts; pts.push([cos(a) * (0.97 + 0.1 * s), 0.01 - s * len, sin(a) * (0.97 + 0.1 * s)]); }
    m.tube(pts, (k) => 0.018 * (1 - 0.7 * k / ts), tsd, 3, (k) => k / ts, id, false);
  }
  const al = pick(q, 14, 8, 4), ac = pick(q, 4, 2, 2);
  for (let k = 0; k < 4; k++) m.grid(al + 1, ac + 1, 4, (i, j) => {
    const u = i / al, a = k / 4 * TAU + 0.4, c = j / ac * 2 - 1, out = 0.08 + 0.16 * sin(u * 2.4), tw = a + PI / 2 + u * 2.2, wid = (0.16 * (1 - 0.65 * u) + 0.02) * (1 + 0.3 * sin(u * 26 + k) * abs(c));
    return [cos(a) * out + cos(tw) * wid * c, 0.24 - u * 1.75 - abs(c) * 0.05 * sin(u * 31 + k * 2), sin(a) * out + sin(tw) * wid * c, u, u, j / ac, k / 4];
  });
  return m;
}

// ---------------------------------------------------------------- grey reef shark, hammerhead, barracuda
// Swimmers of the open water; one unit long with the nose at x = +.5, like the other fish.
// parts: 0 body, 1 tail fin, 2 back fins, 3 anal and pelvic fins, 5 pectoral fins, 6 eyes, 7 the hammerhead's hammer.
// weight: how much the swimming wave moves the vertex (0 at the nose, 1 at the tip of the tail).
// Body: u runs from nose to tail, v round it (.25 = the back, .75 = the belly). id is the shade: 0 on the belly line, 1 on
// the back line; the shaders turn it into the dark back and the pale belly. Fins: u from the root to the tip, v from the
// leading to the trailing edge, id = the shade of the skin the fin grows from.
//
// A fish's body from stations B: X (falling from the nose), H half height, W half width, and optionally Y, the height of its
// middle line, and F, how flat its underside is (0 round .. 1). jut(x) pushes the lower half forward (an underslung jaw).
function fishBody(m, B, st, ar, wave, jut) {
  const n = B.X.length, ks = B.X.map((_, i) => i), at = (A, f) => (A ? curve(ks, A, f) : 0);
  const g = m.grid(st + 1, ar, 0, (i, j) => {
    const f = i / st * (n - 1), x = curve(ks, B.X, f), a = j / ar * TAU, s = sin(a), c = cos(a), fl = at(B.F, f);
    const sy = s < 0 ? s * (1 - 0.3 * fl) : s, cz = s < 0 ? Math.sign(c) * pow(abs(c), 1 - 0.45 * fl) : c;   // squarer below
    return [x + (jut && s < 0 ? jut(x) * -s : 0), at(B.Y, f) + curve(ks, B.H, f) * sy, curve(ks, B.W, f) * cz, wave(x), i / st, j / ar, 0.5 + 0.5 * s];
  }, true);
  const x0 = B.X[0], x1 = B.X[n - 1];
  m.fan(g[0], [x0 + 0.004, B.Y ? B.Y[0] : 0, 0, wave(x0), 0, 0, 0.5], 0, true);
  m.fan(g[st], [x1 - 0.004, B.Y ? B.Y[n - 1] : 0, 0, wave(x1), 1, 0, 0.5], 0);
  return g;
}
// height of the back (s = 1) or the belly (s = -1) line of the body B at x
function fishEdge(B, x, s) {
  const n = B.X.length, ks = B.X.map((_, i) => i); let lo = 0, hi = n - 1;
  for (let k = 0; k < 24; k++) { const f = (lo + hi) / 2; if (curve(ks, B.X, f) > x) lo = f; else hi = f; }
  const fl = B.F ? curve(ks, B.F, lo) : 0;
  return (B.Y ? curve(ks, B.Y, lo) : 0) + curve(ks, B.H, lo) * s * (s < 0 ? 1 - 0.3 * fl : 1);
}
// A fin from fn(r, v) -> [x, y, z, weight] (r: root 0 .. tip 1; v: leading edge 0 .. trailing edge 1). With some thickness it
// is two skins pushed apart along `out` by th(r, v), meeting at the edges (ids[0] is the shade of the skin on the side `out`
// points to, ids[1] of the other); thin = one sheet.
function finBlade(m, part, rows, cols, fn, out, th, ids, thin) {
  for (const s of thin ? [0] : [1, -1]) m.grid(rows + 1, cols + 1, part, (i, j) => {
    const r = i / rows, v = j / cols, p = fn(r, v), t = s * th(r, v);
    return [p[0] + out[0] * t, p[1] + out[1] * t, p[2] + out[2] * t, p[3], r, v, ids[s < 0 ? 1 : 0]];
  }, false, s < 0);
}
// a fin shape between a root line (r0 at its leading end, r1 at its trailing end) and a tip: the leading edge bulges
// forward by `lead`, the trailing edge is hollowed by `hollow` (both along the direction `fw`), and `sweep` bends the
// spread from root to tip so the fin can keep a broad base
const finShape = (r0, r1, tip, fw, lead, hollow, wave) => (r, v) => {
  const bx = mix(r0[0], r1[0], v), by = mix(r0[1], r1[1], v), bz = mix(r0[2], r1[2], v), e = pow(r, 0.9);
  const k = sin(PI * r) * ((1 - v) * lead + v * hollow), x = mix(bx, tip[0], e) + fw[0] * k, y = mix(by, tip[1], e) + fw[1] * k, z = mix(bz, tip[2], e) + fw[2] * k;
  return [x, y, z, wave(x)];
};
const finThick = (t0) => (r, v) => t0 * pow(1 - r, 0.8) * pow(max(sin(PI * v), 0), 0.6);

const SHARK = { X: [0.5, 0.488, 0.462, 0.42, 0.36, 0.28, 0.18, 0.06, -0.06, -0.17, -0.26, -0.33, -0.385],
  H: [0.004, 0.016, 0.03, 0.044, 0.057, 0.068, 0.075, 0.072, 0.061, 0.046, 0.031, 0.02, 0.014],
  W: [0.006, 0.024, 0.04, 0.052, 0.06, 0.064, 0.063, 0.056, 0.045, 0.032, 0.021, 0.013, 0.009],
  Y: [-0.012, -0.011, -0.008, -0.004, 0, 0.002, 0.003, 0.003, 0.003, 0.004, 0.006, 0.009, 0.012],
  F: [0.9, 0.9, 0.85, 0.75, 0.6, 0.45, 0.3, 0.2, 0.1, 0, 0, 0, 0] };
const HAMMER = { X: [0.468, 0.455, 0.43, 0.39, 0.33, 0.25, 0.15, 0.04, -0.08, -0.19, -0.27, -0.335, -0.385],
  H: [0.008, 0.02, 0.03, 0.041, 0.054, 0.066, 0.073, 0.07, 0.059, 0.044, 0.03, 0.019, 0.013],
  W: [0.02, 0.034, 0.04, 0.045, 0.052, 0.058, 0.059, 0.053, 0.042, 0.03, 0.02, 0.012, 0.008],
  Y: [-0.006, -0.006, -0.005, -0.003, 0, 0.002, 0.003, 0.003, 0.003, 0.004, 0.006, 0.009, 0.012],
  F: [0.9, 0.9, 0.85, 0.75, 0.6, 0.45, 0.3, 0.2, 0.1, 0, 0, 0, 0] };
const CUDA = { X: [0.5, 0.485, 0.455, 0.41, 0.35, 0.27, 0.17, 0.05, -0.08, -0.2, -0.29, -0.355, -0.4],
  H: [0.004, 0.012, 0.021, 0.031, 0.041, 0.05, 0.056, 0.058, 0.054, 0.044, 0.031, 0.02, 0.016],
  W: [0.003, 0.009, 0.016, 0.023, 0.03, 0.037, 0.042, 0.043, 0.039, 0.031, 0.021, 0.013, 0.01] };

// the fins every shark has: tail with a long upper lobe, two back fins, anal fin, a pair of pelvic fins, a pair of pectoral
// fins. dH: height of the first back fin, dX: where its leading edge leaves the back, pL: how far the pectoral fins reach.
function sharkFins(m, B, q, wave, dH, dX, pL) {
  const thin = !q, R = pick(q, 5, 3, 2), C = pick(q, 4, 3, 2), Z = [0, 0, 1], top = (x) => fishEdge(B, x, 1), bot = (x) => fishEdge(B, x, -1);
  // tail: the upper lobe sweeps up and back to the tip of the animal, the lower lobe is half as long
  finBlade(m, 1, R, C, finShape([-0.352, 0.024, 0], [-0.402, 0.004, 0], [-0.5, 0.168, 0], [-0.55, 0.83, 0], 0.014, -0.026, wave), Z, finThick(0.0075), [0.9, 0.9], thin);
  finBlade(m, 1, max(R - 1, 2), max(C - 1, 2), finShape([-0.356, -0.004, 0], [-0.402, 0.004, 0], [-0.452, -0.088, 0], [-0.4, -0.9, 0], 0.01, -0.012, wave), Z, finThick(0.0065), [0.6, 0.6], thin);
  // first back fin: tall, swept back, hollow behind
  finBlade(m, 2, R, C, finShape([dX, top(dX) - 0.006, 0], [dX - 0.125, top(dX - 0.125) - 0.004, 0], [dX - 0.15, top(dX - 0.1) + dH, 0], [0.75, 0.3, 0], 0.016, 0.03, wave), Z, finThick(0.0085), [1, 1], thin);
  if (q) {
    // second back fin and anal fin, small, near the tail; pelvic fins under the belly
    finBlade(m, 2, 2, 2, finShape([-0.222, top(-0.222) - 0.003, 0], [-0.262, top(-0.262) - 0.002, 0], [-0.285, top(-0.26) + 0.032, 0], [0.7, 0.3, 0], 0.004, 0.008, wave), Z, finThick(0.004), [1, 1], false);
    finBlade(m, 3, 2, 2, finShape([-0.236, bot(-0.236) + 0.003, 0], [-0.272, bot(-0.272) + 0.002, 0], [-0.296, bot(-0.27) - 0.03, 0], [0.7, -0.3, 0], 0.004, 0.008, wave), Z, finThick(0.004), [0.3, 0.3], false);
    for (const s of [-1, 1]) finBlade(m, 3, 2, 2, finShape([-0.085, bot(-0.085) + 0.012, s * 0.03], [-0.14, bot(-0.14) + 0.01, s * 0.024], [-0.165, bot(-0.14) - 0.03, s * 0.062], [0.8, -0.2, 0], 0.004, 0.01, wave), [0, 0.8, s * 0.6], finThick(0.004), s > 0 ? [0.35, 0.2] : [0.2, 0.35], false);
  }
  // pectoral fins: long stiff blades behind the gills, swept back and drooping
  for (const s of [-1, 1]) {
    const w0 = fishAt(B, 0.2)[1], y0 = bot(0.2) * 0.55, w1 = fishAt(B, 0.105)[1], y1 = bot(0.105) * 0.6;
    finBlade(m, 5, R, C, finShape([0.215, y0, s * w0 * 0.86], [0.105, y1, s * w1 * 0.84], [0.215 - pL * 0.86, y0 - pL * 0.46, s * (w0 + pL * 0.64)], [0.85, 0.1, s * 0.3], 0.018, 0.034, () => 0), [0.08, 0.92, s * 0.38], finThick(0.008), [0.85, 0.2], thin);
  }
}
// eyes: small domes on the sides
function fishEyes(m, x, y, z, r, nx, ny) { for (const s of [-1, 1]) dome(m, [x, y, s * z], [nx, ny, s], r, 6); }

function meshShark(q) {
  const m = new CMesh(), B = SHARK, wave = (x) => pow(sstep(0.36, -0.5, x), 1.5);
  fishBody(m, B, pick(q, 26, 16, 8), pick(q, 16, 10, 6), wave);
  sharkFins(m, B, q, wave, 0.118, 0.125, 0.2);
  if (q) fishEyes(m, 0.432, fishEdge(B, 0.432, 1) * 0.1, fishAt(B, 0.432)[1] * 0.93, 0.0085, 0.2, 0.15);
  return m;
}
function meshHammer(q) {
  const m = new CMesh(), B = HAMMER, wave = (x) => pow(sstep(0.36, -0.5, x), 1.5);
  fishBody(m, B, pick(q, 24, 15, 8), pick(q, 14, 10, 6), wave);
  sharkFins(m, B, q, wave, 0.152, 0.15, 0.15);
  // the hammer: a flat wing across the front of the head, swept back a little at its ends, with a notch in the middle of its
  // leading edge. u runs along it from one end to the other, v round its section, id is the shade as on the body.
  const ns = pick(q, 14, 10, 6), na = pick(q, 10, 8, 6), HW = 0.136;
  const sec = (s) => {                                // one section of the wing: middle x, y, half chord, half thickness
    const a = abs(s), end = sqrt(max(1 - pow(a, 7), 0.1));                     // the ends are rounded off
    return [0.466 - 0.042 * pow(a, 1.7) - 0.006 * exp(-pow(s / 0.09, 2)) - 0.004 * exp(-pow((a - 0.52) / 0.1, 2)), -0.006 + 0.003 * a, (0.031 * (1 - 0.3 * a * a) + 0.003) * end, (0.0115 * (1 - 0.45 * pow(a, 1.5)) + 0.003) * end];
  };
  const g = m.grid(ns + 1, na, 7, (i, j) => { const s = i / ns * 2 - 1, c = sec(s), a = j / na * TAU, sn = sin(a); return [c[0] + c[2] * cos(a), c[1] + c[3] * sn * (sn < 0 ? 0.75 : 1), s * HW, 0, i / ns, j / na, 0.5 + 0.5 * sn]; }, true, true);
  const e0 = sec(-1), e1 = sec(1);
  m.fan(g[0], [e0[0], e0[1], -HW - 0.004, 0, 0, 0, 0.5], 7); m.fan(g[ns], [e1[0], e1[1], HW + 0.004, 0, 1, 0, 0.5], 7, true);
  if (q) for (const s of [-1, 1]) dome(m, [e1[0] + 0.006, e1[1], s * (HW + 0.001)], [0.25, 0.05, s], 0.0095, 6);
  return m;
}
// barracuda: long and thin, the lower jaw sticking out beyond the upper, two small back fins far apart, a large forked
// tail. Its fins are thin sheets (light comes through them).
function meshCuda(q) {
  const m = new CMesh(), B = CUDA, wave = (x) => pow(sstep(0.3, -0.5, x), 1.4), Z = [0, 0, 1], no = () => 0;
  const top = (x) => fishEdge(B, x, 1), bot = (x) => fishEdge(B, x, -1);
  fishBody(m, B, pick(q, 22, 14, 8), pick(q, 12, 8, 6), wave, (x) => 0.02 * sstep(0.36, 0.5, x));
  const R = pick(q, 3, 2, 1), C = pick(q, 3, 2, 2);
  for (const s of [1, -1]) finBlade(m, 1, R, C, finShape([-0.372, s * 0.017, 0], [-0.43, 0, 0], [-0.5, s * 0.122, 0], [-0.5, s * 0.86, 0], 0.014, -0.012, wave), Z, no, [0.5 + 0.4 * s, 0], true);
  if (q) {
    finBlade(m, 2, 2, 2, finShape([0.1, top(0.1) - 0.003, 0], [0.04, top(0.04) - 0.002, 0], [0.03, top(0.05) + 0.05, 0], [0.8, 0.2, 0], 0.004, 0.012, wave), Z, no, [1, 0], true);
    finBlade(m, 2, 2, 2, finShape([-0.17, top(-0.17) - 0.003, 0], [-0.235, top(-0.235) - 0.002, 0], [-0.25, top(-0.2) + 0.046, 0], [0.8, 0.2, 0], 0.004, 0.012, wave), Z, no, [1, 0], true);
    finBlade(m, 3, 2, 2, finShape([-0.18, bot(-0.18) + 0.003, 0], [-0.24, bot(-0.24) + 0.002, 0], [-0.255, bot(-0.21) - 0.044, 0], [0.8, -0.2, 0], 0.004, 0.012, wave), Z, no, [0.2, 0], true);
    for (const s of [-1, 1]) {
      finBlade(m, 3, 2, 2, finShape([0.09, bot(0.09) + 0.006, s * 0.014], [0.05, bot(0.05) + 0.005, s * 0.012], [0.03, bot(0.06) - 0.03, s * 0.028], [0.8, -0.2, 0], 0.003, 0.006, wave), Z, no, [0.2, 0], true);
      const w0 = fishAt(B, 0.25)[1];
      finBlade(m, 5, 2, 2, finShape([0.262, -0.006, s * w0 * 0.97], [0.254, -0.04, s * w0 * 0.9], [0.178, -0.046, s * (w0 + 0.022)], [0.8, 0.2, 0], 0.004, 0.008, no), Z, no, [0.45, 0], true);
    }
    fishEyes(m, 0.398, 0.008, fishAt(B, 0.398)[1] * 0.9, 0.0135, 0.15, 0.1);
  }
  return m;
}

// What the world generator (makeWorld) hands to the barracudas' steering (cudaUpdate in main.js). groups: for each group
// its middle c, the places where its fish may hang (spots: open water), which of them are joined by a straight line through
// open water (links[i] = the spots that can be reached from spot i), and the boulders near it as x, y, z, radius (rocks: the
// collision bricks only know the terrain rock). home[i] = [group, spot] of barracuda i (group -1: it stays where it is).
const CUDA_NAV = { groups: [], home: [] };



// ---------------------------------------------------------------- crab
// Faces +x (eyes and claws in front), walks sideways along z, stands on y = 0; the carapace is one unit wide, so the
// instance scale is the width of the shell in metres. parts: 0 carapace, 1 the eight walking legs, 2 the two claws,
// 3 eye stalks, 4 eyes.
// Carapace: u runs from the back edge to the front edge, v round it (0 at the +z rim, .25 on top, .5 at the other rim, .75
// underneath). Legs: u from the body to the tip (the joints are at about .33 and .67), weight 0 at the body and 1 at the tip
// (vsCrab steps the tip and lets the rest follow), id = (leg number + .5) / 8, legs 0..3 on the +z side from front to back,
// 4..7 on the other side. Claws: u from the shoulder (0) over the elbow (.3) and the wrist (.55) to the end of the palm (.8)
// and on to the finger tips (1); weight = u; id .25 on the +z claw and .75 on the other, plus .1 on the finger that moves.
const CRAB_LEGX = [0.17, 0.06, -0.06, -0.18], CRAB_LEGDX = [0.2, 0.07, -0.08, -0.24];
function meshCrab(q) {
  const m = new CMesh(), st = pick(q, 10, 7, 4), ar = pick(q, 14, 10, 6);
  const XS = [0, 1, 2, 3, 4, 5, 6], CX = [-0.33, -0.25, -0.1, 0.08, 0.2, 0.29, 0.335], HW = [0.13, 0.3, 0.43, 0.5, 0.45, 0.3, 0.15], HT = [0.03, 0.1, 0.15, 0.16, 0.13, 0.08, 0.03];
  const g = m.grid(st + 1, ar, 0, (i, j) => {
    const f = i / st * 6, a = j / ar * TAU, s = sin(a), c = cos(a), hw = curve(XS, HW, f), ht = curve(XS, HT, f);
    const y = 0.17 + (s > 0 ? ht * pow(s, 0.8) : 0.05 * s * (0.4 + 0.6 * ht / 0.16));               // domed above, nearly flat underneath
    return [curve(XS, CX, f), y, hw * c * (1 - 0.1 * max(s, 0)), 0, i / st, j / ar, 0];
  }, true);
  m.fan(g[0], [-0.345, 0.17, 0, 0, 0, 0.25, 0], 0); m.fan(g[st], [0.35, 0.165, 0, 0, 1, 0.25, 0], 0, true);
  const sides = pick(q, 5, 4, 3);
  for (let k = 0; k < 8; k++) {                                                                      // walking legs: body, knee (held high), shin, tip on the ground
    const s = k < 4 ? 1 : -1, j = k % 4, x0 = CRAB_LEGX[j], dx = CRAB_LEGDX[j], rch = 0.94 - 0.05 * abs(j - 1.2);
    const P = [[x0, 0.16, s * 0.33, 0], [x0 + dx * 0.35, 0.34, s * 0.64, 0.33], [x0 + dx * 0.75, 0.15, s * (rch - 0.08), 0.67], [x0 + dx, 0, s * rch, 1]];
    const pts = q ? P : [P[0], P[1], P[3]], R = q ? [0.04, 0.034, 0.024, 0.008] : [0.04, 0.032, 0.01];
    m.tube(pts, (i) => R[i], sides, 1, (i) => pts[i][3], (k + 0.5) / 8, q > 0);
  }
  for (const s of [1, -1]) {                                                                         // claws: arm, palm, a fixed finger and one that opens
    const id = s > 0 ? 0.25 : 0.75, cs = pick(q, 6, 5, 3);
    const arm = [[0.24, 0.17, s * 0.3, 0], [0.4, 0.21, s * 0.5, 0.3], [0.56, 0.18, s * 0.4, 0.55], [0.66, 0.17, s * 0.31, 0.68], [0.75, 0.17, s * 0.25, 0.8]];
    if (!q) { m.tube([arm[0], arm[1], arm[4], [0.9, 0.17, s * 0.18, 1]], (i) => [0.045, 0.05, 0.065, 0.012][i], cs, 2, (i) => [0, 0.3, 0.8, 1][i], id, false); continue; }
    m.tube(arm, (i) => [0.042, 0.048, 0.052, 0.075, 0.07][i], cs, 2, (i) => arm[i][3], id);
    m.tube([[0.74, 0.145, s * 0.255, 0.8], [0.84, 0.14, s * 0.2, 0.9], [0.93, 0.15, s * 0.16, 1]], (i) => [0.04, 0.028, 0.008][i], 4, 2, (i) => 0.8 + 0.1 * i, id);
    m.tube([[0.74, 0.2, s * 0.25, 0.8], [0.84, 0.215, s * 0.195, 0.9], [0.925, 0.185, s * 0.155, 1]], (i) => [0.034, 0.024, 0.007][i], 4, 2, (i) => 0.8 + 0.1 * i, id + 0.1);
  }
  if (q) for (const s of [1, -1]) {                                                                  // eyes on short stalks
    m.tube([[0.31, 0.21, s * 0.11], [0.335, 0.3, s * 0.125]], () => 0.02, 4, 3, (i) => i, s * 0.5 + 0.5, false);
    dome(m, [0.335, 0.3, s * 0.125], [0.25, 1, s * 0.15], 0.036, 4, s * 0.5 + 0.5, 1);
  }
  return m;
}
// two directions across a surface normal n, the same pair surfFrame() in the shaders starts from: used for a crab's home
// ground by makeWorld (which measures how far it can run each way) and by crabUpdate in main.js (which moves it)
const CRAB_RAYS = 12;                       // in how many directions round its home a crab's ground is measured (crabRays in world.js)
function planeBasis(n) {
  let t = abs(n[1]) > 0.99 ? [1, 0, 0] : [n[1] * 0 - n[2] * 1, n[2] * 0 - n[0] * 0, n[0] * 1 - n[1] * 0]; const l = hypot(t[0], t[1], t[2]); t = [t[0] / l, t[1] / l, t[2] / l];
  return [t, [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]]];
}

// ---------------------------------------------------------------- abalone
// A low ear-shaped shell lying on y = 0, one unit long, the front at +x. parts: 0 shell (outside), 1 the lip turned under
// (mother-of-pearl), 2 the foot showing round the edge, 3 the feelers of its fringe.
// Shell: u runs round the shell (0 at the front, .25 at the +z side), v from the tip of the spiral (0) out to the rim (1);
// the row of breathing holes is painted by fsAbalone along v = .8 on the +z side, where the mesh has a low ridge.
// weight: on the foot 1 at its outer edge, on a feeler 0 at its root and 1 at its tip; id: a random number per feeler.
const ABA_APEX = [-0.27, 0.07];                                                                      // the spiral's tip: towards the back, a little to one side
function abaRim(a) { return [0.5 * cos(a) + 0.02 * cos(2 * a), 0.365 * sin(a) * (1 + 0.08 * cos(a))]; }   // the outline: an oval, blunter at the back
function meshAbalone(q) {
  rseed(240);
  const m = new CMesh(), seg = pick(q, 18, 14, 8), nr = pick(q, 7, 5, 3);
  const at = (a, r) => { const e = abaRim(a), k = pow(r, 0.9); return [ABA_APEX[0] + (e[0] - ABA_APEX[0]) * k, ABA_APEX[1] + (e[1] - ABA_APEX[1]) * k]; };
  const hgt = (a, r) => 0.035 + 0.2 * (1 - pow(r, 2.3)) + 0.035 * exp(-pow(r / 0.2, 2)) + 0.014 * exp(-pow((r - 0.8) / 0.07, 2)) * sstep(-0.1, 0.25, sin(a)) * sstep(1.05, 0.6, a / PI);
  const g = m.grid(nr, seg, 0, (i, j) => { const r = mix(0.16, 1, i / (nr - 1)), a = j / seg * TAU, p = at(a, r); return [p[0], hgt(a, r), p[1], 0, j / seg, r, 0]; }, true, true);
  m.fan(g[0], [ABA_APEX[0], hgt(0, 0), ABA_APEX[1], 0, 0, 0, 0], 0);
  if (q) {
    m.grid(2, seg, 1, (i, j) => { const a = j / seg * TAU, p = at(a, i ? 0.9 : 1); return [p[0], i ? 0.012 : 0.035, p[1], 0, j / seg, i, 0]; }, true, true);   // the lip, turned under
    m.grid(3, seg, 2, (i, j) => {                                                                    // the foot: a frilled skirt showing under the rim
      const a = j / seg * TAU, e = abaRim(a), k = [0.86, 1.07, 1.1][i] * (i ? 1 + 0.025 * cos(a * 9) : 1);
      return [e[0] * k, [0.045, 0.034, 0][i], e[1] * k, i ? 1 : 0, j / seg, i / 2, 0];
    }, true);
    const nf = pick(q, 14, 9, 0);
    for (let k = 0; k < nf; k++) {                                                                   // feelers, longer and closer together at the front
      const a = (k < 2 ? (k ? 0.22 : -0.22) : (k - 2 + rr(0.2, 0.8)) / (nf - 2) * TAU * 0.86 + 0.45), e = abaRim(a), len = k < 2 ? 0.21 : rr(0.07, 0.13);
      const nx = e[0] / hypot(e[0], e[1] * 1.6), nz = e[1] * 1.6 / hypot(e[0], e[1] * 1.6);
      m.tube([[e[0] * 1.03, 0.028, e[1] * 1.03], [e[0] * 1.03 + nx * len * 0.55, 0.03 + len * 0.2, e[1] * 1.03 + nz * len * 0.55], [e[0] * 1.03 + nx * len, 0.03 + len * 0.08, e[1] * 1.03 + nz * len]], (i) => 0.012 - i * 0.004, 3, 3, (i) => i / 2, rnd(), false);   // thin, drooping at the tip
    }
  } else m.grid(2, seg, 2, (i, j) => { const a = j / seg * TAU, e = abaRim(a), k = i ? 1.08 : 1; return [e[0] * k, i ? 0 : 0.035, e[1] * k, i, j / seg, i, 0]; }, true);
  return m;
}


// ================================================================ shaders
// Instances are two vec4f: a and b; what they hold is written at each vertex shader (and where makeWorld fills them in).
const W_CRE = S_B + /*wgsl*/`
// p, n (+ weight) and x (the extras) come from the mesh; a, b and c are the animal's own numbers: a and b the 8 that makeWorld
// gave it, c four more that the page keeps up to date for the kinds with a memory (crabs, pufferfish; see updateKinds in
// main.js) and that are 0 for the others
struct CI { @location(0) p: vec3f, @location(1) n: vec4f, @location(2) a: vec4f, @location(3) b: vec4f, @location(4) x: vec4f, @location(5) c: vec4f };
// wp world position, n normal, op the mesh's own position (patterns are painted in it, so they ride with the skin), sd numbers
// that are the same all over one animal (its seed first), q.x the vertex weight, q.y the sun's shadow at the vertex, q.zw spare,
// x the extras: part / 255, u, v, id
struct CO { @builtin(position) cp: vec4f, @location(0) wp: vec3f, @location(1) n: vec3f, @location(2) op: vec3f, @location(3) @interpolate(flat) sd: vec4f, @location(4) q: vec4f, @location(5) x: vec4f };

fn h3(s: f32) -> vec3f { return vec3f(hs(s), hs(s + .37), hs(s + .71)); }      // three random numbers from a seed
fn part(x: vec4f) -> f32 { return floor(x.x * 255. + .5); }
fn rotX(p: vec3f, a: f32) -> vec3f { let c = cos(a); let s = sin(a); return vec3f(p.x, p.y * c - p.z * s, p.y * s + p.z * c); }
fn rotY(p: vec3f, a: f32) -> vec3f { let c = cos(a); let s = sin(a); return vec3f(p.x * c + p.z * s, p.y, p.z * c - p.x * s); }
fn rotZ(p: vec3f, a: f32) -> vec3f { let c = cos(a); let s = sin(a); return vec3f(p.x * c - p.y * s, p.x * s + p.y * c, p.z); }
// frame of a swimmer from its heading T, rolled by bank: columns forward, up, side (the mesh's x, y, z)
fn swimFrame(T: vec3f, bank: f32) -> mat3x3f {
  let S = normalize(cross(vec3f(0., 1., 0.), T)); let U = cross(T, S);
  return mat3x3f(T, U * cos(bank) + S * sin(bank), S * cos(bank) - U * sin(bank));
}
// frame of something that sits on a surface with normal n, turned by yaw about the normal: columns forward, up (= n), side
fn surfFrame(n: vec3f, yaw: f32) -> mat3x3f {
  let t0 = normalize(select(cross(n, vec3f(0., 1., 0.)), vec3f(1., 0., 0.), abs(n.y) > .99));
  let t = t0 * cos(yaw) + cross(n, t0) * sin(yaw);
  return mat3x3f(t, n, cross(t, n));
}
// the five neon colours: yellow, orange, purple, blue, green (brighter than 1 on purpose: they glow)
fn neon(h: f32) -> vec3f {
  let k = floor(h * 5.);
  if (k < 1.) { return vec3f(1.5, 1.15, .08); } if (k < 2.) { return vec3f(1.6, .5, .04); } if (k < 3.) { return vec3f(.95, .22, 1.5); } if (k < 4.) { return vec3f(.12, .5, 1.7); }
  return vec3f(.2, 1.5, .32);
}
// spots, one in each cell of a grid over p (jittered): x = 1 inside a spot, y = that cell's random number
fn dots(p: vec3f, k: f32, rad: f32, keep: f32) -> vec2f {
  let q = p * k; let c = floor(q);
  let h = vec3f(hs(dot(c, vec3f(7.1, 3.3, 5.7))), hs(dot(c, vec3f(1.7, 9.3, 2.9))), hs(dot(c, vec3f(4.3, 2.1, 8.7))));
  return vec2f(ss(rad + .06, rad - .06, length(fract(q) - .5 - (h - .5) * .35)) * step(1. - keep, h.x), h.x);
}
// cells on a flat coordinate: x = distance to the nearest cell's middle, y = that cell's random number
fn cells(p: vec2f) -> vec2f {
  let c = floor(p); let f = p - c; var best = vec2f(9., 0.);
  for (var j = -1; j <= 1; j++) { for (var k = -1; k <= 1; k++) {
    let o = vec2f(f32(k), f32(j)); let h = hs(dot(c + o, vec2f(7.13, 3.71))); let h2 = hs(dot(c + o, vec2f(1.93, 9.17)) + .5);
    let d = length(o + vec2f(h, h2) * .8 + .1 - f); if (d < best.x) { best = vec2f(d, h); }
  } }
  return best;
}
// Lighting for skin and shell in the scene's own terms: the sun through the water with its moving caustics and the baked
// shadow, skylight from above and from the open water at the sides, a wet highlight and a sheen at grazing angles, light
// coming through thin parts (thin), the animal's own glow (glow), then the water between it and the eye.
// vsh is the shadow from the vertex shader, used on Low detail (otherwise it is looked up per pixel, softened).
fn skin(alb: vec3f, glow: vec3f, wp: vec3f, n: vec3f, vsh: f32, gloss: f32, spec: f32, thin: f32) -> vec3f {
  let L = g.sun.xyz; let dv = g.cam.xyz - wp; let d = length(dv); let V = dv / d; let z = zone(wp); let vv = vol(wp);
  var ca = vec3f(0.); var sh = vsh;
  if (LOW) { ca = vec3f(caus2(wp, d)); } else { ca = caus(wp, d); sh = shadow4(wp + n * .06); }
  let E = sunE(wp.y, z) * sh; let ndl = dot(n, L); let ndv = sat(dot(n, V));
  var c = alb * (E * sat(ndl * .8 + .2) * (.3 + ca) + amb(wp, n, vv.g, z) * 1.2 + side(wp, n, vv.g, z) * .6);
  c += alb * E * sat(.3 - ndl) * thin * (.35 + ca * .6);
  c += E * pow(sat(dot(n, normalize(V + L))), gloss) * spec * (.3 + ca);
  c += amb(wp, vec3f(0., 1., 0.), vv.g, z) * (pow(1. - ndv, 4.) * .8 + .03) * min(spec, 1.);
  return fog(c + glow, wp, z);
}

// ---------------------------------------------------------------- anemone
// a = position + size, b = seed + the surface normal. A seed of 1 or more is a host anemone: long arms, and clownfish live in it.
// The arms sway in a current their neighbours share, each with a slow wave of its own; it shrinks back when the diver is on top of it.
@vertex fn vsAnem(i: CI) -> CO {
  var o: CO;
  let t = g.cam.w; let s = i.b.x; let h = h3(s); let sz = i.a.w; let host = step(1., s);
  let F = surfFrame(normalize(i.b.yzw), h.x * 6.3);
  let pt = part(i.x); let u = i.x.y; let id = i.x.w;
  let armK = mix(.7 + .75 * h.y, 1.5, host);                                                   // how long the arms are
  let tall = mix(.55 + .9 * h.z, .75, host);                                                   // how tall the column is
  let shy = ss(1., .45, distance(g.cam.xyz, i.a.xyz));
  let cur = vec2f(sin(t * .37 + i.a.x * .4 + s * 3.), cos(t * .31 + i.a.z * .4 + s * 5.));     // the current
  var l = i.p;
  if (pt > 1.5) {
    let k = armK * (1. - .55 * shy);
    l = vec3f(l.x * mix(1., k, u), .545 * tall + (l.y - .545) * k, l.z * mix(1., k, u));
    let ph = t * (1.1 + .5 * id) + id * 40.;
    let own = vec2f(sin(ph - u * 2.6), cos(ph * .83 - u * 2.2));
    let b = u * u * k;
    l += vec3f(cur.x * .17 + own.x * .07, -(abs(cur.x) + abs(cur.y)) * .05, cur.y * .17 + own.y * .07) * b;
  } else { l.y *= tall; l += vec3f(cur.x, 0., cur.y) * .04 * i.n.w; }
  let br = 1. + .04 * sin(t * .5 + s * 9.);                                                    // breathing
  l = vec3f(l.x * br, l.y, l.z * br);
  let w = i.a.xyz + F * (l * sz);
  o.cp = g.vp * vec4f(w, 1.); o.wp = w; o.n = F * i.n.xyz; o.op = i.p; o.sd = vec4f(s, armK, shy, host); o.q = vec4f(i.n.w, shadow1(w), 0., 0.); o.x = i.x;
  return o;
}
@fragment fn fsAnem(i: CO, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  let n = normalize(i.n) * select(-1., 1., ff); let ndv = sat(dot(n, normalize(g.cam.xyz - i.wp)));
  let s = i.sd.x; let pt = part(i.x); let u = i.x.y; let v = i.x.z; let id = i.x.w;
  let c1 = neon(hs(s + .11)); let c2 = neon(hs(s + .53));                                      // the animal's colour, and a second one
  let tc = mix(c1, c2, step(.45, hs(s + .29)));                                                // about half have arm tips of the second colour
  var alb = vec3f(0.); var glow = vec3f(0.); var thin = .3; var gloss = 30.; var spec = .5;
  if (pt < .5) {                                                                               // column: dark, ribbed, warty, darkest at the foot
    let rib = .5 + .5 * cos(v * TAU * 14.);
    alb = c1 * (.14 + .13 * rib) + vec3f(.05, .04, .045);
    alb = mix(alb, c1 * .45 + .2, ss(.42, .2, length(vec2f(fract(v * 14.) - .5, fract(u * 9.) - .5))) * .4);
    alb *= .4 + .6 * ss(.05, .4, u);
    glow = c1 * .05 * u;
  } else if (pt < 1.5) {                                                                       // oral disc: radial stripes, a pale mouth
    let r = length(i.op.xz); let an = atan2(i.op.z, i.op.x);
    alb = mix(c1 * .45, c1 * .9 + .08, .5 + .5 * cos(an * 24.));
    alb = mix(alb, mix(c2, vec3f(1.), .45), ss(.17, .05, r));
    glow = c1 * .12; thin = .5;
  } else {                                                                                     // an arm: deep colour at the root, bright along it, a glowing bulb at the tip
    let tip = ss(.72, .92, u);
    alb = mix(c1 * .4, c1, ss(0., .5, u)); alb = mix(alb, mix(tc, vec3f(1.), .25), tip);
    alb *= .82 + .36 * id;
    glow = mix(c1, tc, tip) * (.1 + .25 * u + 1.2 * tip) * (.55 + .45 * pow(1. - ndv, 2.));
    thin = .9; gloss = 40.; spec = .7;
  }
  return fin(skin(alb, glow, i.wp, n, i.q.y, gloss, spec, thin));
}

// ---------------------------------------------------------------- giant clam
// a = position + size, b = seed + the surface normal. It gapes on a slow rhythm of its own and shuts when the diver comes
// within about a metre of its lips; when they back off it opens again.
@vertex fn vsClam(i: CI) -> CO {
  var o: CO;
  let t = g.cam.w; let s = i.b.x; let h = h3(s); let sz = i.a.w;
  let F = surfFrame(normalize(i.b.yzw), h.x * 6.3);
  let shy = ss(1.5, .8, distance(g.cam.xyz, i.a.xyz + F[1] * sz * .4) - sz * .4);
  let open = (.95 + .2 * sin(t * .21 + s * 9.) + .05 * sin(t * .9 + s * 4.)) * (1. - shy) + .04;   // the angle between the valves
  let pt = part(i.x); var l = i.p; var nn = i.n.xyz;
  if (pt < .5) { let a = i.n.w * open * .5; l = rotX(l, a); nn = rotX(nn, a); }
  else {
    let v = i.n.w; let hg = l.y * sin(open * .5);                                              // half the gape at this place along the shell
    let frill = sin(i.x.y * 46. + t * 1.3 + s * 7.) * .5 + sin(i.x.y * 19. - t * .7) * .5;
    let wide = ss(.05, .3, open);
    let over = ss(.7, 1., abs(v));                                                              // the part that hangs over the lips
    l = vec3f(l.x, l.y * cos(open * .5) + (.06 * (1. - v * v) - .1 * over) * wide - .02 * (1. - wide), v * (hg * 1.3 + .012));
    l.y += frill * .025 * v * v * wide;                                                        // the edges ruffle
    l.y += exp(-(pow((i.x.y - .66) / .05, 2.) + v * v / .1)) * .07 * wide;                     // the outflow siphon: a small chimney
    nn = normalize(vec3f(0., 1. - .6 * over, v * (.5 + .9 * over)));
  }
  l.y -= .05;                                                                                  // the hinge sits a little in the ground
  let w = i.a.xyz + F * (l * sz);
  o.cp = g.vp * vec4f(w, 1.); o.wp = w; o.n = F * nn; o.op = i.p; o.sd = vec4f(s, open, shy, 0.); o.q = vec4f(i.n.w, shadow1(w), 0., 0.); o.x = i.x;
  return o;
}
@fragment fn fsClam(i: CO, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  let n = normalize(i.n) * select(-1., 1., ff);
  let pt = part(i.x); let u = i.x.y; let v = i.x.z; let s = i.sd.x; let open = i.sd.y;
  let tx = textureSample(tD, sR, vec2f(u * 2.3 + s, v * 1.7 + s * 3.));
  var alb = vec3f(0.); var glow = vec3f(0.); var gloss = 14.; var spec = .25; var thin = 0.;
  if (pt < .5) {
    if (ff) {                                                                                  // outside of the shell
      let fold = .5 + .5 * cos(TAU * 4. * u + 3.14159);                                        // 1 on the crest of a fold, 0 in the valley
      alb = mix(vec3f(.6, .56, .48), vec3f(.88, .85, .78), fold * (.45 + .55 * v));
      alb *= .82 + .18 * sin(v * 70. + tx.a * 6.);                                             // growth lines that follow the lip
      alb = mix(alb, vec3f(.2, .3, .16), ss(.45, .75, tx.b) * .55 * (1. - .5 * v));            // algae and crust, more toward the hinge
      alb = mix(alb, vec3f(.55, .32, .42), ss(.6, .85, tx.r) * .3);                            // patches of pink crust
      alb *= .5 + .5 * ss(0., .22, v);                                                         // dark where it sits in the ground
    } else { alb = vec3f(.93, .92, .88) * (.7 + .3 * v); gloss = 60.; spec = .9; }             // inside: pearly
  } else {                                                                                     // the mantle
    let col = neon(hs(s + .11)); let w = i.q.x; let a = abs(w);                                // a: 0 along the middle of the gape, 1 at the lips
    let cl = cells(vec2f(u * 26., w * 5.));
    let net = ss(.3, .44, cl.x);                                                               // a dark net between bright blotches
    alb = mix(col * (.7 + .5 * cl.y), vec3f(.02, .03, .05), net * .9);
    alb = mix(alb, col * .3 + vec3f(.02), ss(.3, .0, a) * .6);                                 // plainer and darker along the middle
    let eyes = ss(.3, .12, length(vec2f((fract(u * 30.) - .5) * 1.2, (a - .84) * 9.)));        // a row of bright spots along each edge
    alb = mix(alb, vec3f(1.3, 1.4, 1.2), eyes);
    let hole = max(ss(1., .7, length(vec2f((u - .66) / .026, w / .2))), ss(1., .7, length(vec2f((u - .36) / .07, w / .13))));
    alb = mix(alb, vec3f(.01), hole);                                                          // the two siphon openings
    glow = (col * (.22 * (1. - net) + .1) + vec3f(.9, 1., .8) * eyes * .9) * ss(.05, .25, open) * (1. - hole);
    thin = .6; gloss = 60.; spec = .9;
  }
  return fin(skin(alb, glow, i.wp, n, i.q.y, gloss, spec, thin));
}

// ---------------------------------------------------------------- sea snail
// a = position + size, b = seed + the surface normal. It creeps a hand's width to and fro, a ripple runs along its foot, the
// feelers wave; close up it pulls its head in.
@vertex fn vsSnail(i: CI) -> CO {
  var o: CO;
  let t = g.cam.w; let s = i.b.x; let h = h3(s); let sz = i.a.w;
  let F = surfFrame(normalize(i.b.yzw), h.x * 6.3);
  let pt = part(i.x); var l = i.p;
  let shy = ss(.9, .4, distance(g.cam.xyz, i.a.xyz));
  if (pt > 1.5) { l += vec3f(sin(t * 1.3 + s * 9. + i.x.w * 3.), 0., cos(t * 1.1 + s * 5. + i.x.w * 2.)) * .05 * i.n.w; }
  else if (pt > .5) { l.y *= 1. + .14 * sin(t * 2.4 - l.x * 14. + s * 9.); }
  if (pt > .5 && l.x > .2) { l = vec3f(.2 + (l.x - .2) * (1. - .75 * shy), l.y * (1. - .5 * shy), l.z); }
  l.x += .25 * sin(t * .06 + s * 30.);
  let w = i.a.xyz + F * (l * sz);
  o.cp = g.vp * vec4f(w, 1.); o.wp = w; o.n = F * i.n.xyz; o.op = i.p; o.sd = vec4f(s, shy, 0., 0.); o.q = vec4f(i.n.w, shadow1(w), 0., 0.); o.x = i.x;
  return o;
}
@fragment fn fsSnail(i: CO, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  let n = normalize(i.n) * select(-1., 1., ff); let pt = part(i.x); let u = i.x.y; let v = i.x.z; let s = i.sd.x;
  let tx = textureSample(tD, sR, vec2f(u * 5., v) + s);
  let k = floor(hs(s + .2) * 4.);                                                              // four colourings
  var c1 = vec3f(.92, .84, .66); var c2 = vec3f(.42, .21, .09);                                // cream and chestnut
  if (k > 2.5) { c1 = vec3f(.96, .92, .88); c2 = vec3f(.95, .42, .08); }                       // white and orange
  else if (k > 1.5) { c1 = vec3f(.62, .64, .4); c2 = vec3f(.14, .2, .12); }                    // olive
  else if (k > .5) { c1 = vec3f(.97, .8, .82); c2 = vec3f(.5, .1, .24); }                      // pink and maroon
  var alb = vec3f(0.); var gloss = 90.; var spec = 1.3;
  if (pt < .5) {
    let wh = u * 4.1;                                                                          // turns from the tip
    let bands = ss(.35, .6, .5 + .5 * sin(v * TAU * 3. + 1.3));                                // bands that run along the whorl
    let flame = ss(.1, .6, sin(wh * TAU * 7. + sin(v * TAU * 2.) * 2.2 + tx.a * 3.));          // zigzag flames across it
    alb = mix(c1, c2, max(bands * .75, flame * .65));
    alb *= .9 + .1 * sin(wh * TAU * 40.);                                                      // fine growth lines
    alb *= .45 + .55 * ss(0., .17, abs(v - .5));                                               // the seam between the whorls lies in shadow
    alb = mix(alb, vec3f(.12, .08, .06), ss(.02, .2, i.x.w));                                  // the lid in the opening
  } else if (pt < 1.5) {
    alb = mix(vec3f(.42, .4, .3), vec3f(.75, .72, .55), dots(i.op, 30., .3, .6).x * .7) * (.6 + .4 * ss(-.01, .05, i.op.y));
    gloss = 50.; spec = .8;
  } else { alb = mix(vec3f(.6, .56, .42), vec3f(.03), ss(.75, .9, u)); gloss = 40.; spec = .6; }
  return fin(skin(alb, vec3f(0.), i.wp, n, i.q.y, gloss, spec, .15 * step(.5, pt)));
}

// ---------------------------------------------------------------- corals: brain coral, sea fan, red cushion coral
// a = where it stands xyz + size, b = seed + the surface normal, as for the anemones.
fn coralVS(i: CI) -> CO {                                       // brain and cushion coral only stand there
  var o: CO;
  let s = i.b.x; let F = surfFrame(normalize(i.b.yzw), h3(s).x * 6.3);
  let w = i.a.xyz + F * (i.p * i.a.w);
  o.cp = g.vp * vec4f(w, 1.); o.wp = w; o.n = F * i.n.xyz; o.op = i.p; o.sd = vec4f(s, 0., 0., 0.); o.q = vec4f(i.n.w, shadow1(w), 0., 0.); o.x = i.x;
  return o;
}
@vertex fn vsBrain(i: CI) -> CO { return coralVS(i); }
@vertex fn vsCushion(i: CI) -> CO { return coralVS(i); }
// Brain coral: broad rounded ridges parted by narrow dark grooves that wander like a maze. The grooves are stripes
// that run one way across the coral and are bent by a smooth field in space (sines of the position, crossed with each
// other, at two scales), so they meander side by side; it needs no texture and has no seam.
@fragment fn fsBrain(i: CO, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  let n = normalize(i.n) * select(-1., 1., ff); let p = i.op; let s = i.sd.x; let h = h3(s);
  let q = p * 8.5 + h * 6.; let q2 = q.zxy * 1.9 + 2.3;
  let fld = sin(q.x) * cos(q.y) + sin(q.y) * cos(q.z) + sin(q.z) * cos(q.x) + (sin(q2.x) * cos(q2.z) + sin(q2.y) * cos(q2.x) + sin(q2.z) * cos(q2.y)) * .35;
  let run = normalize(vec3f(h.x - .5, .15, h.y - .5) + vec3f(.001, 0., 0.));   // each coral has its own grain
  let m = abs(fract(dot(p, run) * 5.5 + fld * .62) - .5) * 2.;                 // 0 in a groove, 1 on the crest between two: stripes bent by the field meander
  let groove = ss(.30, .04, m);
  let c = h.y * 3.;                                                            // three colourings: yellow-tan, green, rose-brown
  var ridge = vec3f(.36, .30, .10); if (c > 2.) { ridge = vec3f(.33, .20, .15); } else if (c > 1.) { ridge = vec3f(.18, .29, .11); }   // kept dark: they stand in full sun
  var alb = mix(ridge * (.72 + .28 * ss(.25, .9, m)), ridge * vec3f(.28, .30, .22), groove);
  alb *= .85 + .15 * ss(1., .2, i.x.y);                                        // a little darker toward the foot
  return fin(skin(alb, alb * vec3f(.22, .20, .10), i.wp, n, i.q.y, 14., .08, 0.));
}
// Red cushion coral: deep red, dotted with paler polyps. Red is the first colour the water takes away, so it shows a good
// part of its colour by itself (as the clownfish does).
@fragment fn fsCushion(i: CO, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  let n = normalize(i.n) * select(-1., 1., ff); let p = i.op; let s = i.sd.x; let h = h3(s);
  let tx = textureSample(tD, sR, p.xz * .6 + h.xy * 5.);
  var alb = mix(vec3f(.36, .03, .04), vec3f(.55, .08, .06), ss(.3, .8, tx.a));
  let d = dots(p + h, 15., .24, .92);
  alb = mix(alb, vec3f(.66, .30, .24), d.x * .75);                             // polyps
  alb = mix(alb, vec3f(.30, .02, .03), dots(p + h, 15., .09, .92).x);          // their dark mouths
  let open = mix(.42, 1., ss(.05, .75, i.q.x));                                // darker in the hollows between its lumps and down at the rim: this is what gives it body
  alb *= open;
  return fin(skin(alb, alb * vec3f(.55, .18, .15), i.wp, n, i.q.y * mix(.6, 1., open), 16., .08, 0.));
}
// Sea fan: it stands up from the rock (nearer to straight up than to the rock's normal), turns its face into the
// current, and its outer part bends with the passing water.
@vertex fn vsFan(i: CI) -> CO {
  var o: CO;
  let t = g.cam.w; let s = i.b.x; let h = h3(s); let sz = i.a.w;
  let up = normalize(normalize(i.b.yzw) + vec3f(.0001, 2.2, 0.));
  let cur = vec3f(.877, 0., .481) + vec3f(h.x - .5, 0., h.y - .5) * .55;      // the current (CUR in W_LEAF), each fan a little off it
  let f = normalize(cur - up * dot(cur, up));
  let r = cross(up, f);
  let l = i.p * sz; let wgt = i.n.w * i.n.w;
  let bend = (sin(t * .9 + s * 20. + dot(i.a.xz, vec2f(.3, .2))) * .5 + .35) * wgt * .16 * sz;
  let w = i.a.xyz + r * l.x + up * (l.y - bend * .3) + f * (l.z + bend);
  o.cp = g.vp * vec4f(w, 1.); o.wp = w; o.n = normalize(r * i.n.x + up * i.n.y + f * i.n.z); o.op = i.p; o.sd = vec4f(s, 0., 0., 0.); o.q = vec4f(i.n.w, shadow1(w), 0., 0.); o.x = i.x;
  return o;
}
// The lattice: ribs that run outward and fork (twice as many beyond each of three rings), joined by short cross links.
// What lies between them is cut away. From far off, where the mesh of branches would be finer than a pixel, it is drawn
// as a thin sheet instead, so it does not sparkle.
@fragment fn fsFan(i: CO, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  let n = normalize(i.n) * select(-1., 1., ff); let u = i.x.y; let v = i.x.z; let s = i.sd.x; let h = h3(s);
  let ang = v - .5;
  let nr = 9. * exp2(floor(u * 3.2 + .35));                                    // ribs across the fan here: 9, 18, 36, 72
  let rib = abs(fract(ang * nr + sin(u * 30. + ang * 40. + s * 9.) * .12 + .5) - .5) / nr * 2.3 * max(u, .05);
  let link = abs(fract(u * 26. + sin(ang * nr * 6.283) * .25 + h.x) - .5) / 26.;
  let d = min(rib, link);                                                      // distance to the nearest branch, in fan heights
  let wd = .0075 + .007 * (1. - u);                                            // branches are thicker near the foot
  let fw = max(fwidth(u), fwidth(v) * 2.3 * max(u, .05)) + 1e-5;               // one pixel, in the same measure
  let cell = 2.3 * max(u, .05) / nr;                                           // the gap between two ribs
  let sheet = ss(.25, .6, fw / cell);                                          // 1 where the lattice is too fine to draw
  let cover = max(clamp((wd - d) / fw + .5, 0., 1.), max(sheet, ss(.13, .09, u)));   // the foot is solid
  let c = h.z * 4.;                                                            // four colourings: gold, purple, tan, red-orange
  var alb = vec3f(.74, .42, .09); if (c > 3.) { alb = vec3f(.70, .19, .10); } else if (c > 2.) { alb = vec3f(.66, .55, .24); } else if (c > 1.) { alb = vec3f(.45, .21, .58); }
  alb *= mix(1., .62, sheet) * (.8 + .2 * ss(0., wd, wd - d));                 // as a sheet it is darker: mostly holes
  alb = mix(alb, alb + vec3f(.25), step(.86, hs(floor(u * 80.) * 7.3 + floor(ang * nr * 3.) * 1.7 + s)) * (1. - sheet) * .5);   // pale polyps here and there
  let col = fin(skin(alb, alb * vec3f(.22, .16, .12), i.wp, n, i.q.y, 20., .2, .55));
  if (cover < .5) { discard; }
  return col;
}

// ---------------------------------------------------------------- clownfish
// a = home (the middle of its host anemone's crown) + hover radius, b = seed, wander speed, size, 0.
// It wanders inside the hover radius with the clock running fast and slow, so it darts and then hangs; it banks into its
// turns and waddles; the swimming wave grows toward the tail and beats harder the faster it goes.
fn clownPath(home: vec3f, R: vec3f, ph: f32) -> vec3f { return home + vec3f(R.x * sin(ph * .7) * cos(ph * .31), R.y * (.3 + .7 * sin(ph * .9 + 1.)), R.z * cos(ph * .5) * sin(ph * .23 + .5)); }
// a white bar with a black hem round x = c, half width wd: x = white, y = black
fn bar(x: f32, c: f32, wd: f32) -> vec2f { let d = abs(x - c) - wd; return vec2f(1. - ss(0., .012, d), ss(0., .012, d) * (1. - ss(.022, .036, d))); }
@vertex fn vsClown(i: CI) -> CO {
  var o: CO;
  let t = g.cam.w; let s = i.b.x; let h = h3(s); let sz = i.b.z;
  let tw = t + 1.05 * sin(t * .9 + h.y * 6.3); let warp = 1. + .945 * cos(t * .9 + h.y * 6.3);
  let ph = tw * i.b.y + h.x * 40.;
  let R = vec3f(i.a.w, i.a.w * .45, i.a.w);
  let P = clownPath(i.a.xyz, R, ph); let d1 = clownPath(i.a.xyz, R, ph + .06) - P; let d0 = P - clownPath(i.a.xyz, R, ph - .06);
  let spd = length(d1) / .06 * i.b.y * warp;                                                   // metres a second, roughly
  let T = normalize(vec3f(d1.x, d1.y * .4, d1.z) + vec3f(1e-5, 0., 1e-5));
  let turn = cross(normalize(d0 + vec3f(1e-5, 0., 0.)), normalize(d1 + vec3f(1e-5, 0., 0.))).y;
  let F = swimFrame(T, clamp(turn * 5., -.6, .6) + .12 * sin(t * 7. + s * 20.) * sat(spd * 2.));
  let pt = part(i.x); let wv = i.n.w; var l = i.p;
  let beat = t * (9. + 7. * sat(spd * 1.5)) + s * 50.; let amp = .03 + .1 * sat(spd * 1.5);
  l.z += sin(beat + l.x * 7.) * amp * wv - sin(beat + 1.) * amp * .12 * (1. - wv);              // the tail swings widest, the head a little the other way
  if (pt > 4.5 && pt < 5.5) { let sc = sin(t * 13. + s * 9. + sign(l.z) * 1.5) * i.x.y; l.x += sc * .05; l.y += sc * .03; }   // the pectoral fins scull
  else if (pt > 1.5 && pt < 3.5) { l.z += sin(t * 8. + l.x * 22. + s * 3.) * .012 * i.x.y; }                                   // the back and anal fins ripple
  let w = P + F * (l * sz);
  o.cp = g.vp * vec4f(w, 1.); o.wp = w; o.n = F * i.n.xyz; o.op = i.p; o.sd = vec4f(s, spd, 0., 0.); o.q = vec4f(wv, shadow1(w), 0., 0.); o.x = i.x;
  return o;
}
@fragment fn fsClown(i: CO, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  let n = normalize(i.n) * select(-1., 1., ff); let pt = part(i.x); let u = i.x.y; let v = i.x.z; let p = i.op;
  let hgt = p.y / .22;                                                                          // -1 at the belly, 1 at the back
  var alb = mix(vec3f(1., .36, .03), vec3f(1., .6, .18), ss(.1, -.8, hgt));                     // orange, paler below
  var gloss = 50.; var spec = 1.1; var thin = .12;
  if (pt < .5) {
    let bow = .035 * hgt * hgt;                                                                 // the bars bow a little
    let b1 = bar(p.x + bow, .3, .03); let b2 = bar(p.x - bow * .5, .01, .042 + .028 * ss(.1, .9, hgt)); let b3 = bar(p.x - bow, -.315, .022);
    alb = mix(alb, vec3f(.97, .97, 1.), max(max(b1.x, b2.x), b3.x)); alb = mix(alb, vec3f(.02), max(max(b1.y, b2.y), b3.y));
    alb *= .93 + .07 * sin(p.x * 150. + sin(p.y * 90.) * 1.5);                                  // a hint of scales
  } else if (pt < 5.5) {                                                                        // fins: orange, fine rays, a black edge; light shows through
    alb = mix(alb * vec3f(1., .82, .65), vec3f(.02), ss(.7, .88, u));
    alb *= .85 + .15 * sin(v * 90.);
    thin = .8; gloss = 30.; spec = .5;
  } else {                                                                                      // eye: a dark pupil in an amber ring
    alb = mix(vec3f(.02), vec3f(.85, .45, .1), ss(.5, .62, u)); alb = mix(alb, vec3f(.02), ss(.84, .96, u));
    gloss = 220.; spec = 3.; thin = 0.;
  }
  let glow = vec3f(.42, .1, .0) * ss(.25, .5, alb.r - alb.g);                                   // warmth of its own: 40 m of water would turn the orange olive
  return fin(skin(alb, glow, i.wp, n, i.q.y, gloss, spec, thin));
}

// ---------------------------------------------------------------- pufferfish
// a = loop centre + radius, b = seed, angular speed (its sign is the direction), size, phase. A seed of 1 or more is the
// spiny kind (a porcupinefish: tan with dark spots and long spines). c.x = how inflated it is, 0..1: the page raises it
// quickly when the diver comes close and lets it sink back slowly afterwards (pufferUpdate in main.js).
// A slow level loop. Inflated, it is a ball with its spines on end, and floats up a little.
@vertex fn vsPuffer(i: CI) -> CO {
  var o: CO;
  let t = g.cam.w; let s = i.b.x; let h = h3(s); let R = i.a.w; let sz = i.b.z;
  let ta = t * i.b.y + i.b.w * 6.3;
  var P = i.a.xyz + vec3f(R * cos(ta), .35 * sin(ta * 2. + h.y * 6.), R * .8 * sin(ta));
  let puff = ss(0., 1., i.c.x); let spiny = step(1., s);
  P.y += .35 * puff;
  let F = swimFrame(normalize(vec3f(-sin(ta), 0., .8 * cos(ta))) * sign(i.b.y), .08 * sin(t * 1.7 + s * 9.));
  let pt = part(i.x); let wv = i.n.w; var l = i.p; var nn = i.n.xyz;
  let c = vec3f(.05, -.015, 0.);
  let k = mix(1., .4 / max(i.x.w * .6, .03), puff * ss(-.5, -.25, l.x));                        // blown up from the middle; the tail stalk stays
  if (pt > .5 && pt < 1.5) {                                                                    // spine tips stand out; the spiny kind's are long, and lie back along the body at rest
    l += (normalize(l - c) * mix(.006 + .1 * puff, .022 + .2 * puff, spiny) + vec3f(mix(.03 * puff, .02 * puff - .09 * (1. - puff), spiny), 0., 0.)) * wv;
  }
  else if (pt > 2.5 && pt < 3.5) { let sc = sin(t * 16. + s * 9. + sign(l.z)) * wv; l.x += sc * .05; l.y += cos(t * 16. + s * 9.) * wv * .03; }   // pectoral fins whirr
  else if (pt > 1.5 && pt < 2.5) { l.z += sin(t * 12. + l.x * 30. + l.y * 20. + s * 5.) * .03 * wv; }           // tail, back and anal fins flutter
  l = c + (l - c) * k;
  if (pt < .5) { nn = normalize(mix(nn, normalize(l - c), puff * .8)); }
  let w = P + F * (l * sz);
  o.cp = g.vp * vec4f(w, 1.); o.wp = w; o.n = F * nn; o.op = i.p; o.sd = vec4f(s, puff, 0., 0.); o.q = vec4f(wv, shadow1(w), 0., 0.); o.x = i.x;
  return o;
}
@fragment fn fsPuffer(i: CO, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  let n = normalize(i.n) * select(-1., 1., ff); let pt = part(i.x); let u = i.x.y; let v = i.x.z; let p = i.op; let s = i.sd.x;
  let tx = textureSample(tD, sR, p.xz * 1.3 + s);
  let back = ss(-.12, .1, p.y);                                                                 // 0 on the belly, 1 on the back
  var alb = mix(vec3f(.96, .94, .87), vec3f(.36, .3, .15), back);                               // white belly, olive-brown back
  alb = mix(alb, vec3f(.2, .15, .08), ss(.5, .75, tx.a) * back * .6);                           // darker saddles
  alb = mix(alb, vec3f(.97, .96, .9), dots(p, 15., .28, .85).x * ss(-.1, .05, p.y));            // white spots over back and sides
  var gloss = 30.; var spec = .6; var thin = .08;
  if (pt < .5) {
    alb = mix(alb, vec3f(.93, .88, .78), ss(.455, .49, p.x) * ss(.07, .03, abs(p.y + .02)));    // the beak
    alb = mix(alb, vec3f(.25, .12, .1), ss(.012, .004, abs(p.y + .02)) * ss(.46, .5, p.x));     // and the line between its halves
  } else if (pt < 1.5) { alb = mix(alb, vec3f(.98, .96, .9), .45 + .55 * u); }                  // spines
  else if (pt < 3.5) { alb = mix(vec3f(.8, .68, .3), vec3f(.97, .92, .7), u) * (.84 + .16 * sin(v * 70.)); thin = .9; }   // fins: yellowish, rayed
  else {                                                                                        // eye: a dark pupil, a teal iris with a gold rim
    alb = mix(vec3f(.02), vec3f(.15, .7, .68), ss(.4, .55, u)); alb = mix(alb, vec3f(.9, .72, .25), ss(.7, .82, u)); alb = mix(alb, vec3f(.08, .07, .05), ss(.9, 1., u));
    gloss = 220.; spec = 3.; thin = 0.;
  }
  if (s >= 1.) {                                                                                // the spiny kind: tan above, cream below, dark spots all over, dark-tipped spines, big dark eyes
    var sp = mix(vec3f(.52, .48, .4), vec3f(.5, .37, .2), back);
    sp = mix(sp, vec3f(.36, .24, .12), ss(.5, .8, tx.a) * back * .5);
    sp = mix(sp, vec3f(.06, .04, .03), max(dots(p, 17., .25, .85).x, dots(p + 3.7, 29., .22, .55).x) * ss(-.2, -.05, p.y));
    if (pt < .5) { alb = mix(sp, alb, ss(.44, .47, p.x)); }                                     // (the beak stays as it is)
    else if (pt < 1.5) { alb = mix(vec3f(.54, .5, .42), vec3f(.2, .13, .07), ss(.5, 1., u)); }
    else if (pt < 3.5) { alb = mix(vec3f(.5, .4, .22), vec3f(.55, .5, .36), u) * (.84 + .16 * sin(v * 70.)); alb = mix(alb, vec3f(.07, .05, .03), dots(p, 30., .24, .5).x * .8); }
    else { alb = mix(vec3f(.01), vec3f(.75, .6, .2), ss(.68, .76, u)); alb = mix(alb, vec3f(.07, .06, .05), ss(.88, 1., u)); }
  }
  return fin(skin(alb, alb * vec3f(.16, .13, .07), i.wp, n, i.q.y, gloss, spec, thin));         // a little colour of its own, so the markings read through the blue
}

// ---------------------------------------------------------------- moray eel
// a = its hole (a point on the rock's surface) + yaw, b = seed (the rock's bob phase), size, bob amplitude, pitch.
// The hole is at the mesh's x = 0; "out" units of eel are outside it; what is inside the rock is packed short so it does
// not stick out of the far side. The body is bent along a real curve (eelDir gives the way the spine points at each place,
// vsEel adds those up), so cross-sections turn with the bend instead of being sheared sideways: a slow S, a bend that
// brings the head level however the hole points, and a turn of the neck toward a diver. It breathes with its jaw, a little
// way open as morays do, wider when a diver is close.
fn eelDir(a0: f32, out: f32, t: f32, s: f32, bend: f32, look: vec2f) -> vec3f {
  let stiff = out - .36;                                                                        // the head itself does not bend
  let a = clamp(a0, 0., stiff); let f = a / out; let e = ss(0., .45, a); let nk = ss(.25 * out, stiff, a);
  let yaw = (.34 * cos(3.14159 * f) * sin(t * .5 + s * 3.) + .12 * cos(6.28318 * f - t * .31 + s)) * e + look.x * nk;
  let pit = .16 * cos(3.14159 * f) * cos(t * .37 + s * 2.) * e - bend * ss(.08 * out, stiff, a) + look.y * nk;
  return vec3f(cos(pit) * cos(yaw), sin(pit), cos(pit) * sin(yaw));
}
@vertex fn vsEel(i: CI) -> CO {
  var o: CO;
  let t = g.cam.w; let s = i.b.x; let sz = i.b.y;
  let F = swimFrame(vec3f(cos(i.b.w) * cos(i.a.w), sin(i.b.w), cos(i.b.w) * sin(i.a.w)), 0.);
  let P = i.a.xyz + vec3f(0., sin(t * .3 + s * 40.) * i.b.z, 0.);                               // a floating rock bobs (as in W_SOLID), the eel with it
  let out = 1. + .25 * sin(t * .13 + s * 9.) + .07 * sin(t * .41 + s * 5.);
  let cl = (g.cam.xyz - (P + F[0] * out * sz)) * F;                                             // where the diver is, in the eel's own frame
  let near = ss(8., 3., length(cl));
  let look = vec2f(clamp(atan2(cl.z, max(cl.x, .4)), -.45, .45), clamp(atan2(cl.y, max(cl.x, .4)), -.25, .25)) * near;   // (it turned up to .8: then it always showed its narrow front)
  let bend = i.b.w - (.08 + .2 * i.b.w);                                                        // from the way the hole points to nearly level
  var l = i.p; var nn = i.n.xyz;
  if (i.n.w > .5) {                                                                             // the jaw swings down about the hinge
    let a = -(.07 + .05 * sin(t * 1.7 + s * 7.) + .05 * near); let q = l.xy - vec2f(-.21, 0.);
    l = vec3f(-.21 + q.x * cos(a) - q.y * sin(a), q.x * sin(a) + q.y * cos(a), l.z); nn = rotZ(nn, a);
  }
  let x = l.x + out;                                                                            // along the spine: 0 at the hole, out at the snout
  var c = vec3f(x * .16, 0., 0.); var T = vec3f(1., 0., 0.);
  if (x > 0.) {
    c = vec3f(0.); let h = x / 8.;
    for (var k = 0; k < 8; k++) { c += eelDir((f32(k) + .5) * h, out, t, s, bend, look) * h; }
    T = eelDir(x, out, t, s, bend, look);
  }
  let N2 = normalize(vec3f(-T.z, 0., T.x)); let N1 = cross(N2, T);
  let w = P + F * ((c + N1 * l.y + N2 * l.z) * sz);
  o.cp = g.vp * vec4f(w, 1.); o.wp = w; o.n = F * (T * nn.x + N1 * nn.y + N2 * nn.z); o.op = i.p; o.sd = vec4f(s, out, 0., 0.);
  o.q = vec4f(i.n.w, shadow1(w), ss(-.05, .4, x), 0.); o.x = i.x;
  return o;
}
@fragment fn fsEel(i: CO, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  var n = normalize(i.n) * select(-1., 1., ff); let pt = part(i.x); let u = i.x.y; let v = i.x.z; let p = i.op; let s = i.sd.x;
  let tx = textureSample(tD, sR, vec2f(u * 7., v * 1.6) + s);
  n = normalize(n + (tx.rgb - .5) * .25);                                                       // a slimy, slightly lumpy skin
  let under = ss(.6, .72, v) * ss(.92, .8, v);                                                  // the underside (v = .75 is straight down)
  let back = ss(.08, .25, v) * ss(.42, .25, v);                                                 // the top of the back
  var alb = mix(vec3f(.05, .09, .014), vec3f(.16, .21, .035), ss(.3, .75, tx.a));               // green moray: dark olive with yellow-green mottling. Low numbers on purpose: in sunlit
                                                                                                // water the light is many times 1, and a paler skin burnt out to a white blade
  // How much of its colour it shows by itself (see skin). A quarter, all three channels alike so the hue is kept: with
  // less, a moray in the shade of its rock showed only the water's blue sheen and looked like a pale grey tube; with
  // more, the light no longer rounds its body and it looks like a flat band.
  var own = vec3f(.5, .5, .4);
  var lamp = vec3f(0.);
  if (s >= 2.) {                                                                                // the moray of the dark places (seed 2 to 3): orange-brown, blue spots
    alb = mix(vec3f(.36, .14, .04), vec3f(.66, .30, .06), ss(.25, .8, tx.a));
    let cl = cells(vec2f(u * 46., v * 9.5));
    let spot = ss(.21, .17, cl.x) * step(.25, cl.y);                                            // three cells in four carry a spot
    // a narrow dark-brown ring round the blue. (It used to reach out to .40, which is most of a cell: the body between the
    // spots was then nearly black and showed grey under the water's light instead of orange-brown.)
    let ring = ss(.26, .22, cl.x) * step(.25, cl.y);
    alb = mix(alb, vec3f(.13, .05, .02), ring * .85);
    alb = mix(alb, vec3f(.10, .42, .85), spot);
    // It lives where little light arrives, and what light there is has lost its red on the way down: lit by that alone the
    // orange-brown shows as grey-olive (checked: the unlit skin is orange, the lit one was not). So, like the clownfish, it has
    // a warmth of its own, the same whatever the light: on the skin between the spots,
    own = vec3f(.08, .08, .06);
    lamp = vec3f(.48, .16, .012) * (1. - spot) * (1. - ring * .8) * (.7 + .3 * tx.a)
         + vec3f(.05, .30, .75) * spot * (.55 + .25 * sin(g.cam.w * 1.3 + cl.y * 30.));        // and the spots glimmer faintly
  } else if (hs(s + .7) > .5) {                                                                 // or a honeycomb moray: dark blotches in a pale net
    let cl = cells(vec2f(u * 62., v * 13.));
    alb = mix(vec3f(.035, .025, .02), vec3f(.4, .34, .15), ss(.3, .44, cl.x));                   // (the net was .92 .84 .6: in the sun that burnt out to white)
  }
  alb *= 1. - .22 * back;                                                                       // darker along the back,
  alb = mix(alb, alb * .6 + select(vec3f(.12, .11, .06), vec3f(.26, .13, .04), s >= 2.), under * .7);   // paler below (the dark-place one stays orange)
  let throat = under * ss(.05, .13, -p.x) * ss(.62, .44, -p.x);                                 // the loose skin of the throat lies in folds
  alb *= 1. - .13 * throat * ss(.3, .8, sin(v * 230.) * .5 + .5);
  var gloss = 70.; var spec = .35; var thin = 0.;                                                 // a modest wet shine (1.2 greyed the whole skin)
  if (pt < 1.5) {
    if (pt < .5) {
      let side = step(.028, abs(p.z));
      let e = length(vec2f(p.x + .1, p.y - .04));                                               // darker skin round the eye (the eye itself is a dome, part 3)
      alb = mix(alb, vec3f(.06, .05, .03), ss(.03, .017, e) * side * .55);
      let gill = ss(.021, .012, length(vec2f(p.x + .43, (p.y + .012) * 1.7))) * step(.04, abs(p.z));
      alb *= 1. - .75 * gill;                                                                   // the gill opening: a small dark hole on the side, behind the head
    }
  } else {                                                                                      // inside the mouth: dull pink, dark down the throat, small teeth along both edges
    alb = mix(vec3f(.15, .065, .065), vec3f(.02, .006, .008), ss(0., .17, -p.x));
    alb = mix(alb, vec3f(.5, .5, .45), step(.9, abs(v * 2. - 1.)) * step(.7, fract(p.x * 90.)) * ss(.19, .14, -p.x));
    gloss = 90.; spec = .3; lamp = vec3f(0.); own = vec3f(.12);
  }
  if (pt > 2.5) {                                                                               // the eye: a round pupil in a dull golden iris, a dark rim; wet
    alb = mix(vec3f(.006), vec3f(.3, .24, .08), ss(.4, .5, u)); alb = mix(alb, vec3f(.03, .025, .02), ss(.84, .98, u));
    gloss = 220.; spec = 2.2; lamp = vec3f(0.);
  }
  if (s >= 2.) { spec *= .7; }                                                                  // much less wet shine on the dark-place one: the sheen is the water's blue and greys its orange
  let seat = mix(.3, 1., i.q.z);                                                                // dark where it comes out of its hole
  return fin(skin(alb * seat, (alb * own + lamp) * seat, i.wp, n, i.q.y, gloss, spec, thin));
}

// ---------------------------------------------------------------- squid
// a = loop centre + radius, b = seed, angular speed, size, phase. The school swims mantle tip first round its centre; the
// clock is warped so each one surges with every squeeze of its mantle and glides in between. The fins run a wave along
// their edge; the arms are held together and stream out behind.
@vertex fn vsSquid(i: CI) -> CO {
  var o: CO;
  let t = g.cam.w; let s = i.b.x; let h = h3(s); let R = i.a.w; let sz = i.b.z;
  let jf = 1.1 + .4 * fract(i.b.w * 7.13); let p0 = i.b.w * 20.;
  let tw = t + .6 / jf * sin(t * jf + p0);
  let jet = ss(-.2, .6, cos(t * jf + p0));                                                      // 1 while the mantle squeezes
  let ta = tw * i.b.y + i.b.w * 6.3;
  let P = i.a.xyz + vec3f(R * cos(ta), (1.2 * sin(.7 * ta + p0) + (h.z - .5) * 1.5) * sat(R * .5), R * .8 * sin(ta));
  let T = normalize(vec3f(-sin(ta), .84 * cos(.7 * ta + p0) * sat(R * .5) / max(R, .5), .8 * cos(ta))) * sign(i.b.y);
  let F = swimFrame(T, -.25 * sign(i.b.y) * sat(R * .3) + .05 * sin(t * 1.3 + s * 7.));
  let pt = part(i.x); let wv = i.n.w; var l = i.p;
  if (pt < .5) { let k = 1.07 - .2 * jet * ss(.62, .1, l.x); l = vec3f(l.x, l.y * k, l.z * k); }                 // the mantle swells, then squeezes
  else if (pt < 1.5) { l.y += sin(t * 7. - l.x * 14. + s * 10.) * .045 * wv; l.z *= 1.07 - .2 * jet * (1. - wv); }   // a wave runs along the fins
  else if (pt > 2.5 && pt < 4.5) {                                                              // arms and tentacles: together when it jets, a little apart when it glides
    let k = mix(1., 1.9 - 1.3 * jet, wv * wv);
    l = vec3f(l.x - wv * .06 * jet, l.y * k, l.z * k);
    l += vec3f(0., sin(t * 3.5 - wv * 5. + i.x.w * 40.), cos(t * 3.1 - wv * 5. + i.x.w * 23.)) * .03 * wv;
  }
  let w = P + F * (l * sz);
  o.cp = g.vp * vec4f(w, 1.); o.wp = w; o.n = F * i.n.xyz; o.op = i.p; o.sd = vec4f(s, jet, 0., 0.); o.q = vec4f(wv, shadow1(w), 0., 0.); o.x = i.x;
  return o;
}
@fragment fn fsSquid(i: CO, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  let n = normalize(i.n) * select(-1., 1., ff); let ndv = sat(dot(n, normalize(g.cam.xyz - i.wp)));
  let pt = part(i.x); let u = i.x.y; let p = i.op; let t = g.cam.w; let jet = i.sd.y;
  let back = ss(-.03, .05, p.y);
  var alb = mix(vec3f(.55, .47, .46), vec3f(.46, .25, .22), back);                              // pale flesh, rosy brown on the back (kept well below white: near the surface the sun is strong)
  let open = sat(.2 + .5 * (.5 + .5 * sin(t * 2.4 + i.sd.x * 9. + p.x * 6.)) + .35 * jet);      // the colour cells open in waves along the body, wide when it jets
  alb = mix(alb, vec3f(.52, .12, .08), max(dots(p, 30., .4 * open, .8).x, dots(p + 7., 70., .42 * open, .6).x * .7) * (.35 + .65 * back));
  let ir = .5 + .5 * cos(TAU * (vec3f(0., .33, .67) + ndv * 1.2 + p.x * 2.));                   // an oily shimmer
  var glow = ir * vec3f(.2, .4, .6) * pow(1. - ndv, 2.) * .25 + alb * vec3f(.3, .13, .11);
  var gloss = 60.; var spec = 1.; var thin = .15;
  if (pt > .5 && pt < 1.5) { alb = mix(vec3f(.6, .56, .6), alb, .4); thin = .6; glow += ir * vec3f(.1, .5, .45) * ss(.3, 0., u) * .5; }   // fins: thin, a bright line along the root
  else if (pt > 2.5 && pt < 4.5) { alb = mix(alb, vec3f(.62, .5, .5), .3 + .3 * sin(u * 40.)); }                                          // arms: banded
  else if (pt > 4.5) { alb = mix(vec3f(.02), vec3f(.8, .85, .8), ss(.45, .6, u)); alb = mix(alb, vec3f(.1, .3, .35), ss(.8, .95, u)); gloss = 220.; spec = 3.; thin = 0.; glow = vec3f(0.); }
  return fin(skin(alb, glow, i.wp, n, i.q.y, gloss, spec, thin));
}

// ---------------------------------------------------------------- jellyfish
// a = drift centre + radius, b = seed, angular speed, size, phase. They drift round the centre, rising and sinking; the bell
// shuts quickly and eases open (jellyBeat), leaning the way it goes; what hangs from it follows late and trails behind.
// Drawn after the water, far ones first, the far side of each bell before the near side (see KINDS in main.js).
fn jellyBeat(ph: f32) -> f32 { let x = fract(ph / TAU); return ss(0., .22, x) * ss(1., .3, x); }
// shared by both: place and frame. Returns the frame; P and the beat go out through pointers
fn jellyFrame(a: vec4f, b: vec4f, rate: f32, P: ptr<function, vec3f>, beat: ptr<function, f32>, phase: ptr<function, f32>) -> mat3x3f {
  let t = g.cam.w; let h = h3(b.x); let R = a.w;
  let ta = t * b.y + b.w * 6.3;
  let ph = t * rate * (.8 + .4 * h.y) * TAU + h.z * TAU;
  *beat = jellyBeat(ph); *phase = ph;
  *P = a.xyz + vec3f(R * cos(ta), 1.2 * sin(ta * 2.3 + b.w * 7.) * sat(R) + .12 * b.z * sin(ph - 1.2), R * sin(ta));
  let dir = vec3f(-sin(ta), 0., cos(ta)) * sign(b.y);
  return surfFrame(normalize(vec3f(0., 1., 0.) + dir * (.25 + .1 * sin(t * .2 + b.x * 5.)) * sat(R)), h.x * 6.3);
}
// the water between a see-through thing and the eye: dimmed and thinned with distance (the haze is on the scene behind already)
fn glass(c: vec3f, glow: vec3f, al: f32, wp: vec3f) -> vec4f {
  let d = length(wp - g.cam.xyz); let Tr = exp(-sg(zone(wp)) * d) * ss(230., 185., d); let a = al * mix(.2, 1., Tr.g);
  return vec4f(min(max((c * a + glow) * Tr, vec3f(0.)), vec3f(20.)), a);
}
// how a jelly's flesh is lit: it scatters the sunlight, so it shows brighter than the water behind it
fn jellyLit(col: vec3f, wp: vec3f, n: vec3f) -> vec3f {
  let z = zone(wp); let vv = vol(wp); let E = sunE(wp.y, z); let L = g.sun.xyz; let V = normalize(g.cam.xyz - wp);
  return col * (E * (.3 + .5 * sat(dot(n, L) * .5 + .5)) + amb(wp, n, vv.g, z) * 1.5) + E * pow(sat(dot(n, normalize(V + L))), 60.) * 1.2;
}
@vertex fn vsMoon(i: CI) -> CO {
  var o: CO; var P: vec3f; var c: f32; var ph: f32;
  let F = jellyFrame(i.a, i.b, .5, &P, &c, &ph);
  let pt = part(i.x); let wv = i.n.w; var l = i.p;
  if (pt < 1.5) { let k = 1. - .26 * c * wv * wv; l = vec3f(l.x * k, l.y - .12 * c * wv * wv, l.z * k); }      // the rim draws in and down
  else {
    let late = jellyBeat(ph - .8 - wv * 1.3); let k = 1. - .26 * mix(c, late, wv);
    let root = select(1., 0., pt > 2.5);                                                        // the fringe hangs from the rim, the arms from the middle
    l = vec3f(l.x * mix(1., k, root), l.y - .12 * c * root, l.z * mix(1., k, root));
    l += vec3f(sin(ph * .5 - wv * 3. + i.x.w * 20. + l.z * 4.), .25 * late, cos(ph * .43 - wv * 3. + i.x.w * 31. + l.x * 4.)) * .06 * wv;
  }
  let w = P + F * (l * i.b.z);
  o.cp = g.vp * vec4f(w, 1.); o.wp = w; o.n = F * i.n.xyz; o.op = i.p; o.sd = vec4f(i.b.x, c, 0., 0.); o.q = vec4f(wv, 1., 0., 0.); o.x = i.x;
  return o;
}
@fragment fn fsMoon(i: CO, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  let n = normalize(i.n) * select(-1., 1., ff); let ndv = sat(dot(n, normalize(g.cam.xyz - i.wp)));
  let pt = part(i.x); let r = i.x.y; let c = i.sd.y;
  var col = vec3f(.84, .92, 1.); var al = 0.;
  if (pt < .5) { al = .07 + .5 * pow(1. - ndv, 2.5) + .3 * ss(.88, 1., r); }                    // outer skin: clear face on, milky edge on, a denser rim
  else if (pt < 1.5) {
    al = .05 + .25 * pow(1. - ndv, 2.);
    let p = i.op.xz; var shoe = 0.;                                                             // the four horseshoes round the middle
    for (var k = 0; k < 4; k++) {
      let a = f32(k) * 1.5708 + .785; let m = vec2f(cos(a), sin(a)); let d = p - m * .3;
      shoe = max(shoe, ss(.055, .025, abs(length(d) - .14)) * ss(.75, .35, dot(normalize(d + vec2f(1e-4)), -m)));
    }
    let canal = ss(.8, .97, cos(i.x.z * TAU * 16.)) * ss(.48, .58, r) * ss(1., .93, r);         // canals running out to the rim
    col = mix(col, vec3f(1., .7, .82), shoe); al = max(al, max(shoe * .85, canal * .3));
  } else if (pt < 2.5) {                                                                        // the fringe: fine strands of uneven length, fading downward
    let k = floor(i.x.z * 90.); let len = .45 + .55 * hs(k * .37 + i.sd.x);
    al = .5 * ss(.8, .3, abs(fract(i.x.z * 90.) - .5) * 2.) * ss(len, len * .4, i.x.y);
  }
  else { al = (.3 + .35 * pow(1. - ndv, 2.)) * (.7 + .3 * sin(i.x.y * 30.)); col = vec3f(.96, .92, 1.); }     // the frilly arms
  return glass(jellyLit(col, i.wp, n), vec3f(.4, .65, 1.) * .05 * (.4 + c) * al, al, i.wp);
}
@vertex fn vsMedusa(i: CI) -> CO {
  var o: CO; var P: vec3f; var c: f32; var ph: f32;
  let F = jellyFrame(i.a, i.b, .26, &P, &c, &ph);
  let pt = part(i.x); let wv = i.n.w; var l = i.p;
  if (pt < 2.5) { let k = 1. - .3 * c * wv * wv; l = vec3f(l.x * k, l.y - .16 * c * wv * wv + .05 * c * (1. - wv), l.z * k); }
  else {
    let late = jellyBeat(ph - .6 - wv * 2.); let root = select(1., 0., pt > 3.5); let k = 1. - .3 * mix(c, late, wv * .6);
    l = vec3f(l.x * mix(1., k, root), l.y - .16 * c * root + .12 * late * wv, l.z * mix(1., k, root));
    l += vec3f(sin(ph * .5 - wv * 5. + i.x.w * 40.), 0., cos(ph * .43 - wv * 5. + i.x.w * 23.)) * .13 * wv * (.4 + wv);
    l -= (vec3f(-sin(g.cam.w * i.b.y + i.b.w * 6.3), 0., cos(g.cam.w * i.b.y + i.b.w * 6.3)) * sign(i.b.y) * F) * .5 * wv * wv * sat(i.a.w);   // trailing behind the drift
  }
  let w = P + F * (l * i.b.z);
  o.cp = g.vp * vec4f(w, 1.); o.wp = w; o.n = F * i.n.xyz; o.op = i.p; o.sd = vec4f(i.b.x, c, 0., 0.); o.q = vec4f(wv, 1., 0., 0.); o.x = i.x;
  return o;
}
@fragment fn fsMedusa(i: CO, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  let n = normalize(i.n) * select(-1., 1., ff); let ndv = sat(dot(n, normalize(g.cam.xyz - i.wp)));
  let pt = part(i.x); let r = i.x.y; let an = i.x.z * TAU; let c = i.sd.y; let t = g.cam.w; let s = i.sd.x;
  let med = vec3f(.62, .25, 1.);
  var col = med; var al = 0.; var glow = vec3f(0.);
  if (pt < .5) {                                                                                // outer skin: ribbed, with a ring of lights chasing round the rim
    let rib = .5 + .5 * cos(an * 16.);
    col = mix(med, vec3f(.92, .62, 1.), rib * .5);
    al = .1 + .55 * pow(1. - ndv, 2.) + .12 * rib * ss(.2, .9, r) + .3 * ss(.9, 1., r);
    let lamp = ss(.75, .97, cos(an * 16.)) * ss(.82, .92, r) * ss(1.01, .97, r);
    glow = vec3f(.45, .8, 1.5) * lamp * (.3 + .7 * pow(.5 + .5 * sin(an * 2. - t * 1.6 + s * 9.), 3.)) * 3.5;
  } else if (pt < 1.5) { col = med * .8; al = .08 + .3 * pow(1. - ndv, 2.); }                   // inner skin
  else if (pt < 2.5) {                                                                          // the stomach: dark crimson with embers that brighten with each beat
    col = vec3f(.5, .04, .13); al = .92;
    glow = vec3f(1., .25, .35) * dots(i.op, 9., .22, .6).x * .7 * (.35 + c);
  } else if (pt < 3.5) {                                                                        // tentacles: beads of light run down them
    col = mix(med, vec3f(1., .6, .95), .4); al = .7 * (1. - .5 * r);
    glow = vec3f(.6, .4, 1.4) * ss(.75, .97, sin(r * 60. - t * 1.5 + i.x.w * 20.)) * 1.3 * (1. - .6 * r);
  } else { col = vec3f(.96, .55, .86); al = (.4 + .3 * pow(1. - ndv, 2.)) * (.75 + .25 * sin(r * 40.)); glow = col * .06; }   // the frilled arms
  return glass(jellyLit(col, i.wp, n) + med * .1, glow, al, i.wp);
}

// ---------------------------------------------------------------- grey reef shark, hammerhead, barracuda
// The two sharks: a = loop centre + radius, b = seed, angular speed (its sign is the direction), size (the animal's length
// in metres), phase. They go round an ellipse (radius, .8 radius): the same sums as whereIs() in main.js does for path 1,
// so the culling and the tour camera know where they are; they also rise and sink a little on the way round.
struct Lap { P: vec3f, T: vec3f, bank: f32 };      // the place on the loop, the heading, and how far to roll into the turn
fn lapAt(a: vec4f, b: vec4f, t: f32, rise: f32) -> Lap {
  var o: Lap; let R = a.w; let ta = t * b.y + b.w * 6.3; let k = hs(b.x + .31) * 6.3;
  let rs = rise * pow(sat(R * .2), 2.);                                                        // (no rising on a loop of centimetres: the parade, the viewer)
  o.P = a.xyz + vec3f(R * cos(ta), rs * sin(ta * 2. + k), R * .8 * sin(ta));
  o.T = normalize(vec3f(-R * sin(ta), rs * 2. * cos(ta * 2. + k), R * .8 * cos(ta))) * sign(b.y);
  let S = normalize(cross(vec3f(0., 1., 0.), o.T));
  o.bank = .15 * sign(dot(S.xz, a.xz - o.P.xz)) * sat(R * .3);                                 // the back leans toward the middle of the loop
  return o;
}
// The swimming wave of a shark: it runs down the body from the head and grows toward the tail, the head answering with a
// small swing the other way. Returns the bent position; sl is the slope of the bend there (to turn the normal by).
fn sharkWave(l0: vec3f, wv: f32, beat: f32, amp: f32, sl: ptr<function, f32>) -> vec3f {
  var l = l0;
  l.z += (sin(beat + l.x * 6.5) * wv - sin(beat + 3.2) * .1 * (1. - wv)) * amp;
  *sl = cos(beat + l.x * 6.5) * 6.5 * amp * wv;
  return l;
}
// A shark's colours. d is the shade from the mesh (0 belly line .. 1 back line): dark back, pale belly, a wavy border
// between them, five gill slits and the mouth on the body, dusky fin tips; black = how black the tail's rear edge is.
fn sharkAlb(i: CO, back: vec3f, belly: vec3f, gill: f32, mouth: f32, black: f32) -> vec3f {
  let pt = part(i.x); let u = i.x.y; let v = i.x.z; let d = i.x.w; let p = i.op; let s = i.sd.x;
  let tx = textureSample(tD, sR, p.xy * 2.6 + s);
  let edge = .43 + .04 * sin(p.x * 21. + s * 9.) + (tx.a - .5) * .07;
  var alb = mix(belly, back * (.82 + .36 * tx.a), ss(edge - .06, edge + .08, d));
  if (pt < .5) {
    alb += vec3f(.05) * ss(.07, 0., abs(d - edge - .11)) * ss(.32, 0., p.x);                    // the pale line along the flank
    let gx = (p.x - gill) / .0165;
    alb *= 1. - .6 * ss(.22, .08, abs(fract(gx) - .5)) * step(0., gx) * step(gx, 5.) * ss(.26, .34, d) * ss(.68, .58, d);
    alb *= 1. - .65 * ss(.006, .002, abs(p.x - (mouth - 13. * p.z * p.z))) * step(d, .2) * step(abs(p.z), .048);
  } else if (pt < 1.5) { alb = mix(alb, vec3f(.03, .035, .04), ss(.52, .8, v) * black + ss(.75, 1., u) * .35 * (1. - black)); }
  else if (pt < 5.5) { alb = mix(alb, alb * .5, ss(.6, 1., u) * .8); }
  else if (pt < 6.5) { alb = mix(vec3f(.015), vec3f(.46, .47, .4), ss(.5, .66, u)); alb = mix(alb, vec3f(.02), ss(.86, .97, u)); }
  return alb;
}
fn sharkOut(i: CO, alb: vec3f, ff: bool) -> vec4f {
  let n = normalize(i.n) * select(-1., 1., ff); let eye = step(5.5, part(i.x)) * step(part(i.x), 6.5);
  // a matt skin with a soft sheen; the eye is wet; a little colour of its own so the back does not sink into the blue
  return fin(skin(alb, alb * vec3f(.06, .08, .1), i.wp, n, i.q.y, mix(20., 200., eye), mix(.4, 2.5, eye), 0.));
}
@vertex fn vsShark(i: CI) -> CO {
  var o: CO;
  let t = g.cam.w; let s = i.b.x; let sz = i.b.z;
  let L = lapAt(i.a, i.b, t, .9);
  let F = swimFrame(L.T, L.bank + .035 * sin(t * .5 + s * 20.));
  var sl = 0.;
  var l = sharkWave(i.p, i.n.w, t * 3.1 + s * 50., .085, &sl);                                  // about one beat in two seconds (slower since they grew to 3-4 m)
  if (part(i.x) > 4.5 && part(i.x) < 5.5) { l.y += sin(t * .8 + s * 9.) * .01 * i.x.y; }        // the pectoral fins are stiff: they only flex a little
  let w = L.P + F * (l * sz);
  o.cp = g.vp * vec4f(w, 1.); o.wp = w; o.n = F * rotY(i.n.xyz, -atan(sl)); o.op = i.p; o.sd = vec4f(s, 0., 0., 0.); o.q = vec4f(i.n.w, shadow1(w), 0., 0.); o.x = i.x;
  return o;
}
@fragment fn fsShark(i: CO, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  // grey back, white belly (kept well under white: near the surface the sun is strong), the black rear edge of the tail
  return sharkOut(i, sharkAlb(i, vec3f(.29, .32, .35), vec3f(.52, .53, .52), .25, .418, 1.), ff);
}
// The hammerhead swims like the reef shark, a little slower, and swings its head from side to side: everything in front of
// the gills turns about a point behind the hammer, so the hammer sweeps the water like a detector.
@vertex fn vsHammer(i: CI) -> CO {
  var o: CO;
  let t = g.cam.w; let s = i.b.x; let sz = i.b.z;
  let L = lapAt(i.a, i.b, t, .8);
  let F = swimFrame(L.T, L.bank + .035 * sin(t * .5 + s * 20.));
  let beat = t * 2.6 + s * 50.; var sl = 0.;
  var l = sharkWave(i.p, i.n.w, beat, .085, &sl);
  let an = .24 * sin(beat + 2.4) * ss(.2, .4, i.p.x);                                           // the head's swing, in step with the tail
  let hx = l.x - .26;
  l = vec3f(.26 + hx * cos(an) - l.z * sin(an), l.y, hx * sin(an) + l.z * cos(an));
  if (part(i.x) > 4.5 && part(i.x) < 5.5) { l.y += sin(t * .8 + s * 9.) * .01 * i.x.y; }
  let w = L.P + F * (l * sz);
  o.cp = g.vp * vec4f(w, 1.); o.wp = w; o.n = F * rotY(i.n.xyz, -atan(sl) - an); o.op = i.p; o.sd = vec4f(s, 0., 0., 0.); o.q = vec4f(i.n.w, shadow1(w), 0., 0.); o.x = i.x;
  return o;
}
@fragment fn fsHammer(i: CO, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  var alb = sharkAlb(i, vec3f(.35, .31, .22), vec3f(.52, .51, .46), .2, .405, .25);            // bronze back, cream belly, only a dusky edge to the tail
  if (part(i.x) > 6.5) {                                                                        // the hammer: a dark groove along its leading edge, in front of the eyes
    alb *= 1. - .4 * ss(.045, .012, min(i.x.z, 1. - i.x.z)) * ss(.12, .3, abs(i.x.y - .5));
  }
  return sharkOut(i, alb, ff);
}

// Barracudas are steered one by one on the CPU (cudaUpdate in main.js), which writes into each one's eight numbers where it
// is every frame: a = position xyz + heading (the angle of the nose round the vertical: 0 = toward +x, a quarter turn =
// toward +z), b = seed (1 or more: one that is not steered, as in the parade and the viewer; the fraction is the seed),
// speed and bend in one number (whole part: the speed in steps of 5 cm/s; fraction: how far the front of the body is turned
// aside, .5 = straight, more = toward the mesh's +z), size (the length in metres), pitch (nose up).
// Hanging still, the tail idles and the pectoral fins scull; in a dash the wave down the body is long and fast.
@vertex fn vsCuda(i: CI) -> CO {
  var o: CO;
  let t = g.cam.w; let s = fract(i.b.x); let h = h3(s); let sz = i.b.z;
  let spd = floor(i.b.y) * .05; let bend = fract(i.b.y) * 2. - 1.;
  let go = sat(spd * .2);                                                                       // 0 hanging .. 1 at 5 m/s and faster
  let cp = cos(i.b.w);
  let F = swimFrame(vec3f(cos(i.a.w) * cp, sin(i.b.w), sin(i.a.w) * cp), .05 * sin(t * .4 + s * 30.) * (1. - go));
  let pt = part(i.x); let wv = i.n.w; var l = i.p;
  // two tail beats that never stop, mixed by the speed, so nothing jumps when it bursts off or stops: a slow idle one and
  // a fast one with a longer wave
  let a1 = t * 2.6 + s * 50. + l.x * 6.; let k1 = (.012 + .012 * h.y) * (1. - go);
  let a2 = t * 34. + s * 50. + l.x * 4.6; let k2 = .05 * go;
  l.z += (sin(a1) * k1 + sin(a2) * k2) * wv - (sin(a1 + 3.) * k1 + sin(a2 + 2.6) * k2) * .12 * (1. - wv);
  let sl = (cos(a1) * 6. * k1 + cos(a2) * 4.6 * k2) * wv;
  if (pt > 4.5 && pt < 5.5) { let sc = sin(t * 5. + s * 9. + sign(l.z) * 1.5) * i.x.y * (1. - go); l.x += sc * .012; l.y += sc * .012; }   // the pectoral fins scull to hold it in place
  else if (pt > 1.5 && pt < 3.5) { l.z += sin(t * 5. + l.x * 30. + s * 3.) * .004 * i.x.y; }                                              // the other fins ripple
  let an = bend * .5 * ss(-.1, .42, l.x);                                                       // the front of the body turned aside
  l = vec3f(l.x * cos(an) - l.z * sin(an), l.y, l.x * sin(an) + l.z * cos(an));
  var P = i.a.xyz; P.y += .05 * sin(t * .6 + h.x * 6.3) * (1. - go);
  let w = P + F * (l * sz);
  o.cp = g.vp * vec4f(w, 1.); o.wp = w; o.n = F * rotY(i.n.xyz, -atan(sl) - an); o.op = i.p; o.sd = vec4f(s, go, 0., 0.); o.q = vec4f(wv, shadow1(w), 0., 0.); o.x = i.x;
  return o;
}
@fragment fn fsCuda(i: CO, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  let n = normalize(i.n) * select(-1., 1., ff); let pt = part(i.x); let u = i.x.y; let v = i.x.z; let d = i.x.w; let p = i.op; let s = i.sd.x;
  let tx = textureSample(tD, sR, p.xy * 3. + s);
  // silver sides, a pale belly, a dark grey-green back
  var alb = mix(vec3f(.53, .54, .53), vec3f(.46, .48, .49), ss(.08, .36, d));
  alb = mix(alb, vec3f(.11, .15, .13), ss(.54, .8, d + (tx.a - .5) * .06));
  var gloss = 110.; var spec = 1.8; var thin = .1;
  if (pt < .5) {
    // about twenty short dark bars down the upper flank, leaning back a little, each its own length, fading toward the belly
    let q = (.3 - p.x - (d - .6) * .03) / .0335; let hb = hs(floor(q) * 3.17 + floor(s * 64.) * .41);
    let low = .4 + .14 * hb;
    let bar = ss(.3, .14, abs(fract(q) - .5)) * step(0., q) * step(q, 20.) * ss(low, low + .14, d) * (.6 + .4 * hb);
    alb = mix(alb, vec3f(.05, .07, .07), bar * .85);
    // black blotches scattered over the lower flank, more of them toward the tail
    let bq = vec2f(p.x / .05, d / .11) + s * 7.; let bc = floor(bq);
    let bh = vec3f(hs(dot(bc, vec2f(7.1, 3.3))), hs(dot(bc, vec2f(1.7, 9.3)) + .3), hs(dot(bc, vec2f(4.3, 2.1)) + .6));
    let br = length((fract(bq) - .5 - (bh.yz - .5) * .5) * vec2f(1., .8)) + (tx.a - .5) * .12;
    let on = step(1. - mix(.22, .6, ss(.1, -.36, p.x)), bh.x) * ss(.1, .16, d) * ss(.5, .42, d) * step(p.x, .28);
    alb = mix(alb, vec3f(.025, .03, .035), on * ss(.2 + .12 * bh.z, .14 + .12 * bh.z, br));
    alb *= .93 + .07 * sin(p.x * 260. + sin(d * 60.) * 1.5);                                    // a hint of scales
    alb *= 1. - .3 * ss(.004, .001, abs(p.x - .305 + (d - .5) * (d - .5) * .12)) * step(abs(d - .5), .33);   // the edge of the gill cover
    // the mouth: a dark gape from the nose to under the eye with a row of pointed teeth in it
    let my = abs(p.y + .004 + (.5 - p.x) * .05); let band = .0036 * ss(.392, .415, p.x) * step(abs(d - .5), .3);
    alb = mix(alb, vec3f(.035), ss(band, band * .6, my) * step(.0001, band));
    let tq = p.x * 115.; let th = band * (.3 + .7 * hs(floor(tq) * 1.37)) * (1. - abs(fract(tq) - .5) * 2.);
    alb = mix(alb, vec3f(.47, .47, .44), step(my, th * .9) * step(.0001, band));
  } else if (pt < 5.5) {
    // fins: dark with pale edges; the tail dark with pale tips to its two lobes. Light comes through them a little.
    let edge = select(max(ss(.78, .97, u), ss(.88, 1., v) * .7), ss(.7, .95, u), pt < 1.5);
    alb = mix(vec3f(.06, .07, .075), vec3f(.43, .44, .41), edge) * (.85 + .15 * sin(v * 50.));
    if (pt > 4.5) { alb = mix(alb, vec3f(.3, .31, .3), .5); }
    thin = .5; gloss = 30.; spec = .5;
  } else {
    // the eye: large, a dark pupil in a pale ring
    alb = mix(vec3f(.015), vec3f(.56, .54, .42), ss(.4, .5, u)); alb = mix(alb, vec3f(.03), ss(.86, .97, u));
    gloss = 220.; spec = 3.; thin = 0.;
  }
  return fin(skin(alb, alb * vec3f(.07, .09, .1), i.wp, n, i.q.y, gloss, spec, thin));
}



// ---------------------------------------------------------------- crab
// a = where it is now + size (the width of its shell), b = seed + the surface normal. A seed below 1 is a blue crab, 1 or
// more an orange one. Crabs have a memory, kept by the page (crabUpdate in main.js), which moves a.xyz and fills
// c = heading (turn about the normal), how far through a step its legs are, crouch 0..1, pace 0..1.
// It walks sideways (along the mesh's z): each leg's tip steps forward in the air and back on the ground, neighbours out of
// step with each other. Crouched, the body drops between the knees and the claws fold in front of the face.
@vertex fn vsCrab(i: CI) -> CO {
  var o: CO;
  let t = g.cam.w; let s = i.b.x; let sz = i.a.w; let pt = part(i.x); let wv = i.n.w; let id = i.x.w;
  let F = surfFrame(normalize(i.b.yzw), i.c.x);
  let cr = i.c.z; let go = i.c.w; var l = i.p; let sd = sign(l.z);
  if (pt > .5 && pt < 1.5) {                                                                    // a walking leg
    let k = floor(id * 8.); let ph = i.c.y + k * 2.5 + step(3.5, k) * 3.14159;
    let fid = sin(t * 1.3 + s * 20. + k * 1.9) * .012 * (1. - go);                               // standing: it shifts its feet a little
    l.z += (cos(ph) * (.02 + .15 * go) + fid) * wv;
    l.y += max(sin(ph), 0.) * (.012 + .1 * go) * wv - .085 * cr * (1. - wv);
    l.z -= sd * .1 * cr * ss(.2, .5, wv) * (1. - wv);                                            // crouched: knees out and down
  } else {
    l.y += sin(i.c.y * 2.) * .012 * go - .085 * cr;                                              // the body bobs as it runs, drops as it hides
    if (pt > 1.5 && pt < 2.5) {                                                                 // a claw
      let wave = ss(.86, 1., sin(t * .45 + s * 30. + sd * 1.4)) * (1. - cr);                     // now and then one claw is raised
      let up = max(wave, go * .8);
      l.y += wv * (.2 * up - .03 * cr); l.x -= wv * (.06 * up + .1 * cr); l.z -= sd * wv * (.12 * cr - .08 * up);
      if (fract(id * 2.) > .65) { l.y += ss(.8, 1., i.x.y) * (.03 + .05 * up + .02 * sin(t * 2. + s * 9.)) * (1. - cr); }   // the upper finger opens
    } else if (pt > 2.5) { l.x += sin(t * 1.7 + s * 7. + sd) * .018 * wv * (1. - cr); l.y -= .07 * cr * wv; l.x += .05 * cr * wv; }   // eye stalks look about, and fold down
  }
  let w = i.a.xyz + F * (l * sz);
  o.cp = g.vp * vec4f(w, 1.); o.wp = w; o.n = F * i.n.xyz; o.op = i.p; o.sd = vec4f(s, cr, go, 0.); o.q = vec4f(wv, shadow1(w), 0., 0.); o.x = i.x;
  return o;
}
@fragment fn fsCrab(i: CO, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  var n = normalize(i.n) * select(-1., 1., ff); let pt = part(i.x); let u = i.x.y; let v = i.x.z; let p = i.op; let s = i.sd.x;
  let orange = step(1., s);
  let tx = textureSample(tD, sR, p.xz * 1.7 + s * 3.);
  let deep = mix(vec3f(.05, .17, .5), vec3f(.56, .17, .03), orange);                             // blue crab / orange crab (kept dark enough not to bleach in strong light)
  let lite = mix(vec3f(.24, .41, .62), vec3f(.62, .33, .1), orange);                             // the paler joints and edges
  let tip = mix(vec3f(.78, .24, .1), vec3f(.04, .03, .03), orange);                              // red toes on the blue one, black on the orange one
  var alb = deep; var gloss = 70.; var spec = 1.; var own = .22;
  if (pt < .5) {                                                                                // the shell
    let top = ss(.0, .035, v) * ss(.5, .465, v);                                                // 1 on the upper side
    let rim = 1. - ss(.0, .07, min(v, .5 - v)) * ss(.0, .12, u) * ss(1., .9, u);                 // near its edge all round
    n = normalize(n + (tx.rgb - .5) * .35 * top);                                               // a grainy shell
    alb = mix(deep, deep * .45, ss(.45, .7, tx.a));                                              // darker blotches
    alb = mix(alb, lite, dots(p, 26., .26, .5).x * .7);                                          // pale speckles
    alb = mix(alb, deep * .4, ss(.022, .006, abs(abs(p.z) - .1 - .035 * sin(p.x * 16.))) * ss(-.22, -.1, p.x) * ss(.2, .08, p.x) * .7);   // the two grooves down the back
    alb = mix(alb, lite, rim * top * .8);
    alb = mix(mix(vec3f(.5, .5, .5), vec3f(.55, .46, .34), orange), alb, top);                    // pale underneath
  } else if (pt < 1.5) {                                                                        // a leg: pale at the joints, a coloured toe
    alb = mix(deep, lite, max(ss(.07, .0, abs(u - .33)), ss(.07, .0, abs(u - .67))) * .85);
    alb = mix(alb, tip, ss(.84, .95, u));
  } else if (pt < 2.5) {                                                                        // a claw
    alb = mix(deep, lite, max(ss(.05, .0, abs(u - .3)), ss(.05, .0, abs(u - .55))) * .8);
    alb = mix(alb, lite, ss(-.02, -.06, p.y - .17) * .7);                                        // paler underneath
    alb = mix(alb, mix(lite, vec3f(.5, .47, .42), .6), ss(.8, .84, u));                          // the fingers
    alb = mix(alb, tip, ss(.92, .97, u));
    gloss = 90.;
  } else if (pt < 3.5) { alb = lite * .8; }
  else { alb = vec3f(.015); gloss = 240.; spec = 3.; own = 0.; }                                 // the eyes: black beads
  let glow = alb * mix(vec3f(.1, .16, .3), vec3f(.34, .1, .02), orange) * own / .22;             // a little colour of its own, so blue stays blue and orange orange in the deep
  return fin(skin(alb, glow, i.wp, n, i.q.y, gloss, spec, 0.));
}

// ---------------------------------------------------------------- abalone
// a = position + size (the length of the shell), b = seed + the surface normal. It holds its shell a little off the rock,
// the fringe of feelers waving; when the diver comes close it clamps down and the feelers go in. It has no memory.
@vertex fn vsAbalone(i: CI) -> CO {
  var o: CO;
  let t = g.cam.w; let s = i.b.x; let h = h3(s); let sz = i.a.w; let pt = part(i.x); let wv = i.n.w;
  let F = surfFrame(normalize(i.b.yzw), h.x * 6.3);
  let shy = ss(.75, .35, distance(g.cam.xyz, i.a.xyz));
  var l = i.p;
  if (pt < 1.5) { l.y = l.y * (1. - .1 * shy) - .022 * shy + .004 * sin(t * .5 + s * 20.) * (1. - shy); }   // the shell comes down
  else if (pt < 2.5) { l = vec3f(l.x * (1. - .13 * shy * wv), l.y * (1. - .5 * shy), l.z * (1. - .13 * shy * wv)); l.y += sin(t * 1.6 + atan2(l.z, l.x) * 5. + s * 9.) * .006 * wv * (1. - shy); }   // the foot draws in under it
  else {
    let c = l.xz * (1. - .25 * wv);                                                             // roughly the feeler's root
    l = vec3f(mix(l.x, c.x * .8, shy * wv), l.y * (1. - .6 * shy * wv), mix(l.z, c.y * .8, shy * wv));
    l += vec3f(sin(t * 1.3 + i.x.w * 40. + s * 7.), .5 * cos(t * .9 + i.x.w * 23.), cos(t * 1.1 + i.x.w * 31. + s * 3.)) * .03 * wv * (1. - shy);
  }
  let w = i.a.xyz + F * (l * sz);
  o.cp = g.vp * vec4f(w, 1.); o.wp = w; o.n = F * i.n.xyz; o.op = i.p; o.sd = vec4f(s, shy, 0., 0.); o.q = vec4f(wv, shadow1(w), 0., 0.); o.x = i.x;
  return o;
}
// mother-of-pearl: colours that slide with the angle of view and with the place on the shell
fn pearl(ndv: f32, p: vec3f) -> vec3f { return .34 + .2 * cos(TAU * (vec3f(0., .33, .67) + ndv * 1.3 + p.x * 2.2 + p.z * 1.6)); }
@fragment fn fsAbalone(i: CO, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  var n = normalize(i.n) * select(-1., 1., ff); let pt = part(i.x); let u = i.x.y; let v = i.x.z; let p = i.op; let s = i.sd.x;
  let ndv = sat(dot(n, normalize(g.cam.xyz - i.wp)));
  let tx = textureSample(tD, sR, vec2f(u * 3. + s, v * 1.4 + s * 5.));
  var alb = vec3f(.05, .05, .04); var glow = vec3f(0.); var gloss = 40.; var spec = .5;
  if (pt < .5) {                                                                                // the outside of the shell
    n = normalize(n + (tx.rgb - .5) * .3);
    alb = mix(vec3f(.42, .13, .07), vec3f(.19, .3, .13), ss(.4, .62, tx.a));                     // red-brown, mottled with green
    alb = mix(alb, vec3f(.5, .44, .34), ss(.62, .8, tx.r) * .6);                                 // and patches of cream
    alb *= .82 + .18 * sin(u * TAU * 15. + v * 7.);                                              // ribs that follow the spiral
    alb = mix(alb, vec3f(.52, .46, .38), ss(.6, 1., sin(v * 64. + tx.g * 2.5)) * .4 * ss(.15, .4, v));   // pale growth lines, parallel to the rim
    for (var k = 0; k < 7; k++) {                                                               // the row of holes: the five newest are open
      let d = length(vec2f((u - .055 - f32(k) * .05) * 2.5, v - .8));
      let open = step(f32(k), 4.5);
      alb = mix(alb, mix(vec3f(.5, .45, .38), vec3f(.012), open), ss(.021, .013, d));
      alb = mix(alb, vec3f(.5, .43, .34), ss(.012, .0, abs(d - .028)) * .6);
    }
    let edge = ss(.93, .97, v);                                                                 // worn through to the pearl at the very rim
    alb = mix(alb, pearl(ndv, p), edge); gloss = mix(40., 150., edge); spec = mix(.5, 1.6, edge);
    glow = alb * vec3f(.16, .09, .06) + pearl(ndv, p) * .1 * edge;
  } else if (pt < 1.5) { alb = pearl(ndv, p); gloss = 150.; spec = 1.6; glow = alb * .1; }       // the lip: mother-of-pearl
  else if (pt < 2.5) { alb = mix(vec3f(.045, .05, .04), vec3f(.2, .22, .12), ss(.55, .8, tx.a) * .7 + .25 * ss(.6, 1., i.q.x)); gloss = 80.; spec = .9; }   // the foot: dark, paler at its frilled edge
  else { alb = mix(vec3f(.1, .09, .05), vec3f(.4, .36, .22), u); }                               // feelers
  return fin(skin(alb, glow, i.wp, n, i.q.y, gloss, spec, 0.));
}

`;
