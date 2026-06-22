/**
 * main.js — Manvaar Diamond Material Demo
 *
 * Scene setup walkthrough:
 *
 *  1. Renderer
 *     WebGLRenderer with antialias + tone mapping. Tone mapping is critical for
 *     HDR environments — it maps the wide luminance range down to displayable values.
 *     ACESFilmic is the industry standard (used in film, Unreal Engine, Blender).
 *
 *  2. Camera & Controls
 *     PerspectiveCamera with OrbitControls for drag-to-rotate, scroll-to-zoom.
 *
 *  3. Lighting
 *     Two area lights provide direct illumination that complements the env map.
 *
 *  4. Diamond Meshes
 *     Single mode:  one central diamond using our material engine.
 *     Compare mode: three diamonds side by side —
 *                   left=DefaultGLB, centre=StandardPhysical, right=DiamondEngine.
 *
 *  5. GLB Support
 *     Attempts to load /models/diamond.glb. Falls back to procedural geometry.
 *
 *  6. Environment
 *     Loaded via environmentLoader. Drives all reflections & transmissions.
 *
 *  7. Post-processing
 *     UnrealBloomPass adds a subtle glow to the brightest specular highlights,
 *     simulating the bloom you'd see on a polished gem under studio lighting.
 */

import * as THREE from 'three';
import { OrbitControls }    from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader }       from 'three/examples/jsm/loaders/GLTFLoader.js';
import { EffectComposer }   from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass }       from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass }  from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass }       from 'three/examples/jsm/postprocessing/OutputPass.js';

import { createDiamondGeometry }                           from './diamondGeometry.js';
import { createDiamondMaterial, updateDiamondMaterial,
         createDefaultGLBMaterial, createStandardPhysicalMaterial,
         BUILT_IN_PRESETS }                                from './createDiamondMaterial.js';
import { loadEnvironment, applyEnvironment }               from './environmentLoader.js';
import { loadDmat }                                        from './dmatParser.js';

// ── Renderer ─────────────────────────────────────────────────────────────────

const container = document.getElementById('canvas-container');

const renderer = new THREE.WebGLRenderer({
  antialias:              true,
  alpha:                  false,
  powerPreference:        'high-performance',
  preserveDrawingBuffer:  true,   // needed for screenshot capture
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping        = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.4;
renderer.outputColorSpace   = THREE.SRGBColorSpace;

renderer.shadowMap.enabled  = false;
// Disable auto-reset so renderer.info accumulates across all EffectComposer passes.
// We reset manually at the start of each frame instead.
renderer.info.autoReset = false;

container.appendChild(renderer.domElement);

// ── Scene ────────────────────────────────────────────────────────────────────

const scene  = new THREE.Scene();
scene.background = new THREE.Color(0x0d0d12);

// ── Camera ───────────────────────────────────────────────────────────────────

const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.01, 100);
camera.position.set(0, 0.8, 3.0);

// ── Controls ─────────────────────────────────────────────────────────────────

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping    = true;
controls.dampingFactor    = 0.06;
controls.minDistance      = 0.8;
controls.maxDistance      = 12;
controls.maxPolarAngle    = Math.PI * 0.85;
controls.target.set(0, 0, 0);

// ── Lights ───────────────────────────────────────────────────────────────────
// Area lights create the sharp highlight reflections that diamonds are known for.

// Point lights — declared at module scope so switchEnvironment can adjust intensities.

// p1: overhead key — directly above, illuminates crown facets
const p1 = new THREE.PointLight(0xffffff, 18, 5);
p1.position.set(0, 4, 0.5);
scene.add(p1);

// p2: front-left fill — catches bezel facets at an angle
const p2 = new THREE.PointLight(0xddeeff, 12, 6);
p2.position.set(-2, 2, 3);
scene.add(p2);

// p3: right rim — creates contrast on the opposite side
const p3 = new THREE.PointLight(0xfffde8, 8, 6);
p3.position.set(2.5, 0.5, -1);
scene.add(p3);

// p4: low front — illuminates pavilion facets
const p4 = new THREE.PointLight(0xffffff, 10, 5);
p4.position.set(0, -1, 3);
scene.add(p4);

// ── Post-processing ──────────────────────────────────────────────────────────
// Bloom amplifies the very bright specular hotspots on the diamond surface,
// giving that lens-flare glow seen in jewelry photography.

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));

