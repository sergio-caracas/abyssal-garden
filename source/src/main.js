// ============================================================================
// renderer, camera and input
// ============================================================================
const $ = (id) => document.getElementById(id);
const canvas = $('c'), info = $('i'), body = document.body;
// a phone held upright gets the page turned on its side (see template.html)
const rot = matchMedia('(orientation:portrait) and (pointer:coarse)');
// loading bar: each stage glides it to `to` (the share done) over ~`ms` on the compositor, so it moves while this
// thread is busy
let loaded = 0, dead; // dead: the graphics device was lost
const say = (m, to, ms) => {
  if (!dead) $('s').textContent = m;
  const a = $('b').animate({ transform: [`scaleX(${loaded})`, `scaleX(${to})`] }, { duration: ms, fill: 'forwards', easing: 'cubic-bezier(.3,.5,.5,1)' });
  loaded = to;
  // go on once the animation runs: one not started before the thread gets busy stays stuck (timer: hidden tabs)
  return new Promise((r) => { a.ready.then(() => setTimeout(r)); setTimeout(r, document.hidden ? 0 : 1e3); });
};
// ?from=<url> (another page on the same site sent us here, e.g. NTK-TV): show the way back at the bottom of the menu
{
  const from = new URLSearchParams(location.search).get('from');
  let back = null; try { back = from && new URL(from, location.href); } catch {}
  if (back && back.origin === location.origin && /^https?:|^file:/.test(back.protocol)) { const a = document.getElementById('bk'); a.href = back.href; a.hidden = false; a.textContent = '← Back to ' + (back.pathname.includes('max_trivia') || back.pathname === '/' ? 'NTK-TV' : back.hostname || 'where you came from'); }
}
const fail = (m) => { throw new Error(m, { cause: 1 }); }; // cause marks a message that is shown as it is
if (!navigator.gpu) fail('This scene needs WebGPU. Try a current Chrome or Edge.');
const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
if (!adapter) fail('No WebGPU adapter found.');
$('w').hidden = !!navigator.userAgentData; // only Chromium-based browsers have it
const hasTS = adapter.features.has('timestamp-query');
const device = await adapter.requestDevice({ requiredFeatures: hasTS ? ['timestamp-query'] : [] });
device.addEventListener('uncapturederror', (e) => console.error('GPU: ' + e.error.message));
// out of memory or a GPU timeout: reload a level lower, or on Low say what happened
device.lost.then((l) => {
  if (l.reason === 'destroyed') return; // the page is closing
  if (LV < 2) { keep('abyssal', LV + 1); location.reload(); }
  dead = body.className = 'l e'; $('s').textContent = 'The graphics device was lost. Reload the page to try again.';
});
const ctx = canvas.getContext('webgpu'), FMT = navigator.gpu.getPreferredCanvasFormat();
const Q = device.queue, HDR = 'rgba16float', DEPTH = 'depth32float';
const TU = GPUTextureUsage, BU = GPUBufferUsage, SS = GPUShaderStage;

const mod = (code) => device.createShaderModule({ code });
const buf = (data, usage) => { const b = device.createBuffer({ size: (data.byteLength + 3) & ~3, usage: usage | BU.COPY_DST }); Q.writeBuffer(b, 0, data.buffer || data, data.byteOffset || 0, data.byteLength); return b; };
const tex = (w, h, format, usage, o = {}) => device.createTexture({ size: [w, h, o.d || 1], format, usage, mipLevelCount: o.mips || 1, sampleCount: o.samples || 1, dimension: o.d ? '3d' : '2d' });

// ---------------------------------------------------------------- static resources
const sRep = device.createSampler({ addressModeU: 'repeat', addressModeV: 'repeat', magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', maxAnisotropy: LV > 1 ? 1 : 8 });
const sClamp = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
const sCmp = device.createSampler({ compare: 'less-equal', magFilter: 'linear', minFilter: 'linear' });
const tShadow = tex(SHADOW, SHADOW, DEPTH, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING);
const tDummy = tex(1, 1, DEPTH, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING);
const tWater = tex(WATER, WATER, HDR, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING, { mips: 5 });
const tDetail = tex(1024, 1024, 'rgba8unorm', TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING, { mips: 11 });
const tVol = tex(NX / 2, NY / 2, 'rg8unorm', TU.TEXTURE_BINDING | TU.COPY_DST, { d: NZ / 2 });
const tMap = tex(512, 512, 'rgba8unorm', TU.TEXTURE_BINDING | TU.COPY_DST);

const UB = new Float32Array(60), UBS = new Float32Array(60);
const ubo = device.createBuffer({ size: 240, usage: BU.UNIFORM | BU.COPY_DST }), uboS = device.createBuffer({ size: 240, usage: BU.UNIFORM | BU.COPY_DST });
const WT = new Float32Array(4), uboW = device.createBuffer({ size: 16, usage: BU.UNIFORM | BU.COPY_DST });

const VF = SS.VERTEX | SS.FRAGMENT;
const bgl0 = device.createBindGroupLayout({ entries: [
  { binding: 0, visibility: VF, buffer: {} },
  { binding: 1, visibility: VF, sampler: {} }, { binding: 2, visibility: VF, sampler: {} }, { binding: 3, visibility: VF, sampler: { type: 'comparison' } },
  { binding: 4, visibility: VF, texture: { sampleType: 'depth' } },
  { binding: 5, visibility: VF, texture: {} }, { binding: 6, visibility: VF, texture: {} },
  { binding: 7, visibility: VF, texture: { viewDimension: '3d' } }, { binding: 8, visibility: VF, texture: {} }] });
const mkBG0 = (u, sh) => device.createBindGroup({ layout: bgl0, entries: [
  { binding: 0, resource: { buffer: u } }, { binding: 1, resource: sRep }, { binding: 2, resource: sClamp }, { binding: 3, resource: sCmp },
  { binding: 4, resource: sh.createView() }, { binding: 5, resource: tWater.createView() }, { binding: 6, resource: tDetail.createView() },
  { binding: 7, resource: tVol.createView() }, { binding: 8, resource: tMap.createView() }] });
const bg0 = mkBG0(ubo, tShadow), bg0s = mkBG0(uboS, tDummy);
const pl0 = device.createPipelineLayout({ bindGroupLayouts: [bgl0] });

const bglBlit = device.createBindGroupLayout({ entries: [{ binding: 0, visibility: SS.FRAGMENT, texture: {} }, { binding: 1, visibility: SS.FRAGMENT, sampler: {} }] });
const plBlit = device.createPipelineLayout({ bindGroupLayouts: [bglBlit] });
const mBlit = mod(W_BLIT);
const blitPipe = (entry, format, add) => device.createRenderPipeline({ layout: plBlit, vertex: { module: mBlit, entryPoint: 'vs' },
  fragment: { module: mBlit, entryPoint: entry, targets: [{ format, blend: add ? { color: { srcFactor: 'one', dstFactor: 'one' }, alpha: { srcFactor: 'one', dstFactor: 'one' } } : undefined }] } });
const pMip8 = blitPipe('fsMip', 'rgba8unorm'), pMip16 = blitPipe('fsMip', HDR), pDown0 = blitPipe('fsDown0', HDR), pDown = blitPipe('fsDown', HDR), pUp = blitPipe('fsUp', HDR, true);
const blitBG = (view) => device.createBindGroup({ layout: bglBlit, entries: [{ binding: 0, resource: view }, { binding: 1, resource: sClamp }] });
const colorAtt = (view, clear) => ({ view, loadOp: clear ? 'clear' : 'load', storeOp: 'store', clearValue: [0, 0, 0, 0] });

// vertex layouts
const A = (shaderLocation, offset, format) => ({ shaderLocation, offset, format });
const vbSolid = { arrayStride: 16, attributes: [A(0, 0, 'float32x3'), A(1, 12, 'snorm8x4')] };
const ibSolid = { arrayStride: 48, stepMode: 'instance', attributes: [A(2, 0, 'float32x4'), A(3, 16, 'float32x4'), A(4, 32, 'float32x4')] };
const ibLeaf = { arrayStride: 36, stepMode: 'instance', attributes: [A(0, 0, 'float32x4'), A(1, 16, 'float32x4'), A(2, 32, 'unorm8x4')] };
const ibAnim = { arrayStride: 32, stepMode: 'instance', attributes: [A(2, 0, 'float32x4'), A(3, 16, 'float32x4')] };
const ibBub = { arrayStride: 32, stepMode: 'instance', attributes: [A(0, 0, 'float32x4'), A(1, 16, 'float32x4')] };
const ibSnow = { arrayStride: 16, stepMode: 'instance', attributes: [A(0, 0, 'float32x4')] };

const scenePipe = (m, vsE, fsE, buffers, o = {}) => device.createRenderPipeline({ layout: pl0,
  vertex: { module: m, entryPoint: vsE, buffers, constants: o.constants },
  fragment: { module: m, entryPoint: fsE, targets: [{ format: HDR, blend: o.blend }] },
  primitive: { topology: o.strip ? 'triangle-strip' : 'triangle-list', cullMode: o.cull || 'none' },
  depthStencil: { format: DEPTH, depthWriteEnabled: !o.blend, depthCompare: 'greater' }, multisample: { count: AA } });
const shadowPipe = (m, vsE, buffers, o = {}) => device.createRenderPipeline({ layout: pl0,
  vertex: { module: m, entryPoint: vsE, buffers, constants: o.constants },
  primitive: { topology: o.strip ? 'triangle-strip' : 'triangle-list', cullMode: o.cull || 'none' },
  depthStencil: { format: DEPTH, depthWriteEnabled: true, depthCompare: 'less', depthBias: 2, depthBiasSlopeScale: 1.5 } });

await say('Compiling shaders…', 0.05, 300);
const mSolid = mod(W_SOLID), mLeaf = mod(W_LEAF), mAnim = mod(W_ANIM), mSurf = mod(W_SURF), mSpr = mod(W_SPR);
const pTerrain = scenePipe(mSolid, 'vs', 'fs', [vbSolid, ibSolid], { cull: 'back' });
const pSolid = scenePipe(mSolid, 'vs', 'fs', [vbSolid, ibSolid]);
const pLeaf = scenePipe(mLeaf, 'vs', 'fs', [ibLeaf], { strip: true, constants: { ROWS: 9 } });
const pLeaf5 = scenePipe(mLeaf, 'vs', 'fs', [ibLeaf], { strip: true, constants: { ROWS: 5 } });
const pLeafS = scenePipe(mLeaf, 'vs', 'fs', [ibLeaf], { strip: true, constants: { ROWS: 3, FAR: 70 } });
const pLeafF = scenePipe(mLeaf, 'vs', 'fs', [ibLeaf], { strip: true, constants: { ROWS: 3 } });
// the four plants added in this fork (seagrass, bull kelp, sea lettuce, red feather seaweed): the same vertex shader with
// their own fragment shader fsV; 9, 5 or 3 rows of vertices a blade by distance, and FAR = where that species fades out
const pVeg = (rows, far) => scenePipe(mLeaf, 'vs', 'fsV', [ibLeaf], { strip: true, constants: { ROWS: rows, FAR: far } });
const pVeg9 = pVeg(9, 150), pVeg5 = pVeg(5, 150), pVeg3 = pVeg(3, 150), pVeg5g = pVeg(5, 110), pVeg3g = pVeg(3, 110), pVeg3s = pVeg(3, 85);
const pBulb = scenePipe(mLeaf, 'vsBulb', 'fsBulb', [ibBub], { strip: true, constants: { ROWS: 7 } });   // the bull kelp's floats
const pFish = scenePipe(mAnim, 'vsFish', 'fsFish', [vbSolid, ibAnim]);
const pManta = scenePipe(mAnim, 'vsManta', 'fsManta', [vbSolid, ibAnim]);
const pSurf = scenePipe(mSurf, 'vs', 'fs', [], { strip: true }), pBack = scenePipe(mSurf, 'vsB', 'fsB', [], { strip: true });
const PRE = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } }; // premultiplied alpha
const pBub = scenePipe(mSpr, 'vsBub', 'fsBub', [ibBub], { strip: true, blend: PRE });
// the animals of creatures.js have a vertex layout (position, normal + weight, four extras) and a shader module of their own
const vbCre = { arrayStride: 20, attributes: [A(0, 0, 'float32x3'), A(1, 12, 'snorm8x4'), A(4, 16, 'unorm8x4')] };
const mCre = mod(W_CRE);
// per animal: a and b (the 8 numbers from makeWorld) and c (4 more, kept by the page for the kinds with a memory: see updateKinds)
const ibCre = { arrayStride: 48, stepMode: 'instance', attributes: [A(2, 0, 'float32x4'), A(3, 16, 'float32x4'), A(5, 32, 'float32x4')] };
const crePipe = (name, o) => scenePipe(mCre, 'vs' + name, 'fs' + name, [vbCre, ibCre], o);
const ADD = { color: { srcFactor: 'one', dstFactor: 'one' }, alpha: { srcFactor: 'one', dstFactor: 'one' } };
const pSnow = scenePipe(mSpr, 'vsSnow', 'fsSnow', [ibSnow], { strip: true, blend: ADD });
const pGl = scenePipe(mLeaf, 'vsGl', 'fsGl', [ibBub], { strip: true, blend: ADD, constants: { ROWS: 7 } });
const pSolidSh = shadowPipe(mSolid, 'vs', [vbSolid, ibSolid]), pTerrSh = shadowPipe(mSolid, 'vs', [vbSolid, ibSolid], { cull: 'front' });
const pLeafSh = shadowPipe(mLeaf, 'vs', [ibLeaf], { strip: true, constants: { ROWS: 3 } });

const mWater = mod(W_WATER);
const pWater = device.createRenderPipeline({ layout: 'auto', vertex: { module: mWater, entryPoint: 'vs' }, fragment: { module: mWater, entryPoint: 'fs', targets: [{ format: HDR }] } });
const bgWater = device.createBindGroup({ layout: pWater.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uboW } }] });
const waterViews = [0, 1, 2, 3, 4].map((m) => tWater.createView({ baseMipLevel: m, mipLevelCount: 1 }));
const waterBG = waterViews.map((v) => blitBG(v));
const waterPass = waterViews.map((v) => ({ colorAttachments: [colorAtt(v, true)] }));

