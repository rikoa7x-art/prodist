import React, { useMemo, useState } from 'react';
import { X, Upload, Check, Ruler, ArrowLeftFromLine, ArrowRightFromLine } from 'lucide-react';
import {
  PIPE_MATERIALS,
  PIPE_DIAMETERS,
  NETWORK_TYPES,
  INSTALLATION_POSITIONS,
  PIPE_CONDITIONS,
  polylineLengthMeters,
  formatMeters,
} from '../constants/pdamConfig';
import { offsetPolylineMeters } from '../utils/roadRouter';
import { apiFetch } from '../utils/apiFetch';

export default function PipeFormModal({
  initialData,
  drawnCoordinates,
  parallelSourcePipe,
  initialOffsetSide = 'right',
  initialOffsetDist = 4,
  suggestedStreet,
  defaultCode,
  existingZones,
  onSave,
  onClose,
}) {
  const isEdit = Boolean(initialData?.id);
  const [parallelSide, setParallelSide] = useState(
    initialOffsetSide === 'left' ? 'left' : 'right'
  );
  const [parallelDist, setParallelDist] = useState(Number(initialOffsetDist) || 4);

  const coords = useMemo(() => {
    if (parallelSourcePipe?.coordinates?.length >= 2) {
      const signed = parallelSide === 'left' ? -parallelDist : parallelDist;
      return offsetPolylineMeters(parallelSourcePipe.coordinates, signed);
    }
    return initialData?.coordinates || drawnCoordinates || [];
  }, [parallelSourcePipe, parallelSide, parallelDist, initialData, drawnCoordinates]);

  const mapLength = polylineLengthMeters(coords);
  const baseParallelName = parallelSourcePipe
    ? parallelSourcePipe.name.replace(/\s*\(Bahu\s+(?:Kiri|Kanan)[^)]*\)/gi, '').trim()
    : '';

  const [form, setForm] = useState({
    code: initialData?.code || defaultCode || 'PIP-001',
    name:
      initialData?.name ||
      (parallelSourcePipe
        ? `${baseParallelName} (Bahu ${initialOffsetSide === 'left' ? 'Kiri' : 'Kanan'} ${Number(initialOffsetDist) || 4}m)`
        : suggestedStreet
          ? `Ruas ${suggestedStreet}`
          : ''),
    network_type:
      initialData?.network_type ||
      parallelSourcePipe?.network_type ||
      'Distribusi Pembagi (Sekunder)',
    material: initialData?.material || parallelSourcePipe?.material || 'HDPE',
    diameter_mm: initialData?.diameter_mm ?? parallelSourcePipe?.diameter_mm ?? 100,
    pressure_class: initialData?.pressure_class || parallelSourcePipe?.pressure_class || 'PN 10',
    length_installed_m: initialData?.length_installed_m ?? mapLength,
    depth_cm: initialData?.depth_cm ?? parallelSourcePipe?.depth_cm ?? 80,
    installation_pos:
      initialData?.installation_pos || parallelSourcePipe?.installation_pos || 'Tanam Tanah',
    install_year: initialData?.install_year || new Date().getFullYear(),
    dma_zone:
      initialData?.dma_zone ||
      parallelSourcePipe?.dma_zone ||
      existingZones[0] ||
      'DMA-01 Pusat Kota',
    condition: initialData?.condition || 'Baik',
    photo_url: initialData?.photo_url || '',
    notes:
      initialData?.notes ||
      (parallelSourcePipe ? `Jalur pipa sejajar dengan ${parallelSourcePipe.code}` : ''),
  });

  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function updateField(key, value) {
    setForm((prev) => {
      const next = { ...prev, [key]: value };
      if (key === 'material') {
        const mat = PIPE_MATERIALS.find((m) => m.value === value);
        if (mat?.defaultPN) next.pressure_class = mat.defaultPN;
        if (mat?.defaultPos) next.installation_pos = mat.defaultPos;
        if (mat?.defaultDepth !== undefined) next.depth_cm = mat.defaultDepth;
      }
      return next;
    });
  }

  async function handlePhotoUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError('');
    try {
      const fd = new FormData();
      fd.append('photo', file);
      const res = await apiFetch('/api/upload', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal mengunggah foto');
      updateField('photo_url', data.url);
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.name.trim()) {
      setError('Nama ruas pipa wajib diisi.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSave({
        ...form,
        diameter_mm: Number(form.diameter_mm) || 100,
        length_installed_m: Number(form.length_installed_m) || mapLength,
        depth_cm: form.depth_cm !== '' ? Number(form.depth_cm) : 0,
        install_year: form.install_year ? Number(form.install_year) : null,
        coordinates: coords,
      });
    } catch (err) {
      setError(err.message || 'Gagal menyimpan data pipa.');
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-slate-900/60 p-3 backdrop-blur-xs">
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 bg-sky-700 px-5 py-3.5 text-white">
          <div>
            <h2 className="text-base font-bold">
              {isEdit ? `Edit Data Ruas Pipa (${initialData.code})` : 'Tambah Ruas Jaringan Pipa Baru'}
            </h2>
            <p className="text-xs text-sky-100">
              {coords.length} titik koordinat • Panjang tarikan peta: {formatMeters(mapLength)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-sky-100 hover:bg-sky-600 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto p-5 space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          {parallelSourcePipe && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs">
              <div className="font-semibold text-amber-900">
                Jalur Sejajar dari <b>{parallelSourcePipe.code}</b>:
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setParallelSide('left');
                    const newCoords = offsetPolylineMeters(
                      parallelSourcePipe.coordinates,
                      -parallelDist
                    );
                    setForm((prev) => ({
                      ...prev,
                      name: `${baseParallelName} (Bahu Kiri ${parallelDist}m)`,
                      length_installed_m: polylineLengthMeters(newCoords),
                    }));
                  }}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-bold transition ${
                    parallelSide === 'left'
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'border border-amber-300 bg-white text-amber-900 hover:bg-amber-100'
                  }`}
                >
                  <ArrowLeftFromLine className="h-3.5 w-3.5" />
                  <span>Bahu Kiri</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setParallelSide('right');
                    const newCoords = offsetPolylineMeters(
                      parallelSourcePipe.coordinates,
                      parallelDist
                    );
                    setForm((prev) => ({
                      ...prev,
                      name: `${baseParallelName} (Bahu Kanan ${parallelDist}m)`,
                      length_installed_m: polylineLengthMeters(newCoords),
                    }));
                  }}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-bold transition ${
                    parallelSide === 'right'
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'border border-amber-300 bg-white text-amber-900 hover:bg-amber-100'
                  }`}
                >
                  <span>Bahu Kanan</span>
                  <ArrowRightFromLine className="h-3.5 w-3.5" />
                </button>
                <select
                  value={parallelDist}
                  onChange={(e) => {
                    const nextDist = Number(e.target.value);
                    setParallelDist(nextDist);
                    const signed = parallelSide === 'left' ? -nextDist : nextDist;
                    const newCoords = offsetPolylineMeters(parallelSourcePipe.coordinates, signed);
                    setForm((prev) => ({
                      ...prev,
                      name: `${baseParallelName} (Bahu ${parallelSide === 'left' ? 'Kiri' : 'Kanan'} ${nextDist}m)`,
                      length_installed_m: polylineLengthMeters(newCoords),
                    }));
                  }}
                  className="rounded-lg border border-amber-300 bg-white px-2 py-1 font-bold text-amber-900"
                >
                  {[2, 3, 4, 5, 6, 8, 10, 12].map((m) => (
                    <option key={m} value={m}>
                      Jarak {m} m
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Kode Ruas Pipa</label>
              <input
                type="text"
                value={form.code}
                onChange={(e) => updateField('code', e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-800 focus:border-sky-500 focus:outline-none"
                required
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Nama Ruas / Lokasi Jalan <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => updateField('name', e.target.value)}
                placeholder="Contoh: Distribusi Sekunder Jl. Sudirman Segmen A"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-800 focus:border-sky-500 focus:outline-none"
                autoFocus
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Fungsi Jaringan</label>
              <select
                value={form.network_type}
                onChange={(e) => updateField('network_type', e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-sky-500 focus:outline-none"
              >
                {NETWORK_TYPES.map((n) => (
                  <option key={n.value} value={n.value}>
                    {n.value}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Wilayah / Zona DMA
              </label>
              <input
                type="text"
                list="dma-zones-pipe"
                value={form.dma_zone}
                onChange={(e) => updateField('dma_zone', e.target.value)}
                placeholder="Contoh: DMA-01 Pusat Kota"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-800 focus:border-sky-500 focus:outline-none"
              />
              <datalist id="dma-zones-pipe">
                {existingZones.map((z) => (
                  <option key={z} value={z} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Jenis Material</label>
              <select
                value={form.material}
                onChange={(e) => updateField('material', e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 focus:border-sky-500 focus:outline-none"
              >
                {PIPE_MATERIALS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Diameter &amp; Warna Standar
              </label>
              <select
                value={form.diameter_mm}
                onChange={(e) => updateField('diameter_mm', Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800 focus:border-sky-500 focus:outline-none"
              >
                {PIPE_DIAMETERS.map((d) => (
                  <option key={d.mm} value={d.mm}>
                    Ø {d.mm} mm ({d.inch}) — {d.colorName}
                  </option>
                ))}
                {!PIPE_DIAMETERS.some((d) => d.mm === Number(form.diameter_mm)) && (
                  <option value={form.diameter_mm}>Ø {form.diameter_mm} mm</option>
                )}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Kelas Tekanan / Seri
              </label>
              <input
                type="text"
                value={form.pressure_class}
                onChange={(e) => updateField('pressure_class', e.target.value)}
                placeholder="PN 10 / S-12.5 / Sch 40"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-800 focus:border-sky-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3.5 rounded-xl border border-sky-100 bg-sky-50/60 p-3.5 sm:grid-cols-3">
            <div>
              <label className="mb-1 flex items-center gap-1 text-xs font-semibold text-slate-700">
                <Ruler className="h-3.5 w-3.5 text-sky-600" />
                Panjang Terpasang (m)
              </label>
              <div className="flex gap-1.5">
                <input
                  type="number"
                  step="0.01"
                  min="0.1"
                  value={form.length_installed_m}
                  onChange={(e) => updateField('length_installed_m', e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm font-bold text-sky-900 focus:border-sky-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => updateField('length_installed_m', mapLength)}
                  title="Samakan dengan panjang peta otomatis"
                  className="rounded-lg border border-sky-200 bg-white px-2 text-[11px] font-semibold text-sky-700 hover:bg-sky-100"
                >
                  Auto
                </button>
              </div>
              <span className="mt-0.5 block text-[10px] text-slate-500">
                Ukur peta otomatis: {mapLength} m
              </span>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Posisi Pipa</label>
              <select
                value={form.installation_pos}
                onChange={(e) => updateField('installation_pos', e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-800 focus:border-sky-500 focus:outline-none"
              >
                {INSTALLATION_POSITIONS.map((pos) => (
                  <option key={pos} value={pos}>
                    {pos}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Kedalaman Tanam (cm)
              </label>
              <input
                type="number"
                min="0"
                max="1000"
                value={form.depth_cm}
                onChange={(e) => updateField('depth_cm', e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-800 focus:border-sky-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Tahun Pasang</label>
              <input
                type="number"
                min="1950"
                max="2100"
                value={form.install_year}
                onChange={(e) => updateField('install_year', e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-800 focus:border-sky-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Kondisi / Status</label>
              <select
                value={form.condition}
                onChange={(e) => updateField('condition', e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 focus:border-sky-500 focus:outline-none"
              >
                {PIPE_CONDITIONS.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.value}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Foto Lapangan</label>
              <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600 hover:border-sky-400 hover:bg-sky-50 hover:text-sky-700">
                <Upload className="h-4 w-4" />
                <span>{uploading ? 'Mengunggah...' : form.photo_url ? 'Ganti Foto' : 'Unggah Foto'}</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {form.photo_url && (
            <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-2">
              <img
                src={form.photo_url}
                alt="Preview pipa"
                className="h-16 w-24 rounded-lg object-cover"
              />
              <div className="flex-1 text-xs text-slate-600">Foto dokumentasi berhasil dilampirkan.</div>
              <button
                type="button"
                onClick={() => updateField('photo_url', '')}
                className="text-xs font-semibold text-rose-600 hover:underline"
              >
                Hapus Foto
              </button>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Catatan / Keterangan Lapangan
            </label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => updateField('notes', e.target.value)}
              placeholder="Contoh: Posisi pipa 1,5 m dari tepi trotoar utara, dilengkapi pita penanda biru..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-800 focus:border-sky-500 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving || uploading}
              className="flex items-center gap-1.5 rounded-xl bg-sky-600 px-5 py-2 text-xs font-bold text-white shadow-md hover:bg-sky-700 disabled:opacity-50"
            >
              <Check className="h-4 w-4" />
              <span>{saving ? 'Menyimpan...' : isEdit ? 'Simpan Perubahan' : 'Simpan Data Pipa'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
