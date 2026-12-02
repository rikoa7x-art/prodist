import React, { useState } from 'react';
import {
  X,
  Download,
  Upload,
  FileJson,
  Globe,
  Map as MapIcon,
  CheckCircle2,
  FolderOpen,
  Layers,
  RefreshCw,
} from 'lucide-react';
import { exportToJSON, exportToKML, exportToGeoJSON } from '../utils/exporters';
import { parseImportFile } from '../utils/importers';

const SAVE_FORMATS = [
  {
    id: 'json',
    ext: '.json',
    title: 'JSON Proyek Lengkap (.json)',
    desc: 'Menyimpan utuh seluruh ruas pipa, aksesoris, kode aset, & pengaturan PDAM untuk dibuka kembali kapan saja.',
    icon: FileJson,
    accent: 'border-sky-500 bg-sky-50/80 text-sky-900',
    iconColor: 'text-sky-600',
  },
  {
    id: 'kml',
    ext: '.kml',
    title: 'Google Earth KML (.kml)',
    desc: 'Dapat dibuka langsung di Google Earth Pro / Web maupun diimpor kembali ke SIJARING PDAM.',
    icon: Globe,
    accent: 'border-indigo-500 bg-indigo-50/80 text-indigo-900',
    iconColor: 'text-indigo-600',
  },
  {
    id: 'geojson',
    ext: '.geojson',
    title: 'GeoJSON Standar GIS (.geojson)',
    desc: 'Format pertukaran peta vektor standar untuk dibuka di QGIS, ArcGIS, atau aplikasi WebGIS lain.',
    icon: MapIcon,
    accent: 'border-emerald-500 bg-emerald-50/80 text-emerald-900',
    iconColor: 'text-emerald-600',
  },
];