const mRays = mod(W_RAYS), mPost = mod(W_POST), mRB = mod(W_RBLUR);
const pRB = device.createRenderPipeline({ layout: 'auto', vertex: { module: mRB, entryPoint: 'vs' }, fragment: { module: mRB, entryPoint: 'fs', targets: [{ format: HDR }] } });
const pRays = device.createRenderPipeline({ layout: 'auto', vertex: { module: mRays, entryPoint: 'vs' }, fragment: { module: mRays, entryPoint: 'fs', targets: [{ format: HDR }] } });
const pPost = device.createRenderPipeline({ layout: 'auto', vertex: { module: mPost, entryPoint: 'vs' }, fragment: { module: mPost, entryPoint: 'fs', targets: [{ format: FMT }] } });

// ---------------------------------------------------------------- sun + shadow matrix
const SUN = (() => { const v = [0.27, 1, -0.24], l = hypot(...v); return v.map((c) => c / l); })();
{
  const L = SUN, lr = [L[1], -L[0], 0], ll = hypot(...lr); lr[0] /= ll; lr[1] /= ll;
  const lu = [L[1] * lr[2] - L[2] * lr[1], L[2] * lr[0] - L[0] * lr[2], L[0] * lr[1] - L[1] * lr[0]];
  const R = 225, d0 = -175, d1 = 125, m = UBS;
  m[0] = lr[0] / R; m[4] = lr[1] / R; m[8] = lr[2] / R; m[12] = 0;
  m[1] = lu[0] / R; m[5] = lu[1] / R; m[9] = lu[2] / R; m[13] = 0;
  m[2] = -L[0] / (d1 - d0); m[6] = -L[1] / (d1 - d0); m[10] = -L[2] / (d1 - d0); m[14] = d1 / (d1 - d0);
  m[3] = 0; m[7] = 0; m[11] = 0; m[15] = 1;
  for (let i = 0; i < 16; i++) { UBS[16 + i] = m[i]; UB[16 + i] = m[i]; }
  for (let i = 0; i < 3; i++) { UB[48 + i] = UBS[48 + i] = SUN[i]; }
  UBS[32] = 0; UBS[33] = -20; UBS[34] = 0; UBS[35] = 0; UBS[58] = 1;
  Q.writeBuffer(uboS, 0, UBS);
}

// ---------------------------------------------------------------- world generation
await say('Sculpting the seabed…', 0.25, 1200);
// marks a load in progress (quality.js); leaving the page before it ends is not a crash
keep('abyssalLoad', 1);
addEventListener('pagehide', () => keep('abyssalLoad', ''));
let D;
{
  const prims = primBuffer();
  const m = mod(W_DENS), p = device.createComputePipeline({ layout: 'auto', compute: { module: m, entryPoint: 'main' } });
  const size = NX * NY * NZ * 4;
  const u = new ArrayBuffer(48), uu = new Uint32Array(u), uf = new Float32Array(u);
  uu[0] = NX; uu[1] = NY; uu[2] = NZ; uf[4] = OX; uf[5] = OY; uf[6] = OZ; uf[7] = VS;
  uu[8] = MESAS.length; uu[9] = ARCHES.length; uu[10] = HOLES.length; uu[11] = CLEARS.length;
  const bu = buf(new Uint8Array(u), BU.UNIFORM), bp = buf(prims, BU.STORAGE);
  const bd = device.createBuffer({ size, usage: BU.STORAGE | BU.COPY_SRC }), br = device.createBuffer({ size, usage: BU.MAP_READ | BU.COPY_DST });
  const bg = device.createBindGroup({ layout: p.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: bu } }, { binding: 1, resource: { buffer: bd } }, { binding: 2, resource: { buffer: bp } }] });
  const e = device.createCommandEncoder(), c = e.beginComputePass();
  c.setPipeline(p); c.setBindGroup(0, bg); c.dispatchWorkgroups(NX / 4, NY / 4, NZ / 4); c.end();
  e.copyBufferToBuffer(bd, 0, br, 0, size);
  Q.submit([e.finish()]);
  await br.mapAsync(GPUMapMode.READ);
  D = new Float32Array(br.getMappedRange().slice(0));
  br.unmap(); br.destroy(); bd.destroy();
  // rock connected to the seabed: each column's unbroken run up from the bottom is, and the rock above a gap
  // (overhangs, specks) is when it touches rock that is. What never connects is a speck of noise floating in
  // the water (surface nets would make it a small box), so it becomes water
  const S = NX * NY, R = new Uint8Array(D.length), O = [1, -1, NX, -NX, S, -S], b = new Uint8Array(NX), L = [];
  for (let i = 0; i < D.length;) { b.fill(1); for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++, i++) if (D[i] <= 0) b[x] = 0; else if (b[x]) R[i] = 1; else L.push(i); }
  for (let k = 1; k; L.reverse()) { k = 0; for (const i of L) if (!R[i] && O.some((o) => R[i + o])) R[i] = k = 1; }
  for (const i of L) if (!R[i]) D[i] = -D[i];
}
// Distance to the rock for collide(), in 1/127 m (> 0 in rock, clamped to ±1 m), kept only in the 4x4x4-voxel
// bricks near the surface within the camera's reach (~2 MB). CI per brick: 0 all water, 1 all rock, n brick n-2 in CG.
const CO = 52, CN = 102, CI = new Uint16Array(CN * CN * NY / 4);
let CG = new Int8Array(64 * 65534);
{
  let n = 0;
  for (let bz = 0; bz < CN; bz++) for (let by = 1; by < NY / 4 - 1; by++) for (let bx = 0; bx < CN; bx++) {
    if (hypot(bx - CN / 2 + 0.5, bz - CN / 2 + 0.5) > 52) continue; // more than 156 m out: never reached
    let lo = 127, hi = -127;
    for (let z = 0; z < 4; z++) for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const i = CO + bx * 4 + x + NX * (by * 4 + y + NY * (CO + bz * 4 + z)), gz = D[i + NX * NY] - D[i - NX * NY];
      const gx = D[i + 1] - D[i - 1], g = D[i + NX] - D[i - NX], l = sqrt(gx * gx + g * g + gz * gz) / 1.5;
      const q = round(clamp(D[i] / max(l, 0.05), -1, 1) * 127);
      CG[n * 64 + x + 4 * y + 16 * z] = q; if (q < lo) lo = q; if (q > hi) hi = q;
    }
    CI[bx + CN * (by + NY / 4 * bz)] = lo === hi && lo * lo === 16129 ? +(lo > 0) : (n++, n + 1);
  }
  CG = CG.slice(0, n * 64);
}
await say('Carving canyons…', 0.32, 400);
const T = buildTerrain(D);

// preset viewpoints (position, look-at), keys 1-6; the world generator dresses the scene around them
const POSES = [
  [10, 1.3, 7, -9, -31, -10],
  [50, 1.3, 34, 58, -23, 8],
  [-26, 2.2, -100, 0, -9, -108],
  [-55, 1.5, -18, -60, -30, 8],
  [10, 1.2, -62, 6, -22, -90],
  [3, 1.6, 62, 1, -28, 100],
];
// 60 s camera path (position + look-at, Catmull-Rom): the world generator keeps it clear, dev.js flies along it
const FLY = new Float32Array([
  10, -42.2, 7, -9, -31, -10,
  7.5, -41.8, 5.5, -10, -31, -12,
  9, -40.5, 18, 17, -37, 42,
  22, -39.2, 40, 48, -36, 45,
  38, -39.2, 46, 57, -27, 18,
  50, -40.4, 35, 58, -24, 8,
  55, -39, 20, 60, -18, -10,
  58, -34, -12, 40, -26, -60,
  50, -30, -44, 10, -26, -80,
  30, -30, -70, 4, -28, -90,
  12, -38.5, -62, 6, -27, -90,
  -4, -36.5, -70, 0, -14, -100,
  -16, -37, -84, 0, -22, -108,
  -29, -38, -90, -44, -34, -60,
  -41, -38, -70, -56, -34, -40,
  -53, -38, -50, -60, -34, -20,
  -58, -38, -28, -60, -32, 0,
  -57, -38, -10, -60, -30, 16,
  -60, -38, 10, -50, -36, 40,
  -52, -37, 36, -20, -35, 44,
  -22, -38, 43, 4, -38, 52,
  -6, -39.2, 44.5, 4, -37, 70,
  3, -40.6, 53, 3, -35, 84,
  3, -41.5, 62, 1, -30, 100,
  4, -39, 76, 3, -22, 100,
]);
const FLYN = FLY.length / 6, FLYT = 60, LUTN = 1024, flyLUT = new Float32Array(LUTN + 1);
const flyPts = [];
// per-frame float state lives in one preallocated array, so the frame loop allocates no heap numbers
const F = new Float64Array(32), P6 = new Float64Array(6);
const CX = 0, CY = 1, CZ = 2, YAW = 3, PIT = 4, FX = 5, FY = 6, FZ = 7, RX = 8, RZ = 9, UX = 10, UY = 11, UZ = 12, VX = 13, VY = 14, VZ = 15, TIME = 16, FLT = 17, LAST = 18, GPU = 19, HUDT = 20, SPL = 21, MX = 22, MY = 23, MZ = 24;
// aim the camera from P6 = position + look-at point
function aim() {
  const dx = P6[3] - P6[0], dy = P6[4] - P6[1], dz = P6[5] - P6[2];
  F[CX] = P6[0]; F[CY] = P6[1]; F[CZ] = P6[2];
  F[YAW] = atan2(dx, -dz); F[PIT] = atan2(dy, sqrt(dx * dx + dz * dz));
}
const lookAt = (x, y, z, tx, ty, tz) => { P6[0] = x; P6[1] = y; P6[2] = z; P6[3] = tx; P6[4] = ty; P6[5] = tz; aim(); };
// camera spline (Catmull-Rom over position + look-at) at parameter F[SPL]
function flyRaw() {
  const s = F[SPL]; let i = floor(s) | 0; if (i > FLYN - 2) i = FLYN - 2;
  const u = s - i, i0 = (i > 0 ? i - 1 : 0) * 6, i1 = i * 6, i2 = (i + 1) * 6, i3 = (i + 2 < FLYN ? i + 2 : FLYN - 1) * 6;
  for (let o = 0; o < 6; o++) {
    const a = FLY[i0 + o], b = FLY[i1 + o], c = FLY[i2 + o], d = FLY[i3 + o];
    P6[o] = 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u);
  }
  aim();
}
{ // arc-length table: flyLUT[k] = spline parameter at fraction k/LUTN of the total path length
  const M = 4096, len = new Float32Array(M + 1); let px = 0, py = 0, pz = 0;
  for (let k = 0; k <= M; k++) { F[SPL] = k / M * (FLYN - 1); flyRaw(); if (k) len[k] = len[k - 1] + hypot(F[CX] - px, F[CY] - py, F[CZ] - pz); px = F[CX]; py = F[CY]; pz = F[CZ]; }
  for (let k = 0, j = 0; k <= LUTN; k++) { const d = k / LUTN * len[M]; while (j < M - 1 && len[j + 1] < d) j++; flyLUT[k] = (j + (d - len[j]) / max(len[j + 1] - len[j], 1e-6)) / M * (FLYN - 1); }
}
// camera on the scripted path at time F[FLT]
function flyAt() {
  let s = F[FLT] / FLYT; s = s < 0 ? 0 : s > 1 ? 1 : s; s = s * s * (3 - 2 * s) * 0.25 + s * 0.75;
  s *= LUTN; let k = floor(s) | 0; if (k > LUTN - 1) k = LUTN - 1;
  F[SPL] = flyLUT[k] + (flyLUT[k + 1] - flyLUT[k]) * (s - k); flyRaw();
}
for (let t = 0; t <= FLYT; t += 0.1) { F[FLT] = t; flyAt(); flyPts.push([F[CX], F[CY], F[CZ]]); }
for (const p of POSES) flyPts.push([p[0], -40, p[2]]);

await say('Growing kelp…', 0.73, 2500);
const Wd = makeWorld(D, T, flyPts, POSES);
for (const p of POSES) p[1] += Wd.gy(p[0], p[2]);
D = Wd.gy = T.smp = null; // with gy goes the generator's working memory (about 200 MB)

await say('Building set pieces…', 0.94, 1200);
// mesh ids: 0-3 boulders, 4-6 sponges, 7-8 coral, 9 tube sponge, 10 whale fluke, 11 ship, 12 manta, 13 fish,
// 14-20 rock chunks + pebbles, 21-22 coral LOD, 23-25 far LOD of the large rock chunks,
const meshes = [meshChunk(1, 3), meshChunk(7, 3), meshChunk(13, 3), meshChunk(22, 3),
  meshLathe([[0, 0, 0.5], [0.34, 0, 0.6], [0.5, 0.2, 0.85], [0.6, 0.6, 1], [0.55, 0.95, 1], [0.47, 1.08, 1], [0.38, 1.1, 0.9], [0.3, 1.0, 0.45], [0.26, 0.6, 0.15], [0, 0.35, 0.05]], 18, 0.3, 9),
  meshLathe([[0, 0, 0.5], [0.2, 0, 0.6], [0.26, 0.5, 0.85], [0.4, 1.25, 1], [0.4, 1.42, 1], [0.33, 1.48, 0.9], [0.26, 1.38, 0.4], [0.18, 0.8, 0.12], [0, 0.5, 0.05]], 16, 0.35, 8),
  meshLathe([[0, 0, 0.5], [0.5, 0, 0.7], [0.72, 0.18, 1], [0.74, 0.38, 1], [0.62, 0.5, 0.9], [0.48, 0.42, 0.45], [0.4, 0.2, 0.15], [0, 0.14, 0.06]], 18, 0.25, 10),
  meshCoral(0), meshCoral(1), meshTubes()].map((m) => m.build());
meshes.push(meshFluke(), meshShip().build(), meshManta().build(), meshFish().build(),
  meshChunk(3).build(), meshChunk(11).build(), meshChunk(29).build(), meshChunk(5, 3).build(), meshChunk(17, 3).build(), meshChunk(41, 3).build(), meshChunk(9, 1).build(), meshCoral(0, 1).build(), meshCoral(1, 1).build(), meshChunk(5, 2, 1).build(), meshChunk(17, 2, 1).build(), meshChunk(41, 2, 1).build());
