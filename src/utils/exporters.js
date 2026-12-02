import * as XLSX from 'xlsx';
import { getPipeColor, getDiameterMeta, getAccessoryMeta } from '../constants/pdamConfig';

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function sanitizeBaseName(name, fallback) {
  const cleaned = String(name || '')
    .trim()
    .replace(/\.(json|geojson|kml|xlsx)$/i, '')
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '_')
    .trim();
  return cleaned || fallback;
}

/**
 * Opens the native OS "Save As" dialog via File System Access API when supported,
 * falling back cleanly to browser download with the chosen filename.
 */
export async function saveTextFileAs(content, suggestedFilename, mimeType, pickerTypes) {
  const blob = new Blob([content], { type: mimeType });

  if (typeof window !== 'undefined' && typeof window.showSaveFilePicker === 'function') {
    try {
      const handle = await window.showSaveFilePicker({
        suggestedName: suggestedFilename,
        types: pickerTypes,
      });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return { saved: true, filename: handle.name || suggestedFilename, usedNativePicker: true };
    } catch (err) {
      if (err?.name === 'AbortError') {
        return { saved: false, cancelled: true };
      }
      // If embedded webview blocks showSaveFilePicker (SecurityError), fall back to download
    }
  }

  triggerDownload(blob, suggestedFilename);
  return { saved: true, filename: suggestedFilename, usedNativePicker: false };
}

function escapeXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildExtendedDataXml(entries) {
  const items = Object.entries(entries)
    .filter(([, val]) => val !== undefined && val !== null && String(val) !== '')
    .map(
      ([key, val]) =>
        `          <Data name="${escapeXml(key)}"><value>${escapeXml(val)}</value></Data>`
    )
    .join('\n');
  return items ? `        <ExtendedData>\n${items}\n        </ExtendedData>` : '';
}

// Convert #RRGGBB hex to KML aabbggrr hex
function hexToKmlColor(hex, alpha = 'ff') {
  const clean = String(hex || '#0284c7').replace('#', '');
  if (clean.length !== 6) return `${alpha}c78402`;
  const r = clean.slice(0, 2);
  const g = clean.slice(2, 4);
  const b = clean.slice(4, 6);
  return `${alpha}${b}${g}${r}`;
}

export async function exportToJSON(pipes, accessories, settings, customBaseName) {
  const dateStr = new Date().toISOString().slice(0, 10);
  const base = sanitizeBaseName(customBaseName, `SIJARING_PDAM_${dateStr}`);
  const filename = `${base}.json`;

  const payload = {
    format: 'sijaring-pdam-project',
    version: '1.0',
    exported_at: new Date().toISOString(),
    settings: {
      org_name: settings?.org_name || 'PDAM',
      unit_name: settings?.unit_name || '',
      default_lat: settings?.default_lat || '-6.9147',
      default_lng: settings?.default_lng || '107.6098',
      default_zoom: settings?.default_zoom || '15',
    },
    summary: {
      pipe_count: pipes.length,
      accessory_count: accessories.length,
    },
    pipes,
    accessories,
  };

  return saveTextFileAs(
    JSON.stringify(payload, null, 2),
    filename,
    'application/json;charset=utf-8',
    [
      {
        description: 'File JSON Proyek SIJARING PDAM (.json)',
        accept: { 'application/json': ['.json'] },
      },
    ]
  );
}

