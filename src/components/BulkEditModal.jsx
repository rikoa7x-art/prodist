import React, { useState } from 'react';
import { X, Check, Layers } from 'lucide-react';
import {
  PIPE_MATERIALS,
  PIPE_DIAMETERS,
  NETWORK_TYPES,
  INSTALLATION_POSITIONS,
  PIPE_CONDITIONS,
  MOUNTING_TYPES,
  VALVE_STATUS_OPTIONS,
} from '../constants/pdamConfig';

const KEEP = '__KEEP__';

export default function BulkEditModal({
  selectedPipes = [],
  selectedAccessories = [],
  existingZones = [],
  onSave,
  onClose,
}) {
  const pipeCount = selectedPipes.length;
  const accCount = selectedAccessories.length;
  const totalCount = pipeCount + accCount;

  // Shared fields
  const [dmaZoneMode, setDmaZoneMode] = useState(KEEP);
  const [customDmaZone, setCustomDmaZone] = useState('');
  const [condition, setCondition] = useState(KEEP);
  const [installYear, setInstallYear] = useState('');

  // Pipe-specific fields
  const [material, setMaterial] = useState(KEEP);
  const [diameterMm, setDiameterMm] = useState(KEEP);
  const [networkType, setNetworkType] = useState(KEEP);
  const [pressureClass, setPressureClass] = useState('');
  const [installationPos, setInstallationPos] = useState(KEEP);
  const [depthCm, setDepthCm] = useState('');

  // Accessory-specific fields
  const [mountingType, setMountingType] = useState(KEEP);
  const [valveStatus, setValveStatus] = useState(KEEP);
  const [accDiameterMm, setAccDiameterMm] = useState(KEEP);
  const [brandMaterial, setBrandMaterial] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    const pipePatch = {};
    const accessoryPatch = {};

    const resolvedZone =
      dmaZoneMode === '__CUSTOM__'
        ? customDmaZone.trim()
        : dmaZoneMode !== KEEP
          ? dmaZoneMode
          : '';

    if (resolvedZone) {
      pipePatch.dma_zone = resolvedZone;
      accessoryPatch.dma_zone = resolvedZone;
    }

    if (condition !== KEEP) {
      pipePatch.condition = condition;
      accessoryPatch.condition =
        condition === 'Rawan / Tua' ? 'Perlu Perawatan / Macet' : condition;
    }

    if (installYear.trim() !== '') {
      const yr = Number(installYear);
      if (Number.isFinite(yr) && yr >= 1950 && yr <= 2100) {
        pipePatch.install_year = yr;
        accessoryPatch.install_year = yr;
      }
    }

    if (pipeCount > 0) {
      if (material !== KEEP) pipePatch.material = material;
      if (diameterMm !== KEEP) pipePatch.diameter_mm = Number(diameterMm);
      if (networkType !== KEEP) pipePatch.network_type = networkType;
      if (pressureClass.trim() !== '') pipePatch.pressure_class = pressureClass.trim();
      if (installationPos !== KEEP) pipePatch.installation_pos = installationPos;
      if (depthCm.trim() !== '') pipePatch.depth_cm = Number(depthCm);
    }

    if (accCount > 0) {
      if (mountingType !== KEEP) accessoryPatch.mounting_type = mountingType;
      if (valveStatus !== KEEP) accessoryPatch.valve_status = valveStatus;
      if (accDiameterMm !== KEEP) {
        const d = Number(accDiameterMm);
        const diaInfo = PIPE_DIAMETERS.find((x) => x.mm === d);
        accessoryPatch.diameter_mm = d;
        accessoryPatch.size_spec = diaInfo ? `Ø ${d} mm (${diaInfo.inch})` : `Ø ${d} mm`;
      }
      if (brandMaterial.trim() !== '') accessoryPatch.brand_material = brandMaterial.trim();
    }

    const hasPipeChanges = pipeCount > 0 && Object.keys(pipePatch).length > 0;
    const hasAccChanges = accCount > 0 && Object.keys(accessoryPatch).length > 0;

    if (!hasPipeChanges && !hasAccChanges) {
      setError('Pilih minimal satu atribut yang ingin diubah untuk objek terpilih.');
      return;
    }

    setSaving(true);
    try {
      await onSave({ pipePatch, accessoryPatch });
    } catch (err) {
      setError(err.message || 'Gagal menyimpan perubahan massal.');
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-slate-900/60 p-3 backdrop-blur-xs">
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 bg-gradient-to-r from-slate-900 to-sky-800 px-5 py-3.5 text-white">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-500/25">
              <Layers className="h-4 w-4 text-sky-300" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold">
                Edit Atribut Massal ({totalCount} Objek Terpilih)
              </h2>
              <p className="text-[11px] text-sky-200">
                {pipeCount} Ruas Pipa &amp; {accCount} Aksesoris • Kolom bertanda &ldquo;Tidak Diubah&rdquo; akan tetap mempertahankan data aslinya
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-sky-100 hover:bg-white/15 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto p-5 space-y-5 text-xs">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 font-semibold text-rose-700">
              {error}
            </div>
          )}

          {/* SECTION 1: UMUM (PIPA & AKSESORIS) */}
          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="font-extrabold tracking-wider text-slate-500 uppercase">
              1. Atribut Umum ({totalCount} Objek)
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Zona / Wilayah DMA</label>
                <select
                  value={dmaZoneMode}
                  onChange={(e) => setDmaZoneMode(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 font-medium text-slate-800"
                >
                  <option value={KEEP}>— Tidak Diubah —</option>
                  {existingZones.map((z) => (
                    <option key={z} value={z}>
                      {z}
                    </option>
                  ))}
                  <option value="__CUSTOM__">+ Ketik Zona DMA Baru...</option>
                </select>
                {dmaZoneMode === '__CUSTOM__' && (
                  <input
                    type="text"
                    value={customDmaZone}
                    onChange={(e) => setCustomDmaZone(e.target.value)}
                    placeholder="Contoh: DMA-03 Utara"
                    className="mt-1.5 w-full rounded-xl border border-sky-400 bg-white px-2.5 py-1.5 text-slate-800 focus:outline-none"
                  />
                )}
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">Kondisi Aset</label>
                <select
                  value={condition}
                  onChange={(e) => setCondition(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 font-medium text-slate-800"
                >
                  <option value={KEEP}>— Tidak Diubah —</option>
                  {PIPE_CONDITIONS.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.value}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">Tahun Pasang</label>
                <input
                  type="number"
                  min="1950"
                  max="2100"
                  value={installYear}
                  onChange={(e) => setInstallYear(e.target.value)}
                  placeholder="Kosongkan = tetap"
                  className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-slate-800"
                />
              </div>
            </div>
          </div>

          {/* SECTION 2: KHUSUS RUAS PIPA */}
          {pipeCount > 0 && (
            <div className="space-y-3 rounded-xl border border-sky-200 bg-sky-50/40 p-4">
              <div className="font-extrabold tracking-wider text-sky-800 uppercase">
                2. Spesifikasi Ruas Pipa ({pipeCount} Ruas Terpilih)
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Material Pipa</label>
                  <select
                    value={material}
                    onChange={(e) => setMaterial(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 font-medium text-slate-800"
                  >
                    <option value={KEEP}>— Tidak Diubah —</option>
                    {PIPE_MATERIALS.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Diameter Pipa</label>
                  <select
                    value={diameterMm}
                    onChange={(e) => setDiameterMm(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 font-medium text-slate-800"
                  >
                    <option value={KEEP}>— Tidak Diubah —</option>
                    {PIPE_DIAMETERS.map((d) => (
                      <option key={d.mm} value={d.mm}>
                        Ø {d.mm} mm ({d.inch})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Fungsi Jaringan</label>
                  <select
                    value={networkType}
                    onChange={(e) => setNetworkType(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 font-medium text-slate-800"
                  >
                    <option value={KEEP}>— Tidak Diubah —</option>
                    {NETWORK_TYPES.map((n) => (
                      <option key={n.value} value={n.value}>
                        {n.value}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Posisi Pasang</label>
                  <select
                    value={installationPos}
                    onChange={(e) => setInstallationPos(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 font-medium text-slate-800"
                  >
                    <option value={KEEP}>— Tidak Diubah —</option>
                    {INSTALLATION_POSITIONS.map((pos) => (
                      <option key={pos} value={pos}>
                        {pos}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Kelas Tekanan (PN)</label>
                  <input
                    type="text"
                    value={pressureClass}
                    onChange={(e) => setPressureClass(e.target.value)}
                    placeholder="Kosongkan = tetap"
                    className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-slate-800"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Kedalaman (cm)</label>
                  <input
                    type="number"
                    min="0"
                    max="1000"
                    value={depthCm}
                    onChange={(e) => setDepthCm(e.target.value)}
                    placeholder="Kosongkan = tetap"
                    className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-slate-800"
                  />
                </div>
              </div>
            </div>
          )}

          {/* SECTION 3: KHUSUS AKSESORIS */}
          {accCount > 0 && (
            <div className="space-y-3 rounded-xl border border-teal-200 bg-teal-50/40 p-4">
              <div className="font-extrabold tracking-wider text-teal-800 uppercase">
                3. Spesifikasi Aksesoris &amp; Valve ({accCount} Titik Terpilih)
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Ukuran Diameter</label>
                  <select
                    value={accDiameterMm}
                    onChange={(e) => setAccDiameterMm(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 font-medium text-slate-800"
                  >
                    <option value={KEEP}>— Tidak Diubah —</option>
                    {PIPE_DIAMETERS.map((d) => (
                      <option key={d.mm} value={d.mm}>
                        Ø {d.mm} mm ({d.inch})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Posisi Pemasangan</label>
                  <select
                    value={mountingType}
                    onChange={(e) => setMountingType(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 font-medium text-slate-800"
                  >
                    <option value={KEEP}>— Tidak Diubah —</option>
                    {MOUNTING_TYPES.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Status Operasi Valve</label>
                  <select
                    value={valveStatus}
                    onChange={(e) => setValveStatus(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 font-medium text-slate-800"
                  >
                    <option value={KEEP}>— Tidak Diubah —</option>
                    {VALVE_STATUS_OPTIONS.filter(Boolean).map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Merek / Material</label>
                  <input
                    type="text"
                    value={brandMaterial}
                    onChange={(e) => setBrandMaterial(e.target.value)}
                    placeholder="Kosongkan = tetap"
                    className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-slate-800"
                  />
                </div>
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 font-bold text-slate-700 hover:bg-slate-100"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-1.5 rounded-xl bg-sky-600 px-5 py-2 font-extrabold text-white shadow-sm hover:bg-sky-700 disabled:opacity-50"
            >
              <Check className="h-4 w-4" />
              <span>{saving ? 'Menyimpan...' : `Terapkan ke ${totalCount} Objek`}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
