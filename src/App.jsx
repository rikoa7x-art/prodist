import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Droplets,
  Map as MapIcon,
  Table2,
  BarChart3,
  Settings,
  BookOpen,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  RotateCcw,
  Download,
  Upload,
  Wrench,
  Eye,
  EyeOff,
  MoreVertical,
  ChevronDown,
  ChevronUp,
  Zap,
  FileText,
  Undo2,
  Radio,
  Check,
  X,
} from 'lucide-react';
import NetworkMap from './components/NetworkMap';
import MainDrawingToolbar, { QUICK_ACCESSORY_PRESETS } from './components/MainDrawingToolbar';
import PipeFormModal from './components/PipeFormModal';
import AccessoryFormModal from './components/AccessoryFormModal';
import BulkEditModal from './components/BulkEditModal';
import AssetDetailCard from './components/AssetDetailCard';
import MultiSelectCard from './components/MultiSelectCard';
import AssetTableView from './components/AssetTableView';
import SummaryAndExportView from './components/SummaryAndExportView';
import SettingsModal from './components/SettingsModal';
import SaveImportModal from './components/SaveImportModal';
import {
  PIPE_MATERIALS,
  ACCESSORY_CATALOG,
  getPipeColor,
  getAccessoryMeta,
  formatMeters,
  haversineMeters,
} from './constants/pdamConfig';
import { AccessorySymbol } from './utils/accessorySymbols';
import { apiFetch } from './utils/apiFetch';