let nV = 0, nI = 0;
for (const m of meshes) { m.v0 = nV; m.i0 = nI; nV += m.nv; nI += m.ib.length; }
const allV = new Uint8Array(nV * 16), allI = new Uint32Array(nI);
for (const m of meshes) { allV.set(new Uint8Array(m.vb), m.v0 * 16); allI.set(m.ib, m.i0); }
const vbMesh = buf(allV, BU.VERTEX), ibMesh = buf(allI, BU.INDEX);
const vbTerrain = buf(new Uint8Array(T.vb), BU.VERTEX), ibTerrain = buf(T.ib, BU.INDEX);
const nSolid = Wd.solids.data.length / 12;
const solidData = new Float32Array((nSolid + 1) * 12); solidData.set(Wd.solids.data); solidData.set([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 0], nSolid * 12);
const ibSolids = buf(solidData, BU.VERTEX);
const ibChunk = Wd.chunks.map((c) => buf(c.data, BU.VERTEX)), ibProp = Wd.props.map((c) => buf(c.data, BU.VERTEX));
const ibBig = buf(new Uint8Array(Wd.big.buf), BU.VERTEX), ibBigF = buf(new Uint8Array(Wd.bigF.buf), BU.VERTEX), ibSmall = buf(new Uint8Array(Wd.small.buf), BU.VERTEX);
const VEG = ['vgrass', 'vgrassF', 'vbull', 'vlett', 'vlettF', 'vred', 'vredF'].map((k) => Object.assign(Wd[k], { ib: buf(new Uint8Array(Wd[k].buf.byteLength ? Wd[k].buf : new ArrayBuffer(36)), BU.VERTEX) }));
const [vGrass, vGrassF, vBull, vLett, vLettF, vRed, vRedF] = VEG, ibBulbs = buf(Wd.bulbs.length ? Wd.bulbs : new Float32Array(8), BU.VERTEX), nBulb = Wd.bulbs.length / 8;
const ibFish = buf(Wd.fish, BU.VERTEX), ibManta = buf(Wd.mantas, BU.VERTEX), ibBubbles = buf(Wd.bubbles, BU.VERTEX), ibSnowB = buf(Wd.snow, BU.VERTEX);
const ibGl = buf(Wd.glints, BU.VERTEX), nGl = Wd.glints.length / 8;
const nFish = Wd.fish.length / 8, nManta = Wd.mantas.length / 8, nBub = Wd.bubbles.length / 8, nSnow = Wd.snow.length / 4;
const MANTA = meshes[12], FISH = meshes[13];

// ---- the animals of creatures.js
// name; sh: its shaders are vs<sh> / fs<sh>; mesh: the mesh builder; data: the 8 numbers per animal from makeWorld;
// near: the detailed mesh is drawn up to this distance (m), the simple one from there to far; reach: how far from its
// place any part of it can be (for culling); see: how far off the tour camera stands from one of size `size`; si: which
// of the 8 numbers is its size; path: how it moves, so the culling and the tour camera can follow it (0 stays put, 1 loop,
// 2 loop in surges, 3 circle); sits: it stands on a surface (its normal is in b.yzw); glass: see-through, drawn after the
// water, far ones first and back faces before front faces
// ---- the barracudas: steered here one by one, every frame
// Their vertex shader only draws each one where its eight numbers say; this writes those numbers. A barracuda hangs almost
// still, facing the current; then it turns and bursts off in a straight line (10 to 14 m/s) to another open spot and stops
// dead. Now and then the line goes through the middle of a school of small fish (a strike) or close past the diver (a
// pass), and about once a minute the nearest one comes up beside the diver, a little ahead so that it shows at the edge of
// the picture, holds its place there for 4 to 8 seconds with its head turned to look, and shoots off again (at once if the
// diver turns on it). Never two of them do that at a time; apart from it each has its own clock and its own dice.
// Every line is open water all the way. The lines between a group's own spots were checked by the world generator
// (CUDA_NAV, see creatures.js); the others are checked here against the collision bricks (the terrain rock) and the
// boulders near the group. A fish that has left the spots for a line of its own goes back to a spot next, and the spot it
// left is kept free for it, so there is always a way back that is known to be open.
// ?cuda=dash | pass | strike | stare in the address makes the nearest one do that at once, again and again; with &watch
// the camera keeps turning to look at it. (Then window.__cuda() tells where that fish is and what it is doing.)
const CUDA_UP = atan2(0.481, 0.877);                // the heading that faces the current (CUR in the leaves' shader)
const CUDA_SIDE = 2.3, CUDA_AHEAD = 2.2, CUDA_RISE = 0.2;   // where it stares from: metres to the side of the diver, ahead, and above the eyes
const CUDA_DBG = { act: new URLSearchParams(location.search).get('cuda') || '', watch: /[?&]watch\b/.test(location.search), f: null, t: 0.4 };
const cudas = [], cudaSch = [];
let cudaReady = false, cudaStarer = null, cudaStareT = 20, cudaPassT = 6;
// a random number 0..1 from the fish's own stream
const cudaRnd = (f) => { let s = f.rs; s ^= s << 13; s ^= s >>> 17; s ^= s << 5; f.rs = s; return (s >>> 0) / 4294967296; };
// Is (x, y, z) open water for a barracuda of group g: 0.8 m or more from the terrain rock, a metre or so over the floor,
// below the surface, outside the boulders? (The diver is often little more than a metre over the floor, and they come
// down to the diver; their own spots are 3 m and more above it.)
const cudaOpen = (g, x, y, z) => {
  if (y > -2.5 || y < -50 || x * x + z * z > 19600 || rockAt(x, y, z) > -0.8 || rockAt(x, y - 0.9, z) > -0.1) return false;
  const B = g.rocks;
  for (let i = 0; i < B.length; i += 4) { const dx = x - B[i], dy = y - B[i + 1], dz = z - B[i + 2], r = B[i + 3] + 0.6; if (dx * dx + dy * dy + dz * dz < r * r) return false; }
  return true;
};
// ... and the whole straight line between two points (the first one is not tested: the fish is there)
const cudaLine = (g, x0, y0, z0, x1, y1, z1) => {
  const n = Math.ceil(hypot(x1 - x0, y1 - y0, z1 - z0) / 0.45);
  for (let i = 1; i <= n; i++) { const u = i / n; if (!cudaOpen(g, x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, z0 + (z1 - z0) * u)) return false; }
  return true;
};
// how near the straight line between two points comes to the diver
const cudaMiss = (x0, y0, z0, x1, y1, z1) => {
  const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, px = F[CX] - x0, py = F[CY] - y0, pz = F[CZ] - z0, u = clamp((px * dx + py * dy + pz * dz) / max(dx * dx + dy * dy + dz * dz, 1e-6), 0, 1);
  return hypot(px - dx * u, py - dy * u, pz - dz * u);
};
const cudaCam = (f) => hypot(f.x - F[CX], f.y - F[CY], f.z - F[CZ]);
// Send f off to (x, y, z): it turns to face that way, bursts off and stops dead there. to = the spot that is (or -1 for a
// place of its own), kind = what the dash is (0 a move between spots, 1 a pass, 2 a strike). A pass goes by way of a
// point beside the diver (f.via, set by cudaPass) without slowing down there.
const cudaGo = (f, x, y, z, to, kind) => { f.tx = x; f.ty = y; f.tz = z; f.to = to; f.kind = kind; f.mode = 1; f.sp = -1; f.via = 0; f.vmax = kind ? 12.5 + 1.5 * cudaRnd(f) : 10 + 4 * cudaRnd(f); };
// A move to another spot of its group. From a spot the lines to choose from are the ones the generator found; from a place
// of its own the lines are tested here, and if none is open it goes back the way it came. away: rather away from the diver.
const cudaHop = (f, g, away) => {
  const here = f.sp, cand = here >= 0 ? g.links[here] : g.spots.map((_, j) => j); let best = -1, top = -1e9;
  const ax = f.x - F[CX], ay = f.y - F[CY], az = f.z - F[CZ], al = hypot(ax, ay, az) || 1;
  for (const j of cand) {
    const S = g.spots[j], d = hypot(S[0] - f.x, S[1] - f.y, S[2] - f.z);
    if ((g.busy[j] && g.busy[j] !== f) || !g.links[j].length || d < 4 || d > 34) continue;
    const sc = cudaRnd(f) + (away ? 1.5 * ((S[0] - f.x) * ax + (S[1] - f.y) * ay + (S[2] - f.z) * az) / (d * al) : 0);
    if (sc <= top || cudaMiss(f.x, f.y, f.z, S[0], S[1], S[2]) < 1.6 || (here < 0 && !cudaLine(g, f.x, f.y, f.z, S[0], S[1], S[2]))) continue;
    top = sc; best = j;
  }
  if (best < 0) { if (here >= 0) { f.tm = 1 + 2 * cudaRnd(f); return false; } best = f.bs; }
  g.busy[f.bs] = null; g.busy[best] = f; f.bs = best;
  const S = g.spots[best]; cudaGo(f, S[0], S[1], S[2], best, 0);
  return true;
};
// A pass: straight down (or up) to a point 1.5 to 3 m beside the diver, a little above the eyes, and on past it at full
// speed, level or rising a little, to stop well beyond: 10 to 16 m if that is open water, or 7. The straight line back
// from there to where it started has to be open too (its way back, if no spot can be reached from the far end).
const cudaPass = (f, g) => {
  const dx = F[CX] - f.x, dz = F[CZ] - f.z, dh = hypot(dx, dz); if (dh < 2.5) return false;
  const s0 = cudaRnd(f) < 0.5 ? 1 : -1;
  for (let k = 0; k < 4; k++) {
    const off = (k & 1 ? -s0 : s0) * (1.5 + 1.5 * cudaRnd(f)), qx = F[CX] - dz / dh * off, qy = F[CY] + 0.2 + 0.5 * cudaRnd(f), qz = F[CZ] + dx / dh * off;
    const hx = qx - f.x, hz = qz - f.z, hl = hypot(hx, hz), e = (k < 2 ? 10 + 6 * cudaRnd(f) : 7) / hl, x = qx + hx * e, y = qy + 2.5 * cudaRnd(f), z = qz + hz * e;
    if (hypot(x - g.c[0], z - g.c[2]) > 50 || !cudaLine(g, f.x, f.y, f.z, qx, qy, qz) || !cudaLine(g, qx, qy, qz, x, y, z) || !cudaLine(g, x, y, z, f.x, f.y, f.z)) continue;
    cudaGo(f, x, y, z, -1, 1); f.via = 1; f.qx = qx; f.qy = qy; f.qz = qz; return true;
  }
  return false;
};
// A strike: a line through the middle of the nearest school of small fish, where that will be when the barracuda gets
// there (the school goes round its ellipse as in vsFish), ending a few metres beyond it. far: any school within reach.
const cudaStrike = (f, g, t, far) => {
  let best = null, top = far ? 70 : 28;
  for (const s of cudaSch) {
    let lead = 0.6, mx = 0, my = 0, mz = 0, d = 0;
    for (let k = 0; k < 2; k++) { const ta = (t + lead) * s[4] + s[5] * 6.3; mx = s[0] + s[3] * cos(ta); my = s[1] + 2.2 * sin(3 * ta + s[5] * 17); mz = s[2] + s[3] * 0.6 * sin(ta); d = hypot(mx - f.x, my - f.y, mz - f.z); lead = 0.6 + d / 12; }
    if (d < 6 || d >= top || abs(my - f.y) > d * 0.45) continue;
    const e = (d + 3 + 2 * cudaRnd(f)) / d, x = f.x + (mx - f.x) * e, y = f.y + (my - f.y) * e, z = f.z + (mz - f.z) * e;
    if (hypot(x - g.c[0], z - g.c[2]) > 55 || cudaMiss(f.x, f.y, f.z, x, y, z) < 1.6 || !cudaLine(g, f.x, f.y, f.z, x, y, z)) continue;
    best = [x, y, z]; top = d;
  }
  if (best) cudaGo(f, best[0], best[1], best[2], -1, 2);
  return !!best;
};
// The stare: f makes for the place beside the diver (the side it is on already, if the way there is open) and is then
// held to it by the frame loop below. The place and the fish's heading are fixed by where the diver looks now; after
// that they move with the diver but do not turn with the view, so the diver can turn and look at it.
const cudaStare = (f, g) => {
  const sy = sin(F[YAW]), cw = cos(F[YAW]), s0 = (f.x - F[CX]) * cw + (f.z - F[CZ]) * sy > 0 ? 1 : -1;      // forward = (sy, -cw), right = (cw, sy)
  for (const s of [s0, -s0]) {
    const ox = cw * s * CUDA_SIDE + sy * CUDA_AHEAD, oz = sy * s * CUDA_SIDE - cw * CUDA_AHEAD, x = F[CX] + ox, y = F[CY] + CUDA_RISE, z = F[CZ] + oz;
    if (hypot(x - g.c[0], z - g.c[2]) > 50 || !cudaOpen(g, x, y, z) || !cudaLine(g, f.x, f.y, f.z, x, y, z)) continue;
    f.mode = 3; f.kind = 3; f.sp = -1; f.on = 0; f.ox = ox; f.oz = oz; f.lx = cw * s; f.lz = sy * s; f.side = s; f.syaw = atan2(-cw, sy); f.tm = 4 + 4 * cudaRnd(f); f.wait = 0; f.vmax = 11 + 3 * cudaRnd(f);
    cudaStarer = f; return true;
  }
  return false;
};
// the nearest barracuda to the diver that hangs at one of its spots (only those start anything), within `reach` metres
const cudaNearest = (reach) => { let best = null, top = reach; for (const f of cudas) { const d = cudaCam(f); if (f.mode === 0 && f.sp >= 0 && d < top) { top = d; best = f; } } return best; };
const cudaTurn = (a) => a - TAU * round(a / TAU);   // an angle brought back between -half a turn and +half a turn

