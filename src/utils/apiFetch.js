import { polylineLengthMeters } from '../constants/pdamConfig';

const STORAGE_KEY = 'sijaring_pdam_static_db_v1';
let useLocalEngine =
  typeof window !== 'undefined' && /\.github\.io$/i.test(window.location.hostname);

const DEFAULT_SAMPLE_PIPES = [
  {
    id: 1,
    code: 'PIP-001',
    name: 'Transmisi IPA Utama - Reservoir Distribusi',
    network_type: 'Transmisi Air Baku',
    material: 'HDPE',
    diameter_mm: 300,
    pressure_class: 'PN 12.5',
    length_map_m: 424.9,
    length_installed_m: 424.9,
    depth_cm: 140,
    installation_pos: 'Tanam Tanah',
    install_year: 2020,
    dma_zone: 'DMA-01 Pusat Kota',
    condition: 'Baik',
    coordinates: [
      [-6.9102, 107.6062],
      [-6.9116, 107.6075],
      [-6.913, 107.6088],
    ],
    photo_url: '',
    notes: 'Jalur pipa induk HDPE Ø300 mm menuju Reservoir.',
  },
  {
    id: 2,
    code: 'PIP-002',
    name: 'Jaringan Primer Jl. Merdeka Utama',
    network_type: 'Distribusi Utama (Primer)',
    material: 'HDPE',
    diameter_mm: 250,
    pressure_class: 'PN 12.5',
    length_map_m: 648.3,
    length_installed_m: 648.3,
    depth_cm: 120,
    installation_pos: 'Tanam Tanah',
    install_year: 2022,
    dma_zone: 'DMA-01 Pusat Kota',
    condition: 'Baik',
    coordinates: [
      [-6.913, 107.6088],
      [-6.9148, 107.609],
      [-6.9168, 107.6092],
      [-6.9188, 107.6094],
    ],
    photo_url: '',
    notes: 'Pipa distribusi utama keluar dari Reservoir.',
  },
];

const DEFAULT_SETTINGS = {
  org_name: 'Perumda Air Minum Tirta Rangga Subang',
  unit_name: 'Cabang Pelayanan Utama',
  default_lat: '-6.9147',
  default_lng: '107.6098',
  default_zoom: '15',
};

function loadDb() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        pipes: Array.isArray(parsed.pipes) ? parsed.pipes : [],
        accessories: Array.isArray(parsed.accessories) ? parsed.accessories : [],
        settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
        nextId: Number(parsed.nextId) || 100,
      };
    }
  } catch {
    // ignore
  }
  const initial = {
    pipes: DEFAULT_SAMPLE_PIPES,
    accessories: [],
    settings: { ...DEFAULT_SETTINGS },
    nextId: 100,
  };
  saveDb(initial);
  return initial;
}

