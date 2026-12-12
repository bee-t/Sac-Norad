// 3D Map Print Engine for Sac-Norad (#map-3d)
// Zero-dependency browser-local geometry engine:
// - AWS Terrarium DEM real-world elevation decoder
// - OpenStreetMap Overpass buildings / roads / water fetcher (with multi-mirror failover)
// - Pure JS ear-clipping polygon triangulator for razor-sharp watertight extruded 3D buildings
// - Water carving, road embossing/engraving, optional museum frame border
// - Watertight manifold Binary .STL & .OBJ exporters + offline custom heightmap support

const EARTH_R = 6378137;
const DEG2RAD = Math.PI / 180;

export const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://lz4.overpass-api.de/api/interpreter',
];

export const MAP_PRESETS = [
  { id: 'munich', name: 'Munich Old Town', lat: 48.1372, lon: 11.5756, spanM: 900, zoom: 15, hint: 'Dense historic buildings + Isar/plazas' },
  { id: 'manhattan', name: 'Manhattan Midtown', lat: 40.7549, lon: -73.9840, spanM: 1100, zoom: 15, hint: 'Skyscrapers + avenue grid' },
  { id: 'matterhorn', name: 'Matterhorn Alps', lat: 45.9766, lon: 7.6586, spanM: 7500, zoom: 12, hint: 'Dramatic alpine peak elevation' },
  { id: 'sf', name: 'San Francisco Bay', lat: 37.8024, lon: -122.4058, spanM: 1400, zoom: 14, hint: 'Hills + Coit Tower + waterfront' },
  { id: 'grandcanyon', name: 'Grand Canyon', lat: 36.0998, lon: -112.1125, spanM: 12000, zoom: 11, hint: 'Deep carved canyon terrain' },
];

export function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

export function latLonToTileFloat(lat, lon, z) {
  const n = Math.pow(2, z);
  const latRad = clamp(lat, -85.0511, 85.0511) * DEG2RAD;
  const x = ((lon + 180) / 360) * n;
  const y = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  return { x, y };
}

export function tileFloatToLatLon(x, y, z) {
  const n = Math.pow(2, z);
  const lon = (x / n) * 360 - 180;
  const mercN = Math.PI - (2 * Math.PI * y) / n;
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(mercN) - Math.exp(-mercN)));
  return { lat, lon };
}

export function boundsFromCenter(lat, lon, spanMeters) {
  const half = Math.max(120, spanMeters) / 2;
  const dLat = (half / EARTH_R) / DEG2RAD;
  const cosLat = Math.max(0.12, Math.cos(lat * DEG2RAD));
  const dLon = (half / (EARTH_R * cosLat)) / DEG2RAD;
  return {
    south: clamp(lat - dLat, -85, 85),
    north: clamp(lat + dLat, -85, 85),
    west: lon - dLon,
    east: lon + dLon,
    centerLat: lat,
    centerLon: lon,
    spanMeters: half * 2,
  };
}

function loadCorsImage(url, timeoutMs = 9000) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = setTimeout(() => {
      img.onload = img.onerror = null;
      reject(new Error(`Timeout loading ${url}`));
    }, timeoutMs);
    img.onload = () => {
      clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      clearTimeout(timer);
      reject(new Error(`Failed loading ${url}`));
    };
    img.src = url;
  });
}

function pickElevationZoom(spanMeters) {
  if (spanMeters <= 1200) return 14;
  if (spanMeters <= 3200) return 13;
  if (spanMeters <= 8000) return 12;
  if (spanMeters <= 18000) return 11;
  return 10;
}

// Fetch AWS Open Data Terrarium elevation tiles (CORS *) and sample bilinear N x N meter heights
export async function fetchTerrainGrid(bounds, gridSize = 140, onProgress = null) {
  const z = pickElevationZoom(bounds.spanMeters);
  const nw = latLonToTileFloat(bounds.north, bounds.west, z);
  const se = latLonToTileFloat(bounds.south, bounds.east, z);

  const tx0 = Math.floor(nw.x);
  const ty0 = Math.floor(nw.y);
  const tx1 = Math.floor(se.x);
  const ty1 = Math.floor(se.y);
  const cols = Math.max(1, Math.min(5, tx1 - tx0 + 1));
  const rows = Math.max(1, Math.min(5, ty1 - ty0 + 1));
  const maxTile = (1 << z) - 1;

  const tileCanvas = document.createElement('canvas');
  tileCanvas.width = cols * 256;
  tileCanvas.height = rows * 256;
  const tctx = tileCanvas.getContext('2d', { willReadFrequently: true });
  tctx.fillStyle = 'rgb(128, 0, 0)'; // Terrarium 0m baseline
  tctx.fillRect(0, 0, tileCanvas.width, tileCanvas.height);

  const jobs = [];
  let loaded = 0;
  const total = cols * rows;
  for (let dy = 0; dy < rows; dy++) {
    for (let dx = 0; dx < cols; dx++) {
      const tx = ((tx0 + dx) % (1 << z) + (1 << z)) % (1 << z);
      const ty = clamp(ty0 + dy, 0, maxTile);
      const url = `https://elevation-tiles-prod.s3.amazonaws.com/terrarium/${z}/${tx}/${ty}.png`;
      jobs.push(
        loadCorsImage(url)
          .then((img) => {
            tctx.drawImage(img, dx * 256, dy * 256);
            loaded += 1;
            onProgress?.(`Loaded elevation tile ${loaded}/${total}`);
          })
          .catch(() => {
            // Leave 0m ocean/baseline on missing tile
          })
      );
    }
  }
  await Promise.all(jobs);

  const imgData = tctx.getImageData(0, 0, tileCanvas.width, tileCanvas.height).data;
  const cw = tileCanvas.width;
  const ch = tileCanvas.height;

  const samplePix = (px, py) => {
    const x0 = clamp(Math.floor(px), 0, cw - 1);
    const y0 = clamp(Math.floor(py), 0, ch - 1);
    const x1 = clamp(x0 + 1, 0, cw - 1);
    const y1 = clamp(y0 + 1, 0, ch - 1);
    const fx = px - x0;
    const fy = py - y0;
    const elevAt = (ix, iy) => {
      const o = (iy * cw + ix) * 4;
      return (imgData[o] * 256 + imgData[o + 1] + imgData[o + 2] / 256) - 32768;
    };
    const h00 = elevAt(x0, y0);
    const h10 = elevAt(x1, y0);
    const h01 = elevAt(x0, y1);
    const h11 = elevAt(x1, y1);
    return (h00 * (1 - fx) + h10 * fx) * (1 - fy) + (h01 * (1 - fx) + h11 * fx) * fy;
  };

  const heights = new Float32Array(gridSize * gridSize);
  let minElev = Infinity;
  let maxElev = -Infinity;

  for (let row = 0; row < gridSize; row++) {
    const v = row / (gridSize - 1);
    const lat = bounds.north - v * (bounds.north - bounds.south);
    const tfY = latLonToTileFloat(lat, bounds.west, z).y;
    const py = (tfY - ty0) * 256;
    for (let col = 0; col < gridSize; col++) {
      const u = col / (gridSize - 1);
      const lon = bounds.west + u * (bounds.east - bounds.west);
      const tfX = ((lon + 180) / 360) * (1 << z);
      const px = (tfX - tx0) * 256;
      const h = samplePix(px, py);
      heights[row * gridSize + col] = h;
      if (h < minElev) minElev = h;
      if (h > maxElev) maxElev = h;
    }
  }

  return {
    gridSize,
    heights,
    minElev: Number.isFinite(minElev) ? minElev : 0,
    maxElev: Number.isFinite(maxElev) ? maxElev : 0,
    tilesLoaded: loaded,
    zoomUsed: z,
  };
}