function cudaUpdate(dt, t) {
  const A = Wd.cuda, G = CUDA_NAV.groups;
  if (!cudaReady) {
    cudaReady = true;
    for (let i = 0; i < A.length / 8; i++) {
      const h = CUDA_NAV.home[i], o = i * 8; if (!h || h[0] < 0) continue;       // (the one in the parade stays where it is)
      const g = G[h[0]]; g.busy ||= [];
      const f = { o, g: h[0], sp: h[1], bs: h[1], to: -1, x: A[o], y: A[o + 1], z: A[o + 2], yaw: A[o + 3], pit: 0, v: 0, bend: 0, mode: 0, kind: 0, on: 0, yo: A[o + 3] - CUDA_UP, ph: A[o + 4] * 40,
        rs: (Math.imul(i + 1, 0x9e3779b1) ^ 0x5bd1e995) | 0 || 1, tm: 0, wait: 0, tx: 0, ty: 0, tz: 0, via: 0, qx: 0, qy: 0, qz: 0, vmax: 12, ox: 0, oz: 0, lx: 0, lz: 0, side: 1, syaw: 0 };
      f.tm = 1 + 7 * cudaRnd(f); g.busy[h[1]] = f; cudas.push(f);
    }
    // the schools of small fish, one entry each from the list of the fish: centre xyz, radius, angular speed, seed
    const S = Wd.fish;
    for (let i = 0; i < S.length; i += 8) if (!i || S[i] !== S[i - 8] || S[i + 2] !== S[i - 6] || S[i + 7] !== S[i - 1]) cudaSch.push([S[i], S[i + 1], S[i + 2], S[i + 3], S[i + 5], S[i + 7]]);
    if (CUDA_DBG.act) window.__cuda = () => { const f = CUDA_DBG.f || cudaNearest(1e9) || cudas[0]; return f ? { i: f.o / 8, mode: f.mode, kind: f.kind, on: f.on, sp: f.sp, side: f.side, x: f.x, y: f.y, z: f.z, v: f.v, yaw: f.yaw, bend: f.bend, cam: cudaCam(f), n: cudas.length } : null; };
  }
  if (!cudas.length) return;
  cudaPassT -= dt;
  // the stare: when its time has come, the nearest one that can
  if (!cudaStarer && !CUDA_DBG.act && (cudaStareT -= dt) <= 0) { const f = cudaNearest(30); cudaStareT = f && cudaStare(f, G[f.g]) ? 60 : 3; }
  if (CUDA_DBG.act) {
    // the test switch: the nearest one that hangs at a spot and can do it does it (three seconds after the last one is back at a spot)
    const d = CUDA_DBG;
    if ((!d.f || (d.f.mode === 0 && d.f.sp >= 0)) && (d.t -= dt) <= 0) {
      d.t = 0.1;
      for (const f of cudas.filter((f) => f.mode === 0 && f.sp >= 0).sort((p, q) => cudaCam(p) - cudaCam(q))) {
        const g = G[f.g];
        if (d.act === 'stare' ? !cudaStarer && cudaStare(f, g) : d.act === 'pass' ? cudaPass(f, g) : d.act === 'strike' ? cudaStrike(f, g, t, true) : cudaHop(f, g, false)) { d.f = f; d.t = 3; break; }
      }
    }
    if (d.watch && d.f) lookAt(F[CX], F[CY], F[CZ], d.f.x, d.f.y, d.f.z);
  }
  const k12 = min(1, dt * 12);
  for (const f of cudas) {
    const g = G[f.g]; let bend = 0;
    if (f.mode === 0) {
      // hanging: it comes round to face the current and levels off; a diver coming at it sends it off; when its time is up it chooses what to do
      f.v = 0;
      f.yaw += clamp(cudaTurn(CUDA_UP + f.yo + 0.12 * sin(t * 0.21 + f.ph) - f.yaw), -0.8 * dt, 0.8 * dt); f.pit -= clamp(f.pit, -1.5 * dt, 1.5 * dt);
      const dc = cudaCam(f), closing = ((f.x - F[CX]) * F[VX] + (f.y - F[CY]) * F[VY] + (f.z - F[CZ]) * F[VZ]) / max(dc, 0.1);
      if (dc < 3.2 && closing > 1.2) cudaHop(f, g, true);
      else if ((f.tm -= dt) <= 0) {
        const r = cudaRnd(f);
        if (f.sp < 0) cudaHop(f, g, false);
        else if (r < 0.2 && cudaPassT <= 0 && dc > 5 && dc < 25 && cudaPass(f, g)) cudaPassT = 12 + 14 * cudaRnd(f);   // (passes are kept apart: not every fish in turn)
        else if (!(r < 0.45 && cudaStrike(f, g, t, false))) cudaHop(f, g, false);
      }
    } else if (f.mode === 1) {
      // turning to where it will go, the body curled into the turn
      const dx = (f.via ? f.qx : f.tx) - f.x, dy = (f.via ? f.qy : f.ty) - f.y, dz = (f.via ? f.qz : f.tz) - f.z, e = cudaTurn(atan2(dz, dx) - f.yaw);
      f.yaw += clamp(e, -9 * dt, 9 * dt); f.pit += clamp(Math.asin(clamp(dy / max(hypot(dx, dy, dz), 0.1), -0.6, 0.6)) - f.pit, -3 * dt, 3 * dt);
      bend = clamp(-e * 1.5, -1, 1); f.v = max(f.v - 20 * dt, 0);
      if (abs(e) < 0.15) f.mode = 2;
    } else if (f.mode === 2) {
      // the dash: full speed within a quarter of a second, then a stop over the last metre or so
      if (f.via && hypot(f.qx - f.x, f.qy - f.y, f.qz - f.z) < f.v * dt + 0.05) f.via = 0;                 // past the point beside the diver: on to the end
      const ex = f.via ? f.qx : f.tx, ey = f.via ? f.qy : f.ty, ez = f.via ? f.qz : f.tz, dx = ex - f.x, dy = ey - f.y, dz = ez - f.z, d = hypot(dx, dy, dz);
      f.v = min(f.v + 60 * dt, f.vmax, f.via ? 99 : sqrt(120 * d) + 0.3);
      const st = min(f.v * dt, d);
      if (d > 1e-3) { f.x += dx / d * st; f.y += dy / d * st; f.z += dz / d * st; }
      if (d > 0.6) { f.yaw = atan2(dz, dx); f.pit += clamp(Math.asin(clamp(dy / d, -0.6, 0.6)) - f.pit, -6 * dt, 6 * dt); }
      // not through the diver: if the diver has moved into the line it swerves round, by 1.3 m, where that is open water
      const wx = f.x - F[CX], wy = f.y - F[CY], wz = f.z - F[CZ], wl = hypot(wx, wy, wz);
      if (wl < 1.3 && (f.via || d - st > 2)) {
        const a = (wx * dx + wy * dy + wz * dz) / (d * d); let px = wx - dx * a, py = wy - dy * a, pz = wz - dz * a, pl = hypot(px, py, pz);
        if (pl < 1e-3) { px = 0; py = 1; pz = 0; pl = 1; }
        const k = (1.3 - wl) / pl, x = f.x + px * k, y = f.y + py * k, z = f.z + pz * k;
        if (cudaOpen(g, x, y, z)) { f.x = x; f.y = y; f.z = z; }
      }
      if (!f.via && d - st < 0.02) { f.v = 0; f.mode = 0; f.sp = f.to; f.kind = 0; f.tm = 3 + 10 * cudaRnd(f); }
    } else {
      // the stare: making for its place beside the diver, then holding it
      const tx = F[CX] + f.ox, ty = F[CY] + CUDA_RISE, tz = F[CZ] + f.oz, dx = tx - f.x, dy = ty - f.y, dz = tz - f.z, d = hypot(dx, dy, dz), S = g.spots[f.bs];
      const e = cudaTurn((f.on && d < 1.2 ? f.syaw : atan2(dz, dx)) - f.yaw);
      f.yaw += clamp(e, -8 * dt, 8 * dt); f.pit += clamp((d > 1.2 ? Math.asin(clamp(dy / d, -0.6, 0.6)) : 0) - f.pit, -3 * dt, 3 * dt);
      f.v += clamp(min(f.vmax, sqrt(120 * d), !f.on && abs(e) > 0.6 ? 1 : 99) - f.v, -80 * dt, 60 * dt);
      const st = min(f.v * dt, d), x = f.x + dx / max(d, 1e-3) * st, y = f.y + dy / max(d, 1e-3) * st, z = f.z + dz / max(d, 1e-3) * st;
      let leave = !cudaOpen(g, x, y, z) || !cudaLine(g, x, y, z, S[0], S[1], S[2]);        // it never goes where there is no open line back to its spot
      if (!leave) { f.x = x; f.y = y; f.z = z; if (d < 0.5) f.on = 1; }
      if (f.on) {
        bend = f.side * 0.7 * sstep(1.5, 0.3, d);
        // time up, the diver coming at it (sideways, or right up to it), or left behind
        leave ||= (f.tm -= dt) <= 0 || F[VX] * f.lx + F[VZ] * f.lz > 1.5 || cudaCam(f) < 2 || d > 9;
      } else if (!leave) { bend = clamp(-e * 1.5, -1, 1) * sstep(0.2, 0.6, abs(e)); leave = (f.wait += dt) > 7; }
      if (leave) { cudaStarer = null; cudaStareT = 45 + 30 * cudaRnd(f); f.v = min(f.v, 2); f.mode = 0; f.kind = 0; f.on = 0; cudaHop(f, g, true); }
    }
    f.bend += (bend - f.bend) * k12; f.yaw = cudaTurn(f.yaw);
    const o = f.o; A[o] = f.x; A[o + 1] = f.y; A[o + 2] = f.z; A[o + 3] = f.yaw; A[o + 5] = floor(f.v * 20) + clamp(f.bend * 0.5 + 0.5, 0.002, 0.998); A[o + 7] = f.pit;
  }
}

const KINDS = [
  { name: 'anemone', sh: 'Anem', mesh: meshAnemone, data: Wd.anem, near: 9, far: 70, reach: (a, o) => a[o + 3] * 2.2, see: 1.5, size: 0.3, si: 3, sits: 1 },
  { name: 'clownfish', sh: 'Clown', mesh: meshClown, data: Wd.clown, near: 7, far: 45, reach: (a, o) => a[o + 3] + a[o + 6], see: 1.3, size: 0.2, si: 6 },
  { name: 'clam', sh: 'Clam', mesh: meshClam, data: Wd.clam, near: 10, far: 70, reach: (a, o) => a[o + 3], see: 1.9, size: 0.5, si: 3, sits: 1 },
  { name: 'snail', sh: 'Snail', mesh: meshSnail, data: Wd.snail, near: 6, far: 32, reach: (a, o) => a[o + 3], see: 0.6, size: 0.15, si: 3, sits: 1 },
  { name: 'braincoral', sh: 'Brain', mesh: meshBrain, data: Wd.brainc, near: 10, far: 85, reach: (a, o) => a[o + 3] * 1.3, see: 2.0, size: 0.7, si: 3, sits: 1 },
  { name: 'seafan', sh: 'Fan', mesh: meshFan, data: Wd.seafan, near: 9, far: 75, reach: (a, o) => a[o + 3] * 1.4, see: 2.0, size: 0.9, si: 3, sits: 1 },
  { name: 'redcoral', sh: 'Cushion', mesh: meshCushion, data: Wd.redc, near: 6, far: 50, reach: (a, o) => a[o + 3] * 1.3, see: 1.1, size: 0.35, si: 3, sits: 1 },
  { name: 'eel', sh: 'Eel', mesh: meshEel, data: Wd.eel, near: 16, far: 80, reach: (a, o) => a[o + 5] * 2.0, see: 1.9, size: 1.0, si: 5 },
  { name: 'puffer', sh: 'Puffer', mesh: meshPuffer, data: Wd.puffer, near: 9, far: 60, reach: (a, o) => a[o + 6] + 0.8, see: 1.7, size: 0.5, si: 6, path: 1 },
  { name: 'squid', sh: 'Squid', mesh: meshSquid, data: Wd.squid, near: 10, far: 70, reach: (a, o) => a[o + 6] + 2.2, see: 2.4, size: 0.75, si: 6, path: 2 },
  { name: 'moon', sh: 'Moon', mesh: meshMoon, data: Wd.jelly[0], near: 9, far: 60, reach: (a, o) => a[o + 6] * 1.3 + 1.4, see: 1.7, size: 0.4, si: 6, path: 3, glass: 1 },
  { name: 'medusa', sh: 'Medusa', mesh: meshMedusa, data: Wd.jelly[1], near: 16, far: 90, reach: (a, o) => a[o + 6] * 3.4 + 1.4, see: 5, size: 1, si: 6, path: 3, glass: 1 },
  { name: 'shark', sh: 'Shark', mesh: meshShark, data: Wd.shark, near: 45, far: 180, reach: (a, o) => a[o + 6] * 0.6 + 1.5, see: 6.5, size: 3.5, si: 6, path: 1 },
  { name: 'hammer', sh: 'Hammer', mesh: meshHammer, data: Wd.hammer, near: 55, far: 200, reach: (a, o) => a[o + 6] * 0.6 + 1.3, see: 9, size: 5.2, si: 6, path: 1 },
  { name: 'barracuda', sh: 'Cuda', mesh: meshCuda, data: Wd.cuda, near: 14, far: 90, reach: (a, o) => a[o + 6] * 0.6 + 0.3, see: 2.2, size: 1.2, si: 6, update: cudaUpdate },

  { name: 'crab', sh: 'Crab', mesh: meshCrab, data: Wd.crab, near: 11, far: 60, reach: (a, o) => a[o + 3] * 1.6, see: 3.7, size: 0.4, si: 3, sits: 1, update: crabUpdate },
  { name: 'abalone', sh: 'Abalone', mesh: meshAbalone, data: Wd.abalone, near: 6, far: 34, reach: (a, o) => a[o + 3] * 0.9, see: 1, size: 0.17, si: 3, sits: 1 },
];
const kindOf = (name) => KINDS.find((c) => c.name === name || c.name.startsWith(name));
let creV = 0, creI = 0; const creM = [];
// ?stats: every number of every animal and coral has to be a real number. One that is not (a NaN from the generator)
// would put the camera nowhere when the tour visits it; this line names the kind, the individual and its eight numbers.
if (/[?&]stats\b/.test(location.search)) {
  const bad = [];
  for (const k of KINDS) { let n = 0, first = -1; for (let i = 0; i < k.data.length; i++) if (!isFinite(k.data[i])) { n++; if (first < 0) first = i; }
    if (n) bad.push(k.name + ': ' + n + ' numbers, first in individual ' + (first >> 3) + ' = [' + Array.from(k.data.slice((first >> 3) * 8, (first >> 3) * 8 + 8)).map((v) => +(+v).toFixed(3)).join(', ') + ']'); }
  console.log('stats (not an error): numbers that are not finite: ' + (bad.length ? bad.join('; ') : 'none in ' + KINDS.length + ' kinds'));
}
// ?hide=seafan,redcoral leaves those kinds out (for finding out which kind something on the screen belongs to)
const HIDE = (new URLSearchParams(location.search).get('hide') || '').split(',');
for (const k of KINDS) {
  k.n = HIDE.includes(k.name) ? 0 : k.data.length / 8; k.hi = k.mesh(LV > 1 ? 1 : 2).build(); k.lo = k.mesh(0).build();
  for (const m of [k.hi, k.lo]) { m.v0 = creV; m.i0 = creI; creV += m.nv; creI += m.ib.length; creM.push(m); }
  k.pipes = k.glass ? [crePipe(k.sh, { blend: PRE, cull: 'front' }), crePipe(k.sh, { blend: PRE, cull: 'back' })] : [crePipe(k.sh)];
  k.buf = device.createBuffer({ size: max(k.n, 1) * 48, usage: BU.VERTEX | BU.COPY_DST }); k.vis = new Float32Array(max(k.n, 1) * 12);   // 12 numbers an animal: a, b, c
  k.nn = k.nf = k.n0 = k.f0 = 0;                    // this frame: how many near and far ones are drawn, and where each run starts in buf
}
const vbCreB = (() => { const a = new Uint8Array(creV * 20); for (const m of creM) a.set(new Uint8Array(m.vb), m.v0 * 20); return buf(a, BU.VERTEX); })();
const ibCreB = (() => { const a = new Uint32Array(creI); for (const m of creM) a.set(m.ib, m.i0); return buf(a, BU.INDEX); })();
// where an animal is right now: AT[0..2]. The swimmers follow the same paths here as in their vertex shaders (heights left out).
const AT = new Float64Array(3);
const whereIs = (k, a, o, t) => {
  let x = a[o], z = a[o + 2];
  if (k.path) {
    const R = a[o + 3], ph = a[o + 7]; let ta = t * a[o + 5] + ph * 6.3;
    if (k.path === 2) { const jf = 1.1 + 0.4 * fract(ph * 7.13); ta = (t + 0.6 / jf * sin(t * jf + ph * 20)) * a[o + 5] + ph * 6.3; }
    x += R * cos(ta); z += R * (k.path === 3 ? 1 : 0.8) * sin(ta);
  }
  AT[0] = x; AT[1] = a[o + 1]; AT[2] = z;
};
// ---- animals with a memory ---------------------------------------------------------------------------------------
// A shader cannot remember. A kind that has to puts a function `update` on its line in KINDS: updateKinds() calls it as
// kind.update(dt, t) once a frame, before the culling (dt: seconds of the scene's clock since the last frame, at most 0.1;
// t: that clock, F[TIME]). In it the kind may rewrite its animals' 8 numbers in kind.data (cullKinds reads them afresh
// every frame) and fill kind.c, four more numbers an animal, which cullKinds copies behind the 8 and the shaders get as
// `c` in struct CI (location 5; kinds without a kind.c get zeros there).
//   pufferfish  c.x = how inflated, 0..1: up in half a second when the diver is close, down again over ten seconds
//   crab        the page moves it (its place in kind.data is rewritten) and c = heading, step phase, crouch, pace
// For trying them out: &calm in the address keeps both from reacting to the camera, &hurry=10 makes their clocks run ten
// times as fast (for pictures of "ten seconds later"), &debug puts { KINDS, Wd, lookAt, time, cam } in window.__garden (for test scripts).
const MEMQ = new URLSearchParams(location.search), CALM = MEMQ.has('calm'), HURRY = +MEMQ.get('hurry') || 1;
let updT = -1;
function updateKinds() {
  const t = F[TIME], dt = updT < 0 ? 0 : clamp(t - updT, 0, 0.1); updT = t;
  for (const k of KINDS) if (k.update) k.update(dt, t);
}

