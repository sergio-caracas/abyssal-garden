// ============================================================================
// world layout + procedural content generation (load-time only)
// ============================================================================

// designed rock masses: ax, az, bx, bz, radius, top, overhang, waist
const MESAS = [
  [-37, -42, -33, -22, 9, -7, 3.5, 2], [-29, -15, -33, 5, 12, -14, 3, 2], [-36, 11, -30, 27, 9, -5, 4, 2],   // west wall of the main canyon
  [30, -45, 35, -27, 9, -9, 4, 2], [37, -20, 31, -3, 11, -16, 3, 2], [32, 5, 35, 9, 7, -8, 4, 2],          // east wall
  [19, -15, 19, -15, 4.4, -6, 2, 1.5],   // pillar with window
  [6, -88, 6, -88, 10, -34, 0, 0],       // mound in the kelp basin
  [0, -106, 0, -106, 8, 3, 2, 2],        // pillar reaching the surface
  [44, 6, 47, -8, 7, -17, 3, 1],         // ship supports
  [33, 29, 37, 12, 9, -19, -6.5, 0],     // sloped sunlit wall beside the wreck
  [74, 14, 74, 14, 8, -15, 3, 1],
  [-84, -34, -80, -12, 10, -7, 6, 2], [-78, -6, -83, 12, 12, -13, 5, 2], [-82, 18, -79, 32, 9, -8, 6, 2],   // sponge canyon west wall
  [-17, 62, -19, 78, 10, -6, 9, 3], [-21, 84, -18, 100, 11, -9, 8, 3],     // grotto overhang cliff
  [22, 67, 24, 80, 7, -11, 6, 2],        // grotto coral rock
  [-16, 122, 34, 122, 9, -27, 3, 2],     // grotto far wall
];
// vertical ring arches: cx, cy, cz, yaw, major radius, minor radius, y squash
const ARCHES = [
  [-23, -9.5, -16, 0.3, 4.2, 1.4, 1.2],
  [0, -45, -34, 1.57, 14, 2.7, 1.2],
  [-40, -45, 44, 1.57, 10, 2.2, 1.3],
];
// carved tunnels: ax, ay, az, radius, bx, by, bz
const HOLES = [
  [19, -21, -23, 2.5, 19, -21, -7],
  [9, -37, 108, 4.2, 9, -34, 136],
];
// regions kept free of random mesas: ax, az, bx, bz, radius, softness
const CLEARS = [
  [0, -45, 0, 35, 22, 10], [0, -86, 0, -86, 46, 12], [42, 24, 74, 6, 22, 10], [72, -26, 72, -26, 26, 10],
  [-60, -36, -60, 36, 13, 8], [-60, 42, -18, 46, 12, 8], [4, 58, 8, 100, 24, 10], [-34, -74, -56, -46, 11, 8],
];
const PURPLE = [6, 84];
const zoneP = (x, z) => sstep(44, 26, hypot(x - PURPLE[0], z - PURPLE[1]));
const MAGENTA = [[14, 6, 13], [-4, 20, 9], [6, 84, 30], [-58, 8, 10], [50, 30, 12], [8, -70, 10], [-12, -98, 9], [-36, 44, 9], [-46, -60, 9], [24, 42, 8], [-56, 26, 9], [-44, 38, 8], [-10, 44, 8], [12, 24, 8], [-50, -45, 8]];
const magAt = (x, z) => {
  let m = sstep(0.54, 0.66, fbm(x * 0.03, 7, z * 0.03, 3)) * 0.9;
  for (const p of MAGENTA) m = max(m, sstep(p[2], p[2] * 0.45, hypot(x - p[0], z - p[1])));
  return m * sstep(0.3, 0.55, fbm(x * 0.17, 1, z * 0.17, 2) + m * 0.25);
};

function primBuffer() {
  const a = [];
  for (const m of MESAS) a.push(m[0], m[1], m[2], m[3], m[4], m[5], m[6], m[7]);
  for (const m of ARCHES) a.push(m[0], m[1], m[2], m[3], m[4], m[5], m[6], 0);
  for (const m of HOLES) a.push(m[0], m[1], m[2], m[3], m[4], m[5], m[6], 0);
  for (const m of CLEARS) a.push(m[0], m[1], m[2], m[3], m[4], m[5], 0, 0);
  return new Float32Array(a);
}

// ---------------------------------------------------------------- terrain mesh from the density grid
function buildTerrain(D) {
  const sn = surfaceNets(D, NX, NY, NZ), nv = sn.nv, gp = sn.pos;
  const smp = sampler3(D, NX, NY, NZ);
  const vb = new ArrayBuffer(nv * 16), vf = new Float32Array(vb), v8 = new Int8Array(vb);
  const wp = new Float32Array(nv * 3), wn = new Float32Array(nv * 3);
  for (let k = 0; k < nv; k++) {
    const x = gp[k * 3], y = gp[k * 3 + 1], z = gp[k * 3 + 2], e = 0.8;
    let nx = smp(x - e, y, z) - smp(x + e, y, z), ny = smp(x, y - e, z) - smp(x, y + e, z), nz = smp(x, y, z - e) - smp(x, y, z + e);
    const l = hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const X = OX + x * VS, Y = OY + y * VS, Z = OZ + z * VS;
    wp[k * 3] = vf[k * 4] = X; wp[k * 3 + 1] = vf[k * 4 + 1] = Y; wp[k * 3 + 2] = vf[k * 4 + 2] = Z;
    wn[k * 3] = nx; wn[k * 3 + 1] = ny; wn[k * 3 + 2] = nz;
    v8[k * 16 + 12] = round(nx * 127); v8[k * 16 + 13] = round(ny * 127); v8[k * 16 + 14] = round(nz * 127); v8[k * 16 + 15] = 127;
  }
  // bucket quads into the XZ culling grid
  const nq = sn.ni / 6, key = new Uint8Array(nq), cnt = new Uint32Array(CELLS * CELLS + 1);
  const lo = new Float32Array(CELLS * CELLS).fill(1e9), hi = new Float32Array(CELLS * CELLS).fill(-1e9);
  for (let q = 0; q < nq; q++) {
    const a = sn.idx[q * 6] * 3;
    const c = clamp(floor((wp[a] - OX) / CELLW), 0, CELLS - 1) + CELLS * clamp(floor((wp[a + 2] - OZ) / CELLW), 0, CELLS - 1);
    key[q] = c; cnt[c + 1]++;
    for (let j = 0; j < 6; j++) { const y = wp[sn.idx[q * 6 + j] * 3 + 1]; if (y < lo[c]) lo[c] = y; if (y > hi[c]) hi[c] = y; }
  }
  for (let c = 0; c < CELLS * CELLS; c++) cnt[c + 1] += cnt[c];
  const ib = new Uint32Array(sn.ni), fill = cnt.slice();
  for (let q = 0; q < nq; q++) { const o = fill[key[q]]++ * 6; for (let j = 0; j < 6; j++) ib[o + j] = sn.idx[q * 6 + j]; }
  return { vb, ib, nv, wp, wn, smp, start: cnt, lo, hi };
}

