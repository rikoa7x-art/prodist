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

function buildAccessoryIconHtml(acc, isSelected, isEraserHover = false) {
  const meta = getAccessoryMeta(acc.category, acc.sub_type);
  const isIssue = acc.condition === 'Rusak / Bocor' || acc.condition === 'Perlu Perawatan / Macet';
  const issueColor = acc.condition === 'Rusak / Bocor' ? '#ef4444' : '#f59e0b';
  const borderRadius =
    acc.category === 'Valve'
      ? '9999px'
      : acc.category === 'Fasilitas Utama'
        ? '8px'
        : '6px';
  const size = acc.category === 'Fasilitas Utama' ? 32 : 28;
  const ring = isEraserHover
    ? '0 0 0 4px rgba(239, 68, 68, 0.65), 0 4px 10px rgba(15,23,42,0.35)'
    : isSelected
      ? '0 0 0 4px rgba(14, 165, 233, 0.55), 0 4px 10px rgba(15,23,42,0.35)'
      : '0 2px 6px rgba(15,23,42,0.35)';

  return `
    <div style="
      position: relative;
      width: ${size}px;
      height: ${size}px;
      background: ${meta.color};
      color: #ffffff;
      border: 2px solid #ffffff;
      border-radius: ${borderRadius};
      box-shadow: ${ring};
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 9.5px;
      font-weight: 800;
      letter-spacing: -0.02em;
      transform: ${isSelected ? 'scale(1.18)' : 'scale(1)'};
      transition: transform 0.15s ease;
    ">
      ${meta.short}
      ${
        isIssue
          ? `<span style="
              position: absolute;
              top: -4px;
              right: -4px;
              width: 10px;
              height: 10px;
              border-radius: 9999px;
              background: ${issueColor};
              border: 1.5px solid #ffffff;
            "></span>`
          : ''
      }
    </div>
  `;
}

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

const NetworkMap = forwardRef(function NetworkMap(
  {
    sidebarOpen,
    pipes,
    accessories,
    allPipes,
    allAccessories,
    selectedAsset,
    onSelectAsset,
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
  },
  ref
) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const tileLayerRef = useRef(null);
  const pipesLayerRef = useRef(null);
  const accessoriesLayerRef = useRef(null);
  const interactionLayerRef = useRef(null);
  const gpsLayerRef = useRef(null);
  const gpsWatchIdRef = useRef(null);

  const [basemapKey, setBasemapKey] = useState('osm');
  const [legendOpen, setLegendOpen] = useState(
    typeof window !== 'undefined' ? window.innerWidth >= 960 : false
  );
  const [layerMenuOpen, setLayerMenuOpen] = useState(false);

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
  const allPipesRef = useRef(allPipes);
  const allAccessoriesRef = useRef(allAccessories);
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
  useEffect(() => { allPipesRef.current = allPipes; }, [allPipes]);
  useEffect(() => { allAccessoriesRef.current = allAccessories; }, [allAccessories]);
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
      zoomControl: false,
      doubleClickZoom: false,
    });

    L.control.zoom({ position: 'bottomright' }).addTo(map);
    L.control.scale({ imperial: false, position: 'bottomleft' }).addTo(map);

    const base = BASEMAPS[basemapKey];
    tileLayerRef.current = L.tileLayer(base.url, {
      attribution: base.attribution,
      maxZoom: base.maxZoom,
    }).addTo(map);

    pipesLayerRef.current = L.layerGroup().addTo(map);
    accessoriesLayerRef.current = L.layerGroup().addTo(map);
    interactionLayerRef.current = L.layerGroup().addTo(map);
    gpsLayerRef.current = L.layerGroup().addTo(map);

    map.on('click', async (e) => {
      const currentMode = modeRef.current;
      let { lat, lng } = e.latlng;
      let wasSnapped = false;

      // Split any pipe on click!
      if (currentMode === 'split_pipe') {
        const candidatePipes = splittingPipeRef.current
          ? [splittingPipeRef.current]
          : allPipesRef.current;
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
          allPipesRef.current,
          allAccessoriesRef.current,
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
          const nearPipe = findNearestPipeProjection(cleanLat, cleanLng, allPipesRef.current, 25);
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
      } else if (currentMode === 'view') {
        onSelectAsset(null);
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
          : allPipesRef.current;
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
          allPipesRef.current,
          allAccessoriesRef.current,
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
    if (!mapRef.current || !tileLayerRef.current) return;
    const base = BASEMAPS[basemapKey] || BASEMAPS.osm;
    tileLayerRef.current.setUrl(base.url);
  }, [basemapKey]);

  useEffect(() => {
    const t = setTimeout(() => {
      mapRef.current?.invalidateSize();
    }, 80);
    return () => clearTimeout(t);
  }, [sidebarOpen, mode]);

  // Cursor style by mode
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    if (
      ['draw_pipe', 'place_accessory', 'measure', 'move_accessory', 'split_pipe'].includes(mode)
    ) {
      el.style.cursor = 'crosshair';
    } else if (['pick_edit_vertex', 'merge_pipe', 'pick_spec', 'eraser'].includes(mode)) {
      el.style.cursor = 'pointer';
    } else {
      el.style.cursor = '';
    }
  }, [mode]);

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

  // Render Pipes Layer
  useEffect(() => {
    const group = pipesLayerRef.current;
    if (!group) return;
    group.clearLayers();

    if (!showPipes) return;

    for (const pipe of pipes) {
      if (mode === 'edit_pipe_geom' && editingPipe?.id === pipe.id) continue;
      const coords = pipe.coordinates;
      if (!Array.isArray(coords) || coords.length < 2) continue;

      const isSelected =
        (selectedAsset?.type === 'pipe' && selectedAsset?.item?.id === pipe.id) ||
        (mode === 'split_pipe' && splitHoverInfo?.pipe?.id === pipe.id) ||
        (mode === 'merge_pipe' && mergeFirstPipe?.id === pipe.id);

      const color = getPipeColor(pipe, colorMode);
      const diaMeta = getDiameterMeta(pipe.diameter_mm);
      const weight = getPipeWeight(pipe.diameter_mm, pipeStyle);
      const isDashed = pipe.condition === 'Rencana' || pipe.condition === 'Non-Aktif';

      if (isSelected) {
        const highlightColor =
          mode === 'split_pipe'
            ? '#f59e0b'
            : mode === 'merge_pipe'
              ? '#6366f1'
              : '#38bdf8';
        L.polyline(coords, {
          color: highlightColor,
          weight: weight + Math.max(5, weight * 0.9),
          opacity: 0.65,
          lineCap: 'round',
          lineJoin: 'round',
          interactive: false,
        }).addTo(group);
      } else if (pipeStyle.casing !== false) {
        const useDarkBorder =
          basemapKey !== 'satellite' && colorMode === 'diameter' && diaMeta.needsDarkCasing;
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
        weight: isSelected ? weight + 1.2 : weight,
        opacity: 0.95,
        dashArray: isDashed ? '8, 7' : undefined,
        lineCap: 'round',
        lineJoin: 'round',
      });

      if (showLabels) {
        line.bindTooltip(`${pipe.code} • ${pipe.material} Ø${pipe.diameter_mm}`, {
          permanent: true,
          direction: 'center',
          className: 'pipe-label-tooltip',
        });
      } else if (['view', 'pick_edit_vertex', 'merge_pipe', 'pick_spec', 'eraser'].includes(mode)) {
        const prefix =
          mode === 'eraser'
            ? '🗑️ Klik untuk Hapus: '
            : mode === 'pick_edit_vertex'
              ? '✏️ Klik untuk Edit Titik: '
              : mode === 'merge_pipe'
                ? '🔗 Klik untuk Gabung: '
                : mode === 'pick_spec'
                  ? '💧 Klik Salin Spek: '
                  : '';
        line.bindTooltip(
          `${prefix}<b>${pipe.code}</b> — ${pipe.name}<br/>${pipe.material} Ø${pipe.diameter_mm} mm (${formatMeters(pipe.length_installed_m)})`,
          { sticky: true }
        );
      }

      line.on('click', (e) => {
        const curMode = modeRef.current;
        if (curMode === 'view') {
          L.DomEvent.stopPropagation(e);
          onSelectAsset({ type: 'pipe', item: pipe });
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
        if (modeRef.current === 'view') {
          L.DomEvent.stopPropagation(e);
          onPickAssetForVertexEdit({ type: 'pipe', item: pipe });
        }
      });

      line.addTo(group);
    }
  }, [
    pipes,
    showPipes,
    showLabels,
    colorMode,
    basemapKey,
    selectedAsset,
    mode,
    editingPipe,
    splitHoverInfo,
    mergeFirstPipe,
    pipeStyle,
  ]);

  // Render Accessories Layer
  useEffect(() => {
    const group = accessoriesLayerRef.current;
    if (!group) return;
    group.clearLayers();

    if (!showAccessories) return;

    for (const acc of accessories) {
      if (mode === 'move_accessory' && movingAccessory?.id === acc.id) continue;
      const isSelected = selectedAsset?.type === 'accessory' && selectedAsset?.item?.id === acc.id;
      const icon = L.divIcon({
        className: 'custom-div-icon',
        html: buildAccessoryIconHtml(acc, isSelected, mode === 'eraser'),
        iconSize: [30, 30],
        iconAnchor: [15, 15],
      });

      const marker = L.marker([acc.lat, acc.lng], { icon });
      if (['view', 'pick_edit_vertex', 'eraser'].includes(mode)) {
        const prefix =
          mode === 'eraser'
            ? '🗑️ Klik Hapus: '
            : mode === 'pick_edit_vertex'
              ? '✏️ Klik Geser: '
              : '';
        marker.bindTooltip(
          `${prefix}<b>${acc.code}</b> — ${acc.sub_type}<br/>${acc.name} ${acc.size_spec ? `(${acc.size_spec})` : ''}`,
          { direction: 'top', offset: [0, -12] }
        );
      }

      marker.on('click', (e) => {
        const curMode = modeRef.current;
        if (curMode === 'view') {
          L.DomEvent.stopPropagation(e);
          onSelectAsset({ type: 'accessory', item: acc });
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
  }, [accessories, showAccessories, selectedAsset, mode, movingAccessory]);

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

    if (mode === 'move_accessory' && movingAccessory && moveLatLng) {
      const icon = L.divIcon({
        className: 'custom-div-icon',
        html: buildAccessoryIconHtml(movingAccessory, true),
        iconSize: [32, 32],
        iconAnchor: [16, 16],
      });
      const marker = L.marker(moveLatLng, { icon, draggable: true });
      marker.bindTooltip('Geser ikon atau klik lokasi baru, lalu klik Simpan Posisi', {
        permanent: true,
        direction: 'top',
        offset: [0, -16],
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
    for (const p of pipes) {
      if (Array.isArray(p.coordinates)) allLatLngs.push(...p.coordinates);
    }
    for (const a of accessories) {
      allLatLngs.push([a.lat, a.lng]);
    }
    if (allLatLngs.length >= 2) {
      map.flyToBounds(L.latLngBounds(allLatLngs), { padding: [50, 50], maxZoom: 17, duration: 0.6 });
    } else if (allLatLngs.length === 1) {
      map.flyTo(allLatLngs[0], 17, { duration: 0.6 });
    }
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

      {/* Compact Top-Left Map Navigation & Layer Controls */}
      <div className="pointer-events-none absolute top-3 left-3 z-[480] flex max-w-[calc(100%-1.5rem)] flex-wrap items-start gap-1.5">
        <div className="pointer-events-auto relative w-56 sm:w-64">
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
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSearchResults([]);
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
              className="flex items-center rounded-xl border border-slate-200 bg-white/95 px-1 py-0.5 text-xs font-semibold text-slate-700 shadow-md backdrop-blur"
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
              className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white/95 px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-md backdrop-blur hover:bg-slate-50"
            >
              <Layers className="h-3.5 w-3.5 text-sky-600" />
              <span>Peta & Layer</span>
            </button>

            {layerMenuOpen && (
              <div className="absolute right-0 mt-1.5 w-64 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xl sm:left-0 sm:right-auto">
                <div className="mb-2 text-[11px] font-bold tracking-wider text-slate-400 uppercase">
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

                <div className="mt-3 border-t border-slate-100 pt-2.5 space-y-1.5">
                  <label className="flex cursor-pointer items-center justify-between text-xs font-medium text-slate-700">
                    <span>Tampilkan Layer Pipa</span>
                    <input
                      type="checkbox"
                      checked={showPipes}
                      onChange={(e) => setShowPipes(e.target.checked)}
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
            )}
          </div>
        </div>
      </div>

      {/* Bottom-Left Collapsible Legend */}
      <div className="pointer-events-auto absolute bottom-8 left-3 z-[450] max-w-[235px] rounded-xl border border-slate-200/90 bg-white/95 shadow-lg backdrop-blur">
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
                  NETWORK_TYPES.map((n) => (
                    <div key={n.value} className="flex items-center gap-2 text-slate-700">
                      <span
                        className="inline-block h-1.5 w-5 rounded-full"
                        style={{ backgroundColor: n.color }}
                      />
                      <span className="truncate">{n.value}</span>
                    </div>
                  ))}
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
              <div className="mb-1 font-semibold text-slate-500">Simbol Aksesoris Utama</div>
              <div className="grid grid-cols-2 gap-1 text-[10px]">
                {[
                  { short: 'GV', label: 'Gate Valve', color: '#dc2626' },
                  { short: 'AV', label: 'Air Valve', color: '#0284c7' },
                  { short: 'WO', label: 'Wash Out', color: '#d97706' },
                  { short: 'PRV', label: 'PRV', color: '#9333ea' },
                  { short: 'TEE', label: 'Tee / Fitting', color: '#0f766e' },
                  { short: 'WM', label: 'Meter DMA', color: '#1d4ed8' },
                  { short: 'FH', label: 'Fire Hydrant', color: '#b91c1c' },
                  { short: 'RES', label: 'Reservoir/IPA', color: '#1e40af' },
                ].map((s) => (
                  <div key={s.short} className="flex items-center gap-1.5 text-slate-700">
                    <span
                      className="inline-flex h-4 w-5 shrink-0 items-center justify-center rounded text-[8px] font-bold text-white"
                      style={{ backgroundColor: s.color }}
                    >
                      {s.short}
                    </span>
                    <span className="truncate">{s.label}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
});

export default NetworkMap;
