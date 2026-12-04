import React from 'react';
import { getAccessoryMeta, haversineMeters } from '../constants/pdamConfig';

/**
 * Returns raw inner SVG markup (for 24x24 viewBox) shaped specifically
 * to the engineering / GIS symbol of each PDAM pipe accessory.
 * Uses a white outer halo layer behind the colored geometry so the symbol's
 * silhouette stands out cleanly over colored pipe lines and satellite imagery
 * without needing a bulky square/circle background box.
 */
export function getAccessorySymbolInnerSvg(category, subType, customColor) {
  const meta = getAccessoryMeta(category, subType);
  const c = customColor || meta.color || '#0284c7';
  const key = String(subType || '').trim();

  // Helper: wraps main colored shapes with an automatic white die-cut casing behind them
  const haloWrap = (haloMarkup, mainMarkup) => `
    <g fill="none" stroke="#ffffff" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round">
      ${haloMarkup}
    </g>
    <g>
      ${mainMarkup}
    </g>
  `;

  switch (key) {
    // =========================================================================
    // 1. VALVES
    // =========================================================================
    case 'Gate Valve': {
      // Bowtie (two opposing triangles) + upright T-stem handwheel
      const geom = `
        <polygon points="2.5,8.5 12,14 2.5,19.5" />
        <polygon points="21.5,8.5 12,14 21.5,19.5" />
        <line x1="12" y1="14" x2="12" y2="4.5" />
        <line x1="7.5" y1="4.5" x2="16.5" y2="4.5" />
      `;
      return haloWrap(
        geom,
        `
          <polygon points="2.5,8.5 12,14 2.5,19.5" fill="${c}" stroke="${c}" stroke-width="1.4" stroke-linejoin="round" />
          <polygon points="21.5,8.5 12,14 21.5,19.5" fill="${c}" stroke="${c}" stroke-width="1.4" stroke-linejoin="round" />
          <line x1="12" y1="14" x2="12" y2="4.5" stroke="${c}" stroke-width="2.4" stroke-linecap="round" />
          <line x1="7.5" y1="4.5" x2="16.5" y2="4.5" stroke="${c}" stroke-width="2.6" stroke-linecap="round" />
          <circle cx="12" cy="14" r="1.7" fill="#ffffff" />
        `
      );
    }

    case 'Butterfly Valve': {
      // Parallel valve flanges + angled butterfly disc + center pivot
      const geom = `
        <line x1="4" y1="5.5" x2="4" y2="18.5" />
        <line x1="20" y1="5.5" x2="20" y2="18.5" />
        <line x1="4" y1="12" x2="20" y2="12" />
        <line x1="7.5" y1="17.5" x2="16.5" y2="6.5" />
        <circle cx="12" cy="12" r="2.6" />
      `;
      return haloWrap(
        geom,
        `
          <line x1="4" y1="5.5" x2="4" y2="18.5" stroke="${c}" stroke-width="2.6" stroke-linecap="round" />
          <line x1="20" y1="5.5" x2="20" y2="18.5" stroke="${c}" stroke-width="2.6" stroke-linecap="round" />
          <line x1="4" y1="12" x2="20" y2="12" stroke="${c}" stroke-width="1.8" />
          <line x1="7.5" y1="17.5" x2="16.5" y2="6.5" stroke="${c}" stroke-width="2.8" stroke-linecap="round" />
          <circle cx="12" cy="12" r="2.6" fill="#ffffff" stroke="${c}" stroke-width="2" />
        `
      );
    }

    case 'Air Valve': {
      // Spherical/dome air release chamber on riser stem + top vent cap
      const geom = `
        <line x1="7.5" y1="20.5" x2="16.5" y2="20.5" />
        <line x1="12" y1="20.5" x2="12" y2="15" />
        <circle cx="12" cy="10.8" r="5" />
        <line x1="12" y1="5.8" x2="12" y2="3.2" />
        <line x1="9" y1="3.2" x2="15" y2="3.2" />
      `;
      return haloWrap(
        geom,
        `
          <line x1="7.5" y1="20.5" x2="16.5" y2="20.5" stroke="${c}" stroke-width="2.5" stroke-linecap="round" />
          <line x1="12" y1="20.5" x2="12" y2="15" stroke="${c}" stroke-width="2.5" stroke-linecap="round" />
          <circle cx="12" cy="10.8" r="5" fill="${c}" stroke="${c}" stroke-width="1.5" />
          <circle cx="12" cy="10.8" r="2" fill="#ffffff" />
          <line x1="12" y1="5.8" x2="12" y2="3.2" stroke="${c}" stroke-width="2.2" stroke-linecap="round" />
          <line x1="9" y1="3.2" x2="15" y2="3.2" stroke="${c}" stroke-width="2.3" stroke-linecap="round" />
        `
      );
    }

    case 'Wash Out': {
      // Valve bowtie + downward blow-off / drain arrow
      const geom = `
        <polygon points="3.5,4.5 12,9.2 3.5,13.8" />
        <polygon points="20.5,4.5 12,9.2 20.5,13.8" />
        <line x1="12" y1="9.2" x2="12" y2="20" />
        <polyline points="8.2,16.5 12,20.8 15.8,16.5" />
      `;
      return haloWrap(
        geom,
        `
          <polygon points="3.5,4.5 12,9.2 3.5,13.8" fill="${c}" stroke="${c}" stroke-width="1.3" stroke-linejoin="round" />
          <polygon points="20.5,4.5 12,9.2 20.5,13.8" fill="${c}" stroke="${c}" stroke-width="1.3" stroke-linejoin="round" />
          <line x1="12" y1="9.2" x2="12" y2="20" stroke="${c}" stroke-width="2.5" stroke-linecap="round" />
          <polyline points="8.2,16.5 12,20.8 15.8,16.5" fill="none" stroke="${c}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />
        `
      );
    }

    case 'Check Valve': {
      // One-way directional triangle meeting vertical stop plate
      const geom = `
        <line x1="2" y1="12" x2="5" y2="12" />
        <polygon points="4.5,6 16.5,12 4.5,18" />
        <line x1="18" y1="5.5" x2="18" y2="18.5" />
        <line x1="18" y1="12" x2="22" y2="12" />
      `;
      return haloWrap(
        geom,
        `
          <line x1="2" y1="12" x2="5" y2="12" stroke="${c}" stroke-width="2.6" stroke-linecap="round" />
          <polygon points="4.5,6 16.5,12 4.5,18" fill="${c}" stroke="${c}" stroke-width="1.5" stroke-linejoin="round" />
          <line x1="18" y1="5.5" x2="18" y2="18.5" stroke="${c}" stroke-width="3" stroke-linecap="round" />
          <line x1="18" y1="12" x2="22" y2="12" stroke="${c}" stroke-width="2.6" stroke-linecap="round" />
        `
      );
    }

    case 'PRV': {
      // Pressure Reducing Valve: bowtie body + diaphragm dome actuator on top
      const geom = `
        <polygon points="3,11.2 12,16 3,20.5" />
        <polygon points="21,11.2 12,16 21,20.5" />
        <line x1="12" y1="16" x2="12" y2="8.8" />
        <path d="M6.2,9 A5.8,5.8 0 0,1 17.8,9 Z" />
      `;
      return haloWrap(
        geom,
        `
          <polygon points="3,11.2 12,16 3,20.5" fill="${c}" stroke="${c}" stroke-width="1.3" stroke-linejoin="round" />
          <polygon points="21,11.2 12,16 21,20.5" fill="${c}" stroke="${c}" stroke-width="1.3" stroke-linejoin="round" />
          <line x1="12" y1="16" x2="12" y2="8.8" stroke="${c}" stroke-width="2.3" stroke-linecap="round" />
          <path d="M6.2,9 A5.8,5.8 0 0,1 17.8,9 Z" fill="${c}" stroke="${c}" stroke-width="1.5" stroke-linejoin="round" />
          <circle cx="12" cy="16" r="1.5" fill="#ffffff" />
        `
      );
    }

    case 'Float Valve': {
      // Valve bowtie + angled float arm + spherical float ball
      const geom = `
        <polygon points="2.5,6.2 8.8,10 2.5,13.8" />
        <polygon points="15,6.2 8.8,10 15,13.8" />
        <line x1="8.8" y1="10" x2="17.8" y2="16.5" />
        <circle cx="19" cy="17.5" r="3.3" />
      `;
      return haloWrap(
        geom,
        `
          <polygon points="2.5,6.2 8.8,10 2.5,13.8" fill="${c}" stroke="${c}" stroke-width="1.3" stroke-linejoin="round" />
          <polygon points="15,6.2 8.8,10 15,13.8" fill="${c}" stroke="${c}" stroke-width="1.3" stroke-linejoin="round" />
          <line x1="8.8" y1="10" x2="17.8" y2="16.5" stroke="${c}" stroke-width="2.3" stroke-linecap="round" />
          <circle cx="19" cy="17.5" r="3.3" fill="${c}" stroke="${c}" stroke-width="1.4" />
          <circle cx="19" cy="17.5" r="1.2" fill="#ffffff" />
        `
      );
    }

    // =========================================================================
    // 2. FITTINGS
    // =========================================================================
    case 'Tee': {
      // Classic T-shaped flanged pipe junction (main horizontal run + downward branch)
      const geom = `
        <line x1="3" y1="8.5" x2="21" y2="8.5" />
        <line x1="12" y1="8.5" x2="12" y2="20" />
        <line x1="3" y1="5" x2="3" y2="12" />
        <line x1="21" y1="5" x2="21" y2="12" />
        <line x1="8.5" y1="20" x2="15.5" y2="20" />
      `;
      return `
        <g fill="none" stroke="#ffffff" stroke-linecap="round" stroke-linejoin="round">
          <line x1="3" y1="8.5" x2="21" y2="8.5" stroke-width="7.4" />
          <line x1="12" y1="8.5" x2="12" y2="20" stroke-width="7.4" />
          <line x1="3" y1="4.8" x2="3" y2="12.2" stroke-width="5.2" />
          <line x1="21" y1="4.8" x2="21" y2="12.2" stroke-width="5.2" />
          <line x1="8.3" y1="20" x2="15.7" y2="20" stroke-width="5.2" />
        </g>
        <g fill="none" stroke="${c}" stroke-linecap="round" stroke-linejoin="round">
          <line x1="3" y1="8.5" x2="21" y2="8.5" stroke-width="4.4" />
          <line x1="12" y1="8.5" x2="12" y2="20" stroke-width="4.4" />
          <line x1="3" y1="4.8" x2="3" y2="12.2" stroke-width="2.6" />
          <line x1="21" y1="4.8" x2="21" y2="12.2" stroke-width="2.6" />
          <line x1="8.3" y1="20" x2="15.7" y2="20" stroke-width="2.6" />
        </g>
      `;
    }

    case 'Cross': {
      // 4-way '+' flanged pipe cross intersection
      return `
        <g fill="none" stroke="#ffffff" stroke-linecap="round" stroke-linejoin="round">
          <line x1="3" y1="12" x2="21" y2="12" stroke-width="7.2" />
          <line x1="12" y1="3" x2="12" y2="21" stroke-width="7.2" />
          <line x1="3" y1="8.5" x2="3" y2="15.5" stroke-width="5" />
          <line x1="21" y1="8.5" x2="21" y2="15.5" stroke-width="5" />
          <line x1="8.5" y1="3" x2="15.5" y2="3" stroke-width="5" />
          <line x1="8.5" y1="21" x2="15.5" y2="21" stroke-width="5" />
        </g>
        <g fill="none" stroke="${c}" stroke-linecap="round" stroke-linejoin="round">
          <line x1="3" y1="12" x2="21" y2="12" stroke-width="4.2" />
          <line x1="12" y1="3" x2="12" y2="21" stroke-width="4.2" />
          <line x1="3" y1="8.5" x2="3" y2="15.5" stroke-width="2.5" />
          <line x1="21" y1="8.5" x2="21" y2="15.5" stroke-width="2.5" />
          <line x1="8.5" y1="3" x2="15.5" y2="3" stroke-width="2.5" />
          <line x1="8.5" y1="21" x2="15.5" y2="21" stroke-width="2.5" />
        </g>
      `;
    }

    case 'Bend / Elbow': {
      // 90-degree curved pipe elbow with end flanges (bottom to right)
      return `
        <g fill="none" stroke="#ffffff" stroke-linecap="round" stroke-linejoin="round">
          <path d="M7,20 L7,14 A7,7 0 0,1 14,7 L20,7" stroke-width="7.6" />
          <line x1="3.5" y1="20" x2="10.5" y2="20" stroke-width="5.2" />
          <line x1="20" y1="3.5" x2="20" y2="10.5" stroke-width="5.2" />
        </g>
        <g fill="none" stroke="${c}" stroke-linecap="round" stroke-linejoin="round">
          <path d="M7,20 L7,14 A7,7 0 0,1 14,7 L20,7" stroke-width="4.6" />
          <line x1="3.5" y1="20" x2="10.5" y2="20" stroke-width="2.6" />
          <line x1="20" y1="3.5" x2="20" y2="10.5" stroke-width="2.6" />
        </g>
      `;
    }

    case 'Reducer': {
      // Concentric tapered trapezoid cone (wide left -> narrow right) with end flanges
      const geom = `
        <polygon points="4.5,5.5 19.5,9 19.5,15 4.5,18.5" />
        <line x1="4.5" y1="4" x2="4.5" y2="20" />
        <line x1="19.5" y1="7.2" x2="19.5" y2="16.8" />
      `;
      return haloWrap(
        geom,
        `
          <polygon points="4.5,5.5 19.5,9 19.5,15 4.5,18.5" fill="${c}" stroke="${c}" stroke-width="1.4" stroke-linejoin="round" />
          <line x1="4.5" y1="4" x2="4.5" y2="20" stroke="${c}" stroke-width="2.6" stroke-linecap="round" />
          <line x1="19.5" y1="7.2" x2="19.5" y2="16.8" stroke="${c}" stroke-width="2.6" stroke-linecap="round" />
        `
      );
    }

    case 'End Cap': {
      // Pipe stub closed by rounded D-shaped blind cap (Dop) on right end
      const geom = `
        <line x1="4" y1="12" x2="13" y2="12" />
        <line x1="13" y1="5.5" x2="13" y2="18.5" />
        <path d="M13,6.2 L15.5,6.2 A5.5,5.8 0 0,1 15.5,17.8 L13,17.8 Z" />
      `;
      return `
        <g fill="none" stroke="#ffffff" stroke-linecap="round" stroke-linejoin="round">
          <line x1="3.5" y1="12" x2="13" y2="12" stroke-width="7.6" />
          <path d="M12.5,5.5 L15.2,5.5 A5.8,6.5 0 0,1 15.2,18.5 L12.5,18.5 Z" stroke-width="4.2" />
        </g>
        <g>
          <line x1="3.5" y1="12" x2="13" y2="12" stroke="${c}" stroke-width="4.6" stroke-linecap="round" />
          <path d="M12.5,5.5 L15.2,5.5 A5.8,6.5 0 0,1 15.2,18.5 L12.5,18.5 Z" fill="${c}" stroke="${c}" stroke-width="1.4" stroke-linejoin="round" />
        </g>
      `;
    }

    case 'Gibault / Flange': {
      // Double parallel vertical flange plates bolted across pipe
      return `
        <g fill="none" stroke="#ffffff" stroke-linecap="round" stroke-linejoin="round">
          <line x1="2.5" y1="12" x2="21.5" y2="12" stroke-width="7.2" />
          <line x1="9.5" y1="4.5" x2="9.5" y2="19.5" stroke-width="5.2" />
          <line x1="14.5" y1="4.5" x2="14.5" y2="19.5" stroke-width="5.2" />
        </g>
        <g fill="none" stroke="${c}" stroke-linecap="round" stroke-linejoin="round">
          <line x1="2.5" y1="12" x2="21.5" y2="12" stroke-width="4.2" />
          <line x1="9.5" y1="4.5" x2="9.5" y2="19.5" stroke-width="2.7" />
          <line x1="14.5" y1="4.5" x2="14.5" y2="19.5" stroke-width="2.7" />
        </g>
      `;
    }

    case 'Clamp Saddle': {
      // Main pipe barrel + wrap-around saddle ring + vertical service branch
      return `
        <g fill="none" stroke="#ffffff" stroke-linecap="round" stroke-linejoin="round">
          <line x1="3" y1="15.5" x2="21" y2="15.5" stroke-width="7.2" />
          <rect x="8.5" y="11.5" width="7" height="8" rx="1.5" stroke-width="4" />
          <line x1="12" y1="11.5" x2="12" y2="4.5" stroke-width="6.4" />
          <line x1="9" y1="4.5" x2="15" y2="4.5" stroke-width="4.8" />
        </g>
        <g>
          <line x1="3" y1="15.5" x2="21" y2="15.5" stroke="${c}" stroke-width="4.2" stroke-linecap="round" />
          <rect x="8.5" y="11.5" width="7" height="8" rx="1.5" fill="#ffffff" stroke="${c}" stroke-width="2.2" />
          <line x1="12" y1="11.5" x2="12" y2="4.5" stroke="${c}" stroke-width="3.4" stroke-linecap="round" />
          <line x1="9" y1="4.5" x2="15" y2="4.5" stroke="${c}" stroke-width="2.4" stroke-linecap="round" />
        </g>
      `;
    }

    // =========================================================================
    // 3. METER & SENSOR
    // =========================================================================
    case 'Water Meter Induk (DMA)': {
      // Circular bulk water meter dial + side flanges + impeller blades
      const geom = `
        <line x1="1.8" y1="12" x2="22.2" y2="12" />
        <circle cx="12" cy="12" r="7.5" />
      `;
      return haloWrap(
        geom,
        `
          <line x1="1.8" y1="12" x2="22.2" y2="12" stroke="${c}" stroke-width="3.6" stroke-linecap="round" />
          <circle cx="12" cy="12" r="7.5" fill="#ffffff" stroke="${c}" stroke-width="2.6" />
          <line x1="8" y1="8" x2="16" y2="16" stroke="${c}" stroke-width="2.1" stroke-linecap="round" />
          <line x1="16" y1="8" x2="8" y2="16" stroke="${c}" stroke-width="2.1" stroke-linecap="round" />
          <circle cx="12" cy="12" r="1.8" fill="${c}" />
        `
      );
    }

    case 'Flow Meter Ultrasonik': {
      // Diamond flow meter body + side stubs + ultrasonic wave inside
      const geom = `
        <line x1="1.8" y1="12" x2="22.2" y2="12" />
        <polygon points="12,3 21,12 12,21 3,12" />
      `;
      return haloWrap(
        geom,
        `
          <line x1="1.8" y1="12" x2="22.2" y2="12" stroke="${c}" stroke-width="3.4" stroke-linecap="round" />
          <polygon points="12,3 21,12 12,21 3,12" fill="#ffffff" stroke="${c}" stroke-width="2.5" stroke-linejoin="round" />
          <path d="M7.2,12 Q9.6,7.5 12,12 T16.8,12" fill="none" stroke="${c}" stroke-width="2.2" stroke-linecap="round" />
        `
      );
    }

    case 'Manometer / Logger Tekanan': {
      // Pressure gauge circle on bottom tapping stem + angled needle
      const geom = `
        <circle cx="12" cy="9.8" r="6.8" />
        <line x1="12" y1="16.6" x2="12" y2="21.2" />
        <line x1="8.5" y1="21.2" x2="15.5" y2="21.2" />
      `;
      return haloWrap(
        geom,
        `
          <line x1="12" y1="16.6" x2="12" y2="21.2" stroke="${c}" stroke-width="2.6" stroke-linecap="round" />
          <line x1="8.5" y1="21.2" x2="15.5" y2="21.2" stroke="${c}" stroke-width="2.5" stroke-linecap="round" />
          <circle cx="12" cy="9.8" r="6.8" fill="#ffffff" stroke="${c}" stroke-width="2.5" />
          <line x1="12" y1="10.2" x2="15.5" y2="6.4" stroke="${c}" stroke-width="2.2" stroke-linecap="round" />
          <circle cx="12" cy="10.2" r="1.6" fill="${c}" />
        `
      );
    }

    case 'Meter Pelanggan (SR)': {
      // House / customer connection pentagon with water meter dial inside
      const geom = `<polygon points="12,3 20.5,10 18.2,20.5 5.8,20.5 3.5,10" />`;
      return haloWrap(
        geom,
        `
          <polygon points="12,3 20.5,10 18.2,20.5 5.8,20.5 3.5,10" fill="${c}" stroke="${c}" stroke-width="1.6" stroke-linejoin="round" />
          <circle cx="12" cy="13.2" r="3.8" fill="#ffffff" />
          <line x1="12" y1="13.2" x2="14.2" y2="11.2" stroke="${c}" stroke-width="1.8" stroke-linecap="round" />
        `
      );
    }

    // =========================================================================
    // 4. FASILITAS UTAMA
    // =========================================================================
    case 'IPA / WTP': {
      // Water Treatment Plant basin / sawtooth facility with water wave
      const geom = `<polygon points="2.8,9.5 8.5,5 8.5,9.5 14.5,5 14.5,9.5 21.2,5 21.2,20 2.8,20" />`;
      return haloWrap(
        geom,
        `
          <polygon points="2.8,9.5 8.5,5 8.5,9.5 14.5,5 14.5,9.5 21.2,5 21.2,20 2.8,20" fill="${c}" stroke="${c}" stroke-width="1.5" stroke-linejoin="round" />
          <path d="M5.8,14.8 Q8.8,12.5 12,14.8 T18.2,14.8" fill="none" stroke="#ffffff" stroke-width="2.1" stroke-linecap="round" />
        `
      );
    }

    case 'Intake Air Baku': {
      // Trapezoid intake weir channel + inflow arrow
      const geom = `<polygon points="2.8,5.5 21.2,5.5 17.8,20 6.2,20" />`;
      return haloWrap(
        geom,
        `
          <polygon points="2.8,5.5 21.2,5.5 17.8,20 6.2,20" fill="${c}" stroke="${c}" stroke-width="1.5" stroke-linejoin="round" />
          <line x1="12" y1="8.2" x2="12" y2="15.8" stroke="#ffffff" stroke-width="2.1" stroke-linecap="round" />
          <polyline points="9,13 12,16.2 15,13" fill="none" stroke="#ffffff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" />
        `
      );
    }

    case 'Reservoir': {
      // Cylindrical domed water storage reservoir tank with water level wave
      const geom = `<path d="M4,7.8 C4,4.2 20,4.2 20,7.8 L20,18.2 C20,21.2 4,21.2 4,18.2 Z" />`;
      return haloWrap(
        geom,
        `
          <path d="M4,7.8 C4,4.2 20,4.2 20,7.8 L20,18.2 C20,21.2 4,21.2 4,18.2 Z" fill="${c}" stroke="${c}" stroke-width="1.5" stroke-linejoin="round" />
          <path d="M4,8.2 C4,10.5 20,10.5 20,8.2" fill="none" stroke="#ffffff" stroke-width="1.6" opacity="0.85" />
          <path d="M6.8,14.5 Q9.4,12.4 12,14.5 T17.2,14.5" fill="none" stroke="#ffffff" stroke-width="2.1" stroke-linecap="round" />
        `
      );
    }

    case 'Rumah Pompa / Booster': {
      // Standard hydraulic pump volute circle + tangential top discharge + impeller triangle
      const geom = `
        <line x1="5.5" y1="20.5" x2="17.5" y2="20.5" />
        <circle cx="11.5" cy="12.2" r="7" />
        <polyline points="11.5,5.2 21,5.2 21,9.5" />
      `;
      return haloWrap(
        geom,
        `
          <line x1="5.5" y1="20.5" x2="17.5" y2="20.5" stroke="${c}" stroke-width="2.6" stroke-linecap="round" />
          <line x1="11.5" y1="5.2" x2="20.8" y2="5.2" stroke="${c}" stroke-width="4" stroke-linecap="round" />
          <circle cx="11.5" cy="12.2" r="7" fill="${c}" stroke="${c}" stroke-width="1.5" />
          <polygon points="8.8,8.6 15.8,12.2 8.8,15.8" fill="#ffffff" />
        `
      );
    }

    case 'Fire Hydrant': {
      // Fire hydrant pillar silhouette (bonnet dome, side nozzles, barrel, base flange)
      const geom = `
        <line x1="12" y1="3" x2="12" y2="5" />
        <path d="M8,9 A4,4 0 0,1 16,9 L16,19.5 L8,19.5 Z" />
        <line x1="4.5" y1="11.5" x2="19.5" y2="11.5" />
        <line x1="5.5" y1="20" x2="18.5" y2="20" />
      `;
      return haloWrap(
        geom,
        `
          <line x1="12" y1="3" x2="12" y2="5.5" stroke="${c}" stroke-width="2.8" stroke-linecap="round" />
          <line x1="4.5" y1="11.5" x2="19.5" y2="11.5" stroke="${c}" stroke-width="3.6" stroke-linecap="round" />
          <path d="M8,9 A4,4 0 0,1 16,9 L16,19.5 L8,19.5 Z" fill="${c}" stroke="${c}" stroke-width="1.4" stroke-linejoin="round" />
          <line x1="5.5" y1="20" x2="18.5" y2="20" stroke="${c}" stroke-width="2.8" stroke-linecap="round" />
          <circle cx="12" cy="12.5" r="1.7" fill="#ffffff" />
        `
      );
    }

    case 'Hidran Umum (HU)': {
      // Public water tap / standpipe spout + water droplet
      const geom = `
        <path d="M4.5,13 L4.5,7.5 L14.5,7.5 L14.5,10.5" />
        <line x1="11" y1="4" x2="18" y2="4" />
        <line x1="14.5" y1="4" x2="14.5" y2="7.5" />
        <path d="M14.5,13.5 C14.5,13.5 18,17.2 18,19 A3.5,3.5 0 0,1 11,19 C11,17.2 14.5,13.5 14.5,13.5 Z" />
      `;
      return haloWrap(
        geom,
        `
          <path d="M4.5,13 L4.5,7.5 L14.5,7.5 L14.5,10.5" fill="none" stroke="${c}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" />
          <line x1="11" y1="4" x2="18" y2="4" stroke="${c}" stroke-width="2.5" stroke-linecap="round" />
          <line x1="14.5" y1="4" x2="14.5" y2="7.5" stroke="${c}" stroke-width="2.4" stroke-linecap="round" />
          <path d="M14.5,13.5 C14.5,13.5 18,17.2 18,19 A3.5,3.5 0 0,1 11,19 C11,17.2 14.5,13.5 14.5,13.5 Z" fill="${c}" stroke="${c}" stroke-width="1.2" stroke-linejoin="round" />
        `
      );
    }

    case 'Box Chamber / Manhole': {
      // Octagonal / chamfered square chamber cover with cross hatch
      const geom = `<polygon points="7.2,3.5 16.8,3.5 20.5,7.2 20.5,16.8 16.8,20.5 7.2,20.5 3.5,16.8 3.5,7.2" />`;
      return haloWrap(
        geom,
        `
          <polygon points="7.2,3.5 16.8,3.5 20.5,7.2 20.5,16.8 16.8,20.5 7.2,20.5 3.5,16.8 3.5,7.2" fill="#ffffff" stroke="${c}" stroke-width="2.6" stroke-linejoin="round" />
          <circle cx="12" cy="12" r="4.2" fill="${c}" />
          <line x1="8" y1="12" x2="16" y2="12" stroke="#ffffff" stroke-width="1.6" />
          <line x1="12" y1="8" x2="12" y2="16" stroke="#ffffff" stroke-width="1.6" />
        `
      );
    }

    default: {
      // Fallback node symbol (diamond for fitting, circle for others)
      const geom =
        category === 'Fitting'
          ? `<polygon points="12,4 20,12 12,20 4,12" />`
          : `<circle cx="12" cy="12" r="7.2" />`;
      return haloWrap(
        geom,
        category === 'Fitting'
          ? `<polygon points="12,4 20,12 12,20 4,12" fill="${c}" stroke="${c}" stroke-width="1.6" stroke-linejoin="round" /><circle cx="12" cy="12" r="2.2" fill="#ffffff" />`
          : `<circle cx="12" cy="12" r="7.2" fill="${c}" stroke="${c}" stroke-width="1.6" /><circle cx="12" cy="12" r="2.5" fill="#ffffff" />`
      );
    }
  }
}

