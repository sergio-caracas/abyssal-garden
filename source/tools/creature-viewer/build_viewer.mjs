// Builds creatures.html: a stand-alone WebGPU page that draws ONE of the animals with the garden's real W_ANIM shaders and mesh
// builders, with 1x1 stand-ins for the scene's textures (everything lit, open water). For looking at an animal up close, and for
// checking it on a machine whose only WebGPU is a software one (the full scene's terrain compute is too much for those).
//   node build_viewer.mjs            -> creatures.html in this folder
//   node build_viewer.mjs <source dir> <out.html>
// Then open creatures.html?who=squid (clown | puffer | eel | squid | moon | medusa | anemone | clam | snail) in Chrome or Edge, served over http
// (python -m http.server), and add &az=20&el=12&dist=2.4&t=3 to move the camera / pick the moment. shoot.py takes screenshots.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
const here = path.dirname(new URL(import.meta.url).pathname);
const src = process.argv[2] || path.join(here, '..', '..'), out = process.argv[3] || path.join(here, 'creatures.html');
const code = ['quality.js', 'math.js', 'shaders.js', 'creatures.js'].map((f) => readFileSync(path.join(src, 'src', f), 'utf8')).join('\n');
const main = readFileSync(new URL('./viewer_main.js', import.meta.url), 'utf8');
const html = `<!doctype html><html><head><meta charset=utf-8><title>creature viewer</title>
<style>html,body{margin:0;background:#06131c;color:#cde;font:14px system-ui}canvas{display:block}#msg{position:absolute;left:8px;top:8px;white-space:pre}</style></head>
<body><canvas id=c></canvas><pre id=msg></pre><script>(async()=>{${code}\n${main}\n})().catch(e=>{console.error(e);document.getElementById('msg').textContent='Failed: '+e.message;window.__failed=String(e.message)});</script></body></html>`;
writeFileSync(out, html);
console.log('wrote', out, (html.length / 1024).toFixed(1), 'kB');