// ---------------------------------------------------------------- instance stores
function makeWorld(D, T, flyPts, POSES) {
  const gi = (x, y, z) => x + NX * (y + NY * z);
  const smp = T.smp;
  const Dw = (x, y, z) => smp((x - OX) / VS, (y - OY) / VS, (z - OZ) / VS);
  const nCells = CELLS * CELLS;
  const cellOf = (x, z) => clamp(floor((x - OX) / CELLW), 0, CELLS - 1) + CELLS * clamp(floor((z - OZ) / CELLW), 0, CELLS - 1);
  const big = Array.from({ length: nCells }, () => []), small = Array.from({ length: nCells }, () => []);
  // Medium and Low keep every 2nd / 4th leaf (but every kelp stem), made wider; the random stream is the same
  let nth = 0;
  const leaf = (L, x, y, z, len, yaw, tilt, wid, hA, type, s1, s2, bend) => { if (type === 1 || !(nth++ % THIN)) L[cellOf(x, z)].push(x, y, z, len, yaw, tilt, type === 1 ? wid : wid * (1 + LV / 2), hA, type, s1, s2, bend); };
  const glint = (...a) => { nth++ % THIN || glints.push(...a); };
  const solids = []; // per mesh id: arrays of 12 floats
  const props = Array.from({ length: 6 }, () => Array.from({ length: nCells }, () => []));
  const solid = (mesh, x, y, z, sc, q, mat, seed, ts = 1, bob = 0) => { (mesh > 3 && mesh < 10 ? props[mesh - 4][cellOf(x, z)] : (solids[mesh] ||= [])).push(x, y, z, sc, q[0], q[1], q[2], q[3], mat, seed, ts, bob); };
  const chunks = Array.from({ length: NCHUNK }, () => Array.from({ length: nCells }, () => []));
  const glints = [];
  const rel = (i, f, r) => { const p = POSES[i]; let fx = p[3] - p[0], fz = p[5] - p[2]; const l = hypot(fx, fz); fx /= l; fz /= l; return [p[0] + fx * f - fz * r, p[2] + fz * f + fx * r]; };
  const bubbles = [], kelpAbs = new Float32Array((NX / 2) * (NY / 2) * (NZ / 2));

  // --- surface queries
  const fl = [];
  const floorsAt = (x, z) => {
    const ix = clamp(round((x - OX) / VS), 1, NX - 2), iz = clamp(round((z - OZ) / VS), 1, NZ - 2);
    fl.length = 0; let ceil = 3;
    for (let gy = NY - 2; gy >= 0; gy--) {
      const d = D[gi(ix, gy, iz)], da = D[gi(ix, gy + 1, iz)];
      if (da <= 0 && d > 0) { const y = OY + (gy + d / (d - da)) * VS; fl.push(y, min(ceil, 0) - y); } else if (da > 0 && d <= 0) ceil = OY + (gy + 0.5) * VS;
    }
    return fl;
  };
  const grad = (x, y, z) => {
    const e = 0.6; let nx = Dw(x - e, y, z) - Dw(x + e, y, z), ny = Dw(x, y - e, z) - Dw(x, y + e, z), nz = Dw(x, y, z - e) - Dw(x, y, z + e);
    const l = hypot(nx, ny, nz) || 1; return [nx / l, ny / l, nz / l];
  };
  // march from outside along -n to the surface
  const snap = (x, y, z, n) => {
    let px = x + n[0] * 2.5, py = y + n[1] * 2.5, pz = z + n[2] * 2.5, prev = Dw(px, py, pz);
    if (prev > 0) return null;
    for (let i = 0; i < 24; i++) {
      const qx = px - n[0] * 0.25, qy = py - n[1] * 0.25, qz = pz - n[2] * 0.25, d = Dw(qx, qy, qz);
      if (d > 0) { const t = prev / (prev - d); const p = [mix(px, qx, t), mix(py, qy, t), mix(pz, qz, t)]; return p.concat(grad(p[0], p[1], p[2])); }
      px = qx; py = qy; pz = qz; prev = d;
    }
    return null;
  };
  const pickV = () => ((rnd() * T.nv) | 0) * 3;
  const tangent = (n) => { let t = abs(n[1]) < 0.9 ? [n[2], 0, -n[0]] : [1, 0, 0]; const l = hypot(...t); t = t.map((v) => v / l); return [t, [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]]]; };
  const nearFly = (x, y, z, r) => { for (const p of flyPts) if (hypot(x - p[0], z - p[2]) < r && y < p[1] + 3 && y > p[1] - 13) return true; return false; };
  const nearPose = (x, z, r = 3) => { for (const p of POSES) if (hypot(x - p[0], z - p[2]) < r) return true; return false; };
  // --- kelp columns
  const column = (x, y, z, H, kind, dens = 1) => {
    const strands = 2 + (rnd() < 0.6) + (rnd() < 0.3), ph = rnd() * TAU, tw = rr(0.1, 0.28), sr = rr(0.2, 0.55), sc = rr(0.75, 1.25);
    const la = rnd() * TAU, lm = rr(0, 0.11), full = rr(0.55, 1.3) * dens;
    const stem = (s, h) => { const a = ph + s * TAU / strands + h * tw, r = sr * (1 - 0.6 * h / H), ln = lm * h * h / H; return [x + cos(a) * r + cos(la) * ln, z + sin(a) * r + sin(la) * ln, a]; };
    for (let s = 0; s < strands; s++) for (let h = 0; h < H - 1; h += 1.7) { const p = stem(s, h); leaf(big, p[0], y + h, p[1], 2.1, p[2] + PI / 2, 0.1, 0.17, h, 1, rnd(), rnd(), 0.3); }
    const n = floor(H * 30 * full);
    for (let i = 0; i < n; i++) {
      const t = pow(rnd(), 0.9), h = t * H, p = stem((rnd() * strands) | 0, h);
      const L = ((0.55 + 0.75 * rnd() * rnd()) * (1 - 0.5 * t * t) * sc + 0.25) * (kind === 1 ? 1.25 : 1.15);
      const tilt = mix(rr(0.4, 1.0), rr(0.15, 0.45), t);
      const type = kind === 1 ? (rnd() < 0.8 ? 3 : 4) : kind === 2 ? (rnd() < 0.5 ? 4 : 0) : 0;
      leaf(big, p[0], y + h, p[1], L, rnd() * TAU, tilt, L * (kind === 1 ? rr(0.09, 0.13) : rr(0.15, 0.21)) + 0.03, h, type, rnd(), rnd(), rr(0.38, 0.95));
    }
    for (let i = floor(H * (kind === 1 ? 16 : 13)); i > 0; i--) { const h = rnd() * H, a = rnd() * TAU, r = rr(0.15, 0.8) * (1 - 0.5 * h / H), ln = lm * h * h / H; glint(x + cos(a) * r + cos(la) * ln, y + h, z + sin(a) * r + sin(la) * ln, h, rnd(), kind === 1 ? rnd() : rnd() * 0.6, rr(0.018, 0.05), 0); }
    // light absorption footprint for the skylight bake
    const hx = round((x - OX) / VS / 2), hz = round((z - OZ) / VS / 2);
    for (let hy = floor((y - OY) / VS / 2); hy <= floor((y + H - OY) / VS / 2); hy++) {
      if (hy >= 0 && hy < NY / 2 && hx > 0 && hx < NX / 2 - 1 && hz > 0 && hz < NZ / 2 - 1) kelpAbs[hx + NX / 2 * (hy + NY / 2 * hz)] += 0.17;
    }
  };
  const KELPZ = [[-32, -5, 13, 0.85], [0, -86, 46, 1], [72, -26, 27, 0.9], [-60, -4, 11, 0.8], [0, -36, 12, 0.55], [-17, -8, 6, 0.8], [15, -8, 6, 0.8], [-4, 120, 20, 0.4], [-45, -63, 15, 0.9], [62, -26, 12, 0.9], [-100, 70, 30, 0.8], [100, 60, 30, 0.8], [-95, -90, 32, 0.8], [105, -85, 30, 0.7]];
  const NOKELP = [[-5, -106.5, 8], [4.6, -109.4, 10], [14.2, -112.3, 12], [-26, -100, 6], [-20.5, -101.7, 4.5], [-14.8, -104.5, 6], [-7.5, -107.8, 7], [4, 112, 11], [2, 4, 15], [42, 22, 12], [6, 78, 19], [-58, -16, 8], [9, -66, 9], [8, -76, 8]];
  const kelpDens = (x, z) => {
    for (const p of NOKELP) if (hypot(x - p[0], z - p[1]) < p[2]) return 0;
    let d = sstep(0.52, 0.64, fbm(x * 0.022, 4, z * 0.022, 3)) * 0.5;
    for (const p of KELPZ) d = max(d, p[3] * sstep(p[2], p[2] * 0.75, hypot(x - p[0], z - p[1])));
    return d;
  };
  const occ = new Set();
  const hashXZ = (x, z) => { const v = sin(x * 12.9898 + z * 78.233) * 43758.5453; return v - floor(v); };   // 0..1 from a place
  rseed(1);
  const tryColumn = (x, z, kind, force, dens = 1) => {
    const key = floor(x / 2.3) * 4096 + floor(z / 2.3);
    if (occ.has(key)) return;
    const f = floorsAt(x, z); const c = [];
    for (let i = 0; i < f.length; i += 2) if (f[i + 1] > 9) c.push(i);
    if (!c.length) return;
    const i = c[(rnd() * c.length) | 0], y = f[i];
    if (grad(x, y, z)[1] < 0.55) return;
    if (!force && flyPts.some((p) => hypot(x - p[0], z - p[2]) < 5)) return;
    occ.add(key);
    // Height: as the original drew it, but never less than 54 to 92% of the water above its foot. How much is different for
    // every column and comes from where it stands (hashXZ), not from the random stream, which stays as it was up to here.
    const H0 = min(f[i + 1] - rr(0.8, 5), force ? rr(30, 42) : rr(15, 40));
    column(x, y - 0.3, z, max(H0, min(f[i + 1] - 0.8, f[i + 1] * (0.54 + 0.38 * hashXZ(x, z)))), kind, dens);
  };
  // hand-placed columns framing the viewpoints: x, z, kind, density
  for (const p of [[...rel(0, 11, -8.5), 0], [...rel(0, 16, -10.5), 0], [...rel(0, 21, -9), 0], [...rel(0, 9, 7), 0], [...rel(0, 14, 9.5), 0], [...rel(0, 19, 8), 0], [...rel(0, 26, 6), 0],
    [...rel(5, 6.5, 5.2), 1], [...rel(5, 12, 7), 1], [...rel(5, 15, -8), 0], [...rel(5, 22, -5), 1], [...rel(3, 12, -5.5), 0], [...rel(3, 16, 5.5), 0], [...rel(3, 20, -4.5), 0], [...rel(3, 25, 6), 0], [...rel(3, 13, 8), 0], [...rel(3, 30, -7), 0], [24, 62, 1], [-6, 96, 1], [20, 96, 2], [-10, 70, 0], [16, 52, 1],
    [...rel(4, 15, -9), 0, 1.2], [...rel(4, 19, -13), 0, 1.2], [...rel(4, 23, -8.5), 0, 1.2], [...rel(4, 25, -15), 0, 1.2],
    [...rel(4, 25, 0.5), 2, 1.2], [...rel(4, 27, -3), 2, 1.2], [...rel(4, 28, 3.5), 2, 1.2], [...rel(4, 31, 0), 0, 1.3], [...rel(4, 33, -5), 0, 1.3], [...rel(4, 33, 5), 0, 1.3], [...rel(4, 21, 9), 0, 1.2], [...rel(4, 27, 11), 0, 1.2],
    [...rel(2, 6.5, -5.5), 0, 1.5], [...rel(2, 9.5, -8), 0, 1.3], [...rel(2, 8, 6), 0, 1.4], [...rel(2, 12, 3.6), 0, 1.3], [...rel(2, 17, -2.5), 0, 1.2], [...rel(2, 21, 4), 0, 1.2], [...rel(2, 12, -4.5), 2, 1.2], [...rel(2, 27, -9), 0, 1.2], [...rel(2, 30, 8.5), 0, 1.2], [...rel(2, 37, -3), 0, 1.1],
    [...rel(2, 13.5, 6.5), 0, 1.3], [...rel(2, 14.5, -7), 0, 1.3], [...rel(2, 6.5, 6.5), 0, 1.3], [...rel(2, 9, -8), 2, 1.3]]) tryColumn(p[0], p[1], p[2], true, p[3]);
  // random columns across the world
  rseed(2);
  for (let i = 0; i < 15000; i++) {
    const a = rnd() * TAU, r = sqrt(rnd()) * 170, x = cos(a) * r, z = sin(a) * r;
    if (rnd() < kelpDens(x, z)) tryColumn(x, z, zoneP(x, z) > 0.5 && rnd() < 0.5 ? 1 : rnd() < 0.03 ? 2 : 0);
  }

  // --- clusters of ribbon leaves on the ground
  const cluster = (x, y, z, n, type, lmin, lmax, wmin, wmax, tmax, sway) => {
    for (let i = 0; i < n; i++) {
      const a = rnd() * TAU, r = rnd() * 0.5, L = rr(lmin, lmax);
      leaf(big, x + cos(a) * r, y - 0.15, z + sin(a) * r, L, a, rr(0.05, tmax), rr(wmin, wmax), sway, type, rnd(), rnd(), rr(0.3, 0.8));
    }
  };
  const HOT = [[0, 5, 30], [42, 30, 24], [6, 82, 34], [-58, 10, 24], [4, -88, 30], [-36, 44, 18], [-46, -60, 20]];
  const hot = (x, z) => { let h = 0.4; for (const p of HOT) h = max(h, sstep(p[2], p[2] * 0.4, hypot(x - p[0], z - p[1]))); return h; };
  rseed(3);
  for (let i = 0; i < 40000; i++) {
    const k = pickV(), x = T.wp[k], y = T.wp[k + 1], z = T.wp[k + 2], ny = T.wn[k + 1];
    if (hypot(x, z) > 172 || y > -6) continue;
    const h = hot(x, z), zp = zoneP(x, z), u = rnd();
    if (nearFly(x, y, z, 4) || hypot(x + 1, z - 2) < 9 || nearPose(x, z, 8)) continue;
    if (ny > 0.75 && u < 0.10 * h) cluster(x, y, z, 8 + rnd() * 14 | 0, 2, 1.0, 3.0, 0.13, 0.26, 0.6, 2.5);
    else if (ny > 0.6 && u < 0.10 * h + 0.07 * max(zp, h * 0.4)) cluster(x, y, z, 10 + rnd() * 18 | 0, rnd() < 0.8 ? 3 : 4, 0.9, 2.6, 0.14, 0.28, 0.9, 1.5);
    else if (ny < -0.35 && u < 0.5 * max(zp, 0.2)) { // hanging fronds
      const n = 12 + rnd() * 20 | 0;
      for (let j = 0; j < n; j++) leaf(big, x + rr(-0.6, 0.6), y + 0.2, z + rr(-0.6, 0.6), rr(0.8, 3.2), rnd() * TAU, PI - rr(0, 0.4), rr(0.08, 0.18), 0, zp > 0.3 || rnd() < 0.5 ? 6 : 0, rnd(), rnd(), rr(0.3, 0.6));
    } else if (ny > -0.2 && ny < 0.8 && u < 0.07) { // wall tufts
      const yaw = atan2(T.wn[k + 2], T.wn[k]), n = 5 + rnd() * 7 | 0;
      for (let j = 0; j < n; j++) leaf(big, x, y, z, rr(0.5, 1.4), yaw + rr(-0.9, 0.9), rr(0.3, 1.1), rr(0.06, 0.12), 0.5, zp > 0.4 && rnd() < 0.6 ? 3 : 0, rnd(), rnd(), rr(0.2, 0.6));
    }
  }
  // --- ground cover: dense carpets of small tufts in the magenta patches
  rseed(4);
  for (const p of MAGENTA) for (let i = p[2] * p[2] * PI * 45; i > 0; i--) {
    const a = rnd() * TAU, r = sqrt(rnd()) * p[2], x = p[0] + cos(a) * r, z = p[1] + sin(a) * r;
    if (rnd() > magAt(x, z) + 0.12 || nearPose(x, z)) continue;
    const f = floorsAt(x, z); if (!f.length) continue;
    const y = f[f.length - 2]; if (grad(x, y, z)[1] < 0.7) continue;
    const nl = 2 + (rnd() * 3 | 0), yw = rnd() * TAU;
    for (let j = 0; j < nl; j++) leaf(small, x, y - 0.03, z, rr(0.08, 0.26), yw + j * TAU / nl + rr(-0.4, 0.4), rr(0.15, 0.85), rr(0.035, 0.07), 0, 5, rnd(), rnd(), rr(0.3, 0.7));
    if (rnd() < 0.3) for (let j = 0; j < 2; j++) leaf(small, x + rr(-0.2, 0.2), y - 0.04, z + rr(-0.2, 0.2), rr(0.2, 0.55), rnd() * TAU, rr(0.05, 0.6), rr(0.03, 0.06), 0, 7, rnd(), rnd(), rr(0.3, 0.8));
    if (rnd() < 0.3) glint(x, y + rr(0.08, 0.22), z, 0, rnd(), 0.82 + rnd() * 0.18, rr(0.01, 0.02), 0);
  }
  rseed(5);
  for (let i = 0; i < 620000; i++) {
    const k = pickV(), ny = T.wn[k + 1];
    if (ny < 0.72) continue;
    const x = T.wp[k] + rr(-0.45, 0.45), z = T.wp[k + 2] + rr(-0.45, 0.45), y = T.wp[k + 1];
    if (hypot(x, z) > 170 || nearPose(x, z)) continue;
    const m = magAt(x, z), zp = zoneP(x, z), u = rnd();
    if (m > 0.3 && u < m * 0.9) for (let j = 0; j < 4; j++) leaf(small, x + rr(-0.1, 0.1), y - 0.05, z + rr(-0.1, 0.1), rr(0.12, 0.34), rnd() * TAU, rr(0.05, 0.75), rr(0.04, 0.08), 0, 5, rnd(), rnd(), rr(0.3, 0.7));
    else if (u < m * 0.9 + 0.5 * max(zp, hot(x, z)) * sstep(0.42, 0.6, fbm(x * 0.09, 9, z * 0.09, 2))) for (let j = 0; j < 3; j++) leaf(small, x + rr(-0.1, 0.1), y - 0.05, z + rr(-0.1, 0.1), rr(0.25, 0.7), rnd() * TAU, rr(0.1, 0.8), rr(0.05, 0.1), 0, 7, rnd(), rnd(), rr(0.3, 0.8));
  }

  // --- sponges and coral (clustered on rock)
  const spots = [];
  const ZS = [[-58, 8, 30, 1], [0, 0, 30, 0.7], [6, 84, 36, 0.9], [4, -88, 22, 0.6], [44, 20, 24, 0.5]];
  const zw = (x, z) => { let h = 0.45; for (const p of ZS) h = max(h, p[3] * sstep(p[2], p[2] * 0.4, hypot(x - p[0], z - p[1]))); return h; };
  rseed(6);
  for (let i = 0; i < 13000; i++) {
    const k = pickV(), x = T.wp[k], y = T.wp[k + 1], z = T.wp[k + 2];
    if (hypot(x, z) > 170 || y > -8 || T.wn[k + 1] < -0.15 || rnd() > zw(x, z) || nearFly(x, y, z, 3)) continue;
    const n0 = [T.wn[k], T.wn[k + 1], T.wn[k + 2]], [t1, t2] = tangent(n0), coral = T.wn[k + 1] > 0.85 || rnd() < 0.35, cnt = coral ? 2 + rnd() * 5 | 0 : 3 + rnd() * 9 | 0, sd = rnd();
    for (let j = 0; j < cnt; j++) {
      const a = rr(-1, 1) * (0.5 + cnt * 0.13), b = rr(-1, 1) * (0.5 + cnt * 0.13);
      const s = snap(x + t1[0] * a + t2[0] * b, y + t1[1] * a + t2[1] * b, z + t1[2] * a + t2[2] * b, n0);
      if (!s) continue;
      let ux = s[3], uy = s[4] + (coral ? 0.9 : 1.1), uz = s[5]; const l = hypot(ux, uy, uz); ux /= l; uy /= l; uz /= l;
      const q = qMul(qFromY(ux, uy, uz), qAxis(0, 1, 0, rnd() * TAU)), sc = coral ? rr(0.5, 1.5) : rr(0.35, 0.9) * (rnd() < 0.1 ? 1.6 : 1);
      solid(coral ? 7 + (rnd() * 3 | 0) : 4 + (rnd() * 3 | 0), s[0] - ux * 0.12 * sc, s[1] - uy * 0.12 * sc, s[2] - uz * 0.12 * sc, sc, q, coral ? 5 : 4, fract(sd + rr(-0.03, 0.03)), 1, 0);
    }
    if (!coral && rnd() < 0.3) spots.push([x + n0[0], y + n0[1] + 0.5, z + n0[2]]);
  }

  // dense sponge / coral gardens: x, z, radius, count
  rseed(7);
  for (const g of [[-68, -6, 9, 260], [-66, 6, 7, 160], [16, 72, 7, 200], [-6, 74, 6, 120], [-13, -2, 6, 80], [8, -88, 8, 160], [44, 12, 7, 120], [-62, 22, 6, 140], [-47, 40, 6, 140], [-30, 47, 6, 120], [-12, 48, 5, 100], [14, 28, 6, 140], [28, 45, 6, 120], [-36, -76, 6, 130], [-49, -58, 6, 130], [-58, -38, 6, 120]]) {
    let made = 0;
    for (let i = 0; i < 400000 && made < g[3]; i++) {
      const k = pickV(), x = T.wp[k], y = T.wp[k + 1], z = T.wp[k + 2];
      if (hypot(x - g[0], z - g[1]) > g[2] || y > -14 || T.wn[k + 1] < -0.1 || nearFly(x, y, z, 2.2)) continue;
      made++;
      const coral = T.wn[k + 1] > 0.85 || rnd() < 0.3, nx = T.wn[k], ny = T.wn[k + 1] + (coral ? 0.9 : 1.1), nz = T.wn[k + 2], l = hypot(nx, ny, nz);
      const sc = coral ? rr(0.5, 1.4) : rr(0.35, 0.9) * (rnd() < 0.15 ? 1.7 : 1);
      solid(coral ? 7 + (rnd() * 3 | 0) : 4 + (rnd() * 3 | 0), x - nx / l * 0.1 * sc, y - ny / l * 0.1 * sc, z - nz / l * 0.1 * sc, sc, qMul(qFromY(nx / l, ny / l, nz / l), qAxis(0, 1, 0, rnd() * TAU)), coral ? 5 : 4, rnd(), 1, 0);
    }
  }
  // --- rocks: boulder clusters + scattered ground rocks. In the original garden the clusters hung in mid water and bobbed;
  // in this fork each boulder is lowered onto the floor below where it hung and lies still (settle, below).
  // the big ones are remembered as possible moray eel homes: x, y, z, scale, seed (also the bob phase), bob amplitude, mesh id, quaternion;
  // the rocks on the floor are all remembered (x, y, z, scale, quaternion, mesh id) so anemones and snails can be put on them
  const eelHomes = [], floorRocks = [], settled = [];
  // settle(): the height at which a boulder of size sc comes to rest: on the highest floor at or below y, a third of it in
  // the ground. null when there is no floor under it, or when a big one would land on a viewpoint or in the swim path
  // (then it is left out).
  const settle = (x, y, z, sc) => {
    const f = floorsAt(x, z); let fy = null;
    for (let i = 0; i < f.length; i += 2) if (f[i] <= y + 0.5 && (fy === null || f[i] > fy)) fy = f[i];
    if (fy === null) return null;
    const ys = fy + sc * 0.35;
    return sc > 0.8 && (nearPose(x, z, sc + 3) || nearFly(x, ys, z, sc + 2.5)) ? null : ys;
  };
  const BOULD = [[-11, -11, -105, 14, 5], [-56, -19, -18, 18, 6], [10, -13, -88, 22, 7], [24, -15, -24, 22, 7], [-18, -12, 4, 14, 6], [30, -14, 30, 16, 6], [36, -12, -70, 22, 8], [-30, -13, -84, 16, 7], [-58, -14, 0, 14, 6], [19, -13, 98, 18, 6], [62, -9, 34, 14, 6]];
  rseed(8);
  for (let i = 0; i < 9; i++) { const a = rnd() * TAU, r = rr(60, 150); BOULD.push([cos(a) * r, rr(-20, -9), sin(a) * r, 10 + rnd() * 12 | 0, rr(5, 9)]); }
  for (const b of BOULD) for (let i = 0; i < b[3]; i++) {
    const sc = rnd() < 0.12 ? rr(1.8, 3.2) : rr(0.35, 1.5);
    const x = b[0] + rr(-1, 1) * b[4], y = b[1] + rr(-1, 1) * b[4] * 0.6, z = b[2] + rr(-1, 1) * b[4];
    if (Dw(x, y, z) > -sc) continue;
    const bob = rr(0.12, 0.4), sd = rnd();
    const mesh = rnd() * 4 | 0, q = qRand();                 // same rnd() order as before, so each boulder is above where it used to hang
    const yh = min(y, -2 - sc), ys = settle(x, yh, z, sc);    // yh: where it hung; ys: where it rests now (bob is drawn but no longer used)
    if (ys !== null) { solid(mesh, x, ys, z, sc, q, 1, sd, 1, 0); settled.push([x, ys, z, sc, q, mesh]); if (sc > 1.1) eelHomes.push([x, ys, z, sc, sd, 0, mesh, q]); }
    if (sc > 1.1) for (let j = 0; j < 7; j++) {               // the small stones that hung round a big one now lie round it
      const m2 = rnd() * 4 | 0, x2 = x + rr(-1.6, 1.6) * sc, y2 = yh + rr(-1.4, 1) * sc, z2 = z + rr(-1.6, 1.6) * sc, s2 = rr(0.1, 0.35), q2 = qRand(), y3 = settle(x2, y2, z2, s2);
      if (y3 !== null) solid(m2, x2, y3, z2, s2, q2, 1, sd, 1, 0);
    }
  }
  rseed(9);
  for (let i = 0; i < 2600; i++) {
    const k = pickV(); if (T.wn[k + 1] < 0.7 || hypot(T.wp[k], T.wp[k + 2]) > 170 || nearFly(T.wp[k], T.wp[k + 1], T.wp[k + 2], 6)) continue;
    const sc = rr(0.25, 1.3) * (rnd() < 0.1 ? 2 : 1), mesh = rnd() * 4 | 0, q = qRand(), sd = rnd(); // same rnd() order as before, so the rocks stay where they were
    solid(mesh, T.wp[k], T.wp[k + 1] + sc * 0.2, T.wp[k + 2], sc, q, 1, sd, 1, 0);
    if (sc > 0.8) eelHomes.push([T.wp[k], T.wp[k + 1] + sc * 0.2, T.wp[k + 2], sc, sd, 0, mesh, q]);
    floorRocks.push([T.wp[k], T.wp[k + 1] + sc * 0.2, T.wp[k + 2], sc, q, mesh]);
  }
  for (const s of settled) if (s[3] > 0.5) floorRocks.push(s);   // the settled boulders are floor rocks too: anemones, snails and seaweed can grow on them
  const bigSettled = settled.filter((s) => s[3] > 0.9);         // and nothing is planted inside the big ones (see taken)

  rseed(10);
  for (let i = 0; i < 60000; i++) {
    const k = pickV(), x = T.wp[k], y = T.wp[k + 1], z = T.wp[k + 2], ny = T.wn[k + 1];
    if (hypot(x, z) > 172 || y > -3 || (ny > 0.8 && rnd() < 0.6) || nearFly(x, y, z, 3.5)) continue;
    const sc = (0.35 + 2.1 * pow(rnd(), 2.6)) * (ny > 0.8 ? 0.5 : 1), q = qRand();
    chunks[(sc > 1.15 ? 3 : 0) + (rnd() * 3 | 0)][cellOf(x, z)].push(x - T.wn[k] * sc * 0.3, y - ny * sc * 0.3, z - T.wn[k + 2] * sc * 0.3, sc, q[0], q[1], q[2], q[3], 1, rnd(), sc > 1.15 ? 0 : 96, 0);
  }
  rseed(11);
  for (let i = 0; i < 170000; i++) { // pebbles and rubble on the sea floor
    const k = pickV(), x = T.wp[k] + rr(-0.4, 0.4), z = T.wp[k + 2] + rr(-0.4, 0.4), y = T.wp[k + 1];
    if (T.wn[k + 1] < 0.8 || hypot(x, z) > 170 || nearFly(x, y, z, 1.3)) continue;
    const sc = 0.05 + 0.3 * pow(rnd(), 2), q = qRand();
    nth++ % THIN || chunks[6][cellOf(x, z)].push(x, y - sc * 0.25, z, sc, q[0], q[1], q[2], q[3], 1, rnd(), 44, 0);
  }
  // --- set pieces
  const gy = (x, z) => { const f = floorsAt(x, z); return f.length ? f[f.length - 2] : -45; };
  solid(10, -5, gy(-5, -4) - 0.6, -4, 1, qMul(qAxis(0, 1, 0, 1.2), qMul(qAxis(0, 0, 1, 0.16), qAxis(1, 0, 0, -0.3))), 2, 0.3, 1, 0);          // whale fluke
  const SHIP_AT = [59.5, -23, 6], SHIP_Q = qMul(qAxis(0, 1, 0, -PI / 2), qMul(qAxis(0, 0, 1, -0.1), qAxis(1, 0, 0, 0.32)));
  solid(11, SHIP_AT[0], SHIP_AT[1], SHIP_AT[2], 1, SHIP_Q, 3, 0.5, 1, 0); // ship hull
  // barrel sponges in front of viewpoint 4, small sponges around the fluke base
  rseed(12);
  for (const b of [[7, 3.2, 1.3, 4], [8.4, 4.6, 1.0, 6], [9.6, 2.6, 1.5, 4], [11, 5, 1.1, 5], [8, -3.6, 1.2, 4], [12.5, 2, 1.2, 6], [9, 3.9, 0.8, 4]]) { const p = rel(3, b[0], b[1]), c = POSES[3]; let ux = (c[0] - p[0]) * 0.07, uz = (c[2] - p[1]) * 0.07; const l = hypot(ux, 1, uz); solid(b[3], p[0], gy(p[0], p[1]) - 0.1, p[1], b[2], qFromY(ux / l, 1 / l, uz / l), 4, rnd(), 1, 0); }
  for (let i = 0; i < 9; i++) { const a = rnd() * TAU; const x = -5 + cos(a) * rr(1.2, 2.6), z = -4 + sin(a) * rr(1.5, 4); solid(6, x, gy(x, z) + 0.05, z, rr(0.4, 0.9), qAxis(0, 1, 0, rnd() * 6), 4, rnd(), 1, 0); }

  // --- bubbles
  const VENTS = [[4, -44, -3], [4.5, -44, -3.5], [-1, -44, 2], [2, -44, -1], [5.5, -44, -7], [3, -44, -9], [6, -44, -90], [8, -44, -84], [4, -44, -93], [-9, -44, 3], [5, -35, -86], [9, -37, -92], [40, -44, 20], [-56, -44, 12], [10, -44, 80], [-2, -44, 30], [0, -44, -30], [12, -44, 2], [6, -44, -2], [46, -44, 30], [-20, -44, -103], [-52, -44, -12], [4, -44, 70], [9, -44, -74], [4, -44, -78], [14, -44, 26], [26, -44, 40], [-45, -44, -64], [-55, -44, -40], [-58, -44, 22], [-40, -44, 40], [-14, -44, 45], [-1, -44, -9], [-7, -44, -6]];
  rseed(13);
  for (const s of spots) if (rnd() < 0.28) VENTS.push(s);
  for (const v of VENTS) {
    const n = 90 + rnd() * 70 | 0, y0 = v[1] === -44 ? gy(v[0], v[2]) : v[1];
    for (let i = 0; i < n; i++) {
      const sz = rnd() < 0.24 ? rr(0.1, 0.3) : rr(0.025, 0.08);
      bubbles.push(v[0] + rr(-0.3, 0.3), y0, v[2] + rr(-0.3, 0.3), sz, rnd(), rr(1.1, 2.4) * (0.6 + sz * 3), -y0 - 0.2, rr(0.05, 0.16));
    }
  }

  // --- pack leaves (36 bytes: 8 floats + 4 unorm8), sorted by culling cell
  const pack = (L, step = 1, wm = 1) => {
    let n = 0; const start = new Uint32Array(nCells + 1);
    for (let c = 0; c < nCells; c++) { start[c] = n; n += Math.ceil(L[c].length / 12 / step); }
    start[nCells] = n;
    const buf = new ArrayBuffer(n * 36), f = new Float32Array(buf), u8 = new Uint8Array(buf), lo = new Float32Array(nCells).fill(1e9), hi = new Float32Array(nCells).fill(-1e9);
    let k = 0;
    for (let c = 0; c < nCells; c++) { const a = L[c]; for (let i = 0; i < a.length; i += 12 * step, k++) {
      for (let j = 0; j < 8; j++) f[k * 9 + j] = a[i + j];
      f[k * 9 + 6] *= wm;
      u8[k * 36 + 32] = a[i + 8]; u8[k * 36 + 33] = a[i + 9] * 255; u8[k * 36 + 34] = a[i + 10] * 255; u8[k * 36 + 35] = a[i + 11] * 255;
      const y = a[i + 1], l = a[i + 3]; if (y - l < lo[c]) lo[c] = y - l; if (y + l > hi[c]) hi[c] = y + l;
    } }
    return { buf, n, start, lo, hi };
  };

  // --- half-res volume: r = openness, g = skylight
  const hx = NX / 2, hy = NY / 2, hz = NZ / 2, volD = new Uint8Array(hx * hy * hz * 2);
  let Lp = new Float32Array(hx * hz).fill(1), Ln = new Float32Array(hx * hz), tmp = new Float32Array(hx * hz);
  for (let y = hy - 1; y >= 0; y--) {
    for (let z = 0; z < hz; z++) for (let x = 0; x < hx; x++) { const i = x + hx * z; tmp[i] = (Lp[x > 0 ? i - 1 : i] + 2 * Lp[i] + Lp[x < hx - 1 ? i + 1 : i]) * 0.25; }
    for (let z = 0; z < hz; z++) for (let x = 0; x < hx; x++) {
      const i = x + hx * z, b = (tmp[z > 0 ? i - hx : i] + 2 * tmp[i] + tmp[z < hz - 1 ? i + hx : i]) * 0.25;
      const g0 = gi(x * 2, y * 2, z * 2);
      const d = (D[g0] + D[g0 + 1] + D[g0 + NX] + D[g0 + NX + 1] + D[g0 + NX * NY] + D[g0 + NX * NY + 1] + D[g0 + NX * NY + NX] + D[g0 + NX * NY + NX + 1]) * 0.125;
      const o = x + hx * (y + hy * z);
      const l = b * clamp(0.5 - d / 1.5, 0, 1) * (1 - min(kelpAbs[o], 0.5));
      Ln[i] = l;
      volD[o * 2] = clamp(0.5 - d / 12, 0, 1) * 255; volD[o * 2 + 1] = min(1, b) * 255;
    }
    const t = Lp; Lp = Ln; Ln = t;
  }

  // --- ground map: r magenta cover, b purple zone, a sand
  const gm = new Uint8Array(512 * 512 * 4);
  for (let j = 0; j < 512; j++) for (let i = 0; i < 512; i++) {
    const x = (i + 0.5) / 512 * 384 - 192, z = (j + 0.5) / 512 * 384 - 192, o = (i + 512 * j) * 4;
    gm[o] = magAt(x, z) * 255; gm[o + 2] = zoneP(x, z) * 255; gm[o + 3] = sstep(0.42, 0.6, fbm(x * 0.04, 3, z * 0.04, 3)) * 255;
  }

  // --- fish schools + mantas
  const fish = [];
  rseed(14);
  const SCH = [[-2, -36, -10, 15, 520, 0.3, 1, 0.945], [8, -30, -70, 22, 420, 0.32, -1], [48, -30, 14, 18, 360, 0.3, 1], [-58, -30, -8, 11, 420, 0.28, -1, 0.3], [8, -36, 84, 16, 320, 0.28, 1],
    [-90, -28, -70, 25, 300, 0.3, 1], [95, -30, 70, 25, 300, 0.3, -1], [0, -22, 20, 30, 380, 0.34, -1], [-30, -30, -100, 18, 300, 0.3, 1], [16, -36, 30, 12, 300, 0.3, 1], [-48, -34, -58, 12, 300, 0.3, -1], [-45, -35, 38, 14, 320, 0.3, 1]];
  for (const s of SCH) { const ss = s[7] === undefined ? rnd() : s[7]; for (let i = 0; i < s[4]; i++) fish.push(s[0], s[1], s[2], s[3], rnd(), s[6] * 1.9 / s[3], s[5], ss); }
  const mantas = [];
  for (const m of [[1, -28, 3.5, 14, 3.012, 0.085, 3.6, 0.1], [49, -31, 24.5, 5, 0.029, -0.08, 3.7, 0.4], [0, -14, -80, 34, 0.3, 0.06, 5.2, 0.7], [-50, -18, 20, 26, 5, -0.075, 3.8, 0.55], [10, -16, 86, 26, 2.2, 0.07, 4.4, 0.85], [20, -11, -20, 46, 4.2, -0.045, 5.6, 0.25]]) mantas.push(...m);

  // --- drifting particles
  const snow = new Float32Array(9000 * 4);
  for (let i = 0; i < snow.length; i++) snow[i] = rnd();

  // --- the animals of creatures.js: clownfish, pufferfish, moray eels, squid, jellyfish, anemones, giant clams, sea snails.
  // Every animal is 8 numbers: a = xyz + one number, b = four numbers; what they mean is written at each list below (and at
  // its vertex shader). Low detail halves the group sizes. Water is where the density is negative, so Dw(...) < -r means
  // "at least about r from the rock".
  rseed(15);
  const K = LV > 1 ? 0.5 : 1;
  const free = (x, y, z, r) => Dw(x, y, z) < -r && y < -1.5;
  const ringFree = (x, y, z, R, r) => { if (!free(x, y, z, r)) return false; for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; if (!free(x + cos(a) * R, y, z + sin(a) * R, r) || !free(x + cos(a) * R, y + 1.5, z + sin(a) * R, r)) return false; } return true; };
  const floorY = (x, z) => { const f = floorsAt(x, z); return f.length ? f[f.length - 2] : null; };
  // a point of the sea floor under (x, z) with its normal: [x, y, z, nx, ny, nz], or null (no floor, too shallow, too steep)
  const floorPoint = (x, z) => { const y = floorY(x, z); if (y === null || y > -6) return null; const f = snap(x, y + 1, z, [0, 1, 0]); return f && f[4] > 0.5 ? f : null; };
  // is a sponge or coral standing here already? (nothing gets planted inside one)
  const taken = (x, y, z, r) => {
    const c = cellOf(x, z); for (const L of props) { const a = L[c]; for (let i = 0; i < a.length; i += 12) if (hypot(x - a[i], y - a[i + 1], z - a[i + 2]) < r + a[i + 3] * 0.8) return true; }
    for (const s of bigSettled) if (hypot(x - s[0], y - s[1], z - s[2]) < r + s[3] * 0.85) return true;
    return false;
  };
  // the four boulder shapes again (as meshChunk makes them), to find points on a boulder's own surface
  const CHUNK_SEEDS = [1, 7, 13, 22], chunkPl = CHUNK_SEEDS.map((sd) => {
    rseed(100 + sd); const pl = []; for (let i = 0; i < 4; i++) { const q = qRand(), l = hypot(q[0], q[1], q[2]) || 1; pl.push([q[0] / l, q[1] / l, q[2] / l, rr(0.8, 0.98)]); } return pl;
  });
  const chunkSurface = (mesh, d) => { // the point of boulder shape `mesh` in direction d (unit, in the boulder's own space) and its normal
    const sd = CHUNK_SEEDS[mesh], r = 1 + (fbm(d[0] * 1.6 + sd, d[1] * 1.6, d[2] * 1.6, 2) - 0.5) * 0.9 + (fbm(d[0] * 4 + sd, d[1] * 4, d[2] * 4, 2) - 0.5) * 0.25;
    let p = [d[0] * r, d[1] * r * 0.8, d[2] * r], n = d;
    for (const pl of chunkPl[mesh]) { const e = p[0] * pl[0] + p[1] * pl[1] + p[2] * pl[2] - pl[3]; if (e > 0) { p = [p[0] - pl[0] * e, p[1] - pl[1] * e, p[2] - pl[2] * e]; n = pl; } }
    return [p, [n[0], n[1], n[2]]];
  };
  const qv = (q, v) => { // v turned by the quaternion q (the same formula as qrot in the shaders)
    const cx = q[1] * v[2] - q[2] * v[1] + q[3] * v[0], cy = q[2] * v[0] - q[0] * v[2] + q[3] * v[1], cz = q[0] * v[1] - q[1] * v[0] + q[3] * v[2];
    return [v[0] + 2 * (q[1] * cz - q[2] * cy), v[1] + 2 * (q[2] * cx - q[0] * cz), v[2] + 2 * (q[0] * cy - q[1] * cx)];
  };
  rseed(15);
  const anem = [], clam = [], snail = [], clown = [];
  // the ones that sit on a surface: a = position + size, b = seed + the surface normal
  const put = (arr, p, n, sc, seed = rnd()) => arr.push(p[0], p[1], p[2], sc, seed, n[0], n[1], n[2]);

  // clownfish, each group in a host anemone (an anemone with a seed between 1 and 2): a = home xyz + hover radius,
  // b = seed, wander speed, size, 0. The home is the middle of the anemone's crown, so they weave among and just over its arms.
  const clownAt = (x, z, n) => {
    const f = floorPoint(x, z); if (!f || !free(f[0], f[1] + 1.2, f[2], 0.6) || taken(f[0], f[1], f[2], 0.8)) return;
    const sc = rr(0.45, 0.65); put(anem, f, f.slice(3), sc, 1 + rnd());
    for (let i = 0; i < n; i++) clown.push(f[0] + f[3] * sc * 0.95, f[1] + f[4] * sc * 0.95, f[2] + f[5] * sc * 0.95, sc * rr(0.75, 1.05), rnd(), rr(0.5, 0.75), rr(0.15, 0.2) * (i ? 1 : 1.3), 0);
  };
  for (const p of MAGENTA) clownAt(p[0] + rr(-3, 3), p[1] + rr(-3, 3), round((2 + rnd() * 2) * K) || 2);
  for (const p of HOT) clownAt(p[0] + rr(-4, 4), p[1] + rr(-4, 4), round((2 + rnd() * 2) * K) || 2);
  for (let i = 0; i < 6; i++) for (const r of [[7, -3], [9, 3.5], [13, -1]]) { const p = rel(i, r[0], r[1]); clownAt(p[0], p[1], round((2 + rnd() * 2) * K) || 2); }

  // pufferfish: a = loop centre xyz + radius, b = seed, angular speed (its sign is the direction), size, phase. Slow loops a
  // couple of metres over the floor, near the viewpoints and along the swim paths.
  const puffer = [];
  const pufferAt = (x, z, R) => {
    const y0 = floorY(x, z); if (y0 === null || y0 > -8) return;
    const y = y0 + rr(1.3, 3.2); if (!ringFree(x, y, z, R, 0.8)) return;
    puffer.push(x, y, z, R, rnd(), rr(0.07, 0.11) * (rnd() < 0.5 ? -1 : 1) * 3 / R, rr(0.4, 0.6), rnd());
  };
  for (let i = 0; i < 6; i++) { let p = rel(i, 7, 3); pufferAt(p[0], p[1], rr(2.5, 4)); p = rel(i, 12, -5); pufferAt(p[0], p[1], rr(3, 5)); }
  for (let i = 10; i < flyPts.length - 6; i += 30) { const p = flyPts[i]; if (rnd() < K) pufferAt(p[0] + rr(-4, 4), p[2] + rr(-4, 4), rr(3, 6)); }

  // moray eels: a = the hole (a point on a big rock's surface) xyz + yaw, b = seed (= the rock's bob phase), size, bob
  // amplitude, pitch. One per rock, spread out, the rocks nearest the swim paths first; each looks out of its rock on the
  // side with the most open water.
  const eel = [];
  const nearPath = (h) => { let d = 1e9; for (const p of flyPts) d = min(d, hypot(h[0] - p[0], h[2] - p[2])); return d; };
  eelHomes.sort((a, b) => nearPath(a) - nearPath(b));
  // eelIn: put a moray into rock h, looking out on the side with the most open water; with `eye` (a viewpoint's
  // x, y, z) a side that faces the viewpoint is preferred, so the eel is seen from there. false if it is walled in.
  const eelIn = (h, eye) => {
    const q = h[7], qi = [-q[0], -q[1], -q[2], q[3]]; let best = null, top = -1e9, room = 0;
    // is the point pw inside this rock? (its shape is star-like about its middle, so: nearer the middle than the surface that way)
    const inRock = (pw) => { const l = qv(qi, [(pw[0] - h[0]) / h[3], (pw[1] - h[1]) / h[3], (pw[2] - h[2]) / h[3]]), r = hypot(...l) || 1e-6, [pl] = chunkSurface(h[6], [l[0] / r, l[1] / r, l[2] / r]); return (hypot(...pl) - r) * h[3] > 0.1; };   // 10 cm or more under the surface (a share of the radius instead failed every big rock)
    for (let j = 0; j < (eye ? 24 : 12); j++) {
      const yaw = rnd() * TAU, pit = h[5] ? rr(-0.5, 0.35) : rr(0.05, 0.45), d = [cos(pit) * cos(yaw), sin(pit), cos(pit) * sin(yaw)];
      const [pl, nl] = chunkSurface(h[6], qv(qi, d)), pw = qv(q, pl), nw = qv(q, nl);
      let f = [d[0] + nw[0] * 0.35, d[1] + nw[1] * 0.35, d[2] + nw[2] * 0.35]; const fl = hypot(...f); f = f.map((c) => c / fl);
      const e = [h[0] + pw[0] * h[3], h[1] + pw[1] * h[3], h[2] + pw[2] * h[3]];
      if (!inRock([e[0] - f[0] * 0.45, e[1] - f[1] * 0.45, e[2] - f[2] * 0.45])) continue;   // the packed end of the body would show beside the rock
      const open = -Dw(e[0] + f[0] * 1.2, e[1] + f[1] * 1.2, e[2] + f[2] * 1.2) - Dw(e[0] + f[0] * 2.5, e[1] + f[1] * 2.5, e[2] + f[2] * 2.5);
      let v = open;
      if (eye) { const t = [eye[0] - e[0], eye[1] - e[1], eye[2] - e[2]], tl = hypot(...t) || 1; v = open < 1.2 ? -1e9 : min(open, 2.5) + 2.5 * (f[0] * t[0] + f[1] * t[1] + f[2] * t[2]) / tl; }
      if (v > top) { top = v; room = open; best = [e, f]; }
    }
    if (!best || room < 1.2) return false;                     // walled in
    const [e, f] = best;
    // size 0.8 to 1.35: a body 16 to 27 cm deep with 0.7 to 2 m of it outside the hole. (It went up to 1.7 for a while, which made
    // a moray 44 cm deep: a monster. The new mesh is slimmer and shows more of its length instead.)
    eel.push(e[0], e[1], e[2], atan2(f[2], f[0]), h[4], clamp(h[3] * 0.7, 0.8, 1.22) * rr(0.98, 1.1), h[5], Math.asin(clamp(f[1], -1, 1)));
    return true;
  };
  // first, in what each viewpoint looks at: the three nearest rocks 4 to 16 m ahead (two on Low), each eel turned to the viewpoint
  for (let i = 0; i < 6; i++) {
    const P = POSES[i], eye = [P[0], gy(P[0], P[2]) + P[1], P[2]]; let fx = P[3] - P[0], fz = P[5] - P[2]; const fl = hypot(fx, fz); fx /= fl; fz /= fl;
    const ahead = (h) => (h[0] - P[0]) * fx + (h[2] - P[2]) * fz, aside = (h) => abs((h[0] - P[0]) * fz - (h[2] - P[2]) * fx);
    const near = eelHomes.filter((h) => { const a = ahead(h); return a > 4 && a < 16 && aside(h) < a * 0.55 && !h.used; }).sort((a, b) => ahead(a) - ahead(b));
    let n = 0; for (let j = 0; j < near.length && n < (K < 1 ? 2 : 3); j++) if (eelIn(near[j], eye)) { near[j].used = 1; n++; }
    // No rock there (viewpoints 1 and 5 look at open floor and kelp): then a hole in the ground itself, at a step or a slope
    // 4 to 14 m ahead that faces the viewpoint and can be seen from it.
    const clear = (x, y, z) => { for (let q = 1; q < 9; q++) { const f = q / 9; if (Dw(mix(eye[0], x, f), mix(eye[1], y, f), mix(eye[2], z, f)) > -0.1) return false; } return true; };   // seen from the viewpoint?
    if (!n) {
      let best = null, top = -1e9;
      for (let j = 0; j < 6000; j++) {
        const k = pickV(), x = T.wp[k], y = T.wp[k + 1], z = T.wp[k + 2], ny = T.wn[k + 1], a = (x - P[0]) * fx + (z - P[2]) * fz;
        if (a < 4 || a > 14 || abs((x - P[0]) * fz - (z - P[2]) * fx) > a * 0.5 || ny > 0.9 || ny < -0.3 || y > -6) continue;
        let f = [T.wn[k], ny * 0.6 + 0.2, T.wn[k + 2]]; const fl = hypot(...f); f = f.map((c) => c / fl);
        if (!free(x + f[0] * 1.2, y + f[1] * 1.2, z + f[2] * 1.2, 0.45) || !free(x + f[0] * 2.4, y + f[1] * 2.4, z + f[2] * 2.4, 0.6) || taken(x, y, z, 0.6)) continue;
        const t = [eye[0] - x, eye[1] - y, eye[2] - z], tl = hypot(...t) || 1, v = (f[0] * t[0] + f[1] * t[1] + f[2] * t[2]) / tl - a * 0.03;
        if (v > top && clear(x + f[0] * 0.8, y + f[1] * 0.8, z + f[2] * 0.8)) { top = v; best = [x, y, z, f]; }
      }
      if (best) { eel.push(best[0], best[1], best[2], atan2(best[3][2], best[3][0]), rnd(), rr(1.0, 1.2), 0, Math.asin(clamp(best[3][1], -1, 1))); n++; }
    }
    // Still nothing (flat open floor, as in front of the whale's tail): then it gets a boulder of its own, 5.5 to 10 m ahead
    if (!n) for (let j = 0; j < 16 && !n; j++) {
      const a = rr(5.5, 10), off = rr(-0.35, 0.35) * a, fp = floorPoint(P[0] + fx * a + fz * off, P[2] + fz * a - fx * off);
      if (!fp || taken(fp[0], fp[1], fp[2], 1.2) || nearFly(fp[0], fp[1] + 1, fp[2], 2) || !clear(fp[0], fp[1] + 0.8, fp[2])) continue;
      const sc = rr(1.0, 1.3), mesh = rnd() * 4 | 0, q = qRand(), sd = rnd(), h = [fp[0], fp[1] + sc * 0.2, fp[2], sc, sd, 0, mesh, q];
      if (eelIn(h, eye)) { solid(mesh, h[0], h[1], h[2], sc, q, 1, sd, 1, 0); floorRocks.push([h[0], h[1], h[2], sc, q, mesh]); n++; }
    }
  }
  for (const h of eelHomes) {
    if (eel.length / 8 >= round(56 * K)) break;                // (it was 30)
    let ok = !h.used && nearPath(h) < 60; for (let i = 0; i < eel.length && ok; i += 8) if (hypot(h[0] - eel[i], h[2] - eel[i + 2]) < 5.5) ok = false;
    if (ok) eelIn(h);
  }

  // squid: a = loop centre xyz + radius, b = seed, angular speed, size, phase. Small schools in the open water of the clearings.
  const squid = [];
  for (const c of [[0, -27, -5, 7], [4, -30, -70, 9], [58, -26, 15, 7], [-60, -28, 0, 6], [6, -30, 80, 8], [72, -26, -26, 8], [-45, -30, 42, 6], [-90, -24, -70, 9], [95, -26, 70, 9]]) {
    if (!ringFree(c[0], c[1], c[2], c[3], 2)) continue;
    const n = round(rr(5, 8) * K), dir = rnd() < 0.5 ? -1 : 1, w = rr(0.09, 0.13) * 6 / c[3] * dir, ph = rnd();
    for (let i = 0; i < n; i++) squid.push(c[0] + rr(-1.6, 1.6), c[1] + rr(-1.6, 1.6), c[2] + rr(-1.6, 1.6), c[3] * rr(0.85, 1.1), rnd(), w, rr(0.6, 0.9), ph + i * 0.012 + rr(-0.004, 0.004));
  }

  // jellyfish: a = drift centre xyz + radius, b = seed, angular speed, size, phase. Swarms of moon jellyfish in the sunlit
  // water of the clearings; single large medusas deeper down.
  const moon = [], medusa = [];
  for (const c of [[-4, -13, 10, 6, 14], [50, -14, 30, 6, 11], [-6, -16, -92, 7, 13], [-54, -14, -10, 5, 10], [2, -12, 70, 6, 13], [40, -13, -50, 6, 10], [-35, -13, 44, 5, 9]]) {
    if (!ringFree(c[0], c[1], c[2], c[3], 2)) continue;
    const n = round(c[4] * K), dir = rnd() < 0.5 ? -1 : 1;
    for (let i = 0; i < n; i++) moon.push(c[0] + rr(-3, 3), c[1] + rr(-4, 4), c[2] + rr(-3, 3), c[3] * rr(0.4, 1.2), rnd(), rr(0.012, 0.02) * dir, rr(0.28, 0.5), rnd());
  }
  for (let i = 0; i < round(22 * K); i++) {
    const a = rnd() * TAU, r = sqrt(rnd()) * 120, x = cos(a) * r, z = sin(a) * r, y0 = floorY(x, z); if (y0 === null) continue;
    const y = max(y0 + 5, -39) + rr(0, 8), R = rr(2, 5); if (y > -20 || !ringFree(x, y, z, R, 1.5)) continue;
    medusa.push(x, y, z, R, rnd(), rr(0.008, 0.014) * (rnd() < 0.5 ? -1 : 1), rr(0.8, 1.25), rnd());
  }

  // anemones, giant clams and sea snails, on three kinds of ground: the sea floor (patches in the ground cover, round the
  // viewpoints and a scatter along the swim paths), the tops of the floor rocks (points found on the rock's own surface) and
  // the rock walls and overhangs (terrain vertices that face sideways, snapped to the surface like the sponges).
  rseed(16);
  const floorPatch = (x, z, r, nA, nC, nS) => {
    for (let i = 0; i < nA + nC + nS; i++) {
      const a = rnd() * TAU, d = sqrt(rnd()) * r, f = floorPoint(x + cos(a) * d, z + sin(a) * d); if (!f || taken(f[0], f[1], f[2], 0.3)) continue;
      const nrm = f.slice(3);
      if (i < nA) put(anem, f, nrm, rr(0.14, 0.32)); else if (i < nA + nC) put(clam, f, nrm, rr(0.3, 0.55)); else put(snail, f, nrm, rr(0.1, 0.19));
    }
  };
  for (const p of MAGENTA) floorPatch(p[0], p[1], p[2] * 0.8, round(14 * K), round(2 * K), round(2 * K));
  for (const p of HOT) floorPatch(p[0], p[1], p[2] * 0.5, round(12 * K), round(3 * K), round(2 * K));
  for (let i = 0; i < 6; i++) {
    const p = rel(i, 5, 0); floorPatch(p[0], p[1], 5, round(16 * K), round(4 * K), round(3 * K));
    const b = rel(i, 4.5, rr(-2.5, 2.5)), f = floorPoint(b[0], b[1]); if (f && !taken(f[0], f[1], f[2], 0.6)) put(clam, f, f.slice(3), rr(0.8, 1.1)); // one big clam in front of each viewpoint
  }
  for (let i = 0; i < 140 * K; i++) { const p = flyPts[rnd() * flyPts.length | 0], f = floorPoint(p[0] + rr(-6, 6), p[2] + rr(-6, 6)); if (f && !taken(f[0], f[1], f[2], 0.3)) { if (rnd() < 0.7) put(anem, f, f.slice(3), rr(0.14, 0.3)); else put(clam, f, f.slice(3), rr(0.3, 0.5)); } }
  for (const r of floorRocks) { // on the floor rocks: the bigger ones, a few each, on their upper faces
    if (r[3] < 0.45 || rnd() > 0.3 * K) continue;
    const n = 1 + (rnd() * (r[3] > 1 ? 4 : 2) | 0);
    for (let j = 0; j < n; j++) {
      const a = rnd() * TAU, c = rr(0.35, 0.95), sn = sqrt(1 - c * c), [p, nl] = chunkSurface(r[5], [sn * cos(a), c, sn * sin(a)]);
      const w = qv(r[4], p), nw = qv(r[4], nl); if (nw[1] < 0.2) continue;
      const pos = [r[0] + w[0] * r[3], r[1] + w[1] * r[3], r[2] + w[2] * r[3]], pick = rnd();
      if (pick < 0.5) put(anem, pos, nw, rr(0.1, 0.22) * min(1, r[3])); else if (pick < 0.85) put(snail, pos, nw, rr(0.09, 0.16)); else put(clam, pos, nw, rr(0.2, 0.32) * min(1, r[3]));
    }
  }
  for (let i = 0; i < 7000 * K; i++) { // on the walls and overhangs, where the sponges like it
    const k = pickV(), x = T.wp[k], y = T.wp[k + 1], z = T.wp[k + 2];
    if (hypot(x, z) > 170 || y > -8 || abs(T.wn[k + 1]) > 0.75 || rnd() > zw(x, z) * 0.45 || nearFly(x, y, z, 2)) continue;
    const f = snap(x, y, z, [T.wn[k], T.wn[k + 1], T.wn[k + 2]]); if (!f || taken(f[0], f[1], f[2], 0.25)) continue;
    if (rnd() < 0.6) put(anem, f, f.slice(3), rr(0.12, 0.26)); else put(snail, f, f.slice(3), rr(0.09, 0.16));
  }

  // ?parade in the address: one of each kind in a row in front of the first viewpoint, each put first in its list so the
  // tour's first lap (the N key) and ?at= go to it. For looking at them side by side in the same light.
  if (typeof location !== 'undefined' && /[?&]parade\b/.test(location.search)) {
    const P = (r, f = 5) => { const p = rel(0, f, r); return floorPoint(p[0], p[1]); };
    let f;
    if ((f = P(-4.2))) anem.unshift(f[0], f[1], f[2], 0.3, 0.37, f[3], f[4], f[5]);
    if ((f = P(-2.6))) { anem.unshift(f[0], f[1], f[2], 0.55, 1.5, f[3], f[4], f[5]); for (let i = 0; i < 3; i++) clown.unshift(f[0] + f[3] * 0.52, f[1] + f[4] * 0.52, f[2] + f[5] * 0.52, 0.5, 0.2 + i * 0.3, 0.6, 0.2, 0); }
    if ((f = P(-0.9))) clam.unshift(f[0], f[1], f[2], 0.6, 0.6, f[3], f[4], f[5]);
    if ((f = P(0.3, 4))) snail.unshift(f[0], f[1], f[2], 0.18, 0.4, f[3], f[4], f[5]);
    if ((f = P(1.6))) eel.unshift(f[0], f[1] - 0.05, f[2], atan2(POSES[0][2] - f[2], POSES[0][0] - f[0]), 0.3, 1.0, 0, 0.9);
    if ((f = P(3.2))) puffer.unshift(f[0], f[1] + 1.3, f[2], 0.02, 0.5, 0.25, 0.5, 0);
    if ((f = P(5))) squid.unshift(f[0], f[1] + 1.8, f[2], 0.02, 0.5, 0.2, 0.8, 0);
    if ((f = P(-1.5, 8))) moon.unshift(f[0], f[1] + 3.2, f[2], 0.02, 0.3, 0.05, 0.45, 0);
    if ((f = P(2.5, 9))) medusa.unshift(f[0], f[1] + 4, f[2], 0.02, 0.6, 0.05, 1, 0);
  }


  // ---------------------------------------------------------------- four more plants (added in this fork)
  // Seagrass meadows, bull kelp, sea lettuce and red feather seaweed. They are leaves like every other plant here (the 12
  // numbers of `leaf` above), with types 8 to 12 in W_LEAF (shaders.js), but kept in lists of their own so that each
  // species has its own draw distances (main.js). Planted last, with their own random seed, so everything above comes out
  // where it always did. Low detail: half the blades (K), each half as wide again (VW).
  const vegT0 = typeof performance !== 'undefined' ? performance.now() : 0;
  rseed(17);
  const vlist = () => Array.from({ length: nCells }, () => []);
  const vgrass = vlist(), vbull = vlist(), vlett = vlist(), vred = vlist(), bulbs = [], vstat = [0, 0, 0, 0];
  // places to look at them from (the P key and ?plants=n in main.js): [target x, y, z, eye x, y, z]. The eye is put `dist` away
  // and `up` higher, on the side nearest to (tx, tz) that is open water and not inside a kelp column.
  const vegSpots = [];
  const spot = (n, x, y, z, dist, up, tx, tz, force) => {
    if (vegSpots[n] && !force) return;
    const a0 = atan2(tz - z, tx - x);
    for (let j = 0; j < 16; j++) {
      const a = a0 + (j + 1 >> 1) * (j & 1 ? -1 : 1) * TAU / 16, ex = x + cos(a) * dist, ez = z + sin(a) * dist, ey = y + up;
      if (free(ex, ey, ez, 0.5) && free((ex + x) / 2, (ey + y) / 2 + 0.2, (ez + z) / 2, 0.3) && !taken(ex, ey, ez, 1) && !taken((ex + x) / 2, (ey + y) / 2, (ez + z) / 2, 0.5) && (force || kelpDens(ex, ez) < 0.25)) { vegSpots[n] = [x, y, z, ex, ey, ez]; return; }
    }
  };
  const pathSide = (x, z) => { let best = 1e9, q = flyPts[0]; for (const p of flyPts) { const d = hypot(p[0] - x, p[2] - z); if (d > 2 && d < best) { best = d; q = p; } } return q; };
  const VW = LV > 1 ? 1.5 : 1;
  const vleaf = (L, x, y, z, len, yaw, tilt, wid, hA, type, s1, s2, bend) => { L[cellOf(x, z)].push(x, y, z, len, yaw, tilt, wid, hA, type, s1, s2, bend); };
  const FLOW = [-0.877, -0.481], flowYaw = atan2(FLOW[1], FLOW[0]);       // downstream: the opposite of CUR in W_LEAF
  const dirYT = (d) => [atan2(d[2], d[0]), Math.acos(clamp(d[1], -1, 1))];     // a direction as the yaw and tilt a leaf takes
  const viewSpot = (i, f0, f1, spread) => { const f = rr(f0, f1); return rel(i, f, rr(-spread, spread) * f); };   // a point in what viewpoint i looks at
  const sitters = [anem, clam, snail];
  const sittersNear = (x, z, R) => { const o = []; for (const A of sitters) for (let i = 0; i < A.length; i += 8) if (hypot(x - A[i], z - A[i + 2]) < R + 1) o.push(A[i], A[i + 1], A[i + 2], A[i + 3]); return o; };
  const inSitter = (o, x, y, z, r) => { for (let i = 0; i < o.length; i += 4) if (hypot(x - o[i], y - o[i + 1], z - o[i + 2]) < r + o[i + 3] * 1.6) return true; return false; };

  // --- 1. seagrass: meadows of narrow ribbons on open, flat sand. Every blade leans downstream, and the whole meadow
  // lies down and stands up again as the current pulses (mead in W_LEAF), so waves can be seen running over it.
  const sandy = (x, z, R) => {             // open, fairly flat floor of radius R, clear of the ground cover and of dense kelp?
    const c = floorPoint(x, z); if (!c || c[4] < 0.9 || c[1] > -9 || magAt(x, z) > 0.12 || kelpDens(x, z) > 0.5) return null;
    for (let k = 0; k < 6; k++) { const a = k / 6 * TAU, px = x + cos(a) * R * 0.7, pz = z + sin(a) * R * 0.7, f = floorPoint(px, pz); if (!f || f[4] < 0.8 || abs(f[1] - c[1]) > R * 0.4 || magAt(px, pz) > 0.35) return null; }
    return c;
  };
  const meadows = [];
  const tryMeadow = (x, z, R) => { if (hypot(x, z) > 165 || meadows.some((m) => hypot(x - m[0], z - m[1]) < (R + m[2]) * 0.85) || !sandy(x, z, R)) return false; meadows.push([x, z, R]); return true; };
  for (let i = 0; i < 6; i++) { let got = 0; for (let j = 0; j < 50 && got < 2; j++) { const p = viewSpot(i, 7, 24, 0.45); if (tryMeadow(p[0], p[1], rr(3.5, 6))) got++; } }
  for (let i = 10; i < 600; i += 14) { const p = flyPts[i]; for (let j = 0; j < 5; j++) if (tryMeadow(p[0] + rr(-10, 10), p[2] + rr(-10, 10), rr(2.8, 5))) break; }
  for (let j = 0; j < 80 && meadows.length < 30; j++) { const a = rnd() * TAU, r = sqrt(rnd()) * 150; tryMeadow(cos(a) * r, sin(a) * r, rr(3, 6)); }
  for (const [cx, cz, R] of meadows) {
    const near = sittersNear(cx, cz, R), c0 = floorPoint(cx, cz), fnear = flyPts.filter((p) => hypot(p[0] - cx, p[2] - cz) < R + 2);
    if (c0) { const q = pathSide(cx, cz); spot(5, cx, c0[1] + 0.3, cz, R * 0.9 + 2.5, 1.1, q[0], q[2]); }
    for (let i = R * R * PI * 22; i > 0; i--) {                          // about 22 shoots a square metre, 3 to 5 blades each
      const a = rnd() * TAU, r = sqrt(rnd()) * R, x = cx + cos(a) * r, z = cz + sin(a) * r;
      const e = r / R + (fbm(x * 0.35, 3, z * 0.35, 2) - 0.5) * 0.9;     // a ragged outline with thin spots, taller toward the middle
      const nb = 3 + (rnd() * 3 | 0), tall = 0.75 + 0.55 * clamp(1 - e, 0, 1) + rr(-0.12, 0.12);
      if (e > 0.88 || magAt(x, z) > 0.25 || nearPose(x, z, 2.2)) continue;
      const f = floorPoint(x, z); if (!f || f[4] < 0.78 || fnear.some((p) => hypot(x - p[0], z - p[2]) < 1.3 && p[1] - f[1] < 1.6) || inSitter(near, x, f[1], z, 0.1) || taken(x, f[1], z, 0.12)) continue;
      for (let j = 0; j < nb; j++) {
        const keep = rnd() < K, len = rr(0.4, 0.72) * tall;
        if (keep) vleaf(vgrass, x + rr(-0.05, 0.05), f[1] - 0.05, z + rr(-0.05, 0.05), len, flowYaw + rr(-0.6, 0.6), rr(0.08, 0.42), rr(0.05, 0.08) * VW, 0, 8, rnd(), rnd(), rr(0.44, 0.68));
      }
      vstat[0]++;
    }
  }

  // --- 2. bull kelp: one thin stalk from the floor to a float that holds it up, and a bundle of long streamers trailing
  // downstream from the float. Tall accents in open water, alone or two or three together. The stalk is a chain of straight
  // pieces (type 9), wider toward the float; the float is drawn by vsBulb / fsBulb from `bulbs` (8 numbers: centre xyz,
  // height above the foot, radius, seed, lean x, lean z); the streamers are type 10.
  const bullAt = (x, z) => {
    const f = floorPoint(x, z); if (!f || f[1] > -16 || kelpDens(x, z) > 0.3 || nearPose(x, z, 5) || flyPts.some((p) => hypot(x - p[0], z - p[2]) < 3.5)) return false;
    // height: 55 to 92% of the depth at its foot (a different share for every plant, from where it stands), never under the
    // 9 to 17 m it used to have, and its float stays 3 to 7 m below the surface
    const y0 = f[1], H = min(-rr(3, 7) - y0, max(rr(9, 17), -y0 * (0.55 + 0.37 * hashXZ(x, z)))); if (H < 8) return false;
    const lean = rr(0.08, 0.2) * H, side = rr(-0.06, 0.06) * H, wob = rnd() * TAU;
    const at = (h) => { const t = h / H, l = lean * pow(t, 1.8); return [x + FLOW[0] * l - FLOW[1] * side * t * t + sin(wob + t * 4) * 0.12 * t, y0 + h, z + FLOW[1] * l + FLOW[0] * side * t * t + cos(wob + t * 3) * 0.12 * t]; };
    for (let h = 1.5; h <= H + 2; h += 1.5) { const q = at(min(h, H)); if (!free(q[0], q[1] + max(h - H, 0), q[2], 0.5)) return false; }
    const nS = Math.ceil(H / 1.6), s1 = rnd(); let d = [0, 1, 0], top = at(H);
    for (let j = 0; j < nS; j++) {
      const p0 = at(H * j / nS), p1 = at(H * (j + 1) / nS), l = hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]);
      d = [(p1[0] - p0[0]) / l, (p1[1] - p0[1]) / l, (p1[2] - p0[2]) / l];
      const [yaw, tilt] = dirYT(d);
      vleaf(vbull, p0[0], p0[1] - (j ? 0 : 0.1), p0[2], l * 1.04 + (j ? 0 : 0.1), yaw, tilt, mix(0.07, 0.15, pow((j + 0.5) / nS, 1.5)), p0[1] - y0, 9, s1, rnd(), 0.3);
    }
    const R = rr(0.2, 0.28), c = [top[0] + d[0] * R * 2.5, top[1] + d[1] * R * 2.5, top[2] + d[2] * R * 2.5];
    bulbs.push(c[0], c[1], c[2], c[1] - y0, R, rnd(), d[0] / d[1], d[2] / d[1]);
    { const q = pathSide(c[0], c[2]); spot(6, c[0], c[1] - 1, c[2], 7.5, -1.5, q[0], q[2]); }
    for (let j = round(rr(15, 22)); j > 0; j--) {                        // the streamers, from the crown of the float
      const keep = rnd() < K, a = rnd() * TAU, len = rr(2.4, 4.8);
      if (keep) vleaf(vbull, c[0] + d[0] * R * 0.7 + cos(a) * R * 0.4, c[1] + d[1] * R * 0.7, c[2] + d[2] * R * 0.7 + sin(a) * R * 0.4, len, flowYaw + rr(-0.5, 0.5), rr(1.15, 1.6), rr(0.16, 0.27) * VW, c[1] - y0, 10, rnd(), rnd(), rr(0.3, 0.44));
    }
    vstat[1]++;
    return true;
  };
  const bullGroup = (x, z) => { if (!bullAt(x, z)) return false; for (let j = (rnd() * 3 | 0) * (LV > 1 ? 0.5 : 1); j >= 1; j--) bullAt(x + rr(-4, 4), z + rr(-4, 4)); return true; };
  const bullSites = [];
  const tryBull = (x, z) => { if (hypot(x, z) > 160 || bullSites.some((b) => hypot(x - b[0], z - b[1]) < 9) || !bullGroup(x, z)) return false; bullSites.push([x, z]); return true; };
  for (let i = 0; i < 6; i++) { let got = 0; for (let j = 0; j < 40 && got < 2; j++) { const p = viewSpot(i, 14, 32, 0.42); if (tryBull(p[0], p[1])) got++; } }
  for (let i = 20; i < 600; i += 22) { const p = flyPts[i]; for (let j = 0; j < 4; j++) if (tryBull(p[0] + rr(-13, 13), p[2] + rr(-13, 13))) break; }
  for (let j = 0; j < 60 && bullSites.length < 34; j++) { const a = rnd() * TAU, r = sqrt(rnd()) * 150; tryBull(cos(a) * r, sin(a) * r); }

  // --- 3. sea lettuce and 4. red feather seaweed, both on rock. A lettuce is a rosette of broad ruffled sheets (type 11)
  // spreading from one point; a red tuft is a handful of feather fronds (type 12) standing off the rock and curving over.
  const allSit = sittersNear(0, 0, 1e4);
  const basis = (n) => { const [t, b] = tangent(n); return [t, b]; };
  const lettuceAt = (p, n, size) => {
    if (inSitter(allSit, p[0], p[1], p[2], size * 0.6) || taken(p[0], p[1], p[2], size * 0.5)) return false;
    const [t, b] = basis(n), a0 = rnd() * TAU, nb = round(rr(6, 10));
    for (let j = 0; j < nb; j++) {
      const keep = rnd() < (LV > 1 ? 0.6 : 1), a = a0 + j * TAU / nb + rr(-0.3, 0.3), el = rr(0.75, 1.4), ce = cos(el), se = sin(el), len = size * rr(0.7, 1.2);
      const d = [n[0] * ce + (t[0] * cos(a) + b[0] * sin(a)) * se, n[1] * ce + (t[1] * cos(a) + b[1] * sin(a)) * se, n[2] * ce + (t[2] * cos(a) + b[2] * sin(a)) * se], [yaw, tilt] = dirYT(d);
      if (keep) vleaf(vlett, p[0] - n[0] * 0.03, p[1] - n[1] * 0.03, p[2] - n[2] * 0.03, len, yaw, tilt, len * rr(1.2, 1.6) * (LV > 1 ? 1.25 : 1), 0, 11, rnd(), rnd(), rr(0.4, 0.62));
    }
    vstat[2]++; if (size > 0.24) { const q = pathSide(p[0], p[2]); spot(7, p[0], p[1], p[2], 1.3, 0.45, q[0], q[2]); }
    return true;
  };
  const redAt = (p, n, size) => {
    if (inSitter(allSit, p[0], p[1], p[2], size * 0.3) || taken(p[0], p[1], p[2], size * 0.3)) return false;
    const [t, b] = basis(n), a0 = rnd() * TAU, nf = round(rr(5, 9));
    for (let j = 0; j < nf; j++) {
      const keep = rnd() < (LV > 1 ? 0.6 : 1), a = a0 + j * TAU / nf + rr(-0.4, 0.4), el = rr(0.1, 0.65), ce = cos(el), se = sin(el), len = size * rr(0.65, 1.25);
      let d = [n[0] * ce + (t[0] * cos(a) + b[0] * sin(a)) * se, n[1] * ce + (t[1] * cos(a) + b[1] * sin(a)) * se + 0.25 * (1 - abs(n[1])), n[2] * ce + (t[2] * cos(a) + b[2] * sin(a)) * se];   // on a wall they reach up a little
      const l = hypot(...d); d = d.map((v) => v / l);
      const [yaw, tilt] = dirYT(d);
      if (keep) vleaf(vred, p[0] - n[0] * 0.03, p[1] - n[1] * 0.03, p[2] - n[2] * 0.03, len, yaw, tilt, len * rr(0.34, 0.48) * (LV > 1 ? 1.25 : 1), 0, 12, rnd(), rnd(), rr(0.3, 0.5));
    }
    vstat[3]++; if (size > 0.45) { const q = pathSide(p[0], p[2]); spot(8, p[0], p[1] + 0.2, p[2], 1.3, 0.4, q[0], q[2]); }
    return true;
  };
  // on the floor rocks: lettuce on the upper faces, red tufts on the sides
  for (const r of floorRocks) {
    if (r[3] < 0.5) continue;
    const u = rnd(), nL = u < 0.5 * K ? 1 + (rnd() * (r[3] > 1 ? 3 : 2) | 0) : 0, nR = rnd() < 0.3 * K ? 1 + (rnd() * 2 | 0) : 0;
    for (let j = 0; j < nL + nR; j++) {
      const a = rnd() * TAU, c = j < nL ? rr(0.3, 0.95) : rr(-0.15, 0.5), sn = sqrt(1 - c * c), [pl, nl] = chunkSurface(r[5], [sn * cos(a), c, sn * sin(a)]);
      const w = qv(r[4], pl), nw = qv(r[4], nl), pos = [r[0] + w[0] * r[3], r[1] + w[1] * r[3], r[2] + w[2] * r[3]];
      if (Dw(pos[0] + nw[0] * 0.3, pos[1] + nw[1] * 0.3, pos[2] + nw[2] * 0.3) > 0) continue;     // that face is buried in the sea floor
      if (j < nL) { if (nw[1] > 0.15) lettuceAt(pos, nw, rr(0.16, 0.3) * min(1.2, 0.6 + r[3] * 0.5)); } else redAt(pos, nw, rr(0.3, 0.55));
    }
  }
  // on the rock itself: lettuce where it is light (upward faces, not too deep), red tufts on walls and ledges anywhere;
  // more of both in what the viewpoints look at, and red round the wreck and the whale's tail
  const seen = (x, z) => { for (let i = 0; i < 6; i++) { const p = POSES[i]; let fx = p[3] - p[0], fz = p[5] - p[2]; const l = hypot(fx, fz), dx = x - p[0], dz = z - p[2], f = (dx * fx + dz * fz) / l; if (f > 3 && f < 30 && abs(dx * fz - dz * fx) / l < f * 0.5) return 1; } return 0; };
  for (let i = 0; i < 60000; i++) {
    const k = pickV(), x = T.wp[k], y = T.wp[k + 1], z = T.wp[k + 2], ny = T.wn[k + 1], u = rnd(), v = rnd(), sz = rnd();
    if (hypot(x, z) > 168 || y > -7) continue;
    const vis = seen(x, z), rock = zw(x, z), wreck = sstep(20, 9, hypot(x - 59.5, z - 6)), tail = sstep(12, 5, hypot(x + 5, z + 4));
    const pL = (ny > 0.35 && y > -40 ? 0.03 + 0.09 * vis : 0) * K, pR = (ny > -0.3 && ny < 0.8 ? 0.012 + 0.03 * rock + 0.05 * vis + 0.12 * wreck + 0.14 * tail : 0) * K;
    if ((u >= pL && v >= pR) || magAt(x, z) > 0.2 || nearFly(x, y, z, 1.5) || nearPose(x, z, 2.5)) continue;
    const f = snap(x, y, z, [T.wn[k], ny, T.wn[k + 2]]); if (!f) continue;
    if (u < pL) lettuceAt(f, f.slice(3), mix(0.15, 0.32, sz)); else redAt(f, f.slice(3), mix(0.36, 0.72, sz));
  }
  for (let j = round(26 * K); j > 0; j--) { const a = rnd() * TAU, r = rr(2.5, 7), f = floorPoint(-5 + cos(a) * r, -4 + sin(a) * r); if (f && !nearPose(f[0], f[2], 2.5)) redAt(f, f.slice(3), rr(0.4, 0.7)); }   // round the foot of the whale's tail
  // Colonies in plain sight. The viewpoints look up and out, so small plants scattered on the rock are easy to miss from
  // them: for each viewpoint, up to three patches of red tufts on rock faces and three of sea lettuce on ledges are planted
  // where it looks (within about 30 degrees of its line of sight, 6 to 21 m away), on rock that faces the eye with nothing
  // but water in between.
  const colonies = [];                           // per viewpoint: how many red and lettuce patches it got (for the ?plants console line)
  for (let i = 0; i < 6; i++) {
    const P0 = POSES[i], ey = gy(P0[0], P0[2]) + P0[1], got = [[], []];
    let ax = [P0[3] - P0[0], P0[4] - ey, P0[5] - P0[2]]; const al = hypot(...ax); ax = ax.map((v) => v / al);
    const rl = hypot(ax[0], ax[2]), rt = [-ax[2] / rl, 0, ax[0] / rl], up = [rt[1] * ax[2] - rt[2] * ax[1], rt[2] * ax[0] - rt[0] * ax[2], rt[0] * ax[1] - rt[1] * ax[0]];   // the picture's right and up
    for (let j = 0; j < 90000 && got[0].length + got[1].length < 6; j++) {
      const k = pickV(), x = T.wp[k], y = T.wp[k + 1], z = T.wp[k + 2], dx = x - P0[0], dy = y - ey, dz = z - P0[2], d = hypot(dx, dy, dz), fw = dx * ax[0] + dy * ax[1] + dz * ax[2];
      if (d < 6 || d > 28 || y > -7 || fw < 4 || abs(dx * rt[0] + dz * rt[2]) > fw * 0.72 || abs(dx * up[0] + dy * up[1] + dz * up[2]) > fw * 0.48) continue;   // inside the frame
      const nx = T.wn[k], ny = T.wn[k + 1], nz = T.wn[k + 2]; if (-(nx * dx + ny * dy + nz * dz) / d < 0.22) continue;                                             // facing the eye
      const kind = ny > 0.45 && got[1].length < 3 ? 1 : 0;                // 1 = lettuce (on a ledge), 0 = red tufts
      if (got[kind].length >= 3 || ny > 0.9 || magAt(x, z) > 0.3 || got[0].concat(got[1]).some((q) => hypot(q[0] - x, q[1] - y, q[2] - z) < 3.5)) continue;
      let clear = true; for (let q = 1; q < 8 && clear; q++) clear = Dw(P0[0] + dx * q / 8, ey + dy * q / 8, P0[2] + dz * q / 8) < 0;
      const f = clear && snap(x, y, z, [nx, ny, nz]); if (!f) continue;
      got[kind].push(f);
      const nrm = f.slice(3), [t, b] = tangent(nrm);
      if (!colonies.some((c) => c[kind]) && got[kind].length === 1) vegSpots[kind ? 7 : 8] = [f[0], f[1], f[2], f[0] - dx / d * 3, f[1] - dy / d * 3, f[2] - dz / d * 3];   // the plant tour stops at the first patch of each, seen from 3 m along the viewpoint's own line of sight
      const far = clamp(d / 13, 1, 1.5);
      for (let m = round(rr(5, 8) * (LV > 1 ? 0.6 : 1)); m > 0; m--) {
        const a = rnd() * TAU, r = sqrt(rnd()) * 1.1, sz = rnd(), g = snap(f[0] + (t[0] * cos(a) + b[0] * sin(a)) * r, f[1] + (t[1] * cos(a) + b[1] * sin(a)) * r, f[2] + (t[2] * cos(a) + b[2] * sin(a)) * r, nrm);
        if (g) { if (kind) lettuceAt(g, g.slice(3), mix(0.22, 0.4, sz) * far); else redAt(g, g.slice(3), mix(0.5, 0.9, sz) * far); }
      }
    }
    colonies.push([got[0].length, got[1].length]);
  }

  // ?plants in the address: one clump of each new species in a row 7 m in front of the first viewpoint (and the counts
  // on the console), for looking at them side by side; works together with ?parade
  if (typeof location !== 'undefined' && /[?&]plants\b/.test(location.search)) {
    const P = (r, f = 7) => { const p = rel(0, f, r); return floorPoint(p[0], p[1]); };
    let f; const real6 = vegSpots[6], V0 = POSES[0];
    if ((f = P(-0.5))) spot(0, f[0], f[1] + 0.4, f[2], 6.5, 1.4, V0[0], V0[2], 1);
    if ((f = P(-4.5))) { spot(1, f[0], f[1] + 0.3, f[2], 3, 0.9, V0[0], V0[2], 1); for (let i = 0; i < 300; i++) { const a = rnd() * TAU, r = sqrt(rnd()) * 1.3, g = floorPoint(f[0] + cos(a) * r, f[2] + sin(a) * r); if (g) for (let j = 0; j < 4; j++) vleaf(vgrass, g[0] + rr(-0.05, 0.05), g[1] - 0.05, g[2] + rr(-0.05, 0.05), rr(0.4, 0.8), flowYaw + rr(-0.6, 0.6), rr(0.08, 0.42), rr(0.05, 0.08) * VW, 0, 8, rnd(), rnd(), rr(0.44, 0.68)); } }
    if ((f = P(-1.6))) { spot(2, f[0], f[1] + 0.1, f[2], 1.5, 0.6, V0[0], V0[2], 1); lettuceAt(f, f.slice(3), 0.3); }
    if ((f = P(0.6))) { spot(3, f[0], f[1] + 0.25, f[2], 1.7, 0.6, V0[0], V0[2], 1); redAt(f, f.slice(3), 0.6); }
    vegSpots[6] = 0; for (let j = 0; j < 12; j++) { const q = rel(0, 10 + j * 0.5, 4 + j * 0.4); if (bullAt(q[0], q[1])) break; }
    vegSpots[4] = vegSpots[6]; vegSpots[6] = real6;
    console.log('plants (counts, not an error): planted in ' + round(performance.now() - vegT0) + ' ms; ' + meadows.length + ' meadows / ' + vstat[0] + ' shoots, ' + vstat[1] + ' bull kelp at ' + bullSites.length + ' sites, ' + vstat[2] + ' lettuces, ' + vstat[3] + ' red tufts; patches in view of viewpoints 1-6 (red+lettuce): ' + colonies.map((c) => c[0] + '+' + c[1]).join(' ') + '; blades ' +
      [vgrass, vbull, vlett, vred].map((L) => L.reduce((n, a) => n + a.length / 12, 0)).join(' / '));
  }

  // ---------------------------------------------------------------- second round of animals (added in this fork)
  // Sharks, barracudas, crabs, abalone, two spiny puffers, clownfish at ordinary anemones, morays in the darkest places.
  // Each block has a random seed of its own, so nothing above moves. Lists hold 8 numbers an animal, as for the others;
  // what the numbers mean is written at each list. PARADE: put one of each first in its list, in front of viewpoint 1.
  const PARADE = typeof location !== 'undefined' && /[?&]parade\b/.test(location.search);
  const shark = [], hammer = [], cuda = [], crab = [], abalone = [];
  const brainc = [], seafan = [], redc = [];                          // corals: a = where it stands xyz + size, b = seed + the surface normal

  // ---- sharks and barracudas: rseed(18)
  rseed(18);
  {
    const T0 = performance.now();
    // the viewpoints' eyes and lines of sight, to tell what shows in their pictures
    const EYES = POSES.map((p) => { const ey = gy(p[0], p[2]) + p[1], d = [p[3] - p[0], p[4] - ey, p[5] - p[2]], l = hypot(...d); return [p[0], ey, p[2], d[0] / l, d[1] / l, d[2] / l]; });
    const inView = (e, x, y, z) => {                 // in the picture from eye e, 7 to 46 m off, with only water in between? (returns the distance)
      const dx = x - e[0], dy = y - e[1], dz = z - e[2], d = hypot(dx, dy, dz), f = dx * e[3] + dy * e[4] + dz * e[5]; if (d < 7 || d > 46 || f < 5) return 0;
      const r = (dz * e[3] - dx * e[5]) / hypot(e[3], e[5]); if (abs(r) > f * 0.8 || sqrt(max(d * d - f * f - r * r, 0)) > f * 0.5) return 0;
      for (let q = 1; q < 12; q++) if (Dw(e[0] + dx * q / 12, e[1] + dy * q / 12, e[2] + dz * q / 12) > 0) return 0;
      return d;
    };
    // the big things that are not terrain rock, as x, y, z, radius: the boulders (those in mid water rise and sink a
    // little), the wreck and the whale's tail
    const BIG = [59.5, -21, 6, 19, -5, gy(-5, -4) + 7, -4, 8];   // (the tail's ball was 10 m: no shark could come anywhere near the first viewpoint, which looks at it)
    for (let m = 0; m < 4; m++) { const a = solids[m] || []; for (let i = 0; i < a.length; i += 12) if (a[i + 3] > 0.6) BIG.push(a[i], a[i + 1], a[i + 2], a[i + 3] * 1.15 + a[i + 11]); }
    const clearOf = (B, x, y, z, r) => { for (let i = 0; i < B.length; i += 4) { const dx = x - B[i], dy = y - B[i + 1], dz = z - B[i + 2], q = B[i + 3] + r; if (dx * dx + dy * dy + dz * dz < q * q) return false; } return true; };
    const within = (x, z, R) => { const B = []; for (let i = 0; i < BIG.length; i += 4) { const dx = BIG[i] - x, dz = BIG[i + 2] - z, q = R + BIG[i + 3]; if (dx * dx + dz * dz < q * q) B.push(BIG[i], BIG[i + 1], BIG[i + 2], BIG[i + 3]); } return B; };
    const pathDist = (x, z) => { let d = 1e9; for (const p of flyPts) d = min(d, hypot(x - p[0], z - p[2])); return d; };

    // is there kelp within about 2 m of (x, y, z)? From the footprints the kelp columns left for the skylight (cells of
    // 1.5 m, from each column's foot to its top), and the bull kelp's sites
    const kelpNear = (x, y, z) => {
      const hx = round((x - OX) / VS / 2), hy = floor((y - OY) / VS / 2), hz = round((z - OZ) / VS / 2); if (hy < 0 || hy >= NY / 2) return false;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (kelpAbs[hx + a + NX / 2 * (hy + NY / 2 * (hz + b))] > 0) return true;
      return y < -21 && bullSites.some((s) => hypot(x - s[0], z - s[1]) < 4);
    };

    // A patrol loop: the ellipse (R, 0.8 R) round (x, z) at height y, as whereIs() in main.js and lapAt() in the shaders go
    // round it. null unless there is open water all the way round for a body r wide that rises and sinks by `rise`, 6 m
    // or more from every viewpoint, off the swim path, clear of the boulders, the wreck and the whale's tail, and with
    // kelp near no more than about half of it. Otherwise [x, y, z, R, worth, how well it shows at each viewpoint]: a point
    // of the loop in a viewpoint's picture counts 1 up to 14 m off and quickly less further away (32 for a whole loop
    // that near); the worth is for a loop that shows nowhere: wide, little kelp, near the swim path.
    const loopAt = (x, y, z, R, r, rise) => {
      const N = max(32, round(R * 2.5)), pts = []; let kelp = 0;
      for (let k = 0; k < N; k++) {
        const a = k / N * TAU, px = x + cos(a) * R, pz = z + sin(a) * R * 0.8;
        if (px * px + pz * pz > 145 * 145 || !free(px, y + rise, pz, r) || !free(px, y - rise, pz, r)) return null;
        pts.push(px, pz);
      }
      const B = within(x, z, R + r + rise), lo = y - rise, FP = flyPts.filter((p) => lo < p[1] + 3 && lo > p[1] - 13 && hypot(p[0] - x, p[2] - z) < R + 3);   // (the swim path's points that matter here: nearFly() on all of them is slow)
      for (let k = 0; k < N; k++) {
        const px = pts[k * 2], pz = pts[k * 2 + 1];
        if (FP.some((p) => hypot(px - p[0], pz - p[2]) < 3) || !clearOf(B, px, y, pz, r + rise) || EYES.some((e) => hypot(px - e[0], y - e[1], pz - e[2]) < 6 + r)) return null;
        if (kelpNear(px, y, pz) && (kelp += 1 / N) > 0.55) return null;   // (a third at first; with the kelp grown taller that left almost no loop anywhere near a viewpoint)
      }
      const show = EYES.map((e) => { let n = 0, s = 0; for (let k = 0; k < N; k++) { const d = inView(e, pts[k * 2], y, pts[k * 2 + 1]); if (d) { n++; s += min(1, 196 / (d * d)); } } return n < 3 ? 0 : s / N * 32 * (1 - kelp) + 0.1 * R; });
      return [x, y, z, R, (0.25 * R + 6 / (1 + pathDist(x, z) / 8)) * (1 - 1.5 * kelp), show];
    };
    // candidates: three in four are tried where the viewpoints look (all of them at viewpoint `only`, if given), the rest
    // round the swim path
    const loops = (n, r, rise, R0, R1, only, dMax) => {     // dMax: how far ahead of the viewpoint a loop's centre may lie (44 m unless given)
      const L = [];
      for (let i = 0; i < n; i++) {
        let x, y, z; const R = rr(R0, R1);
        if (i % 4 || only !== undefined) { const e = EYES[only === undefined ? i % 6 : only], d = rr(8, dMax || 44); x = e[0] + e[3] * d + rr(-14, 14); z = e[2] + e[5] * d + rr(-14, 14); y = clamp(e[1] + e[4] * d + rr(-3, 4), -40, -9); }   // about the height the viewpoint looks at there (it was up to 7 m above that and never below -36: over the head of a viewpoint that stands at -42)
        else { const p = flyPts[floor(rnd() * flyPts.length)]; x = p[0] + rr(-25, 25); z = p[2] + rr(-25, 25); y = rr(-36, -9); }
        const c = loopAt(x, y, z, R, r, rise); if (c) L.push(c);
      }
      return L;
    };
    // The best loop of L that keeps its distance from the loops taken already: the one that shows best at a viewpoint
    // which has no loop yet (`first`: at that viewpoint, if any shows there); when every viewpoint has one or none is
    // left that shows, the one worth most. It is added to `picked` and its viewpoint to shown[0].
    const picked = [], shown = [0];
    const best = (L, first) => {
      let top = null, tv = 0, ti = -1;
      for (const c of L) {
        if (picked.some((o) => hypot(c[0] - o[0], c[2] - o[2]) < 0.7 * (c[3] + o[3]) + 5 && abs(c[1] - o[1]) < 7)) continue;
        let v = c[4] * 0.1, vi = -1;
        for (let i = 0; i < 6; i++) if (c[5][i] && !(shown[0] & (1 << i)) && (first === undefined || first === i) && 10 + c[5][i] > v) { v = 10 + c[5][i]; vi = i; }
        if (v > tv) { tv = v; top = c; ti = vi; }
      }
      if (top) { picked.push(top); if (ti >= 0) shown[0] |= 1 << ti; }
      return top;
    };

    // grey reef sharks: a = loop centre xyz + radius, b = seed, angular speed (its sign is the direction round the loop),
    // size (length in metres), phase (where on the loop it starts, 0..1). Each has a loop of its own in open water at
    // mid depth, a little over 1 m/s. The first goes where viewpoint 1 looks; then the hammerheads get their loop (below),
    // then every viewpoint that still has no loop in its picture gets one of its own where the water allows it (so up
    // to six sharks), and the count is made up to five (three on Low) with the best loops left.
    // They are 3 to 4 m long (hammerheads 4.6 to 5.8 m). At their first size, 1.6 to 2.1 m, they looked tiny in a garden
    // whose manta rays are 7 to 10 m across, so the loops are wider and want more room round them than they did.
    const sharkL = loops(14000, 2.0, 1.0, 9, 24), hamL = loops(10000, 3.4, 1.8, 12, 28);
    const showsAt = (L, i) => L.filter((c) => c[5][i]);                      // the loops of L that are in viewpoint i's picture
    // a loop for viewpoint i: first one whose centre is within 24 m ahead of it (a shark 25 m off in the haze still looks
    // small), then anywhere in its picture
    const own = (i) => best(showsAt(loops(9000, 2.0, 1.0, 9, 18, i, 24), i), i) || best(showsAt(loops(6000, 2.0, 1.0, 9, 18, i, 32), i), i) || best(showsAt(loops(6000, 2.0, 1.0, 9, 18, i), i), i) || best(showsAt(sharkL, i), i);
    const sharkLoops = [own(0) || best(sharkL)], hamLoop = best(hamL);
    for (let i = 1; i < 6; i++) if (!(shown[0] & (1 << i))) { const c = own(i); if (c) sharkLoops.push(c); }
    while (sharkLoops.length < (K < 1 ? 3 : 5)) { const c = best(sharkL); if (!c) break; sharkLoops.push(c); }
    for (const c of sharkLoops) if (c) shark.push(c[0], c[1], c[2], c[3], rnd(), rr(1.0, 1.4) / (0.9 * c[3]) * (rnd() < 0.5 ? -1 : 1), rr(3.0, 3.9), rnd());

    // hammerheads: the same eight numbers as the reef sharks. A loose group (three on High, two on Low) shares one loop:
    // each a little further out, higher or lower, and 8 to 11 m behind the one before, all at the same pace round it.
    if (hamLoop) {
      const c = hamLoop, w = rr(0.9, 1.15) / (0.9 * c[3]) * (rnd() < 0.5 ? -1 : 1); let ph = rnd();
      for (let j = 0; j < (K < 1 ? 2 : 3); j++) { hammer.push(c[0], c[1] + [0, -1.6, 1.6][j], c[2], c[3] + [0, 2.2, -2.2][j], rnd(), w, rr(4.6, 5.8), ph); ph -= Math.sign(w) * rr(8, 11) / (0.9 * c[3] * 6.3); }
    }

    // barracudas: a = where it is xyz + heading (the angle of its nose round the vertical), b = seed (1 or more: not
    // steered), speed and bend in one number (see vsCuda), size (length in metres), pitch. These are only where they
    // start: cudaUpdate() in main.js moves them and writes the numbers afresh every frame. They live in loose groups;
    // each group gets up to 14 spots in open mid water (3 m and more over the floor, out of the kelp) where its fish
    // may hang, and the straight lines between spots that are open water all the way (8 to 25 m long, not steep) are
    // noted down for their dashes: CUDA_NAV in creatures.js.
    rseed(118);                                     // (their own stream, so the groups are the same on every detail level)
    const upYaw = atan2(-FLOW[1], -FLOW[0]), groups = [];
    const cudaGroup = (cx, cy, cz) => {
      const B = within(cx, cz, 44), spots = [], ok = (x, y, z, r) => free(x, y, z, r) && clearOf(B, x, y, z, r);
      for (let j = 0; j < 260 && spots.length < 14; j++) {
        const a = rnd() * TAU, d = sqrt(rnd()) * 13, x = cx + cos(a) * d, z = cz + sin(a) * d, y = cy + rr(-4, 4), fy = floorY(x, z);
        if (y > -5 || fy === null || y < fy + 3 || !ok(x, y, z, 1.8) || !ok(x, y - 1.5, z, 0.8) || kelpNear(x, y, z) || nearFly(x, y, z, 2.5)) continue;
        if (EYES.some((e) => hypot(x - e[0], y - e[1], z - e[2]) < 6) || spots.some((s) => hypot(x - s[0], y - s[1], z - s[2]) < 3.5)) continue;
        spots.push([x, y, z]);
      }
      const line = (p, q, d) => {                   // open water all the way from p to q, and kelp near no more than a fifth of it
        const n = Math.ceil(d / 0.5); let kelp = 0;
        for (let i = 1; i < n; i++) { const u = i / n, x = mix(p[0], q[0], u), y = mix(p[1], q[1], u), z = mix(p[2], q[2], u); if (!ok(x, y, z, 1) || !free(x, y - 1.4, z, 0.4) || (kelpNear(x, y, z) && ++kelp > n * 0.2)) return false; }
        return true;
      };
      const links = spots.map(() => []);
      for (let i = 0; i < spots.length; i++) for (let j = i + 1; j < spots.length; j++) {
        const p = spots[i], q = spots[j], d = hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
        if (d >= 8 && d <= 25 && abs(p[1] - q[1]) < d * 0.35 && line(p, q, d)) { links[i].push(j); links[j].push(i); }
      }
      let good = 0, mask = 0; for (const l of links) good += l.length > 1;
      EYES.forEach((e, i) => { let n = 0; spots.forEach((s, k) => { if (links[k].length) n += inView(e, s[0], s[1], s[2]); }); if (n >= 3) mask |= 1 << i; });
      return { c: [cx, cy, cz], spots, links, rocks: within(cx, cz, 62), good, mask };
    };
    // one group where each of these viewpoints looks, in this order, until there are enough (three on High, two on Low):
    // of nine tries 8 to 15 m in front of the viewpoint, the one with the most well-connected spots
    for (const i of [0, 4, 1, 2, 5, 3]) {
      if (groups.length >= (K < 1 ? 2 : 3)) break;
      let top = null; const e = EYES[i], fl = hypot(e[3], e[5]);
      for (let j = 0; j < 9; j++) {
        const d = rr(8, 15), s = rr(-6, 6), x = e[0] + e[3] / fl * d - e[5] / fl * s, z = e[2] + e[5] / fl * d + e[3] / fl * s, y = clamp(e[1] + d * 0.42 + rr(-1, 3), -40, -8);
        if (groups.some((g) => hypot(g.c[0] - x, g.c[2] - z) < 42)) continue;
        const g = cudaGroup(x, y, z); if (g.good >= 6 && g.mask & (1 << i) && (!top || g.good > top.good)) top = g;
      }
      if (top) groups.push(top);
    }
    const cudaL = [];
    groups.forEach((g, gi) => {
      const order = g.spots.map((_, k) => k).filter((k) => g.links[k].length).sort((p, q) => g.links[q].length - g.links[p].length);
      for (let j = round(rr(3, K < 1 ? 4 : 5)); j > 0 && order.length; j--) { const k = order.splice(floor(rnd() * min(order.length, 6)), 1)[0], s = g.spots[k]; cudaL.push([s[0], s[1], s[2], upYaw + rr(-0.2, 0.2), 0.01 + 0.98 * rnd(), 0.5, rr(1.0, 1.4), 0, gi, k]); }
      CUDA_NAV.groups.push({ c: g.c, spots: g.spots, links: g.links, rocks: g.rocks });
    });

    // ?parade: one of each first in its list, behind and above the row in front of viewpoint 1, side-on to it at the start
    if (PARADE) {
      const v = POSES[0], fx = v[3] - v[0], fz = v[5] - v[2], fl = hypot(fx, fz), ph = ((atan2(fz / fl, fx / fl / 0.8) / 6.3) % 1 + 1) % 1;
      const at = (f, r, up) => { const p = rel(0, f, r), y = floorY(p[0], p[1]); return y === null ? null : [p[0], y + up, p[1]]; };
      let p;
      if ((p = at(12.5, 5.6, 3.2))) shark.unshift(p[0], p[1], p[2], 0.02, 0.5, 0.2, 3.4, ph);
      if ((p = at(11.5, -4.5, 6.2))) hammer.unshift(p[0], p[1], p[2], 0.02, 0.5, 0.2, 5.0, ph);
      if ((p = at(6, -3.2, 2.5))) cudaL.unshift([p[0], p[1], p[2], atan2(fz, fx) - PI / 2, 1.5, 0.5, 1.2, 0, -1, -1]);
    }
    for (const f of cudaL) { cuda.push(...f.slice(0, 8)); CUDA_NAV.home.push([f[8], f[9]]); }
    // ?cuda in the address (the barracudas' test switch, see cudaUpdate in main.js) also says where they all are
    if (typeof location !== 'undefined' && /[?&](cuda|stats)\b/.test(location.search)) {
      console.log('sharks (a note, not an error): loops that passed: ' + sharkL.length + ' for sharks, ' + hamL.length + ' for hammerheads');
      // (for each viewpoint a loop shows at: the viewpoint's number and, in brackets, how near the loop comes to its eye, in metres)
      const nearest = (c, e) => { let d = 1e9; for (let k = 0; k < 48; k++) { const a = k / 48 * TAU; d = min(d, hypot(c[0] + cos(a) * c[3] - e[0], c[1] - e[1], c[2] + sin(a) * c[3] * 0.8 - e[2])); } return d; };
      const f1 = (v) => v.toFixed(1), lp = (c) => (c ? [f1(c[0]), f1(c[1]), f1(c[2]), f1(c[3])].join(' ') + ' v' + c[5].map((v, i) => (v ? (i + 1) + '(' + round(nearest(c, EYES[i])) + ')' : '')).join('') : 'none');
      console.log('sharks and barracudas (a note, not an error): placed in ' + round(performance.now() - T0) + ' ms; shark loops (x y z radius, then the viewpoints they show at) ' + sharkLoops.map(lp).join(' | ') + '; hammerheads ' + lp(hamLoop) + ' x' + hammer.length / 8 +
        '; barracuda groups (x y z, spots, lines, fish) ' + groups.map((g, i) => g.c.map(f1).join(' ') + ', ' + g.spots.length + ', ' + g.links.reduce((n, l) => n + l.length, 0) / 2 + ', ' + cudaL.filter((f) => f[8] === i).length).join(' | '));
    }
  }


  // ---- crabs, abalone and the two spiny puffers: rseed(19)
  rseed(19);
  // Crabs. 8 numbers each: its home x, y, z (on the ground), size (the carapace's width in metres), seed (below 1 a blue
  // crab, from 1 up an orange one), the ground's normal there x, y, z. The page moves them (crabUpdate in main.js: they bolt
  // from the diver and walk home again), so each crab's home ground is measured here and handed over as crabRun,
  // CRAB_RAYS * 2 numbers a crab: for each of CRAB_RAYS directions across the plane of its home (the angle counted from the
  // first towards the second of the two directions planeBasis() gives for the normal), first how far it can go (m) before a
  // rock or stone, a sponge or coral, an anemone or clam, a step in the floor or steep ground is in the way, then, for each again, how
  // much the real floor rises per metre that way (the crab is lifted by that, so it neither floats nor sinks on curved ground).
  // Ones and twos: a few in front of each viewpoint, some at the foot of floor rocks, some along the swim paths, and some
  // perched on top of floor rocks (those have nowhere to run: they just crouch).
  const crabRun = [], UP19 = [0, 1, 0];
  // Every loose rock a crab could run into: the floor rocks, and the stones bedded in the ground (`chunks`: the same kind of
  // shape as the boulders, meshChunk() of the seeds below; of the pebbles only those from PEBBLE up, the rest it steps over).
  // A stone is [x, y, z, scale, quaternion, the seed of its shape, has it fine detail, its cut planes, the floor rock it is or null].
  const STONE_SD = [3, 11, 29, 5, 17, 41, 9], PEBBLE = 0.12;
  const stonePl = STONE_SD.map((sd) => { rseed(100 + sd); const pl = []; for (let i = 0; i < 4; i++) { const q = qRand(), l = hypot(q[0], q[1], q[2]) || 1; pl.push([q[0] / l, q[1] / l, q[2] / l, rr(0.8, 0.98)]); } return pl; });
  rseed(19);                                       // (the line above used the random numbers: start this block's own run again)
  const stonesNear = (x, z, R) => {
    const o = [], cell = (v, O) => clamp(floor((v - O) / CELLW), 0, CELLS - 1);
    for (const r of floorRocks) if (hypot(x - r[0], z - r[2]) < R + r[3] * 1.5) o.push([r[0], r[1], r[2], r[3], r[4], CHUNK_SEEDS[r[5]], true, chunkPl[r[5]], r]);
    for (let cz = cell(z - R - 4, OZ); cz <= cell(z + R + 4, OZ); cz++) for (let cx = cell(x - R - 4, OX); cx <= cell(x + R + 4, OX); cx++) for (let m = 0; m < NCHUNK; m++) {
      const a = chunks[m][cx + CELLS * cz];
      for (let i = 0; i < a.length; i += 12) if ((m < 6 || a[i + 3] >= PEBBLE) && hypot(x - a[i], z - a[i + 2]) < R + a[i + 3] * 1.5) o.push([a[i], a[i + 1], a[i + 2], a[i + 3], [a[i + 4], a[i + 5], a[i + 6], a[i + 7]], STONE_SD[m], m > 2 && m < 6, stonePl[m], null]);
    }
    return o;
  };
  // how far the surface of a meshChunk(sd) shape is from its middle in the direction d (unit, in the stone's own space)
  const lumpR = (sd, det, pl, d) => {
    const r = 1 + (fbm(d[0] * 1.6 + sd, d[1] * 1.6, d[2] * 1.6, 2) - 0.5) * 0.9 + (det ? (fbm(d[0] * 4 + sd, d[1] * 4, d[2] * 4, 2) - 0.5) * 0.25 : 0);
    let px = d[0] * r, py = d[1] * r * 0.8, pz = d[2] * r;
    for (const q of pl) { const e = px * q[0] + py * q[1] + pz * q[2] - q[3]; if (e > 0) { px -= q[0] * e; py -= q[1] * e; pz -= q[2] * e; } }
    return hypot(px, py, pz);
  };
  // is (x, y, z) inside one of these stones, or nearer than m to its surface? (skip: a floor rock to leave out)
  const inRock = (stones, x, y, z, m, skip) => {
    for (const r of stones) {
      if (skip && r[8] === skip) continue;
      const q = r[4], l = qv([-q[0], -q[1], -q[2], q[3]], [(x - r[0]) / r[3], (y - r[1]) / r[3], (z - r[2]) / r[3]]), ll = hypot(l[0], l[1], l[2]);
      if (ll > 1.6 + m / r[3]) continue;
      if (ll < 0.05 || ll - lumpR(r[5], r[6], r[7], [l[0] / ll, l[1] / ll, l[2] / ll]) < m / r[3]) return true;
    }
    return false;
  };
  const obstNear = (x, z, R) => { const o = []; for (const A of [anem, clam]) for (let i = 0; i < A.length; i += 8) if (hypot(x - A[i], z - A[i + 2]) < R + 1) o.push(A[i], A[i + 1], A[i + 2], A[i + 3] * 0.6); return o; };
  const inObst = (o, x, y, z, m) => { for (let i = 0; i < o.length; i += 4) if (hypot(x - o[i], y - o[i + 1], z - o[i + 2]) < m + o[i + 3]) return true; return false; };
  const blocked19 = (rocks, obst, x, y, z, m) => taken(x, y, z, m) || inRock(rocks, x, y + 0.06, z, m) || inObst(obst, x, y, z, m);
  const CR_STEP = 0.15, CR_MAX = 2.7;
  const crabRays = (f, rocks, obst) => {
    const [t0, b0] = planeBasis(f.slice(3)), out = new Array(CRAB_RAYS * 2).fill(0);
    for (let j = 0; j < CRAB_RAYS; j++) {
      const th = j / CRAB_RAYS * TAU, c = cos(th), s = sin(th), dx = t0[0] * c + b0[0] * s, dy = t0[1] * c + b0[1] * s, dz = t0[2] * c + b0[2] * s, dev = []; let prev = 0;
      for (let r = CR_STEP; r < CR_MAX + 0.01; r += CR_STEP) {
        const x = f[0] + dx * r, y = f[1] + dy * r, z = f[2] + dz * r, g = snap(x, y + 0.6, z, UP19);
        if (!g || g[4] < 0.6 || abs(g[1] - y - prev) > CR_STEP * 0.7) break;                    // no floor, steep, or a step in it
        if (blocked19(rocks, obst, x, g[1], z, 0.24)) { dev.pop(); break; }                     // something in the way: stop short of it
        prev = g[1] - y; dev.push(prev);
      }
      // the longest stretch along which the floor keeps within 3.5 cm of one straight slope
      let n = dev.length, slope = 0;
      for (; n > 0; n--) {
        let sxx = 0, sxy = 0; for (let q = 0; q < n; q++) { const r = (q + 1) * CR_STEP; sxx += r * r; sxy += r * dev[q]; }
        slope = sxy / sxx; let ok = abs(slope) < 0.4; for (let q = 0; q < n && ok; q++) if (abs(dev[q] - slope * (q + 1) * CR_STEP) > 0.035) ok = false;
        if (ok) break;
      }
      out[j] = n * CR_STEP; out[CRAB_RAYS + j] = n ? slope : 0;
    }
    return out;
  };
  const crabSeed = () => rnd() + (rnd() < 0.5 ? 1 : 0);
  const crabClear = (x, y, z, d) => { for (let i = 0; i < crab.length; i += 8) if (hypot(x - crab[i], y - crab[i + 1], z - crab[i + 2]) < d) return false; return true; };
  const crabAt = (x, z) => {                       // one on the floor at (x, z), if it is a fit place with room to run
    if (hypot(x, z) > 168) return false;
    const f = floorPoint(x, z); if (!f || f[4] < 0.8 || !free(f[0], f[1] + 0.7, f[2], 0.4) || !crabClear(f[0], f[1], f[2], 0.9)) return false;
    // 0.30 to 0.46 m across the shell (it was 0.14 to 0.24: from a few metres off, and they run before you are nearer, nobody saw them)
    const sz = rr(0.30, 0.46), rocks = stonesNear(f[0], f[2], CR_MAX + 0.5), obst = obstNear(f[0], f[2], CR_MAX + 0.5);
    if (blocked19(rocks, obst, f[0], f[1], f[2], sz * 0.95)) return false;
    const run = crabRays(f, rocks, obst); let far = 0, roomy = 0; for (let j = 0; j < CRAB_RAYS; j++) { far = max(far, run[j]); if (run[j] >= 0.75) roomy++; }
    if (far < 1.4 || roomy < 4) return false;
    put(crab, f, f.slice(3), sz, crabSeed()); crabRun.push(...run); return true;
  };
  // a point on floor rock r where its surface faces the world direction d (unit): [position, normal]
  const rockPoint = (r, d) => { const [p, nl] = chunkSurface(r[5], qv([-r[4][0], -r[4][1], -r[4][2], r[4][3]], d)), w = qv(r[4], p); return [[r[0] + w[0] * r[3], r[1] + w[1] * r[3], r[2] + w[2] * r[3]], qv(r[4], nl)]; };
  const crabOnRock = (r) => {                      // one perched on top of floor rock r
    const a = rnd() * TAU, c = rr(0.86, 1), sn = sqrt(1 - c * c), [p, n] = rockPoint(r, [sn * cos(a), c, sn * sin(a)]), sz = rr(0.26, 0.36);
    if (n[1] < 0.82 || p[1] > -6 || !free(p[0], p[1] + 0.7, p[2], 0.4) || !crabClear(p[0], p[1], p[2], 0.8)) return false;
    if (inRock(stonesNear(p[0], p[2], 1), p[0], p[1] + 0.05, p[2], sz * 0.8, r) || inObst(obstNear(p[0], p[2], 1), p[0], p[1], p[2], sz) || inSitter(sittersNear(p[0], p[2], 1), p[0], p[1], p[2], 0.05)) return false;
    put(crab, p, n, sz, crabSeed()); crabRun.push(...new Array(CRAB_RAYS * 2).fill(0)); return true;
  };
  const crabPair = (x, z) => {                     // one, and now and then a second one close by
    if (!crabAt(x, z)) return 0;
    if (rnd() < 0.35) for (let j = 0; j < 8; j++) { const a = rnd() * TAU, d = rr(1.0, 1.6); if (crabAt(x + cos(a) * d, z + sin(a) * d)) return 2; }
    return 1;
  };
  {
    const bigRocks = floorRocks.filter((r) => r[3] > 0.5 && r[3] < 2.7 && flyPts.some((p) => hypot(p[0] - r[0], p[2] - r[2]) < 16));
    for (let i = 0; i < 6; i++) for (let j = 0, n = 0; j < 400 && n < max(4, round(7 * K)); j++) { const p = viewSpot(i, 3.6, 10, 0.42); n += crabPair(p[0], p[1]); }   // in the open in front of each viewpoint, beyond the distance at which they run
    for (let j = 0, n = 0; j < 3000 && n < round(34 * K) && bigRocks.length; j++) {                                                                          // at the foot of floor rocks
      const r = bigRocks[rnd() * bigRocks.length | 0], a = rnd() * TAU, d = r[3] * rr(1.05, 1.3) + rr(0.3, 0.7); n += crabPair(r[0] + cos(a) * d, r[2] + sin(a) * d);
    }
    for (let j = 0, n = 0; j < 600 && n < round(14 * K) && bigRocks.length; j++) { const r = bigRocks[rnd() * bigRocks.length | 0]; if (r[3] > 0.8 && crabOnRock(r)) n++; }   // on top of them
    for (let j = 0, n = 0; j < 2000 && n < round(22 * K); j++) { const p = flyPts[rnd() * flyPts.length | 0]; n += crabPair(p[0] + rr(-7, 7), p[2] + rr(-7, 7)); }           // along the swim paths
  }

  // Abalone. 8 numbers each: x, y, z (a point on the rock it holds on to), size (the shell's length in metres), seed, the
  // rock's normal there x, y, z. They do not move from their place (they only clamp down when the diver comes close; that
  // is done in their shader). On the tops and sides of floor rocks, those in front of the viewpoints first, and on the rock
  // walls beside the swim paths.
  const abAt = (p, n, sz) => {
    for (let i = 0; i < abalone.length; i += 8) if (hypot(p[0] - abalone[i], p[1] - abalone[i + 1], p[2] - abalone[i + 2]) < 0.32) return false;
    if (p[1] > -6 || taken(p[0], p[1], p[2], 0.12) || !crabClear(p[0], p[1], p[2], 0.3) || inSitter(sittersNear(p[0], p[2], 1), p[0], p[1], p[2], sz * 0.5)) return false;
    put(abalone, p, n, sz); return true;
  };
  const abOnRock = (r, a) => {                     // on floor rock r, on the side that faces the compass direction a
    const c = rr(0.05, 0.92), sn = sqrt(1 - c * c), [p, n] = rockPoint(r, [sn * cos(a), c, sn * sin(a)]);
    if (n[1] < -0.15) return false;
    const g = snap(p[0], p[1] + 0.5, p[2], UP19); if (g && p[1] < g[1] + 0.1) return false;                      // not where the rock is in the ground
    if (inRock(stonesNear(p[0], p[2], 1), p[0] + n[0] * 0.04, p[1] + n[1] * 0.04, p[2] + n[2] * 0.04, 0.03, r)) return false;   // nor inside its neighbour
    return abAt(p, n, rr(0.12, 0.22) * min(1, r[3] * 1.6));
  };
  {
    const rocksFor = floorRocks.filter((r) => r[3] > 0.42 && r[3] < 3);
    for (let i = 0; i < 6; i++) {                  // the rocks nearest in front of each viewpoint, on the side that faces it
      const P = POSES[i], q = rel(i, 6, 0), near = rocksFor.filter((r) => hypot(r[0] - q[0], r[2] - q[1]) < 7 && hypot(r[0] - P[0], r[2] - P[2]) > 2.5).sort((a, b) => hypot(a[0] - q[0], a[2] - q[1]) - hypot(b[0] - q[0], b[2] - q[1])).slice(0, round(3 * K));
      for (const r of near) for (let j = 0, n = 0; j < 20 && n < 1 + (rnd() < 0.5); j++) if (abOnRock(r, atan2(P[2] - r[2], P[0] - r[0]) + rr(-1, 1))) n++;
    }
    const pathRocks = rocksFor.filter((r) => flyPts.some((p) => hypot(p[0] - r[0], p[2] - r[2]) < 12));
    for (let j = 0, n = 0; j < 900 && n < round(24 * K) && pathRocks.length; j++) if (abOnRock(pathRocks[rnd() * pathRocks.length | 0], rnd() * TAU)) n++;
    for (let j = 0, n = 0; j < 60000 && n < round(22 * K); j++) {   // on the rock walls, like the wall anemones, where a diver on the swim paths comes past
      const k = pickV(), x = T.wp[k], y = T.wp[k + 1], z = T.wp[k + 2];
      if (hypot(x, z) > 170 || y > -8 || abs(T.wn[k + 1]) > 0.7 || nearFly(x, y, z, 2) || !nearFly(x, y, z, 11)) continue;
      const f = snap(x, y, z, [T.wn[k], T.wn[k + 1], T.wn[k + 2]]); if (f && abAt(f, f.slice(3), rr(0.13, 0.22))) n++;
    }
    // the first in the list (where ?at=abalone and the tour go first) is the one that faces the sun most squarely away from the
    // kelp's shade (0.25, 0.94, -0.23 is the sun's direction, SUN in main.js)
    { let top = -9, at = 0; for (let i = 0; i < abalone.length; i += 8) { const sc = abalone[i + 5] * 0.25 + abalone[i + 6] * 0.94 - abalone[i + 7] * 0.23 - kelpDens(abalone[i], abalone[i + 2]) * 2; if (sc > top) { top = sc; at = i; } } if (at) abalone.unshift(...abalone.splice(at, 8)); }
  }

  // The two spiny pufferfish: the same 8 numbers as the other pufferfish (loop centre x, y, z, loop radius, seed, angular
  // speed, size, phase) with a seed from 1 up, which the puffer shaders draw as the bigger, spotted kind with long spines.
  // One a few metres off the first viewpoint and one off the fourth, on a small loop off to one side of the view; first in
  // the list, so ?at=puffer and the tour go to them first (after the parade's own, if there is a parade).
  {
    const sp = [];
    for (const [i, side] of [[0, -1], [3, 1]]) for (let j = 0; j < 60; j++) {
      const P = POSES[i], fw = 6 + (j ? rr(-1, 2) : 0), p = rel(i, fw, side * (j ? rr(1.7, 2.6) : 2.1)), R = rr(1.1, 1.4), y0 = floorY(p[0], p[1]); if (y0 === null) continue;
      const cy = P[1] + gy(P[0], P[2]), y = max(y0 + 1.4, cy + (P[4] - cy) * fw / hypot(P[3] - P[0], P[5] - P[2]) - 0.2 + (j ? rr(-0.5, 0.5) : 0));    // at the height the view passes at (a viewpoint's own height is still counted from the floor here)
      if (!ringFree(p[0], y, p[1], R, 0.9)) continue;
      sp.push(p[0], y, p[1], R, 1 + rnd(), rr(0.07, 0.1) * side * 3 / R, rr(0.75, 0.9), rnd()); break;
    }
    puffer.splice(PARADE ? 8 : 0, 0, ...sp);
  }

  if (PARADE) {   // one blue crab, one orange crab and one abalone first in their lists, in front of the parade's row where it has gaps
    const P = (r, fw) => { for (let j = 0; j < 30; j++) { const p = rel(0, fw + (j ? rr(-0.3, 0.3) : 0), r + (j ? rr(-0.3, 0.3) : 0)), f = floorPoint(p[0], p[1]); if (f && !blocked19(stonesNear(f[0], f[2], 1), obstNear(f[0], f[2], 1), f[0], f[1], f[2], 0.25)) return f; } return null; };
    const one = (f, sd) => { crab.unshift(f[0], f[1], f[2], 0.4, sd, f[3], f[4], f[5]); crabRun.unshift(...crabRays(f, stonesNear(f[0], f[2], CR_MAX + 0.5), obstNear(f[0], f[2], CR_MAX + 0.5))); };
    let f;
    if ((f = P(0.67, 3.6))) one(f, 1.62);
    if ((f = P(-1.25, 3.6))) one(f, 0.31);
    if ((f = P(-0.17, 3.2))) abalone.unshift(f[0], f[1], f[2], 0.2, 0.45, f[3], f[4], f[5]);
  }


  // ---- clownfish at ordinary anemones, morays in the darkest places: rseed(20)
  rseed(20);
  // Clownfish at ordinary anemones. Until now they lived only at anemones planted for them (the hosts, seed 1 to 2); here
  // small groups move in with about one in six of the upright neon anemones of some size, and with the two nearest each
  // viewpoint. Same 8 numbers as the others (a = home xyz + hover radius, b = seed, wander speed, size, 0), but the radius
  // is only about the anemone's own size, so they stay within reach of its arms, and the fish are smaller.
  {
    const nA = anem.length / 8, has = new Uint8Array(nA);
    const moveIn = (i) => {
      const o = i * 8, sc = anem[o + 3]; if (has[i] || anem[o + 4] >= 1 || sc < 0.26 || anem[o + 6] < 0.55) return false;
      const hx2 = anem[o] + anem[o + 5] * sc * 0.9, hy2 = anem[o + 1] + anem[o + 6] * sc * 0.9, hz2 = anem[o + 2] + anem[o + 7] * sc * 0.9;
      if (!free(hx2, hy2 + sc, hz2, sc * 0.8)) return false;
      has[i] = 1;
      for (let j = 2 + (rnd() < 0.4); j > 0; j--) clown.push(hx2, hy2, hz2, sc * rr(0.9, 1.3), rnd(), rr(0.55, 0.8), rr(0.1, 0.14) * (j === 1 ? 1.25 : 1), 0);
      return true;
    };
    for (const p of POSES) {                                     // two groups within sight of each viewpoint
      const near = []; for (let i = 0; i < nA; i++) { const d = hypot(anem[i * 8] - p[0], anem[i * 8 + 1] - p[1], anem[i * 8 + 2] - p[2]); if (d > 2.5 && d < 10) near.push([d, i]); }
      near.sort((a, b) => a[0] - b[0]); let got = 0; for (const c of near) if (got < 2 && moveIn(c[1])) got++;
    }
    for (let i = 0; i < nA; i++) if (rnd() < 0.17 * K) moveIn(i);
  }

  // Morays in the wreck: they look out between the planks of the hull, on both sides, clear of the breaches (in a breach the
  // packed end of the body would show in the opening) and of the parts that lie in the ground. Their own random stream, put
  // back afterwards, so what follows is as before. Same 8 numbers as the other eels; in the list they come before the
  // dark-place ones (eelWreck = [number of the first, how many]; ?at=eel&i=wreck, &j=1.. for the next ones).
  const eelWreck = [eel.length / 8, 0];
  {
    const keep = _seed; rseed(22);
    const BR = shipBreaches(...(SHIP_HOLE = shipHole()));
    const nearHole = (x, ph) => BR.some((h) => { const a = (x - h[0]) / (h[2] + 0.7), b = (ph - h[1]) / (h[3] + 0.14); return a * a + b * b < 1.5; });
    const cand = [];
    for (let i = 0; i < 700; i++) {
      const x = rr(-15, 14.5), ph = rr(0.25, 1.4) * (rnd() < 0.5 ? -1 : 1), lean = rr(-0.6, 0.6);
      if (nearHole(x, ph)) continue;
      const p = shipPt(x, ph, 0.2), l = hypot(p[1] + 0.5, p[2] * 1.3) || 1, v = qv(SHIP_Q, p), e = [SHIP_AT[0] + v[0], SHIP_AT[1] + v[1], SHIP_AT[2] + v[2]];
      let f = qv(SHIP_Q, [lean, (p[1] + 0.5) / l, p[2] * 1.3 / l]); f = [f[0], f[1] * 0.7 + 0.12, f[2]]; const fl = hypot(...f); f = f.map((c) => c / fl);   // out of the hull, a little upward
      if (Dw(e[0], e[1], e[2]) > -0.25 || !free(e[0] + f[0] * 1.2, e[1] + f[1] * 1.2, e[2] + f[2] * 1.2, 0.45) || !free(e[0] + f[0] * 2.4, e[1] + f[1] * 2.4, e[2] + f[2] * 2.4, 0.6)) continue;
      let dp = 1e9; for (const q of flyPts) dp = min(dp, hypot(e[0] - q[0], e[1] - q[1], e[2] - q[2]));
      if (dp < 2.5) continue;                                                         // not in the swim path
      cand.push([dp + rr(0, 6), e, f]);                                               // the ones nearest the swim path first, more or less
    }
    cand.sort((a, b) => a[0] - b[0]);
    const got = [], want = max(5, round(10 * K));
    for (const c of cand) {
      if (got.length >= want) break;
      let ok = true; for (const g of got) if (hypot(c[1][0] - g[1][0], c[1][1] - g[1][1], c[1][2] - g[1][2]) < 4) ok = false;
      for (let i = 0; i < eel.length && ok; i += 8) if (hypot(c[1][0] - eel[i], c[1][1] - eel[i + 1], c[1][2] - eel[i + 2]) < 2.5) ok = false;
      if (ok) got.push(c);
    }
    for (const c of got) eel.push(c[1][0], c[1][1], c[1][2], atan2(c[2][2], c[2][0]), rnd(), rr(0.85, 1.15), 0, Math.asin(clamp(c[2][1], -1, 1)));
    eelWreck[1] = got.length; _seed = keep;
  }

  // Morays in the darkest places: a third colouring (orange-brown with blue spots; seed 2 to 3 tells the shader), living in
  // holes in the rock itself, where the least light from the sky arrives: under overhangs, in clefts, in the grotto.
  // skyAt reads the baked sky light (the g channel of the half-resolution volume made above). Same 8 numbers as the other
  // eels: a = hole xyz + yaw, b = seed, size, 0 (the ground does not bob), pitch.
  {
    const skyAt = (x, y, z) => volD[(clamp(round((x - OX) / VS / 2), 0, hx - 1) + hx * (clamp(round((y - OY) / VS / 2), 0, hy - 1) + hy * clamp(round((z - OZ) / VS / 2), 0, hz - 1))) * 2 + 1] / 255;
    const cand = [];
    for (let i = 0; i < 9000; i++) {
      const k = pickV(), x = T.wp[k], y = T.wp[k + 1], z = T.wp[k + 2], n = [T.wn[k], T.wn[k + 1], T.wn[k + 2]];
      if (y > -9 || n[1] < -0.5 || n[1] > 0.8 || hypot(x, z) > 150) continue;        // a wall or a slope, not a ceiling, not flat floor
      let f = [n[0], n[1] * 0.6 + 0.15, n[2]]; const fl = hypot(...f); f = f.map((c) => c / fl);   // it looks out of the rock, a little upward
      if (!free(x + f[0] * 1.2, y + f[1] * 1.2, z + f[2] * 1.2, 0.45) || !free(x + f[0] * 2.4, y + f[1] * 2.4, z + f[2] * 2.4, 0.6)) continue;
      const sky = (skyAt(x + n[0], y + n[1], z + n[2]) + skyAt(x + f[0] * 2.5, y + f[1] * 2.5, z + f[2] * 2.5)) * 0.5;
      if (sky > 0.3 || taken(x, y, z, 0.6)) continue;
      let dp = 1e9; for (const p of flyPts) dp = min(dp, hypot(x - p[0], y - p[1], z - p[2]));
      if (dp < 3 || dp > 45) continue;                                                // near enough to the swim path to be found, not in it
      cand.push([sky + dp * 0.002, x, y, z, f]);
    }
    cand.sort((a, b) => a[0] - b[0]);
    const dark = []; const want = round(18 * K);
    for (const c of cand) {
      if (dark.length >= want) break;
      let ok = true; for (const d of dark) if (hypot(c[1] - d[1], c[2] - d[2], c[3] - d[3]) < 8) ok = false;
      for (let i = 0; i < eel.length && ok; i += 8) if (hypot(c[1] - eel[i], c[2] - eel[i + 1], c[3] - eel[i + 2]) < 5) ok = false;
      if (ok) dark.push(c);
    }
    for (const c of dark) eel.push(c[1], c[2], c[3], atan2(c[4][2], c[4][0]), 2 + rnd(), rr(0.85, 1.2), 0, Math.asin(clamp(c[4][1], -1, 1)));
    if (PARADE) { const q = rel(0, 6.6, 2.4), f = floorPoint(q[0], q[1]); if (f) eel.splice(8, 0, f[0], f[1] - 0.05, f[2], atan2(POSES[0][2] - f[2], POSES[0][0] - f[0]), 2.4, 1.1, 0, 0.9); }   // second in the list: ?parade&at=eel&i=1
    if (typeof location !== 'undefined' && /[?&]stats\b/.test(location.search)) console.log('stats (not an error): boulders settled ' + settled.length + ' (' + bigSettled.length + ' big), kelp leaves ' + big.reduce((n, a) => n + a.length / 12, 0) + ', clownfish ' + clown.length / 8 + ', eels ' + eel.length / 8 + ' of which dark-place ' + dark.length + ' from ' + cand.length + ' candidates, darkest sky ' + (cand.length ? cand[0][0].toFixed(3) : '-'));
  }

  // Corals: brain corals on open, lit floor; sea fans on rock walls, ledges and the tops of floor rocks, where the current
  // reaches them; red cushion coral in small groups on rocks. A few of each are put where each viewpoint looks.
  rseed(21);
  {
    const skyAt = (x, y, z) => volD[(clamp(round((x - OX) / VS / 2), 0, hx - 1) + hx * (clamp(round((y - OY) / VS / 2), 0, hy - 1) + hy * clamp(round((z - OZ) / VS / 2), 0, hz - 1))) * 2 + 1] / 255;
    const far = (L, p, d) => { for (let i = 0; i < L.length; i += 8) if (hypot(p[0] - L[i], p[1] - L[i + 1], p[2] - L[i + 2]) < d) return false; return true; };   // no other of list L within d
    const clearOf = (p, r) => !taken(p[0], p[1], p[2], r) && far(anem, p, r + 0.35) && far(clam, p, r + 0.5) && far(brainc, p, r + 0.9) && far(seafan, p, 0.7) && far(redc, p, r + 0.2);
    const brainAt = (x, z, sc) => { const f = floorPoint(x, z); if (!f || f[4] < 0.7 || f[1] < -42 || skyAt(f[0], f[1] + 1.5, f[2]) < 0.2 || !clearOf(f, sc) || nearPose(f[0], f[2], sc + 1.5)) return false; put(brainc, f, f.slice(3), sc); return true; };
    const onRock = (r, up0, up1) => {             // a point on floor rock r whose surface faces between up0 and up1 (1 = straight up): [position, normal] or null
      const a = rnd() * TAU, c = rr(up0, up1), sn = sqrt(1 - c * c), [p, nl] = chunkSurface(r[5], [sn * cos(a), c, sn * sin(a)]), w = qv(r[4], p), nw = qv(r[4], nl);
      return nw[1] < -0.1 ? null : [[r[0] + w[0] * r[3], r[1] + w[1] * r[3], r[2] + w[2] * r[3]], nw];
    };
    const fanAt = (p, n, sc) => { if (!clearOf(p, 0.3) || !free(p[0] + n[0] * 0.3 + 0 * sc, p[1] + n[1] * 0.3 + sc * 0.6, p[2] + n[2] * 0.3, sc * 0.35) || skyAt(p[0], p[1] + 1, p[2]) < 0.18) return false; put(seafan, p, n, sc); return true; };
    // red coral goes on the rock's upper half only: on a steep side a cushion hangs like a tongue
    const redAtRock = (r, n0) => { let got = 0; for (let j = 0; j < n0; j++) { const s = onRock(r, 0.4, 0.95); if (s && clearOf(s[0], 0.15)) { put(redc, s[0], s[1], rr(0.16, 0.42) * min(1, 0.5 + r[3] * 0.5)); got++; } } return got; };
    // where each viewpoint looks: two brain corals on the floor, and on the nearest rocks a sea fan or two and some red coral
    for (let i = 0; i < 6; i++) {
      for (let j = 0, got = 0; j < 14 && got < 2; j++) { const p = viewSpot(i, 4.5, 10, 0.55); if (brainAt(p[0], p[1], rr(0.5, 1.0))) got++; }
      const near = floorRocks.map((r) => [hypot(r[0] - POSES[i][0], r[2] - POSES[i][2]), r]).filter((c) => c[0] > 3.5 && c[0] < 13 && c[1][3] > 0.55 && seen(c[1][0], c[1][2])).sort((a, b) => a[0] - b[0]);
      let fans = 0, reds = 0;
      for (const c of near) {
        if (fans < 2) { const s = onRock(c[1], 0.75, 1); if (s && fanAt(s[0], s[1], rr(0.7, 1.2))) fans++; }
        if (reds < 3 && redAtRock(c[1], 3)) reds++;
        if (fans >= 2 && reds >= 3) break;
      }
    }
    // the rest of the garden
    for (let i = 0; i < 1500 * K; i++) { const p = flyPts[rnd() * flyPts.length | 0]; brainAt(p[0] + rr(-18, 18), p[2] + rr(-18, 18), rr(0.3, 0.85) * (rnd() < 0.1 ? 1.6 : 1)); }
    for (const r of floorRocks) {
      if (r[3] < 0.5) continue;
      if (rnd() < 0.10 * K) { const s = onRock(r, 0.7, 1); if (s) fanAt(s[0], s[1], rr(0.5, 1.1) * min(1.3, 0.6 + r[3] * 0.4)); }
      if (rnd() < 0.14 * K) redAtRock(r, 2 + (rnd() * 3 | 0));
      if (r[3] > 1.3 && rnd() < 0.2) { const s = onRock(r, 0.85, 1); if (s && clearOf(s[0], 0.3) && skyAt(s[0][0], s[0][1] + 1, s[0][2]) > 0.3) put(brainc, s[0], s[1], rr(0.25, 0.45)); }
    }
    for (let i = 0; i < 5200 * K; i++) {          // rock walls and ledges
      const k = pickV(), x = T.wp[k], y = T.wp[k + 1], z = T.wp[k + 2], ny = T.wn[k + 1];
      if (hypot(x, z) > 165 || y > -8 || y < -44 || ny < -0.15 || ny > 0.8 || nearFly(x, y, z, 2.5)) continue;
      const f = snap(x, y, z, [T.wn[k], ny, T.wn[k + 2]]); if (!f) continue;
      if (rnd() < 0.3) fanAt(f, f.slice(3), rr(0.5, 1.4)); else if (rnd() < 0.5 && clearOf(f, 0.15)) put(redc, f, f.slice(3), rr(0.18, 0.5));
    }
    if (PARADE) {                                  // a row of their own, behind the animals' row
      let q = rel(0, 7.6, -3.4), f = floorPoint(q[0], q[1]); if (f) brainc.unshift(f[0], f[1], f[2], 0.7, 0.21, f[3], f[4], f[5]);
      q = rel(0, 7.6, -1.9); f = floorPoint(q[0], q[1]); if (f) seafan.unshift(f[0], f[1], f[2], 1.0, 0.63, f[3], f[4], f[5]);
      q = rel(0, 7.6, -0.6); f = floorPoint(q[0], q[1]); if (f) redc.unshift(f[0], f[1], f[2], 0.4, 0.35, f[3], f[4], f[5]);
    }
    if (typeof location !== 'undefined' && /[?&]stats\b/.test(location.search)) {
      // how many of a list stand in what each viewpoint looks at (3 m to `far` ahead, within the picture's width; rock in between is not tested)
      const inPicture = (arr, far) => POSES.map((P) => { let fx = P[3] - P[0], fz = P[5] - P[2]; const l = hypot(fx, fz); let n = 0; for (let i = 0; i < arr.length; i += 8) { const dx = arr[i] - P[0], dz = arr[i + 2] - P[2], f = (dx * fx + dz * fz) / l; if (f > 3 && f < far && abs(dx * fz - dz * fx) / l < f * 0.7) n++; } return n; }).join(' ');
      console.log('stats (not an error): in the picture at viewpoints 1 to 6: crabs within 12 m ' + inPicture(crab, 12) + '; morays within 15 m ' + inPicture(eel, 15) + ' (morays in all ' + eel.length / 8 + ', of them in the wreck ' + eelWreck[1] + ' from number ' + eelWreck[0] + ')' + '; shark loops whose centre is within 45 m ' + inPicture(shark, 45) + '; hammerheads within 45 m ' + inPicture(hammer, 45));
    }
    if (typeof location !== 'undefined' && /[?&]stats\b/.test(location.search)) console.log('stats (not an error): sharks ' + shark.length / 8 + ' (' + Array.from({ length: shark.length / 8 }, (v, i) => shark[i * 8 + 6].toFixed(1) + ' m on a ' + shark[i * 8 + 3].toFixed(0) + ' m loop').join(', ') + '), hammerheads ' + hammer.length / 8 + ', barracudas ' + cuda.length / 8 + ', crabs ' + crab.length / 8 + ', abalone ' + abalone.length / 8 + ', morays ' + eel.length / 8);
    if (typeof location !== 'undefined' && /[?&]stats\b/.test(location.search)) console.log('stats (not an error): brain corals ' + brainc.length / 8 + ', sea fans ' + seafan.length / 8 + ', red cushion corals ' + redc.length / 8);
  }

  const sol = { data: [], ranges: [] }; let si = 0;
  for (let m = 0; m < 12; m++) { const a = solids[m] || []; sol.ranges.push([si, a.length / 12]); si += a.length / 12; for (let i = 0; i < a.length; i++) sol.data.push(a[i]); }
  const packC = (L) => {
    let n = 0; const start = new Uint32Array(nCells + 1);
    for (let c = 0; c < nCells; c++) { start[c] = n; n += L[c].length / 12; }
    start[nCells] = n;
    const data = new Float32Array(n * 12), lo = new Float32Array(nCells).fill(1e9), hi = new Float32Array(nCells).fill(-1e9);
    let k = 0;
    for (let c = 0; c < nCells; c++) { const a = L[c]; for (let i = 0; i < a.length; i += 12) { for (let j = 0; j < 12; j++) data[k++] = a[i + j]; lo[c] = min(lo[c], a[i + 1] - 3); hi[c] = max(hi[c], a[i + 1] + 3); } }
    return { data, n, start, lo, hi };
  };
  return { gy, glints: new Float32Array(glints), chunks: chunks.map(packC), props: props.map(packC), big: pack(big), bigF: pack(big, 2, 1.5), small: pack(small), vgrass: pack(vgrass), vgrassF: pack(vgrass, 3, 1.8), vbull: pack(vbull), vlett: pack(vlett), vlettF: pack(vlett, 2, 1.4), vred: pack(vred), vredF: pack(vred, 2, 1.4), bulbs: new Float32Array(bulbs), vegSpots, solids: { data: new Float32Array(sol.data), ranges: sol.ranges }, bubbles: new Float32Array(bubbles), volD, gm, fish: new Float32Array(fish), mantas: new Float32Array(mantas), snow,
    brainc: new Float32Array(brainc), seafan: new Float32Array(seafan), redc: new Float32Array(redc),
    shark: new Float32Array(shark), hammer: new Float32Array(hammer), cuda: new Float32Array(cuda), crab: new Float32Array(crab), crabRun: new Float32Array(crabRun), abalone: new Float32Array(abalone),
    clown: new Float32Array(clown), puffer: new Float32Array(puffer), eel: new Float32Array(eel), eelWreck, squid: new Float32Array(squid), jelly: [new Float32Array(moon), new Float32Array(medusa)],
    anem: new Float32Array(anem), clam: new Float32Array(clam), snail: new Float32Array(snail) };
}
const fract = (x) => x - floor(x);

