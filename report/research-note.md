# Research Note: Realistic Diamond Rendering in Three.js
**Prepared for:** Manvaar Technical Assignment  
**Author:** Rushikesh Khilari  
**Date:** June 2026  

---

## 1. Physical Properties of Diamonds

A diamond's visual character comes from three optical phenomena:

### 1.1 Brilliance — Total Internal Reflection (TIR)
Diamond has an exceptionally high **Index of Refraction (IOR) of 2.417**, among the highest of any transparent material. When light enters the gem and hits an interior face at a shallow angle, it undergoes Total Internal Reflection and bounces back out through the top — producing the white flash called "brilliance." The critical angle for diamond is ~24.4°, much steeper than glass (~41°), which is why a well-cut diamond returns nearly all incident light upward.

### 1.2 Fire — Chromatic Dispersion
Diamond's dispersion coefficient is **0.044** (the difference in IOR between violet and red light). As white light refracts, the wavelengths separate into a spectrum. This produces the coloured flashes called "fire." Dispersion is highly visible under point light sources (spotlights, candles) and less visible under diffuse lighting.

### 1.3 Scintillation
When the gem or light source moves, different facets alternate between reflecting and refracting. This flickering between dark and light is "scintillation." It depends entirely on the number of facets and their angles — the 57-facet round brilliant cut is optimised for this.

---

## 2. The Round Brilliant Cut

The standard brilliant cut (Tolkowsky, 1919) is engineered purely for optics:

| Measurement | Ideal Value |
|---|---|
| Table diameter | 53–58% of girdle |
| Crown angle | 34–35° |
| Pavilion depth | 43.1% of girdle |
| Pavilion angle | 40.75° |

The pavilion angle is critical — at 40.75° it keeps light above the critical angle, causing TIR. At shallower angles, light "leaks" out the bottom (a "fisheye" defect). At steeper angles, light exits the side (a "nail head" defect).

---

## 3. Existing Rendering Approaches

### 3.1 Three.js / WebGL
Three.js `MeshPhysicalMaterial` implements the **KHR_materials_transmission** and **KHR_materials_volume** glTF extensions. Key parameters:

- `transmission` — controls how much light passes through (1 = fully transmissive)
- `ior` — physically correct refraction bending
- `dispersion` — chromatic dispersion (added in r169, splits light into RGB channels at different IOR values: ior±dispersion/2)
- `thickness` + `attenuationColor` + `attenuationDistance` — Beer-Lambert volume absorption (simulates coloured gems)
- `envMapIntensity` — weights contribution of the HDR env map
- `reflectivity` — Fresnel reflectivity at normal incidence

**Limitation:** WebGL uses rasterisation, not ray tracing. Multi-bounce internal reflections are approximated via environment map lookups, not actual light path simulation.

### 3.2 Blender Cycles
Blender uses full path tracing. A diamond shader typically chains:
- `Glass BSDF` (IOR 2.417) with wavelength-dependent IOR for dispersion
- `Principled BSDF` for surface roughness
- Multiple light bounces (8–16) to simulate TIR correctly

Visual quality is superior but render times are seconds per frame — unusable for real-time.

### 3.3 Jewelry Visualisation Platforms (Sketchfab, VNTANA, Shopify AR)
Most use pre-baked cube maps or matcap textures to fake gem appearance. Fast but not physically accurate — the gem doesn't respond to environment changes.

### 3.4 Real-Time Ray Tracing (DXR / VK_KHR_ray_tracing)
Hardware ray tracing (RTX GPUs) can compute 1–2 bounces in real time. Three.js has an experimental `GPUPathTracer` (progressive, not real-time). For the browser target, this is a stretch goal.

---

## 4. Implementation Approach

### Recommended Strategy: Enhanced MeshPhysicalMaterial

Given the browser real-time constraint, `MeshPhysicalMaterial` with correct parameter tuning achieves the best quality/performance tradeoff:

1. **IOR = 2.417** — correct diamond value (vs. 1.5 for typical glass)
2. **Transmission = 1.0** — fully transmissive
3. **Dispersion = 0.20** — produces visible fire without performance cost
4. **DoubleSide rendering** — renders inside faces so the environment map gets sampled from both refraction entry and exit points
5. **PMREM environment** — high-quality pre-filtered radiance map gives convincing multi-directional reflections
6. **Bloom post-processing** — adds photographic lens glow to hotspots, matching real gem photography
7. **ACESFilmic tone mapping** — the industry standard, preserves highlights without clipping

### Key Insight: Environment Quality > Shader Complexity
A simple `MeshPhysicalMaterial` under a high-quality HDR environment will look substantially better than a complex custom shader under flat lighting. Manvaar's pipeline should prioritise sourcing high-quality HDR environments specific to jewelry shooting scenarios.

---

## 5. Performance Observations

| Approach | FPS (estimated) | Visual Quality |
|---|---|---|
| Basic MeshStandardMaterial | 60+ | Poor — looks like painted plastic |
| MeshPhysicalMaterial (defaults) | 55–60 | Moderate — glass-like but IOR wrong |
| Enhanced Diamond Material | 50–60 | Good — realistic brilliance and fire |
| Custom ShaderMaterial + bloom | 45–55 | Very good — tunable at shader level |
| GPU Path Tracer (progressive) | 5–15 | Excellent — true multi-bounce |

The enhanced material maintains 60 FPS on modern hardware. The main cost is the transmission render pass (one extra render of the scene).

---

## 6. Recommendations for Production

1. **Use `createDiamondMaterial()`** from the engine — never configure `MeshPhysicalMaterial` properties directly; the engine applies all interdependencies correctly.
2. **Source jewelry-specific HDRIs** — studio setups with multiple catch-light panels. Polyhaven.com and HDRI Haven have suitable options; commission custom ones for brand consistency.
3. **Implement the `.dmat` preset system** — allows non-technical staff (designers, merchandisers) to adjust gem appearance through a simple JSON file without touching code.
4. **Load GLB models from a skilled jewellery CAD tool** (Rhino + T-Splines, Matrix, 3Design) — the procedural geometry approximates a diamond for prototyping, but production should use CAD-accurate facet models.
5. **Consider progressive enhancement**: serve the standard material immediately, then upgrade to the enhanced diamond material once the HDR environment loads (perceived performance improvement).
6. **Avoid transparent sorting issues**: set `depthWrite: false` and ensure the diamond mesh renders after all opaque objects. Use Three.js's `renderOrder` property if artefacts appear.
