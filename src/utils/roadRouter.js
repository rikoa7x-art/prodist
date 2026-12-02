import { haversineMeters } from '../constants/pdamConfig';

const EARTH_RADIUS_M = 6371008.8;

/**
 * Shifts a polyline [lat, lng][] perpendicular to its direction of travel.
 * - offsetMeters < 0 : Left side of the road (Bahu Kiri)
 * - offsetMeters === 0: Centerline (As Jalan)
 * - offsetMeters > 0 : Right side of the road (Bahu Kanan)
 */
export function offsetPolylineMeters(coords, offsetMeters) {
  const d = Number(offsetMeters) || 0;
  if (!Array.isArray(coords) || coords.length < 2 || Math.abs(d) < 0.01) {
    return coords || [];
  }

  const refLat = coords[0][0];
  const refLng = coords[0][1];
  const degToRad = Math.PI / 180;
  const radToDeg = 180 / Math.PI;
  const cosLat = Math.max(0.1, Math.cos(refLat * degToRad));

  const toXY = ([lat, lng]) => [
    (lng - refLng) * degToRad * EARTH_RADIUS_M * cosLat,
    (lat - refLat) * degToRad * EARTH_RADIUS_M,
  ];

  const toLatLng = ([x, y]) => [
    Number((refLat + (y / EARTH_RADIUS_M) * radToDeg).toFixed(7)),
    Number((refLng + (x / (EARTH_RADIUS_M * cosLat)) * radToDeg).toFixed(7)),
  ];

  // Deduplicate ultra-close consecutive points so segment normals stay stable
  const minStep = Math.max(0.25, Math.abs(d) * 0.35);
  const xyPts = [];
  for (let i = 0; i < coords.length; i++) {
    const pt = toXY(coords[i]);
    if (xyPts.length === 0) {
      xyPts.push(pt);
    } else {
      const prev = xyPts[xyPts.length - 1];
      const dist = Math.hypot(pt[0] - prev[0], pt[1] - prev[1]);
      if (dist >= minStep || i === coords.length - 1) {
        if (i === coords.length - 1 && dist < 0.05 && xyPts.length >= 2) {
          xyPts[xyPts.length - 1] = pt;
        } else {
          xyPts.push(pt);
        }
      }
    }
  }

  if (xyPts.length < 2) return coords;

  // Compute unit direction & right-hand unit normal for each segment
  const segDirs = [];
  const segRightNormals = [];
  for (let i = 0; i < xyPts.length - 1; i++) {
    const dx = xyPts[i + 1][0] - xyPts[i][0];
    const dy = xyPts[i + 1][1] - xyPts[i][1];
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    segDirs.push([ux, uy]);
    // Facing (ux, uy) where +x=East, +y=North: Right is (uy, -ux), Left is (-uy, ux)
    segRightNormals.push([uy, -ux]);
  }

  // Compute miter-joined offset vertices with spike clamping
  const maxMiter = Math.abs(d) * 2.0;
  const shiftedXY = xyPts.map((pt, idx) => {
    let ox = 0;
    let oy = 0;
    if (idx === 0) {
      ox = d * segRightNormals[0][0];
      oy = d * segRightNormals[0][1];
    } else if (idx === xyPts.length - 1) {
      const n = segRightNormals[segRightNormals.length - 1];
      ox = d * n[0];
      oy = d * n[1];
    } else {
      const nPrev = segRightNormals[idx - 1];
      const nNext = segRightNormals[idx];
      const mx = nPrev[0] + nNext[0];
      const my = nPrev[1] + nNext[1];
      const lenSq = mx * mx + my * my;
      if (lenSq < 0.15) {
        ox = d * nNext[0];
        oy = d * nNext[1];
      } else {
        const scale = (2 * d) / lenSq;
        ox = mx * scale;
        oy = my * scale;
        const mag = Math.hypot(ox, oy);
        if (mag > maxMiter) {
          ox = (ox / mag) * maxMiter;
          oy = (oy / mag) * maxMiter;
        }
      }
    }
    return [pt[0] + ox, pt[1] + oy];
  });

  // Clean up any inverted short inner-corner segments on tight bends
  const cleanedXY = [shiftedXY[0]];
  for (let i = 1; i < shiftedXY.length; i++) {
    const prev = cleanedXY[cleanedXY.length - 1];
    const cur = shiftedXY[i];
    const dir = segDirs[Math.min(i - 1, segDirs.length - 1)];
    const dot = (cur[0] - prev[0]) * dir[0] + (cur[1] - prev[1]) * dir[1];
    if (dot < -0.05 && i < shiftedXY.length - 1) {
      cleanedXY[cleanedXY.length - 1] = [(prev[0] + cur[0]) / 2, (prev[1] + cur[1]) / 2];
    } else {
      cleanedXY.push(cur);
    }
  }

  return cleanedXY.map(toLatLng);
}

