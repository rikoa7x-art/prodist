import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, '..', 'data');
export const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'pdam_inventory.sqlite');
export const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS pipes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    network_type TEXT NOT NULL DEFAULT 'Distribusi Pembagi (Sekunder)',
    material TEXT NOT NULL DEFAULT 'HDPE',
    diameter_mm REAL NOT NULL DEFAULT 100,
    pressure_class TEXT DEFAULT 'PN 10',
    length_map_m REAL NOT NULL DEFAULT 0,
    length_installed_m REAL NOT NULL DEFAULT 0,
    depth_cm REAL DEFAULT 80,
    installation_pos TEXT DEFAULT 'Tanam Tanah',
    install_year INTEGER,
    dma_zone TEXT DEFAULT 'DMA-01 Pusat',
    condition TEXT NOT NULL DEFAULT 'Baik',
    coordinates_json TEXT NOT NULL,
    photo_url TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    created_at TEXT DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS accessories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'Valve',
    sub_type TEXT NOT NULL DEFAULT 'Gate Valve',
    size_spec TEXT DEFAULT '',
    diameter_mm REAL DEFAULT 100,
    brand_material TEXT DEFAULT '',
    mounting_type TEXT DEFAULT 'Box Chamber',
    valve_status TEXT DEFAULT '',
    install_year INTEGER,
    dma_zone TEXT DEFAULT 'DMA-01 Pusat',
    condition TEXT NOT NULL DEFAULT 'Baik',
    lat REAL NOT NULL,
    lng REAL NOT NULL,
    elevation_m REAL,
    photo_url TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    created_at TEXT DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`);

export function haversineDistanceMeters(lat1, lon1, lat2, lon2) {
  const R = 6371008.8;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function computePolylineLengthMeters(coords) {
  if (!Array.isArray(coords) || coords.length < 2) return 0;
  let total = 0;
  for (let i = 1; i < coords.length; i++) {
    total += haversineDistanceMeters(coords[i - 1][0], coords[i - 1][1], coords[i][0], coords[i][1]);
  }
  return Math.round(total * 100) / 100;
}

export function generateNextCode(table, prefix) {
  const rows = db.prepare(`SELECT code FROM ${table} WHERE code LIKE ?`).all(`${prefix}-%`);
  let maxNum = 0;
  for (const r of rows) {
    const match = String(r.code).match(/(\d+)$/);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `${prefix}-${String(maxNum + 1).padStart(3, '0')}`;
}

export function getSettings() {
  const rows = db.prepare('SELECT key, value FROM app_settings').all();
  const defaults = {
    org_name: 'Perumda Air Minum Tirta Rangga Subang',
    unit_name: 'Cabang Pelayanan Utama',
    default_lat: '-6.9147',
    default_lng: '107.6098',
    default_zoom: '15',
  };
  for (const row of rows) {
    defaults[row.key] = row.value;
  }
  return defaults;
}

export function seedSampleData(force = false) {
  const seededRow = db.prepare("SELECT value FROM app_settings WHERE key = 'initial_seeded'").get();
  if (seededRow && !force) return false;

  if (force) {
    db.exec('DELETE FROM pipes; DELETE FROM accessories;');
  }

  const pipeCount = db.prepare('SELECT COUNT(*) as cnt FROM pipes').get().cnt;
  if (pipeCount > 0 && !force) return false;

  // Connected realistic PDAM network sample (around central urban streets)
  const samplePipes = [
    {
      code: 'PIP-001',
      name: 'Transmisi IPA Cisangkuy - Reservoir Utama',
      network_type: 'Transmisi Air Baku',
      material: 'HDPE',
      diameter_mm: 300,
      pressure_class: 'PN 12.5',
      depth_cm: 140,
      installation_pos: 'Tanam Tanah',
      install_year: 2018,
      dma_zone: 'Transmisi Induk',
      condition: 'Baik',
      coords: [
        [-6.9102, 107.6062],
        [-6.9116, 107.6075],
        [-6.9130, 107.6088],
      ],
      notes: 'Jalur pipa induk HDPE Ø300 mm (Kuning) dari IPA menuju Reservoir Distribusi.',
    },
    {
      code: 'PIP-002',
      name: 'Jaringan Primer Jl. Merdeka Utama',
      network_type: 'Distribusi Utama (Primer)',
      material: 'HDPE',
      diameter_mm: 250,
      pressure_class: 'PN 12.5',
      depth_cm: 120,
      installation_pos: 'Tanam Tanah',
      install_year: 2021,
      dma_zone: 'DMA-01 Pusat Kota',
      condition: 'Baik',
      coords: [
        [-6.9130, 107.6088],
        [-6.9148, 107.6090],
        [-6.9168, 107.6092],
        [-6.9188, 107.6094],
      ],
      notes: 'Pipa distribusi utama keluar dari Reservoir & Water Meter Induk DMA-01.',
    },
    {
      code: 'PIP-003',
      name: 'Distribusi Sekunder Jl. Perintis Timur',
      network_type: 'Distribusi Pembagi (Sekunder)',
      material: 'PVC',
      diameter_mm: 150,
      pressure_class: 'S-12.5 (PN 10)',
      depth_cm: 90,
      installation_pos: 'Tanam Tanah',
      install_year: 2019,
      dma_zone: 'DMA-01 Pusat Kota',
      condition: 'Baik',
      coords: [
        [-6.9148, 107.6090],
        [-6.9149, 107.6114],
        [-6.9150, 107.6138],
        [-6.9151, 107.6156],
      ],
      notes: 'Bahu jalan sisi utara, suplai pertokoan dan pemukiman timur.',
    },
    {
      code: 'PIP-004',
      name: 'Crossing Jembatan Sungai Cikapundung',
      network_type: 'Distribusi Pembagi (Sekunder)',
      material: 'GIP',
      diameter_mm: 150,
      pressure_class: 'Medium A',
      depth_cm: 0,
      installation_pos: 'Jembatan Pipa / Crossing',
      install_year: 2015,
      dma_zone: 'DMA-01 Pusat Kota',
      condition: 'Rawan / Tua',
      coords: [
        [-6.9148, 107.6090],
        [-6.9147, 107.6072],
        [-6.9147, 107.6054],
      ],
      notes: 'Jembatan pipa ekspos di sisi jembatan raya; cat pelindung mulai korosi perlu pengecatan ulang.',
    },
    {
      code: 'PIP-005',
      name: 'Distribusi Tersier Blok Melati RW 04',
      network_type: 'Distribusi Pelayanan (Tersier)',
      material: 'PVC',
      diameter_mm: 75,
      pressure_class: 'S-12.5 (PN 10)',
      depth_cm: 65,
      installation_pos: 'Tanam Tanah',
      install_year: 2022,
      dma_zone: 'DMA-02 Pemukiman Selatan',
      condition: 'Baik',
      coords: [
        [-6.9168, 107.6092],
        [-6.9169, 107.6115],
        [-6.9182, 107.6116],
        [-6.9183, 107.6132],
      ],
      notes: 'Melayani ±145 Sambungan Rumah (SR) warga RW 04.',
    },
    {
      code: 'PIP-006',
      name: 'Distribusi Sekunder Jl. Veteran Lama',
      network_type: 'Distribusi Pembagi (Sekunder)',
      material: 'PVC',
      diameter_mm: 50,
      pressure_class: 'S-12.5 (PN 10)',
      depth_cm: 75,
      installation_pos: 'Tanam Tanah',
      install_year: 2010,
      dma_zone: 'DMA-02 Pemukiman Selatan',
      condition: 'Rusak / Bocor',
      coords: [
        [-6.9188, 107.6094],
        [-6.9189, 107.6070],
        [-6.9198, 107.6058],
      ],
      notes: 'Pipa PVC Ø50 mm lama mengalami kebocoran sambungan, prioritas perbaikan.',
    },
    {
      code: 'PIP-007',
      name: 'Rencana Pengembangan Perumahan Griya Asri',
      network_type: 'Distribusi Pelayanan (Tersier)',
      material: 'HDPE',
      diameter_mm: 100,
      pressure_class: 'PN 10',
      depth_cm: 80,
      installation_pos: 'Tanam Tanah',
      install_year: 2026,
      dma_zone: 'DMA-02 Pemukiman Selatan',
      condition: 'Rencana',
      coords: [
        [-6.9151, 107.6156],
        [-6.9168, 107.6157],
        [-6.9180, 107.6168],
      ],
      notes: 'Usulan perluasan jaringan tahun anggaran berjalan.',
    },
  ];

  const insertPipe = db.prepare(`
    INSERT INTO pipes (
      code, name, network_type, material, diameter_mm, pressure_class,
      length_map_m, length_installed_m, depth_cm, installation_pos,
      install_year, dma_zone, condition, coordinates_json, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const p of samplePipes) {
    const len = computePolylineLengthMeters(p.coords);
    insertPipe.run(
      p.code,
      p.name,
      p.network_type,
      p.material,
      p.diameter_mm,
      p.pressure_class,
      len,
      len,
      p.depth_cm,
      p.installation_pos,
      p.install_year,
      p.dma_zone,
      p.condition,
      JSON.stringify(p.coords),
      p.notes
    );
  }

  const sampleAccessories = [
    {
      code: 'AKS-001',
      name: 'IPA Cisangkuy (WTP Kap. 100 L/dtk)',
      category: 'Fasilitas Utama',
      sub_type: 'IPA / WTP',
      size_spec: '100 L/detik',
      diameter_mm: 300,
      brand_material: 'Beton Bertulang & Clarifier Baja',
      mounting_type: 'Dalam Bangunan',
      valve_status: '',
      install_year: 2017,
      dma_zone: 'Transmisi Induk',
      condition: 'Baik',
      lat: -6.9102,
      lng: 107.6062,
      elevation_m: 728,
      notes: 'Instalasi Pengolahan Air utama penyuplai wilayah pusat.',
    },
    {
      code: 'AKS-002',
      name: 'Reservoir Distribusi Utama (2.000 m³)',
      category: 'Fasilitas Utama',
      sub_type: 'Reservoir',
      size_spec: '2.000 m³',
      diameter_mm: 300,
      brand_material: 'Glass-Fused-to-Steel Tank',
      mounting_type: 'Ekspos / Atas Tanah',
      valve_status: '',
      install_year: 2018,
      dma_zone: 'Transmisi Induk',
      condition: 'Baik',
      lat: -6.9130,
      lng: 107.6088,
      elevation_m: 722,
      notes: 'Dilengkapi sensor level ultrasonik otomatis.',
    },
    {
      code: 'AKS-003',
      name: 'Water Meter Induk & Logger DMA-01',
      category: 'Meter & Sensor',
      sub_type: 'Water Meter Induk (DMA)',
      size_spec: 'Ø 250 mm (10")',
      diameter_mm: 250,
      brand_material: 'Sensus MeiStream + Data Logger GSM',
      mounting_type: 'Box Chamber',
      valve_status: '',
      install_year: 2021,
      dma_zone: 'DMA-01 Pusat Kota',
      condition: 'Baik',
      lat: -6.9137,
      lng: 107.6089,
      elevation_m: 720,
      notes: 'Pembacaan debit keluar Reservoir & pemantauan NRW malam hari.',
    },
    {
      code: 'AKS-004',
      name: 'Tee All Flange 250x150 Simpang Perintis',
      category: 'Fitting',
      sub_type: 'Tee',
      size_spec: '250 x 150 mm',
      diameter_mm: 250,
      brand_material: 'Ductile Iron PN 16',
      mounting_type: 'Box Chamber',
      valve_status: '',
      install_year: 2021,
      dma_zone: 'DMA-01 Pusat Kota',
      condition: 'Baik',
      lat: -6.9148,
      lng: 107.6090,
      elevation_m: 716,
      notes: 'Titik percabangan utama ke timur (Jl. Perintis) dan barat (Jembatan Sungai).',
    },
    {
      code: 'AKS-005',
      name: 'Gate Valve Isolasi Jl. Perintis Timur',
      category: 'Valve',
      sub_type: 'Gate Valve',
      size_spec: 'Ø 150 mm (6")',
      diameter_mm: 150,
      brand_material: 'AVK Resilient Seated PN 16',
      mounting_type: 'Box Chamber',
      valve_status: 'Terbuka 100%',
      install_year: 2019,
      dma_zone: 'DMA-01 Pusat Kota',
      condition: 'Baik',
      lat: -6.91485,
      lng: 107.6098,
      elevation_m: 715,
      notes: 'Kunci valve ukuran standar T-Key, putaran lancar.',
    },
    {
      code: 'AKS-006',
      name: 'Air Valve Double Orifice Jembatan Cikapundung',
      category: 'Valve',
      sub_type: 'Air Valve',
      size_spec: 'Ø 50 mm (2")',
      diameter_mm: 50,
      brand_material: 'ARI D-040 Kinetic',
      mounting_type: 'Ekspos / Atas Tanah',
      valve_status: 'Terbuka 100%',
      install_year: 2016,
      dma_zone: 'DMA-01 Pusat Kota',
      condition: 'Baik',
      lat: -6.9147,
      lng: 107.6072,
      elevation_m: 718,
      notes: 'Dipasang di titik tertinggi jembatan pipa untuk buang kantong udara.',
    },
    {
      code: 'AKS-007',
      name: 'Wash Out / Penguras Sisi Sungai Cikapundung',
      category: 'Valve',
      sub_type: 'Wash Out',
      size_spec: 'Ø 75 mm (3")',
      diameter_mm: 75,
      brand_material: 'Cast Iron Gate Valve + Pipa Buang GIP',
      mounting_type: 'Box Chamber',
      valve_status: 'Tertutup',
      install_year: 2016,
      dma_zone: 'DMA-01 Pusat Kota',
      condition: 'Baik',
      lat: -6.9147,
      lng: 107.6061,
      elevation_m: 710,
      notes: 'Pembuangan lumpur langsung mengarah ke saluran drainase sungai.',
    },
    {
      code: 'AKS-008',
      name: 'PRV Pengatur Tekanan Masuk DMA-02',
      category: 'Valve',
      sub_type: 'PRV',
      size_spec: 'Ø 150 mm (6")',
      diameter_mm: 150,
      brand_material: 'Bermad 720 Pressure Reducing Valve',
      mounting_type: 'Box Chamber',
      valve_status: 'Terbuka Sebagian',
      install_year: 2022,
      dma_zone: 'DMA-02 Pemukiman Selatan',
      condition: 'Baik',
      lat: -6.9168,
      lng: 107.6092,
      elevation_m: 712,
      notes: 'Setting tekanan hilir dijaga stabil 1,8 bar.',
    },
    {
      code: 'AKS-009',
      name: 'Fire Hydrant Pillar Simpang Pasar',
      category: 'Fasilitas Utama',
      sub_type: 'Fire Hydrant',
      size_spec: 'Ø 100 mm (4") Two-Way Machino',
      diameter_mm: 100,
      brand_material: 'Ozeki Cast Iron',
      mounting_type: 'Ekspos / Atas Tanah',
      valve_status: 'Standby',
      install_year: 2020,
      dma_zone: 'DMA-01 Pusat Kota',
      condition: 'Baik',
      lat: -6.9150,
      lng: 107.6138,
      elevation_m: 714,
      notes: 'Kopling Machino lengkap, tekanan statis 2,2 bar.',
    },
    {
      code: 'AKS-010',
      name: 'Gate Valve Lama Jl. Veteran (Macet)',
      category: 'Valve',
      sub_type: 'Gate Valve',
      size_spec: 'Ø 100 mm (4")',
      diameter_mm: 100,
      brand_material: 'Cast Iron Lama',
      mounting_type: 'Terkubur Tanah',
      valve_status: 'Terbuka 100%',
      install_year: 2001,
      dma_zone: 'DMA-02 Pemukiman Selatan',
      condition: 'Perlu Perawatan / Macet',
      lat: -6.9188,
      lng: 107.6094,
      elevation_m: 708,
      notes: 'Street box tertutup aspal tipis, stem valve berat saat diputar.',
    },
    {
      code: 'AKS-011',
      name: 'End Cap / Dop Ujung Blok Melati',
      category: 'Fitting',
      sub_type: 'End Cap',
      size_spec: 'Ø 75 mm (3")',
      diameter_mm: 75,
      brand_material: 'PVC Rucika AW / Gibault',
      mounting_type: 'Terkubur Tanah',
      valve_status: '',
      install_year: 2022,
      dma_zone: 'DMA-02 Pemukiman Selatan',
      condition: 'Baik',
      lat: -6.9183,
      lng: 107.6132,
      elevation_m: 709,
      notes: 'Dilengkapi titik flushing 1 inch di ujung pipa.',
    },
  ];

  const insertAcc = db.prepare(`
    INSERT INTO accessories (
      code, name, category, sub_type, size_spec, diameter_mm,
      brand_material, mounting_type, valve_status, install_year,
      dma_zone, condition, lat, lng, elevation_m, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const a of sampleAccessories) {
    insertAcc.run(
      a.code,
      a.name,
      a.category,
      a.sub_type,
      a.size_spec,
      a.diameter_mm,
      a.brand_material,
      a.mounting_type,
      a.valve_status,
      a.install_year,
      a.dma_zone,
      a.condition,
      a.lat,
      a.lng,
      a.elevation_m,
      a.notes
    );
  }

  db.prepare("INSERT OR REPLACE INTO app_settings (key, value) VALUES ('initial_seeded', '1')").run();
  return true;
}

seedSampleData(false);

// Normalize any legacy non-standard materials in existing database rows to HDPE / PVC / GIP
db.exec(`
  UPDATE pipes SET material = 'HDPE', pressure_class = 'PN 12.5' WHERE material IN ('Steel', 'DCIP');
  UPDATE pipes SET material = 'PVC', pressure_class = 'S-12.5 (PN 10)' WHERE material IN ('ACP', 'PVC-O');
`);
