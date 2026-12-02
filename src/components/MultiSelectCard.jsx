import React from 'react';
import {
  X,
  Pencil,
  Move,
  Merge,
  Trash2,
  Maximize2,
  Layers,
} from 'lucide-react';
import {
  getPipeColor,
  getAccessoryMeta,
  formatMeters,
} from '../constants/pdamConfig';

export default function MultiSelectCard({
  selectedPipes = [],
  selectedAccessories = [],
  colorMode = 'diameter',
  isMoveMode = false,
  onRemoveItem,
  onClearSelection,
  onZoomSelection,
  onToggleMoveSelection,
  onOpenBulkEdit,
  onMergeSelectedPipes,
  onBulkDelete,
}) {
  const totalCount = selectedPipes.length + selectedAccessories.length;
  if (totalCount < 2) return null;

  const totalPipeLength = selectedPipes.reduce(
    (sum, p) => sum + (Number(p.length_installed_m) || 0),
    0
  );

  return (
    <div
      data-map-ui="true"
      className="pointer-events-auto absolute right-14 bottom-7 left-3 z-[490] flex max-h-[calc(100%-7.5rem)] flex-col overflow-hidden rounded-2xl border border-sky-200 bg-white shadow-2xl sm:left-auto sm:w-92"
    >
      {/* Header */}
      <div className="flex shrink-0 items-start justify-between bg-gradient-to-r from-slate-900 via-sky-900 to-sky-700 px-4 py-2.5 text-white">
        <div className="min-w-0 pr-2">
          <div className="flex items-center gap-1.5">
            <Layers className="h-3.5 w-3.5 text-sky-300" />
            <span className="text-[10px] font-extrabold tracking-wider text-sky-200 uppercase">
              Multi-Seleksi Objek
            </span>
          </div>
          <h3 className="mt-0.5 text-sm font-extrabold">
            {totalCount} Objek Terpilih
          </h3>
        </div>
        <button
          type="button"
          onClick={onClearSelection}
          title="Batalkan semua pilihan (Esc)"
          className="shrink-0 rounded-lg p-1 text-white/80 hover:bg-white/15 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Summary Stats */}
      <div className="grid shrink-0 grid-cols-2 gap-2 border-b border-slate-100 bg-slate-50 px-3.5 py-2.5 text-xs">
        <div className="rounded-xl border border-sky-100 bg-white px-2.5 py-1.5">
          <div className="text-[10px] font-semibold text-slate-400">Ruas Pipa</div>
          <div className="font-extrabold text-sky-700">
            {selectedPipes.length} ruas
          </div>
          <div className="text-[10px] font-medium text-slate-500">
            {formatMeters(totalPipeLength)}
          </div>
        </div>
        <div className="rounded-xl border border-teal-100 bg-white px-2.5 py-1.5">
          <div className="text-[10px] font-semibold text-slate-400">Aksesoris &amp; Valve</div>
          <div className="font-extrabold text-teal-700">
            {selectedAccessories.length} titik
          </div>
          <div className="text-[10px] font-medium text-slate-500">
            Siap edit / geser bersama
          </div>
        </div>
      </div>

      {/* Selected Object List */}
      <div className="min-h-0 flex-1 divide-y divide-slate-100 overflow-y-auto px-2 py-1 text-xs">
        {selectedPipes.map((p) => {
          const color = getPipeColor(p, colorMode);
          return (
            <div
              key={`pipe-${p.id}`}
              className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 hover:bg-sky-50/60"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span
                    className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: color }}
                  />
                  <span className="font-mono text-[11px] font-bold text-sky-700">
                    {p.code}
                  </span>
                  <span className="truncate font-semibold text-slate-800">{p.name}</span>
                </div>
                <div className="pl-4 text-[10px] text-slate-500">
                  {p.material} • Ø{p.diameter_mm} mm • {Math.round(p.length_installed_m)} m
                </div>
              </div>
              <button
                type="button"
                onClick={() => onRemoveItem({ type: 'pipe', id: p.id })}
                title="Keluarkan dari pilihan"
                className="rounded p-1 text-slate-400 hover:bg-slate-200/70 hover:text-rose-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}

        {selectedAccessories.map((a) => {
          const meta = getAccessoryMeta(a.category, a.sub_type);
          return (
            <div
              key={`acc-${a.id}`}
              className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 hover:bg-teal-50/60"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span
                    className="inline-flex shrink-0 items-center justify-center rounded px-1 py-0.5 text-[8.5px] font-extrabold text-white"
                    style={{ backgroundColor: meta.color }}
                  >
                    {meta.short}
                  </span>
                  <span className="font-mono text-[11px] font-bold text-teal-700">
                    {a.code}
                  </span>
                  <span className="truncate font-semibold text-slate-800">{a.name}</span>
                </div>
                <div className="pl-6 text-[10px] text-slate-500">
                  {a.sub_type} • {a.size_spec || `Ø${a.diameter_mm} mm`}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onRemoveItem({ type: 'accessory', id: a.id })}
                title="Keluarkan dari pilihan"
                className="rounded p-1 text-slate-400 hover:bg-slate-200/70 hover:text-rose-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>

      {/* Tip Banner */}
      <div className="border-t border-slate-100 bg-sky-50/60 px-3.5 py-1.5 text-[10.5px] text-slate-600">
        <b>Tip:</b> Seret tombol <b>✥ Seret Geser</b> di atas kotak putus-putus peta untuk memindahkan semua objek sekaligus, atau gunakan <b>Shift+Klik/Drag</b> untuk menambah pilihan.
      </div>

      {/* Actions Footer */}
      <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-t border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
        <button
          type="button"
          onClick={onZoomSelection}
          title="Perbesar peta ke seluruh objek terpilih"
          className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-100"
        >
          <Maximize2 className="h-3.5 w-3.5 text-sky-600" />
          <span>Fokus</span>
        </button>

        <button
          type="button"
          onClick={onOpenBulkEdit}
          className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1.5 font-bold text-white hover:bg-sky-700"
        >
          <Pencil className="h-3.5 w-3.5" />
          <span>Edit Massal</span>
        </button>

        <button
          type="button"
          onClick={onToggleMoveSelection}
          title="Mode Geser Bersama: seret di mana saja pada peta untuk memindahkan seluruh objek terpilih (Pintasan: G)"
          className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 font-bold transition ${
            isMoveMode
              ? 'border-sky-700 bg-sky-700 text-white shadow-xs'
              : 'border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100'
          }`}
        >
          <Move className="h-3.5 w-3.5" />
          <span>{isMoveMode ? 'Sedang Geser' : 'Geser'}</span>
        </button>

        {selectedPipes.length === 2 && selectedAccessories.length === 0 && onMergeSelectedPipes && (
          <button
            type="button"
            onClick={onMergeSelectedPipes}
            title="Gabungkan ke-2 ruas pipa yang dipilih menjadi 1 ruas utuh"
            className="flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 font-bold text-indigo-800 hover:bg-indigo-100"
          >
            <Merge className="h-3.5 w-3.5" />
            <span>Gabung 2 Pipa</span>
          </button>
        )}

        <button
          type="button"
          onClick={onBulkDelete}
          title="Hapus seluruh objek terpilih sekaligus (Delete) — Bisa di-Undo!"
          className="flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 font-bold text-rose-600 hover:bg-rose-600 hover:text-white"
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>Hapus ({totalCount})</span>
        </button>
      </div>
    </div>
  );
}
