import { haversineMeters } from '../constants/pdamConfig.js';

/**
 * Escapes dynamic strings before injecting into Leaflet HTML tooltips/divIcons.
 */
export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Checks whether a 2D line segment (x1,y1)-(x2,y2) intersects or lies inside
 * an axis-aligned bounding box [minX, minY, maxX, maxY] using Liang-Barsky clipping.
 */
export function segmentIntersectsBox(x1, y1, x2, y2, minX, minY, maxX, maxY) {
  const dx = x2 - x1;
  const dy = y2 - y1;

  if (dx === 0 && dy === 0) {
    return x1 >= minX && x1 <= maxX && y1 >= minY && y1 <= maxY;
  }

  let t0 = 0;
  let t1 = 1;
  const p = [-dx, dx, -dy, dy];
  const q = [x1 - minX, maxX - x1, y1 - minY, maxY - y1];

  for (let i = 0; i < 4; i++) {
    if (p[i] === 0) {
      if (q[i] < 0) return false;
    } else {
      const r = q[i] / p[i];
      if (p[i] < 0) {
        if (r > t1) return false;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return false;
        if (r < t1) t1 = r;
      }
    }
  }

  return t0 <= t1;
}

/**
 * Tests if a pipe polyline [lat, lng][] intersects or is contained within a geographic box.
 * - encloseOnly = false (default, Figma/Illustrator crossing marquee): any vertex or segment touches box
 * - encloseOnly = true (Alt+Drag strict window): all vertices must lie inside box
 */
export function pipeMatchesMarqueeBox(pipe, bounds, encloseOnly = false) {
  const coords = pipe?.coordinates;
  if (!Array.isArray(coords) || coords.length < 2) return false;

  const { minLat, maxLat, minLng, maxLng } = bounds;

  if (encloseOnly) {
    return coords.every(
      ([lat, lng]) => lat >= minLat && lat <= maxLat && lng >= minLng && lng <= maxLng
    );
  }

  for (let i = 0; i < coords.length; i++) {
    const [lat, lng] = coords[i];
    if (lat >= minLat && lat <= maxLat && lng >= minLng && lng <= maxLng) {
      return true;
    }
    if (i > 0) {
      const [prevLat, prevLng] = coords[i - 1];
      if (segmentIntersectsBox(prevLng, prevLat, lng, lat, minLng, minLat, maxLng, maxLat)) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Tests if a point accessory { lat, lng } lies within a geographic marquee box.
 */
export function accessoryMatchesMarqueeBox(acc, bounds) {
  if (!acc) return false;
  const lat = Number(acc.lat);
  const lng = Number(acc.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  return (
    lat >= bounds.minLat &&
    lat <= bounds.maxLat &&
    lng >= bounds.minLng &&
    lng <= bounds.maxLng
  );
}

/**
 * Normalizes two corner [lat, lng] points into { minLat, maxLat, minLng, maxLng }.
 */
export function normalizeLatLngBox(ptA, ptB) {
  const minLat = Math.min(ptA[0], ptB[0]);
  const maxLat = Math.max(ptA[0], ptB[0]);
  const minLng = Math.min(ptA[1], ptB[1]);
  const maxLng = Math.max(ptA[1], ptB[1]);
  return { minLat, maxLat, minLng, maxLng };
}

/**
 * Finds all visible pipes and accessories matching a marquee box.
 */
export function findAssetsInMarqueeBox(pipes, accessories, ptA, ptB, options = {}) {
  const bounds = normalizeLatLngBox(ptA, ptB);
  const encloseOnly = Boolean(options.encloseOnly);
  const matchedPipes =
    options.includePipes === false
      ? []
      : (pipes || []).filter((p) => pipeMatchesMarqueeBox(p, bounds, encloseOnly));
  const matchedAccessories =
    options.includeAccessories === false
      ? []
      : (accessories || []).filter((a) => accessoryMatchesMarqueeBox(a, bounds));

  return {
    bounds,
    pipes: matchedPipes,
    accessories: matchedAccessories,
  };
}

/**
 * Computes the bounding box of all currently selected pipes & accessories,
 * plus distance helper for live group drag delta.
 */
export function computeSelectionBounds(selectedPipes, selectedAccessories, deltaLat = 0, deltaLng = 0) {
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;
  let count = 0;

  for (const p of selectedPipes || []) {
    for (const pt of p.coordinates || []) {
      const lat = pt[0] + deltaLat;
      const lng = pt[1] + deltaLng;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
      if (lng < minLng) minLng = lng;
      if (lng > maxLng) maxLng = lng;
      count++;
    }
  }

  for (const a of selectedAccessories || []) {
    const lat = Number(a.lat) + deltaLat;
    const lng = Number(a.lng) + deltaLng;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
    count++;
  }

  if (count === 0) return null;

  // Pad degenerate single-point bounds slightly for visual frame
  const latPad = Math.max((maxLat - minLat) * 0.04, 0.00006);
  const lngPad = Math.max((maxLng - minLng) * 0.04, 0.00006);

  return {
    minLat: minLat - latPad,
    maxLat: maxLat + latPad,
    minLng: minLng - lngPad,
    maxLng: maxLng + lngPad,
    centerLat: (minLat + maxLat) / 2,
    centerLng: (minLng + maxLng) / 2,
    moveDistanceMeters:
      Math.abs(deltaLat) > 1e-9 || Math.abs(deltaLng) > 1e-9
        ? haversineMeters(minLat, minLng, minLat + deltaLat, minLng + deltaLng)
        : 0,
  };
}
