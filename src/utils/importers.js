import { ACCESSORY_CATALOG, PIPE_DIAMETERS } from '../constants/pdamConfig';

function inferAccessoryCategory(subType, rawCat) {
  if (rawCat && ACCESSORY_CATALOG[rawCat]) return rawCat;
  const lower = String(subType || '').toLowerCase();
  for (const [catName, catObj] of Object.entries(ACCESSORY_CATALOG)) {
    for (const item of catObj.items) {
      if (
        item.value.toLowerCase() === lower ||
        item.short.toLowerCase() === lower ||
        lower.includes(item.value.toLowerCase())
      ) {
        return catName;
      }
    }
  }
  if (/valve|wash|prv/i.test(lower)) return 'Valve';
  if (/tee|elbow|bend|reducer|cap|dop|flange|gibault|clamp|cross/i.test(lower)) return 'Fitting';
  if (/meter|logger|manometer|sensor/i.test(lower)) return 'Meter & Sensor';
  if (/ipa|wtp|reservoir|hydrant|hidran|pompa|intake|chamber/i.test(lower)) return 'Fasilitas Utama';
  return rawCat || 'Valve';
}

function inferSubTypeFromName(nameStr) {
  const s = String(nameStr || '');
  for (const catObj of Object.values(ACCESSORY_CATALOG)) {
    for (const item of catObj.items) {
      if (s.toLowerCase().includes(item.value.toLowerCase())) {
        return item.value;
      }
    }
  }
  if (/\bgv\b/i.test(s)) return 'Gate Valve';
  if (/\bav\b/i.test(s)) return 'Air Valve';
  if (/\bwo\b/i.test(s)) return 'Wash Out';
  if (/\bprv\b/i.test(s)) return 'PRV';
  if (/\btee\b/i.test(s)) return 'Tee';
  if (/\bred\b|reducer/i.test(s)) return 'Reducer';
  if (/\belbow\b|\bbend\b/i.test(s)) return 'Bend / Elbow';
  if (/\bdop\b|end\s*cap/i.test(s)) return 'End Cap';
  if (/hydrant|hidran/i.test(s)) return 'Fire Hydrant';
  if (/reservoir/i.test(s)) return 'Reservoir';
  if (/\bipa\b|\bwtp\b/i.test(s)) return 'IPA / WTP';
  if (/meter/i.test(s)) return 'Water Meter Induk (DMA)';
  return 'Gate Valve';
}

function inferMaterialFromText(text) {
  const s = String(text || '').toUpperCase();
  if (s.includes('GIP') || s.includes('GALVAN')) return 'GIP';
  if (s.includes('PVC')) return 'PVC';
  if (s.includes('HDPE') || s.includes('PE-100') || s.includes('PE100')) return 'HDPE';
  return '';
}

function inferDiameterFromText(text) {
  const s = String(text || '');
  const m = s.match(/(?:Ø|dia(?:meter)?\.?\s*|dn\s*)(\d{2,4})\s*(?:mm)?/i) || s.match(/\b(\d{2,3})\s*mm\b/i);
  if (m) {
    const val = Number(m[1]);
    if (val >= 15 && val <= 2000) return val;
  }
  for (const d of PIPE_DIAMETERS) {
    if (new RegExp(`\\b${d.mm}\\b`).test(s)) return d.mm;
  }
  return null;
}

function normalizePipeProps(props, coords, fallbackZone = '') {
  const rawName = String(
    props.name || props.nama || props.nama_ruas || props.Name || props.NAMA || ''
  ).trim();
  const codeMatch = rawName.match(/^(PIP-\d+)\s*[-–:]\s*(.+)$/i);
  const code = String(props.code || props.kode || (codeMatch ? codeMatch[1].toUpperCase() : '')).trim();
  const cleanName = codeMatch ? codeMatch[2].trim() : rawName;

  const material =
    String(props.material || props.jenis_pipa || props.MATERIAL || '').trim() ||
    inferMaterialFromText(rawName) ||
    'HDPE';

  const diameter_mm =
    Number(props.diameter_mm || props.diameter || props.DIAMETER || 0) ||
    inferDiameterFromText(rawName) ||
    100;

  return {
    code,
    name: cleanName || `Ruas Pipa ${material} Ø${diameter_mm}`,
    network_type: String(
      props.network_type || props.fungsi || props.jaringan || 'Distribusi Pembagi (Sekunder)'
    ),
    material,
    diameter_mm,
    pressure_class: String(props.pressure_class || props.pn || 'PN 10'),
    length_installed_m:
      props.length_installed_m !== undefined && props.length_installed_m !== ''
        ? Number(props.length_installed_m)
        : props.panjang
          ? Number(props.panjang)
          : undefined,
    depth_cm:
      props.depth_cm !== undefined && props.depth_cm !== ''
        ? Number(props.depth_cm)
        : props.kedalaman !== undefined
          ? Number(props.kedalaman)
          : 80,
    installation_pos: String(props.installation_pos || props.posisi || 'Tanam Tanah'),
    install_year: props.install_year || props.tahun ? Number(props.install_year || props.tahun) : null,
    dma_zone: String(
      props.dma_zone || props.zona || props.dma || fallbackZone || 'DMA-01 Pusat Kota'
    ).trim(),
    condition: String(props.condition || props.kondisi || 'Baik'),
    photo_url: String(props.photo_url || ''),
    notes: String(props.notes || props.keterangan || ''),
    coordinates: coords,
  };
}

