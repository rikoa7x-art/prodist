import React from 'react';
import {
  MousePointer,
  SquareDashedMousePointer,
  Move,
  CheckSquare,
  Route,
  Minus,
  Radio,
  MapPinPlus,
  GitBranch,
  Scissors,
  Merge,
  Pipette,
  Pencil,
  Undo2,
  Redo2,
  Trash2,
  Ruler,
  Magnet,
  Link2,
  Zap,
  FileText,
  Check,
  X,
  Loader2,
  ArrowLeftFromLine,
  ArrowRightFromLine,
  ChevronUp,
} from 'lucide-react';
import {
  PIPE_MATERIALS,
  PIPE_DIAMETERS,
  NETWORK_TYPES,
  formatMeters,
} from '../constants/pdamConfig';
import { AccessorySymbol } from '../utils/accessorySymbols';

export const QUICK_ACCESSORY_PRESETS = [
  { category: 'Valve', sub_type: 'Gate Valve', short: 'GV', label: 'Gate Valve', color: '#dc2626' },
  { category: 'Fitting', sub_type: 'Tee', short: 'TEE', label: 'Tee', color: '#0f766e' },
  { category: 'Fitting', sub_type: 'Bend / Elbow', short: 'BND', label: 'Elbow', color: '#0d9488' },
  { category: 'Fitting', sub_type: 'Reducer', short: 'RED', label: 'Reducer', color: '#059669' },
  { category: 'Valve', sub_type: 'Air Valve', short: 'AV', label: 'Air Valve', color: '#0284c7' },
  { category: 'Valve', sub_type: 'Wash Out', short: 'WO', label: 'Wash Out', color: '#d97706' },
  { category: 'Fitting', sub_type: 'End Cap', short: 'DOP', label: 'Dop/Cap', color: '#475569' },
  { category: 'Meter & Sensor', sub_type: 'Water Meter Induk (DMA)', short: 'WM', label: 'Meter DMA', color: '#1d4ed8' },
  { category: 'Fasilitas Utama', sub_type: 'Fire Hydrant', short: 'FH', label: 'Hydrant', color: '#b91c1c' },
];

