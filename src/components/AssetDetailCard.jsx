import React from 'react';
import { X, Pencil, Move, GitBranch, Scissors, Trash2, MapPin, Calendar, ExternalLink, CopyPlus } from 'lucide-react';
import {
  getConditionBadgeClass,
  getAccessoryMeta,
  formatMeters,
} from '../constants/pdamConfig';
import { AccessorySymbol } from '../utils/accessorySymbols';

export default function AssetDetailCard({
  selectedAsset,
  onClose,
  onEditData,
  onEditGeometry,
  onDuplicateParallel,
  onSplitPipe,
  onDelete,
  onZoomTo,
}) {
  if (!selectedAsset?.item) return null;

  const isPipe = selectedAsset.type === 'pipe';
  const item = selectedAsset.item;
  const accMeta = !isPipe ? getAccessoryMeta(item.category, item.sub_type) : null;

  return (
    <div
      data-map-ui="true"
      className="pointer-events-auto absolute right-14 bottom-7 left-3 z-[490] flex max-h-[calc(100%-7.5rem)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:left-auto sm:w-88"
    >
      <div
        className={`flex shrink-0 items-start justify-between px-4 py-2.5 text-white ${
          isPipe ? 'bg-gradient-to-r from-sky-700 to-blue-700' : 'bg-gradient-to-r from-teal-700 to-emerald-700'
        }`}
      >
        <div className="min-w-0 pr-2">
          <div className="flex items-center gap-2">
            <span className="shrink-0 whitespace-nowrap rounded bg-white/20 px-1.5 py-0.5 text-[10px] font-extrabold tracking-wide">
              {item.code}
            </span>
            <span className="truncate text-[11px] font-medium text-white/85">
              {isPipe ? item.network_type : `${item.category} • ${item.sub_type}`}
            </span>
          </div>
          <h3 className="mt-0.5 truncate text-sm font-bold">{item.name}</h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="shrink-0 rounded-lg p-1 text-white/80 hover:bg-white/15 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-3.5 space-y-2.5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${getConditionBadgeClass(
              item.condition
            )}`}
          >
            Kondisi: {item.condition}
          </span>
          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
            {item.dma_zone}
          </span>
        </div>

        {item.photo_url && (
          <a
            href={item.photo_url}
            target="_blank"
            rel="noreferrer"
            className="group relative block overflow-hidden rounded-xl border border-slate-200"
          >
            <img
              src={item.photo_url}
              alt={item.name}
              className="h-36 w-full object-cover transition group-hover:scale-105"
            />
            <span className="absolute right-2 bottom-2 flex items-center gap-1 rounded-md bg-slate-900/75 px-2 py-1 text-[10px] font-semibold text-white">
              <ExternalLink className="h-3 w-3" /> Buka Foto
            </span>
          </a>
        )}

        {isPipe ? (
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3">
            <div>
              <div className="text-[10px] text-slate-400">Material & Diameter</div>
              <div className="font-bold text-slate-800">
                {item.material} • Ø {item.diameter_mm} mm
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">Panjang Terpasang</div>
              <div className="font-bold text-sky-700">{formatMeters(item.length_installed_m)}</div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">Kelas Tekanan</div>
              <div className="font-semibold text-slate-700">{item.pressure_class || '-'}</div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">Posisi & Kedalaman</div>
              <div className="font-semibold text-slate-700">
                {item.installation_pos} ({item.depth_cm ?? 0} cm)
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">Tahun Pasang</div>
              <div className="flex items-center gap-1 font-semibold text-slate-700">
                <Calendar className="h-3 w-3 text-slate-400" />
                {item.install_year || '-'}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">Jumlah Titik Jalur</div>
              <div className="font-semibold text-slate-700">
                {item.coordinates?.length || 0} titik ({item.length_map_m} m peta)
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3">
            <div>
              <div className="text-[10px] text-slate-400">Jenis Komponen</div>
              <div className="flex items-center gap-1.5 font-bold text-slate-800">
                <AccessorySymbol category={item.category} subType={item.sub_type} size={15} />
                <span>
                  {accMeta?.value} ({accMeta?.short})
                </span>
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">Spesifikasi Ukuran</div>
              <div className="font-bold text-teal-700">
                {item.size_spec || `Ø ${item.diameter_mm} mm`}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">Merek / Material</div>
              <div className="font-semibold text-slate-700">{item.brand_material || '-'}</div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">Posisi & Operasi</div>
              <div className="font-semibold text-slate-700">
                {item.mounting_type}
                {item.valve_status ? ` • ${item.valve_status}` : ''}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">Koordinat GPS</div>
              <div className="font-mono text-[11px] text-slate-700">
                {Number(item.lat).toFixed(5)}, {Number(item.lng).toFixed(5)}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">Tahun & Elevasi</div>
              <div className="font-semibold text-slate-700">
                {item.install_year || '-'}
                {item.elevation_m !== null && item.elevation_m !== undefined
                  ? ` • ${item.elevation_m} mdpl`
                  : ''}
              </div>
            </div>
          </div>
        )}

        {item.notes && (
          <div className="rounded-xl border border-slate-100 bg-amber-50/50 px-3 py-2 text-slate-700">
            <span className="font-semibold text-slate-800">Catatan: </span>
            {item.notes}
          </div>
        )}
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-t border-slate-100 bg-slate-50/80 px-3.5 py-2.5 text-xs">
        <button
          type="button"
          onClick={() => onZoomTo(selectedAsset)}
          className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-100"
        >
          <MapPin className="h-3.5 w-3.5 text-sky-600" />
          <span>Fokus</span>
        </button>
        <button
          type="button"
          onClick={() => onEditData(selectedAsset)}
          className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1.5 font-semibold text-white hover:bg-sky-700"
        >
          <Pencil className="h-3.5 w-3.5" />
          <span>Edit Atribut</span>
        </button>
        <button
          type="button"
          onClick={() => onEditGeometry(selectedAsset)}
          className="flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 font-semibold text-sky-800 hover:bg-sky-100"
        >
          {isPipe ? <GitBranch className="h-3.5 w-3.5" /> : <Move className="h-3.5 w-3.5" />}
          <span>{isPipe ? 'Ubah Jalur' : 'Geser'}</span>
        </button>
        {isPipe && onDuplicateParallel && (
          <button
            type="button"
            onClick={() => onDuplicateParallel(selectedAsset.item)}
            title="Buat jalur pipa kedua sejajar di sisi kiri/kanan jalan yang sama"
            className="flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 font-semibold text-emerald-800 hover:bg-emerald-100"
          >
            <CopyPlus className="h-3.5 w-3.5" />
            <span>+ Pipa Sejajar</span>
          </button>
        )}
        {isPipe && onSplitPipe && (
          <button
            type="button"
            onClick={() => onSplitPipe(selectedAsset.item)}
            title="Potong ruas pipa & sisipkan Tee/Valve"
            className="flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 font-semibold text-amber-800 hover:bg-amber-100"
          >
            <Scissors className="h-3.5 w-3.5" />
            <span>Potong</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => onDelete(selectedAsset)}
          title="Hapus aset"
          className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-600 hover:text-white"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
