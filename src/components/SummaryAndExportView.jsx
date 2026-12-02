import React, { useMemo } from 'react';
import {
  FileSpreadsheet,
  FileJson,
  Globe,
  Map as MapIcon,
  Printer,
  AlertTriangle,
  CheckCircle2,
  Layers,
  Activity,
} from 'lucide-react';
import { PIPE_MATERIALS, getDiameterMeta, formatMeters, getConditionBadgeClass } from '../constants/pdamConfig';
import { exportToExcel, exportToJSON, exportToGeoJSON, exportToKML } from '../utils/exporters';

export default function SummaryAndExportView({ pipes, accessories, settings }) {
  const stats = useMemo(() => {
    const totalLengthM = pipes.reduce((s, p) => s + (Number(p.length_installed_m) || 0), 0);
    const activeLengthM = pipes
      .filter((p) => p.condition !== 'Rencana' && p.condition !== 'Non-Aktif')
      .reduce((s, p) => s + (Number(p.length_installed_m) || 0), 0);

    const issuePipes = pipes.filter(
      (p) => p.condition === 'Rusak / Bocor' || p.condition === 'Rawan / Tua'
    ).length;
    const issueAcc = accessories.filter(
      (a) => a.condition === 'Rusak / Bocor' || a.condition === 'Perlu Perawatan / Macet'
    ).length;

    const zones = new Set([
      ...pipes.map((p) => p.dma_zone).filter(Boolean),
      ...accessories.map((a) => a.dma_zone).filter(Boolean),
    ]);

    // Group by material
    const byMaterial = new Map();
    for (const p of pipes) {
      const cur = byMaterial.get(p.material) || { material: p.material, length: 0, count: 0 };
      cur.length += Number(p.length_installed_m) || 0;
      cur.count += 1;
      byMaterial.set(p.material, cur);
    }

    // Group by material + diameter
    const matrixMap = new Map();
    for (const p of pipes) {
      const key = `${p.material}-${p.diameter_mm}`;
      const cur = matrixMap.get(key) || {
        material: p.material,
        diameter_mm: p.diameter_mm,
        count: 0,
        length_m: 0,
      };
      cur.count += 1;
      cur.length_m += Number(p.length_installed_m) || 0;
      matrixMap.set(key, cur);
    }

    // Group accessories by category + sub_type
    const accGroup = new Map();
    for (const a of accessories) {
      const key = `${a.category}||${a.sub_type}`;
      const cur = accGroup.get(key) || {
        category: a.category,
        sub_type: a.sub_type,
        count: 0,
        baik: 0,
        issue: 0,
      };
      cur.count += 1;
      if (a.condition === 'Baik') cur.baik += 1;
      else if (a.condition === 'Rusak / Bocor' || a.condition === 'Perlu Perawatan / Macet') {
        cur.issue += 1;
      }
      accGroup.set(key, cur);
    }

    return {
      totalLengthM,
      activeLengthM,
      issueCount: issuePipes + issueAcc,
      zoneCount: zones.size,
      byMaterial: Array.from(byMaterial.values()).sort((a, b) => b.length - a.length),
      matrix: Array.from(matrixMap.values()).sort(
        (a, b) => a.material.localeCompare(b.material) || b.diameter_mm - a.diameter_mm
      ),
      accSummary: Array.from(accGroup.values()).sort(
        (a, b) => a.category.localeCompare(b.category) || b.count - a.count
      ),
    };
  }, [pipes, accessories]);

  return (
    <div className="h-full overflow-y-auto bg-slate-50 p-4 sm:p-6">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Header & Export Action Bar */}
        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center">
          <div>
            <div className="text-xs font-bold tracking-wider text-sky-600 uppercase">
              Rekapitulasi Inventaris Aset Jaringan
            </div>
            <h1 className="mt-0.5 text-lg font-extrabold text-slate-900">
              {settings?.org_name || 'PERUMDA Air Minum'}
            </h1>
            <p className="text-xs text-slate-500">
              {settings?.unit_name || 'Seluruh Unit Pelayanan'} • Data mengikuti filter aktif saat ini
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={() => exportToJSON(pipes, accessories, settings)}
              className="flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-slate-800"
            >
              <FileJson className="h-4 w-4 text-sky-400" />
              <span>Save As JSON (.json)</span>
            </button>

            <button
              type="button"
              onClick={() => exportToKML(pipes, accessories, settings)}
              className="flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-indigo-700"
            >
              <Globe className="h-4 w-4" />
              <span>Save As KML (.kml)</span>
            </button>

            <button
              type="button"
              onClick={() => exportToGeoJSON(pipes, accessories, settings)}
              className="flex items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-sky-700"
            >
              <MapIcon className="h-4 w-4" />
              <span>Save As GeoJSON</span>
            </button>

            <button
              type="button"
              onClick={() => exportToExcel(pipes, accessories, settings)}
              className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-700"
            >
              <FileSpreadsheet className="h-4 w-4" />
              <span>Unduh Excel (.xlsx)</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <Printer className="h-4 w-4 text-slate-600" />
              <span>Cetak</span>
            </button>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Total Panjang Pipa</span>
              <Activity className="h-4 w-4 text-sky-600" />
            </div>
            <div className="mt-2 text-xl font-extrabold text-slate-900">
              {formatMeters(stats.totalLengthM)}
            </div>
            <div className="mt-1 text-[11px] text-slate-500">
              Aktif beroperasi: {formatMeters(stats.activeLengthM)}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Jumlah Ruas Pipa</span>
              <Layers className="h-4 w-4 text-indigo-600" />
            </div>
            <div className="mt-2 text-xl font-extrabold text-slate-900">{pipes.length} Ruas</div>
            <div className="mt-1 text-[11px] text-slate-500">
              Tersebar di {stats.zoneCount} Zona / DMA
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Titik Aksesoris & Valve</span>
              <CheckCircle2 className="h-4 w-4 text-teal-600" />
            </div>
            <div className="mt-2 text-xl font-extrabold text-slate-900">
              {accessories.length} Titik
            </div>
            <div className="mt-1 text-[11px] text-slate-500">
              Valve, Fitting, Meter DMA, & Fasilitas
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Perlu Perhatian / Perbaikan</span>
              <AlertTriangle className="h-4 w-4 text-amber-500" />
            </div>
            <div className="mt-2 text-xl font-extrabold text-rose-600">
              {stats.issueCount} Aset
            </div>
            <div className="mt-1 text-[11px] text-slate-500">
              Status Rawan, Macet, atau Bocor/Rusak
            </div>
          </div>
        </div>

        {/* Material Progress Breakdown + Matrix */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5">
            <h2 className="text-sm font-bold text-slate-800">
              Komposisi Panjang Pipa per Material
            </h2>
            <div className="mt-4 space-y-3.5">
              {stats.byMaterial.length === 0 ? (
                <p className="text-xs text-slate-400">Belum ada data jaringan pipa.</p>
              ) : (
                stats.byMaterial.map((m) => {
                  const pct =
                    stats.totalLengthM > 0
                      ? Math.round((m.length / stats.totalLengthM) * 1000) / 10
                      : 0;
                  const matColor =
                    PIPE_MATERIALS.find((x) => x.value === m.material)?.color || '#0284c7';
                  return (
                    <div key={m.material}>
                      <div className="mb-1 flex items-center justify-between text-xs">
                        <span className="font-bold text-slate-800">
                          {m.material}{' '}
                          <span className="font-normal text-slate-400">({m.count} ruas)</span>
                        </span>
                        <span className="font-semibold text-slate-700">
                          {Math.round(m.length).toLocaleString('id-ID')} m ({pct}%)
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{ width: `${Math.max(pct, 2)}%`, backgroundColor: matColor }}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7">
            <h2 className="text-sm font-bold text-slate-800">
              Tabel Rekapitulasi Pipa Berdasarkan Material & Diameter
            </h2>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3 font-semibold">Material Pipa</th>
                    <th className="px-3 py-2 font-semibold">Diameter Nominal</th>
                    <th className="px-3 py-2 text-right font-semibold">Jml Ruas</th>
                    <th className="px-3 py-2 text-right font-semibold">Panjang (Meter)</th>
                    <th className="py-2 pl-3 text-right font-semibold">Porsi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {stats.matrix.map((row) => {
                    const pct =
                      stats.totalLengthM > 0
                        ? ((row.length_m / stats.totalLengthM) * 100).toFixed(1)
                        : '0.0';
                    return (
                      <tr key={`${row.material}-${row.diameter_mm}`} className="hover:bg-slate-50">
                        <td className="py-2 pr-3 font-bold text-slate-800">{row.material}</td>
                        <td className="px-3 py-2 font-medium text-slate-700">
                          <span className="inline-flex items-center gap-1.5">
                            <span
                              className="inline-block h-2.5 w-2.5 rounded-full border border-slate-800/20"
                              style={{ backgroundColor: getDiameterMeta(row.diameter_mm).color }}
                            />
                            <span>
                              Ø {row.diameter_mm} mm ({getDiameterMeta(row.diameter_mm).colorName})
                            </span>
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right text-slate-600">{row.count}</td>
                        <td className="px-3 py-2 text-right font-bold text-sky-700">
                          {row.length_m.toLocaleString('id-ID', {
                            minimumFractionDigits: 1,
                            maximumFractionDigits: 1,
                          })}
                        </td>
                        <td className="py-2 pl-3 text-right text-slate-500">{pct}%</td>
                      </tr>
                    );
                  })}
                  {stats.matrix.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-400">
                        Belum ada data ruas pipa.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Accessories Summary Table */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-sm font-bold text-slate-800">
            Rekapitulasi Aksesoris, Valve, Meter Induk, & Bangunan Pelengkap
          </h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3 font-semibold">Kategori</th>
                  <th className="px-3 py-2 font-semibold">Jenis Komponen</th>
                  <th className="px-3 py-2 text-right font-semibold">Total Terdata</th>
                  <th className="px-3 py-2 text-right font-semibold">Kondisi Baik</th>
                  <th className="py-2 pl-3 text-right font-semibold">Perlu Perawatan / Bocor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {stats.accSummary.map((row) => (
                  <tr key={`${row.category}-${row.sub_type}`} className="hover:bg-slate-50">
                    <td className="py-2 pr-3 font-medium text-slate-600">{row.category}</td>
                    <td className="px-3 py-2 font-bold text-slate-800">{row.sub_type}</td>
                    <td className="px-3 py-2 text-right font-bold text-slate-900">
                      {row.count} unit
                    </td>
                    <td className="px-3 py-2 text-right font-semibold text-emerald-700">
                      {row.baik}
                    </td>
                    <td className="py-2 pl-3 text-right">
                      {row.issue > 0 ? (
                        <span
                          className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-bold ${getConditionBadgeClass(
                            'Rusak / Bocor'
                          )}`}
                        >
                          {row.issue} unit
                        </span>
                      ) : (
                        <span className="text-slate-400">0</span>
                      )}
                    </td>
                  </tr>
                ))}
                {stats.accSummary.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-slate-400">
                      Belum ada data aksesoris atau valve.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