// ---------------------------------------------------------------- procedural meshes
function meshChunk(sd, sub = 2, det = sub > 2) {
  if (LV > 1 && sub > 1) sub--; // Low: a quarter of the triangles
  rseed(100 + sd);
  const pl = []; for (let i = 0; i < 4; i++) { const q = qRand(); pl.push([q[0], q[1], q[2], rr(0.8, 0.98)]); const l = hypot(q[0], q[1], q[2]) || 1; pl[i][0] /= l; pl[i][1] /= l; pl[i][2] /= l; }
  return icosphere(sub, (x, y, z) => {
    let r = 1 + (fbm(x * 1.6 + sd, y * 1.6, z * 1.6, 2) - 0.5) * 0.9 + (det ? (fbm(x * 4 + sd, y * 4, z * 4, 2) - 0.5) * 0.25 : 0);
    let px = x * r, py = y * r * 0.8, pz = z * r;
    for (const p of pl) { const d = px * p[0] + py * p[1] + pz * p[2] - p[3]; if (d > 0) { px -= p[0] * d; py -= p[1] * d; pz -= p[2] * d; } }
    return [px, py, pz];
  });
}
function meshLathe(prof, seg, lump, ribs = 0) {
  const m = new Mesh(), rings = [];
  for (const [r, h, ao] of prof) { const ring = []; for (let s = 0; s < seg; s++) { const a = s / seg * TAU, rl = r * (1 + lump * (fbm(cos(a) * 1.5 + h * 2, h * 3, sin(a) * 1.5, 2) - 0.5) + 0.07 * cos(ribs * a + h * 1.5)); ring.push(m.v(cos(a) * rl, h, sin(a) * rl, ao)); } rings.push(ring); }
  for (let k = 0; k < rings.length - 1; k++) for (let s = 0; s < seg; s++) { const s2 = (s + 1) % seg; m.quad(rings[k][s], rings[k + 1][s], rings[k + 1][s2], rings[k][s2]); }
  return m;
}
function meshCoral(fan, lo = LV > 1) {
  rseed(200 + fan);
  const m = new Mesh();
  const nrm = (v) => { const l = hypot(...v) || 1; return v.map((c) => c / l); };
  const br = (p, d, r, len, depth) => {
    const pts = [p]; let q = p;
    for (let i = 0; i < 3; i++) { d = nrm([d[0] + rr(-0.3, 0.3), d[1] + rr(-0.1, 0.3), d[2] + (fan ? rr(-0.05, 0.05) : rr(-0.3, 0.3))]); q = [q[0] + d[0] * len / 3, q[1] + d[1] * len / 3, q[2] + d[2] * len / 3]; pts.push(q); }
    if (!depth) pts.push([q[0] + d[0] * r * 1.6, q[1] + d[1] * r * 1.6, q[2] + d[2] * r * 1.6]);
    if (lo) m.tube(depth ? [pts[0], pts[3]] : [pts[0], pts[3], pts[4]], (k) => (k > 1 ? r * 0.36 : r * (1 - 0.22 * k)) * 1.25, 3, true, (k) => clamp(1 - (depth + 1 - k) / 5, 0, 1));
    else m.tube(pts, (k) => k > 3 ? r * 0.36 : r * (1 - 0.22 * k / 3), fan ? 5 : 6, true, (k) => clamp(1 - (depth + 1 - k / 3) / 5, 0, 1));
    if (depth > 0) { const n = 2 + (rnd() < 0.5); for (let i = 0; i < n; i++) br(q, nrm([d[0] + rr(-0.8, 0.8), d[1] + rr(-0.1, 0.5), d[2] + (fan ? rr(-0.08, 0.08) : rr(-0.8, 0.8))]), r * 0.78, len * 0.8, depth - 1); }
  };
  const n0 = fan ? 1 : 2 + (rnd() * 2 | 0);
  for (let i = 0; i < n0; i++) br([rr(-0.08, 0.08), 0, rr(-0.08, 0.08)], nrm([rr(-0.5, 0.5), 1, fan ? 0 : rr(-0.5, 0.5)]), fan ? 0.06 : 0.08, fan ? 0.5 : 0.45, 3);
  return m;
}
function meshTubes() {
  rseed(210);
  const m = new Mesh();
  for (let i = 0; i < 9; i++) {
    const a = rnd() * TAU, r0 = rr(0, 0.28), h = rr(0.45, 1.1), rad = rr(0.07, 0.12), lean = rr(0.05, 0.3), pts = [];
    for (let k = 0; k <= 4; k++) pts.push([cos(a) * (r0 + lean * k / 4 * h), h * k / 4, sin(a) * (r0 + lean * k / 4 * h)]);
    m.tube(pts, (k) => rad * (0.8 + 0.25 * k / 4), 12, false, (k) => 0.35 + 0.65 * k / 4);
    // rim + dark throat
    const e = pts[4], n = m.p.length / 3, c = m.v(e[0], e[1] - rad * 1.2, e[2], 0.05);
    for (let s2 = 0; s2 < 12; s2++) m.tri(n - 12 + s2, n - 12 + (s2 + 1) % 12, c);
  }
  return m;
}
// stone whale fluke: SDF of tapered capsules -> surface nets
function meshFluke() {
  const C = [];
  const chain = (pts, zs) => { for (let i = 0; i < pts.length - 1; i++) C.push([...pts[i], ...pts[i + 1], zs]); };
  chain([[0, -1.6, 3.7, 1.2], [0, 1.8, 2.35, 0.98], [0, 4.6, 1.0, 0.76], [0, 6.9, 0.1, 0.6]], 0.8);
  chain([[0, 6.6, 0.1, 0.72], [1.9, 7.9, 0, 0.98], [3.9, 8.8, -0.1, 0.9], [5.7, 9.8, -0.25, 0.64], [7.0, 11.2, -0.4, 0.38], [7.7, 12.8, -0.55, 0.2], [7.9, 14.1, -0.65, 0.1]], 0.18);
  chain([[0, 6.6, 0.1, 0.72], [-1.7, 8.3, 0.05, 0.96], [-3.3, 9.7, -0.05, 0.88], [-4.7, 11.2, -0.2, 0.64], [-5.6, 12.9, -0.4, 0.38], [-6.0, 14.6, -0.5, 0.2], [-5.9, 15.9, -0.6, 0.1]], 0.18);
  const sdf = (x, y, z) => {
    let d = 1e9;
    for (const c of C) {
      const zs = c[8], pz = z / zs, az = c[2] / zs, bz = c[6] / zs;
      const bax = c[4] - c[0], bay = c[5] - c[1], baz = bz - az, pax = x - c[0], pay = y - c[1], paz = pz - az;
      const h = clamp((pax * bax + pay * bay + paz * baz) / (bax * bax + bay * bay + baz * baz), 0, 1);
      const e = (hypot(pax - bax * h, pay - bay * h, paz - baz * h) - mix(c[3], c[7], h)) * zs;
      const k = 0.45, hh = max(k - abs(d - e), 0) / k;
      d = min(d, e) - hh * hh * k * 0.25;
    }
    return d;
  };
  const vs = 0.09, ox = -7.6, oy = -2.6, oz = -2.2, nx = 186, ny = 216, nz = 76, D = new Float32Array(nx * ny * nz);
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) D[x + nx * (y + ny * z)] = -sdf(ox + x * vs, oy + y * vs, oz + z * vs);
  const sn = surfaceNets(D, nx, ny, nz), smp = sampler3(D, nx, ny, nz);
  const vb = new ArrayBuffer(sn.nv * 16), f = new Float32Array(vb), s = new Int8Array(vb);
  for (let k = 0; k < sn.nv; k++) {
    const x = sn.pos[k * 3], y = sn.pos[k * 3 + 1], z = sn.pos[k * 3 + 2], e = 0.7;
    let ax = smp(x - e, y, z) - smp(x + e, y, z), ay = smp(x, y - e, z) - smp(x, y + e, z), az = smp(x, y, z - e) - smp(x, y, z + e);
    const l = hypot(ax, ay, az) || 1;
    f[k * 4] = ox + x * vs; f[k * 4 + 1] = oy + y * vs; f[k * 4 + 2] = oz + z * vs;
    s[k * 16 + 12] = round(ax / l * 127); s[k * 16 + 13] = round(ay / l * 127); s[k * 16 + 14] = round(az / l * 127); s[k * 16 + 15] = 127;
  }
  return { vb, ib: new Uint32Array(sn.idx), nv: sn.nv };
}
// sunken ship (bow at +x): keel with stem and stern posts, curved ribs, hull planking with a breach,
// raised stern castle with transom, deck remnants, two masts with yards, bowsprit
// The hull's shape is shared with makeWorld, which puts morays between its planks: shipPt(x, ph, off) is the point of the hull
// x along the ship and ph round it (-PI/2 one gunwale, 0 the keel, PI/2 the other), off outside the frames.
const SHIP_L = 17, SHIP_B = 5.6, SHIP_D = 7.6;
const shipHb = (x) => SHIP_B * pow(max(1 - pow(abs(x / SHIP_L), x < 0 ? 3.6 : 2.6), 0), 0.5);
const shipDp = (x) => SHIP_D * (1 - 0.36 * pow(abs(x / SHIP_L), 2.5));
const shipSheer = (x) => 0.5 + (x > 0 ? 3.0 : 3.8) * pow(abs(x / SHIP_L), 2.2);
const shipPt = (x, ph, off = 0) => { const b = shipHb(x) + off, d = shipDp(x) + off, s = shipSheer(x); return [x, s - (d + s) * pow(max(cos(ph), 0), 0.66), b * Math.sign(ph) * pow(abs(sin(ph)), 0.8)]; };
// the breaches in the planking: x, ph, half-length, half-width of each; the first one's place is random
const shipBreaches = (holeX, holeS) => [[holeX, holeS * 0.8, 3.2, 0.42], [7, -holeS * 0.95, 2.4, 0.34], [12, holeS * 0.5, 1.7, 0.28], [-11, -holeS * 0.55, 2.1, 0.3]];
// those two random numbers, found without building the ship (makeWorld runs before meshShip): the same draws as meshShip
// makes up to that point, in a random stream that is put back afterwards. meshShip checks that they agree.
function shipHole() {
  const keep = _seed; rseed(220);
  for (let x = -SHIP_L + 0.7; x < SHIP_L - 0.3; x += 0.8) { if (rnd() < 0.1) rr(-0.9, -0.2); if (rnd() < 0.1) rr(0.2, 0.9); }
  const h = [rr(-6, 2), rnd() < 0.5 ? 1 : -1]; _seed = keep; return h;
}
let SHIP_HOLE = null;
function meshShip() {
  rseed(220);
  const m = new Mesh(), Lh = SHIP_L, B = SHIP_B, Dp = SHIP_D, hb = shipHb, dp = shipDp, sheer = shipSheer, pt = shipPt;
  const out = (p) => { const l = hypot(p[1] + 0.5, p[2] * 1.3) || 1; return [0, (p[1] + 0.5) / l, p[2] * 1.3 / l]; };
  const up = () => [0, 1, 0];
  const keel = [];
  for (let i = 0; i <= 44; i++) { const x = mix(-Lh - 1.0, Lh + 2.4, i / 44), e = max(abs(x) / Lh - 0.78, 0) * 4.2; keel.push([x, -dp(clamp(x, -Lh, Lh)) - 0.3 + e * e * e * 4.2, 0]); }
  m.sweep(keel, 0.55, 0.95, up);
  for (let x = -Lh + 0.7; x < Lh - 0.3; x += 0.8) {
    const a0 = rnd() < 0.1 ? rr(-0.9, -0.2) : -PI / 2, a1 = rnd() < 0.1 ? rr(0.2, 0.9) : PI / 2, pts = [];
    for (let i = 0; i <= 16; i++) pts.push(pt(x, mix(a0, a1, i / 16)));
    m.sweep(pts, 0.24, 0.3, out);
  }
  const holeX = rr(-6, 2), holeS = rnd() < 0.5 ? 1 : -1;
  if (SHIP_HOLE && (SHIP_HOLE[0] !== holeX || SHIP_HOLE[1] !== holeS)) console.error('ship: makeWorld found a different breach than the mesh has (shipHole is out of step with meshShip)');
  const BR = shipBreaches(holeX, holeS);
  const holed = (x, ph) => { for (const h of BR) { const a = (x - h[0]) / h[2], b = (ph - h[1]) / h[3]; if (a * a + b * b < 1 + 0.45 * sin(x * 3.1 + ph * 9)) return true; } return false; };
  const NS = 14, xs = []; for (let x = -Lh + 0.35; x <= Lh - 0.3; x += 0.85) xs.push(x);
  for (let j = 0; j < NS; j++) {
    const p0 = mix(-1.5, 1.5, j / NS), p1 = mix(-1.5, 1.5, (j + 1) / NS), sg = p0 + p1 < 0 ? -1 : 1, lo = sg < 0 ? p1 : p0, hi = sg < 0 ? p0 : p1;
    let pv = null;
    for (const x of xs) {
      const cu = [m.v(...pt(x, lo, 0.27)), m.v(...pt(x, hi, 0.14)), m.v(...pt(x, lo, 0.1)), m.v(...pt(x, hi, 0.1))];
      if (pv && !holed(x - 0.42, (p0 + p1) / 2)) {
        if (sg > 0) { m.quad(pv[0], pv[1], cu[1], cu[0]); m.quad(pv[2], cu[2], cu[3], pv[3]); }
        else { m.quad(pv[0], cu[0], cu[1], pv[1]); m.quad(pv[2], pv[3], cu[3], cu[2]); }
      }
      pv = cu;
    }
  }
  for (const sgn of [-1, 1]) {
    let pts = []; for (let x = -Lh + 0.6; x <= Lh - 0.6; x += 1) pts.push(pt(x, sgn * PI / 2, 0.2)); m.sweep(pts, 0.3, 0.28, up);
    // stern castle bulwarks
    for (let j = 0; j < 3; j++) { pts = []; for (let x = -Lh + 0.4; x <= -Lh + 8.5 - j; x += 0.9) pts.push([x, sheer(x) + 0.55 + j * 0.86, sgn * (max(hb(x), 2.6) + 0.15)]); m.sweep(pts, 0.82, 0.09, () => [0, 0, sgn]); }
  }
  // transom
  for (let y = -3; y < sheer(-Lh) + 3; y += 0.86) { const w = max(1.2, 2.9 * sstep(-4.5, 1.5, y)); if (rnd() < 0.9) m.sweep([[-Lh + 0.35, y, -w], [-Lh + 0.35, y, w]], 0.82, 0.1, () => [1, 0, 0]); }
  for (let x = -Lh + 2; x < Lh - 2; x += rr(1.8, 3.2)) m.sweep([[x, sheer(x) - 0.25, -hb(x)], [x, sheer(x) - 0.2, 0], [x, sheer(x) - 0.25, hb(x)]], 0.26, 0.26, up);
  for (let z = -3.9; z <= 3.9; z += 0.62) { let x = -Lh + rr(1, 5); while (x < Lh - 4) { const x1 = min(x + rr(3, 9), Lh - 3.5); if (rnd() < 0.6) { const pts = []; for (let xx = x; xx <= x1; xx += 1) if (hb(xx) > abs(z) + 0.3) pts.push([xx, sheer(xx) - 0.05, z]); if (pts.length > 1) m.sweep(pts, 0.56, 0.07, up); } x = x1 + rr(0.5, 3); } }
  // foremast with yard, broken main mast, bowsprit
  m.sweep([[7, -Dp + 0.6, 0], [7.1, 1, 0], [7.4, 8, 0.3], [7.8, 15, 0.8]], (k) => 0.62 - k * 0.1, (k) => 0.62 - k * 0.1, () => [1, 0, 0]);
  m.sweep([[7.5, 9.5, -5.2], [7.5, 9.6, 0.3], [7.5, 9.2, 5.6]], 0.26, 0.26, up);
  m.sweep([[7.7, 13.2, -3.2], [7.7, 13.3, 3.6]], 0.2, 0.2, up);
  m.sweep([[-3, -Dp + 0.6, 0], [-3.2, 1, 0.2], [-3.9, 6, 1.0], [-5.2, 9.5, 2.6]], (k) => 0.74 - k * 0.1, (k) => 0.74 - k * 0.1, () => [1, 0, 0]);
  m.sweep([[Lh + 1.4, 2.6, 0], [Lh + 8, 5.2, 0.2]], 0.34, 0.34, up);
  return m;
}
// manta ray: span along x (half span = 1), nose +z; aux = span coordinate for the flap animation
function meshManta() {
  const m = new Mesh(), NU = 72, M = 22, rings = [];
  for (let j = 0; j <= NU; j++) {
    const u = j / NU * 2 - 1, au = abs(u);
    let zl = 0.52 - 0.74 * pow(au, 1.35) + 0.07 * exp(-pow((au - 0.13) / 0.05, 2)) - 0.05 * exp(-pow(au / 0.05, 2)) - 0.08 * pow(au, 5);
    const zt = -0.5 + 0.3 * pow(au, 0.8) + 0.02 - 0.08 * pow(au, 5);
    if (zl < zt + 0.004) zl = zt + 0.004;
    const th = 0.08 * pow(1 - au, 1.15) + 0.004 + 0.12 * exp(-pow(u / 0.2, 2)), ring = [];
    for (let k = 0; k < M; k++) { const a = k / M * TAU; ring.push(m.v(u, th * sin(a) * (0.62 + 0.38 * cos(a)), mix(zt, zl, 0.5 + 0.5 * cos(a)), u)); }
    rings.push(ring);
  }
  for (let j = 0; j < NU; j++) for (let k = 0; k < M; k++) { const k2 = (k + 1) % M; m.quad(rings[j][k], rings[j + 1][k], rings[j + 1][k2], rings[j][k2]); }
  const tail = []; for (let i = 0; i <= 8; i++) tail.push([0, 0, -0.42 - i * 0.19]);
  const n0 = m.p.length / 3;
  m.tube(tail, (k) => 0.016 * (1 - k / 9), 4, true);
  for (let k = n0; k < m.aux.length; k++) m.aux[k] = 0;
  for (const sx of [-1, 1]) { // cephalic fins
    const n1 = m.p.length / 3;
    m.tube([[sx * 0.12, -0.02, 0.48], [sx * 0.135, -0.05, 0.6], [sx * 0.115, -0.09, 0.69], [sx * 0.085, -0.125, 0.74]], (k) => 0.045 * (1 - k / 4.4), 6, true);
    for (let k = n1; k < m.aux.length; k++) m.aux[k] = sx * 0.1;
  }
  return m;
}
function meshFish() {
  const m = new Mesh();
  const X = [0.5, 0.3, 0.05, -0.22, -0.34], H = [0.01, 0.13, 0.17, 0.09, 0.035], Wd = [0.01, 0.05, 0.065, 0.03, 0.012], rings = [];
  for (let i = 0; i < 5; i++) { const r = []; for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; r.push(m.v(X[i], sin(a) * H[i], cos(a) * Wd[i])); } rings.push(r); }
  for (let i = 0; i < 4; i++) for (let k = 0; k < 6; k++) { const k2 = (k + 1) % 6; m.quad(rings[i][k], rings[i + 1][k], rings[i + 1][k2], rings[i][k2]); }
  const a = m.v(-0.33, 0, 0), b = m.v(-0.56, 0.2, 0), c = m.v(-0.47, 0, 0), d = m.v(-0.56, -0.2, 0);
  m.tri(a, b, c); m.tri(a, c, d);
  return m;
}
