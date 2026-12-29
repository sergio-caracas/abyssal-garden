# Scene shots

Renders the **whole garden** to PNG pictures on a machine with no graphics card, so a change can be looked at in the real
scene (light, fog, caustics, everything) from a script. It runs `index.html` in headless Chromium on the software WebGPU
(SwiftShader). It is slow, about 50 s to build the world and 3 to 6 s a frame at 640 x 400 on Low detail, and roughly ten
times slower on High, but what it shows is the real page, untouched.

```bash
pip install playwright && playwright install chromium     # once
cd source && npm run build                                # writes ../index.html
python tools/scene-shots/scene.py .. out "start@3" "par:parade@3" "eel:at=eel&i=2@3" "walk:at=clam@30+KeyW"
```

A shot is `name[:query][@frames][+keys]`:

| part | meaning |
|---|---|
| `name` | the picture is written to `<out dir>/<name>.png` |
| `query` | what follows `?` in the address: `at=squid`, `parade`, `at=eel&i=2`, or `look=5,12f,3,5,0f,3.01` to aim the camera anywhere (here: 12 m above the floor, looking down), with `&t=8` to choose the moment ... |
| `frames` | frames to run after diving in before the picture is taken (default 3) |
| `keys` | key codes held down while those frames run: `KeyW` swims forward, `Digit1`..`Digit6` are the viewpoints, `KeyN` the animal tour |

Options: `--level=2` detail (2 Low, 1 Medium, 0 High), `--size=640x400`, `--settle=3`, `--page=index.html`.

How it works: headless Chromium cannot create the WebGPU canvas swap chain on the software renderer, so the script replaces
the canvas context with a stand-in that hands the page an offscreen texture, and reads the frames back from that. It also
takes over `requestAnimationFrame`, so frames are made one at a time with a stepped clock: the page never queues work faster
than the software renderer can do it, and its keep-60-fps resolution control sees a steady 60 fps. Run one instance at a
time. Frame rate on a real graphics card cannot be measured this way: for that, press `H` in the garden, or use the
benchmark in `npm run build:dev`.
