import React, { useState } from 'react';
import { X, Upload, Check, LocateFixed } from 'lucide-react';
import {
  ACCESSORY_CATALOG,
  MOUNTING_TYPES,
  VALVE_STATUS_OPTIONS,
  ACCESSORY_CONDITIONS,
  PIPE_DIAMETERS,
} from '../constants/pdamConfig';
import { AccessorySymbol } from '../utils/accessorySymbols';
import { apiFetch } from '../utils/apiFetch';

export default function AccessoryFormModal({
  initialData,
  pickedLatLng,
  defaultCode,
  existingZones,
  onSave,
  onClose,
}) {
  const isEdit = Boolean(initialData?.id);
  const initialCategory = initialData?.category || 'Valve';
  const defaultSubType =
    initialData?.sub_type || ACCESSORY_CATALOG[initialCategory]?.items[0]?.value || 'Gate Valve';

  const [form, setForm] = useState({
    code: initialData?.code || defaultCode || 'AKS-001',
    name: initialData?.name || '',
    category: initialCategory,
    sub_type: defaultSubType,
    size_spec: initialData?.size_spec || 'Ø 100 mm (4")',
    diameter_mm: initialData?.diameter_mm ?? 100,
    brand_material: initialData?.brand_material || '',
    mounting_type: initialData?.mounting_type || 'Box Chamber',
    valve_status:
      initialData?.valve_status !== undefined
        ? initialData.valve_status
        : initialCategory === 'Valve'
          ? 'Terbuka 100%'
          : '',
    install_year: initialData?.install_year || new Date().getFullYear(),
    dma_zone: initialData?.dma_zone || existingZones[0] || 'DMA-01 Pusat Kota',
    condition: initialData?.condition || 'Baik',
    lat: initialData?.lat ?? pickedLatLng?.lat ?? -6.9147,
    lng: initialData?.lng ?? pickedLatLng?.lng ?? 107.6098,
    elevation_m: initialData?.elevation_m ?? '',
    photo_url: initialData?.photo_url || '',
    notes: initialData?.notes || '',
  });

  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function updateField(key, value) {
    setForm((prev) => {
      const next = { ...prev, [key]: value };
      if (key === 'category') {
        const firstSub = ACCESSORY_CATALOG[value]?.items[0]?.value || '';
        next.sub_type = firstSub;
        if (value === 'Valve' && !next.valve_status) {
          next.valve_status = 'Terbuka 100%';
        } else if (value !== 'Valve' && firstSub !== 'Fire Hydrant') {
          next.valve_status = '';
        }
      }
      if (key === 'diameter_mm' && !isEdit) {
        const found = PIPE_DIAMETERS.find((d) => d.mm === Number(value));
        if (found) {
          next.size_spec = `Ø ${found.mm} mm (${found.inch})`;
        }
      }
      return next;
    });
  }

  function handleUseGps() {
    if (!navigator.geolocation) {
      setError('Browser tidak mendukung fitur GPS.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        updateField('lat', Number(pos.coords.latitude.toFixed(7)));
        updateField('lng', Number(pos.coords.longitude.toFixed(7)));
        if (pos.coords.altitude !== null && pos.coords.altitude !== undefined) {
          updateField('elevation_m', Math.round(pos.coords.altitude));
        }
      },
      () => setError('Tidak dapat mengambil lokasi GPS perangkat.'),
      { enableHighAccuracy: true, timeout: 10000 }
    );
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
    const latNum = Number(form.lat);
    const lngNum = Number(form.lng);
    if (!Number.isFinite(latNum) || !Number.isFinite(lngNum)) {
      setError('Koordinat Latitude dan Longitude harus berupa angka yang valid.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSave({
        ...form,
        name: form.name.trim() || `${form.sub_type} ${form.code}`,
        lat: latNum,
        lng: lngNum,
        diameter_mm: form.diameter_mm !== '' ? Number(form.diameter_mm) : 100,
        install_year: form.install_year ? Number(form.install_year) : null,
        elevation_m: form.elevation_m !== '' ? Number(form.elevation_m) : null,
      });
    } catch (err) {
      setError(err.message || 'Gagal menyimpan data aksesoris.');
      setSaving(false);
    }
  }

  const subTypeItems = ACCESSORY_CATALOG[form.category]?.items || [];

  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-slate-900/60 p-3 backdrop-blur-xs">
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 bg-teal-700 px-5 py-3.5 text-white">
          <div>
            <h2 className="text-base font-bold">
              {isEdit
                ? `Edit Aksesoris / Fasilitas (${initialData.code})`
                : 'Tambah Titik Aksesoris / Valve Baru'}
            </h2>
            <p className="text-xs text-teal-100">
              Koordinat: {Number(form.lat).toFixed(6)}, {Number(form.lng).toFixed(6)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-teal-100 hover:bg-teal-600 hover:text-white"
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

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Kode Aset</label>
              <input
                type="text"
                value={form.code}
                onChange={(e) => updateField('code', e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-800 focus:border-teal-500 focus:outline-none"
                required
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Nama Aset / Patokan Lokasi <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => updateField('name', e.target.value)}
                placeholder="Contoh: Gate Valve Isolasi Simpang Pasar Baru"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-800 focus:border-teal-500 focus:outline-none"
                autoFocus
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Kategori Komponen
              </label>
              <select
                value={form.category}
                onChange={(e) => updateField('category', e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 focus:border-teal-500 focus:outline-none"
              >
                {Object.keys(ACCESSORY_CATALOG).map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Jenis Aksesoris / Bangunan
              </label>
              <div className="flex items-center gap-2">
                <div
                  title={`Pratinjau simbol peta: ${form.sub_type}`}
                  className="flex h-9.5 w-9.5 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50"
                >
                  <AccessorySymbol category={form.category} subType={form.sub_type} size={18} />
                </div>
                <select
                  value={form.sub_type}
                  onChange={(e) => updateField('sub_type', e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800 focus:border-teal-500 focus:outline-none"
                >
                  {subTypeItems.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.value} ({item.short})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Diameter Utama (mm)
              </label>
              <input
                type="number"
                list="acc-diameters"
                value={form.diameter_mm}
                onChange={(e) => updateField('diameter_mm', e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-800 focus:border-teal-500 focus:outline-none"
              />
              <datalist id="acc-diameters">
                {PIPE_DIAMETERS.map((d) => (
                  <option key={d.mm} value={d.mm}>
                    Ø {d.mm} mm ({d.inch})
                  </option>
                ))}
              </datalist>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Spesifikasi Ukuran / Kapasitas
              </label>
              <input
                type="text"
                value={form.size_spec}
                onChange={(e) => updateField('size_spec', e.target.value)}
                placeholder='Contoh: Ø 150 mm (6") atau 200x100 mm'
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-800 focus:border-teal-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Merek / Material Body
              </label>
              <input
                type="text"
                value={form.brand_material}
                onChange={(e) => updateField('brand_material', e.target.value)}
                placeholder="Contoh: AVK Cast Iron PN 16"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-800 focus:border-teal-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Posisi Pemasangan
              </label>
              <select
                value={form.mounting_type}
                onChange={(e) => updateField('mounting_type', e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-teal-500 focus:outline-none"
              >
                {MOUNTING_TYPES.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Status Bukaan Valve
              </label>
              <select
                value={form.valve_status}
                onChange={(e) => updateField('valve_status', e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-teal-500 focus:outline-none"
              >
                {VALVE_STATUS_OPTIONS.map((st) => (
                  <option key={st || 'none'} value={st}>
                    {st || '— Tidak Berlaku —'}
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
                list="dma-zones-acc"
                value={form.dma_zone}
                onChange={(e) => updateField('dma_zone', e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-800 focus:border-teal-500 focus:outline-none"
              />
              <datalist id="dma-zones-acc">
                {existingZones.map((z) => (
                  <option key={z} value={z} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 rounded-xl border border-teal-100 bg-teal-50/50 p-3.5 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Latitude</label>
              <input
                type="number"
                step="any"
                value={form.lat}
                onChange={(e) => updateField('lat', e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono text-slate-800"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Longitude</label>
              <input
                type="number"
                step="any"
                value={form.lng}
                onChange={(e) => updateField('lng', e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono text-slate-800"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Elevasi (mdpl)
              </label>
              <input
                type="number"
                step="0.1"
                value={form.elevation_m}
                onChange={(e) => updateField('elevation_m', e.target.value)}
                placeholder="Opsional"
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800"
              />
            </div>
            <div className="flex items-end">
              <button
                type="button"
                onClick={handleUseGps}
                className="flex w-full items-center justify-center gap-1 rounded-lg bg-teal-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
              >
                <LocateFixed className="h-3.5 w-3.5" />
                <span>Ambil GPS</span>
              </button>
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
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-800 focus:border-teal-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Kondisi Fisik</label>
              <select
                value={form.condition}
                onChange={(e) => updateField('condition', e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 focus:border-teal-500 focus:outline-none"
              >
                {ACCESSORY_CONDITIONS.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.value}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Foto Lapangan</label>
              <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600 hover:border-teal-400 hover:bg-teal-50 hover:text-teal-700">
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
                alt="Preview aksesoris"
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
              Catatan Teknis / Patokan Lapangan
            </label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => updateField('notes', e.target.value)}
              placeholder="Contoh: Box chamber di depan ruko No. 12, kunci T ukuran 24mm..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-800 focus:border-teal-500 focus:outline-none"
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
              className="flex items-center gap-1.5 rounded-xl bg-teal-600 px-5 py-2 text-xs font-bold text-white shadow-md hover:bg-teal-700 disabled:opacity-50"
            >
              <Check className="h-4 w-4" />
              <span>{saving ? 'Menyimpan...' : isEdit ? 'Simpan Perubahan' : 'Simpan Aksesoris'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