// Inline accessory types that naturally rotate to align with the host pipe segment on the map
const INLINE_ROTATABLE_TYPES = new Set([
  'Gate Valve',
  'Butterfly Valve',
  'Check Valve',
  'Tee',
  'Cross',
  'Bend / Elbow',
  'Reducer',
  'End Cap',
  'Gibault / Flange',
  'Clamp Saddle',
]);

/**
 * Computes screen-space rotation angle (in degrees, 0 = East/Right, clockwise positive)
 * for inline pipe fittings/valves so their symbol aligns cleanly with the pipe line.
 * Upright facilities, hydrants, meters, and air/wash-out valves always return 0°.
 */
export function computeAccessoryRotationDeg(acc, pipes) {
  const subType = String(acc?.sub_type || '').trim();
  if (!INLINE_ROTATABLE_TYPES.has(subType) || !Array.isArray(pipes) || pipes.length === 0) {
    return 0;
  }

  const lat = Number(acc.lat);
  const lng = Number(acc.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return 0;

  const cosLat = Math.cos((lat * Math.PI) / 180) || 1;
  // ~16m bounding degree tolerance for fast pre-filtering
  const degTol = 0.00016;

  // Screen-space angle (dx right, dy down) from point A to B in degrees [-180, 180]
  const screenAngleDeg = (lat1, lng1, lat2, lng2) => {
    const dx = (lng2 - lng1) * cosLat;
    const dy = -(lat2 - lat1); // screen Y grows downward (south)
    return (Math.atan2(dy, dx) * 180) / Math.PI;
  };

  // Collect outgoing pipe directions when accessory sits near a vertex/endpoint,
  // plus the closest segment angle when accessory sits along a straight segment.
  const outgoingDirs = []; // { angleDeg, diameter }
  let bestSegDist = 15; // meters
  let bestSegAngle = null;

  for (const pipe of pipes) {
    const pts = pipe?.coordinates;
    if (!Array.isArray(pts) || pts.length < 2) continue;

    // Fast bounding-box check
    let minLat = Infinity;
    let maxLat = -Infinity;
    let minLng = Infinity;
    let maxLng = -Infinity;
    for (let i = 0; i < pts.length; i++) {
      const [py, px] = pts[i];
      if (py < minLat) minLat = py;
      if (py > maxLat) maxLat = py;
      if (px < minLng) minLng = px;
      if (px > maxLng) maxLng = px;
    }
    if (
      lat < minLat - degTol ||
      lat > maxLat + degTol ||
      lng < minLng - degTol ||
      lng > maxLng + degTol
    ) {
      continue;
    }

    const dia = Number(pipe.diameter_mm) || 100;

    // Check vertices for outgoing arm vectors (great for End Cap, Reducer, Tee, Elbow)
    for (let i = 0; i < pts.length; i++) {
      const dV = haversineMeters(lat, lng, pts[i][0], pts[i][1]);
      if (dV <= 8) {
        if (i > 0) {
          outgoingDirs.push({
            angleDeg: screenAngleDeg(pts[i][0], pts[i][1], pts[i - 1][0], pts[i - 1][1]),
            diameter: dia,
          });
        }
        if (i < pts.length - 1) {
          outgoingDirs.push({
            angleDeg: screenAngleDeg(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]),
            diameter: dia,
          });
        }
      }
    }

    // Check nearest segment projection
    for (let i = 1; i < pts.length; i++) {
      const [y1, x1] = pts[i - 1];
      const [y2, x2] = pts[i];
      const dx = (x2 - x1) * cosLat;
      const dy = y2 - y1;
      const lenSq = dx * dx + dy * dy;
      if (lenSq === 0) continue;
      let t = (((lng - x1) * cosLat) * dx + (lat - y1) * dy) / lenSq;
      t = Math.max(0, Math.min(1, t));
      const projLat = y1 + t * dy;
      const projLng = x1 + t * (x2 - x1);
      const d = haversineMeters(lat, lng, projLat, projLng);
      if (d < bestSegDist) {
        bestSegDist = d;
        bestSegAngle = screenAngleDeg(y1, x1, y2, x2);
      }
    }
  }

  // Normalize an inline axis angle into (-90, 90] so stems/tops stay upright
  const normalizeUprightDeg = (deg) => {
    let a = ((deg % 360) + 360) % 360;
    if (a > 180) a -= 360;
    if (a > 90) a -= 180;
    if (a <= -90) a += 180;
    return Math.round(a * 10) / 10;
  };

  if (subType === 'End Cap' && outgoingDirs.length >= 1) {
    // Base SVG has pipe stub on left (180°) and cap closing on right (0°).
    // Point the left stub toward the incoming pipe direction: rot = incoming - 180°
    const incoming = outgoingDirs[0].angleDeg;
    return Math.round((incoming - 180) * 10) / 10;
  }

  if (subType === 'Reducer' && outgoingDirs.length >= 2) {
    // Base SVG narrows toward right (0°). Point toward the smaller-diameter pipe if different.
    const sorted = [...outgoingDirs].sort((a, b) => a.diameter - b.diameter);
    if (sorted[0].diameter < sorted[sorted.length - 1].diameter) {
      return Math.round(sorted[0].angleDeg * 10) / 10;
    }
  }

  if (subType === 'Bend / Elbow' && outgoingDirs.length >= 2) {
    // Base SVG has arms pointing Down (+90°) and Right (0°), bisector at +45°.
    const a1 = (outgoingDirs[0].angleDeg * Math.PI) / 180;
    const a2 = (outgoingDirs[1].angleDeg * Math.PI) / 180;
    const bx = Math.cos(a1) + Math.cos(a2);
    const by = Math.sin(a1) + Math.sin(a2);
    if (Math.hypot(bx, by) > 0.2) {
      const targetBisector = (Math.atan2(by, bx) * 180) / Math.PI;
      return Math.round((targetBisector - 45) * 10) / 10;
    }
  }

  if (subType === 'Tee' && outgoingDirs.length >= 3) {
    // Find the two most collinear arms (main run) and point the 3rd branch (base SVG branch = +90° Down)
    let bestPair = [0, 1];
    let bestCollinearity = -1;
    for (let i = 0; i < outgoingDirs.length; i++) {
      for (let j = i + 1; j < outgoingDirs.length; j++) {
        const diff = Math.abs(outgoingDirs[i].angleDeg - outgoingDirs[j].angleDeg) % 360;
        const distFrom180 = Math.abs(diff - 180);
        const score = 180 - distFrom180;
        if (score > bestCollinearity) {
          bestCollinearity = score;
          bestPair = [i, j];
        }
      }
    }
    const branchIdx = outgoingDirs.findIndex((_, idx) => idx !== bestPair[0] && idx !== bestPair[1]);
    if (branchIdx >= 0) {
      return Math.round((outgoingDirs[branchIdx].angleDeg - 90) * 10) / 10;
    }
  }

  if (bestSegAngle !== null) {
    if (subType === 'Check Valve') {
      // Preserve flow direction along pipe segment
      return Math.round(bestSegAngle * 10) / 10;
    }
    return normalizeUprightDeg(bestSegAngle);
  }

  return 0;
}

