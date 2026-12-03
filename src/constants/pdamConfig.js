export const PIPE_MATERIALS = [
  {
    value: 'HDPE',
    label: 'HDPE (PE-100)',
    color: '#0284c7',
    defaultPN: 'PN 10',
    defaultPos: 'Tanam Tanah',
    defaultDepth: 80,
  },
  {
    value: 'PVC',
    label: 'PVC (SNI / AW)',
    color: '#0d9488',
    defaultPN: 'S-12.5 (PN 10)',
    defaultPos: 'Tanam Tanah',
    defaultDepth: 80,
  },
  {
    value: 'GIP',
    label: 'GIP (Jembatan Pipa)',
    color: '#ea580c',
    defaultPN: 'Medium A',
    defaultPos: 'Jembatan Pipa / Crossing',
    defaultDepth: 0,
  },
];

// Standar Warna Pipa Berdasarkan Diameter (mm)
export const PIPE_DIAMETERS = [
  { mm: 25, inch: '3/4"', colorName: 'Violet', color: '#7c3aed', weight: 4, needsDarkCasing: false },
  { mm: 40, inch: '1-1/2"', colorName: 'Hijau Lime', color: '#84cc16', weight: 4.5, needsDarkCasing: true },
  { mm: 50, inch: '2"', colorName: 'Merah', color: '#ef4444', weight: 4.5, needsDarkCasing: false },
  { mm: 75, inch: '3"', colorName: 'Biru', color: '#2563eb', weight: 5, needsDarkCasing: false },
  { mm: 100, inch: '4"', colorName: 'Orange', color: '#f97316', weight: 5.5, needsDarkCasing: false },
  { mm: 150, inch: '6"', colorName: 'Hijau Tua', color: '#15803d', weight: 6, needsDarkCasing: false },
  { mm: 200, inch: '8"', colorName: 'Aqua', color: '#06b6d4', weight: 6.5, needsDarkCasing: true },
  { mm: 250, inch: '10"', colorName: 'Magenta', color: '#d946ef', weight: 7.5, needsDarkCasing: false },
  { mm: 300, inch: '12"', colorName: 'Kuning', color: '#facc15', weight: 8, needsDarkCasing: true },
];

export const NETWORK_TYPES = [
  { value: 'Transmisi Air Baku', color: '#7c3aed' },
  { value: 'Distribusi Utama (Primer)', color: '#1d4ed8' },
  { value: 'Distribusi Pembagi (Sekunder)', color: '#0284c7' },
  { value: 'Distribusi Pelayanan (Tersier)', color: '#0d9488' },
  { value: 'Jaringan Dinas / SR', color: '#64748b' },
];

export const INSTALLATION_POSITIONS = [
  'Tanam Tanah',
  'Jembatan Pipa / Crossing',
  'Ekspos / Atas Tanah',
  'Gorong-gorong / Culvert',
];