export async function exportToGeoJSON(pipes, accessories, settings, customBaseName) {
  const dateStr = new Date().toISOString().slice(0, 10);
  const base = sanitizeBaseName(customBaseName, `Inventaris_PDAM_${dateStr}`);
  const filename = `${base}.geojson`;

  const features = [];

  for (const p of pipes) {
    if (!Array.isArray(p.coordinates) || p.coordinates.length < 2) continue;
    features.push({
      type: 'Feature',
      properties: {
        asset_class: 'pipe',
        code: p.code,
        name: p.name,
        dma_zone: p.dma_zone,
        network_type: p.network_type,
        material: p.material,
        diameter_mm: p.diameter_mm,
        pressure_class: p.pressure_class,
        length_installed_m: p.length_installed_m,
        length_map_m: p.length_map_m,
        depth_cm: p.depth_cm,
        installation_pos: p.installation_pos,
        install_year: p.install_year,
        condition: p.condition,
        standard_color_name: getDiameterMeta(p.diameter_mm).colorName,
        notes: p.notes,
        stroke: getPipeColor(p, 'diameter'),
        'stroke-width': 4,
      },
      geometry: {
        type: 'LineString',
        coordinates: p.coordinates.map(([lat, lng]) => [lng, lat]),
      },
    });
  }

  for (const a of accessories) {
    const meta = getAccessoryMeta(a.category, a.sub_type);
    features.push({
      type: 'Feature',
      properties: {
        asset_class: 'accessory',
        code: a.code,
        name: a.name,
        dma_zone: a.dma_zone,
        category: a.category,
        sub_type: a.sub_type,
        size_spec: a.size_spec,
        diameter_mm: a.diameter_mm,
        brand_material: a.brand_material,
        mounting_type: a.mounting_type,
        valve_status: a.valve_status,
        install_year: a.install_year,
        condition: a.condition,
        elevation_m: a.elevation_m,
        notes: a.notes,
        'marker-color': meta.color,
        'marker-symbol': meta.short,
      },
      geometry: {
        type: 'Point',
        coordinates:
          a.elevation_m !== null && a.elevation_m !== undefined
            ? [a.lng, a.lat, a.elevation_m]
            : [a.lng, a.lat],
      },
    });
  }

  const collection = {
    type: 'FeatureCollection',
    name: base,
    metadata: {
      organization: settings?.org_name || 'PDAM',
      unit: settings?.unit_name || '',
      exported_at: new Date().toISOString(),
    },
    features,
  };

  return saveTextFileAs(
    JSON.stringify(collection, null, 2),
    filename,
    'application/geo+json;charset=utf-8',
    [
      {
        description: 'File Peta GeoJSON (.geojson / .json)',
        accept: { 'application/geo+json': ['.geojson', '.json'] },
      },
    ]
  );
}