// Offline Custom Heightmap / Photo Relief decoder (100% browser-local, works with Wi-Fi off)
export async function heightmapFromImageFile(file, gridSize = 150) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = reject;
      im.src = url;
    });
    const c = document.createElement('canvas');
    c.width = gridSize;
    c.height = gridSize;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#000000';
    g.fillRect(0, 0, gridSize, gridSize);
    // Center-crop square cover so proportions stay crisp
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const sx = (img.naturalWidth - side) / 2;
    const sy = (img.naturalHeight - side) / 2;
    g.drawImage(img, sx, sy, side, side, 0, 0, gridSize, gridSize);
    const data = g.getImageData(0, 0, gridSize, gridSize).data;
    const heights = new Float32Array(gridSize * gridSize);
    let minElev = Infinity;
    let maxElev = -Infinity;
    for (let i = 0; i < gridSize * gridSize; i++) {
      const o = i * 4;
      const lum = (0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2]) / 255;
      const h = lum * 120; // map 0..255 brightness to 0..120m synthetic relief
      heights[i] = h;
      if (h < minElev) minElev = h;
      if (h > maxElev) maxElev = h;
    }
    return { gridSize, heights, minElev, maxElev, tilesLoaded: 1, zoomUsed: 0 };
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Parse OSM height tags into realistic meters
function parseBuildingHeightMeters(tags = {}) {
  const raw = tags.height || tags['building:height'];
  if (raw) {
    const s = String(raw).trim().toLowerCase();
    const num = parseFloat(s.replace(',', '.'));
    if (Number.isFinite(num) && num > 1) {
      if (s.includes('ft') || s.includes("'")) return clamp(num * 0.3048, 3, 550);
      return clamp(num, 3, 550);
    }
  }
  const levels = parseFloat(tags['building:levels']);
  if (Number.isFinite(levels) && levels > 0) {
    return clamp(levels * 3.3 + 1.2, 3.5, 450);
  }
  const btype = String(tags.building || '').toLowerCase();
  if (/cathedral|church|tower|skyscraper/.test(btype)) return 26;
  if (/apartments|commercial|office|hotel|hospital|university|public|civic/.test(btype)) return 16;
  if (/industrial|warehouse|retail|supermarket/.test(btype)) return 9.5;
  if (/house|detached|semidetached|bungalow|terrace|residential/.test(btype)) return 8.2;
  if (/garage|shed|kiosk|roof|hut/.test(btype)) return 3.8;
  return 11.5;
}

function classifyRoadWidthMeters(tags = {}, spanMeters = 1000) {
  if (tags.railway === 'rail' || tags.railway === 'light_rail') return 7;
  const hw = String(tags.highway || '').toLowerCase();
  if (/motorway|trunk/.test(hw)) return 16;
  if (/primary/.test(hw)) return 13;
  if (/secondary/.test(hw)) return 10.5;
  if (/tertiary/.test(hw)) return 8.5;
  if (/residential|unclassified|living_street/.test(hw)) return 6.5;
  if (/pedestrian|service/.test(hw)) return 4.6;
  if (spanMeters <= 1200 && /footway|path|cycleway|track/.test(hw)) return 2.4;
  return 0;
}

