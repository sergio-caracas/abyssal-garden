"""Screenshots of the creature viewer with headless Chromium (Playwright), on a real GPU or on SwiftShader's software WebGPU.
    pip install playwright pillow && python -m playwright install chromium
    node build_viewer.mjs
    python shoot.py out squid:0,0.9 "puffer:0,17&auto&az=5&el=10&dist=1.6"
who[:t1,t2,...][&auto][&az=..&el=..&dist=..]   t = seconds into the animation; auto = find the animal first (two wide shots) and frame it."""
import sys, threading, http.server, functools, os
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=HERE)); threading.Thread(target=srv.serve_forever, daemon=True).start()
base = f'http://127.0.0.1:{srv.server_address[1]}/creatures.html'
with sync_playwright() as p:
    b = p.chromium.launch(args=['--enable-unsafe-webgpu', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    for spec in sys.argv[2:]:
        who, _, rest = spec.partition(':'); times, _, extra = rest.partition('&'); times = [float(x) for x in times.split(',') if x] or [0.0]
        if '&' in who: who, extra = who.split('&', 1)
        pg = b.new_page(viewport={'width': 800, 'height': 500}); logs = []
        pg.on('console', lambda m: logs.append(m.type + ': ' + m.text)); pg.on('pageerror', lambda e: logs.append('PAGEERROR ' + str(e)))
        pg.goto(f'{base}?who={who}&{extra}')
        try: pg.wait_for_function('window.__ready || window.__failed', timeout=240000)
        except Exception as e: print(who, 'TIMEOUT', logs[-3:]); pg.close(); continue
        if pg.evaluate('window.__failed'): print(who, 'FAILED at step', pg.evaluate('window.__step'), pg.evaluate('window.__failed'), logs[-4:]); pg.close(); continue
        pg.evaluate("document.getElementById('msg').style.display='none'")
        opts = dict(x.split('=') for x in extra.split('&') if '=' in x)
        if 'auto' in extra:   # find the creature: two wide shots (from +z and from +x), blob centroid -> world offsets, then frame it
            import io
            from PIL import Image
            D = 14.0; W_, H_ = 800, 500; off = {}
            for az, axis in ((90, 'dx'), (0, 'dz')):
                pg.evaluate(f'window.setView({{az: {az}, el: 0, dist: {D}, dx: 0, dy: 0, dz: 0}})'); pg.evaluate(f'window.shot({times[0]})'); pg.wait_for_timeout(50)
                im = Image.open(io.BytesIO(pg.locator('#c').screenshot())).convert('RGB'); bg = im.getpixel((5, H_ - 5)); px = im.load()
                xs = ys = n = 0
                for y in range(0, H_, 2):
                    for x in range(0, W_, 2):
                        c = px[x, y]
                        if abs(c[0] - bg[0]) + abs(c[1] - bg[1]) + abs(c[2] - bg[2]) > 40: xs += x; ys += y; n += 1
                if not n: print('  auto-frame: nothing seen from az', az); continue
                cx, cy = xs / n, ys / n
                wx = (cx - W_ / 2) / (W_ / 2) * 0.6 * D * (W_ / H_); wy = -(cy - H_ / 2) / (H_ / 2) * 0.6 * D
                off[axis] = wx if az == 90 else -wx; off['dy'] = wy
            print('  auto-frame offsets', {k: round(v, 2) for k, v in off.items()})
            pg.evaluate(f'window.setView({{az: {float(opts.get("az", 20))}, el: {float(opts.get("el", 12))}, dist: {float(opts.get("dist", 0)) or "null"}, dx: {off.get("dx", 0)}, dy: {off.get("dy", 0)}, dz: {off.get("dz", 0)}}})')
        for t in times:
            pg.evaluate(f'window.shot({t})'); pg.wait_for_timeout(50)
            f = f'{OUT}/{who}-{t:g}.png'; pg.locator('#c').screenshot(path=f); print('wrote', f)
        err = pg.evaluate('window.__gpuerr || ""')
        if err: print('  GPU errors:', err[:400])
        bad = [l for l in logs if 'error' in l.lower()]
        if bad: print('  console:', bad[:3])
        pg.close()
    b.close()
