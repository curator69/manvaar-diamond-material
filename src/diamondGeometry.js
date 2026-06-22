/**
 * Procedural brilliant-cut diamond geometry.
 *
 * A round brilliant diamond has 57–58 facets arranged in:
 *   Crown:    table + 8 bezel + 8 star + 16 upper-girdle facets
 *   Girdle:   thin band
 *   Pavilion: 8 main + 16 lower-girdle facets + optional culet
 *
 * We approximate this with a LatheGeometry using 8 radial segments,
 * which produces the characteristic faceted silhouette while remaining
 * fast and renderable in real-time.
 *
 * Profile (side view, y-up):
 *
 *      ──── table ────
 *     /               \     ← crown
 *    /                 \
 *   |── girdle band ────|
 *    \                 /
 *     \               /     ← pavilion
 *      \             /
 *            ·            ← culet (near-zero point)
 */

import * as THREE from 'three';

export function createDiamondGeometry(radialSegments = 8) {
  // LatheGeometry sweeps a 2D profile (x=radius, y=height) around the Y axis.
  // We define the profile from culet (bottom) up to table edge (top).
  // Heights are in the range [-0.8, 0.35] before we normalise.
  const profilePoints = [
    new THREE.Vector2(0.004, -0.80),   // culet – near-zero radius keeps the bottom pointy
    new THREE.Vector2(0.004, -0.79),   // tiny step to prevent degenerate normal at culet
    new THREE.Vector2(0.490, -0.02),   // lower girdle edge
    new THREE.Vector2(0.500,  0.00),   // girdle midline (widest point)
    new THREE.Vector2(0.490,  0.02),   // upper girdle edge
    new THREE.Vector2(0.400,  0.12),   // lower crown break
    new THREE.Vector2(0.220,  0.32),   // upper crown
    new THREE.Vector2(0.200,  0.34),   // table edge
  ];

  const latheGeom = new THREE.LatheGeometry(profilePoints, radialSegments);

  // Flat table cap — a circle at the top of the crown
  const tableGeom = new THREE.CircleGeometry(0.200, radialSegments);
  tableGeom.rotateX(-Math.PI / 2);
  tableGeom.translate(0, 0.34, 0);

  // Merge both into one BufferGeometry
  const merged = mergeGeometries([latheGeom, tableGeom]);
  merged.computeVertexNormals();

  return merged;
}

/**
 * Lightweight geometry merge — avoids importing all of BufferGeometryUtils.
 *
 * LatheGeometry and CircleGeometry are INDEXED — they store a compact vertex
 * list plus an index array that says which vertices form each triangle.
 * If we just copy the vertex positions without the index, Three.js sees the
 * raw position buffer as a single triangle (every 3 positions = 1 tri, but
 * the positions aren't in triangle order without the index).
 *
 * Fix: call .toNonIndexed() first, which expands the indexed geometry into
 * an explicit per-triangle vertex list that we can safely concatenate.
 */
function mergeGeometries(geometries) {
  const positions = [];
  const normals   = [];
  const uvs       = [];

  for (const geom of geometries) {
    // Convert indexed → non-indexed so positions ARE already in triangle order
    const flat = geom.index ? geom.toNonIndexed() : geom;

    const pos = flat.attributes.position;
    const nor = flat.attributes.normal;
    const uv  = flat.attributes.uv;

    for (let i = 0; i < pos.count; i++) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      if (nor) normals.push(nor.getX(i), nor.getY(i), nor.getZ(i));
      if (uv)  uvs.push(uv.getX(i), uv.getY(i));
    }
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  if (normals.length) merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  if (uvs.length)     merged.setAttribute('uv',     new THREE.Float32BufferAttribute(uvs, 2));

  return merged;
}
