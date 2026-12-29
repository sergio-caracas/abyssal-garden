"""Render the WHOLE garden headless on software WebGPU (SwiftShader) and save frames, for looking at changes without a real GPU.

How it works (the page itself is untouched):
  - headless Chromium cannot create the WebGPU canvas swap chain on SwiftShader, so the canvas context is replaced by a stand-in
    that hands the page an offscreen texture; frames are read back from that texture;
  - requestAnimationFrame is taken over: frames are produced one at a time with a stepped clock (default 1/60 s per frame), each
    one waited for, so the page never queues work faster than the software GPU can do it and its "keep 60 fps" resolution
    control sees a steady 60 fps and stays at full resolution.

usage: scene.py <site root> <out dir> [shot ...] [--level=2] [--size=640x400] [--page=index.html] [--settle=3]
  shot = name[:query][@frames][+keys]   e.g.  squid:at=squid@4   p1@2+Digit1   walk:at=clam@30+KeyW
         query  = what follows "?" in the address (at=..., etc.)
         frames = frames to run before the picture is taken (after diving in)
         keys   = key codes held down while those frames run (KeyW swims forward, Digit1..6 are the viewpoints)
"""
import sys, time, base64, threading, http.server, functools
from playwright.sync_api import sync_playwright

ROOT, OUT = sys.argv[1], sys.argv[2]
shots = [a for a in sys.argv[3:] if not a.startswith('--')] or ['start']
opt = dict(a[2:].split('=', 1) for a in sys.argv[3:] if a.startswith('--'))
level = opt.get('level', '2'); W, H = map(int, opt.get('size', '640x400').split('x')); page_name = opt.get('page', 'index.html'); settle = int(opt.get('settle', '3'))

SHIM = r"""
(() => {
  const orig = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    if (type !== 'webgpu') return orig.call(this, type, ...rest);
    const canvas = this; let dev = null, tex = null, fmt = 'bgra8unorm';
    return { canvas, configure(o) { dev = o.device; fmt = o.format; tex = null; window.__gpu = { dev, fmt }; }, unconfigure() {},
      getCurrentTexture() {
        if (!tex || tex.width !== canvas.width || tex.height !== canvas.height) tex = dev.createTexture({ size: [canvas.width, canvas.height], format: fmt, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC | GPUTextureUsage.TEXTURE_BINDING });
        window.__gpu.tex = tex; window.__frames = (window.__frames || 0) + 1; return tex;
      } };
  };
  // frames on demand: callbacks wait in a queue until __step runs them with the stepped clock
  const q = []; let clock = 0;
  window.requestAnimationFrame = (cb) => { q.push(cb); return q.length; };
  window.__step = async (n = 1, dt = 1000 / 60) => {
    for (let i = 0; i < n; i++) {
      if (!clock) clock = performance.now();
      clock += dt; for (const cb of q.splice(0)) cb(clock);
      if (window.__gpu && window.__gpu.dev) await window.__gpu.dev.queue.onSubmittedWorkDone();
    }
    return window.__frames || 0;
  };
  window.__grab = async () => {                      // the last frame as a PNG data URL
    const { dev, tex, fmt } = window.__gpu, W = tex.width, H = tex.height, row = (W * 4 + 255) & ~255;
    const buf = dev.createBuffer({ size: row * H, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    const e = dev.createCommandEncoder(); e.copyTextureToBuffer({ texture: tex }, { buffer: buf, bytesPerRow: row }, [W, H]); dev.queue.submit([e.finish()]);
    await buf.mapAsync(GPUMapMode.READ);
    const px = new Uint8Array(buf.getMappedRange()), c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d'), img = g.createImageData(W, H), bgr = fmt.startsWith('bgra');
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const s = y * row + x * 4, d = (y * W + x) * 4; img.data[d] = px[s + (bgr ? 2 : 0)]; img.data[d + 1] = px[s + 1]; img.data[d + 2] = px[s + (bgr ? 0 : 2)]; img.data[d + 3] = 255; }
    buf.unmap(); buf.destroy(); g.putImageData(img, 0, 0); return c.toDataURL('image/png');
  };
})();
"""

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=ROOT)); threading.Thread(target=srv.serve_forever, daemon=True).start()
base = f'http://127.0.0.1:{srv.server_address[1]}/{page_name}'
FLAGS = ['--enable-unsafe-webgpu', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
         '--disable-gpu-watchdog', '--disable-gpu-process-crash-limit', '--disable-renderer-backgrounding', '--disable-background-timer-throttling']

def parse(shot):
    keys = []
    if '+' in shot: shot, k = shot.split('+', 1); keys = k.split('+')
    frames = settle
    if '@' in shot: shot, f = shot.rsplit('@', 1); frames = int(f)
    name, _, query = shot.partition(':')
    return name, query, frames, keys

with sync_playwright() as p:
    b = p.chromium.launch(args=FLAGS)
    ctx = b.new_context(viewport={'width': W, 'height': H}, device_scale_factor=1)
    ctx.add_init_script(f"try {{ localStorage.abyssal = '{level}'; }} catch {{}}")
    ctx.add_init_script(SHIM)
    last_query = None; pg = None
    for shot in shots:
        name, query, frames, keys = parse(shot)
        if query != last_query or pg is None:               # a new address means a new page (the world is built again: about a minute)
            if pg: pg.close()
            pg = ctx.new_page(); logs = []
            pg.on('console', lambda m: logs.append(m.type + ': ' + m.text[:300])); pg.on('pageerror', lambda e: logs.append('PAGEERROR ' + str(e)[:300]))
            t0 = time.time(); pg.goto(base + ('?' + query if query else ''))
            while True:
                cls = pg.evaluate('document.body.className')
                if cls in ('m', 'l e') or time.time() - t0 > 400: break
                pg.evaluate('window.__step(1)'); time.sleep(0.5)
            print('%s: loaded in %.0fs, state %r %s' % (query or '(start)', time.time() - t0, cls, pg.locator('#s').inner_text()[:80] if cls != 'm' else ''), flush=True)
            if cls != 'm':
                for l in logs[-6:]: print('   ', l)
                pg = None; last_query = None; continue
            pg.evaluate("document.getElementById('d').click()")      # dive in: keys work from here on
            last_query = query
        t1 = time.time()
        for k in keys: pg.keyboard.down(k)
        n = pg.evaluate(f'window.__step({frames})')
        for k in keys: pg.keyboard.up(k)
        data = pg.evaluate('window.__grab()'); open(f'{OUT}/{name}.png', 'wb').write(base64.b64decode(data.split(',')[1]))
        print('  %s.png  %d frames in %.1fs (%.1f s/frame), %d frames so far' % (name, frames, time.time() - t1, (time.time() - t1) / max(frames, 1), n), flush=True)
        bad = [l for l in logs if 'error' in l.lower()]
        if bad: print('   console:', bad[:3]); logs.clear()
    b.close()
