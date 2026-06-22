# Manvaar Diamond Material System

A realistic diamond rendering engine for Three.js, developed as part of the Manvaar technical assignment.

## Quick Start

```bash
npm install
npm run dev
```

Open `http://localhost:5173` — the viewer loads with a procedural brilliant-cut diamond in a studio environment.

## Project Structure

```
diamond-material-demo/
├── public/
│   ├── models/           ← Place diamond.glb here (auto-detected on startup)
│   ├── environments/     ← Place studio.hdr / jewelry.hdr / outdoor.hdr / dark.hdr here
│   └── materials/        ← .dmat preset files
│       ├── colorless.dmat
│       ├── fancy-yellow.dmat
│       ├── blue.dmat
│       └── pink.dmat
├── src/
│   ├── createDiamondMaterial.js   ← Material engine (Phase 3)
│   ├── dmatParser.js              ← Preset parser (Phase 4)
│   ├── environmentLoader.js       ← HDR/EXR loader (Phase 2)
│   ├── diamondGeometry.js         ← Procedural brilliant-cut geometry
│   └── main.js                    ← Scene setup & UI wiring
├── screenshots/          ← Put captured screenshots here
├── report/
│   └── research-note.md  ← Phase 1 research deliverable
└── README.md
```

## Adding Your Own Assets

### GLB Diamond Model
Place your CAD-accurate diamond GLB at `public/models/diamond.glb`. The system detects and loads it automatically, falling back to the procedural geometry if not found.

### HDR / EXR Environments
Place environment files in `public/environments/`:
- `studio.hdr` — studio lighting
- `jewelry.hdr` — jewelry store lighting  
- `outdoor.hdr` — daylight
- `dark.hdr` — dark room (maximises fire visibility)

Free HDRIs: [Polyhaven](https://polyhaven.com/hdris) — download at 2K resolution.

### Custom Presets
Create a `.dmat` file in `public/materials/`:

```json
{
  "name": "My Custom Diamond",
  "version": "1.0",
  "color": "#ffffff",
  "ior": 2.417,
  "dispersion": 0.20,
  "reflectivity": 1.00,
  "envMapIntensity": 2.50,
  "thickness": 1.50,
  "absorptionFactor": 0.00,
  "attenuationColor": "#ffffff",
  "roughness": 0.00
}
```

## API Reference

### `createDiamondMaterial(params)`
Creates a `THREE.MeshPhysicalMaterial` configured for diamond rendering.

```js
import { createDiamondMaterial } from './src/createDiamondMaterial.js';

const material = createDiamondMaterial({
  color:            '#ffffff',   // base tint
  ior:              2.417,       // index of refraction (diamond = 2.417)
  dispersion:       0.20,        // chromatic dispersion / "fire"
  reflectivity:     1.00,        // surface reflectivity
  envMapIntensity:  2.50,        // HDR environment contribution
  thickness:        1.50,        // volume depth for Beer-Lambert absorption
  absorptionFactor: 0.00,        // absorption per unit (0 = none, 1 = medium)
  attenuationColor: '#ffffff',   // colour of absorbed light (for coloured gems)
  roughness:        0.00,        // surface polish (0 = perfect)
});
```

### `updateDiamondMaterial(material, params)`
Apply partial updates at runtime without recreating the material.

```js
import { updateDiamondMaterial } from './src/createDiamondMaterial.js';

updateDiamondMaterial(material, { ior: 2.5, dispersion: 0.3 });
```

### `loadDmat(url)` / `parseDmat(jsonText)`
Load or parse a `.dmat` preset file.

```js
import { loadDmat } from './src/dmatParser.js';

const { name, params } = await loadDmat('/materials/colorless.dmat');
const material = createDiamondMaterial(params);
```

### `loadEnvironment(urlOrKey, renderer)`
Load an HDR/EXR environment or generate a procedural one.

```js
import { loadEnvironment, applyEnvironment } from './src/environmentLoader.js';

// Procedural: 'studio' | 'jewelry' | 'outdoor' | 'dark'
const env = await loadEnvironment('studio', renderer);

// Or from file:
const env = await loadEnvironment('/environments/jewelry.hdr', renderer);

applyEnvironment(scene, env);
```

## UI Features

- **Preset tabs** — switch between Colorless, Fancy Yellow, Blue, Pink
- **Live sliders** — tweak IOR, dispersion, reflectivity, thickness, env intensity, roughness in real-time
- **Environment selector** — Studio / Jewelry / Outdoor / Dark Room
- **Compare mode** — side-by-side: Default GLB → Standard PBR → Diamond Engine
- **FPS / draw call / triangle counter** — bottom-left stats bar

## Production Integration Notes

See `report/research-note.md` Section 6 for full recommendations. Summary:

1. Always use `createDiamondMaterial()` — never configure `MeshPhysicalMaterial` manually
2. Use PMREM-processed HDR environments — raw env maps won't produce correct results
3. Set `renderer.toneMapping = THREE.ACESFilmicToneMapping` and `outputColorSpace = THREE.SRGBColorSpace`
4. Render diamond after opaque objects (`mesh.renderOrder = 1`)
5. Source jewelry-specific HDRIs for production (studio lights + catch lights)

## Build

```bash
npm run build    # production build → dist/
npm run preview  # preview production build locally
```
