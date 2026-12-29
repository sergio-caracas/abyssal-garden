// ---- creature viewer main (appended after quality.js, math.js, shaders.js, creatures.js) ----
// ?who=clown|puffer|eel|squid|moon|medusa|anemone|clam|snail|crab|abalone  &q=2|1|0 (mesh quality)  &size=WxH  &t=seconds  &seed=  &dist=  &az=degrees  &el=degrees
// &c=a,b,c,d sets the four numbers of memory the page keeps for some kinds (`c` in struct CI; see updateKinds in main.js) and
// &ct=a,b,c,d makes them grow by that much a second: puffer&c=1 is an inflated pufferfish, puffer&seed=1.3 the spiny kind,
// crab&c=0,0,1,0 a crouching crab, crab&c=0,0,0,1&ct=0,20,0,0 a running one, crab&seed=1.3 an orange one.
// window.shot(t) renders one frame at time t and resolves when the GPU is done, so a screenshot can be taken.
const q = new URLSearchParams(location.search);
const who = q.get('who') || 'clown';
const [W, H] = (q.get('size') || '800x500').split('x').map(Number);
const canvas = document.getElementById('c'); canvas.width = W; canvas.height = H;
if (!navigator.gpu) throw new Error('no WebGPU');
const adapter = await navigator.gpu.requestAdapter(); if (!adapter) throw new Error('no adapter');
const device = await adapter.requestDevice();
device.addEventListener('uncapturederror', (e) => { console.error('GPU: ' + e.error.message); window.__gpuerr = (window.__gpuerr || '') + e.error.message + '\n'; });
// no WebGPU canvas: the picture is read back and drawn on a 2D canvas, which also works where presenting does not (software GPUs in headless browsers)
const ctx2d = canvas.getContext('2d'), FMT = 'rgba8unorm';
const tOut = device.createTexture({ size: [W, H], format: FMT, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC });
const ROW = (W * 4 + 255) & ~255, bRead = device.createBuffer({ size: ROW * H, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
const Q = device.queue, HDR = 'rgba16float', DEPTH = 'depth32float', TU = GPUTextureUsage, BU = GPUBufferUsage, SS = GPUShaderStage;
const mod = (code) => device.createShaderModule({ code });
const buf = (data, usage) => { const b = device.createBuffer({ size: (data.byteLength + 3) & ~3, usage: usage | BU.COPY_DST }); Q.writeBuffer(b, 0, data.buffer || data, data.byteOffset || 0, data.byteLength); return b; };
const tex = (w, h, format, usage, o = {}) => device.createTexture({ size: [w, h, o.d || 1], format, usage, dimension: o.d ? '3d' : '2d' });

// stand-ins for the scene's textures: everything lit, open water; smooth tiling noise for the detail texture and for the
// water pattern the caustics are made from, so painted skins and light ripples show roughly as they do in the garden
const sRep = device.createSampler({ addressModeU: 'repeat', addressModeV: 'repeat', magFilter: 'linear', minFilter: 'linear' });
const sClamp = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
const sCmp = device.createSampler({ compare: 'less-equal', magFilter: 'linear', minFilter: 'linear' });
const tShadow = tex(1, 1, DEPTH, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING);
const t1 = (format, bytes, d) => { const t = tex(1, 1, format, TU.TEXTURE_BINDING | TU.COPY_DST, d ? { d: 1 } : {}); Q.writeTexture({ texture: t }, new Uint8Array(bytes), { bytesPerRow: 256 }, [1, 1, 1]); return t; };
const noiseTex = (seed, oct) => {
  const N = 128, px = new Uint8Array(N * N * 4); rseed(seed);
  for (let c = 0; c < 4; c++) {
    const layers = []; for (let o = 0; o < oct; o++) { const n = 4 << o, g = new Float32Array(n * n); for (let i = 0; i < g.length; i++) g[i] = rnd(); layers.push([n, g]); }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let v = 0, amp = 0.5, tot = 0;
      for (const [n, g] of layers) { const fx = x / N * n, fy = y / N * n, ix = fx | 0, iy = fy | 0, u = fx - ix, w = fy - iy, su = u * u * (3 - 2 * u), sw = w * w * (3 - 2 * w), at = (i, j) => g[(i % n) + n * (j % n)];
        v += amp * mix(mix(at(ix, iy), at(ix + 1, iy), su), mix(at(ix, iy + 1), at(ix + 1, iy + 1), su), sw); tot += amp; amp *= 0.5; }
      px[(y * N + x) * 4 + c] = clamp(v / tot, 0, 1) * 255;
    }
  }
  const t = tex(N, N, 'rgba8unorm', TU.TEXTURE_BINDING | TU.COPY_DST); Q.writeTexture({ texture: t }, px, { bytesPerRow: N * 4 }, [N, N, 1]); return t;
};
const tWater = noiseTex(1, 3), tDetail = noiseTex(2, 5), tVol = t1('rg8unorm', [255, 255], true), tMap = t1('rgba8unorm', [0, 0, 0, 128]);
{ const e = device.createCommandEncoder(); e.beginRenderPass({ colorAttachments: [], depthStencilAttachment: { view: tShadow.createView(), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' } }).end(); Q.submit([e.finish()]); }

const UB = new Float32Array(60), ubo = device.createBuffer({ size: 240, usage: BU.UNIFORM | BU.COPY_DST });
const VF = SS.VERTEX | SS.FRAGMENT;
const bgl0 = device.createBindGroupLayout({ entries: [
  { binding: 0, visibility: VF, buffer: {} },
  { binding: 1, visibility: VF, sampler: {} }, { binding: 2, visibility: VF, sampler: {} }, { binding: 3, visibility: VF, sampler: { type: 'comparison' } },
  { binding: 4, visibility: VF, texture: { sampleType: 'depth' } },
  { binding: 5, visibility: VF, texture: {} }, { binding: 6, visibility: VF, texture: {} },
  { binding: 7, visibility: VF, texture: { viewDimension: '3d' } }, { binding: 8, visibility: VF, texture: {} }] });
const bg0 = device.createBindGroup({ layout: bgl0, entries: [
  { binding: 0, resource: { buffer: ubo } }, { binding: 1, resource: sRep }, { binding: 2, resource: sClamp }, { binding: 3, resource: sCmp },
  { binding: 4, resource: tShadow.createView() }, { binding: 5, resource: tWater.createView() }, { binding: 6, resource: tDetail.createView() },
  { binding: 7, resource: tVol.createView() }, { binding: 8, resource: tMap.createView() }] });
const pl0 = device.createPipelineLayout({ bindGroupLayouts: [bgl0] });

const A = (loc, off, format) => ({ shaderLocation: loc, offset: off, format });
const vbCre = { arrayStride: 20, attributes: [A(0, 0, 'float32x3'), A(1, 12, 'snorm8x4'), A(4, 16, 'unorm8x4')] };
const ibCre = { arrayStride: 48, stepMode: 'instance', attributes: [A(2, 0, 'float32x4'), A(3, 16, 'float32x4'), A(5, 32, 'float32x4')] };   // a, b and c, as in main.js
const PRE = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } };
const mCre = mod(W_CRE);
{ const info = await mCre.getCompilationInfo(); for (const m of info.messages) if (m.type === 'error') console.error('WGSL ' + m.lineNum + ':' + m.linePos + ' ' + m.message); }
const crePipe = (name, o = {}) => device.createRenderPipeline({ layout: pl0,
  vertex: { module: mCre, entryPoint: 'vs' + name, buffers: [vbCre, ibCre] },
  fragment: { module: mCre, entryPoint: 'fs' + name, targets: [{ format: HDR, blend: o.blend }] },
  primitive: { topology: 'triangle-list', cullMode: o.cull || 'none' },
  depthStencil: { format: DEPTH, depthWriteEnabled: !o.blend, depthCompare: 'greater' } });

// the animal on show, with the 8 numbers makeWorld would give it (see creatures.js). The swimmers get a loop of 2 cm, so they
// turn on the spot like on a turntable while everything else about them moves.
const Y = -30, seed = q.get('seed') !== null ? +q.get('seed') : 0.3;
const SHOW = {
  anemone: { m: (q) => meshAnemone(q), sh: 'Anem', inst: [0, Y, 0, 1, seed, 0, 1, 0], at: [0, Y + 0.6, 0], dist: 3.2 },
  clam: { m: (q) => meshClam(q), sh: 'Clam', inst: [0, Y, 0, 1, seed, 0, 1, 0], at: [0, Y + 0.25, 0], dist: 3.6 },
  snail: { m: (q) => meshSnail(q), sh: 'Snail', inst: [0, Y, 0, 1, seed, 0, 1, 0], at: [0, Y + 0.3, 0], dist: 2.4 },
  brain: { m: (q) => meshBrain(q), sh: 'Brain', inst: [0, Y, 0, 1, seed, 0, 1, 0], at: [0, Y + 0.25, 0], dist: 3.2 },
  fan: { m: (q) => meshFan(q), sh: 'Fan', inst: [0, Y, 0, 1, seed, 0, 1, 0], at: [0, Y + 0.5, 0], dist: 3.0 },
  cushion: { m: (q) => meshCushion(q), sh: 'Cushion', inst: [0, Y, 0, 1, seed, 0, 1, 0], at: [0, Y + 0.15, 0], dist: 2.6 },
  clown: { m: (q) => meshClown(q), sh: 'Clown', inst: [0, Y, 0, 0.02, seed, 0.6, 1, 0], at: [0, Y, 0], dist: 2.4 },
  puffer: { m: (q) => meshPuffer(q), sh: 'Puffer', inst: [0, Y, 0, 0.02, seed, 0.2, 1, 0], at: [0, Y, 0], dist: 2.4 },
  eel: { m: (q) => meshEel(q), sh: 'Eel', inst: [0, Y, 0, 0, seed, 1, 0, +q.get('pitch') || 0], at: [0.6, Y, 0], dist: 3.2 },   // &pitch=0.6: the hole points up by that many radians
  squid: { m: (q) => meshSquid(q), sh: 'Squid', inst: [0, Y, 0, 0.02, seed, 0.2, 1, 0], at: [0, Y, 0], dist: 2.8 },
  moon: { m: (q) => meshMoon(q), sh: 'Moon', glass: 1, inst: [0, Y, 0, 0.02, seed, 0.05, 1, 0], at: [0, Y - 0.1, 0], dist: 3.6 },
  medusa: { m: (q) => meshMedusa(q), sh: 'Medusa', glass: 1, inst: [0, Y, 0, 0.02, seed, 0.05, 1, 0], at: [0, Y - 0.9, 0], dist: 6.5 },
  shark: { m: (q) => meshShark(q), sh: 'Shark', inst: [0, Y, 0, 0.02, seed, 0.2, 1, 0], at: [0, Y, 0], dist: 2 },
  hammer: { m: (q) => meshHammer(q), sh: 'Hammer', inst: [0, Y, 0, 0.02, seed, 0.2, 1, 0], at: [0, Y, 0], dist: 2 },
  barracuda: { m: (q) => meshCuda(q), sh: 'Cuda', inst: [0, Y, 0, 0, seed, 0.5, 1, 0], at: [0, Y, 0], dist: 1.8 },             // hanging still
  cudadash: { m: (q) => meshCuda(q), sh: 'Cuda', inst: [0, Y, 0, 0, seed, 240.5, 1, 0], at: [0, Y, 0], dist: 1.8 },            // as in a dash at 12 m/s
  cudastare: { m: (q) => meshCuda(q), sh: 'Cuda', inst: [0, Y, 0, 0, seed, 0.85, 1, 0], at: [0, Y, 0], dist: 1.8 },            // hanging, the head turned aside


  crab: { m: (q) => meshCrab(q), sh: 'Crab', inst: [0, Y, 0, 1, seed, 0, 1, 0], at: [0, Y + 0.15, 0], dist: 3 },
  abalone: { m: (q) => meshAbalone(q), sh: 'Abalone', inst: [0, Y, 0, 1, seed, 0, 1, 0], at: [0, Y + 0.1, 0], dist: 2.6 },
};
const S = SHOW[who]; if (!S) throw new Error('unknown animal ' + who);
// &k=3 shows the animal three times as large from three times as far (some of them react when the camera is within a metre)
const big = +q.get('k') || 1; if (S.inst[5] === 0 && S.inst[6] === 1) S.inst[3] *= big; else if (who === 'eel') S.inst[5] *= big; else S.inst[6] *= big;
S.dist = (+q.get('dist') || S.dist) * big; S.at = [S.at[0] * big, Y + (S.at[1] - Y) * big, S.at[2] * big];
const built = S.m(q.get('q') !== null ? +q.get('q') : 2).build();
const vb = buf(new Uint8Array(built.vb), BU.VERTEX), ib = buf(built.ib, BU.INDEX), inst = buf(new Float32Array([...S.inst, 0, 0, 0, 0]), BU.VERTEX);
const four = (name) => { const v = (q.get(name) || '').split(',').map(Number); return [0, 1, 2, 3].map((i) => v[i] || 0); }, C0 = four('c'), CT = four('ct');
const pipes = S.glass ? [crePipe(S.sh, { blend: PRE, cull: 'front' }), crePipe(S.sh, { blend: PRE, cull: 'back' })] : [crePipe(S.sh)];

const tHDR = tex(W, H, HDR, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING), tDepth = tex(W, H, DEPTH, TU.RENDER_ATTACHMENT);
const mPost = mod(W_FS + /*wgsl*/`
@group(0) @binding(0) var t: texture_2d<f32>; @group(0) @binding(1) var s: sampler;
@fragment fn fs(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  var c = textureSampleLevel(t, s, fc.xy / vec2f(${W}., ${H}.), 0.).rgb * .62;
  c = c / (1. + c);
  return vec4f(pow(c, vec3f(1. / 2.2)), 1.);
}`);
const pPost = device.createRenderPipeline({ layout: 'auto', vertex: { module: mPost, entryPoint: 'vs' }, fragment: { module: mPost, entryPoint: 'fs', targets: [{ format: FMT }] } });
const bgPost = device.createBindGroup({ layout: pPost.getBindGroupLayout(0), entries: [{ binding: 0, resource: tHDR.createView() }, { binding: 1, resource: sClamp }] });

const SUN = (() => { const v = [0.27, 1, -0.24], l = Math.hypot(...v); return v.map((c) => c / l); })();
const TANH = 0.6, NEAR = 0.1;
function camera(cam, target, t) {
  const dx = target[0] - cam[0], dy = target[1] - cam[1], dz = target[2] - cam[2], dl = Math.hypot(dx, dy, dz);
  const yaw = Math.atan2(dx, -dz), pitch = Math.asin(dy / dl);
  const [cx, cy, cz] = cam, cp = Math.cos(pitch), fy = Math.sin(pitch), rx = Math.cos(yaw), rz = Math.sin(yaw), fx = cp * rz, fz = -cp * rx;
  const ux = -rz * fy, uy = rz * fx - rx * fz, uz = rx * fy;
  const asp = W / H, sx = 1 / (TANH * asp), sy = 1 / TANH, m = UB;
  m[0] = rx * sx; m[4] = 0; m[8] = rz * sx; m[12] = -(rx * cx + rz * cz) * sx;
  m[1] = ux * sy; m[5] = uy * sy; m[9] = uz * sy; m[13] = -(ux * cx + uy * cy + uz * cz) * sy;
  m[2] = 0; m[6] = 0; m[10] = 0; m[14] = NEAR;
  m[3] = fx; m[7] = fy; m[11] = fz; m[15] = -(fx * cx + fy * cy + fz * cz);
  for (let i = 0; i < 16; i++) m[16 + i] = (i % 5 === 0) ? 1 : 0;   // shadow matrix: identity (the 1x1 shadow map is all lit anyway)
  m[32] = cx; m[33] = cy; m[34] = cz; m[35] = t;
  m[36] = rx; m[37] = 0; m[38] = rz; m[39] = TANH * asp;
  m[40] = ux; m[41] = uy; m[42] = uz; m[43] = TANH;
  m[44] = fx; m[45] = fy; m[46] = fz; m[47] = NEAR;
  m[48] = SUN[0]; m[49] = SUN[1]; m[50] = SUN[2]; m[51] = 0;
  m[52] = W; m[53] = H; m[54] = 1 / W; m[55] = 1 / H;
  m[56] = 0.62; m[57] = 0.54; m[58] = 1;
  Q.writeBuffer(ubo, 0, UB);
}
const V = { az: +q.get('az') || 20, el: +q.get('el') || 12, dist: S.dist, dx: +q.get('dx') || 0, dy: +q.get('dy') || 0, dz: +q.get('dz') || 0 };
window.setView = (o) => { for (const k in o) if (o[k] !== undefined && o[k] !== null) V[k] = o[k]; };   // framing from outside: the driver looks for the creature
function view(t) {
  const az = V.az * Math.PI / 180, el = V.el * Math.PI / 180, d = V.dist || S.dist;
  // the camera circles the target: az 0 looks from +x, az 90 from +z
  const at = [S.at[0] + V.dx, S.at[1] + V.dy, S.at[2] + V.dz];
  const cam = [at[0] + d * Math.cos(el) * Math.cos(az), at[1] + d * Math.sin(el), at[2] + d * Math.cos(el) * Math.sin(az)];
  camera(cam, at, t);
}
window.shot = async (t) => {
  view(t); Q.writeBuffer(inst, 32, new Float32Array(C0.map((v, i) => v + CT[i] * t)));
  const e = device.createCommandEncoder();
  let r = e.beginRenderPass({ colorAttachments: [{ view: tHDR.createView(), clearValue: { r: 0.012, g: 0.07, b: 0.13, a: 1 }, loadOp: 'clear', storeOp: 'store' }],
    depthStencilAttachment: { view: tDepth.createView(), depthClearValue: 0, depthLoadOp: 'clear', depthStoreOp: 'store' } });
  r.setBindGroup(0, bg0); r.setVertexBuffer(0, vb); r.setVertexBuffer(1, inst); r.setIndexBuffer(ib, 'uint32');
  for (const p of pipes) { r.setPipeline(p); r.drawIndexed(built.ib.length, 1, 0, 0, 0); }
  r.end();
  r = e.beginRenderPass({ colorAttachments: [{ view: tOut.createView(), loadOp: 'clear', storeOp: 'store' }] });
  r.setPipeline(pPost); r.setBindGroup(0, bgPost); r.draw(3); r.end();
  e.copyTextureToBuffer({ texture: tOut }, { buffer: bRead, bytesPerRow: ROW }, [W, H]);
  Q.submit([e.finish()]);
  await bRead.mapAsync(GPUMapMode.READ);
  const px = new Uint8Array(bRead.getMappedRange()), img = ctx2d.createImageData(W, H);
  for (let y = 0; y < H; y++) img.data.set(px.subarray(y * ROW, y * ROW + W * 4), y * W * 4);
  bRead.unmap(); ctx2d.putImageData(img, 0, 0);
  return true;
};
await window.shot(+q.get('t') || 0);
document.getElementById('msg').textContent = who + ' ready, ' + built.nv + ' verts';
window.__ready = true;