function normalizeAccessoryProps(props, lat, lng, elevation_m = null, fallbackZone = '') {
  const rawName = String(props.name || props.nama || props.Name || props.NAMA || '').trim();
  // Match pattern like "AKS-005 - Gate Valve (Gate Valve Isolasi)" or "AKS-005 - Gate Valve"
  const kmlTitleMatch = rawName.match(/^(AKS-\d+)\s*[-–:]\s*([^(]+?)(?:\s*\((.+)\))?$/i);
  const code = String(
    props.code || props.kode || (kmlTitleMatch ? kmlTitleMatch[1].toUpperCase() : '')
  ).trim();

  const sub_type = String(
    props.sub_type ||
      props.jenis ||
      (kmlTitleMatch ? kmlTitleMatch[2].trim() : '') ||
      inferSubTypeFromName(rawName)
  ).trim();

  const category = inferAccessoryCategory(sub_type, props.category || props.kategori);
  const cleanName = kmlTitleMatch ? (kmlTitleMatch[3] || kmlTitleMatch[2]).trim() : rawName;
  const diameter_mm =
    Number(props.diameter_mm || props.diameter || 0) ||
    inferDiameterFromText(props.size_spec || rawName) ||
    100;

  return {
    code,
    name: cleanName || `${sub_type} Ø${diameter_mm}`,
    category,
    sub_type,
    size_spec: String(props.size_spec || props.ukuran || `Ø ${diameter_mm} mm`),
    diameter_mm,
    brand_material: String(props.brand_material || props.merek || ''),
    mounting_type: String(props.mounting_type || props.posisi || 'Box Chamber'),
    valve_status: String(props.valve_status || (category === 'Valve' ? 'Terbuka 100%' : '')),
    install_year: props.install_year || props.tahun ? Number(props.install_year || props.tahun) : null,
    dma_zone: String(
      props.dma_zone || props.zona || props.dma || fallbackZone || 'DMA-01 Pusat Kota'
    ).trim(),
    condition: String(props.condition || props.kondisi || 'Baik'),
    lat: Number(lat),
    lng: Number(lng),
    elevation_m:
      elevation_m !== null && elevation_m !== undefined && Number.isFinite(Number(elevation_m))
        ? Number(elevation_m)
        : props.elevation_m !== undefined && props.elevation_m !== null && props.elevation_m !== ''
          ? Number(props.elevation_m)
          : null,
    photo_url: String(props.photo_url || ''),
    notes: String(props.notes || props.keterangan || ''),
  };
}

function parseGeoJsonFeatures(features) {
  const pipes = [];
  const accessories = [];

  function processGeometry(geom, props) {
    if (!geom) return;
    if (geom.type === 'GeometryCollection' && Array.isArray(geom.geometries)) {
      for (const g of geom.geometries) processGeometry(g, props);
      return;
    }
    if (geom.type === 'LineString' || geom.type === 'MultiLineString') {
      const lines = geom.type === 'LineString' ? [geom.coordinates] : geom.coordinates;
      for (const line of lines) {
        if (!Array.isArray(line) || line.length < 2) continue;
        const coords = line
          .filter((pt) => Array.isArray(pt) && pt.length >= 2)
          .map((pt) => [Number(pt[1]), Number(pt[0])])
          .filter(([lat, lng]) => Number.isFinite(lat) && Number.isFinite(lng));
        if (coords.length >= 2) {
          pipes.push(normalizePipeProps(props, coords));
        }
      }
    } else if (geom.type === 'Point' || geom.type === 'MultiPoint') {
      const pts = geom.type === 'Point' ? [geom.coordinates] : geom.coordinates;
      for (const pt of pts) {
        if (!Array.isArray(pt) || pt.length < 2) continue;
        const lng = Number(pt[0]);
        const lat = Number(pt[1]);
        const elev = pt.length >= 3 && Number.isFinite(Number(pt[2])) ? Number(pt[2]) : null;
        if (Number.isFinite(lat) && Number.isFinite(lng)) {
          accessories.push(normalizeAccessoryProps(props, lat, lng, elev));
        }
      }
    }
  }

  for (const feat of features) {
    if (!feat) continue;
    processGeometry(feat.geometry, feat.properties || {});
  }

  return { pipes, accessories };
}

export function parseJsonOrGeoJsonText(text) {
  const data = JSON.parse(text);

  // Case 1: Native SIJARING PDAM Project JSON ({ pipes: [...], accessories: [...], settings?: {...} })
  if (
    data &&
    typeof data === 'object' &&
    !Array.isArray(data) &&
    (Array.isArray(data.pipes) || Array.isArray(data.accessories))
  ) {
    const pipes = (data.pipes || [])
      .filter((p) => Array.isArray(p?.coordinates) && p.coordinates.length >= 2)
      .map((p) => normalizePipeProps(p, p.coordinates));
    const accessories = (data.accessories || [])
      .filter((a) => Number.isFinite(Number(a?.lat)) && Number.isFinite(Number(a?.lng)))
      .map((a) => normalizeAccessoryProps(a, Number(a.lat), Number(a.lng), a.elevation_m));

    return {
      formatLabel: 'JSON Proyek SIJARING',
      pipes,
      accessories,
      settings: data.settings || data.metadata || null,
    };
  }

  // Case 2: Standard GeoJSON FeatureCollection or single Feature
  if (data?.type === 'FeatureCollection' && Array.isArray(data.features)) {
    const { pipes, accessories } = parseGeoJsonFeatures(data.features);
    return {
      formatLabel: 'GeoJSON FeatureCollection',
      pipes,
      accessories,
      settings: data.metadata?.organization
        ? {
            org_name: data.metadata.organization,
            unit_name: data.metadata.unit || '',
          }
        : null,
    };
  }

  if (data?.type === 'Feature') {
    const { pipes, accessories } = parseGeoJsonFeatures([data]);
    return {
      formatLabel: 'GeoJSON Feature',
      pipes,
      accessories,
      settings: null,
    };
  }

  // Case 3: Plain array of features or pipe objects
  if (Array.isArray(data)) {
    if (data[0]?.type === 'Feature') {
      const { pipes, accessories } = parseGeoJsonFeatures(data);
      return { formatLabel: 'JSON Daftar Fitur', pipes, accessories, settings: null };
    }
    const pipes = data
      .filter((p) => Array.isArray(p?.coordinates) && p.coordinates.length >= 2)
      .map((p) => normalizePipeProps(p, p.coordinates));
    const accessories = data
      .filter((a) => Number.isFinite(Number(a?.lat)) && Number.isFinite(Number(a?.lng)))
      .map((a) => normalizeAccessoryProps(a, Number(a.lat), Number(a.lng), a.elevation_m));
    return { formatLabel: 'JSON Array Aset', pipes, accessories, settings: null };
  }

  throw new Error('Struktur file JSON / GeoJSON tidak dikenali.');
}

function parseKmlDescriptionProps(descHtml) {
  const result = {};
  if (!descHtml) return result;
  const lines = String(descHtml)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/tr>/gi, '\n')
    .replace(/<\/td>\s*<td[^>]*>/gi, ': ')
    .replace(/<[^>]+>/g, '')
    .split('\n');

  for (const rawLine of lines) {
    const idx = rawLine.indexOf(':');
    if (idx <= 0) continue;
    const key = rawLine.slice(0, idx).trim().toLowerCase();
    const val = rawLine.slice(idx + 1).trim();
    if (!val || val === '-') continue;

    if (key.includes('kode')) result.code = val;
    else if (key.includes('fungsi')) result.network_type = val;
    else if (key.includes('material & diameter')) {
      result.material = inferMaterialFromText(val) || 'HDPE';
      const d = inferDiameterFromText(val);
      if (d) result.diameter_mm = d;
      const pnMatch = val.match(/\(([^)]+)\)/);
      if (pnMatch) result.pressure_class = pnMatch[1].trim();
    } else if (key.includes('panjang')) {
      const n = parseFloat(val.replace(',', '.'));
      if (Number.isFinite(n)) result.length_installed_m = n;
    } else if (key.includes('zona') || key.includes('dma')) result.dma_zone = val;
    else if (key.includes('tahun')) {
      const y = parseInt(val, 10);
      if (Number.isFinite(y)) result.install_year = y;
    } else if (key.includes('kondisi')) result.condition = val;
    else if (key.includes('catatan') || key.includes('keterangan')) result.notes = val;
    else if (key.includes('kategori')) {
      const parts = val.split('-').map((s) => s.trim());
      if (parts[0]) result.category = parts[0];
      if (parts[1]) result.sub_type = parts[1];
    } else if (key.includes('ukuran')) result.size_spec = val;
    else if (key.includes('merek')) result.brand_material = val;
    else if (key.includes('posisi')) result.mounting_type = val;
    else if (key.includes('status valve')) result.valve_status = val;
  }
  return result;
}