// Fetch OSM buildings, roads & water bodies inside bounds:
// 1) For city/neighborhood areas (<= 2.2 km), uses OpenStreetMap's fast official core REST API (/api/0.6/map.json)
//    which avoids Overpass rate limits and returns complete buildings + streets + water in ~1-2s.
// 2) For larger regions (or dense megacities exceeding OSM's 50k node limit), falls back to Overpass mirrors.
export async function fetchOsmFeatures(bounds, { includeBuildings = true, includeRoads = true, includeWater = true } = {}) {
  const s = bounds.south.toFixed(6);
  const w = bounds.west.toFixed(6);
  const n = bounds.north.toFixed(6);
  const e = bounds.east.toFixed(6);
  const bbox = `${s},${w},${n},${e}`;

  // Smart area guard: skip dense buildings above 3.6 km span so wide mountain prints stay fast
  const allowBuildings = includeBuildings && bounds.spanMeters <= 3600;
  const majorRoadsOnly = bounds.spanMeters > 4500;

  if (!allowBuildings && !includeRoads && !includeWater) {
    return { buildings: [], roads: [], waterPolys: [], waterLines: [], skippedBuildingsForScale: includeBuildings && !allowBuildings, warning: '' };
  }

  let json = null;
  let lastErr = null;

  // Path A: Official OpenStreetMap Core API (fast, CORS-enabled, zero Overpass queueing for <= 2.2 km)
  if (bounds.spanMeters <= 2200) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 12000);
    try {
      const osmUrl = `https://api.openstreetmap.org/api/0.6/map.json?bbox=${w},${s},${e},${n}`;
      const resp = await fetch(osmUrl, {
        headers: { Accept: 'application/json' },
        signal: ctrl.signal,
      });
      clearTimeout(timer);
      if (resp.ok) {
        const parsed = await resp.json();
        if (parsed && Array.isArray(parsed.elements)) {
          json = parsed;
        }
      } else {
        lastErr = new Error(`OSM API HTTP ${resp.status}`);
      }
    } catch (err) {
      clearTimeout(timer);
      lastErr = err;
    }
  }

  // Path B: Overpass mirrors for larger regions (> 2.2 km) or if OSM core API hit 50k node cap
  if (!json) {
    const clauses = [];
    if (allowBuildings) {
      clauses.push(`way["building"](${bbox});`);
    }
    if (includeRoads) {
      if (majorRoadsOnly) {
        clauses.push(`way["highway"~"^(motorway|trunk|primary|secondary)$"](${bbox});`);
      } else {
        clauses.push(`way["highway"~"^(motorway|trunk|primary|secondary|tertiary|residential|unclassified|pedestrian|living_street)$"](${bbox});`);
        clauses.push(`way["railway"~"^(rail|light_rail)$"](${bbox});`);
      }
    }
    if (includeWater) {
      clauses.push(`way["natural"="water"](${bbox});`);
      clauses.push(`way["waterway"~"^(river|canal|riverbank)$"](${bbox});`);
      clauses.push(`way["landuse"="reservoir"](${bbox});`);
    }

    const query = `[out:json][timeout:14];(${clauses.join('')});out body geom;`;
    for (const endpoint of OVERPASS_ENDPOINTS) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 11000);
      try {
        const resp = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
          body: `data=${encodeURIComponent(query)}`,
          signal: ctrl.signal,
        });
        clearTimeout(timer);
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const ct = resp.headers.get('content-type') || '';
        if (!ct.includes('json')) throw new Error('Non-JSON Overpass response');
        const parsed = await resp.json();
        if (parsed && Array.isArray(parsed.elements)) {
          json = parsed;
          break;
        }
      } catch (err) {
        clearTimeout(timer);
        lastErr = err;
      }
    }
  }

  if (!json || !Array.isArray(json.elements)) {
    return {
      buildings: [],
      roads: [],
      waterPolys: [],
      waterLines: [],
      skippedBuildingsForScale: includeBuildings && !allowBuildings,
      warning: lastErr ? 'OSM servers busy — generated terrain-only model (try again in a moment)' : '',
    };
  }

  // Index node coordinates if response came from official OSM /api/0.6/map.json
  const nodeMap = new Map();
  for (const el of json.elements) {
    if (el.type === 'node' && typeof el.lat === 'number' && typeof el.lon === 'number') {
      nodeMap.set(el.id, el);
    }
  }

  const toNorm = (pt) => [
    (pt.lon - bounds.west) / (bounds.east - bounds.west),
    (bounds.north - pt.lat) / (bounds.north - bounds.south),
  ];

  const buildings = [];
  const roads = [];
  const waterPolys = [];
  const waterLines = [];

  for (const el of json.elements) {
    if (el.type !== 'way') continue;
    const tags = el.tags || {};
    let rawCoords = null;
    if (Array.isArray(el.geometry) && el.geometry.length >= 2) {
      rawCoords = el.geometry;
    } else if (Array.isArray(el.nodes) && el.nodes.length >= 2 && nodeMap.size) {
      rawCoords = [];
      for (const nid of el.nodes) {
        const nd = nodeMap.get(nid);
        if (nd) rawCoords.push(nd);
      }
    }
    if (!rawCoords || rawCoords.length < 2) continue;
    const pts = rawCoords.map(toNorm);

    if (allowBuildings && (tags.building || tags['building:part']) && pts.length >= 4) {
      // Remove duplicate closing vertex
      const ring = pts.slice();
      const first = ring[0];
      const last = ring[ring.length - 1];
      if (Math.hypot(first[0] - last[0], first[1] - last[1]) < 1e-6) ring.pop();
      if (ring.length >= 3) {
        // Keep buildings whose centroid falls inside the selection crop (with tiny edge clearance)
        let cx = 0;
        let cy = 0;
        for (const p of ring) { cx += p[0]; cy += p[1]; }
        cx /= ring.length;
        cy /= ring.length;
        if (cx >= 0.01 && cx <= 0.99 && cy >= 0.01 && cy <= 0.99) {
          buildings.push({
            ring: ring.map(([x, y]) => [clamp(x, 0.008, 0.992), clamp(y, 0.008, 0.992)]),
            heightM: parseBuildingHeightMeters(tags),
          });
        }
      }
      continue;
    }

    if (includeWater && (tags.natural === 'water' || tags.landuse === 'reservoir' || tags.waterway === 'riverbank')) {
      if (pts.length >= 4) waterPolys.push(pts);
      continue;
    }

    if (includeWater && (tags.waterway === 'river' || tags.waterway === 'canal' || tags.waterway === 'stream')) {
      waterLines.push({ pts, widthM: tags.waterway === 'river' ? 26 : tags.waterway === 'canal' ? 16 : 6 });
      continue;
    }

    if (includeRoads) {
      const rw = classifyRoadWidthMeters(tags, bounds.spanMeters);
      if (rw > 0) {
        roads.push({ pts, widthM: rw });
      }
    }
  }

  return {
    buildings: buildings.slice(0, 1600),
    roads: roads.slice(0, 1400),
    waterPolys: waterPolys.slice(0, 300),
    waterLines: waterLines.slice(0, 300),
    skippedBuildingsForScale: includeBuildings && !allowBuildings,
    warning: '',
  };
}

