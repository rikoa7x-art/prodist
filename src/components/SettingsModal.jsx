import React, { useState } from 'react';
import { X, Upload, Download, Trash2, RotateCcw, Building2, Check } from 'lucide-react';

export default function SettingsModal({
  settings,
  onSaveSettings,
  onOpenSaveImport,
  onClearAllData,
  onResetSampleData,
  onClose,
}) {
  const [orgName, setOrgName] = useState(settings?.org_name || '');
  const [unitName, setUnitName] = useState(settings?.unit_name || '');
  const [statusMsg, setStatusMsg] = useState('');

  async function handleSaveOrg(e) {
    e.preventDefault();
    await onSaveSettings({ org_name: orgName, unit_name: unitName });
    setStatusMsg('Identitas instansi berhasil disimpan.');
  }

  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-slate-900/60 p-3 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-800 px-5 py-3.5 text-white">
          <div className="flex items-center gap-2">
            <Building2 className="h-5 w-5 text-sky-400" />
            <h2 className="text-sm font-bold">Pengaturan Instansi & Manajemen Data GIS</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-300 hover:bg-slate-700 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 space-y-5 text-xs">
          {statusMsg && (
            <div className="rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 font-semibold text-sky-800">
              {statusMsg}
            </div>
          )}

          <form onSubmit={handleSaveOrg} className="space-y-3">
            <div className="font-bold tracking-wider text-slate-400 uppercase">
              1. Identitas PDAM / SPAM (Tampil di Header & Laporan Excel)
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">
                Nama PERUMDA / PDAM / Pengelola Air
              </label>
              <input
                type="text"
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-800 focus:border-sky-500 focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">
                Nama Cabang / Unit / Wilayah Pelayanan
              </label>
              <input
                type="text"
                value={unitName}
                onChange={(e) => setUnitName(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-800 focus:border-sky-500 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 font-bold text-white hover:bg-sky-700"
            >
              <Check className="h-4 w-4" />
              <span>Simpan Identitas</span>
            </button>
          </form>

          <div className="border-t border-slate-200 pt-4 space-y-2.5">
            <div className="font-bold tracking-wider text-slate-400 uppercase">
              2. Save As &amp; Impor File (JSON / KML / GeoJSON)
            </div>
            <p className="text-slate-500">
              Simpan cadangan proyek ke komputer dalam format JSON atau Google Earth KML, atau impor
              kembali file KML / JSON / GeoJSON ke peta.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSaveImport?.('save');
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 font-bold text-white hover:bg-sky-700"
              >
                <Download className="h-4 w-4" />
                <span>Save As (JSON / KML)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSaveImport?.('import');
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2 font-bold text-emerald-800 hover:bg-emerald-100"
              >
                <Upload className="h-4 w-4" />
                <span>Impor dari KML / JSON</span>
              </button>
            </div>
          </div>

          <div className="border-t border-slate-200 pt-4 space-y-2.5">
            <div className="font-bold tracking-wider text-slate-400 uppercase">
              3. Reset / Mulai Pendataan Baru
            </div>
            <p className="text-slate-500">
              Saat aplikasi pertama dibuka, sistem memuat contoh jaringan PDAM agar Anda bisa
              mencoba fitur-fiturnya. Klik tombol di bawah untuk mengosongkan data contoh dan mulai
              mendata wilayah Anda sendiri.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onClearAllData}
                className="flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 font-bold text-rose-700 hover:bg-rose-600 hover:text-white"
              >
                <Trash2 className="h-4 w-4" />
                <span>Kosongkan Semua Data (Mulai Baru)</span>
              </button>
              <button
                type="button"
                onClick={onResetSampleData}
                className="flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 font-semibold text-slate-700 hover:bg-slate-100"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Muat Ulang Data Contoh</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