/**
 * Returns static pixel dimensions for map L.divIcon so accessory icons
 * stay compact and static even when zoomed far out.
 */
export function getAccessoryMapIconMetrics(category) {
  const isFacility = category === 'Fasilitas Utama';
  const visualSize = isFacility ? 18 : 15;
  const hitSize = isFacility ? 20 : 18;
  return {
    visualSize,
    iconSize: [hitSize, hitSize],
    iconAnchor: [hitSize / 2, hitSize / 2],
  };
}

/**
 * Builds static-sized HTML string for Leaflet L.divIcon shaped to the accessory's symbol.
 */
export function buildAccessoryMapIconHtml(
  acc,
  { isSelected = false, isEraserHover = false, rotationDeg = 0, opacity = 1 } = {}
) {
  const { visualSize, iconSize } = getAccessoryMapIconMetrics(acc.category);
  const svgInner = getAccessorySymbolInnerSvg(acc.category, acc.sub_type);
  const isIssue =
    acc.condition === 'Rusak / Bocor' || acc.condition === 'Perlu Perawatan / Macet';
  const issueColor = acc.condition === 'Rusak / Bocor' ? '#ef4444' : '#f59e0b';
  const isClosedValve = acc.category === 'Valve' && acc.valve_status === 'Tertutup';

  const filterShadow = isEraserHover
    ? 'drop-shadow(0 0 3px rgba(239,68,68,0.95)) drop-shadow(0 1px 2px rgba(15,23,42,0.45))'
    : isSelected
      ? 'drop-shadow(0 0 3px rgba(14,165,233,0.95)) drop-shadow(0 1px 2px rgba(15,23,42,0.45))'
      : 'drop-shadow(0 1px 2px rgba(15,23,42,0.42))';

  return `
    <div class="pdam-acc-marker" style="
      position: relative;
      width: ${iconSize[0]}px;
      height: ${iconSize[1]}px;
      display: flex;
      align-items: center;
      justify-content: center;
      opacity: ${opacity};
      pointer-events: auto;
    ">
      <svg
        width="${visualSize}"
        height="${visualSize}"
        viewBox="0 0 24 24"
        style="
          display: block;
          overflow: visible;
          filter: ${filterShadow};
          transform: rotate(${rotationDeg}deg)${isSelected ? ' scale(1.12)' : ''};
        "
      >
        ${svgInner}
      </svg>
      ${
        isIssue
          ? `<span style="
              position: absolute;
              top: -1px;
              right: -1px;
              width: 6px;
              height: 6px;
              border-radius: 9999px;
              background: ${issueColor};
              border: 1px solid #ffffff;
              box-shadow: 0 1px 2px rgba(0,0,0,0.3);
            "></span>`
          : isClosedValve
            ? `<span title="Valve Tertutup" style="
                position: absolute;
                bottom: -1px;
                right: -1px;
                width: 6px;
                height: 6px;
                border-radius: 9999px;
                background: #0f172a;
                border: 1px solid #ffffff;
              "></span>`
            : ''
      }
    </div>
  `;
}

/**
 * Reusable React component for rendering the exact accessory SVG symbol
 * inside toolbars, legends, tables, sidebars, and modals.
 */
export function AccessorySymbol({
  category,
  subType,
  size = 16,
  color,
  className = '',
  title,
}) {
  const inner = getAccessorySymbolInnerSvg(category, subType, color);
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className={`shrink-0 overflow-visible ${className}`}
      style={{ filter: 'drop-shadow(0 0.5px 1px rgba(15,23,42,0.22))' }}
      aria-hidden={!title}
      role={title ? 'img' : undefined}
    >
      {title ? <title>{title}</title> : null}
      <g dangerouslySetInnerHTML={{ __html: inner }} />
    </svg>
  );
}