// Synthetic Demo Terrain + City Block (used for offline testing & CI deterministic verification)
export function buildDemoMapData(gridSize = 96) {
  const heights = new Float32Array(gridSize * gridSize);
  let minElev = Infinity;
  let maxElev = -Infinity;
  for (let r = 0; r < gridSize; r++) {
    const v = r / (gridSize - 1);
    for (let c = 0; c < gridSize; c++) {
      const u = c / (gridSize - 1);
      const hill = 42 * Math.exp(-((u - 0.28) ** 2 + (v - 0.30) ** 2) / 0.09);
      const ridge = 24 * Math.sin(u * Math.PI * 1.6) * Math.cos(v * Math.PI * 1.2) + 28;
      const h = hill + ridge;
      heights[r * gridSize + c] = h;
      if (h < minElev) minElev = h;
      if (h > maxElev) maxElev = h;
    }
  }
  const buildings = [
    { ring: [[0.42, 0.42], [0.54, 0.42], [0.54, 0.52], [0.42, 0.52]], heightM: 32 },
    { ring: [[0.58, 0.40], [0.68, 0.40], [0.68, 0.54], [0.58, 0.54]], heightM: 48 },
    { ring: [[0.44, 0.58], [0.56, 0.58], [0.56, 0.68], [0.44, 0.68]], heightM: 20 },
    { ring: [[0.62, 0.60], [0.74, 0.60], [0.74, 0.70], [0.62, 0.70]], heightM: 26 },
  ];
  const roads = [
    { pts: [[0.05, 0.55], [0.95, 0.55]], widthM: 14 },
    { pts: [[0.56, 0.08], [0.56, 0.92]], widthM: 12 },
  ];
  const waterPolys = [
    [[0.12, 0.72], [0.35, 0.70], [0.38, 0.86], [0.14, 0.88]],
  ];
  return {
    bounds: boundsFromCenter(48.1372, 11.5756, 900),
    terrain: { gridSize, heights, minElev, maxElev, tilesLoaded: 1, zoomUsed: 14 },
    osm: { buildings, roads, waterPolys, waterLines: [], skippedBuildingsForScale: false, warning: '' },
  };
}

// =========================================================================
// Pure JS Ear-Clipping Polygon Triangulator (supports convex & concave rings)
// =========================================================================
function polygonSignedArea(pts) {
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    area += (a[0] * b[1] - b[0] * a[1]);
  }
  return area * 0.5;
}

function pointInTriangle2D(p, a, b, c) {
  const cross = (u, v, w) => (v[0] - u[0]) * (w[1] - u[1]) - (v[1] - u[1]) * (w[0] - u[0]);
  const d1 = cross(a, b, p);
  const d2 = cross(b, c, p);
  const d3 = cross(c, a, p);
  const hasNeg = (d1 < -1e-9) || (d2 < -1e-9) || (d3 < -1e-9);
  const hasPos = (d1 > 1e-9) || (d2 > 1e-9) || (d3 > 1e-9);
  return !(hasNeg && hasPos);
}

export function triangulatePolygon(rawRing) {
  // Deduplicate adjacent identical points
  const pts = [];
  for (let i = 0; i < rawRing.length; i++) {
    const p = rawRing[i];
    const prev = pts[pts.length - 1];
    if (!prev || Math.hypot(p[0] - prev[0], p[1] - prev[1]) > 1e-5) {
      pts.push([p[0], p[1]]);
    }
  }
  if (pts.length >= 2 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 1e-5) {
    pts.pop();
  }
  if (pts.length < 3) return { pts: [], indices: [] };

  // Normalize to counter-clockwise (positive area in standard XY where +X right, +Y up)
  if (polygonSignedArea(pts) < 0) pts.reverse();

  const idx = pts.map((_, i) => i);
  const triangles = [];
  let guard = pts.length * 4;

  while (idx.length > 3 && guard-- > 0) {
    let clipped = false;
    for (let i = 0; i < idx.length; i++) {
      const i0 = idx[(i - 1 + idx.length) % idx.length];
      const i1 = idx[i];
      const i2 = idx[(i + 1) % idx.length];
      const a = pts[i0];
      const b = pts[i1];
      const c = pts[i2];
      const cross = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      if (cross <= 1e-9) continue; // reflex or collinear

      let hasInside = false;
      for (let j = 0; j < idx.length; j++) {
        const k = idx[j];
        if (k === i0 || k === i1 || k === i2) continue;
        if (pointInTriangle2D(pts[k], a, b, c)) {
          hasInside = true;
          break;
        }
      }
      if (!hasInside) {
        triangles.push(i0, i1, i2);
        idx.splice(i, 1);
        clipped = true;
        break;
      }
    }
    if (!clipped) {
      // Degenerate/self-intersecting fallback: fan triangulate remaining vertices
      for (let i = 1; i < idx.length - 1; i++) {
        triangles.push(idx[0], idx[i], idx[i + 1]);
      }
      break;
    }
  }
  if (idx.length === 3) {
    triangles.push(idx[0], idx[1], idx[2]);
  }
  return { pts, indices: triangles };
}