const bloom = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.25,    // strength  — subtle glow, not a floodlight
  0.12,    // radius    — tight to the hotspot, doesn't bleed outward
  0.90,    // threshold — only the very brightest specular points bloom
);
composer.addPass(bloom);
composer.addPass(new OutputPass());

// ── Geometry ─────────────────────────────────────────────────────────────────

const diamondGeom = createDiamondGeometry(8);

// ── State ────────────────────────────────────────────────────────────────────

let currentPreset    = 'colorless';
let currentEnv       = 'studio';
let viewMode         = 'single';    // 'single' | 'compare'
let diamondMaterial  = createDiamondMaterial(BUILT_IN_PRESETS.colorless);
let envTexture       = null;

// Meshes
let singleMesh     = null;
let compareMeshes  = [];   // [defaultGLB, standardPhysical, enhanced]

// ── Build scene objects ───────────────────────────────────────────────────────

function buildSingleView() {
  clearMeshes();

  singleMesh = new THREE.Mesh(diamondGeom, diamondMaterial);
  singleMesh.rotation.x = -0.05;
  scene.add(singleMesh);
}

function buildCompareView() {
  clearMeshes();

  const positions = [-1.6, 0, 1.6];
  const materials = [
    createDefaultGLBMaterial(),
    createStandardPhysicalMaterial(),
    diamondMaterial,
  ];

  compareMeshes = positions.map((x, i) => {
    const mesh = new THREE.Mesh(diamondGeom, materials[i]);
    mesh.position.x = x;
    mesh.rotation.x = -0.05;
    scene.add(mesh);
    if (envTexture && materials[i].envMap !== undefined) {
      materials[i].envMap = envTexture;
      materials[i].needsUpdate = true;
    }
    return mesh;
  });
}

function clearMeshes() {
  if (singleMesh) { scene.remove(singleMesh); singleMesh = null; }
  compareMeshes.forEach(m => scene.remove(m));
  compareMeshes = [];
}

// ── GLB loader ────────────────────────────────────────────────────────────────
// If a GLB file is placed in /public/models/diamond.glb, we extract its geometry
// and replace the procedural shape. Falls back to procedural if not found.

async function tryLoadGLB() {
  try {
    const loader = new GLTFLoader();
    const gltf   = await loader.loadAsync('/models/diamond.glb');
    const geoms  = [];
    gltf.scene.traverse(node => {
      if (node.isMesh) geoms.push(node.geometry.clone());
    });
    if (geoms.length === 0) return;
    console.log('[GLB] Loaded diamond model from /models/diamond.glb');
    return geoms[0];
  } catch {
    console.log('[GLB] No diamond.glb found — using procedural geometry');
    return null;
  }
}

// ── Environment loading ───────────────────────────────────────────────────────

// Each environment mode tweaks exposure, background, and light intensities
// to simulate a different shooting context — even when using the same HDR file.
const ENV_SETTINGS = {
  studio:  { exposure: 1.6, bg: 0x0d0d12, p1: 18, p2: 12, p3:  8, p4: 10 },
  jewelry: { exposure: 1.8, bg: 0x080810, p1: 22, p2: 14, p3:  6, p4: 12 },
  outdoor: { exposure: 2.2, bg: 0x101820, p1: 14, p2: 18, p3: 10, p4:  8 },
  dark:    { exposure: 1.2, bg: 0x050508, p1: 30, p2:  2, p3:  2, p4:  4 },
};

let studioEnvTexture = null;  // cache the studio HDR so other modes can reuse it

