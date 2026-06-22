/**
 * environmentLoader — HDR / EXR environment map loader
 *
 * Three.js uses PMREM (Pre-filtered Mip-mapped Radiance Environment Map)
 * internally. We load the raw HDR/EXR texture and ask Three.js's
 * PMREMGenerator to convert it into the format the renderer needs.
 *
 * Why HDR matters for diamonds:
 *   A diamond reflects and refracts its ENTIRE surroundings. Under a simple
 *   directional light it just looks like tinted glass. Under an HDR environment
 *   map it picks up highlights from every direction, producing the "fire" and
 *   "brilliance" that make it look like a real gem.
 *
 * Supported formats:
 *   .hdr  — Radiance RGBE format. Loaded via RGBELoader.
 *   .exr  — OpenEXR format. Loaded via EXRLoader.
 *
 * Procedural fallback environments are generated with Three.js utilities when
 * no file is provided.
 */

import * as THREE from 'three';
import { RGBELoader }       from 'three/examples/jsm/loaders/RGBELoader.js';
import { EXRLoader }        from 'three/examples/jsm/loaders/EXRLoader.js';
import { RoomEnvironment }  from 'three/examples/jsm/environments/RoomEnvironment.js';

// ── Procedural environment generators ───────────────────────────────────────
// These create synthetic lighting rigs when no HDR file is available.
// Each returns a THREE.Texture set up for envMap use.

// RoomEnvironment accepts an intensity multiplier (default 1).
// We push it higher so the procedural environment is bright enough
// to drive gem reflections without needing external HDR files.

function makePmremFromRoom(renderer, intensity) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileCubemapShader();
  const env = pmrem.fromScene(new RoomEnvironment(intensity)).texture;
  pmrem.dispose();
  return env;
}

function makeStudioEnv(renderer)  { return makePmremFromRoom(renderer, 3.0); }
function makeJewelryEnv(renderer) { return makePmremFromRoom(renderer, 2.5); }
function makeOutdoorEnv(renderer) { return makePmremFromRoom(renderer, 4.0); }
function makeDarkRoomEnv(renderer){ return makePmremFromRoom(renderer, 0.5); }

// ── File loaders ─────────────────────────────────────────────────────────────

async function loadHDR(url, renderer) {
  const loader = new RGBELoader();
  const texture = await loader.loadAsync(url);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromEquirectangular(texture).texture;
  texture.dispose();
  pmrem.dispose();
  return env;
}

async function loadEXR(url, renderer) {
  const loader = new EXRLoader();
  const texture = await loader.loadAsync(url);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromEquirectangular(texture).texture;
  texture.dispose();
  pmrem.dispose();
  return env;
}

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Load an environment from a URL, detecting format by file extension.
 * Falls back to the procedural "studio" environment on failure.
 *
 * @param {string} urlOrKey - File path ("/environments/studio.hdr") or preset key
 *                            ("studio" | "jewelry" | "outdoor" | "dark")
 * @param {THREE.WebGLRenderer} renderer
 * @returns {Promise<THREE.Texture>} PMREM-processed environment texture
 */
export async function loadEnvironment(urlOrKey, renderer) {
  // Procedural environments
  const procedural = { studio: makeStudioEnv, jewelry: makeJewelryEnv,
                       outdoor: makeOutdoorEnv, dark: makeDarkRoomEnv };

  if (procedural[urlOrKey]) return procedural[urlOrKey](renderer);

  const ext = urlOrKey.split('.').pop().toLowerCase();
  try {
    if (ext === 'hdr') return await loadHDR(urlOrKey, renderer);
    if (ext === 'exr') return await loadEXR(urlOrKey, renderer);
    throw new Error(`Unknown environment format ".${ext}"`);
  } catch (err) {
    console.warn(`[environmentLoader] Failed to load "${urlOrKey}", using procedural studio fallback.`, err);
    return makeStudioEnv(renderer);
  }
}

/**
 * Apply an environment texture to a Three.js scene.
 * Sets both scene.environment (affects all PBR materials) and optionally scene.background.
 *
 * @param {THREE.Scene}   scene
 * @param {THREE.Texture} envTexture
 * @param {boolean}       [showBackground=false] - Whether to render the env as background
 */
export function applyEnvironment(scene, envTexture, showBackground = false) {
  scene.environment = envTexture;
  scene.background  = showBackground ? envTexture : new THREE.Color(0x0d0d12);
}