// Rasterize roads & water polygons onto exact N x N masks aligned with terrain grid
function buildSurfaceFeatureMasks(gridSize, spanMeters, osm, { includeRoads, includeWater }) {
  const roadMask = new Uint8Array(gridSize * gridSize);
  const waterMask = new Uint8Array(gridSize * gridSize);
  if (!osm || (!includeRoads && !includeWater)) return { roadMask, waterMask };

  const pxPerMeter = gridSize / Math.max(100, spanMeters);

  if (includeWater && (osm.waterPolys?.length || osm.waterLines?.length)) {
    const wc = document.createElement('canvas');
    wc.width = gridSize;
    wc.height = gridSize;
    const wg = wc.getContext('2d', { willReadFrequently: true });
    wg.fillStyle = '#000';
    wg.fillRect(0, 0, gridSize, gridSize);
    wg.fillStyle = '#fff';
    wg.strokeStyle = '#fff';
    wg.lineCap = 'round';
    wg.lineJoin = 'round';

    for (const poly of osm.waterPolys || []) {
      if (poly.length < 3) continue;
      wg.beginPath();
      wg.moveTo(poly[0][0] * (gridSize - 1), poly[0][1] * (gridSize - 1));
      for (let i = 1; i < poly.length; i++) {
        wg.lineTo(poly[i][0] * (gridSize - 1), poly[i][1] * (gridSize - 1));
      }
      wg.closePath();
      wg.fill();
    }
    for (const line of osm.waterLines || []) {
      if (line.pts.length < 2) continue;
      wg.lineWidth = Math.max(1.8, line.widthM * pxPerMeter);
      wg.beginPath();
      wg.moveTo(line.pts[0][0] * (gridSize - 1), line.pts[0][1] * (gridSize - 1));
      for (let i = 1; i < line.pts.length; i++) {
        wg.lineTo(line.pts[i][0] * (gridSize - 1), line.pts[i][1] * (gridSize - 1));
      }
      wg.stroke();
    }
    const wData = wg.getImageData(0, 0, gridSize, gridSize).data;
    for (let i = 0; i < gridSize * gridSize; i++) waterMask[i] = wData[i * 4];
  }

  if (includeRoads && osm.roads?.length) {
    const rc = document.createElement('canvas');
    rc.width = gridSize;
    rc.height = gridSize;
    const rg = rc.getContext('2d', { willReadFrequently: true });
    rg.fillStyle = '#000';
    rg.fillRect(0, 0, gridSize, gridSize);
    rg.strokeStyle = '#fff';
    rg.lineCap = 'round';
    rg.lineJoin = 'round';

    for (const road of osm.roads) {
      if (road.pts.length < 2) continue;
      rg.lineWidth = Math.max(1.25, Math.min(5.5, road.widthM * pxPerMeter));
      rg.beginPath();
      rg.moveTo(road.pts[0][0] * (gridSize - 1), road.pts[0][1] * (gridSize - 1));
      for (let i = 1; i < road.pts.length; i++) {
        rg.lineTo(road.pts[i][0] * (gridSize - 1), road.pts[i][1] * (gridSize - 1));
      }
      rg.stroke();
    }
    const rData = rg.getImageData(0, 0, gridSize, gridSize).data;
    for (let i = 0; i < gridSize * gridSize; i++) roadMask[i] = rData[i * 4];
  }

  return { roadMask, waterMask };
}