export async function exportToKML(pipes, accessories, settings, customBaseName) {
  const dateStr = new Date().toISOString().slice(0, 10);
  const base = sanitizeBaseName(customBaseName, `Inventaris_PDAM_${dateStr}`);
  const filename = `${base}.kml`;
  const docTitle = `${settings?.org_name || 'PDAM'} - ${settings?.unit_name || 'Inventaris Jaringan'}`;

  const pipePlacemarks = pipes
    .filter((p) => Array.isArray(p.coordinates) && p.coordinates.length >= 2)
    .map((p) => {
      const kmlColor = hexToKmlColor(getPipeColor(p, 'diameter'), 'ff');
      const coordStr = p.coordinates.map(([lat, lng]) => `${lng},${lat},0`).join(' ');
      const extData = buildExtendedDataXml({
        asset_class: 'pipe',
        code: p.code,
        name: p.name,
        network_type: p.network_type,
        material: p.material,
        diameter_mm: p.diameter_mm,
        pressure_class: p.pressure_class,
        length_installed_m: p.length_installed_m,
        depth_cm: p.depth_cm,
        installation_pos: p.installation_pos,
        install_year: p.install_year,
        dma_zone: p.dma_zone,
        condition: p.condition,
        notes: p.notes,
      });
      return `
      <Placemark>
        <name>${escapeXml(`${p.code} - ${p.name}`)}</name>
        <description><![CDATA[
          <b>Kode Ruas:</b> ${escapeXml(p.code)}<br/>
          <b>Fungsi:</b> ${escapeXml(p.network_type)}<br/>
          <b>Material & Diameter:</b> ${escapeXml(p.material)} Ø ${p.diameter_mm} mm (${escapeXml(p.pressure_class)})<br/>
          <b>Panjang Terpasang:</b> ${p.length_installed_m} m<br/>
          <b>Zona DMA:</b> ${escapeXml(p.dma_zone)}<br/>
          <b>Tahun Pasang:</b> ${p.install_year || '-'}<br/>
          <b>Kondisi:</b> ${escapeXml(p.condition)}<br/>
          <b>Catatan:</b> ${escapeXml(p.notes || '-')}
        ]]></description>
${extData}
        <Style>
          <LineStyle>
            <color>${kmlColor}</color>
            <width>4</width>
          </LineStyle>
        </Style>
        <LineString>
          <tessellate>1</tessellate>
          <coordinates>${coordStr}</coordinates>
        </LineString>
      </Placemark>`;
    })
    .join('\n');

  const accPlacemarks = accessories
    .map((a) => {
      const meta = getAccessoryMeta(a.category, a.sub_type);
      const kmlColor = hexToKmlColor(meta.color, 'ff');
      const extData = buildExtendedDataXml({
        asset_class: 'accessory',
        code: a.code,
        name: a.name,
        category: a.category,
        sub_type: a.sub_type,
        size_spec: a.size_spec,
        diameter_mm: a.diameter_mm,
        brand_material: a.brand_material,
        mounting_type: a.mounting_type,
        valve_status: a.valve_status,
        install_year: a.install_year,
        dma_zone: a.dma_zone,
        condition: a.condition,
        elevation_m: a.elevation_m,
        notes: a.notes,
      });
      return `
      <Placemark>
        <name>${escapeXml(`${a.code} - ${a.sub_type} (${a.name})`)}</name>
        <description><![CDATA[
          <b>Kode Aset:</b> ${escapeXml(a.code)}<br/>
          <b>Kategori / Jenis:</b> ${escapeXml(a.category)} - ${escapeXml(a.sub_type)}<br/>
          <b>Ukuran:</b> ${escapeXml(a.size_spec || `Ø ${a.diameter_mm} mm`)}<br/>
          <b>Merek / Material:</b> ${escapeXml(a.brand_material || '-')}<br/>
          <b>Posisi Pasang:</b> ${escapeXml(a.mounting_type)}<br/>
          <b>Status Valve:</b> ${escapeXml(a.valve_status || '-')}<br/>
          <b>Zona DMA:</b> ${escapeXml(a.dma_zone)}<br/>
          <b>Kondisi:</b> ${escapeXml(a.condition)}<br/>
          <b>Koordinat:</b> ${a.lat}, ${a.lng}<br/>
          <b>Catatan:</b> ${escapeXml(a.notes || '-')}
        ]]></description>
${extData}
        <Style>
          <IconStyle>
            <color>${kmlColor}</color>
            <scale>1.0</scale>
          </IconStyle>
        </Style>
        <Point>
          <coordinates>${a.lng},${a.lat},${a.elevation_m || 0}</coordinates>
        </Point>
      </Placemark>`;
    })
    .join('\n');

  const kml = `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>${escapeXml(docTitle)}</name>
    <Folder>
      <name>Jaringan Pipa (${pipes.length} Ruas)</name>
      ${pipePlacemarks}
    </Folder>
    <Folder>
      <name>Aksesoris &amp; Fasilitas (${accessories.length} Titik)</name>
      ${accPlacemarks}
    </Folder>
  </Document>
</kml>`;

  return saveTextFileAs(
    kml,
    filename,
    'application/vnd.google-earth.kml+xml;charset=utf-8',
    [
      {
        description: 'File Google Earth KML (.kml)',
        accept: { 'application/vnd.google-earth.kml+xml': ['.kml'] },
      },
    ]
  );
}