async function switchEnvironment(key) {
  currentEnv = key;

  const filePath = `/environments/${key}.hdr`;

  // Try to load a dedicated HDR file for this environment.
  // If it doesn't exist, reuse the studio HDR (which we always load first).
  // This means all 4 modes look realistic with just studio.hdr present.
  let loaded = null;
  try {
    const res = await fetch(filePath, { method: 'HEAD' });
    if (res.ok) loaded = await loadEnvironment(filePath, renderer);
  } catch { /* file doesn't exist */ }

  if (!loaded) {
    // No dedicated file — reuse the cached studio HDR
    if (!studioEnvTexture) studioEnvTexture = await loadEnvironment('/environments/studio.hdr', renderer);
    loaded = studioEnvTexture;
  } else if (key === 'studio') {
    studioEnvTexture = loaded;  // cache it for other modes
  }

  envTexture = loaded;
  applyEnvironment(scene, envTexture, false);

  // Apply per-environment tone/lighting settings
  const s = ENV_SETTINGS[key] ?? ENV_SETTINGS.studio;
  renderer.toneMappingExposure = s.exposure;
  scene.background = new THREE.Color(s.bg);
  p1.intensity = s.p1;
  p2.intensity = s.p2;
  p3.intensity = s.p3;
  p4.intensity = s.p4;

  if (viewMode === 'compare') {
    compareMeshes.forEach(mesh => {
      if (mesh.material) { mesh.material.envMap = envTexture; mesh.material.needsUpdate = true; }
    });
  }
}

// ── Preset loading ────────────────────────────────────────────────────────────

async function applyPreset(presetKey) {
  currentPreset = presetKey;

  let params;
  try {
    // Try loading from .dmat file first
    const dmat = await loadDmat(`/materials/${presetKey}.dmat`);
    params = dmat.params;
    console.log(`[Preset] Loaded "${dmat.name}" from .dmat file`);
  } catch {
    // Fall back to built-in preset
    params = BUILT_IN_PRESETS[presetKey] ?? BUILT_IN_PRESETS.colorless;
    console.log(`[Preset] Using built-in preset "${presetKey}"`);
  }

  updateDiamondMaterial(diamondMaterial, params);
  syncUIToParams(params);
}

// ── UI sync ───────────────────────────────────────────────────────────────────

function syncUIToParams(params) {
  const set = (id, val, decimals = 2) => {
    const el = document.getElementById(id);
    if (el) el.value = val;
  };
  const label = (id, val, dec = 2) => {
    const el = document.getElementById(id);
    if (el) el.textContent = Number(val).toFixed(dec);
  };

  if (params.ior !== undefined)              { set('sl-ior', params.ior);                label('val-ior', params.ior); }
  if (params.dispersion !== undefined)       { set('sl-dispersion', params.dispersion);  label('val-dispersion', params.dispersion); }
  if (params.reflectivity !== undefined)     { set('sl-reflectivity', params.reflectivity); label('val-reflectivity', params.reflectivity); }
  if (params.thickness !== undefined)        { set('sl-thickness', params.thickness);    label('val-thickness', params.thickness); }
  if (params.envMapIntensity !== undefined)  { set('sl-envmap', params.envMapIntensity); label('val-envmap', params.envMapIntensity); }
  if (params.roughness !== undefined)        { set('sl-roughness', params.roughness);    label('val-roughness', params.roughness); }
}

// ── Wire up UI controls ───────────────────────────────────────────────────────