function parseKmlCoordinatesString(coordText) {
  if (!coordText) return [];
  const tokens = String(coordText)
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const pts = [];
  for (const tok of tokens) {
    const parts = tok.split(',');
    if (parts.length < 2) continue;
    const lng = Number(parts[0]);
    const lat = Number(parts[1]);
    const alt =
      parts.length >= 3 && parts[2] !== '' && Number.isFinite(Number(parts[2]))
        ? Number(parts[2])
        : null;
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      pts.push({ lat, lng, alt });
    }
  }
  return pts;
}

function getDirectChildText(el, localTagName) {
  for (const child of Array.from(el.children || [])) {
    if (child.localName === localTagName) {
      return (child.textContent || '').trim();
    }
  }
  return '';
}

export function parseKmlText(xmlText) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'text/xml');
  const parseErr = doc.getElementsByTagName('parsererror');
  if (parseErr && parseErr.length > 0) {
    throw new Error('Format XML / KML tidak valid atau rusak.');
  }

  const pipes = [];
  const accessories = [];

  const placemarks = Array.from(doc.getElementsByTagNameNS('*', 'Placemark'));
  for (const pm of placemarks) {
    const name = getDirectChildText(pm, 'name');
    const description = getDirectChildText(pm, 'description');

    // Check parent Folder name as optional DMA zone hint
    let folderHint = '';
    let parent = pm.parentElement;
    while (parent) {
      if (parent.localName === 'Folder') {
        const fn = getDirectChildText(parent, 'name');
        if (fn && !/jaringan pipa|aksesoris|fasilitas/i.test(fn)) {
          folderHint = fn;
          break;
        }
      }
      parent = parent.parentElement;
    }

    const props = {
      ...parseKmlDescriptionProps(description),
    };
    if (name) props.name = name;

    // ExtendedData > Data & SimpleData override description heuristics cleanly
    const dataEls = Array.from(pm.getElementsByTagNameNS('*', 'Data'));
    for (const dEl of dataEls) {
      const key = dEl.getAttribute('name');
      const valEl = Array.from(dEl.children || []).find((c) => c.localName === 'value');
      const val = valEl ? valEl.textContent.trim() : dEl.textContent.trim();
      if (key && val !== '') props[key] = val;
    }

    const simpleDataEls = Array.from(pm.getElementsByTagNameNS('*', 'SimpleData'));
    for (const sEl of simpleDataEls) {
      const key = sEl.getAttribute('name');
      const val = (sEl.textContent || '').trim();
      if (key && val !== '') props[key] = val;
    }

    const lineEls = Array.from(pm.getElementsByTagNameNS('*', 'LineString'));
    for (const ls of lineEls) {
      const coordEl = Array.from(ls.getElementsByTagNameNS('*', 'coordinates'))[0];
      const parsedPts = parseKmlCoordinatesString(coordEl?.textContent);
      if (parsedPts.length >= 2) {
        const latLngs = parsedPts.map((p) => [p.lat, p.lng]);
        pipes.push(normalizePipeProps(props, latLngs, folderHint));
      }
    }

    const pointEls = Array.from(pm.getElementsByTagNameNS('*', 'Point'));
    for (const ptEl of pointEls) {
      const coordEl = Array.from(ptEl.getElementsByTagNameNS('*', 'coordinates'))[0];
      const parsedPts = parseKmlCoordinatesString(coordEl?.textContent);
      if (parsedPts.length >= 1) {
        const p0 = parsedPts[0];
        const elev = p0.alt !== null && p0.alt !== 0 ? p0.alt : null;
        accessories.push(normalizeAccessoryProps(props, p0.lat, p0.lng, elev, folderHint));
      }
    }
  }

  return {
    formatLabel: 'Google Earth KML',
    pipes,
    accessories,
    settings: null,
  };
}

export async function parseImportFile(file) {
  if (!file) throw new Error('Tidak ada file yang dipilih.');
  const text = await file.text();
  const trimmed = text.trim();
  const ext = (file.name.split('.').pop() || '').toLowerCase();

  if (ext === 'kml' || trimmed.startsWith('<?xml') || trimmed.startsWith('<kml')) {
    return parseKmlText(trimmed);
  }
  return parseJsonOrGeoJsonText(trimmed);
}