export default function SaveImportModal({
  initialTab = 'save',
  allPipes,
  allAccessories,
  filteredPipes,
  filteredAccessories,
  hasActiveFilter,
  settings,
  onImportPayload,
  onSavedToast,
  onClose,
}) {
  const [tab, setTab] = useState(initialTab);

  // Save As state
  const todayStr = new Date().toISOString().slice(0, 10);
  const defaultSlug = (settings?.org_name || 'SIJARING_PDAM')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 32);
  const [saveFormat, setSaveFormat] = useState('json');
  const [fileName, setFileName] = useState(`${defaultSlug}_${todayStr}`);
  const [saveScope, setSaveScope] = useState('all'); // 'all' | 'filtered'
  const [savingFile, setSavingFile] = useState(false);

  // Import state
  const [selectedFileName, setSelectedFileName] = useState('');
  const [parsedPreview, setParsedPreview] = useState(null);
  const [importMode, setImportMode] = useState('append'); // 'append' | 'replace'
  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const targetPipes = saveScope === 'filtered' && hasActiveFilter ? filteredPipes : allPipes;
  const targetAccessories =
    saveScope === 'filtered' && hasActiveFilter ? filteredAccessories : allAccessories;
  const activeFmtObj = SAVE_FORMATS.find((f) => f.id === saveFormat) || SAVE_FORMATS[0];

  async function handleSaveAsSubmit(e) {
    e.preventDefault();
    setErrorMsg('');
    setSavingFile(true);
    try {
      let res;
      if (saveFormat === 'json') {
        res = await exportToJSON(targetPipes, targetAccessories, settings, fileName);
      } else if (saveFormat === 'kml') {
        res = await exportToKML(targetPipes, targetAccessories, settings, fileName);
      } else {
        res = await exportToGeoJSON(targetPipes, targetAccessories, settings, fileName);
      }

      if (res?.saved) {
        onSavedToast?.(`💾 File berhasil disimpan: ${res.filename}`);
        onClose();
      }
    } catch (err) {
      setErrorMsg(`Gagal menyimpan file: ${err.message}`);
    } finally {
      setSavingFile(false);
    }
  }

  async function handleSelectImportFile(file) {
    if (!file) return;
    setErrorMsg('');
    setParsing(true);
    setSelectedFileName(file.name);
    setParsedPreview(null);
    try {
      const parsed = await parseImportFile(file);
      if (parsed.pipes.length === 0 && parsed.accessories.length === 0) {
        throw new Error(
          'File terbaca, namun tidak ditemukan geometri garis pipa (LineString) maupun titik aksesoris (Point).'
        );
      }
      setParsedPreview(parsed);
    } catch (err) {
      setErrorMsg(err.message || 'Gagal membaca isi file.');
    } finally {
      setParsing(false);
    }
  }

  async function handleExecuteImport() {
    if (!parsedPreview) return;
    setErrorMsg('');
    setImporting(true);
    try {
      await onImportPayload({
        mode: importMode,
        pipes: parsedPreview.pipes,
        accessories: parsedPreview.accessories,
        settings: parsedPreview.settings,
        sourceName: selectedFileName,
      });
      onClose();
    } catch (err) {
      setErrorMsg(err.message || 'Gagal mengimpor data ke database.');
      setImporting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[1050] flex items-center justify-center bg-slate-900/60 p-3 backdrop-blur-xs">
      <div className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-900 px-5 py-3.5 text-white">
          <div className="flex items-center gap-2">
            <FolderOpen className="h-5 w-5 text-sky-400" />
            <div>
              <h2 className="text-sm font-bold">Simpan (Save As) &amp; Impor File Peta</h2>
              <p className="text-[11px] text-slate-400">
                Mendukung format proyek JSON (.json), Google Earth KML (.kml), dan GeoJSON (.geojson)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="grid grid-cols-2 border-b border-slate-200 bg-slate-100 p-1.5 gap-1.5">
          <button
            type="button"
            onClick={() => {
              setTab('save');
              setErrorMsg('');
            }}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-extrabold transition ${
              tab === 'save'
                ? 'bg-sky-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-white hover:text-slate-900'
            }`}
          >
            <Download className="h-4 w-4" />
            <span>Save As ke Komputer (JSON / KML)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('import');
              setErrorMsg('');
            }}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-extrabold transition ${
              tab === 'import'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-white hover:text-slate-900'
            }`}
          >
            <Upload className="h-4 w-4" />
            <span>Impor dari File (JSON / KML)</span>
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto p-5 text-xs">
          {errorMsg && (
            <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 font-semibold text-rose-700">
              {errorMsg}
            </div>
          )}

          {tab === 'save' ? (
            <form onSubmit={handleSaveAsSubmit} className="space-y-4">
              <div>
                <label className="mb-2 block font-bold text-slate-700">
                  1. Pilih Format Penyimpanan
                </label>
                <div className="space-y-2">
                  {SAVE_FORMATS.map((fmt) => {
                    const Icon = fmt.icon;
                    const active = saveFormat === fmt.id;
                    return (
                      <button
                        key={fmt.id}
                        type="button"
                        onClick={() => setSaveFormat(fmt.id)}
                        className={`flex w-full items-start gap-3 rounded-xl border-2 p-3 text-left transition ${
                          active
                            ? fmt.accent
                            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${fmt.iconColor}`} />
                        <div className="flex-1">
                          <div className="font-extrabold">{fmt.title}</div>
                          <div className="mt-0.5 text-[11px] opacity-80">{fmt.desc}</div>
                        </div>
                        {active && <CheckCircle2 className="h-4 w-4 shrink-0 text-current" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="mb-1 block font-bold text-slate-700">2. Nama File</label>
                <div className="flex items-center overflow-hidden rounded-xl border border-slate-300 bg-white focus-within:border-sky-500">
                  <input
                    type="text"
                    value={fileName}
                    onChange={(e) => setFileName(e.target.value)}
                    placeholder="Masukkan nama file..."
                    className="w-full px-3 py-2.5 text-sm font-semibold text-slate-800 focus:outline-none"
                    required
                  />
                  <span className="border-l border-slate-200 bg-slate-100 px-3 py-2.5 font-mono text-xs font-bold text-slate-600">
                    {activeFmtObj.ext}
                  </span>
                </div>
              </div>

              {hasActiveFilter && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 space-y-1.5">
                  <div className="font-bold text-amber-900">Filter Peta Sedang Aktif:</div>
                  <label className="flex cursor-pointer items-center gap-2 text-slate-700">
                    <input
                      type="radio"
                      name="saveScope"
                      checked={saveScope === 'all'}
                      onChange={() => setSaveScope('all')}
                      className="accent-sky-600"
                    />
                    <span>
                      Simpan <b>Seluruh Jaringan</b> ({allPipes.length} ruas pipa &amp;{' '}
                      {allAccessories.length} aksesoris)
                    </span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 text-slate-700">
                    <input
                      type="radio"
                      name="saveScope"
                      checked={saveScope === 'filtered'}
                      onChange={() => setSaveScope('filtered')}
                      className="accent-sky-600"
                    />
                    <span>
                      Hanya <b>Data Sesuai Filter Aktif</b> ({filteredPipes.length} ruas pipa &amp;{' '}
                      {filteredAccessories.length} aksesoris)
                    </span>
                  </label>
                </div>
              )}

              <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 text-[11px] text-slate-600">
                <span>
                  Akan disimpan: <b>{targetPipes.length} ruas pipa</b> &amp;{' '}
                  <b>{targetAccessories.length} titik aksesoris</b>
                </span>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-slate-300 px-4 py-2 font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingFile}
                  className="flex items-center gap-1.5 rounded-xl bg-sky-600 px-5 py-2.5 font-extrabold text-white shadow-md hover:bg-sky-700 disabled:opacity-50"
                >
                  <Download className="h-4 w-4" />
                  <span>
                    {savingFile
                      ? 'Menyiapkan File...'
                      : `Save As ${activeFmtObj.ext.toUpperCase()} ke Komputer`}
                  </span>
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              <div>
                <label className="mb-2 block font-bold text-slate-700">
                  1. Pilih File dari Komputer (.json, .geojson, atau .kml)
                </label>
                <label
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const f = e.dataTransfer?.files?.[0];
                    if (f) handleSelectImportFile(f);
                  }}
                  className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-emerald-400 bg-emerald-50/50 px-4 py-6 text-center transition hover:bg-emerald-50"
                >
                  <Upload className="mb-2 h-7 w-7 text-emerald-600" />
                  <span className="text-xs font-extrabold text-emerald-900">
                    {parsing
                      ? 'Membaca isi file...'
                      : selectedFileName
                        ? `File Terpilih: ${selectedFileName}`
                        : 'Klik untuk Pilih File atau Seret File ke Sini'}
                  </span>
                  <span className="mt-1 text-[11px] text-slate-500">
                    Mendukung file JSON Proyek (.json), Google Earth (.kml), dan QGIS (.geojson)
                  </span>
                  <input
                    type="file"
                    accept=".json,.geojson,.kml,application/json,application/geo+json,application/vnd.google-earth.kml+xml,text/xml,application/xml"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleSelectImportFile(f);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                </label>
              </div>

              {parsedPreview && (
                <>
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-3.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-emerald-900">
                        ✅ Pratinjau Isi File Siap Diimpor
                      </span>
                      <span className="rounded-md bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                        {parsedPreview.formatLabel}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <div className="rounded-lg bg-white px-3 py-2 border border-emerald-100">
                        <div className="text-[10px] text-slate-500">Jaringan Pipa Ditemukan</div>
                        <div className="text-sm font-extrabold text-sky-700">
                          {parsedPreview.pipes.length} Ruas Pipa
                        </div>
                      </div>
                      <div className="rounded-lg bg-white px-3 py-2 border border-emerald-100">
                        <div className="text-[10px] text-slate-500">Titik Aksesoris Ditemukan</div>
                        <div className="text-sm font-extrabold text-teal-700">
                          {parsedPreview.accessories.length} Titik Aset
                        </div>
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="mb-2 block font-bold text-slate-700">
                      2. Pilih Metode Impor ke Peta
                    </label>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={() => setImportMode('append')}
                        className={`flex items-start gap-2.5 rounded-xl border-2 p-3 text-left transition ${
                          importMode === 'append'
                            ? 'border-emerald-600 bg-emerald-50 text-emerald-950'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <Layers className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                        <div>
                          <div className="font-extrabold">Gabungkan ke Peta</div>
                          <div className="mt-0.5 text-[11px] opacity-80">
                            Menambahkan aset dari file tanpa menghapus data yang sudah ada.
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setImportMode('replace')}
                        className={`flex items-start gap-2.5 rounded-xl border-2 p-3 text-left transition ${
                          importMode === 'replace'
                            ? 'border-amber-600 bg-amber-50 text-amber-950'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <RefreshCw className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                        <div>
                          <div className="font-extrabold">Buka &amp; Ganti Data</div>
                          <div className="mt-0.5 text-[11px] opacity-80">
                            Mengganti data saat ini dengan isi file (tetap bisa di-Undo).
                          </div>
                        </div>
                      </button>
                    </div>
                  </div>
                </>
              )}

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-slate-300 px-4 py-2 font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={!parsedPreview || importing || parsing}
                  onClick={handleExecuteImport}
                  className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2.5 font-extrabold text-white shadow-md hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Upload className="h-4 w-4" />
                  <span>{importing ? 'Mengimpor Data...' : 'Impor ke Peta Sekarang'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
