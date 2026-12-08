import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import L from 'leaflet';
import {
  Search,
  LocateFixed,
  Maximize2,
  Layers,
  Tag,
  Check,
  X,
  ChevronDown,
  ChevronUp,
  Minus,
  Plus,
} from 'lucide-react';
import {
  BASEMAPS,
  PIPE_MATERIALS,
  PIPE_DIAMETERS,
  NETWORK_TYPES,
  PIPE_CONDITIONS,
  getDiameterMeta,
  getPipeColor,
  getPipeWeight,
  getAccessoryMeta,
  haversineMeters,
  polylineLengthMeters,
  formatMeters,
  snapCoordinate,
} from '../constants/pdamConfig';
import {
  tracePipeAlongRoad,
  detectStreetNameAtPoint,
  findNearestPipeProjection,
  offsetPolylineMeters,
} from '../utils/roadRouter';
import {
  escapeHtml,
  findAssetsInMarqueeBox,
  computeSelectionBounds,
} from '../utils/selectionGeometry';
import {
  AccessorySymbol,
  buildAccessoryMapIconHtml,
  computeAccessoryRotationDeg,
  getAccessoryMapIconMetrics,
} from '../utils/accessorySymbols';

function flattenSegments(segments) {
  if (!segments || segments.length === 0) return [];
  const result = [];
  segments.forEach((seg, idx) => {
    if (!seg?.points?.length) return;
    if (idx === 0) {
      result.push(...seg.points);
    } else {
      result.push(...seg.points.slice(1));
    }
  });
  return result;
}

function getPipeNetworkType(pipe) {
  const val = String(pipe?.network_type || '').trim();
  return val || 'Distribusi Pembagi (Sekunder)';
}