function saveDb(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

function genNextCode(items, prefix) {
  let maxNum = 0;
  for (const item of items) {
    const m = String(item.code || '').match(/(\d+)$/);
    if (m) {
      const n = parseInt(m[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `${prefix}-${String(maxNum + 1).padStart(3, '0')}`;
}

function jsonResponse(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Gagal membaca file foto'));
    reader.readAsDataURL(file);
  });
}

async function handleLocalApi(url, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const path = url.replace(/^https?:\/\/[^/]+/, '').split('?')[0];
  const state = loadDb();

  let body = {};
  if (options.body && typeof options.body === 'string') {
    try {
      body = JSON.parse(options.body);
    } catch {
      body = {};
    }
  }

  if (path === '/api/bootstrap' && method === 'GET') {
    return jsonResponse({
      pipes: state.pipes,
      accessories: state.accessories,
      settings: state.settings,
      nextPipeCode: genNextCode(state.pipes, 'PIP'),
      nextAccessoryCode: genNextCode(state.accessories, 'AKS'),
    });
  }

  if (path === '/api/settings' && method === 'PUT') {
    for (const k of ['org_name', 'unit_name', 'default_lat', 'default_lng', 'default_zoom']) {
      if (body[k] !== undefined && body[k] !== null) {
        state.settings[k] = String(body[k]).trim();
      }
    }
    saveDb(state);
    return jsonResponse({ settings: state.settings });
  }

  if (path === '/api/upload' && method === 'POST') {
    const file = options.body instanceof FormData ? options.body.get('photo') : null;
    if (!file) return jsonResponse({ error: 'Tidak ada foto.' }, 400);
    const dataUrl = await readFileAsDataUrl(file);
    return jsonResponse({ url: dataUrl });
  }

  if (path === '/api/pipes' && method === 'POST') {
    const coords = Array.isArray(body.coordinates) ? body.coordinates : [];
    if (coords.length < 2) return jsonResponse({ error: 'Minimal 2 titik koordinat.' }, 400);
    let code = String(body.code || '').trim();
    if (!code || state.pipes.some((p) => p.code === code)) {
      code = genNextCode(state.pipes, 'PIP');
    }
    const lenMap = polylineLengthMeters(coords);
    const lenInst = Number(body.length_installed_m) > 0 ? Number(body.length_installed_m) : lenMap;
    const pipe = {
      id: ++state.nextId,
      code,
      name: String(body.name || `Ruas Pipa ${code}`).trim(),
      network_type: String(body.network_type || 'Distribusi Pembagi (Sekunder)'),
      material: String(body.material || 'HDPE'),
      diameter_mm: Number(body.diameter_mm) || 100,
      pressure_class: String(body.pressure_class || 'PN 10'),
      length_map_m: lenMap,
      length_installed_m: lenInst,
      depth_cm: body.depth_cm !== undefined && body.depth_cm !== '' ? Number(body.depth_cm) : 80,
      installation_pos: String(body.installation_pos || 'Tanam Tanah'),
      install_year: body.install_year ? Number(body.install_year) : null,
      dma_zone: String(body.dma_zone || 'DMA-01 Pusat Kota').trim(),
      condition: String(body.condition || 'Baik'),
      coordinates: coords,
      photo_url: String(body.photo_url || ''),
      notes: String(body.notes || ''),
    };
    state.pipes.push(pipe);
    saveDb(state);
    return jsonResponse({ pipe, nextPipeCode: genNextCode(state.pipes, 'PIP') }, 201);
  }

  const pipeIdMatch = path.match(/^\/api\/pipes\/(\d+)$/);
  if (pipeIdMatch) {
    const id = Number(pipeIdMatch[1]);
    const idx = state.pipes.findIndex((p) => p.id === id);
    if (method === 'DELETE') {
      if (idx >= 0) state.pipes.splice(idx, 1);
      saveDb(state);
      return jsonResponse({ success: true, nextPipeCode: genNextCode(state.pipes, 'PIP') });
    }
    if (method === 'PUT') {
      if (idx < 0) return jsonResponse({ error: 'Pipa tidak ditemukan.' }, 404);
      const existing = state.pipes[idx];
      const coords =
        Array.isArray(body.coordinates) && body.coordinates.length >= 2
          ? body.coordinates
          : existing.coordinates;
      const lenMap = polylineLengthMeters(coords);
      const lenInst = body.recalc_installed_length
        ? lenMap
        : body.length_installed_m !== undefined && body.length_installed_m !== ''
          ? Number(body.length_installed_m)
          : existing.length_installed_m;
      const updated = {
        ...existing,
        ...body,
        id,
        coordinates: coords,
        length_map_m: lenMap,
        length_installed_m: lenInst,
      };
      state.pipes[idx] = updated;
      saveDb(state);
      return jsonResponse({ pipe: updated });
    }
  }

  const splitMatch = path.match(/^\/api\/pipes\/(\d+)\/split$/);
  if (splitMatch && method === 'POST') {
    const id = Number(splitMatch[1]);
    const idx = state.pipes.findIndex((p) => p.id === id);
    if (idx < 0) return jsonResponse({ error: 'Pipa tidak ditemukan.' }, 404);
    const existing = state.pipes[idx];
    const coords = existing.coordinates || [];
    const clickLat = Number(body.lat);
    const clickLng = Number(body.lng);

    let bestSeg = 0;
    let bestDistSq = Infinity;
    let splitPt = [clickLat, clickLng];
    for (let i = 1; i < coords.length; i++) {
      const [y1, x1] = coords[i - 1];
      const [y2, x2] = coords[i];
      const dx = x2 - x1;
      const dy = y2 - y1;
      const lenSq = dx * dx + dy * dy;
      if (lenSq === 0) continue;
      let t = ((clickLng - x1) * dx + (clickLat - y1) * dy) / lenSq;
      t = Math.max(0.05, Math.min(0.95, t));
      const py = y1 + t * dy;
      const px = x1 + t * dx;
      const dSq = (clickLng - px) ** 2 + (clickLat - py) ** 2;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestSeg = i - 1;
        splitPt = [Number(py.toFixed(7)), Number(px.toFixed(7))];
      }
    }

    const coordsA = [...coords.slice(0, bestSeg + 1), splitPt];
    const coordsB = [splitPt, ...coords.slice(bestSeg + 1)];
    const lenA = polylineLengthMeters(coordsA);
    const lenB = polylineLengthMeters(coordsB);
    const baseName = existing.name.replace(/\s*\(Segmen\s+[A-Z0-9]+\)$/i, '').trim();

    const pipeA = {
      ...existing,
      name: `${baseName} (Segmen A)`,
      coordinates: coordsA,
      length_map_m: lenA,
      length_installed_m: lenA,
    };
    state.pipes[idx] = pipeA;

    const codeB = genNextCode(state.pipes, 'PIP');
    const pipeB = {
      ...existing,
      id: ++state.nextId,
      code: codeB,
      name: `${baseName} (Segmen B)`,
      coordinates: coordsB,
      length_map_m: lenB,
      length_installed_m: lenB,
    };
    state.pipes.push(pipeB);

    let accessory = null;
    const accType = String(body.insert_accessory_type || '').trim();
    if (accType) {
      const accCode = genNextCode(state.accessories, 'AKS');
      const accCat = String(body.insert_accessory_category || 'Valve');
      accessory = {
        id: ++state.nextId,
        code: accCode,
        name: `${accType} ${baseName}`,
        category: accCat,
        sub_type: accType,
        size_spec: `Ø ${existing.diameter_mm} mm`,
        diameter_mm: existing.diameter_mm,
        brand_material: '',
        mounting_type: 'Box Chamber',
        valve_status: accCat === 'Valve' ? 'Terbuka 100%' : '',
        install_year: new Date().getFullYear(),
        dma_zone: existing.dma_zone,
        condition: 'Baik',
        lat: splitPt[0],
        lng: splitPt[1],
        elevation_m: null,
        photo_url: '',
        notes: `Dipasang pada titik potong ${existing.code} / ${codeB}`,
      };
      state.accessories.push(accessory);
    }

    saveDb(state);
    return jsonResponse({
      pipeA,
      pipeB,
      accessory,
      nextPipeCode: genNextCode(state.pipes, 'PIP'),
      nextAccessoryCode: genNextCode(state.accessories, 'AKS'),
    });
  }

  if (path === '/api/pipes/merge' && method === 'POST') {
    const p1Idx = state.pipes.findIndex((p) => p.id === Number(body.firstPipeId));
    const p2Idx = state.pipes.findIndex((p) => p.id === Number(body.secondPipeId));
    if (p1Idx < 0 || p2Idx < 0 || p1Idx === p2Idx) {
      return jsonResponse({ error: 'Pilih dua ruas pipa valid.' }, 400);
    }
    const p1 = state.pipes[p1Idx];
    const p2 = state.pipes[p2Idx];
    const c1 = p1.coordinates;
    const c2 = p2.coordinates;
    const distSq = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
    const candidates = [
      { d: distSq(c1[c1.length - 1], c2[0]), a: c1, b: c2 },
      { d: distSq(c1[c1.length - 1], c2[c2.length - 1]), a: c1, b: [...c2].reverse() },
      { d: distSq(c1[0], c2[0]), a: [...c1].reverse(), b: c2 },
      { d: distSq(c1[0], c2[c2.length - 1]), a: [...c1].reverse(), b: [...c2].reverse() },
    ].sort((x, y) => x.d - y.d);
    const best = candidates[0];
    const mergedCoords = [...best.a, ...best.b.slice(1)];
    const totalLen = polylineLengthMeters(mergedCoords);
    const mergedPipe = {
      ...p1,
      name: p1.name.replace(/\s*\(Segmen\s+[A-Z0-9]+\)$/i, '').trim(),
      coordinates: mergedCoords,
      length_map_m: totalLen,
      length_installed_m: totalLen,
    };
    state.pipes[p1Idx] = mergedPipe;
    state.pipes = state.pipes.filter((p) => p.id !== p2.id);
    saveDb(state);
    return jsonResponse({ mergedPipe, nextPipeCode: genNextCode(state.pipes, 'PIP') });
  }

  if (path === '/api/accessories' && method === 'POST') {
    let code = String(body.code || '').trim();
    if (!code || state.accessories.some((a) => a.code === code)) {
      code = genNextCode(state.accessories, 'AKS');
    }
    const subType = String(body.sub_type || 'Gate Valve');
    const accessory = {
      id: ++state.nextId,
      code,
      name: String(body.name || `${subType} ${code}`).trim(),
      category: String(body.category || 'Valve'),
      sub_type: subType,
      size_spec: String(body.size_spec || ''),
      diameter_mm: Number(body.diameter_mm) || 100,
      brand_material: String(body.brand_material || ''),
      mounting_type: String(body.mounting_type || 'Box Chamber'),
      valve_status: String(body.valve_status || ''),
      install_year: body.install_year ? Number(body.install_year) : null,
      dma_zone: String(body.dma_zone || 'DMA-01 Pusat Kota').trim(),
      condition: String(body.condition || 'Baik'),
      lat: Number(body.lat),
      lng: Number(body.lng),
      elevation_m:
        body.elevation_m !== undefined && body.elevation_m !== '' && body.elevation_m !== null
          ? Number(body.elevation_m)
          : null,
      photo_url: String(body.photo_url || ''),
      notes: String(body.notes || ''),
    };
    state.accessories.push(accessory);
    saveDb(state);
    return jsonResponse(
      { accessory, nextAccessoryCode: genNextCode(state.accessories, 'AKS') },
      201
    );
  }

  const accIdMatch = path.match(/^\/api\/accessories\/(\d+)$/);
  if (accIdMatch) {
    const id = Number(accIdMatch[1]);
    const idx = state.accessories.findIndex((a) => a.id === id);
    if (method === 'DELETE') {
      if (idx >= 0) state.accessories.splice(idx, 1);
      saveDb(state);
      return jsonResponse({
        success: true,
        nextAccessoryCode: genNextCode(state.accessories, 'AKS'),
      });
    }
    if (method === 'PUT') {
      if (idx < 0) return jsonResponse({ error: 'Aksesoris tidak ditemukan.' }, 404);
      const updated = { ...state.accessories[idx], ...body, id };
      state.accessories[idx] = updated;
      saveDb(state);
      return jsonResponse({ accessory: updated });
    }
  }

  if (path === '/api/assets/bulk-delete' && method === 'POST') {
    const pipeIds = new Set((body.pipeIds || []).map(Number));
    const accIds = new Set((body.accessoryIds || []).map(Number));
    state.pipes = state.pipes.filter((p) => !pipeIds.has(Number(p.id)));
    state.accessories = state.accessories.filter((a) => !accIds.has(Number(a.id)));
    saveDb(state);
    return jsonResponse({
      success: true,
      pipes: state.pipes,
      accessories: state.accessories,
      nextPipeCode: genNextCode(state.pipes, 'PIP'),
      nextAccessoryCode: genNextCode(state.accessories, 'AKS'),
    });
  }

  if (path === '/api/assets/bulk-restore' && method === 'POST') {
    const createdPipeIds = [];
    const createdAccessoryIds = [];
    for (const p of body.pipes || []) {
      if (!Array.isArray(p.coordinates) || p.coordinates.length < 2) continue;
      let code = String(p.code || '').trim();
      if (!code || state.pipes.some((x) => x.code === code)) {
        code = genNextCode(state.pipes, 'PIP');
      }
      const lenMap = polylineLengthMeters(p.coordinates);
      const newId = ++state.nextId;
      state.pipes.push({
        ...p,
        id: newId,
        code,
        length_map_m: lenMap,
        length_installed_m: Number(p.length_installed_m) > 0 ? Number(p.length_installed_m) : lenMap,
      });
      createdPipeIds.push(newId);
    }
    for (const a of body.accessories || []) {
      if (!Number.isFinite(Number(a.lat)) || !Number.isFinite(Number(a.lng))) continue;
      let code = String(a.code || '').trim();
      if (!code || state.accessories.some((x) => x.code === code)) {
        code = genNextCode(state.accessories, 'AKS');
      }
      const newId = ++state.nextId;
      state.accessories.push({
        ...a,
        id: newId,
        code,
        lat: Number(a.lat),
        lng: Number(a.lng),
      });
      createdAccessoryIds.push(newId);
    }
    saveDb(state);
    return jsonResponse({
      createdPipeIds,
      createdAccessoryIds,
      pipes: state.pipes,
      accessories: state.accessories,
      nextPipeCode: genNextCode(state.pipes, 'PIP'),
      nextAccessoryCode: genNextCode(state.accessories, 'AKS'),
    });
  }

  if (path === '/api/assets/bulk-update' && method === 'POST') {
    const deltaLat = Number(body.deltaLat) || 0;
    const deltaLng = Number(body.deltaLng) || 0;
    const hasDelta = Math.abs(deltaLat) > 1e-9 || Math.abs(deltaLng) > 1e-9;

    if (Array.isArray(body.pipeSnapshots)) {
      const snapMap = new Map(body.pipeSnapshots.map((s) => [Number(s.id), s]));
      state.pipes = state.pipes.map((p) => {
        const snap = snapMap.get(Number(p.id));
        if (!snap) return p;
        const coords = Array.isArray(snap.coordinates) ? snap.coordinates : p.coordinates;
        const lenMap = polylineLengthMeters(coords);
        return { ...p, ...snap, id: p.id, coordinates: coords, length_map_m: lenMap };
      });
    } else {
      const pipeSet = new Set((body.pipeIds || []).map(Number));
      const patch = body.pipePatch || {};
      state.pipes = state.pipes.map((p) => {
        if (!pipeSet.has(Number(p.id))) return p;
        const coords = hasDelta
          ? p.coordinates.map(([y, x]) => [
              Number((y + deltaLat).toFixed(7)),
              Number((x + deltaLng).toFixed(7)),
            ])
          : p.coordinates;
        const lenMap = polylineLengthMeters(coords);
        return {
          ...p,
          ...patch,
          id: p.id,
          coordinates: coords,
          length_map_m: lenMap,
          length_installed_m:
            Math.abs(p.length_installed_m - p.length_map_m) < 0.5 ? lenMap : p.length_installed_m,
        };
      });
    }

    if (Array.isArray(body.accessorySnapshots)) {
      const snapMap = new Map(body.accessorySnapshots.map((s) => [Number(s.id), s]));
      state.accessories = state.accessories.map((a) => {
        const snap = snapMap.get(Number(a.id));
        return snap ? { ...a, ...snap, id: a.id } : a;
      });
    } else {
      const accSet = new Set((body.accessoryIds || []).map(Number));
      const patch = body.accessoryPatch || {};
      state.accessories = state.accessories.map((a) => {
        if (!accSet.has(Number(a.id))) return a;
        return {
          ...a,
          ...patch,
          id: a.id,
          lat: hasDelta ? Number((a.lat + deltaLat).toFixed(7)) : a.lat,
          lng: hasDelta ? Number((a.lng + deltaLng).toFixed(7)) : a.lng,
        };
      });
    }

    saveDb(state);
    return jsonResponse({
      pipes: state.pipes,
      accessories: state.accessories,
    });
  }

  if (path === '/api/import/batch' && method === 'POST') {
    if (body.mode === 'replace') {
      state.pipes = [];
      state.accessories = [];
      if (body.settings) {
        state.settings = { ...state.settings, ...body.settings };
      }
    }
    let importedPipes = 0;
    let importedAccessories = 0;
    for (const p of body.pipes || []) {
      if (!Array.isArray(p.coordinates) || p.coordinates.length < 2) continue;
      let code = String(p.code || '').trim();
      if (!code || state.pipes.some((x) => x.code === code)) {
        code = genNextCode(state.pipes, 'PIP');
      }
      const lenMap = polylineLengthMeters(p.coordinates);
      state.pipes.push({
        ...p,
        id: ++state.nextId,
        code,
        length_map_m: lenMap,
        length_installed_m: Number(p.length_installed_m) > 0 ? Number(p.length_installed_m) : lenMap,
      });
      importedPipes++;
    }
    for (const a of body.accessories || []) {
      if (!Number.isFinite(Number(a.lat)) || !Number.isFinite(Number(a.lng))) continue;
      let code = String(a.code || '').trim();
      if (!code || state.accessories.some((x) => x.code === code)) {
        code = genNextCode(state.accessories, 'AKS');
      }
      state.accessories.push({
        ...a,
        id: ++state.nextId,
        code,
        lat: Number(a.lat),
        lng: Number(a.lng),
      });
      importedAccessories++;
    }
    saveDb(state);
    return jsonResponse({
      importedPipes,
      importedAccessories,
      pipes: state.pipes,
      accessories: state.accessories,
      settings: state.settings,
      nextPipeCode: genNextCode(state.pipes, 'PIP'),
      nextAccessoryCode: genNextCode(state.accessories, 'AKS'),
    });
  }

  if (path === '/api/admin/clear-all' && method === 'POST') {
    state.pipes = [];
    state.accessories = [];
    saveDb(state);
    return jsonResponse({
      pipes: [],
      accessories: [],
      nextPipeCode: 'PIP-001',
      nextAccessoryCode: 'AKS-001',
    });
  }

  if (path === '/api/admin/reset-sample' && method === 'POST') {
    state.pipes = [...DEFAULT_SAMPLE_PIPES];
    state.accessories = [];
    saveDb(state);
    return jsonResponse({
      pipes: state.pipes,
      accessories: state.accessories,
      nextPipeCode: genNextCode(state.pipes, 'PIP'),
      nextAccessoryCode: genNextCode(state.accessories, 'AKS'),
    });
  }

  return jsonResponse({ error: 'Endpoint tidak ditemukan' }, 404);
}

/**
 * Uses the Node/SQLite backend when available, and automatically switches to
 * client-side localStorage persistence when deployed to static hosts like GitHub Pages.
 */
export async function apiFetch(url, options) {
  if (useLocalEngine) {
    return handleLocalApi(url, options);
  }
  try {
    const res = await fetch(url, options);
    const ct = res.headers.get('content-type') || '';
    if ((res.status === 404 || res.status === 405) && !ct.includes('application/json')) {
      useLocalEngine = true;
      return handleLocalApi(url, options);
    }
    return res;
  } catch {
    useLocalEngine = true;
    return handleLocalApi(url, options);
  }
}