// Pufferfish. PUFF_NEAR + its size: it blows itself up when the diver is nearer than this (m); PUFF_OFF + its size: and
// starts to let the air out once the diver is farther than this; in between it stays as it is. PUFF_UP, PUFF_DOWN: seconds
// to inflate and to deflate.
const PUFF_NEAR = 1.7, PUFF_OFF = 3.0, PUFF_UP = 0.5, PUFF_DOWN = 10;
let puffK = null;
function pufferUpdate(dt, t) {
  const k = puffK, a = k.data, c = k.c, al = k.alarm, cx = F[CX], cy = F[CY], cz = F[CZ]; dt *= HURRY;
  for (let i = 0; i < k.n; i++) {
    const o = i * 8, sz = a[o + 6];
    whereIs(k, a, o, t);
    const d = CALM ? 1e9 : hypot(AT[0] - cx, AT[1] - cy, AT[2] - cz);
    if (d < PUFF_NEAR + sz) al[i] = 1; else if (d > PUFF_OFF + sz) al[i] = 0;
    c[i * 4] = al[i] ? min(1, c[i * 4] + dt / PUFF_UP) : max(0, c[i * 4] - dt / PUFF_DOWN);
  }
}

// Crabs. Each has a home, and makeWorld measured its home ground (Wd.crabRun; see crabRays in world.js): along CRAB_RAYS
// directions across the home's own plane, how far it can run before something is in the way, and how much the real floor
// rises per metre that way. A crab's place is (u, v) metres from home along the two directions planeBasis() gives for the
// home's normal, lifted by that rise; it never leaves the measured ground.
// CRAB_SEE: it bolts when the diver is nearer than this (m). CRAB_DASH: how far it bolts, from..to. CRAB_RUN, CRAB_WALK:
// its speeds bolting and walking home (m/s, for a crab 0.2 m wide). CRAB_SAFE, CRAB_WAIT: it comes out of hiding when
// the diver has been farther than CRAB_SAFE for CRAB_WAIT seconds.
const CRAB_SEE = 2.5, CRAB_DASH = [1.5, 2.5], CRAB_RUN = 1.7, CRAB_WALK = 0.28, CRAB_SAFE = 5, CRAB_WAIT = 3;
// a crab's memory in kind.s, CRAB_MEM numbers each: 0-2 home, 3-5 and 6-8 the two directions across its ground, 9 u, 10 v,
// 11 and 12 the (u, v) it is going to, 13 what it is doing (0 standing, 1 bolting, 2 hiding, 3 walking home, 4 shuffling),
// 14 how long the diver has been far away while it hides, 15 the heading it is turning to, 16 time to its next shuffle,
// 17 time before it may bolt again
const CRAB_MEM = 18, CRAB_TURNS = [0, 0.6, -0.6, 1.2, -1.2], LIM = new Float64Array(2), REACH = new Float64Array(2);
let crabK = null;
const crabHash = (x) => fract(sin(x * 91.7) * 43758.5453);
const wrapPi = (x) => { x %= TAU; return x > PI ? x - TAU : x < -PI ? x + TAU : x; };
function crabInit(k) {
  const a = k.data, s = k.s = new Float32Array(k.n * CRAB_MEM); k.c = new Float32Array(k.n * 4);
  for (let i = 0; i < k.n; i++) {
    const o = i * 8, p = i * CRAB_MEM, [t0, b0] = planeBasis([a[o + 5], a[o + 6], a[o + 7]]);
    s[p] = a[o]; s[p + 1] = a[o + 1]; s[p + 2] = a[o + 2]; s.set(t0, p + 3); s.set(b0, p + 6);
    const yaw = wrapPi(crabHash(a[o + 4] * 7.31) * TAU); k.c[i * 4] = yaw; s[p + 15] = yaw; s[p + 16] = 1 + crabHash(a[o + 4] * 3.77) * 8;
  }
}
// in the direction th from home (radians, from the first of its two directions towards the second): how far crab i may
// be (LIM[0]) and the floor's rise per metre (LIM[1])
const crabLim = (i, th) => {
  const run = Wd.crabRun, n = CRAB_RAYS, f = ((th / TAU) % 1 + 1) % 1 * n, j = floor(f) % n, j2 = (j + 1) % n, o = i * n * 2;
  LIM[0] = min(run[o + j], run[o + j2]); LIM[1] = mix(run[o + n + j], run[o + n + j2], f - floor(f));
};
// the farthest point crab i can go to on the straight line from (u, v) towards (gu, gv) without leaving its ground: REACH
const crabReach = (i, u, v, gu, gv) => {
  let f = 0;
  for (let q = 1; q <= 12; q++) { const x = u + (gu - u) * q / 12, y = v + (gv - v) * q / 12; crabLim(i, atan2(y, x)); if (hypot(x, y) > LIM[0]) break; f = q / 12; }
  REACH[0] = u + (gu - u) * f; REACH[1] = v + (gv - v) * f;
};
function crabUpdate(dt0, t) {
  const k = crabK, a = k.data, c = k.c, s = k.s, cx = F[CX], cy = F[CY], cz = F[CZ];
  // in pieces of at most a twentieth of a second, so that a slow frame (or &hurry) cannot make a crab jump
  const parts = Math.ceil(dt0 * HURRY / 0.05), dt = parts ? dt0 * HURRY / parts : 0;
  for (let part = 0; part < parts; part++) for (let i = 0; i < k.n; i++) {
    const o = i * 8, p = i * CRAB_MEM, q = i * 4, sz = a[o + 3], sd = a[o + 4];
    const dx = a[o] - cx, dy = a[o + 1] - cy, dz = a[o + 2] - cz, d = CALM ? 1e9 : hypot(dx, dy, dz);
    let mode = s[p + 13];
    if (d > 30 && !mode) continue;                                                              // standing, and too far off to be seen shuffling
    let u = s[p + 9], v = s[p + 10], pace = 0;
    if (s[p + 17] > 0) s[p + 17] -= dt;
    if (d < CRAB_SEE && mode !== 1 && s[p + 17] <= 0) {                                         // the diver is too close: bolt, away from the diver
      let au = dx * s[p + 3] + dy * s[p + 4] + dz * s[p + 5], av = dx * s[p + 6] + dy * s[p + 7] + dz * s[p + 8], al = hypot(au, av);
      if (al < 0.05) { const h = crabHash(sd * 5.1 + t) * TAU; au = cos(h); av = sin(h); al = 1; }   // (from straight overhead: any way)
      const want = mix(CRAB_DASH[0], CRAB_DASH[1], crabHash(sd * 13.7 + t)); let best = 0, bu = u, bv = v;
      for (const turn of CRAB_TURNS) {                                                          // straight away if there is room, else off to one side
        const ca = cos(turn), sa = sin(turn); crabReach(i, u, v, u + (au * ca - av * sa) / al * want, v + (au * sa + av * ca) / al * want);
        const gain = hypot(REACH[0] - u, REACH[1] - v) * (1 - 0.25 * abs(turn)); if (gain > best) { best = gain; bu = REACH[0]; bv = REACH[1]; }
        if (gain > want * 0.8) break;
      }
      if (best > 0.15) { s[p + 11] = bu; s[p + 12] = bv; mode = 1; } else { mode = 2; s[p + 17] = 1; }   // nowhere to go: it just crouches
      s[p + 14] = 0;
    } else if (mode === 2) {                                                                    // hiding: out again when the diver has kept away for a while
      s[p + 14] = d > CRAB_SAFE ? s[p + 14] + dt : 0;
      if (s[p + 14] > CRAB_WAIT) { mode = 3; s[p + 11] = 0; s[p + 12] = 0; }
    } else if (!mode && (s[p + 16] -= dt) < 0) {                                                // standing: now and then it turns a little, or takes a few steps to one side
      const h = crabHash(sd * 17.3 + t), h2 = crabHash(sd * 29.1 + t * 1.7);
      s[p + 16] = 3 + 8 * crabHash(sd * 9.7 + t * 0.9);
      if (h < 0.3) s[p + 15] = c[q] + (h2 - 0.5) * 1.6;
      else for (let side = 0; side < 2; side++) {
        const th = c[q] + (h2 < 0.5 === !side ? 1 : -1) * PI / 2, st = sz * (0.6 + 1.6 * h), gu = u + cos(th) * st, gv = v + sin(th) * st;
        crabLim(i, atan2(gv, gu)); if (hypot(gu, gv) > min(LIM[0], 0.45)) continue;            // it keeps to within half a metre of home
        s[p + 11] = gu; s[p + 12] = gv; mode = 4; break;
      }
    }
    if (mode === 1 || mode > 2) {                                                               // going somewhere
      const gu = s[p + 11] - u, gv = s[p + 12] - v, gl = hypot(gu, gv), stp = (mode === 1 ? CRAB_RUN : mode === 3 ? CRAB_WALK : 0.11) * (0.7 + 1.5 * sz) * dt;
      if (gl <= stp) { u = s[p + 11]; v = s[p + 12]; if (mode === 1) { mode = 2; s[p + 14] = 0; s[p + 17] = 0.6; } else mode = 0; }
      else {
        u += gu / gl * stp; v += gv / gl * stp; pace = mode === 1 ? 1 : mode === 3 ? 0.4 : 0.25;
        // it goes sideways: side on to its way, whichever side needs the smaller turn; the legs step in time with the ground covered
        const th = atan2(gv, gu), d1 = abs(wrapPi(th + PI / 2 - c[q])), d2 = abs(wrapPi(th - PI / 2 - c[q]));
        s[p + 15] = d1 < d2 ? th + PI / 2 : th - PI / 2;
        c[q + 1] += (d1 < d2 ? -1 : 1) * min(stp * PI / (2 * (0.02 + 0.15 * c[q + 3]) * sz), 45 * dt);
      }
    }
    const turn = clamp(wrapPi(s[p + 15] - c[q]), -9 * dt, 9 * dt); c[q] = wrapPi(c[q] + turn);
    if (!mode && abs(turn) > 1e-4) { pace = 0.2; c[q + 1] += abs(turn) * 2.5; }                 // turning on the spot takes steps too
    c[q + 1] = (c[q + 1] % TAU + TAU) % TAU;
    c[q + 2] += clamp((mode === 2 ? 1 : 0) - c[q + 2], -1.5 * dt, 6 * dt);                      // down fast, up slowly
    c[q + 3] += clamp(pace - c[q + 3], -6 * dt, 10 * dt);
    s[p + 9] = u; s[p + 10] = v; s[p + 13] = mode;
    const r = hypot(u, v); let h = 0; if (r > 1e-3) { crabLim(i, atan2(v, u)); h = LIM[1] * r; }
    a[o] = s[p] + s[p + 3] * u + s[p + 6] * v; a[o + 1] = s[p + 1] + s[p + 4] * u + s[p + 7] * v + h; a[o + 2] = s[p + 2] + s[p + 5] * u + s[p + 8] * v;
  }
}
// The crabs' line in KINDS names crabUpdate itself; the pufferfish get theirs here (their line is older than this hook).
{
  const kp = kindOf('puffer'), kc = KINDS.find((k) => k.name === 'crab');
  if (kp && kp.n) { puffK = kp; kp.c = new Float32Array(kp.n * 4); kp.alarm = new Uint8Array(kp.n); kp.update = pufferUpdate; }
  if (kc && kc.n) { crabK = kc; crabInit(kc); } else if (kc) kc.update = null;
  if (MEMQ.has('debug')) window.__garden = { KINDS, Wd, lookAt, time: () => F[TIME], cam: () => [F[CX], F[CY], F[CZ]] };
}
// Every frame: which animals are in view and near enough to draw, and which of those get the detailed mesh. They are copied
// into the kind's instance buffer (12 numbers each: the animal's 8, then its 4 of memory, or zeros) as two runs: for the
// solid kinds near ones at the front and far ones at the end, for the glass kinds sorted from the farthest to the nearest
// (which puts the far run first).
const ORD = [];
const copyKind = (k, o, j) => { const a = k.data, c = k.c, v = k.vis; j *= 12; for (let q = 0; q < 8; q++) v[j + q] = a[o + q]; if (c) { o >>= 1; v[j + 8] = c[o]; v[j + 9] = c[o + 1]; v[j + 10] = c[o + 2]; v[j + 11] = c[o + 3]; } };
function cullKinds() {
  const cx = F[CX], cy = F[CY], cz = F[CZ], fx = F[FX], fy = F[FY], fz = F[FZ], t = F[TIME], tanD = TANH * hypot(1, W / H) * 1.15;
  for (const k of KINDS) {
    const a = k.data, v = k.vis, n = k.n, nearD = k.near * det, farD = k.far * det; let nn = 0, nf = 0; ORD.length = 0;
    for (let i = 0; i < n; i++) {
      const o = i * 8; whereIs(k, a, o, t);
      const dx = AT[0] - cx, dy = AT[1] - cy, dz = AT[2] - cz, d = sqrt(dx * dx + dy * dy + dz * dz), rb = k.reach(a, o);
      if (d - rb > farD) continue;                                                   // too far
      const f = dx * fx + dy * fy + dz * fz; if (f < -rb) continue;                  // behind
      if (sqrt(max(d * d - f * f, 0)) - rb > (f + rb) * tanD) continue;              // outside a cone round the view
      const near = d - rb < nearD;
      if (k.glass) ORD.push([near ? d : d + 1e6, o]);
      else if (near) copyKind(k, o, nn++); else copyKind(k, o, n - ++nf);
    }
    if (k.glass) { ORD.sort((p, q) => q[0] - p[0]); for (let j = 0; j < ORD.length; j++) { copyKind(k, ORD[j][1], j); if (ORD[j][0] >= 1e6) nf++; else nn++; } k.f0 = 0; k.n0 = nf; }
    else { k.n0 = 0; k.f0 = n - nf; }
    k.nn = nn; k.nf = nf;
    if (nn) Q.writeBuffer(k.buf, k.n0 * 48, v, k.n0 * 12, nn * 12);
    if (nf) Q.writeBuffer(k.buf, k.f0 * 48, v, k.f0 * 12, nf * 12);
  }
}
const drawKind = (r, k, pass) => {
  if (!(k.nn + k.nf)) return;
  r.setPipeline(k.pipes[pass]); r.setVertexBuffer(1, k.buf);
  if (k.nf) r.drawIndexed(k.lo.ib.length, k.nf, k.lo.i0, k.lo.v0, k.f0);
  if (k.nn) r.drawIndexed(k.hi.ib.length, k.nn, k.hi.i0, k.hi.v0, k.n0);
};
Q.writeTexture({ texture: tVol }, Wd.volD, { bytesPerRow: NX, rowsPerImage: NY / 2 }, [NX / 2, NY / 2, NZ / 2]);
Q.writeTexture({ texture: tMap }, Wd.gm, { bytesPerRow: 2048 }, [512, 512]);

