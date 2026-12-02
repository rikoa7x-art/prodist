import express from 'express';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import {
  db,
  UPLOADS_DIR,
  computePolylineLengthMeters,
  generateNextCode,
  getSettings,
  seedSampleData,
} from './db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.join(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const isDev = process.argv.includes('--dev');
const PORT = Number(process.env.PORT) || 3000;

const app = express();
app.use(express.json({ limit: '25mb' }));
app.use('/uploads', express.static(UPLOADS_DIR));

// Configure Multer for field photo uploads
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase() || '.jpg';
    const safeExt = ['.jpg', '.jpeg', '.png', '.webp', '.gif'].includes(ext) ? ext : '.jpg';
    cb(null, `aset-${Date.now()}-${Math.round(Math.random() * 1e6)}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
});

function formatPipeRow(row) {
  if (!row) return null;
  let coordinates = [];
  try {
    coordinates = JSON.parse(row.coordinates_json || '[]');
  } catch {
    coordinates = [];
  }
  const { coordinates_json, ...rest } = row;
  return { ...rest, coordinates };
}

function getAllPipes() {
  return db.prepare('SELECT * FROM pipes ORDER BY code ASC, id ASC').all().map(formatPipeRow);
}

function getAllAccessories() {
  return db.prepare('SELECT * FROM accessories ORDER BY code ASC, id ASC').all();
}

// Bootstrap endpoint
app.get('/api/bootstrap', (_req, res) => {
  try {
    res.json({
      pipes: getAllPipes(),
      accessories: getAllAccessories(),
      settings: getSettings(),
      nextPipeCode: generateNextCode('pipes', 'PIP'),
      nextAccessoryCode: generateNextCode('accessories', 'AKS'),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Update PDAM / organization settings
app.put('/api/settings', (req, res) => {
  try {
    const allowedKeys = ['org_name', 'unit_name', 'default_lat', 'default_lng', 'default_zoom'];
    const upsert = db.prepare('INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?)');
    for (const key of allowedKeys) {
      if (req.body[key] !== undefined && req.body[key] !== null) {
        upsert.run(key, String(req.body[key]).trim());
      }
    }
    res.json({ settings: getSettings() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Photo upload
app.post('/api/upload', upload.single('photo'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'Tidak ada file foto yang diunggah.' });
  }
  res.json({ url: `/uploads/${req.file.filename}` });
});

// Pipes CRUD
app.get('/api/pipes', (_req, res) => {
  res.json(getAllPipes());
});

app.post('/api/pipes', (req, res) => {
  try {
    const body = req.body || {};
    const coords = Array.isArray(body.coordinates) ? body.coordinates : [];
    if (coords.length < 2) {
      return res.status(400).json({ error: 'Jalur pipa minimal harus memiliki 2 titik koordinat.' });
    }

    let code = String(body.code || '').trim();
    if (!code) {
      code = generateNextCode('pipes', 'PIP');
    } else {
      const existing = db.prepare('SELECT id FROM pipes WHERE code = ?').get(code);
      if (existing) {
        code = generateNextCode('pipes', 'PIP');
      }
    }

    const lengthMap = computePolylineLengthMeters(coords);
    const lengthInstalled =
      body.length_installed_m !== undefined &&
      body.length_installed_m !== '' &&
      Number(body.length_installed_m) > 0
        ? Number(body.length_installed_m)
        : lengthMap;

    const stmt = db.prepare(`
      INSERT INTO pipes (
        code, name, network_type, material, diameter_mm, pressure_class,
        length_map_m, length_installed_m, depth_cm, installation_pos,
        install_year, dma_zone, condition, coordinates_json, photo_url, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const info = stmt.run(
      code,
      String(body.name || `Ruas Pipa ${code}`).trim(),
      String(body.network_type || 'Distribusi Pembagi (Sekunder)'),
      String(body.material || 'HDPE'),
      Number(body.diameter_mm) || 100,
      String(body.pressure_class || 'PN 10'),
      lengthMap,
      lengthInstalled,
      body.depth_cm !== undefined && body.depth_cm !== '' ? Number(body.depth_cm) : 80,
      String(body.installation_pos || 'Tanam Tanah'),
      body.install_year ? Number(body.install_year) : null,
      String(body.dma_zone || 'DMA-01 Pusat Kota').trim(),
      String(body.condition || 'Baik'),
      JSON.stringify(coords),
      String(body.photo_url || ''),
      String(body.notes || '')
    );

    const created = db.prepare('SELECT * FROM pipes WHERE id = ?').get(info.lastInsertRowid);
    res.status(201).json({
      pipe: formatPipeRow(created),
      nextPipeCode: generateNextCode('pipes', 'PIP'),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/pipes/:id', (req, res) => {
  try {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM pipes WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Data pipa tidak ditemukan.' });
    }

    const body = req.body || {};
    const prevCoords = JSON.parse(existing.coordinates_json || '[]');
    const coords = Array.isArray(body.coordinates) && body.coordinates.length >= 2 ? body.coordinates : prevCoords;
    const lengthMap = computePolylineLengthMeters(coords);

    let lengthInstalled = existing.length_installed_m;
    if (body.recalc_installed_length) {
      lengthInstalled = lengthMap;
    } else if (body.length_installed_m !== undefined && body.length_installed_m !== '') {
      lengthInstalled = Number(body.length_installed_m);
    } else if (Math.abs(existing.length_installed_m - existing.length_map_m) < 0.5) {
      lengthInstalled = lengthMap;
    }

    let code = body.code !== undefined ? String(body.code).trim() : existing.code;
    if (!code) code = existing.code;
    const duplicate = db.prepare('SELECT id FROM pipes WHERE code = ? AND id != ?').get(code, id);
    if (duplicate) {
      return res.status(400).json({ error: `Kode pipa "${code}" sudah digunakan ruas lain.` });
    }

    db.prepare(`
      UPDATE pipes SET
        code = ?,
        name = ?,
        network_type = ?,
        material = ?,
        diameter_mm = ?,
        pressure_class = ?,
        length_map_m = ?,
        length_installed_m = ?,
        depth_cm = ?,
        installation_pos = ?,
        install_year = ?,
        dma_zone = ?,
        condition = ?,
        coordinates_json = ?,
        photo_url = ?,
        notes = ?,
        updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `).run(
      code,
      body.name !== undefined ? String(body.name).trim() : existing.name,
      body.network_type ?? existing.network_type,
      body.material ?? existing.material,
      body.diameter_mm !== undefined ? Number(body.diameter_mm) : existing.diameter_mm,
      body.pressure_class ?? existing.pressure_class,
      lengthMap,
      lengthInstalled,
      body.depth_cm !== undefined && body.depth_cm !== '' ? Number(body.depth_cm) : existing.depth_cm,
      body.installation_pos ?? existing.installation_pos,
      body.install_year !== undefined ? (body.install_year ? Number(body.install_year) : null) : existing.install_year,
      body.dma_zone !== undefined ? String(body.dma_zone).trim() : existing.dma_zone,
      body.condition ?? existing.condition,
      JSON.stringify(coords),
      body.photo_url !== undefined ? String(body.photo_url) : existing.photo_url,
      body.notes !== undefined ? String(body.notes) : existing.notes,
      id
    );

    const updated = db.prepare('SELECT * FROM pipes WHERE id = ?').get(id);
    res.json({ pipe: formatPipeRow(updated) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/pipes/:id', (req, res) => {
  try {
    const id = Number(req.params.id);
    db.prepare('DELETE FROM pipes WHERE id = ?').run(id);
    res.json({ success: true, nextPipeCode: generateNextCode('pipes', 'PIP') });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Split an existing pipe into two connected segments at a clicked point (and optionally insert a fitting/valve)
app.post('/api/pipes/:id/split', (req, res) => {
  try {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM pipes WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Data pipa tidak ditemukan.' });
    }

    const coords = JSON.parse(existing.coordinates_json || '[]');
    if (coords.length < 2) {
      return res.status(400).json({ error: 'Koordinat pipa tidak valid untuk dipotong.' });
    }

    const clickLat = Number(req.body?.lat);
    const clickLng = Number(req.body?.lng);
    if (!Number.isFinite(clickLat) || !Number.isFinite(clickLng)) {
      return res.status(400).json({ error: 'Titik potong tidak valid.' });
    }

    // Find closest segment projection
    let bestSeg = 0;
    let bestT = 0.5;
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
        bestT = t;
        splitPt = [Number(py.toFixed(7)), Number(px.toFixed(7))];
      }
    }

    const coordsA = [...coords.slice(0, bestSeg + 1), splitPt];
    const coordsB = [splitPt, ...coords.slice(bestSeg + 1)];

    const lenA = computePolylineLengthMeters(coordsA);
    const lenB = computePolylineLengthMeters(coordsB);
    if (lenA < 1 || lenB < 1) {
      return res.status(400).json({ error: 'Titik potong terlalu dekat dengan ujung pipa.' });
    }

    const baseName = existing.name.replace(/\s*\(Segmen\s+[A-Z0-9]+\)$/i, '').trim();

    db.prepare(`
      UPDATE pipes SET
        name = ?,
        length_map_m = ?,
        length_installed_m = ?,
        coordinates_json = ?,
        updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `).run(`${baseName} (Segmen A)`, lenA, lenA, JSON.stringify(coordsA), id);

    const newCode = generateNextCode('pipes', 'PIP');
    const infoB = db.prepare(`
      INSERT INTO pipes (
        code, name, network_type, material, diameter_mm, pressure_class,
        length_map_m, length_installed_m, depth_cm, installation_pos,
        install_year, dma_zone, condition, coordinates_json, photo_url, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      newCode,
      `${baseName} (Segmen B)`,
      existing.network_type,
      existing.material,
      existing.diameter_mm,
      existing.pressure_class,
      lenB,
      lenB,
      existing.depth_cm,
      existing.installation_pos,
      existing.install_year,
      existing.dma_zone,
      existing.condition,
      JSON.stringify(coordsB),
      existing.photo_url,
      existing.notes
    );

    let createdAccessory = null;
    const insertAccType = String(req.body?.insert_accessory_type || '').trim();
    if (insertAccType) {
      const accCode = generateNextCode('accessories', 'AKS');
      const accCategory = String(req.body?.insert_accessory_category || 'Valve');
      const valveStatus = accCategory === 'Valve' ? 'Terbuka 100%' : '';
      const accInfo = db.prepare(`
        INSERT INTO accessories (
          code, name, category, sub_type, size_spec, diameter_mm,
          brand_material, mounting_type, valve_status, install_year,
          dma_zone, condition, lat, lng, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        accCode,
        `${insertAccType} ${ baseName }`,
        accCategory,
        insertAccType,
        `Ø ${existing.diameter_mm} mm`,
        existing.diameter_mm,
        '',
        'Box Chamber',
        valveStatus,
        new Date().getFullYear(),
        existing.dma_zone,
        'Baik',
        splitPt[0],
        splitPt[1],
        `Dipasang pada titik potong ${existing.code} / ${newCode}`
      );
      createdAccessory = db.prepare('SELECT * FROM accessories WHERE id = ?').get(accInfo.lastInsertRowid);
    }

    const updatedPipeA = formatPipeRow(db.prepare('SELECT * FROM pipes WHERE id = ?').get(id));
    const createdPipeB = formatPipeRow(
      db.prepare('SELECT * FROM pipes WHERE id = ?').get(infoB.lastInsertRowid)
    );

    res.json({
      pipeA: updatedPipeA,
      pipeB: createdPipeB,
      accessory: createdAccessory,
      nextPipeCode: generateNextCode('pipes', 'PIP'),
      nextAccessoryCode: generateNextCode('accessories', 'AKS'),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Merge two existing pipes into one continuous pipe segment
app.post('/api/pipes/merge', (req, res) => {
  try {
    const id1 = Number(req.body?.firstPipeId);
    const id2 = Number(req.body?.secondPipeId);
    if (!id1 || !id2 || id1 === id2) {
      return res.status(400).json({ error: 'Pilih dua ruas pipa berbeda untuk digabungkan.' });
    }

    const p1 = db.prepare('SELECT * FROM pipes WHERE id = ?').get(id1);
    const p2 = db.prepare('SELECT * FROM pipes WHERE id = ?').get(id2);
    if (!p1 || !p2) {
      return res.status(404).json({ error: 'Salah satu ruas pipa tidak ditemukan.' });
    }

    const c1 = JSON.parse(p1.coordinates_json || '[]');
    const c2 = JSON.parse(p2.coordinates_json || '[]');
    if (c1.length < 2 || c2.length < 2) {
      return res.status(400).json({ error: 'Koordinat ruas pipa tidak valid.' });
    }

    const distSq = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
    const candidates = [
      { d: distSq(c1[c1.length - 1], c2[0]), a: c1, b: c2 },
      { d: distSq(c1[c1.length - 1], c2[c2.length - 1]), a: c1, b: [...c2].reverse() },
      { d: distSq(c1[0], c2[0]), a: [...c1].reverse(), b: c2 },
      { d: distSq(c1[0], c2[c2.length - 1]), a: [...c1].reverse(), b: [...c2].reverse() },
    ];
    candidates.sort((x, y) => x.d - y.d);
    const best = candidates[0];

    const endA = best.a[best.a.length - 1];
    const startB = best.b[0];
    const sameJunction =
      Math.abs(endA[0] - startB[0]) < 0.000015 && Math.abs(endA[1] - startB[1]) < 0.000015;
    const mergedCoords = sameJunction ? [...best.a, ...best.b.slice(1)] : [...best.a, ...best.b];
    const totalLen = computePolylineLengthMeters(mergedCoords);
    const cleanName = p1.name.replace(/\s*\(Segmen\s+[A-Z0-9]+\)$/i, '').trim();

    db.prepare(`
      UPDATE pipes SET
        name = ?,
        length_map_m = ?,
        length_installed_m = ?,
        coordinates_json = ?,
        updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `).run(cleanName, totalLen, totalLen, JSON.stringify(mergedCoords), id1);

    db.prepare('DELETE FROM pipes WHERE id = ?').run(id2);

    const mergedPipe = formatPipeRow(db.prepare('SELECT * FROM pipes WHERE id = ?').get(id1));
    res.json({
      mergedPipe,
      nextPipeCode: generateNextCode('pipes', 'PIP'),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Accessories CRUD
app.get('/api/accessories', (_req, res) => {
  res.json(getAllAccessories());
});

app.post('/api/accessories', (req, res) => {
  try {
    const body = req.body || {};
    const lat = Number(body.lat);
    const lng = Number(body.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return res.status(400).json({ error: 'Koordinat Latitude & Longitude tidak valid.' });
    }

    let code = String(body.code || '').trim();
    if (!code) {
      code = generateNextCode('accessories', 'AKS');
    } else {
      const existing = db.prepare('SELECT id FROM accessories WHERE code = ?').get(code);
      if (existing) {
        code = generateNextCode('accessories', 'AKS');
      }
    }

    const subType = String(body.sub_type || 'Gate Valve');
    const info = db.prepare(`
      INSERT INTO accessories (
        code, name, category, sub_type, size_spec, diameter_mm,
        brand_material, mounting_type, valve_status, install_year,
        dma_zone, condition, lat, lng, elevation_m, photo_url, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      code,
      String(body.name || `${subType} ${code}`).trim(),
      String(body.category || 'Valve'),
      subType,
      String(body.size_spec || ''),
      body.diameter_mm !== undefined && body.diameter_mm !== '' ? Number(body.diameter_mm) : 100,
      String(body.brand_material || ''),
      String(body.mounting_type || 'Box Chamber'),
      String(body.valve_status || ''),
      body.install_year ? Number(body.install_year) : null,
      String(body.dma_zone || 'DMA-01 Pusat Kota').trim(),
      String(body.condition || 'Baik'),
      lat,
      lng,
      body.elevation_m !== undefined && body.elevation_m !== '' ? Number(body.elevation_m) : null,
      String(body.photo_url || ''),
      String(body.notes || '')
    );

    const created = db.prepare('SELECT * FROM accessories WHERE id = ?').get(info.lastInsertRowid);
    res.status(201).json({
      accessory: created,
      nextAccessoryCode: generateNextCode('accessories', 'AKS'),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/accessories/:id', (req, res) => {
  try {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM accessories WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Data aksesoris tidak ditemukan.' });
    }

    const body = req.body || {};
    let code = body.code !== undefined ? String(body.code).trim() : existing.code;
    if (!code) code = existing.code;
    const duplicate = db.prepare('SELECT id FROM accessories WHERE code = ? AND id != ?').get(code, id);
    if (duplicate) {
      return res.status(400).json({ error: `Kode aset "${code}" sudah digunakan aset lain.` });
    }

    db.prepare(`
      UPDATE accessories SET
        code = ?,
        name = ?,
        category = ?,
        sub_type = ?,
        size_spec = ?,
        diameter_mm = ?,
        brand_material = ?,
        mounting_type = ?,
        valve_status = ?,
        install_year = ?,
        dma_zone = ?,
        condition = ?,
        lat = ?,
        lng = ?,
        elevation_m = ?,
        photo_url = ?,
        notes = ?,
        updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `).run(
      code,
      body.name !== undefined ? String(body.name).trim() : existing.name,
      body.category ?? existing.category,
      body.sub_type ?? existing.sub_type,
      body.size_spec !== undefined ? String(body.size_spec) : existing.size_spec,
      body.diameter_mm !== undefined && body.diameter_mm !== '' ? Number(body.diameter_mm) : existing.diameter_mm,
      body.brand_material !== undefined ? String(body.brand_material) : existing.brand_material,
      body.mounting_type ?? existing.mounting_type,
      body.valve_status !== undefined ? String(body.valve_status) : existing.valve_status,
      body.install_year !== undefined ? (body.install_year ? Number(body.install_year) : null) : existing.install_year,
      body.dma_zone !== undefined ? String(body.dma_zone).trim() : existing.dma_zone,
      body.condition ?? existing.condition,
      body.lat !== undefined ? Number(body.lat) : existing.lat,
      body.lng !== undefined ? Number(body.lng) : existing.lng,
      body.elevation_m !== undefined ? (body.elevation_m !== '' && body.elevation_m !== null ? Number(body.elevation_m) : null) : existing.elevation_m,
      body.photo_url !== undefined ? String(body.photo_url) : existing.photo_url,
      body.notes !== undefined ? String(body.notes) : existing.notes,
      id
    );

    const updated = db.prepare('SELECT * FROM accessories WHERE id = ?').get(id);
    res.json({ accessory: updated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/accessories/:id', (req, res) => {
  try {
    const id = Number(req.params.id);
    db.prepare('DELETE FROM accessories WHERE id = ?').run(id);
    res.json({ success: true, nextAccessoryCode: generateNextCode('accessories', 'AKS') });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Bulk Delete Pipes & Accessories (Transactional)
app.post('/api/assets/bulk-delete', (req, res) => {
  const pipeIds = Array.isArray(req.body?.pipeIds)
    ? req.body.pipeIds.map(Number).filter(Number.isFinite)
    : [];
  const accessoryIds = Array.isArray(req.body?.accessoryIds)
    ? req.body.accessoryIds.map(Number).filter(Number.isFinite)
    : [];

  if (pipeIds.length === 0 && accessoryIds.length === 0) {
    return res.status(400).json({ error: 'Tidak ada objek yang dipilih untuk dihapus.' });
  }

  try {
    db.exec('BEGIN IMMEDIATE');
    const delPipe = db.prepare('DELETE FROM pipes WHERE id = ?');
    const delAcc = db.prepare('DELETE FROM accessories WHERE id = ?');

    for (const id of pipeIds) delPipe.run(id);
    for (const id of accessoryIds) delAcc.run(id);

    db.exec('COMMIT');
    res.json({
      success: true,
      pipes: getAllPipes(),
      accessories: getAllAccessories(),
      nextPipeCode: generateNextCode('pipes', 'PIP'),
      nextAccessoryCode: generateNextCode('accessories', 'AKS'),
    });
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(500).json({ error: err.message });
  }
});

// Bulk Restore Pipes & Accessories (For 1-Click Undo of Bulk Delete)
app.post('/api/assets/bulk-restore', (req, res) => {
  const inPipes = Array.isArray(req.body?.pipes) ? req.body.pipes : [];
  const inAccessories = Array.isArray(req.body?.accessories) ? req.body.accessories : [];

  try {
    db.exec('BEGIN IMMEDIATE');
    const checkPipeCode = db.prepare('SELECT id FROM pipes WHERE code = ?');
    const checkAccCode = db.prepare('SELECT id FROM accessories WHERE code = ?');

    const insertPipe = db.prepare(`
      INSERT INTO pipes (
        code, name, network_type, material, diameter_mm, pressure_class,
        length_map_m, length_installed_m, depth_cm, installation_pos,
        install_year, dma_zone, condition, coordinates_json, photo_url, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertAcc = db.prepare(`
      INSERT INTO accessories (
        code, name, category, sub_type, size_spec, diameter_mm,
        brand_material, mounting_type, valve_status, install_year,
        dma_zone, condition, lat, lng, elevation_m, photo_url, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const createdPipeIds = [];
    const createdAccessoryIds = [];

    for (const p of inPipes) {
      const coords = Array.isArray(p.coordinates) ? p.coordinates : [];
      if (coords.length < 2) continue;
      let code = String(p.code || '').trim();
      if (!code || checkPipeCode.get(code)) {
        code = generateNextCode('pipes', 'PIP');
      }
      const lenMap = computePolylineLengthMeters(coords);
      const lenInst =
        p.length_installed_m !== undefined && Number(p.length_installed_m) > 0
          ? Number(p.length_installed_m)
          : lenMap;
      const info = insertPipe.run(
        code,
        String(p.name || `Ruas Pipa ${code}`).trim(),
        String(p.network_type || 'Distribusi Pembagi (Sekunder)'),
        String(p.material || 'HDPE'),
        Number(p.diameter_mm) || 100,
        String(p.pressure_class || 'PN 10'),
        lenMap,
        lenInst,
        p.depth_cm !== undefined && p.depth_cm !== '' && p.depth_cm !== null ? Number(p.depth_cm) : 80,
        String(p.installation_pos || 'Tanam Tanah'),
        p.install_year ? Number(p.install_year) : null,
        String(p.dma_zone || 'DMA-01 Pusat Kota').trim(),
        String(p.condition || 'Baik'),
        JSON.stringify(coords),
        String(p.photo_url || ''),
        String(p.notes || '')
      );
      createdPipeIds.push(Number(info.lastInsertRowid));
    }

    for (const a of inAccessories) {
      const lat = Number(a.lat);
      const lng = Number(a.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      let code = String(a.code || '').trim();
      if (!code || checkAccCode.get(code)) {
        code = generateNextCode('accessories', 'AKS');
      }
      const subType = String(a.sub_type || 'Gate Valve');
      const info = insertAcc.run(
        code,
        String(a.name || `${subType} ${code}`).trim(),
        String(a.category || 'Valve'),
        subType,
        String(a.size_spec || ''),
        a.diameter_mm !== undefined && a.diameter_mm !== '' && a.diameter_mm !== null ? Number(a.diameter_mm) : 100,
        String(a.brand_material || ''),
        String(a.mounting_type || 'Box Chamber'),
        String(a.valve_status || ''),
        a.install_year ? Number(a.install_year) : null,
        String(a.dma_zone || 'DMA-01 Pusat Kota').trim(),
        String(a.condition || 'Baik'),
        lat,
        lng,
        a.elevation_m !== undefined && a.elevation_m !== '' && a.elevation_m !== null ? Number(a.elevation_m) : null,
        String(a.photo_url || ''),
        String(a.notes || '')
      );
      createdAccessoryIds.push(Number(info.lastInsertRowid));
    }

    db.exec('COMMIT');
    res.json({
      createdPipeIds,
      createdAccessoryIds,
      pipes: getAllPipes(),
      accessories: getAllAccessories(),
      nextPipeCode: generateNextCode('pipes', 'PIP'),
      nextAccessoryCode: generateNextCode('accessories', 'AKS'),
    });
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(500).json({ error: err.message });
  }
});

// Bulk Update Attributes or Move Geometry (Transactional)
app.post('/api/assets/bulk-update', (req, res) => {
  const body = req.body || {};
  const pipeIds = Array.isArray(body.pipeIds) ? body.pipeIds.map(Number).filter(Number.isFinite) : [];
  const accessoryIds = Array.isArray(body.accessoryIds)
    ? body.accessoryIds.map(Number).filter(Number.isFinite)
    : [];
  const pipePatch = body.pipePatch && typeof body.pipePatch === 'object' ? body.pipePatch : {};
  const accPatch =
    body.accessoryPatch && typeof body.accessoryPatch === 'object' ? body.accessoryPatch : {};
  const deltaLat = Number(body.deltaLat) || 0;
  const deltaLng = Number(body.deltaLng) || 0;
  const hasDelta = Math.abs(deltaLat) > 1e-9 || Math.abs(deltaLng) > 1e-9;

  const pipeSnapshots = Array.isArray(body.pipeSnapshots) ? body.pipeSnapshots : null;
  const accessorySnapshots = Array.isArray(body.accessorySnapshots) ? body.accessorySnapshots : null;

  try {
    db.exec('BEGIN IMMEDIATE');

    const getPipe = db.prepare('SELECT * FROM pipes WHERE id = ?');
    const updatePipe = db.prepare(`
      UPDATE pipes SET
        name = ?, network_type = ?, material = ?, diameter_mm = ?, pressure_class = ?,
        length_map_m = ?, length_installed_m = ?, depth_cm = ?, installation_pos = ?,
        install_year = ?, dma_zone = ?, condition = ?, coordinates_json = ?, notes = ?,
        updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `);

    const getAcc = db.prepare('SELECT * FROM accessories WHERE id = ?');
    const updateAcc = db.prepare(`
      UPDATE accessories SET
        name = ?, category = ?, sub_type = ?, size_spec = ?, diameter_mm = ?,
        brand_material = ?, mounting_type = ?, valve_status = ?, install_year = ?,
        dma_zone = ?, condition = ?, lat = ?, lng = ?, elevation_m = ?, notes = ?,
        updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `);

    if (pipeSnapshots) {
      for (const snap of pipeSnapshots) {
        const existing = getPipe.get(Number(snap.id));
        if (!existing) continue;
        const coords = Array.isArray(snap.coordinates)
          ? snap.coordinates
          : JSON.parse(existing.coordinates_json || '[]');
        const lenMap = computePolylineLengthMeters(coords);
        updatePipe.run(
          snap.name ?? existing.name,
          snap.network_type ?? existing.network_type,
          snap.material ?? existing.material,
          snap.diameter_mm !== undefined ? Number(snap.diameter_mm) : existing.diameter_mm,
          snap.pressure_class ?? existing.pressure_class,
          lenMap,
          snap.length_installed_m !== undefined ? Number(snap.length_installed_m) : lenMap,
          snap.depth_cm !== undefined && snap.depth_cm !== '' ? Number(snap.depth_cm) : existing.depth_cm,
          snap.installation_pos ?? existing.installation_pos,
          snap.install_year !== undefined ? (snap.install_year ? Number(snap.install_year) : null) : existing.install_year,
          snap.dma_zone ?? existing.dma_zone,
          snap.condition ?? existing.condition,
          JSON.stringify(coords),
          snap.notes ?? existing.notes,
          existing.id
        );
      }
    } else {
      for (const id of pipeIds) {
        const existing = getPipe.get(id);
        if (!existing) continue;
        let coords = JSON.parse(existing.coordinates_json || '[]');
        if (hasDelta) {
          coords = coords.map(([y, x]) => [
            Number((y + deltaLat).toFixed(7)),
            Number((x + deltaLng).toFixed(7)),
          ]);
        }
        const lenMap = computePolylineLengthMeters(coords);
        const lenInst =
          Math.abs(existing.length_installed_m - existing.length_map_m) < 0.5
            ? lenMap
            : existing.length_installed_m;

        updatePipe.run(
          pipePatch.name !== undefined ? String(pipePatch.name).trim() : existing.name,
          pipePatch.network_type ?? existing.network_type,
          pipePatch.material ?? existing.material,
          pipePatch.diameter_mm !== undefined ? Number(pipePatch.diameter_mm) : existing.diameter_mm,
          pipePatch.pressure_class ?? existing.pressure_class,
          lenMap,
          lenInst,
          pipePatch.depth_cm !== undefined && pipePatch.depth_cm !== ''
            ? Number(pipePatch.depth_cm)
            : existing.depth_cm,
          pipePatch.installation_pos ?? existing.installation_pos,
          pipePatch.install_year !== undefined
            ? pipePatch.install_year
              ? Number(pipePatch.install_year)
              : null
            : existing.install_year,
          pipePatch.dma_zone !== undefined ? String(pipePatch.dma_zone).trim() : existing.dma_zone,
          pipePatch.condition ?? existing.condition,
          JSON.stringify(coords),
          pipePatch.notes !== undefined ? String(pipePatch.notes) : existing.notes,
          id
        );
      }
    }

    if (accessorySnapshots) {
      for (const snap of accessorySnapshots) {
        const existing = getAcc.get(Number(snap.id));
        if (!existing) continue;
        updateAcc.run(
          snap.name ?? existing.name,
          snap.category ?? existing.category,
          snap.sub_type ?? existing.sub_type,
          snap.size_spec ?? existing.size_spec,
          snap.diameter_mm !== undefined ? Number(snap.diameter_mm) : existing.diameter_mm,
          snap.brand_material ?? existing.brand_material,
          snap.mounting_type ?? existing.mounting_type,
          snap.valve_status ?? existing.valve_status,
          snap.install_year !== undefined ? (snap.install_year ? Number(snap.install_year) : null) : existing.install_year,
          snap.dma_zone ?? existing.dma_zone,
          snap.condition ?? existing.condition,
          snap.lat !== undefined ? Number(snap.lat) : existing.lat,
          snap.lng !== undefined ? Number(snap.lng) : existing.lng,
          snap.elevation_m !== undefined ? snap.elevation_m : existing.elevation_m,
          snap.notes ?? existing.notes,
          existing.id
        );
      }
    } else {
      for (const id of accessoryIds) {
        const existing = getAcc.get(id);
        if (!existing) continue;
        const lat = hasDelta ? Number((existing.lat + deltaLat).toFixed(7)) : existing.lat;
        const lng = hasDelta ? Number((existing.lng + deltaLng).toFixed(7)) : existing.lng;
        updateAcc.run(
          accPatch.name !== undefined ? String(accPatch.name).trim() : existing.name,
          accPatch.category ?? existing.category,
          accPatch.sub_type ?? existing.sub_type,
          accPatch.size_spec !== undefined ? String(accPatch.size_spec) : existing.size_spec,
          accPatch.diameter_mm !== undefined && accPatch.diameter_mm !== ''
            ? Number(accPatch.diameter_mm)
            : existing.diameter_mm,
          accPatch.brand_material !== undefined
            ? String(accPatch.brand_material)
            : existing.brand_material,
          accPatch.mounting_type ?? existing.mounting_type,
          accPatch.valve_status !== undefined ? String(accPatch.valve_status) : existing.valve_status,
          accPatch.install_year !== undefined
            ? accPatch.install_year
              ? Number(accPatch.install_year)
              : null
            : existing.install_year,
          accPatch.dma_zone !== undefined ? String(accPatch.dma_zone).trim() : existing.dma_zone,
          accPatch.condition ?? existing.condition,
          lat,
          lng,
          accPatch.elevation_m !== undefined ? accPatch.elevation_m : existing.elevation_m,
          accPatch.notes !== undefined ? String(accPatch.notes) : existing.notes,
          id
        );
      }
    }

    db.exec('COMMIT');
    res.json({
      pipes: getAllPipes(),
      accessories: getAllAccessories(),
    });
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(500).json({ error: err.message });
  }
});

// Import GeoJSON (QGIS / ArcGIS compatible)
app.post('/api/import/geojson', (req, res) => {
  try {
    const geojson = req.body;
    const features =
      geojson?.type === 'FeatureCollection'
        ? geojson.features
        : geojson?.type === 'Feature'
          ? [geojson]
          : [];

    if (!Array.isArray(features) || features.length === 0) {
      return res.status(400).json({ error: 'File GeoJSON tidak berisi fitur peta yang valid.' });
    }

    let importedPipes = 0;
    let importedAccessories = 0;

    const insertPipe = db.prepare(`
      INSERT INTO pipes (
        code, name, network_type, material, diameter_mm, pressure_class,
        length_map_m, length_installed_m, depth_cm, installation_pos,
        install_year, dma_zone, condition, coordinates_json, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertAcc = db.prepare(`
      INSERT INTO accessories (
        code, name, category, sub_type, size_spec, diameter_mm,
        brand_material, mounting_type, valve_status, install_year,
        dma_zone, condition, lat, lng, elevation_m, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const feat of features) {
      const geom = feat?.geometry;
      const props = feat?.properties || {};
      if (!geom) continue;

      if (geom.type === 'LineString' || geom.type === 'MultiLineString') {
        const lines = geom.type === 'LineString' ? [geom.coordinates] : geom.coordinates;
        for (const line of lines) {
          if (!Array.isArray(line) || line.length < 2) continue;
          const latLngs = line
            .filter((pt) => Array.isArray(pt) && pt.length >= 2)
            .map((pt) => [Number(pt[1]), Number(pt[0])]);
          if (latLngs.length < 2) continue;

          const code = generateNextCode('pipes', 'PIP');
          const len = computePolylineLengthMeters(latLngs);
          insertPipe.run(
            code,
            String(props.name || props.nama || props.nama_ruas || `Pipa Impor ${code}`),
            String(props.network_type || props.fungsi || 'Distribusi Pembagi (Sekunder)'),
            String(props.material || props.jenis_pipa || 'HDPE'),
            Number(props.diameter_mm || props.diameter || 100) || 100,
            String(props.pressure_class || props.pn || 'PN 10'),
            len,
            Number(props.length_installed_m || props.panjang || len) || len,
            Number(props.depth_cm || props.kedalaman || 80) || 80,
            String(props.installation_pos || 'Tanam Tanah'),
            props.install_year || props.tahun ? Number(props.install_year || props.tahun) : null,
            String(props.dma_zone || props.zona || props.dma || 'DMA Impor'),
            String(props.condition || props.kondisi || 'Baik'),
            JSON.stringify(latLngs),
            String(props.notes || props.keterangan || '')
          );
          importedPipes++;
        }
      } else if (geom.type === 'Point' || geom.type === 'MultiPoint') {
        const pts = geom.type === 'Point' ? [geom.coordinates] : geom.coordinates;
        for (const pt of pts) {
          if (!Array.isArray(pt) || pt.length < 2) continue;
          const lng = Number(pt[0]);
          const lat = Number(pt[1]);
          if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;

          const code = generateNextCode('accessories', 'AKS');
          const subType = String(props.sub_type || props.jenis || 'Gate Valve');
          insertAcc.run(
            code,
            String(props.name || props.nama || `${subType} ${code}`),
            String(props.category || props.kategori || 'Valve'),
            subType,
            String(props.size_spec || props.ukuran || ''),
            Number(props.diameter_mm || props.diameter || 100) || 100,
            String(props.brand_material || props.merek || ''),
            String(props.mounting_type || props.posisi || 'Box Chamber'),
            String(props.valve_status || ''),
            props.install_year || props.tahun ? Number(props.install_year || props.tahun) : null,
            String(props.dma_zone || props.zona || props.dma || 'DMA Impor'),
            String(props.condition || props.kondisi || 'Baik'),
            lat,
            lng,
            pt[2] !== undefined ? Number(pt[2]) : props.elevation_m ? Number(props.elevation_m) : null,
            String(props.notes || props.keterangan || '')
          );
          importedAccessories++;
        }
      }
    }

    res.json({
      importedPipes,
      importedAccessories,
      pipes: getAllPipes(),
      accessories: getAllAccessories(),
      nextPipeCode: generateNextCode('pipes', 'PIP'),
      nextAccessoryCode: generateNextCode('accessories', 'AKS'),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Unified Batch Import (Supports parsed JSON Project, GeoJSON, and KML payloads)
app.post('/api/import/batch', (req, res) => {
  const mode = req.body?.mode === 'replace' ? 'replace' : 'append';
  const inPipes = Array.isArray(req.body?.pipes) ? req.body.pipes : [];
  const inAccessories = Array.isArray(req.body?.accessories) ? req.body.accessories : [];
  const inSettings = req.body?.settings && typeof req.body.settings === 'object' ? req.body.settings : null;

  if (inPipes.length === 0 && inAccessories.length === 0) {
    return res.status(400).json({
      error: 'Tidak ditemukan data ruas pipa atau titik aksesoris yang valid di dalam file.',
    });
  }

  try {
    db.exec('BEGIN IMMEDIATE');

    if (mode === 'replace') {
      db.exec('DELETE FROM pipes; DELETE FROM accessories;');
      db.prepare("INSERT OR REPLACE INTO app_settings (key, value) VALUES ('initial_seeded', '1')").run();
      if (inSettings) {
        const upsertSet = db.prepare('INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?)');
        for (const key of ['org_name', 'unit_name', 'default_lat', 'default_lng', 'default_zoom']) {
          if (inSettings[key] !== undefined && inSettings[key] !== null && String(inSettings[key]).trim() !== '') {
            upsertSet.run(key, String(inSettings[key]).trim());
          }
        }
      }
    }

    const insertPipe = db.prepare(`
      INSERT INTO pipes (
        code, name, network_type, material, diameter_mm, pressure_class,
        length_map_m, length_installed_m, depth_cm, installation_pos,
        install_year, dma_zone, condition, coordinates_json, photo_url, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertAcc = db.prepare(`
      INSERT INTO accessories (
        code, name, category, sub_type, size_spec, diameter_mm,
        brand_material, mounting_type, valve_status, install_year,
        dma_zone, condition, lat, lng, elevation_m, photo_url, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const checkPipeCode = db.prepare('SELECT id FROM pipes WHERE code = ?');
    const checkAccCode = db.prepare('SELECT id FROM accessories WHERE code = ?');

    let importedPipes = 0;
    let importedAccessories = 0;

    for (const p of inPipes) {
      const rawCoords = Array.isArray(p.coordinates) ? p.coordinates : [];
      const coords = rawCoords
        .filter((pt) => Array.isArray(pt) && pt.length >= 2 && Number.isFinite(Number(pt[0])) && Number.isFinite(Number(pt[1])))
        .map((pt) => [Number(Number(pt[0]).toFixed(7)), Number(Number(pt[1]).toFixed(7))]);
      if (coords.length < 2) continue;

      let code = String(p.code || '').trim();
      if (!code || checkPipeCode.get(code)) {
        code = generateNextCode('pipes', 'PIP');
      }

      const lenMap = computePolylineLengthMeters(coords);
      const lenInstalled =
        p.length_installed_m !== undefined && p.length_installed_m !== '' && Number(p.length_installed_m) > 0
          ? Number(p.length_installed_m)
          : lenMap;

      insertPipe.run(
        code,
        String(p.name || `Ruas Pipa ${code}`).trim(),
        String(p.network_type || 'Distribusi Pembagi (Sekunder)'),
        String(p.material || 'HDPE'),
        Number(p.diameter_mm) || 100,
        String(p.pressure_class || 'PN 10'),
        lenMap,
        lenInstalled,
        p.depth_cm !== undefined && p.depth_cm !== '' && p.depth_cm !== null ? Number(p.depth_cm) : 80,
        String(p.installation_pos || 'Tanam Tanah'),
        p.install_year ? Number(p.install_year) : null,
        String(p.dma_zone || 'DMA-01 Pusat Kota').trim(),
        String(p.condition || 'Baik'),
        JSON.stringify(coords),
        String(p.photo_url || ''),
        String(p.notes || '')
      );
      importedPipes++;
    }

    for (const a of inAccessories) {
      const lat = Number(a.lat);
      const lng = Number(a.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;

      let code = String(a.code || '').trim();
      if (!code || checkAccCode.get(code)) {
        code = generateNextCode('accessories', 'AKS');
      }

      const subType = String(a.sub_type || 'Gate Valve');
      insertAcc.run(
        code,
        String(a.name || `${subType} ${code}`).trim(),
        String(a.category || 'Valve'),
        subType,
        String(a.size_spec || ''),
        a.diameter_mm !== undefined && a.diameter_mm !== '' && a.diameter_mm !== null ? Number(a.diameter_mm) : 100,
        String(a.brand_material || ''),
        String(a.mounting_type || 'Box Chamber'),
        String(a.valve_status || ''),
        a.install_year ? Number(a.install_year) : null,
        String(a.dma_zone || 'DMA-01 Pusat Kota').trim(),
        String(a.condition || 'Baik'),
        Number(lat.toFixed(7)),
        Number(lng.toFixed(7)),
        a.elevation_m !== undefined && a.elevation_m !== '' && a.elevation_m !== null && Number.isFinite(Number(a.elevation_m))
          ? Number(a.elevation_m)
          : null,
        String(a.photo_url || ''),
        String(a.notes || '')
      );
      importedAccessories++;
    }

    db.exec('COMMIT');

    res.json({
      importedPipes,
      importedAccessories,
      pipes: getAllPipes(),
      accessories: getAllAccessories(),
      settings: getSettings(),
      nextPipeCode: generateNextCode('pipes', 'PIP'),
      nextAccessoryCode: generateNextCode('accessories', 'AKS'),
    });
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore rollback error
    }
    res.status(500).json({ error: err.message });
  }
});

// Admin utilities: clear all or reload sample network
app.post('/api/admin/clear-all', (_req, res) => {
  try {
    db.exec('DELETE FROM pipes; DELETE FROM accessories;');
    db.prepare("INSERT OR REPLACE INTO app_settings (key, value) VALUES ('initial_seeded', '1')").run();
    res.json({
      pipes: [],
      accessories: [],
      nextPipeCode: 'PIP-001',
      nextAccessoryCode: 'AKS-001',
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/admin/reset-sample', (_req, res) => {
  try {
    seedSampleData(true);
    res.json({
      pipes: getAllPipes(),
      accessories: getAllAccessories(),
      nextPipeCode: generateNextCode('pipes', 'PIP'),
      nextAccessoryCode: generateNextCode('accessories', 'AKS'),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

async function startServer() {
  if (isDev) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      root: ROOT_DIR,
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(DIST_DIR)) {
    app.use(express.static(DIST_DIR));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(DIST_DIR, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`\n💧 SIJARING PDAM WebGIS berjalan di:`);
    console.log(`   ➜ Lokal   : http://localhost:${PORT}`);
    const nets = os.networkInterfaces();
    for (const name of Object.keys(nets)) {
      for (const net of nets[name] || []) {
        if (net.family === 'IPv4' && !net.internal) {
          console.log(`   ➜ Jaringan: http://${net.address}:${PORT} (bisa dibuka dari HP satu Wi-Fi)`);
        }
      }
    }
  });
}

startServer();