async function queryOsrmOnce(lat1, lng1, lat2, lng2, signal) {
  const url = `https://router.project-osrm.org/route/v1/foot/${lng1},${lat1};${lng2},${lat2}?overview=full&geometries=geojson&steps=true`;
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error('OSRM error');
  const data = await res.json();
  const route = data?.routes?.[0];
  if (!route?.geometry?.coordinates || route.geometry.coordinates.length < 2) {
    throw new Error('Rute tidak ditemukan');
  }

  // Convert [lng, lat] -> [lat, lng]
  const coords = route.geometry.coordinates.map(([lon, lat]) => [
    Number(lat.toFixed(7)),
    Number(lon.toFixed(7)),
  ]);

  // Find dominant street name from steps
  let bestStreet = '';
  let bestDist = -1;
  const steps = route.legs?.[0]?.steps || [];
  for (const step of steps) {
    const nm = String(step.name || '').trim();
    if (nm && step.distance > bestDist) {
      bestDist = step.distance;
      bestStreet = nm;
    }
  }

  return {
    coords,
    distance: Number(route.distance) || 0,
    streetName: bestStreet,
  };
}

/**
 * Computes a smart pipe segment between startPt [lat, lng] and endPt [lat, lng].
 * - Avoids one-way street detours by testing reverse direction if forward route detours.
 * - Falls back cleanly to a straight segment if crossing rivers/fields or offline.
 * - Preserves exact startPt / endPt when snapped to existing network nodes.
 */
export async function tracePipeAlongRoad(startPt, endPt, options = {}) {
  const [lat1, lng1] = startPt;
  const [lat2, lng2] = endPt;
  const straightDist = haversineMeters(lat1, lng1, lat2, lng2);

  // Very short segments (< 12 m) don't need road routing
  if (straightDist < 12) {
    return {
      coords: [startPt, endPt],
      streetName: '',
      usedRoad: false,
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3200);

  try {
    let best = await queryOsrmOnce(lat1, lng1, lat2, lng2, controller.signal);

    // Detour guard: if forward route is >1.4x straight distance (e.g. one-way restriction),
    // check reverse route and flip its coordinates!
    if (best.distance > straightDist * 1.4 && best.distance - straightDist > 30) {
      try {
        const rev = await queryOsrmOnce(lat2, lng2, lat1, lng1, controller.signal);
        if (rev.distance < best.distance) {
          best = {
            coords: [...rev.coords].reverse(),
            distance: rev.distance,
            streetName: rev.streetName || best.streetName,
          };
        }
      } catch {
        // Keep forward result
      }
    }

    clearTimeout(timer);

    // If route still detours wildly (> 2.3x straight distance + > 80m), e.g. crossing a river/park,
    // use direct straight line so we don't draw a giant unwanted loop.
    if (best.distance > straightDist * 2.3 && best.distance - straightDist > 80) {
      return {
        coords: [startPt, endPt],
        streetName: best.streetName || '',
        usedRoad: false,
      };
    }

    const finalCoords = [...best.coords];
    if (!options.keepRoadCenterline) {
      // Anchor exact snapped start/end points if within 25m of road projection
      if (
        options.snapStart ||
        haversineMeters(lat1, lng1, finalCoords[0][0], finalCoords[0][1]) <= 25
      ) {
        finalCoords[0] = [Number(lat1.toFixed(7)), Number(lng1.toFixed(7))];
      }
      const lastIdx = finalCoords.length - 1;
      if (
        options.snapEnd ||
        haversineMeters(lat2, lng2, finalCoords[lastIdx][0], finalCoords[lastIdx][1]) <= 25
      ) {
        finalCoords[lastIdx] = [Number(lat2.toFixed(7)), Number(lng2.toFixed(7))];
      }
    }

    return {
      coords: finalCoords,
      streetName: best.streetName || '',
      usedRoad: true,
    };
  } catch {
    clearTimeout(timer);
    return {
      coords: [startPt, endPt],
      streetName: '',
      usedRoad: false,
    };
  }
}

/**
 * Fallback reverse geocoding for straight-line pipes when no OSRM street name was captured.
 */
export async function detectStreetNameAtPoint(lat, lng) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2200);
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=18`,
      { signal: controller.signal }
    );
    clearTimeout(timer);
    if (!res.ok) return '';
    const data = await res.json();
    const addr = data?.address || {};
    return (
      addr.road ||
      addr.pedestrian ||
      addr.residential ||
      addr.Neighborhood ||
      addr.suburb ||
      addr.village ||
      ''
    );
  } catch {
    clearTimeout(timer);
    return '';
  }
}

/**
 * Finds the nearest pipe to a coordinate within maxDistMeters, returning the projected point
 * and the pipe's metadata (so quick-placed accessories inherit the pipe's diameter & DMA zone!).
 */
export function findNearestPipeProjection(lat, lng, pipes, maxDistMeters = 22) {
  let best = null;
  let bestDist = maxDistMeters;

  for (const pipe of pipes || []) {
    const pts = pipe.coordinates || [];
    for (let i = 1; i < pts.length; i++) {
      const [y1, x1] = pts[i - 1];
      const [y2, x2] = pts[i];
      const dx = x2 - x1;
      const dy = y2 - y1;
      const lenSq = dx * dx + dy * dy;
      if (lenSq === 0) continue;
      let t = ((lng - x1) * dx + (lat - y1) * dy) / lenSq;
      t = Math.max(0, Math.min(1, t));
      const projLat = y1 + t * dy;
      const projLng = x1 + t * dx;
      const d = haversineMeters(lat, lng, projLat, projLng);
      if (d < bestDist) {
        bestDist = d;
        best = {
          pipe,
          segmentIndex: i - 1,
          t,
          lat: Number(projLat.toFixed(7)),
          lng: Number(projLng.toFixed(7)),
          distanceMeters: d,
        };
      }
    }
  }

  return best;
}
