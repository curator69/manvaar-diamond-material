/**
 * dmatParser — Manvaar Diamond Material Preset Parser
 *
 * .dmat files are JSON documents that describe a diamond material preset.
 * This parser validates the fields, applies defaults for missing values,
 * and returns a params object ready to pass into createDiamondMaterial().
 *
 * .dmat schema:
 * {
 *   "name":             string,   // Human-readable preset name
 *   "version":          string,   // Schema version (currently "1.0")
 *   "color":            "#rrggbb" // Base tint (hex)
 *   "ior":              number,   // Index of refraction (1.5–3.0)
 *   "dispersion":       number,   // Chromatic dispersion (0–1)
 *   "reflectivity":     number,   // Fresnel reflectivity (0–1)
 *   "envMapIntensity":  number,   // HDR env map contribution (0–5)
 *   "thickness":        number,   // Volume depth (0.1–10)
 *   "absorptionFactor": number,   // Beer-Lambert absorption coefficient (0–2)
 *   "attenuationColor": "#rrggbb" // Colour of absorbed light
 *   "roughness":        number,   // Surface micro-roughness (0–0.3)
 * }
 */

const DEFAULTS = {
  version:          '1.0',
  color:            '#ffffff',
  ior:              2.417,
  dispersion:       0.20,
  reflectivity:     1.00,
  envMapIntensity:  2.50,
  thickness:        1.50,
  absorptionFactor: 0.00,
  attenuationColor: '#ffffff',
  roughness:        0.00,
};

const BOUNDS = {
  ior:              [1.0,  4.0],
  dispersion:       [0.0,  1.0],
  reflectivity:     [0.0,  1.0],
  envMapIntensity:  [0.0, 10.0],
  thickness:        [0.0, 20.0],
  absorptionFactor: [0.0,  5.0],
  roughness:        [0.0,  1.0],
};

/**
 * Parse a .dmat JSON string into a validated params object.
 *
 * @param {string} jsonText - Raw content of a .dmat file
 * @returns {{ name: string, params: object }}
 * @throws {Error} if the JSON is malformed or required fields are invalid
 */
export function parseDmat(jsonText) {
  let raw;
  try {
    raw = JSON.parse(jsonText);
  } catch (e) {
    throw new Error(`[dmatParser] Invalid JSON in .dmat file: ${e.message}`);
  }

  if (typeof raw !== 'object' || raw === null) {
    throw new Error('[dmatParser] .dmat root must be a JSON object');
  }

  const name = typeof raw.name === 'string' ? raw.name : 'Unnamed Preset';

  const params = { ...DEFAULTS };

  // String fields
  for (const key of ['color', 'attenuationColor']) {
    if (raw[key] !== undefined) {
      if (typeof raw[key] !== 'string' || !/^#[0-9a-fA-F]{3,6}$/.test(raw[key])) {
        console.warn(`[dmatParser] "${key}" should be a hex colour string like "#ff8800" — using default`);
      } else {
        params[key] = raw[key];
      }
    }
  }

  // Numeric fields with range clamping
  for (const key of Object.keys(BOUNDS)) {
    if (raw[key] !== undefined) {
      const val = Number(raw[key]);
      if (isNaN(val)) {
        console.warn(`[dmatParser] "${key}" is not a number — using default`);
        continue;
      }
      const [min, max] = BOUNDS[key];
      if (val < min || val > max) {
        console.warn(`[dmatParser] "${key}" = ${val} is out of range [${min}, ${max}] — clamping`);
      }
      params[key] = Math.min(max, Math.max(min, val));
    }
  }

  return { name, params };
}

/**
 * Load a .dmat file from a URL and parse it.
 *
 * @param {string} url - Path to the .dmat file (e.g. "/materials/colorless.dmat")
 * @returns {Promise<{ name: string, params: object }>}
 */
export async function loadDmat(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`[dmatParser] Failed to fetch "${url}": ${res.status} ${res.statusText}`);
  const text = await res.text();
  return parseDmat(text);
}

/**
 * Serialise a params object back to a .dmat JSON string.
 * Useful for saving user-tweaked presets.
 *
 * @param {string} name
 * @param {object} params
 * @returns {string}
 */
export function serialiseDmat(name, params) {
  return JSON.stringify({ name, version: '1.0', ...params }, null, 2);
}