// ---------------------------------------------------------------- one-time bakes: detail texture, shadow map
{
  const m = mod(W_DETAIL), p = device.createRenderPipeline({ layout: 'auto', vertex: { module: m, entryPoint: 'vs' }, fragment: { module: m, entryPoint: 'fs', targets: [{ format: 'rgba8unorm' }] } });
  const e = device.createCommandEncoder();
  let r = e.beginRenderPass({ colorAttachments: [colorAtt(tDetail.createView({ baseMipLevel: 0, mipLevelCount: 1 }), true)] });
  r.setPipeline(p); r.draw(3); r.end();
  for (let i = 1; i < 11; i++) {
    r = e.beginRenderPass({ colorAttachments: [colorAtt(tDetail.createView({ baseMipLevel: i, mipLevelCount: 1 }), true)] });
    r.setPipeline(pMip8); r.setBindGroup(0, blitBG(tDetail.createView({ baseMipLevel: i - 1, mipLevelCount: 1 }))); r.draw(3); r.end();
  }
  r = e.beginRenderPass({ colorAttachments: [], depthStencilAttachment: { view: tShadow.createView(), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' } });
  r.setBindGroup(0, bg0s);
  r.setPipeline(pTerrSh);
  r.setVertexBuffer(0, vbTerrain); r.setVertexBuffer(1, ibSolids); r.setIndexBuffer(ibTerrain, 'uint32');
  r.drawIndexed(T.ib.length, 1, 0, 0, nSolid);
  r.setPipeline(pSolidSh); r.setVertexBuffer(0, vbMesh); r.setIndexBuffer(ibMesh, 'uint32');
  for (let i = 0; i < 12; i++) { const g = Wd.solids.ranges[i]; if (g[1]) r.drawIndexed(meshes[i].ib.length, g[1], meshes[i].i0, meshes[i].v0, g[0]); }
  // small rocks, sponges and corals (~35M triangles) only on High: too much for a phone's driver
  if (!LV) for (let i = 0; i < NCHUNK; i++) { r.setVertexBuffer(1, ibChunk[i]); r.drawIndexed(meshes[14 + i].ib.length, Wd.chunks[i].n, meshes[14 + i].i0, meshes[14 + i].v0, 0); }
  if (!LV) for (let i = 0; i < 6; i++) if (Wd.props[i].n) { r.setVertexBuffer(1, ibProp[i]); r.drawIndexed(meshes[4 + i].ib.length, Wd.props[i].n, meshes[4 + i].i0, meshes[4 + i].v0, 0); }
  r.setPipeline(pLeafSh); r.setVertexBuffer(0, ibBig); r.draw(6, Wd.big.n);
  r.end();
  Q.submit([e.finish()]);
}
// the GPU has its own copies now: let go of the generator's (about 300 MB)
for (const o of [Wd.big, Wd.bigF, Wd.small, ...VEG, ...Wd.chunks, ...Wd.props]) o.buf = o.data = 0;
Wd.glints = Wd.volD = Wd.gm = T.vb = T.ib = T.wp = T.wn = 0;

// ---------------------------------------------------------------- render targets (rebuilt on resize)
// The scene is drawn at `pix` pixels and scaled up to the window. frame() tunes it and the draw distance scale `det`
// for 60 fps; both start where the last visit left them.
const PIXMAX = 2560 * 1440, PIXMIN = mob ? 25e4 : 5e5, DETMIN = 0.4;
let W = 0, H = 0, DW = 0, DH = 0, pix = +SV[1] || (LV > 1 ? 41e4 : mob ? 1280 * 720 : PIXMAX), det = +SV[2] || 1, dynN = 0, dynT = 0, dynG = 0, dynGN = 0, dynBad = 0, dynOk = 0, dynWait = 3;
let passScene, passRays, passBlur, bgBlur, passPost, bgRays, bgPost, bloomPass = [], bloomBG = [], targets = [];
const NB = 6;
function resize() {
  DW = max(2, round(canvas.clientWidth * devicePixelRatio)); DH = max(2, round(canvas.clientHeight * devicePixelRatio));
  const s = min(1, sqrt(pix / (DW * DH)));
  const w = max(2, round(DW * s) & ~1), h = max(2, round(DH * s) & ~1);
  if (w === W && h === H) return;
  dynN = dynG = dynGN = 0; dynT = -300; // let the new size settle before measuring again
  W = w; H = h; canvas.width = W; canvas.height = H;
  ctx.configure({ device, format: FMT, alphaMode: 'opaque' });
  for (const t of targets) t.destroy();
  const tMS = tex(AA > 1 ? W : 1, H, HDR, TU.RENDER_ATTACHMENT, { samples: AA }), tDp = tex(W, H, DEPTH, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING, { samples: AA });
  const tRes = tex(W, H, HDR, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING), tRay = tex(W / 2, H / 2, HDR, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING), tRay2 = tex(W / 2, H / 2, HDR, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING);
  targets = [tMS, tDp, tRes, tRay, tRay2];
  const bl = [];
  for (let i = 0; i < NB; i++) { const t = tex(max(1, W >> (i + 1)), max(1, H >> (i + 1)), HDR, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING); bl.push(t); targets.push(t); }
  const vDp = tDp.createView(), vRes = tRes.createView(), vRay = tRay.createView(), vRay2 = tRay2.createView(), vBl = bl.map((t) => t.createView());
  // without anti-aliasing (Low) the scene goes straight into the resolve target, and tMS is one unused column
  passScene = { colorAttachments: [{ view: AA > 1 ? tMS.createView() : vRes, resolveTarget: AA > 1 ? vRes : undefined, loadOp: 'clear', storeOp: AA > 1 ? 'discard' : 'store', clearValue: [0, 0, 0, 1] }],
    depthStencilAttachment: { view: vDp, depthClearValue: 0, depthLoadOp: 'clear', depthStoreOp: 'store' } };
  passRays = { colorAttachments: [colorAtt(vRay, true)] };
  passBlur = { colorAttachments: [colorAtt(vRay2, true)] };
  bgBlur = device.createBindGroup({ layout: pRB.getBindGroupLayout(0), entries: [{ binding: 0, resource: vRay }] });
  passPost = { colorAttachments: [{ view: null, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] }] };
  bgRays = device.createBindGroup({ layout: pRays.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: ubo } }, { binding: 1, resource: sRep }, { binding: 2, resource: sCmp },
    { binding: 3, resource: tShadow.createView() }, { binding: 4, resource: tWater.createView() }, { binding: 5, resource: vDp }, { binding: 6, resource: tVol.createView() }, { binding: 7, resource: sClamp }] });
  bgPost = device.createBindGroup({ layout: pPost.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: ubo } }, { binding: 1, resource: sClamp }, { binding: 2, resource: vRes },
    { binding: 3, resource: vRay2 }, { binding: 4, resource: vBl[0] }, { binding: 5, resource: vDp }] });
  bloomPass = []; bloomBG = [];
  // down: res -> b0 -> ... -> b5 ; up: b5 -> b4 (additive) ... -> b0
  for (let i = 0; i < NB; i++) { bloomPass.push({ colorAttachments: [colorAtt(vBl[i], true)] }); bloomBG.push(blitBG(i ? vBl[i - 1] : vRes)); }
  for (let i = NB - 1; i > 0; i--) { bloomPass.push({ colorAttachments: [colorAtt(vBl[i - 1], false)] }); bloomBG.push(blitBG(vBl[i])); }
  UB[52] = W; UB[53] = H; UB[54] = 1 / W; UB[55] = 1 / H;
}
resize();
addEventListener('resize', resize);

// ---------------------------------------------------------------- timing (GPU timestamp queries)
let qs, qResolve, qRead = [], tsBegin, tsEnd;
if (hasTS) {
  qs = device.createQuerySet({ type: 'timestamp', count: 2 });
  qResolve = device.createBuffer({ size: 16, usage: BU.QUERY_RESOLVE | BU.COPY_SRC });
  for (let i = 0; i < 6; i++) {
    const b = device.createBuffer({ size: 16, usage: BU.MAP_READ | BU.COPY_DST });
    const o = { b, busy: false, done: null };
    o.done = () => {
      const a = new BigInt64Array(b.getMappedRange());
      const ms = Number(a[1] - a[0]) / 1e6; F[GPU] = ms; b.unmap(); o.busy = false;
      if (dynT > 0 && ms > 0 && ms < 1e3) { dynG += ms; dynGN++; }
    };
    qRead.push(o);
  }
  tsBegin = { querySet: qs, beginningOfPassWriteIndex: 0 }; tsEnd = { querySet: qs, endOfPassWriteIndex: 1 };
}