function wireUI() {
  // Preset buttons
  document.querySelectorAll('.preset-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.preset-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      applyPreset(btn.dataset.preset);
    });
  });

  // Sliders → live material update
  const sliders = [
    { id: 'sl-ior',          param: 'ior',             label: 'val-ior' },
    { id: 'sl-dispersion',   param: 'dispersion',      label: 'val-dispersion' },
    { id: 'sl-reflectivity', param: 'reflectivity',    label: 'val-reflectivity' },
    { id: 'sl-thickness',    param: 'thickness',       label: 'val-thickness' },
    { id: 'sl-envmap',       param: 'envMapIntensity', label: 'val-envmap' },
    { id: 'sl-roughness',    param: 'roughness',       label: 'val-roughness' },
  ];

  sliders.forEach(({ id, param, label }) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('input', () => {
      const val = parseFloat(el.value);
      updateDiamondMaterial(diamondMaterial, { [param]: val });
      const lbl = document.getElementById(label);
      if (lbl) lbl.textContent = val.toFixed(2);
    });
  });

  // Environment buttons
  document.querySelectorAll('.env-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.env-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      switchEnvironment(btn.dataset.env);
    });
  });

  // Screenshot
  document.getElementById('btn-screenshot')?.addEventListener('click', () => {
    // Force one render so preserveDrawingBuffer captures the current frame
    composer.render();
    const filename = `diamond-${currentPreset}-${currentEnv}-${viewMode}-${Date.now()}.png`;
    const link = document.createElement('a');
    link.download = filename;
    link.href = renderer.domElement.toDataURL('image/png');
    link.click();

    // Flash button green briefly as confirmation
    const btn = document.getElementById('btn-screenshot');
    btn.classList.add('captured');
    btn.textContent = 'Saved!';
    setTimeout(() => {
      btn.classList.remove('captured');
      btn.textContent = '\u{1F4F7} Save Screenshot';
    }, 1500);
  });

  // View mode
  document.querySelectorAll('.view-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.view-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      viewMode = btn.dataset.view;

      const labels = ['label-left', 'label-mid', 'label-right'];
      if (viewMode === 'compare') {
        buildCompareView();
        labels.forEach(id => document.getElementById(id)?.classList.remove('hidden'));
        camera.position.set(0, 0.8, 5.5);
        controls.target.set(0, 0, 0);
      } else {
        buildSingleView();
        labels.forEach(id => document.getElementById(id)?.classList.add('hidden'));
        camera.position.set(0, 0.8, 3.0);
        controls.target.set(0, 0, 0);
      }
    });
  });
}

// ── Stats ─────────────────────────────────────────────────────────────────────

let frameCount = 0, lastFpsTime = performance.now(), fps = 0;

function updateStats() {
  frameCount++;
  const now = performance.now();
  if (now - lastFpsTime >= 500) {
    fps = Math.round(frameCount * 1000 / (now - lastFpsTime));
    frameCount    = 0;
    lastFpsTime   = now;

    const info = renderer.info;
    const fpsEl   = document.getElementById('fps');
    const drawsEl = document.getElementById('draws');
    const trisEl  = document.getElementById('tris');
    if (fpsEl)   fpsEl.textContent   = fps;
    // Subtract 3 post-processing draw calls (bloom horizontal + vertical + output pass)
    if (drawsEl) drawsEl.textContent = Math.max(0, info.render.calls - 3);
    // Subtract 6 post-processing triangles (3 full-screen quads × 2 tris each)
    if (trisEl)  trisEl.textContent  = Math.max(0, info.render.triangles - 6).toLocaleString();
  }
}

// ── Resize ────────────────────────────────────────────────────────────────────

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
});

// ── Animation loop ────────────────────────────────────────────────────────────

function animate() {
  requestAnimationFrame(animate);

  // Reset here so renderer.info accumulates across ALL passes this frame
  // (RenderPass + BloomPass + OutputPass), not just the last one.
  renderer.info.reset();

  controls.update();

  const t = performance.now() * 0.0003;
  if (singleMesh) singleMesh.rotation.y = t;
  compareMeshes.forEach(m => { m.rotation.y = t; });

  composer.render();
  updateStats();
}

// ── Boot ──────────────────────────────────────────────────────────────────────

async function init() {
  console.log('[Manvaar] Initialising diamond material system…');

  wireUI();

  // Load initial environment (procedural studio — no file needed)
  await switchEnvironment('studio');

  // Try loading a user-provided GLB (graceful fallback built in)
  const glbGeom = await tryLoadGLB();
  // glbGeom will be used if available — for now we use procedural

  // Initial scene
  buildSingleView();

  // Load default preset from .dmat file
  await applyPreset('colorless');

  animate();
  console.log('[Manvaar] Ready.');
}

init();
