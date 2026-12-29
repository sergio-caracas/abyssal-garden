# Creature viewer

A small WebGPU page that draws one of the garden's animals on its own, with the real shaders and meshes from `source/src`,
so you can look at it up close or check a change without loading the whole world.

```bash
node build_viewer.mjs                 # writes creatures.html here
python -m http.server 8000            # WebGPU needs http(s) or file:// in a secure context; any static server will do
```

Then open `http://localhost:8000/creatures.html?who=squid` in Chrome or Edge. Parameters:

| | |
|---|---|
| `who` | `clown`, `puffer`, `eel`, `squid`, `moon`, `medusa`, `anemone`, `clam`, `snail` or `fish` (the original) |
| `seed` | another individual: colour, phase of its cycles |
| `t` | seconds into the animation (the pufferfish inflates around `t=0`...`4` of every 25 s cycle, depending on its seed) |
| `az`, `el`, `dist` | camera: angle around the animal in degrees, elevation, distance in metres |
| `dx`, `dy`, `dz` | nudge the point the camera looks at |
| `size` | canvas size, e.g. `size=1200x700` |

`shoot.py` drives it with Playwright for screenshots, also on a machine without a GPU (SwiftShader); `&auto` in a spec makes it
find the animal first. It is only a checking tool: nothing here is part of `index.html`.