export function exportToExcel(pipes, accessories, settings) {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Rekapitulasi Aset
  const totalLen = pipes.reduce((s, p) => s + (Number(p.length_installed_m) || 0), 0);
  const byMatDiaMap = new Map();
  for (const p of pipes) {
    const key = `${p.material}||${p.diameter_mm}`;
    const cur = byMatDiaMap.get(key) || {
      material: p.material,
      diameter_mm: p.diameter_mm,
      ruas: 0,
      panjang_m: 0,
    };
    cur.ruas += 1;
    cur.panjang_m += Number(p.length_installed_m) || 0;
    byMatDiaMap.set(key, cur);
  }
  const matDiaRows = Array.from(byMatDiaMap.values()).sort(
    (a, b) => a.material.localeCompare(b.material) || a.diameter_mm - b.diameter_mm
  );

  const byAccTypeMap = new Map();
  for (const a of accessories) {
    const key = `${a.category}||${a.sub_type}`;
    const cur = byAccTypeMap.get(key) || {
      category: a.category,
      sub_type: a.sub_type,
      total: 0,
      baik: 0,
      perhatian: 0,
    };
    cur.total += 1;
    if (a.condition === 'Baik') cur.baik += 1;
    else cur.perhatian += 1;
    byAccTypeMap.set(key, cur);
  }
  const accSummaryRows = Array.from(byAccTypeMap.values());

  const summaryAoA = [
    ['LAPORAN INVENTARIS JARINGAN PIPA DAN AKSESORIS AIR BERSIH / PDAM'],
    ['Instansi / PDAM', settings?.org_name || '-'],
    ['Unit / Cabang', settings?.unit_name || '-'],
    ['Tanggal Unduh', new Date().toLocaleString('id-ID')],
    ['Total Panjang Pipa (m)', Math.round(totalLen * 100) / 100],
    ['Total Ruas Pipa', pipes.length],
    ['Total Titik Aksesoris & Fasilitas', accessories.length],
    [],
    ['A. REKAPITULASI PANJANG PIPA PER MATERIAL & DIAMETER'],
    ['Material Pipa', 'Diameter (mm)', 'Jumlah Ruas', 'Total Panjang Terpasang (m)', 'Persentase (%)'],
    ...matDiaRows.map((r) => [
      r.material,
      r.diameter_mm,
      r.ruas,
      Math.round(r.panjang_m * 100) / 100,
      totalLen > 0 ? Number(((r.panjang_m / totalLen) * 100).toFixed(2)) : 0,
    ]),
    [],
    ['B. REKAPITULASI AKSESORIS, VALVE, & FASILITAS'],
    ['Kategori', 'Jenis Komponen', 'Total Unit', 'Kondisi Baik', 'Perlu Perhatian / Rencana'],
    ...accSummaryRows.map((r) => [r.category, r.sub_type, r.total, r.baik, r.perhatian]),
  ];

  const wsSummary = XLSX.utils.aoa_to_sheet(summaryAoA);
  wsSummary['!cols'] = [{ wch: 28 }, { wch: 26 }, { wch: 16 }, { wch: 26 }, { wch: 22 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Rekapitulasi Aset');

  // Sheet 2: Daftar Pipa
  const pipeRows = pipes.map((p, idx) => ({
    No: idx + 1,
    'Kode Ruas': p.code,
    'Nama Ruas / Jalan': p.name,
    'Wilayah / DMA': p.dma_zone,
    'Fungsi Jaringan': p.network_type,
    Material: p.material,
    'Diameter (mm)': p.diameter_mm,
    'Kelas Tekanan': p.pressure_class,
    'Panjang Terpasang (m)': p.length_installed_m,
    'Panjang Ukur Peta (m)': p.length_map_m,
    'Posisi Pipa': p.installation_pos,
    'Kedalaman (cm)': p.depth_cm,
    'Tahun Pasang': p.install_year || '',
    Kondisi: p.condition,
    'Jumlah Titik Koordinat': p.coordinates?.length || 0,
    Catatan: p.notes || '',
  }));
  const wsPipes = XLSX.utils.json_to_sheet(pipeRows);
  XLSX.utils.book_append_sheet(wb, wsPipes, 'Data Jaringan Pipa');

  // Sheet 3: Daftar Aksesoris
  const accRows = accessories.map((a, idx) => ({
    No: idx + 1,
    'Kode Aset': a.code,
    'Nama Aset / Lokasi': a.name,
    'Wilayah / DMA': a.dma_zone,
    Kategori: a.category,
    'Jenis Komponen': a.sub_type,
    'Spesifikasi Ukuran': a.size_spec,
    'Diameter (mm)': a.diameter_mm,
    'Merek / Material': a.brand_material,
    'Posisi Pasang': a.mounting_type,
    'Status Valve': a.valve_status,
    'Tahun Pasang': a.install_year || '',
    Kondisi: a.condition,
    Latitude: a.lat,
    Longitude: a.lng,
    'Elevasi (mdpl)': a.elevation_m ?? '',
    Catatan: a.notes || '',
  }));
  const wsAcc = XLSX.utils.json_to_sheet(accRows);
  XLSX.utils.book_append_sheet(wb, wsAcc, 'Data Aksesoris & Valve');

  XLSX.writeFile(wb, `Laporan_Inventaris_PDAM_${new Date().toISOString().slice(0, 10)}.xlsx`);
}