export default function App() {
  const mapComponentRef = useRef(null);

  const [loading, setLoading] = useState(true);
  const [pipes, setPipes] = useState([]);
  const [accessories, setAccessories] = useState([]);
  const [settings, setSettings] = useState({
    org_name: 'Perumda Air Minum Tirta Rangga Subang',
    unit_name: 'Cabang Pelayanan Utama',
    default_lat: '-6.9147',
    default_lng: '107.6098',
    default_zoom: '15',
  });
  const [nextPipeCode, setNextPipeCode] = useState('PIP-001');
  const [nextAccessoryCode, setNextAccessoryCode] = useState('AKS-001');

  // Navigation & UI state
  const [activeTab, setActiveTab] = useState('map'); // 'map' | 'table' | 'summary'
  const [sidebarOpen, setSidebarOpen] = useState(
    typeof window !== 'undefined' ? window.innerWidth >= 1080 : true
  );
  const [toolbarOpen, setToolbarOpen] = useState(
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );
  const [uiMinimized, setUiMinimized] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarListTab, setSidebarListTab] = useState('pipes');
  const [toast, setToast] = useState('');

  // Main CAD/GIS Toolbar & Map Interactive Mode
  // Modes: 'view' | 'draw_pipe' | 'place_accessory' | 'pick_edit_vertex' | 'edit_pipe_geom' | 'move_accessory' | 'split_pipe' | 'merge_pipe' | 'pick_spec' | 'eraser' | 'measure'
  const [mapMode, setMapMode] = useState('view');
  const [drawMethod, setDrawMethod] = useState('road'); // 'road' | 'straight'
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [chainPipe, setChainPipe] = useState(false);
  const [roadOffsetSide, setRoadOffsetSide] = useState('center'); // 'left' | 'center' | 'right'
  const [roadOffsetDist, setRoadOffsetDist] = useState(3);
  const roadOffsetMeters =
    roadOffsetSide === 'left'
      ? -Number(roadOffsetDist || 3)
      : roadOffsetSide === 'right'
        ? Number(roadOffsetDist || 3)
        : 0;
  const [pipePreset, setPipePreset] = useState({
    material: 'HDPE',
    diameter_mm: 100,
    network_type: 'Distribusi Pembagi (Sekunder)',
    dma_zone: 'DMA-01 Pusat Kota',
  });
  const [selectedAccPreset, setSelectedAccPreset] = useState(QUICK_ACCESSORY_PRESETS[0]);
  const [quickSaveAcc, setQuickSaveAcc] = useState(true);
  const [splitInsertOption, setSplitInsertOption] = useState('Tee');

  // Live metrics reported up from NetworkMap
  const [liveDrawState, setLiveDrawState] = useState({
    segmentsCount: 0,
    drawPointsCount: 0,
    drawnLengthMeters: 0,
    detectedStreet: '',
    isRouting: false,
    gpsTrackingActive: false,
    editedLengthMeters: 0,
    measureLengthMeters: 0,
  });

  //Undo / Redo Global Action History
  const [undoStack, setUndoStack] = useState([]);
  const [redoStack, setRedoStack] = useState([]);

  // Map Display Settings (Default to PDAM standard diameter colors!)
  const [colorMode, setColorMode] = useState('diameter');
  const [showPipes, setShowPipes] = useState(true);
  const [hiddenNetworkTypes, setHiddenNetworkTypes] = useState([]);
  const [showAccessories, setShowAccessories] = useState(true);
  const [showLabels, setShowLabels] = useState(false);
  const [pipeStyle, setPipeStyle] = useState(() => {
    try {
      const saved = localStorage.getItem('sijaring_pipe_style');
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          scale: Math.min(2.5, Math.max(0.25, Number(parsed.scale) || 1)),
          uniform: Boolean(parsed.uniform),
          casing: parsed.casing !== false,
        };
      }
    } catch {
      // ignore storage errors
    }
    return { scale: 1, uniform: false, casing: true };
  });

  useEffect(() => {
    try {
      localStorage.setItem('sijaring_pipe_style', JSON.stringify(pipeStyle));
    } catch {
      // ignore storage errors
    }
  }, [pipeStyle]);
  // Multi-Selection State (Design-App Style: supports 0, 1, or N pipes & accessories)
  const [selectedPipeIds, setSelectedPipeIds] = useState([]);
  const [selectedAccessoryIds, setSelectedAccessoryIds] = useState([]);
  const [bulkEditOpen, setBulkEditOpen] = useState(false);
  const [flyToTarget, setFlyToTarget] = useState(null);

  const selectedPipeIdSet = useMemo(() => new Set(selectedPipeIds), [selectedPipeIds]);
  const selectedAccIdSet = useMemo(() => new Set(selectedAccessoryIds), [selectedAccessoryIds]);

  const selectedPipes = useMemo(
    () => pipes.filter((p) => selectedPipeIdSet.has(p.id)),
    [pipes, selectedPipeIdSet]
  );
  const selectedAccessories = useMemo(
    () => accessories.filter((a) => selectedAccIdSet.has(a.id)),
    [accessories, selectedAccIdSet]
  );
  const totalSelectedCount = selectedPipes.length + selectedAccessories.length;

  // Backward-compatible single selectedAsset when exactly 1 item is selected
  const selectedAsset = useMemo(() => {
    if (totalSelectedCount !== 1) return null;
    if (selectedPipes.length === 1) return { type: 'pipe', item: selectedPipes[0] };
    if (selectedAccessories.length === 1) {
      return { type: 'accessory', item: selectedAccessories[0] };
    }
    return null;
  }, [totalSelectedCount, selectedPipes, selectedAccessories]);

  function setSelectedAsset(assetObj) {
    if (!assetObj?.item) {
      setSelectedPipeIds([]);
      setSelectedAccessoryIds([]);
    } else if (assetObj.type === 'pipe') {
      setSelectedPipeIds([assetObj.item.id]);
      setSelectedAccessoryIds([]);
    } else if (assetObj.type === 'accessory') {
      setSelectedPipeIds([]);
      setSelectedAccessoryIds([assetObj.item.id]);
    }
  }

  // Keep selected IDs pruned if underlying items are deleted/replaced
  useEffect(() => {
    const validPipes = new Set(pipes.map((p) => p.id));
    setSelectedPipeIds((prev) => {
      const next = prev.filter((id) => validPipes.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [pipes]);

  useEffect(() => {
    const validAccs = new Set(accessories.map((a) => a.id));
    setSelectedAccessoryIds((prev) => {
      const next = prev.filter((id) => validAccs.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [accessories]);

  // Modals & Active Editing Target Objects
  const [pipeModal, setPipeModal] = useState(null);
  const [accessoryModal, setAccessoryModal] = useState(null);
  const [editingPipeGeom, setEditingPipeGeom] = useState(null);
  const [splittingPipe, setSplittingPipe] = useState(null);
  const [mergeFirstPipe, setMergeFirstPipe] = useState(null);
  const [movingAccessory, setMovingAccessory] = useState(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [saveImportModal, setSaveImportModal] = useState(null); // null | 'save' | 'import'

  // Filters
  const [searchText, setSearchText] = useState('');
  const [zoneFilter, setZoneFilter] = useState('ALL');
  const [materialFilter, setMaterialFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [conditionFilter, setConditionFilter] = useState('ALL');

  function showToast(msg) {
    setToast(msg);
    setTimeout(() => {
      setToast((cur) => (cur === msg ? '' : cur));
    }, 3600);
  }

  function pushHistory(command) {
    setUndoStack((prev) => [...prev.slice(-29), command]);
    setRedoStack([]);
  }

  async function refreshAllFromServer() {
    const res = await apiFetch('/api/bootstrap');
    const data = await res.json();
    setPipes(data.pipes || []);
    setAccessories(data.accessories || []);
    if (data.settings) setSettings(data.settings);
    if (data.nextPipeCode) setNextPipeCode(data.nextPipeCode);
    if (data.nextAccessoryCode) setNextAccessoryCode(data.nextAccessoryCode);
  }

  async function loadBootstrap() {
    setLoading(true);
    try {
      await refreshAllFromServer();
    } catch (err) {
      showToast(`Gagal memuat data: ${err.message}`);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadBootstrap();
  }, []);

  // Reset transient target refs when switching modes
  function handleChangeMode(nextMode) {
    if (nextMode !== 'split_pipe') setSplittingPipe(null);
    if (nextMode !== 'merge_pipe') setMergeFirstPipe(null);
    if (nextMode !== 'edit_pipe_geom') setEditingPipeGeom(null);
    if (nextMode !== 'move_accessory') setMovingAccessory(null);
    setMapMode(nextMode);
  }

  const allZones = useMemo(() => {
    const s = new Set();
    for (const p of pipes) if (p.dma_zone) s.add(p.dma_zone);
    for (const a of accessories) if (a.dma_zone) s.add(a.dma_zone);
    return Array.from(s).sort();
  }, [pipes, accessories]);

  useEffect(() => {
    if (allZones.length > 0 && !allZones.includes(pipePreset.dma_zone)) {
      setPipePreset((prev) => ({ ...prev, dma_zone: allZones[0] }));
    }
  }, [allZones]);

  const filteredPipes = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return pipes.filter((p) => {
      if (zoneFilter !== 'ALL' && p.dma_zone !== zoneFilter) return false;
      if (materialFilter !== 'ALL' && p.material !== materialFilter) return false;
      if (conditionFilter !== 'ALL' && p.condition !== conditionFilter) return false;
      if (q) {
        const hay = `${p.code} ${p.name} ${p.material} ${p.dma_zone} ${p.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [pipes, searchText, zoneFilter, materialFilter, conditionFilter]);

  const filteredAccessories = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return accessories.filter((a) => {
      if (zoneFilter !== 'ALL' && a.dma_zone !== zoneFilter) return false;
      if (categoryFilter !== 'ALL' && a.category !== categoryFilter) return false;
      if (conditionFilter !== 'ALL' && a.condition !== conditionFilter) return false;
      if (q) {
        const hay =
          `${a.code} ${a.name} ${a.category} ${a.sub_type} ${a.dma_zone} ${a.brand_material} ${a.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [accessories, searchText, zoneFilter, categoryFilter, conditionFilter]);

  const totalFilteredLength = useMemo(
    () => filteredPipes.reduce((sum, p) => sum + (Number(p.length_installed_m) || 0), 0),
    [filteredPipes]
  );

  const hasActiveFilter =
    searchText.trim() !== '' ||
    zoneFilter !== 'ALL' ||
    materialFilter !== 'ALL' ||
    categoryFilter !== 'ALL' ||
    conditionFilter !== 'ALL';

  function resetFilters() {
    setSearchText('');
    setZoneFilter('ALL');
    setMaterialFilter('ALL');
    setCategoryFilter('ALL');
    setConditionFilter('ALL');
  }

  function focusOnAsset(assetObj) {
    if (!assetObj?.item) return;
    setActiveTab('map');
    handleChangeMode('view');
    setSelectedAsset(assetObj);
    if (typeof window !== 'undefined' && window.innerWidth < 1080) {
      setSidebarOpen(false);
    }
    if (assetObj.type === 'pipe') {
      setFlyToTarget({ bounds: assetObj.item.coordinates, ts: Date.now() });
    } else {
      setFlyToTarget({ lat: assetObj.item.lat, lng: assetObj.item.lng, zoom: 18, ts: Date.now() });
    }
  }

  function handleSelectDrawPipeMethod(method) {
    setActiveTab('map');
    setSelectedAsset(null);
    mapComponentRef.current?.stopGpsTracking();
    if (typeof window !== 'undefined' && window.innerWidth < 1080) {
      setSidebarOpen(false);
    }
    if (mapMode === 'draw_pipe' && drawMethod === method && !liveDrawState.gpsTrackingActive) {
      handleChangeMode('view');
    } else {
      setDrawMethod(method);
      handleChangeMode('draw_pipe');
    }
  }

  function handleToggleGpsTrack() {
    setActiveTab('map');
    setSelectedAsset(null);
    if (mapMode !== 'draw_pipe') {
      setDrawMethod('straight');
      handleChangeMode('draw_pipe');
      setTimeout(() => mapComponentRef.current?.toggleGpsTracking(), 60);
    } else {
      mapComponentRef.current?.toggleGpsTracking();
    }
  }

  function handleActivateVertexEdit() {
    setActiveTab('map');
    if (['pick_edit_vertex', 'edit_pipe_geom', 'move_accessory'].includes(mapMode)) {
      handleChangeMode('view');
      return;
    }
    if (selectedAsset?.type === 'pipe') {
      setEditingPipeGeom(selectedAsset.item);
      setMapMode('edit_pipe_geom');
    } else if (selectedAsset?.type === 'accessory') {
      setMovingAccessory(selectedAsset.item);
      setMapMode('move_accessory');
    } else {
      handleChangeMode('pick_edit_vertex');
    }
  }

  function handlePickAssetForVertexEdit(assetObj) {
    setSelectedAsset(assetObj);
    if (assetObj.type === 'pipe') {
      setEditingPipeGeom(assetObj.item);
      setMapMode('edit_pipe_geom');
    } else {
      setMovingAccessory(assetObj.item);
      setMapMode('move_accessory');
    }
  }

  // =========================================================================
  // UNDO & REDO HANDLERS (Drawing Vertices + Global Database Actions)
  // =========================================================================
  async function handleGlobalUndo() {
    // 1. If currently drawing points on the map, undo the last drawn segment first!
    if (mapMode === 'draw_pipe' && mapComponentRef.current?.hasActiveDrawSegments()) {
      mapComponentRef.current.undoDrawSegment();
      return;
    }

    // 2. Otherwise undo the most recent saved database action!
    if (undoStack.length === 0) return;
    const lastCmd = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    try {
      await lastCmd.undo();
      await refreshAllFromServer();
      setSelectedAsset(null);
      setRedoStack((prev) => [...prev, lastCmd]);
      showToast(`↩️ Dibatalkan (Undo): ${lastCmd.label}`);
    } catch (err) {
      showToast(`Gagal Undo: ${err.message}`);
    }
  }

  async function handleGlobalRedo() {
    if (redoStack.length === 0) return;
    const nextCmd = redoStack[redoStack.length - 1];
    setRedoStack((prev) => prev.slice(0, -1));
    try {
      await nextCmd.redo();
      await refreshAllFromServer();
      setUndoStack((prev) => [...prev, nextCmd]);
      showToast(`↪️ Dikembalikan (Redo): ${nextCmd.label}`);
    } catch (err) {
      showToast(`Gagal Redo: ${err.message}`);
    }
  }

  // =========================================================================
  // CRUD + ADVANCED EDITING WITH UNDO/REDO TRACKING
  // =========================================================================
  async function handleQuickCreatePipe(payload) {
    try {
      const res = await apiFetch('/api/pipes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menyimpan cepat ruas pipa');

      const stateRef = { currentId: data.pipe.id, snapshot: data.pipe };
      pushHistory({
        label: `Tambah Pipa ${data.pipe.code}`,
        undo: async () => {
          await apiFetch(`/api/pipes/${stateRef.currentId}`, { method: 'DELETE' });
        },
        redo: async () => {
          const r = await apiFetch('/api/pipes', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(stateRef.snapshot),
          });
          const d = await r.json();
          if (d.pipe?.id) stateRef.currentId = d.pipe.id;
        },
      });

      setPipes((prev) => [...prev, data.pipe]);
      if (data.nextPipeCode) setNextPipeCode(data.nextPipeCode);
      showToast(
        `⚡ Tersimpan: ${data.pipe.code} (${data.pipe.name} • ${Math.round(data.pipe.length_installed_m)} m)`
      );
    } catch (err) {
      showToast(`Gagal simpan cepat: ${err.message}`);
    }
  }

  async function handleSavePipeFromModal(payload) {
    const isEdit = Boolean(pipeModal?.initialData?.id);
    const prevSnapshot = pipeModal?.initialData ? { ...pipeModal.initialData } : null;
    const url = isEdit ? `/api/pipes/${pipeModal.initialData.id}` : '/api/pipes';
    const method = isEdit ? 'PUT' : 'POST';

    const res = await apiFetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Gagal menyimpan ruas pipa');

    if (isEdit) {
      const afterSnapshot = { ...data.pipe };
      pushHistory({
        label: `Edit Pipa ${data.pipe.code}`,
        undo: async () => {
          await apiFetch(`/api/pipes/${afterSnapshot.id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(prevSnapshot),
          });
        },
        redo: async () => {
          await apiFetch(`/api/pipes/${afterSnapshot.id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(afterSnapshot),
          });
        },
      });
      setPipes((prev) => prev.map((p) => (p.id === data.pipe.id ? data.pipe : p)));
      setSelectedAsset({ type: 'pipe', item: data.pipe });
      showToast(`Ruas pipa ${data.pipe.code} diperbarui.`);
    } else {
      const stateRef = { currentId: data.pipe.id, snapshot: data.pipe };
      pushHistory({
        label: `Tambah Pipa ${data.pipe.code}`,
        undo: async () => {
          await apiFetch(`/api/pipes/${stateRef.currentId}`, { method: 'DELETE' });
        },
        redo: async () => {
          const r = await apiFetch('/api/pipes', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(stateRef.snapshot),
          });
          const d = await r.json();
          if (d.pipe?.id) stateRef.currentId = d.pipe.id;
        },
      });
      setPipes((prev) => [...prev, data.pipe]);
      if (data.nextPipeCode) setNextPipeCode(data.nextPipeCode);
      setSelectedAsset({ type: 'pipe', item: data.pipe });
      showToast(`Ruas pipa ${data.pipe.code} ditambahkan.`);
    }
    setPipeModal(null);
    handleChangeMode('view');
  }

  async function handleSaveEditedPipeGeom(pipeId, newCoords) {
    const beforePipe = pipes.find((p) => p.id === pipeId);
    try {
      const res = await apiFetch(`/api/pipes/${pipeId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ coordinates: newCoords, recalc_installed_length: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      if (beforePipe) {
        const prevCoords = beforePipe.coordinates;
        pushHistory({
          label: `Edit Titik ${data.pipe.code}`,
          undo: async () => {
            await apiFetch(`/api/pipes/${pipeId}`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ coordinates: prevCoords, recalc_installed_length: true }),
            });
          },
          redo: async () => {
            await apiFetch(`/api/pipes/${pipeId}`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ coordinates: newCoords, recalc_installed_length: true }),
            });
          },
        });
      }

      setPipes((prev) => prev.map((p) => (p.id === data.pipe.id ? data.pipe : p)));
      setSelectedAsset({ type: 'pipe', item: data.pipe });
      handleChangeMode('view');
      showToast(`✅ Jalur pipa ${data.pipe.code} disimpan (${data.pipe.length_installed_m} m).`);
    } catch (err) {
      showToast(`Gagal memperbarui jalur: ${err.message}`);
    }
  }

  async function handleQuickCreateAccessory(payload) {
    try {
      const res = await apiFetch('/api/accessories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal memasang aksesoris');

      const stateRef = { currentId: data.accessory.id, snapshot: data.accessory };
      pushHistory({
        label: `Pasang ${data.accessory.code}`,
        undo: async () => {
          await apiFetch(`/api/accessories/${stateRef.currentId}`, { method: 'DELETE' });
        },
        redo: async () => {
          const r = await apiFetch('/api/accessories', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(stateRef.snapshot),
          });
          const d = await r.json();
          if (d.accessory?.id) stateRef.currentId = d.accessory.id;
        },
      });

      setAccessories((prev) => [...prev, data.accessory]);
      if (data.nextAccessoryCode) setNextAccessoryCode(data.nextAccessoryCode);
      showToast(
        `⚡ Terpasang: ${data.accessory.code} (${data.accessory.sub_type} ${data.accessory.size_spec})`
      );
    } catch (err) {
      showToast(`Gagal pasang cepat: ${err.message}`);
    }
  }

  async function handleSaveAccessoryFromModal(payload) {
    const isEdit = Boolean(accessoryModal?.initialData?.id);
    const prevSnapshot = accessoryModal?.initialData ? { ...accessoryModal.initialData } : null;
    const url = isEdit
      ? `/api/accessories/${accessoryModal.initialData.id}`
      : '/api/accessories';
    const method = isEdit ? 'PUT' : 'POST';

    const res = await apiFetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Gagal menyimpan aksesoris');

    if (isEdit) {
      const afterSnapshot = { ...data.accessory };
      pushHistory({
        label: `Edit ${data.accessory.code}`,
        undo: async () => {
          await apiFetch(`/api/accessories/${afterSnapshot.id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(prevSnapshot),
          });
        },
        redo: async () => {
          await apiFetch(`/api/accessories/${afterSnapshot.id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(afterSnapshot),
          });
        },
      });
      setAccessories((prev) => prev.map((a) => (a.id === data.accessory.id ? data.accessory : a)));
      setSelectedAsset({ type: 'accessory', item: data.accessory });
      showToast(`Aset ${data.accessory.code} diperbarui.`);
    } else {
      const stateRef = { currentId: data.accessory.id, snapshot: data.accessory };
      pushHistory({
        label: `Tambah ${data.accessory.code}`,
        undo: async () => {
          await apiFetch(`/api/accessories/${stateRef.currentId}`, { method: 'DELETE' });
        },
        redo: async () => {
          const r = await apiFetch('/api/accessories', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(stateRef.snapshot),
          });
          const d = await r.json();
          if (d.accessory?.id) stateRef.currentId = d.accessory.id;
        },
      });
      setAccessories((prev) => [...prev, data.accessory]);
      if (data.nextAccessoryCode) setNextAccessoryCode(data.nextAccessoryCode);
      setSelectedAsset({ type: 'accessory', item: data.accessory });
      showToast(`Aset ${data.accessory.code} ditambahkan.`);
    }
    setAccessoryModal(null);
    handleChangeMode('view');
  }

  async function handleSaveMovedAccessory(accId, lat, lng) {
    const beforeAcc = accessories.find((a) => a.id === accId);
    try {
      const res = await apiFetch(`/api/accessories/${accId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lat, lng }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      if (beforeAcc) {
        const prevLat = beforeAcc.lat;
        const prevLng = beforeAcc.lng;
        pushHistory({
          label: `Geser ${data.accessory.code}`,
          undo: async () => {
            await apiFetch(`/api/accessories/${accId}`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ lat: prevLat, lng: prevLng }),
            });
          },
          redo: async () => {
            await apiFetch(`/api/accessories/${accId}`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ lat, lng }),
            });
          },
        });
      }

      setAccessories((prev) => prev.map((a) => (a.id === data.accessory.id ? data.accessory : a)));
      setSelectedAsset({ type: 'accessory', item: data.accessory });
      handleChangeMode('view');
      showToast(`✅ Lokasi ${data.accessory.code} disimpan.`);
    } catch (err) {
      showToast(`Gagal menggeser lokasi: ${err.message}`);
    }
  }

  // Split Pipe (Works directly on any clicked pipe in split_pipe mode!)
  async function handleConfirmSplitPipe(pipeObj, lat, lng, accCat, accType) {
    const originalSnapshot = { ...pipeObj };
    try {
      const res = await apiFetch(`/api/pipes/${pipeObj.id}/split`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lat,
          lng,
          insert_accessory_category: accCat,
          insert_accessory_type: accType,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal memotong pipa');

      const splitRef = {
        pipeAId: data.pipeA.id,
        pipeBId: data.pipeB.id,
        accId: data.accessory?.id || null,
      };

      pushHistory({
        label: `Potong ${pipeObj.code}`,
        undo: async () => {
          if (splitRef.accId) {
            await apiFetch(`/api/accessories/${splitRef.accId}`, { method: 'DELETE' });
          }
          await apiFetch(`/api/pipes/${splitRef.pipeBId}`, { method: 'DELETE' });
          await apiFetch(`/api/pipes/${splitRef.pipeAId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...originalSnapshot, recalc_installed_length: true }),
          });
        },
        redo: async () => {
          const r = await apiFetch(`/api/pipes/${splitRef.pipeAId}/split`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              lat,
              lng,
              insert_accessory_category: accCat,
              insert_accessory_type: accType,
            }),
          });
          const d = await r.json();
          if (d.pipeB?.id) splitRef.pipeBId = d.pipeB.id;
          splitRef.accId = d.accessory?.id || null;
        },
      });

      setPipes((prev) => [...prev.map((p) => (p.id === data.pipeA.id ? data.pipeA : p)), data.pipeB]);
      if (data.accessory) {
        setAccessories((prev) => [...prev, data.accessory]);
      }
      if (data.nextPipeCode) setNextPipeCode(data.nextPipeCode);
      if (data.nextAccessoryCode) setNextAccessoryCode(data.nextAccessoryCode);

      if (splittingPipe) {
        handleChangeMode('view');
      }
      showToast(
        `✂️ ${pipeObj.code} dipotong jadi ${data.pipeA.code} & ${data.pipeB.code}${
          data.accessory ? ` (+ ${data.accessory.sub_type})` : ''
        }`
      );
    } catch (err) {
      showToast(`Gagal potong pipa: ${err.message}`);
    }
  }

  // Merge 2 Pipes
  async function handlePickMergePipe(clickedPipe) {
    if (!mergeFirstPipe) {
      setMergeFirstPipe(clickedPipe);
      showToast(`Pipa 1 dipilih (${clickedPipe.code}) — klik Pipa Kedua untuk digabungkan.`);
      return;
    }
    if (mergeFirstPipe.id === clickedPipe.id) {
      setMergeFirstPipe(null);
      return;
    }

    const p1Snapshot = { ...mergeFirstPipe };
    const p2Snapshot = { ...clickedPipe };

    try {
      const res = await apiFetch('/api/pipes/merge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ firstPipeId: p1Snapshot.id, secondPipeId: p2Snapshot.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menggabungkan pipa');

      const mergeRef = { p1Id: p1Snapshot.id, p2CurrentId: p2Snapshot.id };
      pushHistory({
        label: `Gabung ${p1Snapshot.code} + ${p2Snapshot.code}`,
        undo: async () => {
          await apiFetch(`/api/pipes/${mergeRef.p1Id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...p1Snapshot, recalc_installed_length: true }),
          });
          const r2 = await apiFetch('/api/pipes', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(p2Snapshot),
          });
          const d2 = await r2.json();
          if (d2.pipe?.id) mergeRef.p2CurrentId = d2.pipe.id;
        },
        redo: async () => {
          await apiFetch('/api/pipes/merge', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ firstPipeId: mergeRef.p1Id, secondPipeId: mergeRef.p2CurrentId }),
          });
        },
      });

      setPipes((prev) =>
        prev
          .filter((p) => p.id !== p2Snapshot.id)
          .map((p) => (p.id === data.mergedPipe.id ? data.mergedPipe : p))
      );
      if (data.nextPipeCode) setNextPipeCode(data.nextPipeCode);
      setMergeFirstPipe(null);
      handleChangeMode('view');
      setSelectedAsset({ type: 'pipe', item: data.mergedPipe });
      showToast(`🔗 Berhasil digabung menjadi ${data.mergedPipe.code} (${data.mergedPipe.length_installed_m} m)!`);
    } catch (err) {
      showToast(`Gagal gabung pipa: ${err.message}`);
    }
  }

  // Copy Pipe Specification (Eyedropper)
  function handleCopyPipeSpec(pipe) {
    setPipePreset({
      material: pipe.material,
      diameter_mm: pipe.diameter_mm,
      network_type: pipe.network_type,
      dma_zone: pipe.dma_zone,
    });
    setDrawMethod('road');
    handleChangeMode('draw_pipe');
    showToast(
      `💧 Spesifikasi disalin (${pipe.material} Ø${pipe.diameter_mm} mm) — siap gambar pipa!`
    );
  }

  // Instant Delete with Full 1-Click Undo!
  async function handleDeleteAsset(assetObj) {
    if (!assetObj?.item) return;
    const isPipe = assetObj.type === 'pipe';
    const snapshot = { ...assetObj.item };
    const url = isPipe ? `/api/pipes/${snapshot.id}` : `/api/accessories/${snapshot.id}`;

    try {
      const res = await apiFetch(url, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      const delRef = { currentId: snapshot.id };
      pushHistory({
        label: `Hapus ${snapshot.code}`,
        undo: async () => {
          const restoreUrl = isPipe ? '/api/pipes' : '/api/accessories';
          const r = await apiFetch(restoreUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(snapshot),
          });
          const d = await r.json();
          const restored = isPipe ? d.pipe : d.accessory;
          if (restored?.id) delRef.currentId = restored.id;
        },
        redo: async () => {
          const deleteAgainUrl = isPipe
            ? `/api/pipes/${delRef.currentId}`
            : `/api/accessories/${delRef.currentId}`;
          await apiFetch(deleteAgainUrl, { method: 'DELETE' });
        },
      });

      if (isPipe) {
        setPipes((prev) => prev.filter((p) => p.id !== snapshot.id));
        if (data.nextPipeCode) setNextPipeCode(data.nextPipeCode);
      } else {
        setAccessories((prev) => prev.filter((a) => a.id !== snapshot.id));
        if (data.nextAccessoryCode) setNextAccessoryCode(data.nextAccessoryCode);
      }

      if (selectedAsset?.item?.id === snapshot.id && selectedAsset?.type === assetObj.type) {
        setSelectedAsset(null);
      }
      showToast(`🗑️ ${snapshot.code} dihapus (klik Undo jika ingin mengembalikan).`);
    } catch (err) {
      showToast(`Gagal menghapus: ${err.message}`);
    }
  }

  function handleToolbarDeleteButton() {
    if (totalSelectedCount > 1) {
      handleBulkDeleteSelected();
    } else if (selectedAsset) {
      handleDeleteAsset(selectedAsset);
    } else {
      handleChangeMode(mapMode === 'eraser' ? 'view' : 'eraser');
    }
  }

  function handleOpenEditModal(assetObj) {
    if (totalSelectedCount > 1 && !assetObj?.item) {
      setBulkEditOpen(true);
      return;
    }
    if (totalSelectedCount > 1 && assetObj === selectedAsset) {
      setBulkEditOpen(true);
      return;
    }
    if (!assetObj?.item) {
      if (totalSelectedCount > 1) setBulkEditOpen(true);
      return;
    }
    if (assetObj.type === 'pipe') {
      setPipeModal({ initialData: assetObj.item });
    } else {
      setAccessoryModal({ initialData: assetObj.item });
    }
  }

  // =========================================================================
  // DESIGN-APP MULTI-SELECTION, MARQUEE, GROUP MOVE, & BULK ACTIONS
  // =========================================================================
  function handleToggleSelectAsset(assetObj, additive = false) {
    if (!assetObj?.item) return;
    const id = assetObj.item.id;

    if (!additive) {
      setSelectedAsset(assetObj);
      return;
    }

    if (assetObj.type === 'pipe') {
      setSelectedPipeIds((prev) =>
        prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
      );
    } else {
      setSelectedAccessoryIds((prev) =>
        prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
      );
    }
  }

  function handleRemoveFromSelection({ type, id }) {
    if (type === 'pipe') {
      setSelectedPipeIds((prev) => prev.filter((x) => x !== id));
    } else {
      setSelectedAccessoryIds((prev) => prev.filter((x) => x !== id));
    }
  }

  function handleBoxSelectAssets({ pipes: boxedPipes = [], accessories: boxedAccs = [], additive = false }) {
    const newPipeIds = boxedPipes.map((p) => p.id);
    const newAccIds = boxedAccs.map((a) => a.id);

    if (additive) {
      setSelectedPipeIds((prev) => Array.from(new Set([...prev, ...newPipeIds])));
      setSelectedAccessoryIds((prev) => Array.from(new Set([...prev, ...newAccIds])));
      const addedTotal = newPipeIds.length + newAccIds.length;
      if (addedTotal > 0) {
        showToast(`➕ Ditambahkan ${addedTotal} objek ke pilihan.`);
      }
    } else {
      setSelectedPipeIds(newPipeIds);
      setSelectedAccessoryIds(newAccIds);
      const total = newPipeIds.length + newAccIds.length;
      if (total > 1) {
        showToast(`🎯 ${total} objek terpilih (${newPipeIds.length} pipa, ${newAccIds.length} aksesoris).`);
      } else if (total === 0) {
        showToast('Tidak ada objek di dalam kotak seleksi.');
      }
    }
  }

  function handleSelectAllFiltered() {
    const pIds = showPipes ? filteredPipes.map((p) => p.id) : [];
    const aIds = showAccessories ? filteredAccessories.map((a) => a.id) : [];
    setSelectedPipeIds(pIds);
    setSelectedAccessoryIds(aIds);
    const total = pIds.length + aIds.length;
    if (total > 0) {
      showToast(`✅ Dipilih semua: ${total} objek (${pIds.length} pipa, ${aIds.length} aksesoris).`);
    }
  }

  function handleClearSelection() {
    setSelectedPipeIds([]);
    setSelectedAccessoryIds([]);
    if (mapMode === 'move_selection') {
      handleChangeMode('view');
    }
  }

  function handleZoomToSelection() {
    const pts = [];
    for (const p of selectedPipes) {
      if (Array.isArray(p.coordinates)) pts.push(...p.coordinates);
    }
    for (const a of selectedAccessories) {
      pts.push([a.lat, a.lng]);
    }
    if (pts.length >= 2) {
      setFlyToTarget({ bounds: pts, ts: Date.now() });
    } else if (pts.length === 1) {
      setFlyToTarget({ lat: pts[0][0], lng: pts[0][1], zoom: 18, ts: Date.now() });
    }
  }

  function handleToggleMoveSelection() {
    if (totalSelectedCount === 0) return;
    setActiveTab('map');
    handleChangeMode(mapMode === 'move_selection' ? 'view' : 'move_selection');
  }

  async function handleMoveSelectedAssets(deltaLat, deltaLng) {
    if (totalSelectedCount === 0) return;
    const beforePipes = selectedPipes.map((p) => ({
      ...p,
      coordinates: p.coordinates.map((pt) => [pt[0], pt[1]]),
    }));
    const beforeAccs = selectedAccessories.map((a) => ({ ...a }));
    const pIds = beforePipes.map((p) => p.id);
    const aIds = beforeAccs.map((a) => a.id);

    try {
      const res = await apiFetch('/api/assets/bulk-update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pipeIds: pIds,
          accessoryIds: aIds,
          deltaLat,
          deltaLng,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menggeser objek terpilih');

      const refPt = beforePipes[0]?.coordinates?.[0] || [beforeAccs[0]?.lat || 0, beforeAccs[0]?.lng || 0];
      const movedMeters = Math.round(
        haversineMeters(refPt[0], refPt[1], refPt[0] + deltaLat, refPt[1] + deltaLng) * 10
      ) / 10;

      pushHistory({
        label: `Geser ${totalSelectedCount} Objek (${movedMeters} m)`,
        undo: async () => {
          await apiFetch('/api/assets/bulk-update', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              pipeSnapshots: beforePipes,
              accessorySnapshots: beforeAccs,
            }),
          });
        },
        redo: async () => {
          await apiFetch('/api/assets/bulk-update', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              pipeIds: pIds,
              accessoryIds: aIds,
              deltaLat,
              deltaLng,
            }),
          });
        },
      });

      setPipes(data.pipes || []);
      setAccessories(data.accessories || []);
      showToast(`✥ ${totalSelectedCount} objek digeser sejauh ${movedMeters} m (bisa di-Undo).`);
    } catch (err) {
      showToast(`Gagal menggeser objek: ${err.message}`);
    }
  }

  async function handleBulkDeleteSelected() {
    if (totalSelectedCount === 0) return;
    const pipesSnap = selectedPipes.map((p) => ({ ...p }));
    const accsSnap = selectedAccessories.map((a) => ({ ...a }));
    const refIds = {
      pipeIds: pipesSnap.map((p) => p.id),
      accIds: accsSnap.map((a) => a.id),
    };
    const count = pipesSnap.length + accsSnap.length;

    try {
      const res = await apiFetch('/api/assets/bulk-delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pipeIds: refIds.pipeIds,
          accessoryIds: refIds.accIds,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menghapus objek terpilih');

      pushHistory({
        label: `Hapus ${count} Objek`,
        undo: async () => {
          const r = await apiFetch('/api/assets/bulk-restore', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              pipes: pipesSnap,
              accessories: accsSnap,
            }),
          });
          const d = await r.json();
          if (Array.isArray(d.createdPipeIds)) refIds.pipeIds = d.createdPipeIds;
          if (Array.isArray(d.createdAccessoryIds)) refIds.accIds = d.createdAccessoryIds;
          setSelectedPipeIds(refIds.pipeIds);
          setSelectedAccessoryIds(refIds.accIds);
        },
        redo: async () => {
          await apiFetch('/api/assets/bulk-delete', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              pipeIds: refIds.pipeIds,
              accessoryIds: refIds.accIds,
            }),
          });
          setSelectedPipeIds([]);
          setSelectedAccessoryIds([]);
        },
      });

      setPipes(data.pipes || []);
      setAccessories(data.accessories || []);
      if (data.nextPipeCode) setNextPipeCode(data.nextPipeCode);
      if (data.nextAccessoryCode) setNextAccessoryCode(data.nextAccessoryCode);
      setSelectedPipeIds([]);
      setSelectedAccessoryIds([]);
      if (mapMode === 'move_selection') handleChangeMode('view');
      showToast(`🗑️ ${count} objek dihapus sekaligus (klik Undo / Ctrl+Z untuk mengembalikan).`);
    } catch (err) {
      showToast(`Gagal hapus massal: ${err.message}`);
    }
  }

  async function handleSaveBulkEdit({ pipePatch, accessoryPatch }) {
    const beforePipes = selectedPipes.map((p) => ({ ...p }));
    const beforeAccs = selectedAccessories.map((a) => ({ ...a }));
    const pIds = beforePipes.map((p) => p.id);
    const aIds = beforeAccs.map((a) => a.id);
    const count = pIds.length + aIds.length;

    const res = await apiFetch('/api/assets/bulk-update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        pipeIds: pIds,
        accessoryIds: aIds,
        pipePatch,
        accessoryPatch,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Gagal memperbarui data massal');

    pushHistory({
      label: `Edit Massal ${count} Objek`,
      undo: async () => {
        await apiFetch('/api/assets/bulk-update', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            pipeSnapshots: beforePipes,
            accessorySnapshots: beforeAccs,
          }),
        });
      },
      redo: async () => {
        await apiFetch('/api/assets/bulk-update', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            pipeIds: pIds,
            accessoryIds: aIds,
            pipePatch,
            accessoryPatch,
          }),
        });
      },
    });

    setPipes(data.pipes || []);
    setAccessories(data.accessories || []);
    setBulkEditOpen(false);
    showToast(`✅ Berhasil memperbarui atribut ${count} objek terpilih!`);
  }

  async function handleMergeTwoSelectedPipes() {
    if (selectedPipes.length !== 2) return;
    const [p1Snapshot, p2Snapshot] = selectedPipes.map((p) => ({ ...p }));
    try {
      const res = await apiFetch('/api/pipes/merge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ firstPipeId: p1Snapshot.id, secondPipeId: p2Snapshot.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menggabungkan pipa');

      const mergeRef = { p1Id: p1Snapshot.id, p2CurrentId: p2Snapshot.id };
      pushHistory({
        label: `Gabung ${p1Snapshot.code} + ${p2Snapshot.code}`,
        undo: async () => {
          await apiFetch(`/api/pipes/${mergeRef.p1Id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...p1Snapshot, recalc_installed_length: true }),
          });
          const r2 = await apiFetch('/api/pipes', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(p2Snapshot),
          });
          const d2 = await r2.json();
          if (d2.pipe?.id) mergeRef.p2CurrentId = d2.pipe.id;
        },
        redo: async () => {
          await apiFetch('/api/pipes/merge', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ firstPipeId: mergeRef.p1Id, secondPipeId: mergeRef.p2CurrentId }),
          });
        },
      });

      setPipes((prev) =>
        prev
          .filter((p) => p.id !== p2Snapshot.id)
          .map((p) => (p.id === data.mergedPipe.id ? data.mergedPipe : p))
      );
      if (data.nextPipeCode) setNextPipeCode(data.nextPipeCode);
      setSelectedAsset({ type: 'pipe', item: data.mergedPipe });
      showToast(
        `🔗 Berhasil digabung menjadi ${data.mergedPipe.code} (${data.mergedPipe.length_installed_m} m)!`
      );
    } catch (err) {
      showToast(`Gagal gabung pipa: ${err.message}`);
    }
  }

  async function handleBatchImport({
    mode,
    pipes: inPipes,
    accessories: inAccessories,
    settings: inSettings,
    sourceName,
  }) {
    const prevPipes = [...pipes];
    const prevAccessories = [...accessories];
    const prevSettings = { ...settings };

    const res = await apiFetch('/api/import/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode,
        pipes: inPipes,
        accessories: inAccessories,
        settings: inSettings,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Gagal mengimpor file');

    const afterPipes = data.pipes || [];
    const afterAccessories = data.accessories || [];
    const afterSettings = data.settings || settings;

    pushHistory({
      label: `Impor ${sourceName || 'File'}`,
      undo: async () => {
        if (prevPipes.length === 0 && prevAccessories.length === 0) {
          await apiFetch('/api/admin/clear-all', { method: 'POST' });
        } else {
          await apiFetch('/api/import/batch', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              mode: 'replace',
              pipes: prevPipes,
              accessories: prevAccessories,
              settings: prevSettings,
            }),
          });
        }
      },
      redo: async () => {
        await apiFetch('/api/import/batch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: 'replace',
            pipes: afterPipes,
            accessories: afterAccessories,
            settings: afterSettings,
          }),
        });
      },
    });

    setPipes(afterPipes);
    setAccessories(afterAccessories);
    if (data.settings) setSettings(data.settings);
    if (data.nextPipeCode) setNextPipeCode(data.nextPipeCode);
    if (data.nextAccessoryCode) setNextAccessoryCode(data.nextAccessoryCode);
    resetFilters();
    setSelectedAsset(null);
    setActiveTab('map');
    handleChangeMode('view');

    // Fly camera to imported geometries
    const importedLatLngs = [];
    for (const p of inPipes || []) {
      if (Array.isArray(p.coordinates)) importedLatLngs.push(...p.coordinates);
    }
    for (const a of inAccessories || []) {
      if (Number.isFinite(Number(a.lat)) && Number.isFinite(Number(a.lng))) {
        importedLatLngs.push([Number(a.lat), Number(a.lng)]);
      }
    }
    if (importedLatLngs.length >= 2) {
      setFlyToTarget({ bounds: importedLatLngs, ts: Date.now() });
    } else if (importedLatLngs.length === 1) {
      setFlyToTarget({
        lat: importedLatLngs[0][0],
        lng: importedLatLngs[0][1],
        zoom: 17,
        ts: Date.now(),
      });
    }

    showToast(
      `📥 Berhasil mengimpor ${data.importedPipes} ruas pipa & ${data.importedAccessories} aksesoris!`
    );
  }

  // Global CAD Keyboard Shortcuts
  useEffect(() => {
    function onKeyDown(e) {
      if (pipeModal || accessoryModal || bulkEditOpen || settingsOpen || saveImportModal) return;
      const tag = document.activeElement?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

      const key = e.key.toLowerCase();
      const ctrl = e.ctrlKey || e.metaKey;

      if (ctrl && key === 'a' && (activeTab === 'map' || activeTab === 'table')) {
        e.preventDefault();
        handleSelectAllFiltered();
        return;
      }
      if (ctrl && key === 's') {
        e.preventDefault();
        setSaveImportModal('save');
        return;
      }
      if (ctrl && key === 'o') {
        e.preventDefault();
        setSaveImportModal('import');
        return;
      }

      if (ctrl && key === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleGlobalUndo();
        return;
      }
      if ((ctrl && key === 'y') || (ctrl && e.shiftKey && key === 'z')) {
        e.preventDefault();
        handleGlobalRedo();
        return;
      }
      if (e.key === 'Backspace' && mapMode === 'draw_pipe') {
        e.preventDefault();
        handleGlobalUndo();
        return;
      }
      if (e.key === 'Enter') {
        if (mapMode === 'draw_pipe') {
          e.preventDefault();
          mapComponentRef.current?.finishQuickDraw();
        } else if (mapMode === 'edit_pipe_geom') {
          e.preventDefault();
          mapComponentRef.current?.saveCurrentVertexEdit();
        } else if (mapMode === 'move_accessory') {
          e.preventDefault();
          mapComponentRef.current?.saveCurrentMoveAccessory();
        } else if (mapMode === 'move_selection') {
          e.preventDefault();
          handleChangeMode('view');
        }
        return;
      }
      if (e.key === 'Delete') {
        e.preventDefault();
        handleToolbarDeleteButton();
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        if (mapMode === 'draw_pipe' && mapComponentRef.current?.hasActiveDrawSegments()) {
          mapComponentRef.current.clearDrawSegments();
        } else if (mapMode !== 'view') {
          handleChangeMode('view');
        } else if (totalSelectedCount > 0) {
          handleClearSelection();
        }
        return;
      }

      if (!ctrl && !e.altKey && activeTab === 'map') {
        if (key === 'v') handleChangeMode('view');
        else if (key === 'b') handleChangeMode(mapMode === 'box_select' ? 'view' : 'box_select');
        else if (key === 'g' && totalSelectedCount > 0) handleToggleMoveSelection();
        else if (key === 'p') handleSelectDrawPipeMethod('road');
        else if (key === 'l') handleSelectDrawPipeMethod('straight');
        else if (key === 'a') handleChangeMode('place_accessory');
        else if (key === 'e') handleActivateVertexEdit();
        else if (key === 's') handleChangeMode('split_pipe');
        else if (key === 'm') {
          if (selectedPipes.length === 2 && selectedAccessories.length === 0) {
            handleMergeTwoSelectedPipes();
          } else {
            handleChangeMode('merge_pipe');
          }
        } else if (key === 'r' && mapMode === 'draw_pipe') {
          setDrawMethod((prev) => (prev === 'road' ? 'straight' : 'road'));
        } else if (key === 'o') {
          setRoadOffsetSide((prev) =>
            prev === 'center' ? 'left' : prev === 'left' ? 'right' : 'center'
          );
        }
      }
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const canUndo =
    (mapMode === 'draw_pipe' && liveDrawState.segmentsCount > 0) || undoStack.length > 0;
  const canRedo = redoStack.length > 0;

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-slate-100 supports-[height:100dvh]:h-[100dvh]">
      {/* Top Navbar (Hidden when Fullscreen Map Mode / uiMinimized is active on Map tab) */}
      {!(uiMinimized && activeTab === 'map') && (
        <header className="z-30 flex shrink-0 items-center justify-between gap-1.5 border-b border-slate-800 bg-slate-900 px-2.5 py-2 text-white shadow-sm sm:gap-2 sm:px-4 print:hidden">
          <div className="flex min-w-0 items-center gap-2">
            {activeTab === 'map' && (
              <button
                type="button"
                onClick={() => setSidebarOpen((v) => !v)}
                title="Buka/Tutup Daftar & Filter Aset"
                className="shrink-0 rounded-lg bg-slate-800 p-2 text-slate-300 hover:bg-slate-700 hover:text-white"
              >
                {sidebarOpen ? (
                  <PanelLeftClose className="h-4 w-4" />
                ) : (
                  <PanelLeftOpen className="h-4 w-4" />
                )}
              </button>
            )}
            <div className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-500 shadow-inner sm:flex">
              <Droplets className="h-4 w-4 text-white" />
            </div>
            <div className="min-w-0 leading-tight">
              <div className="flex items-center gap-1.5">
                <span className="truncate text-xs font-extrabold tracking-tight sm:text-sm">
                  <span className="sm:hidden">SIJARING</span>
                  <span className="hidden sm:inline">SIJARING PDAM</span>
                </span>
                <span className="hidden rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-bold text-sky-300 md:inline">
                  WebGIS Studio
                </span>
              </div>
              <div className="hidden max-w-[180px] truncate text-[11px] text-slate-400 md:block lg:max-w-xs">
                {settings.org_name} • {settings.unit_name}
              </div>
            </div>
          </div>

          {/* Center View Switcher */}
          <nav className="flex shrink-0 items-center rounded-xl bg-slate-800 p-0.5 sm:p-1">
            <button
              type="button"
              onClick={() => setActiveTab('map')}
              className={`flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-bold transition sm:gap-1.5 sm:px-3 sm:text-xs ${
                activeTab === 'map'
                  ? 'bg-sky-600 text-white shadow-xs'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <MapIcon className="h-3.5 w-3.5 shrink-0" />
              <span className="sm:hidden">Peta</span>
              <span className="hidden sm:inline">Peta GIS</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('table')}
              className={`flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-bold transition sm:gap-1.5 sm:px-3 sm:text-xs ${
                activeTab === 'table'
                  ? 'bg-sky-600 text-white shadow-xs'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Table2 className="h-3.5 w-3.5 shrink-0" />
              <span className="sm:hidden">Tabel</span>
              <span className="hidden sm:inline">Tabel Aset</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('summary')}
              className={`flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-bold transition sm:gap-1.5 sm:px-3 sm:text-xs ${
                activeTab === 'summary'
                  ? 'bg-sky-600 text-white shadow-xs'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5 shrink-0" />
              <span className="sm:hidden">Rekap</span>
              <span className="hidden sm:inline">Rekap & Ekspor</span>
            </button>
          </nav>

          {/* Right Controls: Toolbar Toggle, Hide UI (Fullscreen Map), Save/Import & Mobile Dropdown */}
          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            {activeTab === 'map' && (
              <>
                <button
                  type="button"
                  onClick={() => setToolbarOpen((v) => !v)}
                  title={
                    toolbarOpen
                      ? 'Sembunyikan Toolbar Alat Gambar'
                      : 'Tampilkan Toolbar Alat Gambar & Edit'
                  }
                  className={`flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-bold transition ${
                    toolbarOpen
                      ? 'bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/40 hover:bg-sky-500/30'
                      : mapMode !== 'view'
                        ? 'bg-amber-500 text-slate-950 shadow-xs hover:bg-amber-400'
                        : 'bg-slate-800 text-slate-200 hover:bg-slate-700 hover:text-white'
                  }`}
                >
                  <Wrench className="h-3.5 w-3.5 shrink-0" />
                  <span>Alat</span>
                  {toolbarOpen ? (
                    <ChevronUp className="h-3 w-3 shrink-0" />
                  ) : (
                    <ChevronDown className="h-3 w-3 shrink-0" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setUiMinimized(true);
                    setSidebarOpen(false);
                    setMobileMenuOpen(false);
                  }}
                  title="Sembunyikan Semua Menu & Toolbar (Mode Peta Layar Penuh)"
                  className="rounded-xl bg-slate-800 p-2 text-slate-300 hover:bg-slate-700 hover:text-white"
                >
                  <EyeOff className="h-4 w-4" />
                </button>
              </>
            )}

            {/* Desktop Inline Actions */}
            <div className="hidden items-center gap-1.5 lg:flex">
              <button
                type="button"
                onClick={() => setSaveImportModal('save')}
                title="Save As ke Komputer dalam format JSON, KML, atau GeoJSON (Ctrl+S)"
                className="flex items-center gap-1.5 rounded-xl bg-sky-600 px-3 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-sky-500"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Save As</span>
              </button>

              <button
                type="button"
                onClick={() => setSaveImportModal('import')}
                title="Impor Peta dari File KML, JSON, atau GeoJSON (Ctrl+O)"
                className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-emerald-500"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Impor</span>
              </button>

              <a
                href={`${import.meta.env.BASE_URL}Tutorial-SIJARING-PDAM.pdf`}
                target="_blank"
                rel="noreferrer"
                title="Buka Buku Tutorial Aplikasi (PDF)"
                className="flex items-center gap-1.5 rounded-xl bg-slate-800 px-3 py-1.5 text-xs font-semibold text-sky-300 hover:bg-slate-700 hover:text-white"
              >
                <BookOpen className="h-4 w-4" />
                <span className="hidden xl:inline">Panduan PDF</span>
              </a>

              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                title="Pengaturan Instansi & Manajemen Data"
                className="rounded-xl bg-slate-800 p-2 text-slate-300 hover:bg-slate-700 hover:text-white"
              >
                <Settings className="h-4 w-4" />
              </button>
            </div>

            {/* Mobile & Tablet Compact Overflow Menu */}
            <div className="relative lg:hidden">
              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                title="Menu Lainnya (Save As, Impor, Panduan, Pengaturan)"
                className="rounded-xl bg-slate-800 p-2 text-slate-200 hover:bg-slate-700 hover:text-white"
              >
                <MoreVertical className="h-4 w-4" />
              </button>

              {mobileMenuOpen && (
                <>
                  <div
                    onClick={() => setMobileMenuOpen(false)}
                    className="fixed inset-0 z-[1150]"
                  />
                  <div className="absolute right-0 z-[1200] mt-2 w-56 overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 p-1.5 text-xs text-slate-100 shadow-2xl">
                    <div className="border-b border-slate-800 px-2.5 py-1.5 text-[11px] font-semibold text-slate-400">
                      <div className="truncate text-white">{settings.org_name}</div>
                      <div className="truncate text-[10px]">{settings.unit_name}</div>
                    </div>

                    {activeTab === 'map' && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setToolbarOpen((v) => !v);
                            setMobileMenuOpen(false);
                          }}
                          className="mt-1 flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-semibold hover:bg-slate-800"
                        >
                          <Wrench className="h-4 w-4 text-sky-400" />
                          <span>{toolbarOpen ? 'Sembunyikan Toolbar Alat' : 'Tampilkan Toolbar Alat'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setUiMinimized(true);
                            setSidebarOpen(false);
                            setMobileMenuOpen(false);
                          }}
                          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-semibold hover:bg-slate-800"
                        >
                          <EyeOff className="h-4 w-4 text-amber-400" />
                          <span>Mode Peta Layar Penuh</span>
                        </button>
                        <div className="my-1 border-t border-slate-800" />
                      </>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setSaveImportModal('save');
                        setMobileMenuOpen(false);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-semibold hover:bg-slate-800"
                    >
                      <Download className="h-4 w-4 text-sky-400" />
                      <span>Save As (Simpan File)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setSaveImportModal('import');
                        setMobileMenuOpen(false);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-semibold hover:bg-slate-800"
                    >
                      <Upload className="h-4 w-4 text-emerald-400" />
                      <span>Impor File Peta</span>
                    </button>

                    <a
                      href={`${import.meta.env.BASE_URL}Tutorial-SIJARING-PDAM.pdf`}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-semibold hover:bg-slate-800"
                    >
                      <BookOpen className="h-4 w-4 text-sky-300" />
                      <span>Panduan Aplikasi (PDF)</span>
                    </a>

                    <button
                      type="button"
                      onClick={() => {
                        setSettingsOpen(true);
                        setMobileMenuOpen(false);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-semibold hover:bg-slate-800"
                    >
                      <Settings className="h-4 w-4 text-slate-300" />
                      <span>Pengaturan Instansi</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>
      )}

      {/* ===================================================================== */}
      {/* COLLAPSIBLE MAIN DRAWING & EDITING TOOLSET BAR ON MAP PAGE            */}
      {/* ===================================================================== */}
      {activeTab === 'map' && toolbarOpen && !uiMinimized && (
        <MainDrawingToolbar
          mode={mapMode}
          setMode={handleChangeMode}
          drawMethod={drawMethod}
          onSelectDrawPipeMethod={handleSelectDrawPipeMethod}
          gpsTrackingActive={liveDrawState.gpsTrackingActive}
          onToggleGpsTrack={handleToggleGpsTrack}
          snapEnabled={snapEnabled}
          setSnapEnabled={setSnapEnabled}
          chainPipe={chainPipe}
          setChainPipe={setChainPipe}
          roadOffsetSide={roadOffsetSide}
          setRoadOffsetSide={setRoadOffsetSide}
          roadOffsetDist={roadOffsetDist}
          setRoadOffsetDist={setRoadOffsetDist}
          pipePreset={pipePreset}
          setPipePreset={setPipePreset}
          selectedAccPreset={selectedAccPreset}
          setSelectedAccPreset={setSelectedAccPreset}
          quickSaveAcc={quickSaveAcc}
          setQuickSaveAcc={setQuickSaveAcc}
          splitInsertOption={splitInsertOption}
          setSplitInsertOption={setSplitInsertOption}
          selectedAsset={selectedAsset}
          selectedCount={totalSelectedCount}
          onSelectAll={handleSelectAllFiltered}
          onClearSelection={handleClearSelection}
          onOpenEditAttributeModal={handleOpenEditModal}
          onActivateVertexEdit={handleActivateVertexEdit}
          onToggleMoveSelection={handleToggleMoveSelection}
          onDeleteAction={handleToolbarDeleteButton}
          canUndo={canUndo}
          canRedo={canRedo}
          undoCount={
            mapMode === 'draw_pipe' && liveDrawState.segmentsCount > 0
              ? liveDrawState.segmentsCount
              : undoStack.length
          }
          onUndo={handleGlobalUndo}
          onRedo={handleGlobalRedo}
          drawPointsCount={liveDrawState.drawPointsCount}
          drawnLengthMeters={liveDrawState.drawnLengthMeters}
          detectedStreet={liveDrawState.detectedStreet}
          isRouting={liveDrawState.isRouting}
          onQuickFinishDraw={() => mapComponentRef.current?.finishQuickDraw()}
          onDetailFinishDraw={() => mapComponentRef.current?.finishDetailDraw()}
          onCancelActiveOperation={() => {
            if (mapMode === 'draw_pipe' && mapComponentRef.current?.hasActiveDrawSegments()) {
              mapComponentRef.current.clearDrawSegments();
            } else {
              handleChangeMode('view');
            }
          }}
          editingPipe={editingPipeGeom}
          editedLengthMeters={liveDrawState.editedLengthMeters}
          onNudgeVertexOffset={(deltaM) => mapComponentRef.current?.nudgeEditedPipeOffset(deltaM)}
          onConfirmSaveVertexEdit={() => mapComponentRef.current?.saveCurrentVertexEdit()}
          movingAccessory={movingAccessory}
          onConfirmSaveMoveAccessory={() => mapComponentRef.current?.saveCurrentMoveAccessory()}
          mergeFirstPipe={mergeFirstPipe}
          measureLengthMeters={liveDrawState.measureLengthMeters}
          onResetMeasure={() => mapComponentRef.current?.resetMeasure()}
          onCollapseToolbar={() => setToolbarOpen(false)}
        />
      )}

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 left-1/2 z-[1100] -translate-x-1/2 rounded-full border border-sky-400/40 bg-slate-900/95 px-4 py-2 text-xs font-semibold text-white shadow-xl">
          {toast}
        </div>
      )}

      {/* Main Workspace */}
      <div className="relative flex flex-1 overflow-hidden">
        {/* Left Filter & Explorer Sidebar */}
        {activeTab === 'map' && sidebarOpen && (
          <>
            <div
              onClick={() => setSidebarOpen(false)}
              className="absolute inset-0 z-[530] bg-slate-900/25 xl:hidden"
            />
            <aside className="absolute inset-y-0 left-0 z-[540] flex w-80 max-w-[88vw] shrink-0 flex-col border-r border-slate-200 bg-white shadow-2xl xl:static xl:z-20 xl:shadow-lg">
              <div className="grid grid-cols-2 gap-2 border-b border-slate-100 bg-slate-50 p-3">
                <div className="rounded-xl border border-sky-100 bg-sky-50/70 px-3 py-2">
                  <div className="text-[10px] font-semibold text-sky-700">Total Pipa</div>
                  <div className="text-sm font-extrabold text-slate-900">
                    {formatMeters(totalFilteredLength)}
                  </div>
                  <div className="text-[10px] text-slate-500">{filteredPipes.length} ruas</div>
                </div>
                <div className="rounded-xl border border-teal-100 bg-teal-50/70 px-3 py-2">
                  <div className="text-[10px] font-semibold text-teal-700">Aksesoris & Valve</div>
                  <div className="text-sm font-extrabold text-slate-900">
                    {filteredAccessories.length} Titik
                  </div>
                  <div className="text-[10px] text-slate-500">{allZones.length} Zona DMA</div>
                </div>
              </div>

              <div className="space-y-2 border-b border-slate-200 p-3 text-xs">
                <div className="relative">
                  <Search className="absolute top-2.5 left-2.5 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                    placeholder="Cari kode, nama ruas, valve..."
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-8 text-xs text-slate-800 focus:border-sky-500 focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <select
                    value={zoneFilter}
                    onChange={(e) => setZoneFilter(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px] font-medium text-slate-700"
                  >
                    <option value="ALL">Semua Zona DMA</option>
                    {allZones.map((z) => (
                      <option key={z} value={z}>
                        {z}
                      </option>
                    ))}
                  </select>

                  <select
                    value={conditionFilter}
                    onChange={(e) => setConditionFilter(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px] font-medium text-slate-700"
                  >
                    <option value="ALL">Semua Kondisi</option>
                    <option value="Baik">Baik</option>
                    <option value="Rawan / Tua">Rawan / Tua</option>
                    <option value="Perlu Perawatan / Macet">Perlu Perawatan</option>
                    <option value="Rusak / Bocor">Rusak / Bocor</option>
                    <option value="Rencana">Rencana</option>
                  </select>

                  <select
                    value={materialFilter}
                    onChange={(e) => setMaterialFilter(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px] font-medium text-slate-700"
                  >
                    <option value="ALL">Semua Material Pipa</option>
                    {PIPE_MATERIALS.map((m) => (
                      <option key={m.value} value={m.value}>
                        Pipa {m.value}
                      </option>
                    ))}
                  </select>

                  <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px] font-medium text-slate-700"
                  >
                    <option value="ALL">Semua Aksesoris</option>
                    {Object.keys(ACCESSORY_CATALOG).map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                {hasActiveFilter && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="flex w-full items-center justify-center gap-1 rounded-lg bg-amber-50 py-1 text-[11px] font-bold text-amber-800 hover:bg-amber-100"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Reset Filter Aktif</span>
                  </button>
                )}
              </div>

              <div className="flex border-b border-slate-200 bg-slate-50 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setSidebarListTab('pipes')}
                  className={`flex-1 py-2.5 text-center transition ${
                    sidebarListTab === 'pipes'
                      ? 'border-b-2 border-sky-600 bg-white text-sky-700'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Ruas Pipa ({filteredPipes.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSidebarListTab('accessories')}
                  className={`flex-1 py-2.5 text-center transition ${
                    sidebarListTab === 'accessories'
                      ? 'border-b-2 border-teal-600 bg-white text-teal-700'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Aksesoris ({filteredAccessories.length})
                </button>
              </div>

              <div className="flex-1 divide-y divide-slate-100 overflow-y-auto">
                {loading ? (
                  <div className="p-6 text-center text-xs text-slate-400">Memuat jaringan...</div>
                ) : sidebarListTab === 'pipes' ? (
                  filteredPipes.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-400">
                      Belum ada ruas pipa sesuai filter. Gunakan tombol <b>Pipa Jalan</b> di toolbar
                      utama untuk mulai menggambar.
                    </div>
                  ) : (
                    filteredPipes.map((p) => {
                      const active = selectedPipeIdSet.has(p.id);
                      const color = getPipeColor(p, colorMode);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={(e) => {
                            if (e.shiftKey || e.ctrlKey || e.metaKey) {
                              handleToggleSelectAsset({ type: 'pipe', item: p }, true);
                            } else {
                              focusOnAsset({ type: 'pipe', item: p });
                            }
                          }}
                          title="Klik untuk fokus • Shift/Ctrl+Klik untuk pilih beberapa sekaligus"
                          className={`block w-full px-3.5 py-2.5 text-left transition ${
                            active
                              ? 'border-l-4 border-sky-600 bg-sky-50'
                              : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <span
                                className="inline-block h-2.5 w-2.5 rounded-full"
                                style={{ backgroundColor: color }}
                              />
                              <span className="font-mono text-[11px] font-bold text-sky-700">
                                {p.code}
                              </span>
                            </div>
                            <span className="text-[11px] font-bold text-slate-700">
                              {Math.round(p.length_installed_m)} m
                            </span>
                          </div>
                          <div className="mt-0.5 truncate text-xs font-semibold text-slate-800">
                            {p.name}
                          </div>
                          <div className="mt-0.5 flex items-center justify-between text-[11px] text-slate-500">
                            <span>
                              {p.material} • Ø{p.diameter_mm} mm
                            </span>
                            <span className="truncate">{p.condition}</span>
                          </div>
                        </button>
                      );
                    })
                  )
                ) : filteredAccessories.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-400">
                    Belum ada aksesoris sesuai filter. Gunakan tombol <b>+ Aksesoris</b> di toolbar
                    utama untuk menambahkan.
                  </div>
                ) : (
                  filteredAccessories.map((a) => {
                    const active = selectedAccIdSet.has(a.id);
                    const meta = getAccessoryMeta(a.category, a.sub_type);
                    return (
                      <button
                        key={a.id}
                        type="button"
                        onClick={(e) => {
                          if (e.shiftKey || e.ctrlKey || e.metaKey) {
                            handleToggleSelectAsset({ type: 'accessory', item: a }, true);
                          } else {
                            focusOnAsset({ type: 'accessory', item: a });
                          }
                        }}
                        title="Klik untuk fokus • Shift/Ctrl+Klik untuk pilih beberapa sekaligus"
                        className={`block w-full px-3.5 py-2.5 text-left transition ${
                          active
                            ? 'border-l-4 border-teal-600 bg-teal-50'
                            : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <AccessorySymbol
                              category={a.category}
                              subType={a.sub_type}
                              size={15}
                            />
                            <span className="font-mono text-[11px] font-bold text-teal-700">
                              {a.code}
                            </span>
                          </div>
                          <span className="text-[11px] font-medium text-slate-600">
                            {a.size_spec || `Ø${a.diameter_mm}`}
                          </span>
                        </div>
                        <div className="mt-0.5 truncate text-xs font-semibold text-slate-800">
                          {a.name}
                        </div>
                        <div className="mt-0.5 flex items-center justify-between text-[11px] text-slate-500">
                          <span>{a.sub_type}</span>
                          <span>{a.condition}</span>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </aside>
          </>
        )}

        {/* Main Content Panel */}
        <main className="relative flex-1 overflow-hidden">
          <div className={activeTab === 'map' ? 'h-full w-full' : 'hidden'}>
            <NetworkMap
              ref={mapComponentRef}
              sidebarOpen={sidebarOpen}
              pipes={filteredPipes}
              accessories={filteredAccessories}
              allPipes={pipes}
              allAccessories={accessories}
              selectedAsset={selectedAsset}
              onSelectAsset={setSelectedAsset}
              selectedPipeIds={selectedPipeIds}
              selectedAccessoryIds={selectedAccessoryIds}
              onToggleSelectAsset={handleToggleSelectAsset}
              onBoxSelectAssets={handleBoxSelectAssets}
              onClearSelection={handleClearSelection}
              onMoveSelectedAssets={handleMoveSelectedAssets}
              mode={mapMode}
              setMode={handleChangeMode}
              drawMethod={drawMethod}
              snapEnabled={snapEnabled}
              chainPipe={chainPipe}
              roadOffsetMeters={roadOffsetMeters}
              pipePreset={pipePreset}
              onCopyPipeSpec={handleCopyPipeSpec}
              selectedAccPreset={selectedAccPreset}
              quickSaveAcc={quickSaveAcc}
              splitInsertOption={splitInsertOption}
              splittingPipe={splittingPipe}
              mergeFirstPipe={mergeFirstPipe}
              onPickMergePipe={handlePickMergePipe}
              editingPipe={editingPipeGeom}
              onPickAssetForVertexEdit={handlePickAssetForVertexEdit}
              onSaveEditedPipeGeom={handleSaveEditedPipeGeom}
              movingAccessory={movingAccessory}
              onSaveMovedAccessoryPoint={handleSaveMovedAccessory}
              onEraseAsset={handleDeleteAsset}
              colorMode={colorMode}
              setColorMode={setColorMode}
              showPipes={showPipes}
              setShowPipes={setShowPipes}
              hiddenNetworkTypes={hiddenNetworkTypes}
              setHiddenNetworkTypes={setHiddenNetworkTypes}
              showAccessories={showAccessories}
              setShowAccessories={setShowAccessories}
              showLabels={showLabels}
              setShowLabels={setShowLabels}
              pipeStyle={pipeStyle}
              setPipeStyle={setPipeStyle}
              onOpenPipeDetailForm={(coords, street) => {
                handleChangeMode('view');
                setPipeModal({ drawnCoordinates: coords, suggestedStreet: street });
              }}
              onQuickCreatePipe={handleQuickCreatePipe}
              onConfirmSplitPipe={handleConfirmSplitPipe}
              onPickAccessoryPoint={(lat, lng) => {
                handleChangeMode('view');
                setAccessoryModal({ pickedLatLng: { lat, lng } });
              }}
              onQuickCreateAccessory={handleQuickCreateAccessory}
              onDrawLiveStateChange={setLiveDrawState}
              flyToTarget={flyToTarget}
              defaultCenter={[
                Number(settings.default_lat) || -6.9147,
                Number(settings.default_lng) || 107.6098,
              ]}
              defaultZoom={Number(settings.default_zoom) || 15}
              uiHidden={uiMinimized}
            />

            {/* Floating Restore Button when Fullscreen Map Mode (uiMinimized) is Active */}
            {uiMinimized && (
              <div className="pointer-events-auto absolute top-3 right-3 z-[500] flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setUiMinimized(false);
                    setToolbarOpen(true);
                  }}
                  title="Tampilkan Menu & Buka Alat Gambar"
                  className="flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-900/90 px-3 py-2 text-xs font-bold text-sky-300 shadow-xl backdrop-blur hover:bg-slate-800 hover:text-white"
                >
                  <Wrench className="h-3.5 w-3.5" />
                  <span>Alat</span>
                </button>
                <button
                  type="button"
                  onClick={() => setUiMinimized(false)}
                  title="Tampilkan Kembali Menu Utama"
                  className="flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-900/90 px-3.5 py-2 text-xs font-bold text-white shadow-xl backdrop-blur hover:bg-slate-800"
                >
                  <Eye className="h-3.5 w-3.5 text-sky-400" />
                  <span>Tampilkan Menu</span>
                </button>
              </div>
            )}

            {/* Compact Floating Action Pill when Actively Drawing/Editing while Toolbar is Hidden */}
            {(!toolbarOpen || uiMinimized) && mapMode !== 'view' && (
              <div className="pointer-events-auto absolute bottom-8 left-1/2 z-[495] flex max-w-[calc(100%-5.5rem)] -translate-x-1/2 items-center gap-1.5 rounded-2xl border border-slate-700/80 bg-slate-900/95 px-3 py-2 text-xs text-white shadow-2xl backdrop-blur">
                <span className="truncate font-bold text-sky-300">
                  {mapMode === 'draw_pipe'
                    ? liveDrawState.gpsTrackingActive
                      ? `GPS (${formatMeters(liveDrawState.drawnLengthMeters)})`
                      : liveDrawState.drawPointsCount >= 2
                        ? formatMeters(liveDrawState.drawnLengthMeters)
                        : drawMethod === 'road'
                          ? 'Pipa Jalan'
                          : 'Pipa Lurus'
                    : mapMode === 'place_accessory'
                      ? `+ ${selectedAccPreset.label}`
                      : mapMode === 'edit_pipe_geom'
                        ? `Edit ${editingPipeGeom?.code || 'Titik'}`
                        : mapMode === 'move_accessory'
                          ? `Geser ${movingAccessory?.code || 'Aset'}`
                          : mapMode === 'split_pipe'
                            ? 'Potong Pipa'
                            : mapMode === 'merge_pipe'
                              ? 'Gabung Pipa'
                              : mapMode === 'eraser'
                                ? 'Hapus Cepat'
                                : mapMode === 'measure'
                                  ? `Ukur: ${formatMeters(liveDrawState.measureLengthMeters)}`
                                  : 'Mode Aktif'}
                </span>

                {mapMode === 'draw_pipe' && liveDrawState.gpsTrackingActive && (
                  <button
                    type="button"
                    onClick={handleToggleGpsTrack}
                    className="flex shrink-0 items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 font-bold text-white hover:bg-rose-500"
                  >
                    <Radio className="h-3.5 w-3.5" />
                    <span>Stop</span>
                  </button>
                )}

                {mapMode === 'draw_pipe' && liveDrawState.drawPointsCount >= 2 && (
                  <>
                    <button
                      type="button"
                      disabled={liveDrawState.isRouting}
                      onClick={() => mapComponentRef.current?.finishQuickDraw()}
                      className="flex shrink-0 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 font-extrabold text-white hover:bg-emerald-500 disabled:opacity-50"
                    >
                      <Zap className="h-3.5 w-3.5" />
                      <span>Simpan</span>
                    </button>
                    <button
                      type="button"
                      disabled={liveDrawState.isRouting}
                      onClick={() => mapComponentRef.current?.finishDetailDraw()}
                      className="flex shrink-0 items-center gap-1 rounded-lg bg-slate-700 px-2 py-1 font-bold text-slate-100 hover:bg-slate-600"
                      title="Simpan + Isi Detail"
                    >
                      <FileText className="h-3.5 w-3.5" />
                    </button>
                  </>
                )}

                {mapMode === 'draw_pipe' && liveDrawState.segmentsCount > 0 && (
                  <button
                    type="button"
                    onClick={handleGlobalUndo}
                    className="rounded-lg bg-slate-800 p-1.5 text-slate-200 hover:bg-slate-700"
                    title="Undo Titik Terakhir"
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                  </button>
                )}

                {mapMode === 'edit_pipe_geom' && editingPipeGeom && (
                  <button
                    type="button"
                    onClick={() => mapComponentRef.current?.saveCurrentVertexEdit()}
                    className="flex shrink-0 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 font-extrabold text-white hover:bg-emerald-500"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>Simpan</span>
                  </button>
                )}

                {mapMode === 'move_accessory' && movingAccessory && (
                  <button
                    type="button"
                    onClick={() => mapComponentRef.current?.saveCurrentMoveAccessory()}
                    className="flex shrink-0 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 font-extrabold text-white hover:bg-emerald-500"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>Simpan</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    if (mapMode === 'draw_pipe' && mapComponentRef.current?.hasActiveDrawSegments()) {
                      mapComponentRef.current.clearDrawSegments();
                    } else {
                      handleChangeMode('view');
                    }
                  }}
                  title="Selesai / Batalkan Mode Aktif"
                  className="rounded-lg bg-rose-500/20 p-1.5 text-rose-300 hover:bg-rose-600 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {(mapMode === 'view' || mapMode === 'box_select') &&
              totalSelectedCount === 1 &&
              selectedAsset && (
                <AssetDetailCard
                  selectedAsset={selectedAsset}
                  onClose={handleClearSelection}
                  onEditData={handleOpenEditModal}
                  onEditGeometry={handlePickAssetForVertexEdit}
                  onDuplicateParallel={(pipeItem) => {
                    setPipeModal({
                      parallelSourcePipe: pipeItem,
                      initialOffsetSide: roadOffsetSide === 'left' ? 'left' : 'right',
                      initialOffsetDist: Math.max(3, Number(roadOffsetDist) || 4),
                    });
                  }}
                  onSplitPipe={(pipeItem) => {
                    setSplittingPipe(pipeItem);
                    setMapMode('split_pipe');
                  }}
                  onDelete={handleDeleteAsset}
                  onZoomTo={focusOnAsset}
                />
              )}

            {(mapMode === 'view' || mapMode === 'box_select' || mapMode === 'move_selection') &&
              totalSelectedCount >= 2 && (
                <MultiSelectCard
                  selectedPipes={selectedPipes}
                  selectedAccessories={selectedAccessories}
                  colorMode={colorMode}
                  isMoveMode={mapMode === 'move_selection'}
                  onRemoveItem={handleRemoveFromSelection}
                  onClearSelection={handleClearSelection}
                  onZoomSelection={handleZoomToSelection}
                  onToggleMoveSelection={handleToggleMoveSelection}
                  onOpenBulkEdit={() => setBulkEditOpen(true)}
                  onMergeSelectedPipes={handleMergeTwoSelectedPipes}
                  onBulkDelete={handleBulkDeleteSelected}
                />
              )}
          </div>

          {activeTab === 'table' && (
            <AssetTableView
              pipes={filteredPipes}
              accessories={filteredAccessories}
              selectedPipeIds={selectedPipeIds}
              selectedAccessoryIds={selectedAccessoryIds}
              onToggleSelectAsset={handleToggleSelectAsset}
              onSetSelectedIds={(pIds, aIds) => {
                setSelectedPipeIds(pIds);
                setSelectedAccessoryIds(aIds);
              }}
              onOpenBulkEdit={() => setBulkEditOpen(true)}
              onBulkDelete={handleBulkDeleteSelected}
              onJumpToMap={focusOnAsset}
              onEditAsset={handleOpenEditModal}
              onDeleteAsset={handleDeleteAsset}
              onStartDrawPipe={() => handleSelectDrawPipeMethod('road')}
              onStartPlaceAccessory={() => {
                setActiveTab('map');
                handleChangeMode('place_accessory');
              }}
            />
          )}

          {activeTab === 'summary' && (
            <SummaryAndExportView
              pipes={filteredPipes}
              accessories={filteredAccessories}
              settings={settings}
            />
          )}
        </main>
      </div>

      {/* Modals */}
      {bulkEditOpen && totalSelectedCount >= 1 && (
        <BulkEditModal
          selectedPipes={selectedPipes}
          selectedAccessories={selectedAccessories}
          existingZones={allZones}
          onSave={handleSaveBulkEdit}
          onClose={() => setBulkEditOpen(false)}
        />
      )}

      {pipeModal && (
        <PipeFormModal
          initialData={pipeModal.initialData}
          drawnCoordinates={pipeModal.drawnCoordinates}
          parallelSourcePipe={pipeModal.parallelSourcePipe}
          initialOffsetSide={pipeModal.initialOffsetSide}
          initialOffsetDist={pipeModal.initialOffsetDist}
          suggestedStreet={pipeModal.suggestedStreet}
          defaultCode={nextPipeCode}
          existingZones={allZones}
          onSave={handleSavePipeFromModal}
          onClose={() => setPipeModal(null)}
        />
      )}

      {accessoryModal && (
        <AccessoryFormModal
          initialData={accessoryModal.initialData}
          pickedLatLng={accessoryModal.pickedLatLng}
          defaultCode={nextAccessoryCode}
          existingZones={allZones}
          onSave={handleSaveAccessoryFromModal}
          onClose={() => setAccessoryModal(null)}
        />
      )}

      {saveImportModal && (
        <SaveImportModal
          initialTab={saveImportModal}
          allPipes={pipes}
          allAccessories={accessories}
          filteredPipes={filteredPipes}
          filteredAccessories={filteredAccessories}
          hasActiveFilter={hasActiveFilter}
          settings={settings}
          onImportPayload={handleBatchImport}
          onSavedToast={showToast}
          onClose={() => setSaveImportModal(null)}
        />
      )}

      {settingsOpen && (
        <SettingsModal
          settings={settings}
          onSaveSettings={async (newSet) => {
            const res = await apiFetch('/api/settings', {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(newSet),
            });
            const data = await res.json();
            if (data.settings) setSettings(data.settings);
            showToast('Pengaturan PDAM disimpan.');
          }}
          onOpenSaveImport={(tabKey) => setSaveImportModal(tabKey || 'save')}
          onClearAllData={async () => {
            if (
              !window.confirm(
                'Kosongkan seluruh data pipa dan aksesoris saat ini? Tindakan ini tidak dapat dibatalkan.'
              )
            ) {
              return;
            }
            const res = await apiFetch('/api/admin/clear-all', { method: 'POST' });
            const data = await res.json();
            setPipes(data.pipes || []);
            setAccessories(data.accessories || []);
            setUndoStack([]);
            setRedoStack([]);
            setNextPipeCode(data.nextPipeCode || 'PIP-001');
            setNextAccessoryCode(data.nextAccessoryCode || 'AKS-001');
            setSelectedAsset(null);
            setSettingsOpen(false);
            showToast('Seluruh data contoh dikosongkan. Silakan mulai mendata jaringan Anda.');
          }}
          onResetSampleData={async () => {
            if (
              !window.confirm(
                'Muat ulang data contoh PDAM? Data yang sudah Anda masukkan akan terganti dengan data contoh.'
              )
            ) {
              return;
            }
            const res = await apiFetch('/api/admin/reset-sample', { method: 'POST' });
            const data = await res.json();
            setPipes(data.pipes || []);
            setAccessories(data.accessories || []);
            setUndoStack([]);
            setRedoStack([]);
            setNextPipeCode(data.nextPipeCode || 'PIP-008');
            setNextAccessoryCode(data.nextAccessoryCode || 'AKS-012');
            setSelectedAsset(null);
            setSettingsOpen(false);
            showToast('Data contoh jaringan PDAM berhasil dimuat ulang.');
          }}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </div>
  );
}