function ToolButton({
  active,
  danger,
  disabled,
  onClick,
  title,
  icon: Icon,
  label,
  badge,
}) {
  let cls =
    'bg-white text-slate-700 border-slate-200 hover:bg-slate-100 hover:border-slate-300';
  if (active && danger) {
    cls = 'bg-rose-600 text-white border-rose-600 shadow-xs ring-2 ring-rose-200';
  } else if (active) {
    cls = 'bg-sky-600 text-white border-sky-600 shadow-xs ring-2 ring-sky-200';
  } else if (danger) {
    cls = 'bg-white text-rose-600 border-rose-200 hover:bg-rose-50';
  }

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      title={title}
      className={`relative inline-flex shrink-0 items-center gap-1 rounded-lg border px-2 py-1 text-[11.5px] font-bold transition disabled:cursor-not-allowed disabled:opacity-40 ${cls}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" />
      <span>{label}</span>
      {badge ? (
        <span className="rounded-full bg-slate-900/15 px-1.5 text-[10px] font-extrabold">
          {badge}
        </span>
      ) : null}
    </button>
  );
}

export default function MainDrawingToolbar({
  mode,
  setMode,
  drawMethod,
  onSelectDrawPipeMethod,
  gpsTrackingActive,
  onToggleGpsTrack,
  snapEnabled,
  setSnapEnabled,
  chainPipe,
  setChainPipe,
  roadOffsetSide,
  setRoadOffsetSide,
  roadOffsetDist,
  setRoadOffsetDist,
  pipePreset,
  setPipePreset,
  selectedAccPreset,
  setSelectedAccPreset,
  quickSaveAcc,
  setQuickSaveAcc,
  splitInsertOption,
  setSplitInsertOption,
  selectedAsset,
  selectedCount = 0,
  onSelectAll,
  onClearSelection,
  onOpenEditAttributeModal,
  onActivateVertexEdit,
  onToggleMoveSelection,
  onDeleteAction,
  canUndo,
  canRedo,
  undoCount,
  onUndo,
  onRedo,
  // Active drawing / editing live state
  drawPointsCount,
  drawnLengthMeters,
  detectedStreet,
  isRouting,
  onQuickFinishDraw,
  onDetailFinishDraw,
  onCancelActiveOperation,
  editingPipe,
  editedLengthMeters,
  onNudgeVertexOffset,
  onConfirmSaveVertexEdit,
  movingAccessory,
  onConfirmSaveMoveAccessory,
  mergeFirstPipe,
  measureLengthMeters,
  onResetMeasure,
  onCollapseToolbar,
}) {
  const isDrawingRoad = mode === 'draw_pipe' && drawMethod === 'road' && !gpsTrackingActive;
  const isDrawingStraight =
    mode === 'draw_pipe' && drawMethod === 'straight' && !gpsTrackingActive;
  const isDrawingGps = mode === 'draw_pipe' && gpsTrackingActive;
  const isVertexEditMode =
    mode === 'pick_edit_vertex' || mode === 'edit_pipe_geom' || mode === 'move_accessory';

  return (
    <div className="z-25 shrink-0 border-b border-slate-200 bg-slate-100/95 shadow-xs print:hidden">
      {/* ================================================================= */}
      {/* BARIS 1: TOOLSET UTAMA GAMBAR, EDITING, UNDO/REDO, & HAPUS        */}
      {/* ================================================================= */}
      <div className="no-scrollbar flex flex-nowrap items-center gap-1.5 overflow-x-auto px-2.5 py-1.5 md:flex-wrap md:px-3">
        {/* GRUP 1: ALAT PILIH & GAMBAR */}
        <div className="flex shrink-0 flex-nowrap items-center gap-1 rounded-xl border border-slate-200/90 bg-slate-200/50 p-1 md:flex-wrap">
          <span className="hidden px-1 text-[10px] font-extrabold tracking-wider text-slate-400 uppercase 2xl:inline">
            Gambar
          </span>
          <ToolButton
            active={mode === 'view'}
            onClick={() => setMode('view')}
            title="Mode Pilih & Geser Peta (Pintasan: V • Tahan Shift+Drag untuk blok kotak area)"
            icon={MousePointer}
            label="Pilih"
          />
          <ToolButton
            active={mode === 'box_select'}
            onClick={() => setMode(mode === 'box_select' ? 'view' : 'box_select')}
            title="Mode Pilih Area / Desain: Klik & seret kotak langsung di peta untuk memilih banyak objek sekaligus (Pintasan: B)"
            icon={SquareDashedMousePointer}
            label="Pilih Area"
            badge={selectedCount > 1 ? selectedCount : null}
          />
          <ToolButton
            active={isDrawingRoad}
            onClick={() => onSelectDrawPipeMethod('road')}
            title="Gambar Pipa Otomatis Mengikuti Jalan Raya/Gang (Pintasan: P)"
            icon={Route}
            label="Pipa Jalan"
          />
          <ToolButton
            active={isDrawingStraight}
            onClick={() => onSelectDrawPipeMethod('straight')}
            title="Gambar Pipa Garis Lurus Manual Antar Titik (Pintasan: L)"
            icon={Minus}
            label="Pipa Lurus"
          />
          <ToolButton
            active={isDrawingGps}
            onClick={onToggleGpsTrack}
            title="Rekam Jalur Pipa Otomatis dengan GPS Lapangan"
            icon={Radio}
            label={isDrawingGps ? 'Stop GPS' : 'Pipa GPS'}
          />
          <ToolButton
            active={mode === 'place_accessory'}
            onClick={() => setMode(mode === 'place_accessory' ? 'view' : 'place_accessory')}
            title="Pasang Cepat Aksesoris / Valve / Fitting di Peta (Pintasan: A)"
            icon={MapPinPlus}
            label="+ Aksesoris"
          />
        </div>

        {/* GRUP 2: ALAT EDITING JARINGAN */}
        <div className="flex shrink-0 flex-nowrap items-center gap-1 rounded-xl border border-slate-200/90 bg-slate-200/50 p-1 md:flex-wrap">
          <span className="hidden px-1 text-[10px] font-extrabold tracking-wider text-slate-400 uppercase 2xl:inline">
            Edit
          </span>
          <ToolButton
            active={mode === 'move_selection'}
            disabled={selectedCount === 0}
            onClick={onToggleMoveSelection}
            title={
              selectedCount > 0
                ? `Geser Bersama ${selectedCount} Objek Terpilih di Peta (Pintasan: G)`
                : 'Pilih satu atau beberapa objek terlebih dahulu untuk digeser bersama'
            }
            icon={Move}
            label="Geser"
          />
          <ToolButton
            active={isVertexEditMode}
            onClick={onActivateVertexEdit}
            title="Edit Titik Belokan Pipa / Geser Lokasi Aksesoris (Pintasan: E)"
            icon={GitBranch}
            label="Edit Titik"
          />
          <ToolButton
            active={mode === 'split_pipe'}
            onClick={() => setMode(mode === 'split_pipe' ? 'view' : 'split_pipe')}
            title="Potong Ruas Pipa & Sisipkan Tee/Valve di Titik Potong (Pintasan: S)"
            icon={Scissors}
            label="Potong"
          />
          <ToolButton
            active={mode === 'merge_pipe'}
            onClick={() => setMode(mode === 'merge_pipe' ? 'view' : 'merge_pipe')}
            title="Gabungkan 2 Ruas Pipa Bersambung Menjadi 1 Ruas (Pintasan: M)"
            icon={Merge}
            label="Gabung"
          />
          <ToolButton
            active={mode === 'pick_spec'}
            onClick={() => setMode(mode === 'pick_spec' ? 'view' : 'pick_spec')}
            title="Salin Spesifikasi (Material & Diameter) dari Pipa di Peta"
            icon={Pipette}
            label="Salin Spek"
          />
          <ToolButton
            active={false}
            disabled={selectedCount === 0}
            onClick={() => onOpenEditAttributeModal(selectedAsset)}
            title={
              selectedCount > 1
                ? `Edit Atribut Massal untuk ${selectedCount} Objek Terpilih`
                : selectedAsset
                  ? `Edit Data Atribut ${selectedAsset.item.code}`
                  : 'Pilih satu atau beberapa objek terlebih dahulu untuk mengedit atributnya'
            }
            icon={Pencil}
            label={selectedCount > 1 ? `Edit (${selectedCount})` : 'Edit Data'}
          />
        </div>

        {/* GRUP 3: UNDO, REDO, HAPUS, SNAP, UKUR */}
        <div className="flex shrink-0 flex-nowrap items-center gap-1 rounded-xl border border-slate-200/90 bg-slate-200/50 p-1 md:flex-wrap">
          <ToolButton
            active={false}
            disabled={!canUndo}
            onClick={onUndo}
            title="Batalkan Langkah / Perubahan Terakhir (Ctrl+Z / Backspace)"
            icon={Undo2}
            label="Undo"
            badge={undoCount > 0 ? undoCount : null}
          />
          <ToolButton
            active={false}
            disabled={!canRedo}
            onClick={onRedo}
            title="Ulangi Perubahan yang Dibatalkan (Ctrl+Y)"
            icon={Redo2}
            label="Redo"
          />
          <ToolButton
            active={mode === 'eraser'}
            danger
            onClick={onDeleteAction}
            title={
              selectedCount > 1
                ? `Hapus ${selectedCount} Objek Terpilih Sekaligus (Delete) — Bisa di-Undo`
                : selectedAsset
                  ? `Hapus ${selectedAsset.item.code} Sekarang (Delete) — Bisa di-Undo`
                  : 'Aktifkan Mode Penghapus Cepat: klik objek di peta untuk menghapus (Delete)'
            }
            icon={Trash2}
            label={
              selectedCount > 1
                ? `Hapus (${selectedCount})`
                : selectedAsset
                  ? `Hapus (${selectedAsset.item.code})`
                  : 'Hapus'
            }
          />
          <ToolButton
            active={snapEnabled}
            onClick={() => setSnapEnabled((v) => !v)}
            title="Snap / Tempel Otomatis ke Ujung Pipa & Aksesoris Terdekat"
            icon={Magnet}
            label={snapEnabled ? 'Snap ON' : 'Snap OFF'}
          />
          <ToolButton
            active={mode === 'measure'}
            onClick={() => setMode(mode === 'measure' ? 'view' : 'measure')}
            title="Alat Penggaris Ukur Jarak Peta"
            icon={Ruler}
            label="Ukur"
          />
        </div>

        {/* TOMBOL EKSEKUSI KONTEKSTUAL (SAAT MENGGAMBAR / MENGEDIT TITIK) */}
        {mode === 'draw_pipe' && drawPointsCount >= 2 && (
          <div className="ml-auto flex shrink-0 items-center gap-1.5 pl-1">
            <button
              type="button"
              disabled={isRouting}
              onClick={onQuickFinishDraw}
              className="flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-500 disabled:opacity-50"
              title="Simpan Cepat Tanpa Popup & Lanjut Gambar (Enter / Klik 2x)"
            >
              <Zap className="h-3.5 w-3.5" />
              <span>Simpan Pipa (Enter)</span>
            </button>
            <button
              type="button"
              disabled={isRouting}
              onClick={onDetailFinishDraw}
              className="flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
              title="Simpan melalui Formulir Lengkap (Isi Kedalaman / Foto)"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>+ Detail</span>
            </button>
            <button
              type="button"
              onClick={onCancelActiveOperation}
              className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-600 hover:text-white"
              title="Batalkan tarikan saat ini (Esc)"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {mode === 'edit_pipe_geom' && editingPipe && (
          <div className="ml-auto flex shrink-0 flex-wrap items-center gap-1.5 pl-1">
            {onNudgeVertexOffset && (
              <div className="flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-1.5 py-0.5">
                <button
                  type="button"
                  onClick={() => onNudgeVertexOffset(-(Number(roadOffsetDist) || 3))}
                  title={`Geser sejajar seluruh jalur pipa ke kiri ${roadOffsetDist || 3} meter`}
                  className="flex items-center gap-1 rounded px-2 py-1 text-[11px] font-bold text-sky-800 hover:bg-white"
                >
                  <ArrowLeftFromLine className="h-3 w-3" />
                  <span>Kiri {roadOffsetDist || 3}m</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNudgeVertexOffset(Number(roadOffsetDist) || 3)}
                  title={`Geser sejajar seluruh jalur pipa ke kanan ${roadOffsetDist || 3} meter`}
                  className="flex items-center gap-1 rounded px-2 py-1 text-[11px] font-bold text-sky-800 hover:bg-white"
                >
                  <span>Kanan {roadOffsetDist || 3}m</span>
                  <ArrowRightFromLine className="h-3 w-3" />
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={onConfirmSaveVertexEdit}
              className="flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-500"
            >
              <Check className="h-3.5 w-3.5" />
              <span>Simpan Titik ({editingPipe.code})</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('view')}
              className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-bold text-rose-600 hover:bg-rose-600 hover:text-white"
            >
              Batal
            </button>
          </div>
        )}

        {mode === 'move_accessory' && movingAccessory && (
          <div className="ml-auto flex shrink-0 items-center gap-1.5 pl-1">
            <button
              type="button"
              onClick={onConfirmSaveMoveAccessory}
              className="flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-500"
            >
              <Check className="h-3.5 w-3.5" />
              <span>Simpan Posisi ({movingAccessory.code})</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('view')}
              className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-bold text-rose-600 hover:bg-rose-600 hover:text-white"
            >
              Batal
            </button>
          </div>
        )}

        {onCollapseToolbar && (
          <button
            type="button"
            onClick={onCollapseToolbar}
            title="Sembunyikan Toolbar Alat Gambar"
            className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-bold text-slate-600 shadow-2xs hover:bg-slate-100 hover:text-slate-900"
          >
            <ChevronUp className="h-3.5 w-3.5" />
            <span>Tutup Alat</span>
          </button>
        )}
      </div>

      {/* ================================================================= */}
      {/* BARIS 2: BAR SPESIFIKASI PRESET AKTIF & PETUNJUK STATUS LANGSUNG  */}
      {/* ================================================================= */}
      <div className="no-scrollbar flex flex-nowrap items-center justify-between gap-2 overflow-x-auto border-t border-slate-200/80 bg-white px-2.5 py-1.5 text-xs md:flex-wrap md:px-3">
        {/* KONTEKS A: PRESET PIPA (Tampil saat mode Pilih atau Gambar Pipa) */}
        {(mode === 'view' || mode === 'draw_pipe' || mode === 'pick_spec') && (
          <div className="flex shrink-0 flex-nowrap items-center gap-1.5 md:flex-wrap">
            <span className="shrink-0 text-[11px] font-bold text-slate-500">Preset Pipa:</span>
            <select
              value={pipePreset.material}
              onChange={(e) => setPipePreset((p) => ({ ...p, material: e.target.value }))}
              className="shrink-0 rounded-md border border-slate-300 bg-slate-50 px-2 py-1 text-xs font-bold text-sky-800 focus:border-sky-500 focus:outline-none"
              title="Material Pipa (HDPE, PVC, atau GIP untuk Jembatan Pipa)"
            >
              {PIPE_MATERIALS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>

            <div className="flex shrink-0 flex-nowrap items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-100 p-0.5 md:flex-wrap">
              {PIPE_DIAMETERS.map((d) => {
                const isSelected = Number(pipePreset.diameter_mm) === d.mm;
                return (
                  <button
                    key={d.mm}
                    type="button"
                    onClick={() => setPipePreset((p) => ({ ...p, diameter_mm: d.mm }))}
                    title={`Diameter Ø ${d.mm} mm (${d.inch}) — Warna Standar: ${d.colorName}`}
                    className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-bold transition ${
                      isSelected
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'text-slate-700 hover:bg-white'
                    }`}
                  >
                    <span
                      className="inline-block h-2.5 w-2.5 shrink-0 rounded-full border border-slate-900/25"
                      style={{ backgroundColor: d.color }}
                    />
                    <span>Ø{d.mm}</span>
                  </button>
                );
              })}
            </div>

            <select
              value={pipePreset.network_type}
              onChange={(e) => setPipePreset((p) => ({ ...p, network_type: e.target.value }))}
              className="hidden w-auto min-w-[200px] rounded-md border border-slate-300 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700 2xl:block"
            >
              {NETWORK_TYPES.map((n) => (
                <option key={n.value} value={n.value}>
                  {n.value}
                </option>
              ))}
            </select>

            {/* POSISI OFFSET JALAN (KIRI / AS JALAN / KANAN) */}
            <div
              className={`flex items-center gap-0.5 rounded-lg border p-0.5 ${
                roadOffsetSide !== 'center'
                  ? 'border-amber-300 bg-amber-50'
                  : 'border-slate-200 bg-slate-100'
              }`}
              title="Offset Posisi Pipa di Jalan: pilih Kiri atau Kanan agar 2 jalur pipa di satu jalan tidak saling menumpuk (Pintasan: O)"
            >
              <span className="hidden px-1.5 text-[10px] font-bold text-slate-500 sm:inline">
                Posisi:
              </span>
              <button
                type="button"
                onClick={() => setRoadOffsetSide(roadOffsetSide === 'left' ? 'center' : 'left')}
                className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[11px] font-bold transition ${
                  roadOffsetSide === 'left'
                    ? 'bg-amber-600 text-white shadow-xs'
                    : 'text-slate-700 hover:bg-white'
                }`}
                title="Gambar pipa di Bahu Kiri Jalan terhadap arah tarikan"
              >
                <ArrowLeftFromLine className="h-3 w-3" />
                <span>Kiri</span>
              </button>
              <button
                type="button"
                onClick={() => setRoadOffsetSide('center')}
                className={`rounded px-1.5 py-0.5 text-[11px] font-bold transition ${
                  roadOffsetSide === 'center'
                    ? 'bg-slate-800 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-white'
                }`}
                title="Gambar pipa tepat di As / Tengah Jalan (0m)"
              >
                As Jalan
              </button>
              <button
                type="button"
                onClick={() => setRoadOffsetSide(roadOffsetSide === 'right' ? 'center' : 'right')}
                className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[11px] font-bold transition ${
                  roadOffsetSide === 'right'
                    ? 'bg-amber-600 text-white shadow-xs'
                    : 'text-slate-700 hover:bg-white'
                }`}
                title="Gambar pipa di Bahu Kanan Jalan terhadap arah tarikan"
              >
                <span>Kanan</span>
                <ArrowRightFromLine className="h-3 w-3" />
              </button>

              {roadOffsetSide !== 'center' && (
                <select
                  value={roadOffsetDist}
                  onChange={(e) => setRoadOffsetDist(Number(e.target.value))}
                  title="Jarak geser (offset) dari as tengah jalan dalam meter"
                  className="ml-0.5 rounded border border-amber-300 bg-white px-1 py-0.5 text-[11px] font-extrabold text-amber-900 focus:outline-none"
                >
                  {[1.5, 2, 3, 4, 5, 6, 8, 10].map((m) => (
                    <option key={m} value={m}>
                      {m} m
                    </option>
                  ))}
                </select>
              )}
            </div>

            <button
              type="button"
              onClick={() => setChainPipe((v) => !v)}
              title="Estafet: sambung otomatis pipa baru dari titik akhir pipa sebelumnya"
              className={`flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-bold transition ${
                chainPipe
                  ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
                  : 'border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100'
              }`}
            >
              <Link2 className="h-3 w-3" />
              <span>Estafet {chainPipe ? 'ON' : 'OFF'}</span>
            </button>
          </div>
        )}

        {/* KONTEKS B: PALET PASANG CEPAT AKSESORIS */}
        {mode === 'place_accessory' && (
          <div className="flex shrink-0 flex-nowrap items-center gap-1 md:flex-wrap">
            <span className="mr-1 shrink-0 text-[11px] font-bold text-teal-700">Pilih Komponen:</span>
            {QUICK_ACCESSORY_PRESETS.map((preset) => {
              const active = selectedAccPreset.sub_type === preset.sub_type;
              return (
                <button
                  key={preset.sub_type}
                  type="button"
                  onClick={() => setSelectedAccPreset(preset)}
                  className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold transition ${
                    active
                      ? 'border-teal-600 bg-teal-600 text-white shadow-2xs'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <AccessorySymbol
                    category={preset.category}
                    subType={preset.sub_type}
                    size={14}
                  />
                  <span>{preset.label}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setQuickSaveAcc((v) => !v)}
              className={`ml-1 flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold ${
                quickSaveAcc
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                  : 'border-slate-300 bg-white text-slate-600'
              }`}
            >
              <Zap className="h-3 w-3" />
              <span>{quickSaveAcc ? '1-Klik Simpan: ON' : 'Mode Form Detail'}</span>
            </button>
          </div>
        )}

        {/* KONTEKS C: MODE POTONG PIPA */}
        {mode === 'split_pipe' && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-amber-700">
              ✂️ Mode Potong Pipa — Sisipkan otomatis di titik potong:
            </span>
            <select
              value={splitInsertOption}
              onChange={(e) => setSplitInsertOption(e.target.value)}
              className="rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-900"
            >
              <option value="Tee">+ Pasang Tee Otomatis</option>
              <option value="Gate Valve">+ Pasang Gate Valve Otomatis</option>
              <option value="Reducer">+ Pasang Reducer Otomatis</option>
              <option value="Air Valve">+ Pasang Air Valve Otomatis</option>
              <option value="">Tanpa Aksesoris (Potong Saja)</option>
            </select>
          </div>
        )}

        {/* KONTEKS D: MODE GABUNG 2 PIPA */}
        {mode === 'merge_pipe' && (
          <div className="flex items-center gap-2 font-bold text-indigo-700">
            <Merge className="h-4 w-4" />
            {mergeFirstPipe ? (
              <span>
                Pipa 1 terpilih: <u className="font-mono">{mergeFirstPipe.code}</u> — sekarang klik{' '}
                <b>Pipa Kedua</b> yang ingin digabungkan!
              </span>
            ) : (
              <span>Klik Ruas Pipa Pertama di peta yang ingin digabungkan...</span>
            )}
          </div>
        )}

        {/* KONTEKS E: MODE EDIT TITIK */}
        {(mode === 'pick_edit_vertex' || mode === 'edit_pipe_geom' || mode === 'move_accessory') && (
          <div className="flex items-center gap-2 font-semibold text-sky-800">
            <GitBranch className="h-4 w-4 text-sky-600" />
            {mode === 'pick_edit_vertex' && (
              <span>Klik pipa atau aksesoris mana pun di peta untuk mengedit titik belokan / lokasinya.</span>
            )}
            {mode === 'edit_pipe_geom' && editingPipe && (
              <span>
                Edit <b>{editingPipe.code}</b> ({formatMeters(editedLengthMeters)}): seret titik putih, klik titik biru tengah untuk tambah belokan, klik kanan titik untuk hapus.
              </span>
            )}
            {mode === 'move_accessory' && movingAccessory && (
              <span>
                Geser ikon <b>{movingAccessory.code}</b> atau klik titik lokasi baru di peta, lalu klik Simpan Posisi.
              </span>
            )}
          </div>
        )}

        {/* KONTEKS F: MODE PENGHAPUS CEPAT (ERASER) */}
        {mode === 'eraser' && (
          <div className="flex items-center gap-2 font-bold text-rose-700">
            <Trash2 className="h-4 w-4" />
            <span>
              Mode Hapus Cepat Aktif: Klik pipa atau aksesoris mana saja di peta untuk langsung menghapusnya (Tenang, bisa di-Undo!).
            </span>
          </div>
        )}

        {/* KONTEKS G: MODE UKUR JARAK */}
        {mode === 'measure' && (
          <div className="flex items-center gap-2 font-bold text-violet-700">
            <Ruler className="h-4 w-4" />
            <span>Pengukur Jarak Peta: {formatMeters(measureLengthMeters)}</span>
            <button
              type="button"
              onClick={onResetMeasure}
              className="rounded border border-violet-200 bg-violet-50 px-2 py-0.5 text-[11px] hover:bg-violet-100"
            >
              Reset Ukur
            </button>
          </div>
        )}

        {/* KONTEKS H: MODE PILIH AREA / DESAIN & MODE GESER BERSAMA */}
        {mode === 'box_select' && (
          <div className="flex flex-wrap items-center gap-2 text-sky-900">
            <SquareDashedMousePointer className="h-4 w-4 text-sky-600" />
            <span className="font-bold">
              Drag kotak di peta untuk memilih banyak objek • <kbd className="rounded bg-slate-200 px-1 py-0.5 text-[10px]">Shift/Ctrl+Klik</kbd> tambah pilihan • <kbd className="rounded bg-slate-200 px-1 py-0.5 text-[10px]">Alt+Drag</kbd> khusus objek utuh • <kbd className="rounded bg-slate-200 px-1 py-0.5 text-[10px]">Spasi+Drag</kbd> geser peta
            </span>
            {onSelectAll && (
              <button
                type="button"
                onClick={onSelectAll}
                className="inline-flex items-center gap-1 rounded-lg border border-sky-300 bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-sky-800 hover:bg-sky-100"
              >
                <CheckSquare className="h-3 w-3" />
                <span>Pilih Semua (Ctrl+A)</span>
              </button>
            )}
            {selectedCount > 0 && onClearSelection && (
              <button
                type="button"
                onClick={onClearSelection}
                className="rounded-lg border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-100"
              >
                Reset Pilihan
              </button>
            )}
          </div>
        )}

        {mode === 'move_selection' && (
          <div className="flex flex-wrap items-center gap-2 font-bold text-sky-800">
            <Move className="h-4 w-4 text-sky-600" />
            <span>
              Mode Geser Bersama ({selectedCount} Objek): Klik &amp; seret langsung di peta untuk memindahkan seluruh objek terpilih secara bersamaan!
            </span>
            <button
              type="button"
              onClick={() => setMode('view')}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-0.5 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
            >
              Selesai Geser (Esc)
            </button>
          </div>
        )}

        {/* STATUS LIVE KANAN */}
        <div className="ml-auto flex shrink-0 items-center gap-2 text-[11px] text-slate-500">
          {isRouting && (
            <span className="flex items-center gap-1 font-semibold text-sky-600">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Menelusuri jalan...
            </span>
          )}
          {mode === 'draw_pipe' && (
            <span className="font-semibold text-slate-700">
              {roadOffsetSide !== 'center' && (
                <span className="mr-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-800">
                  Offset {roadOffsetSide === 'left' ? 'Kiri' : 'Kanan'} {roadOffsetDist}m
                </span>
              )}
              {drawPointsCount === 0
                ? drawMethod === 'road'
                  ? 'Klik titik awal lalu ujung jalan (otomatis ikuti jalan)'
                  : 'Klik titik-titik jalur pipa di peta'
                : `Panjang: ${formatMeters(drawnLengthMeters)}${
                    detectedStreet ? ` • ${detectedStreet}` : ''
                  } (Enter / Klik 2x = Simpan)`}
            </span>
          )}
          {mode === 'place_accessory' && (
            <span className="font-semibold text-teal-700">
              Klik di atas garis pipa untuk pasang otomatis sesuai Ø pipa
            </span>
          )}
          {mode === 'split_pipe' && (
            <span className="font-semibold text-amber-700">
              Klik langsung pada garis pipa mana pun yang ingin dipotong
            </span>
          )}
          {mode === 'pick_spec' && (
            <span className="font-semibold text-sky-700">
              Klik pipa di peta untuk menyalin material &amp; diameternya
            </span>
          )}
          {(mode === 'view' || mode === 'box_select') && (
            <span className="hidden lg:inline">
              {selectedCount > 1
                ? `✨ ${selectedCount} objek terpilih (G = Geser Bersama • Delete = Hapus)`
                : selectedAsset
                  ? `Terpilih: ${selectedAsset.item.code} (${selectedAsset.item.name})`
                  : 'Tip: Shift+Drag blok banyak objek • [B] Pilih Area • [P] Pipa Jalan • [Ctrl+Z] Undo'}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