// ---------------------------------------------------------------- frame
let hud = false;
let kf = 0, kb = 0, kl = 0, kr = 0, ku = 0, kd = 0, ks = 0, mdx = 0, mdy = 0, lkx = 0, lky = 0, l2x = 0, l2y = 0, hN = 0, hMax = 0, hMin = 1e9, hPer = 1e9, hLate = 0, hTot = 0, tId = -1, tN = 0, tx0 = 0, ty0 = 0, tx = 0, ty = 0;
const TANH = 0.6, NEAR = 0.1, EXPO = 0.62, RAYS = 0.54;
const submitList = [null];
const rowOrd = new Uint8Array(CELLS);
const vegBand = (r, pipe, v, verts, minD, maxD) => { if (v.n) { r.setPipeline(pipe); r.setVertexBuffer(0, v.ib); drawCells(r, v.start, v.lo, v.hi, 5, false, verts, minD, maxD); } };
// Draws the cells of a cell-sorted buffer that are in view and within [minD, maxD) (scaled by `det`, but not for the
// terrain) as merged runs, nearest rows first.
function drawCells(r, start, lo, hi, mar, indexed, verts, minD, maxD) {
  const cx = F[CX], cy = F[CY], cz = F[CZ], fx = F[FX], fy = F[FY], fz = F[FZ], rx = F[RX], rz = F[RZ], ux = F[UX], uy = F[UY], uz = F[UZ];
  const ds = indexed === 1 ? 1 : det * det;
  const tx = TANH * W / H, hw = CELLW * 0.5, ex = hw + mar, min2 = minD * minD * ds, max2 = maxD * maxD * ds;
  for (let k = 0; k < CELLS; k++) {
    const rw = rowOrd[k], row = rw * CELLS, pz = OZ + (rw + 0.5) * CELLW - cz, hz = max(abs(pz) - hw, 0);
    let run = -1;
    for (let x = 0; x <= CELLS; x++) {
      const c = row + x; let v = false;
      if (x < CELLS) {
        const l = lo[c], h = hi[c];
        if (l <= h) {
          const px = OX + (x + 0.5) * CELLW - cx, py = (l + h) * 0.5 - cy, ey = (h - l) * 0.5 + mar, hx = max(abs(px) - hw, 0), h2 = hx * hx + hz * hz;
          if (h2 < max2 && h2 >= min2) {
            const lim = px * fx + py * fy + pz * fz + ex * abs(fx) + ey * abs(fy) + ex * abs(fz);
            if (lim >= 0 && abs(px * rx + pz * rz) - ex * (abs(rx) + abs(rz)) <= lim * tx) v = abs(px * ux + py * uy + pz * uz) - ex * (abs(ux) + abs(uz)) - ey * abs(uy) <= lim * TANH;
          }
        }
      }
      if (v) { if (run < 0) run = c; } else if (run >= 0) {
        const a = start[run], n = start[c] - a;
        if (n > 0) { if (indexed === 1) r.drawIndexed(n * 6, 1, a * 6, 0, nSolid); else if (indexed) r.drawIndexed(indexed.ib.length, n, indexed.i0, indexed.v0, a); else r.draw(verts, n, 0, a); }
        run = -1;
      }
    }
  }
}
function render() {
  // camera basis (right vector is horizontal)
  const cx = F[CX], cy = F[CY], cz = F[CZ], pitch = F[PIT], yaw = F[YAW];
  const cp = cos(pitch), fy = sin(pitch), rx = cos(yaw), rz = sin(yaw), fx = cp * rz, fz = -cp * rx;
  const ux = -rz * fy, uy = rz * fx - rx * fz, uz = rx * fy;
  F[FX] = fx; F[FY] = fy; F[FZ] = fz; F[RX] = rx; F[RZ] = rz; F[UX] = ux; F[UY] = uy; F[UZ] = uz;
  const asp = W / H, sx = 1 / (TANH * asp), sy = 1 / TANH, m = UB;
  m[0] = rx * sx; m[4] = 0; m[8] = rz * sx; m[12] = -(rx * cx + rz * cz) * sx;
  m[1] = ux * sy; m[5] = uy * sy; m[9] = uz * sy; m[13] = -(ux * cx + uy * cy + uz * cz) * sy;
  m[2] = 0; m[6] = 0; m[10] = 0; m[14] = NEAR;
  m[3] = fx; m[7] = fy; m[11] = fz; m[15] = -(fx * cx + fy * cy + fz * cz);
  m[32] = cx; m[33] = cy; m[34] = cz; m[35] = F[TIME];
  m[36] = rx; m[37] = 0; m[38] = rz; m[39] = TANH * asp;
  m[40] = ux; m[41] = uy; m[42] = uz; m[43] = TANH;
  m[44] = fx; m[45] = fy; m[46] = fz; m[47] = NEAR;
  const zx = cx - PURPLE[0], zz = cz - PURPLE[1]; let zt = (44 - sqrt(zx * zx + zz * zz)) / 18; zt = zt < 0 ? 0 : zt > 1 ? 1 : zt;
  m[51] = zt * zt * (3 - 2 * zt);
  let ek = (-cy - 8) / 26; ek = ek < 0 ? 0 : ek > 1 ? 1 : ek;
  m[56] = EXPO * (0.6 + 0.4 * ek); m[57] = RAYS; m[58] = det;
  Q.writeBuffer(ubo, 0, UB);
  WT[0] = F[TIME]; Q.writeBuffer(uboW, 0, WT);

  { let cr = floor((cz - OZ) / CELLW) | 0; cr = cr < 0 ? 0 : cr > CELLS - 1 ? CELLS - 1 : cr; let n = 0; rowOrd[n++] = cr; for (let d = 1; d < CELLS; d++) { if (cr - d >= 0) rowOrd[n++] = cr - d; if (cr + d < CELLS) rowOrd[n++] = cr + d; } }
  const e = device.createCommandEncoder();
  let slot = null;
  if (hasTS) { for (let i = 0; i < qRead.length; i++) if (!qRead[i].busy) { slot = qRead[i]; break; } }
  waterPass[0].timestampWrites = slot ? tsBegin : undefined;
  passPost.timestampWrites = slot ? tsEnd : undefined;
  // animated water texture + mips
  let r = e.beginRenderPass(waterPass[0]); r.setPipeline(pWater); r.setBindGroup(0, bgWater); r.draw(3); r.end();
  for (let i = 1; i < 5; i++) { r = e.beginRenderPass(waterPass[i]); r.setPipeline(pMip16); r.setBindGroup(0, waterBG[i - 1]); r.draw(3); r.end(); }
  // scene
  updateKinds();                                    // the animals with a memory take their step (crabs, pufferfish, ...)
  cullKinds();
  r = e.beginRenderPass(passScene);
  r.setBindGroup(0, bg0);
  r.setPipeline(pTerrain); r.setVertexBuffer(0, vbTerrain); r.setVertexBuffer(1, ibSolids); r.setIndexBuffer(ibTerrain, 'uint32');
  drawCells(r, T.start, T.lo, T.hi, 1.5, 1, 0, 0, 240);
  r.setPipeline(pSolid); r.setVertexBuffer(0, vbMesh); r.setIndexBuffer(ibMesh, 'uint32');
  for (let i = 0; i < 12; i++) { const g = Wd.solids.ranges[i]; if (g[1]) r.drawIndexed(meshes[i].ib.length, g[1], meshes[i].i0, meshes[i].v0, g[0]); }
  for (let i = 0; i < NCHUNK; i++) {
    const c = Wd.chunks[i], big = i > 2 && i < 6; r.setVertexBuffer(1, ibChunk[i]);
    drawCells(r, c.start, c.lo, c.hi, 3, meshes[14 + i], 0, 0, i > 5 ? 30 : big ? 40 : 96);
    if (big) drawCells(r, c.start, c.lo, c.hi, 3, meshes[20 + i], 0, 40, 150);
  }
  for (let i = 0; i < 6; i++) {
    const lod = i === 3 || i === 4; r.setVertexBuffer(1, ibProp[i]);
    drawCells(r, Wd.props[i].start, Wd.props[i].lo, Wd.props[i].hi, 3, meshes[4 + i], 0, 0, lod ? 6 : 110);
    if (lod) drawCells(r, Wd.props[i].start, Wd.props[i].lo, Wd.props[i].hi, 3, meshes[18 + i], 0, 6, 110);
  }
  r.setPipeline(pManta); r.setVertexBuffer(1, ibManta); r.drawIndexed(MANTA.ib.length, nManta, MANTA.i0, MANTA.v0, 0);
  r.setPipeline(pFish); r.setVertexBuffer(1, ibFish); r.drawIndexed(FISH.ib.length, nFish, FISH.i0, FISH.v0, 0);
  r.setVertexBuffer(0, vbCreB); r.setIndexBuffer(ibCreB, 'uint32');
  for (const k of KINDS) if (!k.glass) drawKind(r, k, 0);    // the see-through jellyfish come after the water
  r.setVertexBuffer(0, vbMesh); r.setIndexBuffer(ibMesh, 'uint32');
  // kelp and plants: 9-row blades up close, 5 rows mid-range, a decimated set far away
  r.setPipeline(pLeaf); r.setVertexBuffer(0, ibBig); drawCells(r, Wd.big.start, Wd.big.lo, Wd.big.hi, 5, false, 18, 0, 24);
  r.setPipeline(pLeaf5); drawCells(r, Wd.big.start, Wd.big.lo, Wd.big.hi, 5, false, 10, 24, 58);
  r.setPipeline(pLeafF); r.setVertexBuffer(0, ibBigF); drawCells(r, Wd.bigF.start, Wd.bigF.lo, Wd.bigF.hi, 5, false, 6, 58, 150);
  r.setPipeline(pLeafS); r.setVertexBuffer(0, ibSmall); drawCells(r, Wd.small.start, Wd.small.lo, Wd.small.hi, 1.5, false, 6, 0, 70);
  // the added plants, each species in bands: (pipeline, buffer, vertices a blade, from, to) in metres
  vegBand(r, pVeg5g, vGrass, 10, 0, 18); vegBand(r, pVeg3g, vGrass, 6, 18, 50); vegBand(r, pVeg3g, vGrassF, 6, 50, 110);          // seagrass; the far set is every 3rd blade, wider
  vegBand(r, pVeg9, vBull, 18, 0, 34); vegBand(r, pVeg5, vBull, 10, 34, 75); vegBand(r, pVeg3, vBull, 6, 75, 150);                // bull kelp, all of it at every distance
  vegBand(r, pVeg9, vLett, 18, 0, 13); vegBand(r, pVeg5, vLett, 10, 13, 38); vegBand(r, pVeg3s, vLettF, 6, 38, 85);               // sea lettuce; far set: every 2nd sheet
  vegBand(r, pVeg9, vRed, 18, 0, 13); vegBand(r, pVeg5, vRed, 10, 13, 38); vegBand(r, pVeg3s, vRedF, 6, 38, 85);                  // red feather seaweed, the same
  if (nBulb) { r.setPipeline(pBulb); r.setVertexBuffer(0, ibBulbs); r.draw(4, nBulb); }
  r.setPipeline(pSurf); r.draw(4);
  r.setPipeline(pBack); r.draw(4);
  r.setVertexBuffer(0, vbCreB); r.setIndexBuffer(ibCreB, 'uint32');
  for (const k of KINDS) if (k.glass) { drawKind(r, k, 0); drawKind(r, k, 1); }
  r.setPipeline(pBub); r.setVertexBuffer(0, ibBubbles); r.draw(4, nBub);
  r.setPipeline(pGl); r.setVertexBuffer(0, ibGl); r.draw(4, nGl);
  r.setPipeline(pSnow); r.setVertexBuffer(0, ibSnowB); r.draw(4, nSnow);
  r.end();
  // light shafts
  r = e.beginRenderPass(passRays); r.setPipeline(pRays); r.setBindGroup(0, bgRays); r.draw(3); r.end();
  r = e.beginRenderPass(passBlur); r.setPipeline(pRB); r.setBindGroup(0, bgBlur); r.draw(3); r.end();
  // bloom
  for (let i = 0; i < bloomPass.length; i++) {
    r = e.beginRenderPass(bloomPass[i]); r.setPipeline(i === 0 ? pDown0 : i < NB ? pDown : pUp); r.setBindGroup(0, bloomBG[i]); r.draw(3); r.end();
  }
  // composite
  passPost.colorAttachments[0].view = ctx.getCurrentTexture().createView();
  r = e.beginRenderPass(passPost); r.setPipeline(pPost); r.setBindGroup(0, bgPost); r.draw(3); r.end();
  if (slot) { e.resolveQuerySet(qs, 0, 2, qResolve, 0); e.copyBufferToBuffer(qResolve, 0, slot.b, 0, 16); }
  submitList[0] = e.finish();
  Q.submit(submitList);
  if (slot) { slot.busy = true; slot.b.mapAsync(GPUMapMode.READ).then(slot.done); }
}