// =========================================================================
// Build Watertight Manifold 3D Print Mesh (Terrain + Carved Water + Roads + 3D Buildings)
// Coordinate system: X right (0..printSizeMm), Y north (0..printSizeMm), Z up (0..totalHeightMm)
// =========================================================================
export function buildMap3dMesh({ terrain, osm, bounds, options = {} }) {
  const N = terrain.gridSize;
  const printSizeMm = clamp(Number(options.printSizeMm) || 120, 40, 240);
  const baseThickMm = clamp(Number(options.baseThickMm) || 3.5, 1.5, 15);
  const terrainExag = clamp(Number(options.terrainExag) || 1.6, 0, 6);
  const buildingScale = clamp(Number(options.buildingScale) || 1.25, 0.3, 4);
  const includeBuildings = options.includeBuildings !== false;
  const roadMode = options.roadMode || 'raised'; // 'raised' | 'engraved' | 'off'
  const includeWater = options.includeWater !== false;
  const museumFrame = Boolean(options.museumFrame);

  const spanMeters = Math.max(100, bounds?.spanMeters || 1000);
  const mmPerMeter = printSizeMm / spanMeters;

  const { roadMask, waterMask } = buildSurfaceFeatureMasks(N, spanMeters, osm, {
    includeRoads: roadMode !== 'off',
    includeWater,
  });

  // Compute physical Z height (in mm) for every grid vertex
  const zGrid = new Float32Array(N * N);
  const minElev = terrain.minElev;
  const maxElev = terrain.maxElev;
  const elevSpan = Math.max(0.01, maxElev - minElev);

  // If flat city terrain with natural span < 8m, keep subtle natural slope without blowing up noise
  const rawMaxReliefMm = elevSpan * mmPerMeter * terrainExag;
  // Cap extreme mountain spikes so print height stays reasonable while preserving dramatic peaks
  const reliefScale = rawMaxReliefMm > printSizeMm * 0.55
    ? (printSizeMm * 0.55) / elevSpan
    : mmPerMeter * terrainExag;

  const waterCarveMm = includeWater ? Math.min(1.3, Math.max(0.65, baseThickMm * 0.3)) : 0;
  const roadDeltaMm = roadMode === 'raised' ? 0.45 : roadMode === 'engraved' ? -0.35 : 0;
  const baseLiftMm = baseThickMm + waterCarveMm;

  let maxZ = baseLiftMm;

  for (let row = 0; row < N; row++) {
    for (let col = 0; col < N; col++) {
      const i = row * N + col;
      let z = baseLiftMm + (terrain.heights[i] - minElev) * reliefScale;
      const wVal = waterMask[i] / 255;
      const rVal = roadMask[i] / 255;
      if (wVal > 0.15) {
        z -= waterCarveMm * wVal;
      } else if (rVal > 0.2 && roadDeltaMm !== 0) {
        z += roadDeltaMm * rVal;
      }
      if (museumFrame && (row === 0 || row === N - 1 || col === 0 || col === N - 1 || row === 1 || row === N - 2 || col === 1 || col === N - 2)) {
        z += 1.4;
      }
      z = Math.max(1.2, z);
      zGrid[i] = z;
      if (z > maxZ) maxZ = z;
    }
  }

  // Helper to sample physical Z at normalized (u: 0..1 west->east, v: 0..1 north->south)
  const sampleZ = (u, v) => {
    const fx = clamp(u, 0, 1) * (N - 1);
    const fy = clamp(v, 0, 1) * (N - 1);
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const x1 = Math.min(N - 1, x0 + 1);
    const y1 = Math.min(N - 1, y0 + 1);
    const tx = fx - x0;
    const ty = fy - y0;
    const z00 = zGrid[y0 * N + x0];
    const z10 = zGrid[y0 * N + x1];
    const z01 = zGrid[y1 * N + x0];
    const z11 = zGrid[y1 * N + x1];
    return (z00 * (1 - tx) + z10 * tx) * (1 - ty) + (z01 * (1 - tx) + z11 * tx) * ty;
  };

  // Pre-calculate exact building geometry so we can allocate a single tight Float32Array
  const buildingPrisms = [];
  let buildingTriCount = 0;
  if (includeBuildings && osm?.buildings?.length) {
    for (const b of osm.buildings) {
      // Convert normalized (u, v) -> physical mm (x: 0..printSizeMm, y: 0..printSizeMm where +Y = north)
      const physRing = b.ring.map(([u, v]) => [u * printSizeMm, (1 - v) * printSizeMm]);
      const { pts, indices } = triangulatePolygon(physRing);
      if (pts.length < 3 || indices.length < 3) continue;

      let minTerZ = Infinity;
      let sumTerZ = 0;
      for (const [px, py] of pts) {
        const tz = sampleZ(px / printSizeMm, 1 - py / printSizeMm);
        if (tz < minTerZ) minTerZ = tz;
        sumTerZ += tz;
      }
      const avgTerZ = sumTerZ / pts.length;
      const bHeightMm = Math.max(0.85, b.heightM * mmPerMeter * buildingScale);
      const bottomZ = Math.max(0.4, minTerZ - 1.0); // Embed firmly into sloped terrain (zero floating buildings!)
      const topZ = avgTerZ + bHeightMm;
      if (topZ > maxZ) maxZ = topZ;

      const capTris = indices.length / 3;
      const wallTris = pts.length * 2;
      buildingTriCount += capTris * 2 + wallTris;
      buildingPrisms.push({ pts, indices, bottomZ, topZ });
    }
  }

  // Exact triangle count for closed terrain manifold:
  // Top: 2*(N-1)*(N-1) | Bottom: 2*(N-1)*(N-1) (or 2 huge triangles? Better: edge-matched 4 walls + 2 bottom tris = watertight!)
  // Actually matching perimeter vertices on walls + fan/grid bottom:
  // Top = 2*(N-1)*(N-1), 4 Walls = 4 * 2 * (N-1), Bottom = 2*(N-1)*(N-1) -> 100% shared-edge manifold!
  const terrainTopTris = 2 * (N - 1) * (N - 1);
  const wallTris = 8 * (N - 1);
  const bottomTris = 2 * (N - 1) * (N - 1);
  const totalTris = terrainTopTris + wallTris + bottomTris + buildingTriCount;

  const positions = new Float32Array(totalTris * 9);
  const normals = new Float32Array(totalTris * 9);
  const colors = new Float32Array(totalTris * 9); // per-vertex RGB tint for Topo / Feature preview mode
  let ptr = 0;

  const pushTri = (ax, ay, az, bx, by, bz, cx, cy, cz, cr, cg, cb) => {
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;

    positions[ptr] = ax; positions[ptr + 1] = ay; positions[ptr + 2] = az;
    positions[ptr + 3] = bx; positions[ptr + 4] = by; positions[ptr + 5] = bz;
    positions[ptr + 6] = cx; positions[ptr + 7] = cy; positions[ptr + 8] = cz;

    normals[ptr] = nx; normals[ptr + 1] = ny; normals[ptr + 2] = nz;
    normals[ptr + 3] = nx; normals[ptr + 4] = ny; normals[ptr + 5] = nz;
    normals[ptr + 6] = nx; normals[ptr + 7] = ny; normals[ptr + 8] = nz;

    colors[ptr] = cr; colors[ptr + 1] = cg; colors[ptr + 2] = cb;
    colors[ptr + 3] = cr; colors[ptr + 4] = cg; colors[ptr + 5] = cb;
    colors[ptr + 6] = cr; colors[ptr + 7] = cg; colors[ptr + 8] = cb;
    ptr += 9;
  };

  const stepMm = printSizeMm / (N - 1);
  const xAt = (c) => c * stepMm;
  const yAt = (r) => (N - 1 - r) * stepMm; // row 0 = north (+Y = printSizeMm), row N-1 = south (Y = 0)

  const cellTint = (r, c) => {
    const idx = r * N + c;
    if (waterMask[idx] > 40) return [0.22, 0.56, 0.88]; // Water blue
    if (roadMask[idx] > 50 && roadMode !== 'off') return [0.76, 0.77, 0.80]; // Road light slate
    const hNorm = clamp((zGrid[idx] - baseLiftMm) / Math.max(1, maxZ - baseLiftMm), 0, 1);
    return [0.34 + hNorm * 0.52, 0.56 + hNorm * 0.34, 0.38 + hNorm * 0.48]; // Topo green -> alpine snow
  };

  // 1. Terrain Top Surface (CCW looking down from +Z)
  for (let r = 0; r < N - 1; r++) {
    const y0 = yAt(r);
    const y1 = yAt(r + 1);
    for (let c = 0; c < N - 1; c++) {
      const x0 = xAt(c);
      const x1 = xAt(c + 1);
      const z00 = zGrid[r * N + c];
      const z10 = zGrid[r * N + (c + 1)];
      const z01 = zGrid[(r + 1) * N + c];
      const z11 = zGrid[(r + 1) * N + (c + 1)];
      const [tr, tg, tb] = cellTint(r, c);
      // (x0, y0) is NW, (x1, y0) is NE, (x0, y1) is SW, (x1, y1) is SE -> y0 > y1
      pushTri(x0, y0, z00, x0, y1, z01, x1, y1, z11, tr, tg, tb);
      pushTri(x0, y0, z00, x1, y1, z11, x1, y0, z10, tr, tg, tb);
    }
  }

  // 2. Terrain Bottom Baseplate (z = 0, outward normal = -Z)
  for (let r = 0; r < N - 1; r++) {
    const y0 = yAt(r);
    const y1 = yAt(r + 1);
    for (let c = 0; c < N - 1; c++) {
      const x0 = xAt(c);
      const x1 = xAt(c + 1);
      pushTri(x0, y0, 0, x1, y1, 0, x0, y1, 0, 0.48, 0.50, 0.54);
      pushTri(x0, y0, 0, x1, y0, 0, x1, y1, 0, 0.48, 0.50, 0.54);
    }
  }

  // 3. Four Vertical Perimeter Walls (strictly outward normals)
  // North edge (r = 0, y = printSizeMm, outward = +Y)
  for (let c = 0; c < N - 1; c++) {
    const x0 = xAt(c), x1 = xAt(c + 1), y = yAt(0);
    const z0 = zGrid[c], z1 = zGrid[c + 1];
    pushTri(x0, y, z0, x1, y, z1, x1, y, 0, 0.52, 0.54, 0.58);
    pushTri(x0, y, z0, x1, y, 0, x0, y, 0, 0.52, 0.54, 0.58);
  }
  // South edge (r = N-1, y = 0, outward = -Y)
  for (let c = 0; c < N - 1; c++) {
    const x0 = xAt(c), x1 = xAt(c + 1), y = yAt(N - 1);
    const z0 = zGrid[(N - 1) * N + c], z1 = zGrid[(N - 1) * N + c + 1];
    pushTri(x0, y, z0, x1, y, 0, x1, y, z1, 0.52, 0.54, 0.58);
    pushTri(x0, y, z0, x0, y, 0, x1, y, 0, 0.52, 0.54, 0.58);
  }
  // West edge (c = 0, x = 0, outward = -X)
  for (let r = 0; r < N - 1; r++) {
    const y0 = yAt(r), y1 = yAt(r + 1), x = 0;
    const z0 = zGrid[r * N], z1 = zGrid[(r + 1) * N];
    pushTri(x, y0, z0, x, y1, 0, x, y1, z1, 0.50, 0.52, 0.56);
    pushTri(x, y0, z0, x, y0, 0, x, y1, 0, 0.50, 0.52, 0.56);
  }
  // East edge (c = N-1, x = printSizeMm, outward = +X)
  for (let r = 0; r < N - 1; r++) {
    const y0 = yAt(r), y1 = yAt(r + 1), x = printSizeMm;
    const z0 = zGrid[r * N + (N - 1)], z1 = zGrid[(r + 1) * N + (N - 1)];
    pushTri(x, y0, z0, x, y1, z1, x, y1, 0, 0.50, 0.52, 0.56);
    pushTri(x, y0, z0, x, y1, 0, x, y0, 0, 0.50, 0.52, 0.56);
  }

  // 4. Watertight Extruded 3D Vector Buildings (CCW roof + outward walls + CW bottom cap)
  for (const bp of buildingPrisms) {
    const { pts, indices, bottomZ, topZ } = bp;
    const br = 0.92, bg = 0.89, bb = 0.84; // Architectural limestone/ivory tint for Topo mode
    // Roof cap (+Z)
    for (let i = 0; i < indices.length; i += 3) {
      const a = pts[indices[i]], b = pts[indices[i + 1]], c = pts[indices[i + 2]];
      pushTri(a[0], a[1], topZ, b[0], b[1], topZ, c[0], c[1], topZ, br, bg, bb);
    }
    // Bottom cap (-Z)
    for (let i = 0; i < indices.length; i += 3) {
      const a = pts[indices[i]], b = pts[indices[i + 1]], c = pts[indices[i + 2]];
      pushTri(a[0], a[1], bottomZ, c[0], c[1], bottomZ, b[0], b[1], bottomZ, br * 0.85, bg * 0.85, bb * 0.85);
    }
    // Side walls (CCW ring -> outward normal is right-hand of edge a->b)
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      pushTri(a[0], a[1], bottomZ, b[0], b[1], bottomZ, b[0], b[1], topZ, br * 0.94, bg * 0.94, bb * 0.94);
      pushTri(a[0], a[1], bottomZ, b[0], b[1], topZ, a[0], a[1], topZ, br * 0.94, bg * 0.94, bb * 0.94);
    }
  }

  const finalTris = ptr / 9;
  const trimmedPos = ptr === positions.length ? positions : positions.subarray(0, ptr);
  const trimmedNorm = ptr === normals.length ? normals : normals.subarray(0, ptr);
  const trimmedCol = ptr === colors.length ? colors : colors.subarray(0, ptr);

  // Rough filament weight estimate (mm^3 -> cm^3 @ 22% infill + walls ~ 0.36 g/cm^3 effective PLA)
  let avgZ = 0;
  for (let i = 0; i < zGrid.length; i++) avgZ += zGrid[i];
  avgZ /= zGrid.length;
  const volCm3 = (printSizeMm * printSizeMm * avgZ) / 1000;
  const estGramsPla = Math.max(4, Math.round(volCm3 * 0.42 + buildingPrisms.length * 0.04));

  return {
    positions: trimmedPos,
    normals: trimmedNorm,
    colors: trimmedCol,
    zGrid,
    gridSize: N,
    stats: {
      widthMm: printSizeMm,
      depthMm: printSizeMm,
      heightMm: Number(maxZ.toFixed(1)),
      triangles: finalTris,
      stlBytes: 84 + finalTris * 50,
      estGramsPla,
      minElevM: Math.round(minElev),
      maxElevM: Math.round(maxElev),
      buildingCount: buildingPrisms.length,
      roadCount: roadMode === 'off' ? 0 : (osm?.roads?.length || 0),
      waterCount: includeWater ? ((osm?.waterPolys?.length || 0) + (osm?.waterLines?.length || 0)) : 0,
    },
  };
}

