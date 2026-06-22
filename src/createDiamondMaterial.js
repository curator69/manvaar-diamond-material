/**
 * createDiamondMaterial — Manvaar Diamond Material Engine
 *
 * Uses Three.js MeshPhysicalMaterial which implements the PBR transmission
 * extension. Key properties that make a diamond look real:
 *
 *   transmission   – how much light passes THROUGH the gem (1 = fully transmissive)
 *   ior            – Index of Refraction. Diamond = 2.417. Higher = more bending of light.
 *   dispersion     – Splits white light into its colour components (rainbow "fire").
 *                    Three.js r169+ supports this natively.
 *   thickness      – Depth of the volume used for absorption & refraction calculations.
 *   reflectivity   – Strength of specular/Fresnel reflections on the surface.
 *   envMapIntensity– How strongly the HDR environment map contributes to reflections.
 *   roughness      – Surface micro-roughness. Diamond = near 0 (perfectly polished).
 *   attenuationColor/Distance – Simulate coloured gems: light is absorbed as it travels
 *                    through the gem volume (Beer-Lambert law approximation).
 */

import * as THREE from 'three';

// ── Built-in presets ────────────────────────────────────────────────────────
export const BUILT_IN_PRESETS = {
  colorless: {
    color:             '#ffffff',
    ior:               2.417,
    dispersion:        0.20,
    reflectivity:      1.00,
    envMapIntensity:   2.50,
    thickness:         1.50,
    absorptionFactor:  0.00,
    roughness:         0.00,
    attenuationColor:  '#ffffff',
  },
  'fancy-yellow': {
    color:             '#ffe566',
    ior:               2.417,
    dispersion:        0.18,
    reflectivity:      0.95,
    envMapIntensity:   2.20,
    thickness:         1.20,
    absorptionFactor:  0.30,
    roughness:         0.00,
    attenuationColor:  '#ffcc00',
  },
  blue: {
    color:             '#90c0ff',
    ior:               2.417,
    dispersion:        0.22,
    reflectivity:      1.00,
    envMapIntensity:   2.80,
    thickness:         1.80,
    absorptionFactor:  0.20,
    roughness:         0.00,
    attenuationColor:  '#2060ff',
  },
  pink: {
    color:             '#ffb0d8',
    ior:               2.417,
    dispersion:        0.18,
    reflectivity:      0.95,
    envMapIntensity:   2.30,
    thickness:         1.40,
    absorptionFactor:  0.25,
    roughness:         0.00,
    attenuationColor:  '#ff60a0',
  },
};

// ── Factory function ────────────────────────────────────────────────────────
/**
 * @param {object} params
 * @param {string}  [params.color='#ffffff']         - Base tint colour
 * @param {number}  [params.ior=2.417]               - Index of refraction
 * @param {number}  [params.dispersion=0.2]          - Chromatic dispersion strength
 * @param {number}  [params.reflectivity=1.0]        - Fresnel reflectivity
 * @param {number}  [params.envMapIntensity=2.5]     - HDR environment contribution
 * @param {number}  [params.thickness=1.5]           - Volume thickness for refraction
 * @param {number}  [params.absorptionFactor=0.0]    - Light absorbed per unit distance
 * @param {string}  [params.attenuationColor='#fff'] - Colour of absorbed light
 * @param {number}  [params.roughness=0.0]           - Surface roughness
 * @returns {THREE.MeshPhysicalMaterial}
 */
export function createDiamondMaterial({
  color             = '#ffffff',
  ior               = 2.417,
  dispersion        = 0.20,
  reflectivity      = 1.00,
  envMapIntensity   = 2.50,
  thickness         = 1.50,
  absorptionFactor  = 0.00,
  attenuationColor  = '#ffffff',
  roughness         = 0.00,
} = {}) {
  const material = new THREE.MeshPhysicalMaterial({
    color:              new THREE.Color(color),
    transmission:       0.95,       // slightly below 1 gives physical body, not hollow glass
    ior,
    thickness,
    reflectivity,
    roughness:          Math.max(roughness, 0.01), // min 0.01 — broadens specular so it's visible
    metalness:          0.0,
    envMapIntensity,
    dispersion,
    transparent:        true,
    side:               THREE.DoubleSide,
    depthWrite:         false,
    attenuationDistance: absorptionFactor > 0 ? 1.0 / absorptionFactor : Infinity,
    attenuationColor:   new THREE.Color(attenuationColor),
  });

  // Store original params for serialisation / diff tracking
  material.userData.diamondParams = {
    color, ior, dispersion, reflectivity, envMapIntensity,
    thickness, absorptionFactor, attenuationColor, roughness,
  };

  return material;
}

// ── Runtime updater ─────────────────────────────────────────────────────────
/**
 * Apply a partial parameter update to an existing diamond material.
 * Avoids recreating the material (expensive) — just patches dirty fields.
 *
 * @param {THREE.MeshPhysicalMaterial} material
 * @param {object} params - Subset of createDiamondMaterial params
 */
export function updateDiamondMaterial(material, params) {
  const p = material.userData.diamondParams ?? {};
  Object.assign(p, params);
  material.userData.diamondParams = p;

  if (params.color !== undefined)
    material.color.set(params.color);

  if (params.ior !== undefined)
    material.ior = params.ior;

  if (params.dispersion !== undefined)
    material.dispersion = params.dispersion;

  if (params.reflectivity !== undefined)
    material.reflectivity = params.reflectivity;

  if (params.envMapIntensity !== undefined)
    material.envMapIntensity = params.envMapIntensity;

  if (params.thickness !== undefined)
    material.thickness = params.thickness;

  if (params.roughness !== undefined)
    material.roughness = params.roughness;

  if (params.absorptionFactor !== undefined) {
    material.attenuationDistance =
      params.absorptionFactor > 0 ? 1.0 / params.absorptionFactor : Infinity;
  }

  if (params.attenuationColor !== undefined)
    material.attenuationColor.set(params.attenuationColor);

  material.needsUpdate = true;
}

// ── Comparison materials ─────────────────────────────────────────────────────
/** Material 1: plain opaque – simulates what a basic GLB import looks like.
 *  High roughness = dull/flat, no sparkle. This is what you get with zero material work. */
export function createDefaultGLBMaterial() {
  return new THREE.MeshStandardMaterial({
    color: '#9090a0',
    roughness: 0.75,
    metalness: 0.0,
  });
}

/** Material 2: standard physical material, no transmission tuning.
 *  IOR 1.5 = glass default (not diamond's 2.417), roughness untuned. */
export function createStandardPhysicalMaterial() {
  return new THREE.MeshPhysicalMaterial({
    color: '#e0e0ee',
    transmission: 0.9,
    ior: 1.5,
    roughness: 0.05,
    metalness: 0.0,
    transparent: true,
    side: THREE.DoubleSide,
  });
}