// CS[j] = distance to the rock (metres, < 0 in water) at the camera + CE[3j..3j+2]: the camera, then ±0.375 m on
// each axis for the gradient
const CE = new Float64Array([0, 0, 0, .375, 0, 0, -.375, 0, 0, 0, .375, 0, 0, -.375, 0, 0, 0, .375, 0, 0, -.375]), CS = new Float64Array(7);
const cv = (x, y, z) => { const b = CI[(x >> 2) + CN * ((y >> 2) + NY / 4 * (z >> 2))]; return b > 1 ? CG[b * 64 - 128 + (x & 3) + 4 * (y & 3) + 16 * (z & 3)] : b * 254 - 127; };
function sd(j) {
  const x = (F[CX] + CE[j * 3] - OX) / VS - CO, y = (F[CY] + CE[j * 3 + 1] - OY) / VS, z = (F[CZ] + CE[j * 3 + 2] - OZ) / VS - CO;
  const ix = x | 0, iy = y | 0, iz = z | 0, u = x - ix, v = y - iy, a = cv(ix, iy, iz), b = cv(ix, iy + 1, iz), c = cv(ix, iy, iz + 1), d = cv(ix, iy + 1, iz + 1);
  const p = a + (cv(ix + 1, iy, iz) - a) * u, q = b + (cv(ix + 1, iy + 1, iz) - b) * u, r = c + (cv(ix + 1, iy, iz + 1) - c) * u, s = d + (cv(ix + 1, iy + 1, iz + 1) - d) * u;
  const e = p + (q - p) * v; CS[j] = (e + (r + (s - r) * v - e) * (z - iz)) / 127;
}
// Moves the camera by F[MX..MZ] in steps shorter than its radius CR (so it can't pass through thin rock), pushing it
// back out after each step and dropping velocity into the rock, so it slides along.
const CR = 0.5;
function collide() {
  const n = floor(sqrt(F[MX] * F[MX] + F[MY] * F[MY] + F[MZ] * F[MZ]) / 0.4) + 1;
  for (let i = 0; i < n; i++) {
    F[CX] += F[MX] / n; F[CY] += F[MY] / n; F[CZ] += F[MZ] / n;
    for (let k = 0; k < 2; k++) {
      sd(0); const s = CS[0] + CR; if (!(s > 0)) break;   // also stops on NaN: outside the collision bricks there is nothing to read
      for (let j = 1; j < 7; j++) sd(j);
      let gx = CS[1] - CS[2], gy = CS[3] - CS[4], gz = CS[5] - CS[6]; const l = sqrt(gx * gx + gy * gy + gz * gz);
      if (!(l >= 0.075)) break; // flat: deep in rock (or not a number)
      gx /= l; gy /= l; gz /= l; const vn = F[VX] * gx + F[VY] * gy + F[VZ] * gz;
      F[CX] -= gx * s; F[CY] -= gy * s; F[CZ] -= gz * s;
      if (vn > 0) { F[VX] -= gx * vn; F[VY] -= gy * vn; F[VZ] -= gz * vn; }
    }
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  const dtr = now - F[LAST]; F[LAST] = now;
  let dt = dtr / 1000; if (dt > 0.1) dt = 0.1;
  // Dynamic resolution for 60 fps: every second (0.4 s behind the menu) scale the load by k
  if (dtr < 1e3 && (dynT += dtr) > 0 && (dynN++, dynT > (menu ? 400 : 1000))) {
    const a = dynT / dynN, g = dynGN ? dynG / dynGN : 0; let k = 1;
    // with GPU timing: keep it between 9.8 and 13.6 ms
    if (g) { if (g > 13.6 || g < 9.8) k = 11.7 / g; }
    // without: slow for two periods in a row means fewer pixels, and twice as long before trying to go back up
    else if (a > 17.6) { dynOk = 0; if (++dynBad > 1) { k = 15 / a; dynBad = 0; dynWait = min(dynWait * 2, 60); } }
    // at the display's rate there is no telling if there is room, so try a little more now and then
    else { dynBad = 0; if (a < 12.5) k = 15 / a; else if (++dynOk > dynWait) { k = 1.17; dynOk = 0; } }
    k = k < 0.5 ? 0.5 : k > 1.7 ? 1.7 : k; const top = min(PIXMAX, DW * DH), mid = max(top / 2, PIXMIN), was = pix + det;
    // too slow: pixels down to `mid` first, then draw distance, then the remaining pixels; faster goes back the same way
    if (k < 1 ? pix > mid || det <= DETMIN : pix < mid || det >= 1) {
      const end = k < 1 ? (det > DETMIN ? mid : PIXMIN) : det < 1 ? mid : top;
      pix *= k; if (k < 1 ? pix < end : pix > end) pix = end;
    } else { det *= sqrt(k); det = det < DETMIN ? DETMIN : det > 1 ? 1 : det; }
    if (was !== pix + det) keep('abyssal', [LV, pix < top ? pix | 0 : '', det]); // nothing kept at full resolution
    dynN = dynT = dynG = dynGN = 0; resize();
  }
  F[TIME] += dt;
  {
    // touch: holding the finger away from where it went down keeps turning, like a joystick
    if (tId >= 0) {
      const tr = 4 / (innerWidth < innerHeight ? innerWidth : innerHeight); let jx = (tx - tx0) * tr, jy = (ty - ty0) * tr;
      jx = jx > 1 ? 1 : jx < -1 ? -1 : jx; jy = jy > 1 ? 1 : jy < -1 ? -1 : jy;
      lkx += jx * 1.5 * dt; lky += jy * dt;
    }
    // mouse look through two cascaded low-pass stages
    const kq = 1 - exp(-dt * 30); lkx += mdx * 0.0022; lky += mdy * 0.0022; mdx = 0; mdy = 0;
    const ax = lkx * kq, ay = lky * kq; lkx -= ax; lky -= ay; l2x += ax; l2y += ay;
    const dyw = l2x * kq, dpt = l2y * kq; l2x -= dyw; l2y -= dpt;
    const yaw = F[YAW] + dyw; let pitch = F[PIT] - dpt; pitch = pitch < -1.55 ? -1.55 : pitch > 1.55 ? 1.55 : pitch;
    const sp = ks || tN > 1 ? 26 : 7, k = 1 - exp(-dt * 4.5), mf = tId >= 0 ? 0.7 : kf - kb, mr = kr - kl, mu = ku - kd, cp = cos(pitch), sy = sin(yaw), cw = cos(yaw);
    const vx = F[VX] + ((sy * cp * mf + cw * mr) * sp - F[VX]) * k, vy = F[VY] + ((sin(pitch) * mf + mu) * sp - F[VY]) * k, vz = F[VZ] + ((-cw * cp * mf + sy * mr) * sp - F[VZ]) * k;
    let x = F[CX] + vx * dt, y = F[CY] + vy * dt, z = F[CZ] + vz * dt;
    const rad = sqrt(x * x + z * z); if (rad > 150) { x *= 150 / rad; z *= 150 / rad; }
    y = y < -52 ? -52 : y > -1.2 ? -1.2 : y;
    F[YAW] = yaw; F[PIT] = pitch; F[VX] = vx; F[VY] = vy; F[VZ] = vz; F[MX] = x - F[CX]; F[MY] = y - F[CY]; F[MZ] = z - F[CZ];
    collide();
  }
  render();
  if (hud) {
    hN++; if (dtr > hMax) hMax = dtr; if (dtr < hMin) hMin = dtr; if (dtr > hPer * 1.5) { hLate++; hTot++; }
    F[HUDT] += dtr / 1000;
    if (F[HUDT] > 0.5) { info.textContent = `${(hN / F[HUDT]).toFixed(0)} fps  ·  worst frame ${hMax.toFixed(1)} ms  ·  late frames ${hLate} (total ${hTot})  ·  GPU ${F[GPU].toFixed(2)} ms  ·  ${W}x${H} (${W * 100 / DW | 0}%)`; F[HUDT] = 0; hPer = hMin; hN = 0; hMax = 0; hMin = 1e9; hLate = 0; }
  }
}

// ---------------------------------------------------------------- the animal tour
// N hops to the next kind of animal, and lap after lap to other individuals of each. The camera is put a little way off on
// the side with the most open water, and turned to face it.
const rockAt = (x, y, z) => {                       // distance to the terrain rock in metres (> 0 inside it), from the collision bricks
  const gx = floor((x - OX) / VS) - CO, gy = floor((y - OY) / VS), gz = floor((z - OZ) / VS) - CO;
  return gx < 0 || gz < 0 || gx >= CN * 4 || gz >= CN * 4 || gy < 4 || gy >= NY - 4 ? -1 : cv(gx, gy, gz) / 127;
};
let tourK = -1, tourLap = 0;
// is this point inside the part of the world the collision bricks cover? (the outermost 40 m or so are not: rockAt knows
// nothing there, so a camera could be put into the rock)
const inBricks = (x, y, z) => { const gx = floor((x - OX) / VS) - CO, gy = floor((y - OY) / VS), gz = floor((z - OZ) / VS) - CO; return gx >= 4 && gz >= 4 && gx < CN * 4 - 4 && gz < CN * 4 - 4 && gy >= 4 && gy < NY - 4; };
const visit = (k, idx) => {
  const a = k.data; let o = (idx % k.n) * 8; whereIs(k, a, o, F[TIME]);
  // one that sits out past the collision bricks is skipped for the next one that does not
  for (let j = 1; j < min(k.n, 60) && !inBricks(AT[0], AT[1], AT[2]); j++) { o = ((idx + j) % k.n) * 8; whereIs(k, a, o, F[TIME]); }
  let x = AT[0], y = AT[1], z = AT[2]; const sz = a[o + k.si], d = k.see * clamp(sz / k.size, 0.7, 2.2);
  // a direction the view should favour: off the surface for the ones that sit on one, in front of the eel's hole
  let bx = 0, by = 0, bz = 0;
  if (k.sits) { bx = a[o + 5]; by = a[o + 6]; bz = a[o + 7]; }
  else if (k.name === 'eel') { bx = cos(a[o + 7]) * cos(a[o + 3]); by = sin(a[o + 7]); bz = cos(a[o + 7]) * sin(a[o + 3]); x += bx * sz * 0.6; y += by * sz * 0.6; z += bz * sz * 0.6; }
  let best = [x + d, y + d * 0.3, z], top = -1e9;
  for (let j = 0; j < 12; j++) {
    const an = j / 12 * TAU + 0.4, el = k.sits ? 0.5 : 0.18;
    const bias = k.sits ? 0.9 : k.name === 'eel' ? 0 : 0.2; let dx = cos(an) * cos(el) + bx * bias, dy = sin(el) + by * bias, dz = sin(an) * cos(el) + bz * bias; const l = hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l;
    let sc = 0; for (let q = 1; q <= 6; q++) { const f = q / 6 * d; sc += min(-rockAt(x + dx * f, y + dy * f, z + dz * f), 0.6); }
    if (k.name === 'eel') sc += 1.2 - 2.4 * abs(dx * bx + dy * by + dz * bz - 0.45);   // a moray shows best from half in front (head-on it is an oval)
    if (y + dy * d > -1.5) sc -= 9;                 // not above the water
    if (sc > top) { top = sc; best = [x + dx * d, y + dy * d, z + dz * d]; }
  }
  lookAt(best[0], best[1], best[2], x, y + (k.sits ? a[o + 3] * 0.3 : 0), z);
};
const tour = () => { for (let j = 0; j < KINDS.length; j++) { if (++tourK >= KINDS.length) { tourK = 0; tourLap++; } if (KINDS[tourK].n) { visit(KINDS[tourK], tourLap); return; } } };

// ---------------------------------------------------------------- input
const key = (e, v) => {
  switch (e.code) {
    case 'KeyW': kf = v; break; case 'KeyS': kb = v; break; case 'KeyA': kl = v; break; case 'KeyD': kr = v; break;
    case 'KeyE': ku = v; break; case 'KeyQ': kd = v; break; case 'ShiftLeft': case 'ShiftRight': ks = v; break;
    default: if (v && !e.repeat) {
      if (e.code === 'KeyH') { hud = !hud; hTot = 0; hPer = 1e9; info.textContent = ''; }
      else if (e.code === 'KeyM') mute();
      else if (e.code === 'Escape') ui(true);
      else if (e.code >= 'Digit1' && e.code <= 'Digit6') lookAt(...POSES[e.code.charCodeAt(5) - 49]);
      else if (e.code === 'KeyN') tour();
      else if (e.code === 'KeyP') plantTour();
    }
  }
};
// behind the menu only the stats and mute keys work
addEventListener('keydown', (e) => { if (menu && e.code !== 'KeyH' && e.code !== 'KeyM') return; sound(); key(e, 1); });
addEventListener('keyup', (e) => key(e, 0));
const release = () => { kf = kb = kl = kr = ku = kd = ks = 0; tId = -1; tN = 0; };
const capture = () => { sound(); const p = canvas.requestPointerLock({ unadjustedMovement: true }); if (p && p.catch) p.catch(() => canvas.requestPointerLock()).catch(() => 0); };
canvas.addEventListener('click', capture);
addEventListener('mousemove', (e) => { if (document.pointerLockElement === canvas) { mdx += e.movementX; mdy += e.movementY; } });
addEventListener('blur', release);
const touch = (e) => {
  e.preventDefault(); sound(); tN = e.touches.length;
  let f = null, first = false; for (let i = 0; i < tN; i++) if (e.touches[i].identifier === tId) f = e.touches[i];
  if (!f) { tId = -1; if (tN) { f = e.touches[0]; tId = f.identifier; first = true; } }
  if (f) {
    // the touch axes turn with the page when it lies on its side
    const x = rot.matches ? f.clientY : f.clientX, y = rot.matches ? -f.clientX : f.clientY, s = 1100 / min(innerWidth, innerHeight);
    if (first) { tx0 = x; ty0 = y; } else { mdx += (x - tx) * s; mdy += (y - ty) * s; } // the view follows the finger at once
    tx = x; ty = y;
  }
};
for (const n of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) canvas.addEventListener(n, touch, { passive: false });

// ---------------------------------------------------------------- menu
// The scene keeps rendering (blurred by CSS) behind the menu. Esc, losing the mouse or the corner button open it.
let menu = true;
const bDive = $('d');
const ui = (m) => {
  if (dead) return;
  menu = m; body.className = m ? 'm' : document.pointerLockElement ? 'g p' : 'g';
  // focus the dive button so Enter works (delayed: it can't take focus while still hidden)
  if (m) { release(); setTimeout(() => menu && bDive.focus(), 100); } else document.activeElement.blur();
};
const go = () => {
  sound(); ui(false); bDive.textContent = 'Resume';
  // phones: go fullscreen and ask for landscape; where that is refused the CSS rotation still applies
  if (mob) document.documentElement.requestFullscreen?.()?.then(() => screen.orientation.lock('landscape')).catch(() => 0);
  if (!mob) capture();
};
bDive.onclick = go; $('o').onclick = () => ui(true);
// detail buttons: the current level is lit, the others reload the page with theirs
$('q').querySelectorAll('button').forEach((b, i) => { if (i === 2 - LV) b.className = 'on'; else b.onclick = () => { keep('abyssal', 2 - i); location.reload(); }; });
document.addEventListener('pointerlockchange', () => ui(!document.pointerLockElement));

// draw the first frame and wait for the GPU to finish it (pipelines get compiled on first use) before the reveal
lookAt(...POSES[0]);
// ?at=<name of a kind> starts the camera beside the first animal of that kind (the tour's first stop for it);
// &i=<number> picks another one of them
{
  const q = new URLSearchParams(location.search), k = kindOf(q.get('at') || '-');
  // &t=<seconds> starts the scene's clock there (the water and the animals are then at that moment of their motion)
  if (isFinite(parseFloat(q.get('t')))) F[TIME] = parseFloat(q.get('t'));
  const iAt = q.get('i') === 'wreck' && k && k.name === 'eel' && Wd.eelWreck[1] ? Wd.eelWreck[0] + (+q.get('j') || 0) % Wd.eelWreck[1] : +q.get('i') || 0;   // &i=wreck: the first moray in the wreck, &j=1.. the next ones
  if (k && k.n) visit(k, ((iAt % k.n) + k.n) % k.n);   // &i=-1 is the last one
  // ?look=x,y,z,tx,ty,tz puts the camera at x,y,z looking at tx,ty,tz (metres; y is 0 at the surface and negative below).
  // A height written with an f, such as 6f, is measured up from the sea floor at that spot instead.
  const lk = (q.get('look') || '').split(',');
  if (lk.length === 6) {
    const floorAt = (x, z) => { for (let y = -1; y > OY + 4; y -= 0.25) if (rockAt(x, y, z) > 0) return y; return -45; };   // from the collision bricks: good to a brick's quarter metre
    const v = lk.map(parseFloat), h = (i) => /f$/.test(lk[i]) ? v[i] + floorAt(v[i - 1], v[i + 1]) : v[i];
    if (v.every(isFinite)) lookAt(v[0], h(1), v[2], v[3], h(4), v[5]);
  }
}
// The plant tour. P hops to the next place worth looking at the plants added in this fork from: one of each where it grows
// by itself (seagrass meadow, bull kelp, sea lettuce, red feather seaweed) and, with ?plants in the address, the row of
// clumps in front of the first viewpoint and each clump of it. ?plants starts at the row, ?plants=1..8 at one of the others.
let plantK = -1;
const plantSpot = (k) => {
  const s = Wd.vegSpots[k]; if (!s) return false;           // target and eye, chosen by the world generator (vegSpots in world.js)
  lookAt(s[3], s[4], s[5], s[0], s[1], s[2]); plantK = k;
  return true;
};
const plantTour = () => { for (let j = 1; j <= 9; j++) if (plantSpot((plantK + j) % 9)) return; };
{ const m = /[?&]plants(?:=(\d))?\b/.exec(location.search); if (m) plantSpot(+m[1] || 0); }
await say('Letting the light in…', 1, 400);
render(); await Q.onSubmittedWorkDone();
setTimeout(keep, 15e3, 'abyssalLoad', ''); // the load counts as survived after 15 s of frames
ui(true);
requestAnimationFrame((t) => { F[LAST] = t; requestAnimationFrame(frame); });