const NetworkMap = forwardRef(function NetworkMap(
  {
    sidebarOpen,
    pipes,
    accessories,
    allPipes,
    allAccessories,
    selectedAsset,
    onSelectAsset,
    selectedPipeIds = [],
    selectedAccessoryIds = [],
    onToggleSelectAsset,
    onBoxSelectAssets,
    onClearSelection,
    onMoveSelectedAssets,
    mode,
    setMode,
    drawMethod,
    snapEnabled,
    chainPipe,
    roadOffsetMeters = 0,
    pipePreset,
    onCopyPipeSpec,
    selectedAccPreset,
    quickSaveAcc,
    splitInsertOption,
    splittingPipe,
    mergeFirstPipe,
    onPickMergePipe,
    editingPipe,
    onPickAssetForVertexEdit,
    onSaveEditedPipeGeom,
    movingAccessory,
    onSaveMovedAccessoryPoint,
    onEraseAsset,
    colorMode,
    setColorMode,
    showPipes,
    setShowPipes,
    hiddenNetworkTypes = [],
    setHiddenNetworkTypes,
    showAccessories,
    setShowAccessories,
    showLabels,
    setShowLabels,
    pipeStyle = { scale: 1, uniform: false, casing: true },
    setPipeStyle,
    onOpenPipeDetailForm,
    onQuickCreatePipe,
    onConfirmSplitPipe,
    onPickAccessoryPoint,
    onQuickCreateAccessory,
    onDrawLiveStateChange,
    flyToTarget,
    defaultCenter,
    defaultZoom,
    uiHidden = false,
  },
  ref
) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const tileLayerRef = useRef(null);
  const pipesLayerRef = useRef(null);
  const accessoriesLayerRef = useRef(null);
  const selectionLayerRef = useRef(null);
  const interactionLayerRef = useRef(null);
  const gpsLayerRef = useRef(null);
  const gpsWatchIdRef = useRef(null);
  const suppressNextClickRef = useRef(false);
  const spacePressedRef = useRef(false);

  const [basemapKey, setBasemapKey] = useState(() => {
    try {
      const saved = localStorage.getItem('sijaring_basemap');
      if (saved && BASEMAPS[saved]) return saved;
    } catch {
      // ignore storage errors
    }
    return 'osm';
  });
  const activeBasemapRef = useRef(basemapKey);
  const [legendOpen, setLegendOpen] = useState(
    typeof window !== 'undefined' ? window.innerWidth >= 960 : false
  );
  const [layerMenuOpen, setLayerMenuOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  // Marquee Box Selection & Group Drag-Move states
  const [marqueeRect, setMarqueeRect] = useState(null);
  const [marqueePreview, setMarqueePreview] = useState({ pipeIds: [], accIds: [] });
  const [groupDragDelta, setGroupDragDelta] = useState(null); // [deltaLat, deltaLng]

  const hiddenNetworkSet = useMemo(() => new Set(hiddenNetworkTypes), [hiddenNetworkTypes]);

  const networkTypeLayers = useMemo(() => {
    const counts = new Map();
    for (const p of pipes) {
      const nt = getPipeNetworkType(p);
      counts.set(nt, (counts.get(nt) || 0) + 1);
    }
    const list = NETWORK_TYPES.map((n) => ({
      value: n.value,
      color: n.color,
      count: counts.get(n.value) || 0,
    }));
    const known = new Set(NETWORK_TYPES.map((n) => n.value));
    for (const [nt, count] of counts.entries()) {
      if (!known.has(nt)) {
        list.push({ value: nt, color: '#64748b', count });
      }
    }
    return list;
  }, [pipes]);

  const visiblePipes = useMemo(
    () =>
      showPipes
        ? pipes.filter((p) => !hiddenNetworkSet.has(getPipeNetworkType(p)))
        : [],
    [pipes, showPipes, hiddenNetworkSet]
  );

  const selectedPipeSet = useMemo(() => new Set(selectedPipeIds), [selectedPipeIds]);
  const selectedAccSet = useMemo(() => new Set(selectedAccessoryIds), [selectedAccessoryIds]);
  const marqueePipeSet = useMemo(() => new Set(marqueePreview.pipeIds), [marqueePreview.pipeIds]);
  const marqueeAccSet = useMemo(() => new Set(marqueePreview.accIds), [marqueePreview.accIds]);

  const selectedPipeObjects = useMemo(
    () =>
      showPipes
        ? allPipes.filter(
            (p) => selectedPipeSet.has(p.id) && !hiddenNetworkSet.has(getPipeNetworkType(p))
          )
        : [],
    [allPipes, selectedPipeSet, showPipes, hiddenNetworkSet]
  );
  const selectedAccObjects = useMemo(
    () => (showAccessories ? allAccessories.filter((a) => selectedAccSet.has(a.id)) : []),
    [allAccessories, selectedAccSet, showAccessories]
  );
  const totalSelectedCount = selectedPipeObjects.length + selectedAccObjects.length;

  // Drawing / Measuring / Editing states
  const [segments, setSegments] = useState([]);
  const [isRouting, setIsRouting] = useState(false);
  const [gpsTrackingActive, setGpsTrackingActive] = useState(false);
  const [splitHoverInfo, setSplitHoverInfo] = useState(null); // { pipe, lat, lng }
  const [measurePoints, setMeasurePoints] = useState([]);
  const [cursorPoint, setCursorPoint] = useState(null);
  const [snapInfo, setSnapInfo] = useState(null);
  const [editCoords, setEditCoords] = useState([]);
  const [moveLatLng, setMoveLatLng] = useState(null);

  // Search & GPS
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [gpsStatus, setGpsStatus] = useState('');

  const rawDrawPoints = useMemo(() => flattenSegments(segments), [segments]);
  const drawPoints = useMemo(
    () =>
      Math.abs(roadOffsetMeters) > 0.01
        ? offsetPolylineMeters(rawDrawPoints, roadOffsetMeters)
        : rawDrawPoints,
    [rawDrawPoints, roadOffsetMeters]
  );
  const detectedStreet = useMemo(() => {
    for (const seg of segments) {
      if (seg.streetName) return seg.streetName;
    }
    return '';
  }, [segments]);

  const drawnLengthMeters = useMemo(() => polylineLengthMeters(drawPoints), [drawPoints]);
  const editedLengthMeters = useMemo(() => polylineLengthMeters(editCoords), [editCoords]);
  const measureLengthMeters = useMemo(() => polylineLengthMeters(measurePoints), [measurePoints]);

  // Notify parent toolbar of live drawing/editing metrics
  useEffect(() => {
    onDrawLiveStateChange?.({
      segmentsCount: segments.length,
      drawPointsCount: drawPoints.length,
      drawnLengthMeters,
      detectedStreet,
      isRouting,
      gpsTrackingActive,
      editedLengthMeters,
      measureLengthMeters,
    });
  }, [
    segments.length,
    drawPoints.length,
    drawnLengthMeters,
    detectedStreet,
    isRouting,
    gpsTrackingActive,
    editedLengthMeters,
    measureLengthMeters,
  ]);

  // Refs for closures
  const modeRef = useRef(mode);
  const drawMethodRef = useRef(drawMethod);
  const snapEnabledRef = useRef(snapEnabled);
  const chainPipeRef = useRef(chainPipe);
  const roadOffsetMetersRef = useRef(roadOffsetMeters);
  const pipePresetRef = useRef(pipePreset);
  const selectedAccPresetRef = useRef(selectedAccPreset);
  const quickSaveAccRef = useRef(quickSaveAcc);
  const splitInsertOptionRef = useRef(splitInsertOption);
  const splittingPipeRef = useRef(splittingPipe);
  const pipesRef = useRef(visiblePipes);
  const accessoriesRef = useRef(accessories);
  const allPipesRef = useRef(allPipes);
  const allAccessoriesRef = useRef(allAccessories);
  const showPipesRef = useRef(showPipes);
  const showAccessoriesRef = useRef(showAccessories);
  const totalSelectedCountRef = useRef(totalSelectedCount);
  const onToggleSelectAssetRef = useRef(onToggleSelectAsset);
  const onBoxSelectAssetsRef = useRef(onBoxSelectAssets);
  const onClearSelectionRef = useRef(onClearSelection);
  const onMoveSelectedAssetsRef = useRef(onMoveSelectedAssets);
  const segmentsRef = useRef(segments);
  const editCoordsRef = useRef(editCoords);
  const moveLatLngRef = useRef(moveLatLng);
  const editingPipeRef = useRef(editingPipe);
  const movingAccessoryRef = useRef(movingAccessory);
  const pendingRouteRef = useRef(null);

  useEffect(() => { modeRef.current = mode; }, [mode]);
  useEffect(() => { drawMethodRef.current = drawMethod; }, [drawMethod]);
  useEffect(() => { snapEnabledRef.current = snapEnabled; }, [snapEnabled]);
  useEffect(() => { chainPipeRef.current = chainPipe; }, [chainPipe]);
  useEffect(() => { roadOffsetMetersRef.current = roadOffsetMeters; }, [roadOffsetMeters]);
  useEffect(() => { pipePresetRef.current = pipePreset; }, [pipePreset]);
  useEffect(() => { selectedAccPresetRef.current = selectedAccPreset; }, [selectedAccPreset]);
  useEffect(() => { quickSaveAccRef.current = quickSaveAcc; }, [quickSaveAcc]);
  useEffect(() => { splitInsertOptionRef.current = splitInsertOption; }, [splitInsertOption]);
  useEffect(() => { splittingPipeRef.current = splittingPipe; }, [splittingPipe]);
  useEffect(() => { pipesRef.current = visiblePipes; }, [visiblePipes]);
  useEffect(() => { accessoriesRef.current = accessories; }, [accessories]);
  useEffect(() => { allPipesRef.current = allPipes; }, [allPipes]);
  useEffect(() => { allAccessoriesRef.current = allAccessories; }, [allAccessories]);
  useEffect(() => { showPipesRef.current = showPipes; }, [showPipes]);
  useEffect(() => { showAccessoriesRef.current = showAccessories; }, [showAccessories]);
  useEffect(() => { totalSelectedCountRef.current = totalSelectedCount; }, [totalSelectedCount]);
  useEffect(() => { onToggleSelectAssetRef.current = onToggleSelectAsset; }, [onToggleSelectAsset]);
  useEffect(() => { onBoxSelectAssetsRef.current = onBoxSelectAssets; }, [onBoxSelectAssets]);
  useEffect(() => { onClearSelectionRef.current = onClearSelection; }, [onClearSelection]);
  useEffect(() => { onMoveSelectedAssetsRef.current = onMoveSelectedAssets; }, [onMoveSelectedAssets]);
  useEffect(() => { segmentsRef.current = segments; }, [segments]);
  useEffect(() => { editCoordsRef.current = editCoords; }, [editCoords]);
  useEffect(() => { moveLatLngRef.current = moveLatLng; }, [moveLatLng]);
  useEffect(() => { editingPipeRef.current = editingPipe; }, [editingPipe]);
  useEffect(() => { movingAccessoryRef.current = movingAccessory; }, [movingAccessory]);

  function stopGpsTrack() {
    if (gpsWatchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(gpsWatchIdRef.current);
      gpsWatchIdRef.current = null;
    }
    setGpsTrackingActive(false);
  }

  function startGpsTrack() {
    if (gpsTrackingActive) {
      stopGpsTrack();
      return;
    }
    if (!navigator.geolocation) {
      setGpsStatus('GPS tidak didukung');
      return;
    }
    setGpsTrackingActive(true);
    gpsWatchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(7));
        const lng = Number(pos.coords.longitude.toFixed(7));
        mapRef.current?.panTo([lat, lng]);
        setSegments((prev) => {
          const flat = flattenSegments(prev);
          if (flat.length === 0) {
            return [{ points: [[lat, lng]], streetName: '' }];
          }
          const last = flat[flat.length - 1];
          if (haversineMeters(last[0], last[1], lat, lng) >= 5) {
            return [...prev, { points: [last, [lat, lng]], streetName: '' }];
          }
          return prev;
        });
      },
      () => {
        stopGpsTrack();
        setGpsStatus('Gagal rekam GPS');
      },
      { enableHighAccuracy: true, maximumAge: 1500, timeout: 10000 }
    );
  }

  // Reset temporary states when mode changes
  useEffect(() => {
    if (mode !== 'draw_pipe') {
      setSegments([]);
      stopGpsTrack();
    }
    if (mode !== 'measure') {
      setMeasurePoints([]);
    }
    setCursorPoint(null);
    setSnapInfo(null);
    setSplitHoverInfo(null);

    if (mode === 'edit_pipe_geom' && editingPipe) {
      setEditCoords(editingPipe.coordinates.map((pt) => [pt[0], pt[1]]));
    } else {
      setEditCoords([]);
    }

    if (mode === 'move_accessory' && movingAccessory) {
      setMoveLatLng([movingAccessory.lat, movingAccessory.lng]);
    } else {
      setMoveLatLng(null);
    }
  }, [mode, editingPipe, movingAccessory]);

  useEffect(() => () => stopGpsTrack(), []);

  async function addPipeDrawPoint(lat, lng, wasSnapped = false) {
    const cleanPt = [Number(lat.toFixed(7)), Number(lng.toFixed(7))];
    const curSegments = segmentsRef.current;
    const flatPts = flattenSegments(curSegments);

    if (flatPts.length === 0) {
      setSegments([{ points: [cleanPt], streetName: '', snappedEnd: wasSnapped }]);
      return;
    }

    const lastPt = flatPts[flatPts.length - 1];
    if (haversineMeters(lastPt[0], lastPt[1], cleanPt[0], cleanPt[1]) < 1.5) {
      return;
    }

    const lastWasSnapped = Boolean(curSegments[curSegments.length - 1]?.snappedEnd);

    if (drawMethodRef.current === 'road') {
      setIsRouting(true);
      const hasOffset = Math.abs(roadOffsetMetersRef.current) > 0.01;
      const routeTask = tracePipeAlongRoad(lastPt, cleanPt, {
        snapStart: !hasOffset && lastWasSnapped,
        snapEnd: !hasOffset && wasSnapped,
        keepRoadCenterline: hasOffset,
      });
      pendingRouteRef.current = routeTask;
      try {
        const res = await routeTask;
        setSegments((prev) => [
          ...prev,
          {
            points: res.coords,
            streetName: res.streetName || '',
            snappedEnd: wasSnapped,
          },
        ]);
      } finally {
        pendingRouteRef.current = null;
        setIsRouting(false);
      }
    } else {
      setSegments((prev) => [
        ...prev,
        {
          points: [lastPt, cleanPt],
          streetName: '',
          snappedEnd: wasSnapped,
        },
      ]);
    }
  }

  async function finalizeDrawnPipe(forceOpenForm = false) {
    if (pendingRouteRef.current) {
      try {
        await pendingRouteRef.current;
      } catch {
        // ignore
      }
    }

    const curSegs = segmentsRef.current;
    const rawCoords = flattenSegments(curSegs);
    if (rawCoords.length < 2) return;
    const curOffset = Number(roadOffsetMetersRef.current) || 0;
    const coords =
      Math.abs(curOffset) > 0.01 ? offsetPolylineMeters(rawCoords, curOffset) : rawCoords;

    let street = '';
    for (const s of curSegs) {
      if (s.streetName) {
        street = s.streetName;
        break;
      }
    }

    const sideSuffix =
      curOffset < -0.01
        ? ` (Bahu Kiri ${Math.abs(curOffset)}m)`
        : curOffset > 0.01
          ? ` (Bahu Kanan ${Math.abs(curOffset)}m)`
          : '';

    if (!forceOpenForm) {
      if (!street) {
        const mid = rawCoords[Math.floor(rawCoords.length / 2)];
        street = await detectStreetNameAtPoint(mid[0], mid[1]);
      }
      const preset = pipePresetRef.current;
      const matMeta = PIPE_MATERIALS.find((m) => m.value === preset.material);
      const isGipBridge = preset.material === 'GIP';
      const autoName = street
        ? `${isGipBridge ? 'Jembatan Pipa' : 'Ruas'} ${street}${sideSuffix}`
        : `${isGipBridge ? 'Jembatan Pipa GIP' : `Jaringan ${preset.material}`} Ø${preset.diameter_mm}${sideSuffix}`;

      const lastRawEndpoint = rawCoords[rawCoords.length - 1];
      await onQuickCreatePipe({
        name: autoName,
        network_type: preset.network_type,
        material: preset.material,
        diameter_mm: Number(preset.diameter_mm) || 100,
        pressure_class: matMeta?.defaultPN || 'PN 10',
        installation_pos: matMeta?.defaultPos || (isGipBridge ? 'Jembatan Pipa / Crossing' : 'Tanam Tanah'),
        depth_cm: matMeta?.defaultDepth ?? (isGipBridge ? 0 : 80),
        dma_zone: preset.dma_zone,
        condition: 'Baik',
        coordinates: coords,
      });

      if (chainPipeRef.current) {
        setSegments([
          {
            points: [lastRawEndpoint],
            streetName: '',
            snappedEnd: Math.abs(curOffset) < 0.01,
          },
        ]);
      } else {
        setSegments([]);
      }
    } else {
      onOpenPipeDetailForm(coords, street ? `${street}${sideSuffix}` : sideSuffix.trim());
    }
  }

  // Imperative API exposed to App / MainDrawingToolbar
  useImperativeHandle(ref, () => ({
    hasActiveDrawSegments: () => segmentsRef.current.length > 0,
    undoDrawSegment: () => setSegments((prev) => prev.slice(0, -1)),
    clearDrawSegments: () => setSegments([]),
    finishQuickDraw: () => finalizeDrawnPipe(false),
    finishDetailDraw: () => finalizeDrawnPipe(true),
    toggleGpsTracking: () => startGpsTrack(),
    stopGpsTracking: () => stopGpsTrack(),
    saveCurrentVertexEdit: () => {
      if (editingPipeRef.current && editCoordsRef.current.length >= 2) {
        onSaveEditedPipeGeom(editingPipeRef.current.id, editCoordsRef.current);
      }
    },
    nudgeEditedPipeOffset: (deltaMeters) => {
      setEditCoords((prev) => offsetPolylineMeters(prev, deltaMeters));
    },
    saveCurrentMoveAccessory: () => {
      if (movingAccessoryRef.current && moveLatLngRef.current) {
        onSaveMovedAccessoryPoint(
          movingAccessoryRef.current.id,
          moveLatLngRef.current[0],
          moveLatLngRef.current[1]
        );
      }
    },
    resetMeasure: () => setMeasurePoints([]),
  }));

  // Initialize Leaflet Map
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: defaultCenter || [-6.9147, 107.6098],
      zoom: defaultZoom || 15,
      maxZoom: 22,
      zoomControl: false,
      doubleClickZoom: false,
      boxZoom: false,
    });

    L.control.zoom({ position: 'bottomright' }).addTo(map);
    L.control.scale({ imperial: false, position: 'bottomleft' }).addTo(map);

    const base = BASEMAPS[basemapKey] || BASEMAPS.osm;
    activeBasemapRef.current = basemapKey;
    tileLayerRef.current = L.tileLayer(base.url, {
      attribution: base.attribution,
      subdomains: base.subdomains ?? 'abc',
      maxZoom: base.maxZoom ?? 22,
      maxNativeZoom: base.maxNativeZoom ?? base.maxZoom ?? 19,
    }).addTo(map);

    pipesLayerRef.current = L.layerGroup().addTo(map);
    accessoriesLayerRef.current = L.layerGroup().addTo(map);
    selectionLayerRef.current = L.layerGroup().addTo(map);
    interactionLayerRef.current = L.layerGroup().addTo(map);
    gpsLayerRef.current = L.layerGroup().addTo(map);

    map.on('click', async (e) => {
      if (suppressNextClickRef.current) return;
      const currentMode = modeRef.current;
      let { lat, lng } = e.latlng;
      let wasSnapped = false;

      // Split any pipe on click!
      if (currentMode === 'split_pipe') {
        const candidatePipes = splittingPipeRef.current
          ? [splittingPipeRef.current]
          : pipesRef.current;
        const proj = findNearestPipeProjection(lat, lng, candidatePipes, 45);
        if (!proj) return;
        const opt = splitInsertOptionRef.current;
        const cat =
          opt === 'Gate Valve' || opt === 'Air Valve' ? 'Valve' : opt ? 'Fitting' : '';
        onConfirmSplitPipe(proj.pipe, proj.lat, proj.lng, cat, opt);
        return;
      }

      if (
        snapEnabledRef.current &&
        ['draw_pipe', 'place_accessory', 'move_accessory'].includes(currentMode) &&
        !(currentMode === 'draw_pipe' && Math.abs(roadOffsetMetersRef.current) > 0.01)
      ) {
        const snapped = snapCoordinate(
          lat,
          lng,
          pipesRef.current,
          showAccessoriesRef.current ? accessoriesRef.current : [],
          20
        );
        lat = snapped.lat;
        lng = snapped.lng;
        wasSnapped = snapped.snapped;
      }

      const cleanLat = Number(lat.toFixed(7));
      const cleanLng = Number(lng.toFixed(7));

      if (currentMode === 'draw_pipe') {
        await addPipeDrawPoint(cleanLat, cleanLng, wasSnapped);
      } else if (currentMode === 'measure') {
        setMeasurePoints((prev) => [...prev, [cleanLat, cleanLng]]);
      } else if (currentMode === 'place_accessory') {
        if (quickSaveAccRef.current) {
          const preset = selectedAccPresetRef.current;
          const nearPipe = findNearestPipeProjection(cleanLat, cleanLng, pipesRef.current, 25);
          const inheritedDia = nearPipe?.pipe?.diameter_mm || 100;
          const inheritedZone =
            nearPipe?.pipe?.dma_zone || pipePresetRef.current.dma_zone || 'DMA-01 Pusat Kota';
          const diaInfo = PIPE_DIAMETERS.find((d) => d.mm === Number(inheritedDia));
          const sizeSpec = diaInfo
            ? `Ø ${inheritedDia} mm (${diaInfo.inch})`
            : `Ø ${inheritedDia} mm`;

          await onQuickCreateAccessory({
            category: preset.category,
            sub_type: preset.sub_type,
            diameter_mm: inheritedDia,
            size_spec: sizeSpec,
            dma_zone: inheritedZone,
            mounting_type:
              preset.category === 'Fasilitas Utama' ? 'Ekspos / Atas Tanah' : 'Box Chamber',
            valve_status: preset.category === 'Valve' ? 'Terbuka 100%' : '',
            condition: 'Baik',
            lat: nearPipe ? nearPipe.lat : cleanLat,
            lng: nearPipe ? nearPipe.lng : cleanLng,
            notes: nearPipe ? `Terpasang pada jalur ${nearPipe.pipe.code}` : '',
          });
        } else {
          onPickAccessoryPoint(cleanLat, cleanLng);
        }
      } else if (currentMode === 'move_accessory') {
        setMoveLatLng([cleanLat, cleanLng]);
      } else if (currentMode === 'view' || currentMode === 'box_select') {
        const orig = e.originalEvent;
        if (!(orig?.shiftKey || orig?.ctrlKey || orig?.metaKey)) {
          if (onClearSelectionRef.current) {
            onClearSelectionRef.current();
          } else {
            onSelectAsset(null);
          }
        }
      }
    });

    map.on('dblclick', (e) => {
      if (modeRef.current === 'draw_pipe') {
        L.DomEvent.stopPropagation(e);
        finalizeDrawnPipe(false);
      }
    });

    map.on('mousemove', (e) => {
      const currentMode = modeRef.current;
      if (
        !['draw_pipe', 'place_accessory', 'measure', 'move_accessory', 'split_pipe'].includes(
          currentMode
        )
      ) {
        return;
      }

      let { lat, lng } = e.latlng;

      if (currentMode === 'split_pipe') {
        const candidatePipes = splittingPipeRef.current
          ? [splittingPipeRef.current]
          : pipesRef.current;
        const proj = findNearestPipeProjection(lat, lng, candidatePipes, 45);
        setSplitHoverInfo(proj ? { pipe: proj.pipe, lat: proj.lat, lng: proj.lng } : null);
        return;
      }

      if (
        snapEnabledRef.current &&
        currentMode !== 'measure' &&
        !(currentMode === 'draw_pipe' && Math.abs(roadOffsetMetersRef.current) > 0.01)
      ) {
        const snapped = snapCoordinate(
          lat,
          lng,
          pipesRef.current,
          showAccessoriesRef.current ? accessoriesRef.current : [],
          20
        );
        setSnapInfo(snapped.snapped ? snapped : null);
        lat = snapped.lat;
        lng = snapped.lng;
      } else {
        setSnapInfo(null);
      }
      setCursorPoint([lat, lng]);
    });

    mapRef.current = map;

    setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('sijaring_basemap', basemapKey);
    } catch {
      // ignore storage errors
    }
    const map = mapRef.current;
    if (!map || activeBasemapRef.current === basemapKey) return;
    activeBasemapRef.current = basemapKey;

    const base = BASEMAPS[basemapKey] || BASEMAPS.osm;
    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }
    const nextLayer = L.tileLayer(base.url, {
      attribution: base.attribution,
      subdomains: base.subdomains ?? 'abc',
      maxZoom: base.maxZoom ?? 22,
      maxNativeZoom: base.maxNativeZoom ?? base.maxZoom ?? 19,
    }).addTo(map);
    nextLayer.bringToBack();
    tileLayerRef.current = nextLayer;
  }, [basemapKey]);

  useEffect(() => {
    const t = setTimeout(() => {
      mapRef.current?.invalidateSize();
    }, 80);
    return () => clearTimeout(t);
  }, [sidebarOpen, mode, uiHidden]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      mapRef.current?.invalidateSize();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Sync map panning & cursor style by mode
  useEffect(() => {
    const map = mapRef.current;
    const el = containerRef.current;
    if (map) {
      if (mode === 'box_select' || mode === 'move_selection') {
        map.dragging.disable();
      } else {
        map.dragging.enable();
      }
    }
    if (!el) return;
    if (
      ['draw_pipe', 'place_accessory', 'measure', 'move_accessory', 'split_pipe', 'box_select'].includes(
        mode
      )
    ) {
      el.style.cursor = 'crosshair';
    } else if (mode === 'move_selection') {
      el.style.cursor = 'move';
    } else if (['pick_edit_vertex', 'merge_pipe', 'pick_spec', 'eraser'].includes(mode)) {
      el.style.cursor = 'pointer';
    } else {
      el.style.cursor = '';
    }
  }, [mode]);

  // Design-App Marquee Box Drag, Group Drag-Move, & Space/Middle-Click Pan Engine
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    function onKeyDownSpace(ev) {
      const tag = document.activeElement?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (ev.code === 'Space') {
        spacePressedRef.current = true;
      }
    }
    function onKeyUpSpace(ev) {
      if (ev.code === 'Space') {
        spacePressedRef.current = false;
      }
    }

    function onMouseDown(e) {
      const map = mapRef.current;
      if (!map) return;
      if (e.target.closest('.leaflet-control, [data-map-ui="true"]')) return;

      const curMode = modeRef.current;
      const isMoveHandle = Boolean(e.target.closest('[data-selection-move-handle="true"]'));

      // 1. Middle-mouse or Space+LeftDrag => Pan map smoothly in any mode
      if (e.button === 1 || (e.button === 0 && spacePressedRef.current)) {
        e.preventDefault();
        e.stopPropagation();
        let lastX = e.clientX;
        let lastY = e.clientY;
        const onPanMove = (ev) => {
          const dx = ev.clientX - lastX;
          const dy = ev.clientY - lastY;
          lastX = ev.clientX;
          lastY = ev.clientY;
          map.panBy([-dx, -dy], { animate: false });
        };
        const onPanUp = () => {
          window.removeEventListener('mousemove', onPanMove);
          window.removeEventListener('mouseup', onPanUp);
        };
        window.addEventListener('mousemove', onPanMove);
        window.addEventListener('mouseup', onPanUp);
        return;
      }

      if (e.button !== 0) return;

      // 2. Group Drag-Move (via floating selection handle OR 'move_selection' mode)
      if (
        (isMoveHandle || curMode === 'move_selection') &&
        totalSelectedCountRef.current >= 1
      ) {
        e.preventDefault();
        e.stopPropagation();
        map.dragging.disable();

        const rect = container.getBoundingClientRect();
        const startX = e.clientX - rect.left;
        const startY = e.clientY - rect.top;
        const startLatLng = map.containerPointToLatLng([startX, startY]);
        let movedPx = 0;
        let lastDelta = [0, 0];

        const onGroupMove = (ev) => {
          const cx = ev.clientX - rect.left;
          const cy = ev.clientY - rect.top;
          movedPx = Math.max(movedPx, Math.hypot(cx - startX, cy - startY));
          if (movedPx < 3) return;
          const curLatLng = map.containerPointToLatLng([cx, cy]);
          lastDelta = [
            Number((curLatLng.lat - startLatLng.lat).toFixed(7)),
            Number((curLatLng.lng - startLatLng.lng).toFixed(7)),
          ];
          setGroupDragDelta(lastDelta);
        };

        const onGroupUp = () => {
          window.removeEventListener('mousemove', onGroupMove);
          window.removeEventListener('mouseup', onGroupUp);
          setGroupDragDelta(null);

          if (modeRef.current !== 'box_select' && modeRef.current !== 'move_selection') {
            map.dragging.enable();
          }

          if (movedPx >= 4) {
            suppressNextClickRef.current = true;
            setTimeout(() => {
              suppressNextClickRef.current = false;
            }, 120);

            const distM = haversineMeters(
              startLatLng.lat,
              startLatLng.lng,
              startLatLng.lat + lastDelta[0],
              startLatLng.lng + lastDelta[1]
            );
            if (distM >= 0.2) {
              onMoveSelectedAssetsRef.current?.(lastDelta[0], lastDelta[1]);
            }
          }
        };

        window.addEventListener('mousemove', onGroupMove);
        window.addEventListener('mouseup', onGroupUp);
        return;
      }

      // 3. Marquee Box Selection (in 'box_select' mode OR Shift+Drag in 'view' mode)
      const wantsMarquee = curMode === 'box_select' || (curMode === 'view' && e.shiftKey);
      if (!wantsMarquee) return;

      map.dragging.disable();
      const rect = container.getBoundingClientRect();
      const startX = e.clientX - rect.left;
      const startY = e.clientY - rect.top;
      const startLatLng = map.containerPointToLatLng([startX, startY]);
      let isDragging = false;
      let latestMatch = { pipes: [], accessories: [] };

      const onMarqueeMove = (ev) => {
        const curX = Math.max(0, Math.min(rect.width, ev.clientX - rect.left));
        const curY = Math.max(0, Math.min(rect.height, ev.clientY - rect.top));
        if (!isDragging && Math.hypot(curX - startX, curY - startY) < 5) {
          return;
        }
        isDragging = true;

        const curLatLng = map.containerPointToLatLng([curX, curY]);
        const encloseOnly = Boolean(ev.altKey);
        const additive =
          Boolean(ev.ctrlKey || ev.metaKey) ||
          (curMode === 'box_select' && Boolean(ev.shiftKey)) ||
          (curMode === 'view' && Boolean(ev.shiftKey) && totalSelectedCountRef.current > 0);

        latestMatch = findAssetsInMarqueeBox(
          pipesRef.current,
          accessoriesRef.current,
          [startLatLng.lat, startLatLng.lng],
          [curLatLng.lat, curLatLng.lng],
          {
            encloseOnly,
            includePipes: showPipesRef.current,
            includeAccessories: showAccessoriesRef.current,
          }
        );

        setMarqueeRect({
          left: Math.min(startX, curX),
          top: Math.min(startY, curY),
          width: Math.abs(curX - startX),
          height: Math.abs(curY - startY),
          pipeCount: latestMatch.pipes.length,
          accCount: latestMatch.accessories.length,
          encloseOnly,
          additive,
        });
        setMarqueePreview({
          pipeIds: latestMatch.pipes.map((p) => p.id),
          accIds: latestMatch.accessories.map((a) => a.id),
        });
      };

      const onMarqueeUp = (ev) => {
        window.removeEventListener('mousemove', onMarqueeMove);
        window.removeEventListener('mouseup', onMarqueeUp);

        setMarqueeRect(null);
        setMarqueePreview({ pipeIds: [], accIds: [] });

        if (modeRef.current !== 'box_select' && modeRef.current !== 'move_selection') {
          map.dragging.enable();
        }

        if (isDragging) {
          suppressNextClickRef.current = true;
          setTimeout(() => {
            suppressNextClickRef.current = false;
          }, 120);

          const additive =
            Boolean(ev.ctrlKey || ev.metaKey) ||
            (curMode === 'box_select' && Boolean(ev.shiftKey)) ||
            (curMode === 'view' && Boolean(ev.shiftKey) && totalSelectedCountRef.current > 0);

          onBoxSelectAssetsRef.current?.({
            pipes: latestMatch.pipes,
            accessories: latestMatch.accessories,
            additive,
          });
        }
      };

      window.addEventListener('mousemove', onMarqueeMove);
      window.addEventListener('mouseup', onMarqueeUp);
    }

    container.addEventListener('mousedown', onMouseDown, { capture: true });
    window.addEventListener('keydown', onKeyDownSpace);
    window.addEventListener('keyup', onKeyUpSpace);
    return () => {
      container.removeEventListener('mousedown', onMouseDown, { capture: true });
      window.removeEventListener('keydown', onKeyDownSpace);
      window.removeEventListener('keyup', onKeyUpSpace);
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !flyToTarget) return;

    if (flyToTarget.bounds && flyToTarget.bounds.length >= 2) {
      const bounds = L.latLngBounds(flyToTarget.bounds);
      map.flyToBounds(bounds, { padding: [60, 60], maxZoom: 18, duration: 0.65 });
    } else if (Number.isFinite(flyToTarget.lat) && Number.isFinite(flyToTarget.lng)) {
      map.flyTo([flyToTarget.lat, flyToTarget.lng], flyToTarget.zoom || 18, { duration: 0.65 });
    }
  }, [flyToTarget]);

  // Render Base Pipes Layer (Decoupled from selection/hover for high-speed multi-select)
  useEffect(() => {
    const group = pipesLayerRef.current;
    if (!group) return;
    group.clearLayers();

    if (!showPipes) return;

    for (const pipe of visiblePipes) {
      if (mode === 'edit_pipe_geom' && editingPipe?.id === pipe.id) continue;
      const coords = pipe.coordinates;
      if (!Array.isArray(coords) || coords.length < 2) continue;

      const isMergeFirst = mode === 'merge_pipe' && mergeFirstPipe?.id === pipe.id;
      const color = getPipeColor(pipe, colorMode);
      const diaMeta = getDiameterMeta(pipe.diameter_mm);
      const weight = getPipeWeight(pipe.diameter_mm, pipeStyle);
      const isDashed = pipe.condition === 'Rencana' || pipe.condition === 'Non-Aktif';

      if (isMergeFirst) {
        L.polyline(coords, {
          color: '#6366f1',
          weight: weight + Math.max(5, weight * 0.9),
          opacity: 0.65,
          lineCap: 'round',
          lineJoin: 'round',
          interactive: false,
        }).addTo(group);
      } else if (pipeStyle.casing !== false) {
        const isDarkBasemap = Boolean(BASEMAPS[basemapKey]?.isDark);
        const useDarkBorder =
          !isDarkBasemap && colorMode === 'diameter' && diaMeta.needsDarkCasing;
        const casingExtra = Math.max(1.0, weight * 0.45);
        L.polyline(coords, {
          color: useDarkBorder ? '#1e293b' : '#ffffff',
          weight: weight + casingExtra,
          opacity: useDarkBorder ? 0.65 : 0.82,
          lineCap: 'round',
          lineJoin: 'round',
          interactive: false,
        }).addTo(group);
      }

      const line = L.polyline(coords, {
        color,
        weight: isMergeFirst ? weight + 1.2 : weight,
        opacity: 0.95,
        dashArray: isDashed ? '8, 7' : undefined,
        lineCap: 'round',
        lineJoin: 'round',
      });

      if (showLabels) {
        line.bindTooltip(`${escapeHtml(pipe.code)} • ${escapeHtml(pipe.material)} Ø${pipe.diameter_mm}`, {
          permanent: true,
          direction: 'center',
          className: 'pipe-label-tooltip',
        });
      } else if (
        ['view', 'box_select', 'pick_edit_vertex', 'merge_pipe', 'pick_spec', 'eraser'].includes(
          mode
        )
      ) {
        const prefix =
          mode === 'eraser'
            ? '🗑️ Klik untuk Hapus: '
            : mode === 'pick_edit_vertex'
              ? '✏️ Klik untuk Edit Titik: '
              : mode === 'merge_pipe'
                ? '🔗 Klik untuk Gabung: '
                : mode === 'pick_spec'
                  ? '💧 Klik Salin Spek: '
                  : mode === 'box_select'
                    ? '🎯 Klik / Shift+Klik Pilih: '
                    : '';
        line.bindTooltip(
          `${prefix}<b>${escapeHtml(pipe.code)}</b> — ${escapeHtml(pipe.name)}<br/>${escapeHtml(getPipeNetworkType(pipe))} • ${escapeHtml(pipe.material)} Ø${pipe.diameter_mm} mm (${formatMeters(pipe.length_installed_m)})`,
          { sticky: true }
        );
      }

      line.on('click', (e) => {
        if (suppressNextClickRef.current) return;
        const curMode = modeRef.current;
        if (curMode === 'view' || curMode === 'box_select') {
          L.DomEvent.stopPropagation(e);
          const orig = e.originalEvent;
          const additive = Boolean(orig?.shiftKey || orig?.ctrlKey || orig?.metaKey);
          if (onToggleSelectAssetRef.current) {
            onToggleSelectAssetRef.current({ type: 'pipe', item: pipe }, additive);
          } else {
            onSelectAsset({ type: 'pipe', item: pipe });
          }
        } else if (curMode === 'pick_edit_vertex') {
          L.DomEvent.stopPropagation(e);
          onPickAssetForVertexEdit({ type: 'pipe', item: pipe });
        } else if (curMode === 'merge_pipe') {
          L.DomEvent.stopPropagation(e);
          onPickMergePipe(pipe);
        } else if (curMode === 'pick_spec') {
          L.DomEvent.stopPropagation(e);
          onCopyPipeSpec(pipe);
        } else if (curMode === 'eraser') {
          L.DomEvent.stopPropagation(e);
          onEraseAsset({ type: 'pipe', item: pipe });
        }
      });

      line.on('dblclick', (e) => {
        if (modeRef.current === 'view' || modeRef.current === 'box_select') {
          L.DomEvent.stopPropagation(e);
          onPickAssetForVertexEdit({ type: 'pipe', item: pipe });
        }
      });

      line.addTo(group);
    }
  }, [
    visiblePipes,
    showPipes,
    showLabels,
    colorMode,
    basemapKey,
    mode,
    editingPipe,
    mergeFirstPipe,
    pipeStyle,
  ]);

  // Render Base Accessories Layer (Static small symbol icons across zoom levels)
  useEffect(() => {
    const group = accessoriesLayerRef.current;
    if (!group) return;
    group.clearLayers();

    if (!showAccessories) return;

    for (const acc of accessories) {
      if (mode === 'move_accessory' && movingAccessory?.id === acc.id) continue;
      const metrics = getAccessoryMapIconMetrics(acc.category);
      const rotationDeg = computeAccessoryRotationDeg(acc, allPipes);
      const icon = L.divIcon({
        className: 'custom-div-icon',
        html: buildAccessoryMapIconHtml(acc, {
          isSelected: false,
          isEraserHover: mode === 'eraser',
          rotationDeg,
        }),
        iconSize: metrics.iconSize,
        iconAnchor: metrics.iconAnchor,
      });

      const marker = L.marker([acc.lat, acc.lng], { icon });
      if (['view', 'box_select', 'pick_edit_vertex', 'eraser'].includes(mode)) {
        const prefix =
          mode === 'eraser'
            ? '🗑️ Klik Hapus: '
            : mode === 'pick_edit_vertex'
              ? '✏️ Klik Geser: '
              : mode === 'box_select'
                ? '🎯 Klik / Shift+Klik Pilih: '
                : '';
        marker.bindTooltip(
          `${prefix}<b>${escapeHtml(acc.code)}</b> — ${escapeHtml(acc.sub_type)}<br/>${escapeHtml(acc.name)} ${acc.size_spec ? `(${escapeHtml(acc.size_spec)})` : ''}`,
          { direction: 'top', offset: [0, -9] }
        );
      }

      marker.on('click', (e) => {
        if (suppressNextClickRef.current) return;
        const curMode = modeRef.current;
        if (curMode === 'view' || curMode === 'box_select') {
          L.DomEvent.stopPropagation(e);
          const orig = e.originalEvent;
          const additive = Boolean(orig?.shiftKey || orig?.ctrlKey || orig?.metaKey);
          if (onToggleSelectAssetRef.current) {
            onToggleSelectAssetRef.current({ type: 'accessory', item: acc }, additive);
          } else {
            onSelectAsset({ type: 'accessory', item: acc });
          }
        } else if (curMode === 'pick_edit_vertex') {
          L.DomEvent.stopPropagation(e);
          onPickAssetForVertexEdit({ type: 'accessory', item: acc });
        } else if (curMode === 'eraser') {
          L.DomEvent.stopPropagation(e);
          onEraseAsset({ type: 'accessory', item: acc });
        }
      });

      marker.addTo(group);
    }
  }, [accessories, allPipes, showAccessories, mode, movingAccessory]);

  // Render Dedicated Multi-Selection Halos, Bounding Box, & Live Group Drag Preview
  useEffect(() => {
    const group = selectionLayerRef.current;
    if (!group) return;
    group.clearLayers();

    const dLat = groupDragDelta ? groupDragDelta[0] : 0;
    const dLng = groupDragDelta ? groupDragDelta[1] : 0;
    const isMovingGroup = Boolean(groupDragDelta);

    // 1. Highlight split hover pipe when in split_pipe mode
    if (mode === 'split_pipe' && splitHoverInfo?.pipe?.coordinates?.length >= 2) {
      const w = getPipeWeight(splitHoverInfo.pipe.diameter_mm, pipeStyle);
      L.polyline(splitHoverInfo.pipe.coordinates, {
        color: '#f59e0b',
        weight: w + Math.max(5, w * 0.9),
        opacity: 0.7,
        lineCap: 'round',
        lineJoin: 'round',
        interactive: false,
      }).addTo(group);
    }

    // 2. Highlight pipes in active selection or live marquee sweep
    if (showPipes) {
      for (const pipe of visiblePipes) {
        const inSelection = selectedPipeSet.has(pipe.id);
        const inMarquee = marqueePipeSet.has(pipe.id);
        if (!inSelection && !inMarquee) continue;
        if (mode === 'edit_pipe_geom' && editingPipe?.id === pipe.id) continue;

        const w = getPipeWeight(pipe.diameter_mm, pipeStyle);
        L.polyline(pipe.coordinates, {
          color: inMarquee && !inSelection ? '#22c55e' : '#0ea5e9',
          weight: w + Math.max(6, w * 0.95),
          opacity: isMovingGroup ? 0.28 : 0.68,
          lineCap: 'round',
          lineJoin: 'round',
          interactive: false,
        }).addTo(group);

        if (isMovingGroup && inSelection) {
          const shifted = pipe.coordinates.map(([y, x]) => [y + dLat, x + dLng]);
          L.polyline(shifted, {
            color: '#0284c7',
            weight: w + 1.5,
            dashArray: '7, 5',
            opacity: 0.95,
            lineCap: 'round',
            lineJoin: 'round',
            interactive: false,
          }).addTo(group);
        }
      }
    }

    // 3. Highlight accessories in active selection or live marquee sweep
    if (showAccessories) {
      for (const acc of accessories) {
        const inSelection = selectedAccSet.has(acc.id);
        const inMarquee = marqueeAccSet.has(acc.id);
        if (!inSelection && !inMarquee) continue;
        if (mode === 'move_accessory' && movingAccessory?.id === acc.id) continue;

        L.circleMarker([acc.lat, acc.lng], {
          radius: 11,
          color: inMarquee && !inSelection ? '#22c55e' : '#0ea5e9',
          weight: 2.2,
          fillColor: '#38bdf8',
          fillOpacity: isMovingGroup ? 0.08 : 0.2,
          interactive: false,
        }).addTo(group);

        if (isMovingGroup && inSelection) {
          const metrics = getAccessoryMapIconMetrics(acc.category);
          const rotationDeg = computeAccessoryRotationDeg(acc, allPipes);
          const ghostIcon = L.divIcon({
            className: 'custom-div-icon',
            html: buildAccessoryMapIconHtml(acc, {
              isSelected: true,
              rotationDeg,
              opacity: 0.9,
            }),
            iconSize: metrics.iconSize,
            iconAnchor: metrics.iconAnchor,
          });
          L.marker([acc.lat + dLat, acc.lng + dLng], {
            icon: ghostIcon,
            opacity: 0.9,
            interactive: false,
          }).addTo(group);
        }
      }
    }

    // 4. Design-App Dashed Selection Bounding Frame + Direct Drag Handle
    if (
      ['view', 'box_select', 'move_selection'].includes(mode) &&
      (totalSelectedCount >= 2 || (mode === 'move_selection' && totalSelectedCount >= 1))
    ) {
      const selBounds = computeSelectionBounds(
        selectedPipeObjects,
        selectedAccObjects,
        dLat,
        dLng
      );
      if (selBounds) {
        L.rectangle(
          [
            [selBounds.minLat, selBounds.minLng],
            [selBounds.maxLat, selBounds.maxLng],
          ],
          {
            color: isMovingGroup ? '#0284c7' : '#0ea5e9',
            weight: 1.75,
            dashArray: '6, 5',
            fillColor: '#38bdf8',
            fillOpacity: isMovingGroup ? 0.09 : 0.04,
            interactive: false,
          }
        ).addTo(group);

        // Corner handles like Figma / Illustrator
        const corners = [
          [selBounds.minLat, selBounds.minLng],
          [selBounds.minLat, selBounds.maxLng],
          [selBounds.maxLat, selBounds.minLng],
          [selBounds.maxLat, selBounds.maxLng],
        ];
        for (const c of corners) {
          L.circleMarker(c, {
            radius: 4,
            color: '#0284c7',
            weight: 2,
            fillColor: '#ffffff',
            fillOpacity: 1,
            interactive: false,
          }).addTo(group);
        }

        // Top-center Direct Drag Handle ("✥ Seret Geser")
        const handleLabel = isMovingGroup
          ? `✥ Geser: ${formatMeters(selBounds.moveDistanceMeters)}`
          : `✥ Seret Geser (${totalSelectedCount})`;
        const handleIcon = L.divIcon({
          className: 'custom-div-icon',
          html: `<div data-selection-move-handle="true" title="Seret langsung untuk menggeser seluruh objek terpilih secara bersamaan" style="
            display: inline-flex;
            align-items: center;
            gap: 4px;
            white-space: nowrap;
            transform: translate(-50%, -100%);
            margin-top: -6px;
            padding: 3px 9px;
            border-radius: 9999px;
            background: ${isMovingGroup ? '#0369a1' : '#0f172a'};
            color: #ffffff;
            border: 1.5px solid #38bdf8;
            box-shadow: 0 4px 12px rgba(15,23,42,0.35);
            font-size: 10.5px;
            font-weight: 800;
            cursor: move;
            pointer-events: auto;
          ">${handleLabel}</div>`,
          iconSize: [0, 0],
          iconAnchor: [0, 0],
        });
        L.marker([selBounds.maxLat, selBounds.centerLng], {
          icon: handleIcon,
          zIndexOffset: 1200,
        }).addTo(group);
      }
    }
  }, [
    visiblePipes,
    accessories,
    showPipes,
    showAccessories,
    selectedPipeSet,
    selectedAccSet,
    selectedPipeObjects,
    selectedAccObjects,
    totalSelectedCount,
    marqueePipeSet,
    marqueeAccSet,
    groupDragDelta,
    splitHoverInfo,
    mode,
    editingPipe,
    movingAccessory,
    allPipes,
    pipeStyle,
  ]);

  // Render Interactive Layer
  useEffect(() => {
    const group = interactionLayerRef.current;
    if (!group) return;
    group.clearLayers();

    if (snapInfo && ['draw_pipe', 'place_accessory', 'move_accessory'].includes(mode)) {
      L.circleMarker([snapInfo.lat, snapInfo.lng], {
        radius: 9,
        color: '#f59e0b',
        weight: 3,
        fillColor: '#fef3c7',
        fillOpacity: 0.75,
        interactive: false,
      })
        .bindTooltip(`Tempel: ${snapInfo.label}`, {
          permanent: true,
          direction: 'top',
          offset: [0, -10],
          className: 'pipe-label-tooltip',
        })
        .addTo(group);
    }

    if (mode === 'split_pipe' && splitHoverInfo) {
      L.circleMarker([splitHoverInfo.lat, splitHoverInfo.lng], {
        radius: 9,
        color: '#dc2626',
        weight: 3,
        fillColor: '#fef08a',
        fillOpacity: 0.95,
        interactive: false,
      })
        .bindTooltip(`✂️ Potong ${splitHoverInfo.pipe.code} di sini`, {
          permanent: true,
          direction: 'top',
          offset: [0, -12],
          className: 'draw-measure-tooltip',
        })
        .addTo(group);
    }

    if (mode === 'draw_pipe') {
      const diaInfo = getDiameterMeta(pipePreset.diameter_mm);
      const presetStrokeColor = diaInfo.color;
      const casingColor = diaInfo.needsDarkCasing ? '#1e293b' : '#ffffff';
      const drawWeight = getPipeWeight(pipePreset.diameter_mm, pipeStyle);
      const hasOffset = Math.abs(roadOffsetMeters) > 0.01;
      const offsetTag =
        roadOffsetMeters < -0.01
          ? `[Kiri ${Math.abs(roadOffsetMeters)}m] `
          : roadOffsetMeters > 0.01
            ? `[Kanan ${Math.abs(roadOffsetMeters)}m] `
            : '';

      // Show dashed centerline guide when road offset is active
      if (hasOffset && rawDrawPoints.length >= 2) {
        L.polyline(rawDrawPoints, {
          color: '#475569',
          weight: 2,
          dashArray: '4, 6',
          opacity: 0.65,
          interactive: false,
        }).addTo(group);
      }

      if (drawPoints.length >= 2) {
        if (pipeStyle.casing !== false) {
          L.polyline(drawPoints, {
            color: casingColor,
            weight: drawWeight + Math.max(1.2, drawWeight * 0.45),
            opacity: 0.75,
            interactive: false,
          }).addTo(group);
        }
        L.polyline(drawPoints, {
          color: presetStrokeColor,
          weight: drawWeight,
          opacity: 0.98,
          interactive: false,
        }).addTo(group);
      }

      if (drawPoints.length >= 1) {
        L.circleMarker(drawPoints[0], {
          radius: 6.5,
          color: '#1e293b',
          weight: 2,
          fillColor: '#16a34a',
          fillOpacity: 1,
          interactive: false,
        }).addTo(group);

        if (drawPoints.length >= 2) {
          L.circleMarker(drawPoints[drawPoints.length - 1], {
            radius: 5.5,
            color: '#1e293b',
            weight: 2,
            fillColor: presetStrokeColor,
            fillOpacity: 1,
            interactive: false,
          }).addTo(group);
        }
      }

      if (rawDrawPoints.length >= 1 && cursorPoint) {
        const lastRawPt = rawDrawPoints[rawDrawPoints.length - 1];
        const previewRawSeg = [lastRawPt, cursorPoint];
        const previewOffsetSeg = hasOffset
          ? offsetPolylineMeters(previewRawSeg, roadOffsetMeters)
          : previewRawSeg;
        const previewStart =
          drawPoints.length >= 2
            ? drawPoints[drawPoints.length - 1]
            : previewOffsetSeg[0];
        const previewEnd = previewOffsetSeg[previewOffsetSeg.length - 1];

        const segM = haversineMeters(
          previewStart[0],
          previewStart[1],
          previewEnd[0],
          previewEnd[1]
        );
        const totalEst = drawnLengthMeters + segM;

        if (hasOffset) {
          L.polyline([lastRawPt, cursorPoint], {
            color: '#64748b',
            weight: 1.75,
            dashArray: '3, 5',
            opacity: 0.55,
            interactive: false,
          }).addTo(group);
        }

        L.polyline([previewStart, previewEnd], {
          color: presetStrokeColor,
          weight: Math.max(1.4, drawWeight * 0.85),
          dashArray: '6, 6',
          opacity: 0.95,
          interactive: false,
        }).addTo(group);

        L.circleMarker(previewEnd, {
          radius: 4.5,
          color: '#1e293b',
          fillColor: presetStrokeColor,
          fillOpacity: 1,
          interactive: false,
        })
          .bindTooltip(
            `${drawMethod === 'road' ? '🛣️ ' : ''}${offsetTag}${formatMeters(totalEst)} (Klik 2x / Enter = Simpan)`,
            {
              permanent: true,
              direction: 'right',
              offset: [12, 0],
              className: 'draw-measure-tooltip',
            }
          )
          .addTo(group);
      }
    }

    if (mode === 'measure') {
      if (measurePoints.length >= 2) {
        L.polyline(measurePoints, {
          color: '#7c3aed',
          weight: 4.5,
          opacity: 0.95,
          interactive: false,
        }).addTo(group);
      }
      measurePoints.forEach((pt, idx) => {
        L.circleMarker(pt, {
          radius: 5,
          color: '#fff',
          weight: 2,
          fillColor: idx === 0 ? '#16a34a' : '#7c3aed',
          fillOpacity: 1,
          interactive: false,
        }).addTo(group);
      });
      if (measurePoints.length >= 1 && cursorPoint) {
        const previewPts = [...measurePoints, cursorPoint];
        L.polyline([measurePoints[measurePoints.length - 1], cursorPoint], {
          color: '#7c3aed',
          weight: 3,
          dashArray: '6, 6',
          interactive: false,
        }).addTo(group);
        L.circleMarker(cursorPoint, { radius: 4, color: '#7c3aed', interactive: false })
          .bindTooltip(`Jarak: ${formatMeters(polylineLengthMeters(previewPts))}`, {
            permanent: true,
            direction: 'right',
            offset: [12, 0],
            className: 'draw-measure-tooltip',
          })
          .addTo(group);
      }
    }

    if (mode === 'edit_pipe_geom' && editCoords.length >= 2) {
      L.polyline(editCoords, {
        color: '#0284c7',
        weight: 6,
        opacity: 0.9,
        dashArray: '8, 5',
        interactive: false,
      }).addTo(group);

      editCoords.forEach((pt, idx) => {
        const vIcon = L.divIcon({
          className: 'custom-div-icon',
          html: `<div title="Geser titik (Klik kanan untuk hapus)" style="width:14px;height:14px;border-radius:9999px;background:#ffffff;border:3px solid #0284c7;box-shadow:0 2px 5px rgba(0,0,0,0.3);cursor:grab;"></div>`,
          iconSize: [14, 14],
          iconAnchor: [7, 7],
        });
        const vMarker = L.marker(pt, { icon: vIcon, draggable: true });
        vMarker.on('drag', (ev) => {
          const { lat, lng } = ev.target.getLatLng();
          setEditCoords((prev) =>
            prev.map((c, i) => (i === idx ? [Number(lat.toFixed(7)), Number(lng.toFixed(7))] : c))
          );
        });
        vMarker.on('contextmenu', () => {
          setEditCoords((prev) => (prev.length > 2 ? prev.filter((_, i) => i !== idx) : prev));
        });
        vMarker.addTo(group);

        if (idx < editCoords.length - 1) {
          const nextPt = editCoords[idx + 1];
          const midLat = (pt[0] + nextPt[0]) / 2;
          const midLng = (pt[1] + nextPt[1]) / 2;
          const midIcon = L.divIcon({
            className: 'custom-div-icon',
            html: `<div title="Klik untuk tambah titik belokan" style="width:12px;height:12px;border-radius:9999px;background:#38bdf8;border:2px solid #ffffff;opacity:0.85;cursor:pointer;"></div>`,
            iconSize: [12, 12],
            iconAnchor: [6, 6],
          });
          const midMarker = L.marker([midLat, midLng], { icon: midIcon });
          midMarker.on('click', (ev) => {
            L.DomEvent.stopPropagation(ev);
            setEditCoords((prev) => {
              const copy = [...prev];
              copy.splice(idx + 1, 0, [Number(midLat.toFixed(7)), Number(midLng.toFixed(7))]);
              return copy;
            });
          });
          midMarker.addTo(group);
        }
      });
    }

    if (mode === 'place_accessory' && cursorPoint && selectedAccPreset) {
      const previewAcc = {
        category: selectedAccPreset.category,
        sub_type: selectedAccPreset.sub_type,
        condition: 'Baik',
        lat: cursorPoint[0],
        lng: cursorPoint[1],
      };
      const metrics = getAccessoryMapIconMetrics(previewAcc.category);
      const rotationDeg = computeAccessoryRotationDeg(previewAcc, visiblePipes);
      const previewIcon = L.divIcon({
        className: 'custom-div-icon',
        html: buildAccessoryMapIconHtml(previewAcc, {
          isSelected: true,
          rotationDeg,
          opacity: 0.85,
        }),
        iconSize: metrics.iconSize,
        iconAnchor: metrics.iconAnchor,
      });
      L.marker(cursorPoint, { icon: previewIcon, interactive: false }).addTo(group);
    }

    if (mode === 'move_accessory' && movingAccessory && moveLatLng) {
      const movedAcc = {
        ...movingAccessory,
        lat: moveLatLng[0],
        lng: moveLatLng[1],
      };
      const metrics = getAccessoryMapIconMetrics(movedAcc.category);
      const rotationDeg = computeAccessoryRotationDeg(movedAcc, allPipes);
      const icon = L.divIcon({
        className: 'custom-div-icon',
        html: buildAccessoryMapIconHtml(movedAcc, { isSelected: true, rotationDeg }),
        iconSize: metrics.iconSize,
        iconAnchor: metrics.iconAnchor,
      });
      const marker = L.marker(moveLatLng, { icon, draggable: true });
      marker.bindTooltip('Geser ikon atau klik lokasi baru, lalu klik Simpan Posisi', {
        permanent: true,
        direction: 'top',
        offset: [0, -11],
        className: 'draw-measure-tooltip',
      });
      marker.on('dragend', (ev) => {
        const { lat, lng } = ev.target.getLatLng();
        setMoveLatLng([Number(lat.toFixed(7)), Number(lng.toFixed(7))]);
      });
      marker.addTo(group);
    }
  }, [
    mode,
    rawDrawPoints,
    drawPoints,
    drawnLengthMeters,
    segments,
    measurePoints,
    cursorPoint,
    snapInfo,
    splitHoverInfo,
    editCoords,
    movingAccessory,
    moveLatLng,
    selectedAccPreset,
    visiblePipes,
    allPipes,
    pipePreset.material,
    pipePreset.diameter_mm,
    drawMethod,
    roadOffsetMeters,
    pipeStyle,
  ]);

  function handleFitAll() {
    const map = mapRef.current;
    if (!map) return;
    const allLatLngs = [];
    for (const p of visiblePipes) {
      if (Array.isArray(p.coordinates)) allLatLngs.push(...p.coordinates);
    }
    if (showAccessories) {
      for (const a of accessories) {
        allLatLngs.push([a.lat, a.lng]);
      }
    }
    if (allLatLngs.length >= 2) {
      map.flyToBounds(L.latLngBounds(allLatLngs), { padding: [50, 50], maxZoom: 17, duration: 0.6 });
    } else if (allLatLngs.length === 1) {
      map.flyTo(allLatLngs[0], 17, { duration: 0.6 });
    }
  }

  function handleToggleNetworkLayer(ntValue, checked) {
    if (!setHiddenNetworkTypes) return;
    if (checked) {
      if (!showPipes) {
        setShowPipes(true);
        setHiddenNetworkTypes(
          networkTypeLayers.map((l) => l.value).filter((v) => v !== ntValue)
        );
      } else {
        setHiddenNetworkTypes((prev) => prev.filter((item) => item !== ntValue));
      }
    } else {
      setHiddenNetworkTypes((prev) => (prev.includes(ntValue) ? prev : [...prev, ntValue]));
    }
  }

  function handleOnlyPrimaryNetwork() {
    setShowPipes(true);
    setHiddenNetworkTypes?.(
      networkTypeLayers
        .map((l) => l.value)
        .filter((v) => v !== 'Distribusi Utama (Primer)')
    );
  }

  function handleShowAllNetworkLayers() {
    setShowPipes(true);
    setHiddenNetworkTypes?.([]);
  }

  function handleLocateUser() {
    if (!navigator.geolocation) {
      setGpsStatus('Browser tidak mendukung GPS');
      return;
    }
    setGpsStatus('Mencari GPS...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(7));
        const lng = Number(pos.coords.longitude.toFixed(7));
        const acc = Math.round(pos.coords.accuracy || 0);
        setGpsStatus(`±${acc}m`);
        setTimeout(() => setGpsStatus(''), 4000);

        if (gpsLayerRef.current) {
          gpsLayerRef.current.clearLayers();
          L.circle([lat, lng], {
            radius: Math.max(acc, 8),
            color: '#0284c7',
            weight: 1,
            fillColor: '#38bdf8',
            fillOpacity: 0.18,
          }).addTo(gpsLayerRef.current);
          L.circleMarker([lat, lng], {
            radius: 7,
            color: '#ffffff',
            weight: 2.5,
            fillColor: '#0284c7',
            fillOpacity: 1,
          })
            .bindTooltip(`Lokasi GPS Anda (±${acc} m)`)
            .addTo(gpsLayerRef.current);
        }

        mapRef.current?.flyTo([lat, lng], 18, { duration: 0.6 });
      },
      () => {
        setGpsStatus('Gagal GPS');
        setTimeout(() => setGpsStatus(''), 3500);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  async function handleSearchLocation(e) {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;

    const coordMatch = q.match(/^(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)$/);
    if (coordMatch) {
      const lat = parseFloat(coordMatch[1]);
      const lng = parseFloat(coordMatch[2]);
      if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && mapRef.current) {
        mapRef.current.flyTo([lat, lng], 18, { duration: 0.6 });
        setSearchResults([]);
        return;
      }
    }

    setSearching(true);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=5&countrycodes=id&q=${encodeURIComponent(q)}`
      );
      const data = await res.json();
      setSearchResults(Array.isArray(data) ? data : []);
    } catch {
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  }

  return (
    <div className="relative h-full w-full select-none overflow-hidden bg-slate-200">
      <div ref={containerRef} className="h-full w-full" />

      {/* Design-App Marquee Selection Rectangle Overlay */}
      {marqueeRect && (
        <div
          className="pointer-events-none absolute z-[470]"
          style={{
            left: `${marqueeRect.left}px`,
            top: `${marqueeRect.top}px`,
            width: `${marqueeRect.width}px`,
            height: `${marqueeRect.height}px`,
            border: marqueeRect.encloseOnly ? '1.75px dashed #10b981' : '1.75px solid #0284c7',
            backgroundColor: marqueeRect.encloseOnly
              ? 'rgba(16, 185, 129, 0.13)'
              : 'rgba(14, 165, 233, 0.16)',
            borderRadius: '4px',
            boxShadow: '0 0 0 1px rgba(255,255,255,0.5) inset',
          }}
        >
          <div className="absolute -top-7 left-0 flex items-center gap-1.5 whitespace-nowrap rounded-full bg-slate-900/95 px-2.5 py-0.5 text-[10.5px] font-bold text-white shadow-lg">
            <span className="inline-block h-2 w-2 rounded-full bg-sky-400" />
            <span>
              {marqueeRect.additive ? '+ Tambah: ' : ''}
              {marqueeRect.pipeCount + marqueeRect.accCount} objek ({marqueeRect.pipeCount} Pipa,{' '}
              {marqueeRect.accCount} Aks)
            </span>
          </div>
        </div>
      )}

      {/* Compact Top-Left Map Navigation & Layer Controls */}
      {!uiHidden && (
        <div
          data-map-ui="true"
          className="pointer-events-none absolute top-3 left-3 z-[480] flex max-w-[calc(100%-1.5rem)] flex-wrap items-start gap-1.5"
        >
          {/* Mobile Search Toggle Button (collapsed by default on small phones) */}
          {!mobileSearchOpen && (
            <button
              type="button"
              onClick={() => setMobileSearchOpen(true)}
              title="Cari jalan, kota, atau koordinat"
              className="pointer-events-auto flex items-center justify-center rounded-xl border border-slate-200 bg-white/95 p-2 text-slate-700 shadow-md backdrop-blur hover:bg-sky-50 hover:text-sky-700 sm:hidden"
            >
              <Search className="h-3.5 w-3.5 text-slate-600" />
            </button>
          )}

          <div
            className={`pointer-events-auto relative w-56 sm:block sm:w-64 ${
              mobileSearchOpen ? 'block' : 'hidden'
            }`}
          >
            <form
              onSubmit={handleSearchLocation}
              className="flex items-center rounded-xl border border-slate-200/90 bg-white/95 px-2.5 py-1.5 shadow-md backdrop-blur"
            >
              <Search className="mr-1.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (!e.target.value) setSearchResults([]);
                }}
                placeholder="Cari jalan, kota, atau lat,lng..."
                className="w-full bg-transparent text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none"
              />
              {(searchQuery || mobileSearchOpen) && (
                <button
                  type="button"
                  onClick={() => {
                    if (searchQuery) {
                      setSearchQuery('');
                      setSearchResults([]);
                    } else {
                      setMobileSearchOpen(false);
                    }
                  }}
                  className="ml-1 text-slate-400 hover:text-slate-600"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </form>

            {searchResults.length > 0 && (
              <div className="mt-1 max-h-56 overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-xl">
                {searchResults.map((item) => (
                  <button
                    key={item.place_id}
                    type="button"
                    onClick={() => {
                      mapRef.current?.flyTo([parseFloat(item.lat), parseFloat(item.lon)], 17, {
                        duration: 0.6,
                      });
                      setSearchResults([]);
                      setMobileSearchOpen(false);
                    }}
                    className="block w-full border-b border-slate-100 px-3 py-2 text-left text-xs text-slate-700 last:border-none hover:bg-sky-50"
                  >
                    <div className="line-clamp-2 font-medium">{item.display_name}</div>
                  </button>
                ))}
              </div>
            )}
            {searching && (
              <div className="mt-1 rounded-lg bg-white px-3 py-1.5 text-xs text-slate-500 shadow">
                Mencari lokasi...
              </div>
            )}
          </div>

          <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleLocateUser}
              title="Lokasi GPS Saya"
              className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white/95 px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-md backdrop-blur hover:bg-sky-50 hover:text-sky-700"
            >
              <LocateFixed className="h-3.5 w-3.5 text-sky-600" />
              <span className="hidden sm:inline">{gpsStatus || 'GPS'}</span>
            </button>

            <button
              type="button"
              onClick={handleFitAll}
              title="Tampilkan Seluruh Jaringan"
              className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white/95 px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-md backdrop-blur hover:bg-sky-50 hover:text-sky-700"
            >
              <Maximize2 className="h-3.5 w-3.5 text-slate-600" />
              <span className="hidden md:inline">Semua Aset</span>
            </button>

            <button
              type="button"
              onClick={() => setShowLabels((v) => !v)}
              title="Tampilkan label kode & diameter pipa"
              className={`flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold shadow-md backdrop-blur transition ${
                showLabels
                  ? 'border-sky-300 bg-sky-50/95 text-sky-800'
                  : 'border-slate-200 bg-white/95 text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Tag className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Label</span>
            </button>

            {setPipeStyle && (
              <div
                className="hidden items-center rounded-xl border border-slate-200 bg-white/95 px-1 py-0.5 text-xs font-semibold text-slate-700 shadow-md backdrop-blur sm:flex"
                title="Atur cepat ketebalan garis jaringan pipa"
              >
              <button
                type="button"
                onClick={() =>
                  setPipeStyle((s) => ({
                    ...s,
                    scale: Math.max(0.25, Math.round((s.scale - 0.15) * 100) / 100),
                  }))
                }
                title="Perkecil ketebalan garis pipa"
                className="rounded-lg p-1 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setPipeStyle((s) => ({ ...s, scale: 1 }))}
                title="Klik untuk reset ketebalan garis ke ukuran normal (1.0x)"
                className="px-1.5 py-0.5 text-[11px] font-bold text-sky-700 hover:underline"
              >
                <span className="hidden sm:inline">Garis </span>
                {Number(pipeStyle.scale).toFixed(2).replace(/\.00$/, '.0').replace(/(\.\d)0$/, '$1')}x
              </button>
              <button
                type="button"
                onClick={() =>
                  setPipeStyle((s) => ({
                    ...s,
                    scale: Math.min(2.5, Math.round((s.scale + 0.15) * 100) / 100),
                  }))
                }
                title="Perbesar ketebalan garis pipa"
                className="rounded-lg p-1 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <div className="relative">
            <button
              type="button"
              onClick={() => setLayerMenuOpen((v) => !v)}
              className={`flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold shadow-md backdrop-blur transition ${
                hiddenNetworkTypes.length > 0 || !showPipes || !showAccessories
                  ? 'border-sky-300 bg-sky-50/95 text-sky-800'
                  : 'border-slate-200 bg-white/95 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Layers className="h-3.5 w-3.5 text-sky-600" />
              <span>Peta & Layer</span>
              {showPipes && hiddenNetworkTypes.length > 0 && (
                <span
                  title="Sebagian layer fungsi jaringan sedang disembunyikan"
                  className="ml-0.5 rounded-full bg-sky-600 px-1.5 py-0.2 text-[10px] font-extrabold text-white"
                >
                  {Math.max(0, networkTypeLayers.length - hiddenNetworkTypes.length)}/
                  {networkTypeLayers.length}
                </span>
              )}
            </button>

            {layerMenuOpen && (
              <div className="fixed right-3 left-3 mt-1.5 max-h-[70vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xl sm:absolute sm:right-auto sm:left-0 sm:max-h-[calc(100vh-5.5rem)] sm:w-80">
                {/* Layer Fungsi Jaringan Pipa (Checklist) */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                      Layer Fungsi Jaringan
                    </span>
                    {setHiddenNetworkTypes && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={handleOnlyPrimaryNetwork}
                          title="Sembunyikan jaringan lain & tampilkan hanya Distribusi Utama (Primer)"
                          className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold transition ${
                            showPipes &&
                            !hiddenNetworkSet.has('Distribusi Utama (Primer)') &&
                            hiddenNetworkTypes.length === networkTypeLayers.length - 1
                              ? 'border-sky-600 bg-sky-600 text-white'
                              : 'border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-100'
                          }`}
                        >
                          Hanya Utama
                        </button>
                        <button
                          type="button"
                          onClick={handleShowAllNetworkLayers}
                          title="Tampilkan kembali seluruh layer fungsi jaringan pipa"
                          className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold transition ${
                            showPipes && hiddenNetworkTypes.length === 0
                              ? 'border-slate-700 bg-slate-800 text-white'
                              : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          Semua
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="space-y-1 rounded-xl border border-slate-100 bg-slate-50/70 p-2">
                    {networkTypeLayers.map((layer) => {
                      const isChecked = showPipes && !hiddenNetworkSet.has(layer.value);
                      return (
                        <label
                          key={layer.value}
                          className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1 text-xs transition hover:bg-white ${
                            isChecked ? 'font-medium text-slate-800' : 'text-slate-400'
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={(e) =>
                                handleToggleNetworkLayer(layer.value, e.target.checked)
                              }
                              className="h-3.5 w-3.5 shrink-0 rounded accent-sky-600"
                            />
                            <span
                              className="inline-block h-2 w-2.5 shrink-0 rounded-full"
                              style={{
                                backgroundColor: layer.color,
                                opacity: isChecked ? 1 : 0.4,
                              }}
                            />
                            <span className="truncate">{layer.value}</span>
                          </span>
                          <span
                            className={`shrink-0 rounded-full px-1.5 py-0.2 font-mono text-[10px] font-bold ${
                              layer.count > 0
                                ? isChecked
                                  ? 'bg-sky-100 text-sky-800'
                                  : 'bg-slate-200/80 text-slate-500'
                                : 'bg-slate-100 text-slate-400'
                            }`}
                          >
                            {layer.count}
                          </span>
                        </label>
                      );
                    })}

                    {showPipes && pipes.length > 0 && visiblePipes.length === 0 && (
                      <div className="mt-1 rounded-lg border border-amber-200 bg-amber-50 px-2 py-1.5 text-[10.5px] leading-snug font-medium text-amber-800">
                        Belum ada ruas pipa pada layer yang dicentang. Ubah atribut{' '}
                        <b>Fungsi Jaringan</b> pipa melalui tombol <b>Edit Data</b> jika diperlukan.
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5 pt-0.5">
                    <label className="flex cursor-pointer items-center justify-between text-xs font-medium text-slate-700">
                      <span>Tampilkan Seluruh Layer Pipa</span>
                      <input
                        type="checkbox"
                        checked={showPipes}
                        onChange={(e) => {
                          const next = e.target.checked;
                          setShowPipes(next);
                          if (next && hiddenNetworkTypes.length >= networkTypeLayers.length) {
                            setHiddenNetworkTypes?.([]);
                          }
                        }}
                        className="h-4 w-4 rounded accent-sky-600"
                      />
                    </label>
                    <label className="flex cursor-pointer items-center justify-between text-xs font-medium text-slate-700">
                      <span>Tampilkan Layer Aksesoris</span>
                      <input
                        type="checkbox"
                        checked={showAccessories}
                        onChange={(e) => setShowAccessories(e.target.checked)}
                        className="h-4 w-4 rounded accent-sky-600"
                      />
                    </label>
                  </div>
                </div>

                <div className="mt-3 mb-2 border-t border-slate-100 pt-2.5 text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                  Pewarnaan Garis Pipa
                </div>
                <select
                  value={colorMode}
                  onChange={(e) => setColorMode(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 focus:border-sky-500 focus:outline-none"
                >
                  <option value="diameter">Standar Warna Diameter Pipa</option>
                  <option value="material">Berdasarkan Material Pipa</option>
                  <option value="network_type">Berdasarkan Fungsi Jaringan</option>
                  <option value="condition">Berdasarkan Kondisi Pipa</option>
                </select>

                {setPipeStyle && (
                  <div className="mt-3 border-t border-slate-100 pt-2.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                        Ketebalan Garis Pipa
                      </span>
                      <span className="rounded bg-sky-50 px-1.5 py-0.5 font-mono text-[11px] font-bold text-sky-700">
                        {Number(pipeStyle.scale)
                          .toFixed(2)
                          .replace(/\.00$/, '.0')
                          .replace(/(\.\d)0$/, '$1')}
                        x
                      </span>
                    </div>

                    <input
                      type="range"
                      min="0.25"
                      max="2.5"
                      step="0.05"
                      value={pipeStyle.scale}
                      onChange={(e) =>
                        setPipeStyle((s) => ({ ...s, scale: Number(e.target.value) }))
                      }
                      className="h-1.5 w-full cursor-pointer accent-sky-600"
                    />

                    <div className="grid grid-cols-4 gap-1">
                      {[
                        { label: 'Tipis', val: 0.45 },
                        { label: 'Sedang', val: 0.75 },
                        { label: 'Normal', val: 1.0 },
                        { label: 'Tebal', val: 1.5 },
                      ].map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => setPipeStyle((s) => ({ ...s, scale: preset.val }))}
                          className={`rounded-md border py-1 text-[10px] font-bold transition ${
                            Math.abs(pipeStyle.scale - preset.val) < 0.04
                              ? 'border-sky-600 bg-sky-600 text-white'
                              : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>

                    <label className="flex cursor-pointer items-center justify-between text-xs font-medium text-slate-700 pt-0.5">
                      <span>Proporsional Sesuai Ø Pipa</span>
                      <input
                        type="checkbox"
                        checked={!pipeStyle.uniform}
                        onChange={(e) =>
                          setPipeStyle((s) => ({ ...s, uniform: !e.target.checked }))
                        }
                        className="h-4 w-4 rounded accent-sky-600"
                      />
                    </label>

                    <label className="flex cursor-pointer items-center justify-between text-xs font-medium text-slate-700">
                      <span>Garis Tepi Kontras (Outline)</span>
                      <input
                        type="checkbox"
                        checked={pipeStyle.casing !== false}
                        onChange={(e) =>
                          setPipeStyle((s) => ({ ...s, casing: e.target.checked }))
                        }
                        className="h-4 w-4 rounded accent-sky-600"
                      />
                    </label>
                  </div>
                )}

                <div className="mt-3 mb-2 border-t border-slate-100 pt-2.5 text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                  Peta Dasar (Basemap)
                </div>
                <div className="grid grid-cols-1 gap-1.5">
                  {Object.entries(BASEMAPS).map(([key, bm]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setBasemapKey(key)}
                      className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs font-medium transition ${
                        basemapKey === key
                          ? 'bg-sky-600 text-white'
                          : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <span>{bm.name}</span>
                      {basemapKey === key && <Check className="h-3.5 w-3.5" />}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
      )}

      {/* Bottom-Left Collapsible Legend */}
      {!uiHidden && (
      <div
        data-map-ui="true"
        className="pointer-events-auto absolute bottom-8 left-3 z-[450] max-w-[235px] rounded-xl border border-slate-200/90 bg-white/95 shadow-lg backdrop-blur"
      >
        <button
          type="button"
          onClick={() => setLegendOpen((v) => !v)}
          className="flex w-full items-center justify-between px-3 py-2 text-xs font-bold text-slate-700"
        >
          <span>Legenda Peta</span>
          {legendOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
        </button>

        {legendOpen && (
          <div className="max-h-56 space-y-2.5 overflow-y-auto border-t border-slate-100 px-3 py-2 text-[11px]">
            <div>
              <div className="mb-1 font-semibold text-slate-500">
                Jaringan Pipa (
                {colorMode === 'material'
                  ? 'Material'
                  : colorMode === 'diameter'
                    ? 'Diameter'
                    : colorMode === 'network_type'
                      ? 'Fungsi'
                      : 'Kondisi'}
                )
              </div>
              <div className="space-y-1">
                {colorMode === 'material' &&
                  PIPE_MATERIALS.map((m) => (
                    <div key={m.value} className="flex items-center gap-2 text-slate-700">
                      <span
                        className="inline-block h-1.5 w-5 rounded-full"
                        style={{ backgroundColor: m.color }}
                      />
                      <span>{m.value}</span>
                    </div>
                  ))}
                {colorMode === 'diameter' &&
                  PIPE_DIAMETERS.map((item) => (
                    <div key={item.mm} className="flex items-center gap-2 text-slate-700">
                      <span
                        className="inline-block rounded-full border border-slate-800/20"
                        style={{
                          backgroundColor: item.color,
                          width: '20px',
                          height: `${Math.min(12, Math.max(2, Math.round(getPipeWeight(item.mm, pipeStyle) * 0.85)))}px`,
                        }}
                      />
                      <span>
                        <b>Ø {item.mm} mm</b> — {item.colorName}
                      </span>
                    </div>
                  ))}
                {colorMode === 'network_type' &&
                  NETWORK_TYPES.map((n) => {
                    const isHidden = !showPipes || hiddenNetworkSet.has(n.value);
                    return (
                      <div
                        key={n.value}
                        className={`flex items-center gap-2 ${
                          isHidden ? 'text-slate-400 line-through' : 'text-slate-700'
                        }`}
                      >
                        <span
                          className="inline-block h-1.5 w-5 rounded-full"
                          style={{ backgroundColor: n.color, opacity: isHidden ? 0.35 : 1 }}
                        />
                        <span className="truncate">{n.value}</span>
                      </div>
                    );
                  })}
                {colorMode === 'condition' &&
                  PIPE_CONDITIONS.map((c) => (
                    <div key={c.value} className="flex items-center gap-2 text-slate-700">
                      <span
                        className="inline-block h-1.5 w-5 rounded-full"
                        style={{ backgroundColor: c.color }}
                      />
                      <span>{c.value}</span>
                    </div>
                  ))}
                <div className="flex items-center gap-2 pt-0.5 text-slate-500">
                  <span className="inline-block w-5 border-t-2 border-dashed border-indigo-500" />
                  <span>Garis putus = Rencana/Non-Aktif</span>
                </div>
              </div>
            </div>

            <div className="border-t border-slate-100 pt-1.5">
              <div className="mb-1.5 font-semibold text-slate-500">Simbol Aksesoris Pipa</div>
              <div className="grid grid-cols-2 gap-x-2 gap-y-1.5 text-[10px]">
                {[
                  { category: 'Valve', sub_type: 'Gate Valve', label: 'Gate Valve' },
                  { category: 'Valve', sub_type: 'Air Valve', label: 'Air Valve' },
                  { category: 'Valve', sub_type: 'Wash Out', label: 'Wash Out' },
                  { category: 'Valve', sub_type: 'PRV', label: 'PRV' },
                  { category: 'Fitting', sub_type: 'Tee', label: 'Tee' },
                  { category: 'Fitting', sub_type: 'Bend / Elbow', label: 'Bend / Elbow' },
                  { category: 'Fitting', sub_type: 'Reducer', label: 'Reducer' },
                  { category: 'Fitting', sub_type: 'End Cap', label: 'End Cap / Dop' },
                  { category: 'Meter & Sensor', sub_type: 'Water Meter Induk (DMA)', label: 'Meter DMA' },
                  { category: 'Fasilitas Utama', sub_type: 'Fire Hydrant', label: 'Fire Hydrant' },
                  { category: 'Fasilitas Utama', sub_type: 'Rumah Pompa / Booster', label: 'Pompa' },
                  { category: 'Fasilitas Utama', sub_type: 'Reservoir', label: 'Reservoir' },
                ].map((s) => (
                  <div key={s.sub_type} className="flex items-center gap-1.5 text-slate-700">
                    <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center">
                      <AccessorySymbol category={s.category} subType={s.sub_type} size={14} />
                    </span>
                    <span className="truncate">{s.label}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
      )}
    </div>
  );
});

export default NetworkMap;