// =========================================================================
// Binary .STL Exporter (Watertight, PrusaSlicer / Bambu Studio / Cura ready)
// =========================================================================
export function exportBinaryStl(mesh, label = 'Sac-Norad 3D Map Print') {
  const pos = mesh.positions;
  const norm = mesh.normals;
  const triCount = Math.floor(pos.length / 9);
  const buf = new ArrayBuffer(84 + triCount * 50);
  const view = new DataView(buf);

  const headerStr = `${label} — sac-norad.net (units: mm)`.slice(0, 79);
  for (let i = 0; i < headerStr.length; i++) {
    view.setUint8(i, headerStr.charCodeAt(i) & 0x7f);
  }
  view.setUint32(80, triCount, true);

  let off = 84;
  for (let t = 0; t < triCount; t++) {
    const p = t * 9;
    // Facet normal
    view.setFloat32(off, norm[p], true);
    view.setFloat32(off + 4, norm[p + 1], true);
    view.setFloat32(off + 8, norm[p + 2], true);
    // Vertex 1
    view.setFloat32(off + 12, pos[p], true);
    view.setFloat32(off + 16, pos[p + 1], true);
    view.setFloat32(off + 20, pos[p + 2], true);
    // Vertex 2
    view.setFloat32(off + 24, pos[p + 3], true);
    view.setFloat32(off + 28, pos[p + 4], true);
    view.setFloat32(off + 32, pos[p + 5], true);
    // Vertex 3
    view.setFloat32(off + 36, pos[p + 6], true);
    view.setFloat32(off + 40, pos[p + 7], true);
    view.setFloat32(off + 44, pos[p + 8], true);
    // Attribute byte count
    view.setUint16(off + 48, 0, true);
    off += 50;
  }

  return new Blob([buf], { type: 'model/stl' });
}

