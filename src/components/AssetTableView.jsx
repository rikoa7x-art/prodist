import React, { useState } from 'react';
import { MapPin, Pencil, Trash2, Plus, GitCommitHorizontal, Disc } from 'lucide-react';
import { getConditionBadgeClass, getAccessoryMeta } from '../constants/pdamConfig';

export default function AssetTableView({
  pipes,
  accessories,
  onJumpToMap,
  onEditAsset,
  onDeleteAsset,
  onStartDrawPipe,
  onStartPlaceAccessory,
}) {
  const [subTab, setSubTab] = useState('pipes');

  return (
    <div className="flex h-full flex-col overflow-hidden bg-slate-50 p-4 sm:p-6">
      <div className="mx-auto flex h-full w-full max-w-7xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        {/* Sub-tab header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSubTab('pipes')}
              className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                subTab === 'pipes'
                  ? 'bg-sky-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <GitCommitHorizontal className="h-4 w-4" />
              <span>Jaringan Pipa ({pipes.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('accessories')}
              className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                subTab === 'accessories'
                  ? 'bg-teal-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <Disc className="h-4 w-4" />
              <span>Aksesoris & Valve ({accessories.length})</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            {subTab === 'pipes' ? (
              <button
                type="button"
                onClick={onStartDrawPipe}
                className="flex items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-sky-700"
              >
                <Plus className="h-4 w-4" />
                <span>Gambar Pipa di Peta</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onStartPlaceAccessory}
                className="flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-teal-700"
              >
                <Plus className="h-4 w-4" />
                <span>Tambah Aksesoris di Peta</span>
              </button>
            )}
          </div>
        </div>

        {/* Scrollable table */}
        <div className="flex-1 overflow-auto">
          {subTab === 'pipes' ? (
            <table className="w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 z-10 bg-slate-100 text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-bold">Kode</th>
                  <th className="px-4 py-3 font-bold">Nama Ruas / Jalan</th>
                  <th className="px-4 py-3 font-bold">Zona / DMA</th>
                  <th className="px-4 py-3 font-bold">Fungsi</th>
                  <th className="px-4 py-3 font-bold">Material & Ø</th>
                  <th className="px-4 py-3 text-right font-bold">Panjang (m)</th>
                  <th className="px-4 py-3 font-bold">Thn Pasang</th>
                  <th className="px-4 py-3 font-bold">Kondisi</th>
                  <th className="px-4 py-3 text-right font-bold">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pipes.map((p) => (
                  <tr key={p.id} className="hover:bg-sky-50/50">
                    <td className="px-4 py-3 font-mono font-bold text-sky-700">{p.code}</td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-800">{p.name}</div>
                      {p.notes && (
                        <div className="line-clamp-1 max-w-xs text-[11px] text-slate-400">
                          {p.notes}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{p.dma_zone}</td>
                    <td className="px-4 py-3 text-slate-600">{p.network_type}</td>
                    <td className="px-4 py-3 font-semibold text-slate-800">
                      {p.material} • Ø{p.diameter_mm} mm
                      <span className="ml-1 text-[10px] font-normal text-slate-400">
                        ({p.pressure_class})
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-slate-800">
                      {Number(p.length_installed_m).toLocaleString('id-ID', {
                        minimumFractionDigits: 1,
                        maximumFractionDigits: 1,
                      })}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{p.install_year || '-'}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${getConditionBadgeClass(
                          p.condition
                        )}`}
                      >
                        {p.condition}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onJumpToMap({ type: 'pipe', item: p })}
                          title="Lihat lokasi di peta"
                          className="rounded-lg border border-slate-200 bg-white p-1.5 text-sky-600 hover:bg-sky-50"
                        >
                          <MapPin className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditAsset({ type: 'pipe', item: p })}
                          title="Edit data pipa"
                          className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteAsset({ type: 'pipe', item: p })}
                          title="Hapus pipa"
                          className="rounded-lg border border-rose-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {pipes.length === 0 && (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-slate-400">
                      Tidak ada data pipa yang sesuai filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          ) : (
            <table className="w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 z-10 bg-slate-100 text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-bold">Kode</th>
                  <th className="px-4 py-3 font-bold">Jenis Komponen</th>
                  <th className="px-4 py-3 font-bold">Nama Aset / Patokan</th>
                  <th className="px-4 py-3 font-bold">Ukuran / Spek</th>
                  <th className="px-4 py-3 font-bold">Zona / DMA</th>
                  <th className="px-4 py-3 font-bold">Posisi & Status</th>
                  <th className="px-4 py-3 font-bold">Koordinat</th>
                  <th className="px-4 py-3 font-bold">Kondisi</th>
                  <th className="px-4 py-3 text-right font-bold">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {accessories.map((a) => {
                  const meta = getAccessoryMeta(a.category, a.sub_type);
                  return (
                    <tr key={a.id} className="hover:bg-teal-50/40">
                      <td className="px-4 py-3 font-mono font-bold text-teal-700">{a.code}</td>
                      <td className="px-4 py-3">
                        <span
                          className="mr-1.5 inline-flex items-center justify-center rounded px-1.5 py-0.5 text-[9px] font-extrabold text-white"
                          style={{ backgroundColor: meta.color }}
                        >
                          {meta.short}
                        </span>
                        <span className="font-semibold text-slate-800">{a.sub_type}</span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-800">{a.name}</div>
                        {a.brand_material && (
                          <div className="text-[11px] text-slate-400">{a.brand_material}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-700">
                        {a.size_spec || `Ø ${a.diameter_mm} mm`}
                      </td>
                      <td className="px-4 py-3 text-slate-600">{a.dma_zone}</td>
                      <td className="px-4 py-3 text-slate-600">
                        {a.mounting_type}
                        {a.valve_status ? (
                          <span className="ml-1 text-[10px] font-semibold text-sky-700">
                            ({a.valve_status})
                          </span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-500">
                        {Number(a.lat).toFixed(5)}, {Number(a.lng).toFixed(5)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${getConditionBadgeClass(
                            a.condition
                          )}`}
                        >
                          {a.condition}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onJumpToMap({ type: 'accessory', item: a })}
                            title="Lihat titik di peta"
                            className="rounded-lg border border-slate-200 bg-white p-1.5 text-teal-600 hover:bg-teal-50"
                          >
                            <MapPin className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onEditAsset({ type: 'accessory', item: a })}
                            title="Edit aksesoris"
                            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteAsset({ type: 'accessory', item: a })}
                            title="Hapus aksesoris"
                            className="rounded-lg border border-rose-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {accessories.length === 0 && (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-slate-400">
                      Tidak ada data aksesoris yang sesuai filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