export const PIPE_CONDITIONS = [
  { value: 'Baik', color: '#16a34a', badge: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  { value: 'Rawan / Tua', color: '#d97706', badge: 'bg-amber-100 text-amber-800 border-amber-200' },
  { value: 'Rusak / Bocor', color: '#dc2626', badge: 'bg-rose-100 text-rose-800 border-rose-200' },
  { value: 'Rencana', color: '#6366f1', badge: 'bg-indigo-100 text-indigo-800 border-indigo-200' },
  { value: 'Non-Aktif', color: '#64748b', badge: 'bg-slate-200 text-slate-700 border-slate-300' },
];

export const ACCESSORY_CONDITIONS = [
  { value: 'Baik', color: '#16a34a', badge: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  { value: 'Perlu Perawatan / Macet', color: '#d97706', badge: 'bg-amber-100 text-amber-800 border-amber-200' },
  { value: 'Rusak / Bocor', color: '#dc2626', badge: 'bg-rose-100 text-rose-800 border-rose-200' },
  { value: 'Rencana', color: '#6366f1', badge: 'bg-indigo-100 text-indigo-800 border-indigo-200' },
  { value: 'Non-Aktif', color: '#64748b', badge: 'bg-slate-200 text-slate-700 border-slate-300' },
];

export const ACCESSORY_CATALOG = {
  Valve: {
    color: '#dc2626',
    items: [
      { value: 'Gate Valve', short: 'GV', color: '#dc2626' },
      { value: 'Butterfly Valve', short: 'BFV', color: '#e11d48' },
      { value: 'Air Valve', short: 'AV', color: '#0284c7' },
      { value: 'Wash Out', short: 'WO', color: '#d97706' },
      { value: 'Check Valve', short: 'CV', color: '#ea580c' },
      { value: 'PRV', short: 'PRV', color: '#9333ea' },
      { value: 'Float Valve', short: 'FV', color: '#0891b2' },
    ],
  },
  Fitting: {
    color: '#0f766e',
    items: [
      { value: 'Tee', short: 'TEE', color: '#0f766e' },
      { value: 'Cross', short: 'CRS', color: '#115e59' },
      { value: 'Bend / Elbow', short: 'BND', color: '#0d9488' },
      { value: 'Reducer', short: 'RED', color: '#059669' },
      { value: 'End Cap', short: 'DOP', color: '#475569' },
      { value: 'Gibault / Flange', short: 'FLG', color: '#334155' },
      { value: 'Clamp Saddle', short: 'CS', color: '#64748b' },
    ],
  },
  'Meter & Sensor': {
    color: '#2563eb',
    items: [
      { value: 'Water Meter Induk (DMA)', short: 'WM', color: '#1d4ed8' },
      { value: 'Flow Meter Ultrasonik', short: 'FM', color: '#2563eb' },
      { value: 'Manometer / Logger Tekanan', short: 'PT', color: '#4f46e5' },
      { value: 'Meter Pelanggan (SR)', short: 'SR', color: '#3b82f6' },
    ],
  },
  'Fasilitas Utama': {
    color: '#7c3aed',
    items: [
      { value: 'IPA / WTP', short: 'IPA', color: '#0369a1' },
      { value: 'Intake Air Baku', short: 'INT', color: '#0e7490' },
      { value: 'Reservoir', short: 'RES', color: '#1e40af' },
      { value: 'Rumah Pompa / Booster', short: 'PMP', color: '#7c3aed' },
      { value: 'Fire Hydrant', short: 'FH', color: '#b91c1c' },
      { value: 'Hidran Umum (HU)', short: 'HU', color: '#15803d' },
      { value: 'Box Chamber / Manhole', short: 'BOX', color: '#52525b' },
    ],
  },
};

export const MOUNTING_TYPES = [
  'Box Chamber',
  'Terkubur Tanah',
  'Ekspos / Atas Tanah',
  'Dalam Bangunan',
];

export const VALVE_STATUS_OPTIONS = [
  '',
  'Terbuka 100%',
  'Terbuka Sebagian',
  'Tertutup',
  'Standby',
];

export const BASEMAPS = {
  osm: {
    name: 'Peta Jalan (OSM)',
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    subdomains: 'abc',
    attribution: '&copy; OpenStreetMap contributors',
    maxZoom: 22,
    maxNativeZoom: 19,
    isDark: false,
  },
  google_hybrid: {
    name: 'Google Earth Hybrid (Satelit + Jalan)',
    url: 'https://{s}.google.com/vt/lyrs=y&hl=id&x={x}&y={y}&z={z}',
    subdomains: ['mt0', 'mt1', 'mt2', 'mt3'],
    attribution: 'Citra &copy; Google Earth / Google Maps',
    maxZoom: 22,
    maxNativeZoom: 21,
    isDark: true,
  },
  google_satellite: {
    name: 'Google Earth (Citra Satelit)',
    url: 'https://{s}.google.com/vt/lyrs=s&x={x}&y={y}&z={z}',
    subdomains: ['mt0', 'mt1', 'mt2', 'mt3'],
    attribution: 'Citra &copy; Google Earth / Google',
    maxZoom: 22,
    maxNativeZoom: 21,
    isDark: true,
  },
  google_streets: {
    name: 'Google Maps (Peta Jalan)',
    url: 'https://{s}.google.com/vt/lyrs=m&hl=id&x={x}&y={y}&z={z}',
    subdomains: ['mt0', 'mt1', 'mt2', 'mt3'],
    attribution: 'Peta &copy; Google Maps',
    maxZoom: 22,
    maxNativeZoom: 21,
    isDark: false,
  },
  satellite: {
    name: 'Citra Satelit (Esri)',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri',
    maxZoom: 22,
    maxNativeZoom: 19,
    isDark: true,
  },
  light: {
    name: 'Peta Kontras Terang',
    url: 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',
    subdomains: 'abcd',
    attribution: '&copy; OpenStreetMap &copy; CARTO',
    maxZoom: 22,
    maxNativeZoom: 20,
    isDark: false,
  },
  topo: {
    name: 'Topografi & Kontur',
    url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
    subdomains: 'abc',
    attribution: '&copy; OpenTopoMap (CC-BY-SA)',
    maxZoom: 22,
    maxNativeZoom: 17,
    isDark: false,
  },
};

export function getDiameterMeta(diameterMm) {
  const d = Number(diameterMm) || 100;
  let closest = PIPE_DIAMETERS[0];
  for (const item of PIPE_DIAMETERS) {
    if (Math.abs(item.mm - d) < Math.abs(closest.mm - d)) {
      closest = item;
    }
  }
  return closest;
}

export function getPipeColor(pipe, colorMode = 'diameter') {
  if (colorMode === 'condition') {
    return PIPE_CONDITIONS.find((c) => c.value === pipe.condition)?.color || '#2563eb';
  }
  if (colorMode === 'network_type') {
    return NETWORK_TYPES.find((n) => n.value === pipe.network_type)?.color || '#2563eb';
  }
  if (colorMode === 'material') {
    return PIPE_MATERIALS.find((m) => m.value === pipe.material)?.color || '#0284c7';
  }
  // Default: Standar Warna Diameter PDAM
  return getDiameterMeta(pipe.diameter_mm).color;
}

export function getPipeWeight(diameterMm, styleOpts = {}) {
  const scale = Number(styleOpts?.scale) > 0 ? Number(styleOpts.scale) : 1;
  const baseWeight = styleOpts?.uniform ? 4.5 : getDiameterMeta(diameterMm).weight || 5;
  return Math.max(0.8, Math.round(baseWeight * scale * 100) / 100);
}

export function getAccessoryMeta(category, subType) {
  const cat = ACCESSORY_CATALOG[category];
  if (cat) {
    const found = cat.items.find((i) => i.value === subType);
    if (found) return found;
  }
  for (const c of Object.values(ACCESSORY_CATALOG)) {
    const found = c.items.find((i) => i.value === subType);
    if (found) return found;
  }
  return {
    value: subType || 'Aksesoris',
    short: (subType || 'AKS').slice(0, 3).toUpperCase(),
    color: '#0284c7',
  };
}

export function getConditionBadgeClass(condition) {
  const all = [...PIPE_CONDITIONS, ...ACCESSORY_CONDITIONS];
  return all.find((c) => c.value === condition)?.badge || 'bg-slate-100 text-slate-700 border-slate-200';
}

export function haversineMeters(lat1, lon1, lat2, lon2) {
  const R = 6371008.8;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function polylineLengthMeters(coords) {
  if (!Array.isArray(coords) || coords.length < 2) return 0;
  let sum = 0;
  for (let i = 1; i < coords.length; i++) {
    sum += haversineMeters(coords[i - 1][0], coords[i - 1][1], coords[i][0], coords[i][1]);
  }
  return Math.round(sum * 100) / 100;
}

export function formatMeters(m) {
  const val = Number(m) || 0;
  if (val >= 1000) {
    return `${(val / 1000).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} km (${Math.round(val).toLocaleString('id-ID')} m)`;
  }
  return `${val.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} m`;
}

export function snapCoordinate(lat, lng, pipes, accessories, maxDistMeters = 18) {
  let best = { lat, lng, snapped: false, label: '' };
  let bestDist = maxDistMeters;

  for (const acc of accessories || []) {
    const d = haversineMeters(lat, lng, acc.lat, acc.lng);
    if (d < bestDist) {
      bestDist = d;
      best = { lat: acc.lat, lng: acc.lng, snapped: true, label: acc.code };
    }
  }

  for (const pipe of pipes || []) {
    const pts = pipe.coordinates || [];
    for (let i = 0; i < pts.length; i++) {
      const d = haversineMeters(lat, lng, pts[i][0], pts[i][1]);
      if (d < bestDist) {
        bestDist = d;
        best = { lat: pts[i][0], lng: pts[i][1], snapped: true, label: `Titik ${pipe.code}` };
      }
    }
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
          lat: Number(projLat.toFixed(7)),
          lng: Number(projLng.toFixed(7)),
          snapped: true,
          label: `Garis ${pipe.code}`,
        };
      }
    }
  }

  return best;
}