// Wavefront .OBJ Exporter (for Blender, Fusion 360, Cinema 4D)
export function exportWavefrontObj(mesh, label = 'sac_norad_map_3d') {
  const pos = mesh.positions;
  const triCount = Math.floor(pos.length / 9);
  const lines = [`# ${label} — generated locally by Sac-Norad (sac-norad.net) in millimeters`, `o ${label}`];
  for (let t = 0; t < triCount; t++) {
    const p = t * 9;
    lines.push(`v ${pos[p].toFixed(3)} ${pos[p + 1].toFixed(3)} ${pos[p + 2].toFixed(3)}`);
    lines.push(`v ${pos[p + 3].toFixed(3)} ${pos[p + 4].toFixed(3)} ${pos[p + 5].toFixed(3)}`);
    lines.push(`v ${pos[p + 6].toFixed(3)} ${pos[p + 7].toFixed(3)} ${pos[p + 8].toFixed(3)}`);
  }
  for (let t = 0; t < triCount; t++) {
    const base = t * 3 + 1;
    lines.push(`f ${base} ${base + 1} ${base + 2}`);
  }
  return new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
}

// Export grayscale 16-bit-style Heightmap PNG
export async function exportHeightmapPng(mesh) {
  const N = mesh.gridSize;
  const z = mesh.zGrid;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i < z.length; i++) {
    if (z[i] < minZ) minZ = z[i];
    if (z[i] > maxZ) maxZ = z[i];
  }
  const span = Math.max(0.001, maxZ - minZ);
  const c = document.createElement('canvas');
  c.width = N;
  c.height = N;
  const g = c.getContext('2d');
  const img = g.createImageData(N, N);
  for (let i = 0; i < N * N; i++) {
    const v = Math.round(((z[i] - minZ) / span) * 255);
    img.data[i * 4] = v;
    img.data[i * 4 + 1] = v;
    img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return new Promise((resolve) => c.toBlob(resolve, 'image/png'));
}
