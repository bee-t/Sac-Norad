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

function parseRoofSpec(tags = {}, totalHeightM = 11.5) {
  const rs = String(tags['roof:shape'] || '').toLowerCase();
  const btype = String(tags.building || '').toLowerCase();
  let shape = 'flat';
  if (/pyramidal|cone|spire/.test(rs) || (!rs && /church|cathedral|tower|chapel/.test(btype))) {
    shape = 'pyramidal';
  } else if (/dome|onion|round/.test(rs)) {
    shape = 'dome';
  } else if (/gabled|hipped|pitched|saltbox/.test(rs)) {
    shape = 'gabled';
  }
  const rawRh = parseFloat(String(tags['roof:height'] || '').replace(',', '.'));
  const roofH = Number.isFinite(rawRh) && rawRh > 0.5
    ? clamp(rawRh, 0.8, totalHeightM * 0.55)
    : shape === 'pyramidal' ? clamp(totalHeightM * 0.34, 2.2, 16)
    : shape === 'dome' ? clamp(totalHeightM * 0.28, 2.0, 12)
    : shape === 'gabled' ? clamp(totalHeightM * 0.24, 1.8, 7)
    : 0;
  return { roofShape: shape, roofHeightM: roofH };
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
        // Keep any building whose bounding box intersects the [0..1] crop (exact Sutherland-Hodgman clipping happens during mesh build!)
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (const p of ring) {
          if (p[0] < minX) minX = p[0];
          if (p[0] > maxX) maxX = p[0];
          if (p[1] < minY) minY = p[1];
          if (p[1] > maxY) maxY = p[1];
        }
        if (maxX > 0.002 && minX < 0.998 && maxY > 0.002 && minY < 0.998) {
          const heightM = parseBuildingHeightMeters(tags);
          const { roofShape, roofHeightM } = parseRoofSpec(tags, heightM);
          buildings.push({ ring, heightM, roofShape, roofHeightM });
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
    { ring: [[0.42, 0.42], [0.54, 0.42], [0.54, 0.52], [0.42, 0.52]], heightM: 32, roofShape: 'gabled', roofHeightM: 6 },
    { ring: [[0.58, 0.40], [0.68, 0.40], [0.68, 0.54], [0.58, 0.54]], heightM: 48, roofShape: 'pyramidal', roofHeightM: 12 },
    { ring: [[0.44, 0.58], [0.56, 0.58], [0.56, 0.68], [0.44, 0.68]], heightM: 20, roofShape: 'flat', roofHeightM: 0 },
    { ring: [[0.62, 0.60], [0.74, 0.60], [0.74, 0.70], [0.62, 0.70]], heightM: 26, roofShape: 'dome', roofHeightM: 7 },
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

// =========================================================================
// Tile Shape Geometry & Sutherland-Hodgman Convex Polygon Clipping
// =========================================================================
export function getTileClipPolygon(shape, printSizeMm, insetMm = 0) {
  const S = printSizeMm;
  const cx = S / 2;
  const cy = S / 2;
  const r = Math.max(4, S / 2 - insetMm);
  if (shape === 'circle') {
    const segs = 72;
    const poly = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      poly.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
    }
    return poly;
  }
  if (shape === 'hexagon') {
    const poly = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2; // flat-top / symmetric 6-gon
      poly.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
    }
    return poly;
  }
  const m = clamp(insetMm, 0, S * 0.25);
  return [[m, m], [S - m, m], [S - m, S - m], [m, S - m]];
}

// Exact perimeter vertices for polar terrain mesh (72 sectors -> smooth circle OR exact 6-corner hexagon)
function getPolarPerimeter(shape, printSizeMm) {
  const S = printSizeMm;
  const cx = S / 2;
  const cy = S / 2;
  const R = S / 2;
  const out = [];
  if (shape === 'hexagon') {
    const verts = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      verts.push([cx + R * Math.cos(a), cy + R * Math.sin(a)]);
    }
    const sub = 14; // 6 * 14 = 84 perimeter segments hitting all 6 hex corners exactly
    for (let i = 0; i < 6; i++) {
      const a = verts[i];
      const b = verts[(i + 1) % 6];
      for (let k = 0; k < sub; k++) {
        const t = k / sub;
        out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      }
    }
    return out;
  }
  const segs = 84;
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    out.push([cx + R * Math.cos(a), cy + R * Math.sin(a)]);
  }
  return out;
}

// Sutherland-Hodgman polygon clipper (subject against CCW convex clipPoly)
export function clipPolygonConvex(subjectPoly, clipPoly) {
  if (!subjectPoly || subjectPoly.length < 3 || !clipPoly || clipPoly.length < 3) return [];
  let output = subjectPoly.slice();
  if (polygonSignedArea(output) < 0) output.reverse();

  const isInside = (p, a, b) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) >= -1e-7;
  const intersect = (p1, p2, a, b) => {
    const dx1 = p2[0] - p1[0], dy1 = p2[1] - p1[1];
    const dx2 = b[0] - a[0], dy2 = b[1] - a[1];
    const denom = dx1 * dy2 - dy1 * dx2;
    if (Math.abs(denom) < 1e-10) return p2;
    const t = ((a[0] - p1[0]) * dy2 - (a[1] - p1[1]) * dx2) / denom;
    return [p1[0] + t * dx1, p1[1] + t * dy1];
  };

  for (let i = 0; i < clipPoly.length; i++) {
    const a = clipPoly[i];
    const b = clipPoly[(i + 1) % clipPoly.length];
    const input = output;
    output = [];
    if (!input.length) break;
    let s = input[input.length - 1];
    for (const e of input) {
      const eIn = isInside(e, a, b);
      const sIn = isInside(s, a, b);
      if (eIn) {
        if (!sIn) output.push(intersect(s, e, a, b));
        output.push(e);
      } else if (sIn) {
        output.push(intersect(s, e, a, b));
      }
      s = e;
    }
  }
  return output;
}

function pointInConvexPoly(px, py, poly) {
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    if ((b[0] - a[0]) * (py - a[1]) - (b[1] - a[1]) * (px - a[0]) < -1e-6) return false;
  }
  return true;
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
  const shape = options.shape === 'circle' || options.shape === 'hexagon' ? options.shape : 'square';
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

  const rawMaxReliefMm = elevSpan * mmPerMeter * terrainExag;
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
      if (shape === 'square' && museumFrame && (row === 0 || row === N - 1 || col === 0 || col === N - 1 || row === 1 || row === N - 2 || col === 1 || col === N - 2)) {
        z += 1.4;
      }
      z = Math.max(1.2, z);
      zGrid[i] = z;
      if (z > maxZ) maxZ = z;
    }
  }

  // Helper to sample physical Z & feature masks at normalized (u: 0..1 west->east, v: 0..1 north->south)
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

  const sampleMask = (mask, u, v) => {
    const ix = clamp(Math.round(u * (N - 1)), 0, N - 1);
    const iy = clamp(Math.round(v * (N - 1)), 0, N - 1);
    return mask[iy * N + ix];
  };

  // Exact convex clipping boundary for flush architectural section-cuts
  const tileClipPoly = getTileClipPolygon(shape, printSizeMm, museumFrame ? 1.8 : 0.15);

  // Pre-calculate clipped 3D building prisms + iconic roofs (pyramidal / dome / gabled / flat)
  const buildingPrisms = [];
  if (includeBuildings && osm?.buildings?.length) {
    for (const b of osm.buildings) {
      const physRing = b.ring.map(([u, v]) => [u * printSizeMm, (1 - v) * printSizeMm]);
      const clipped = clipPolygonConvex(physRing, tileClipPoly);
      if (clipped.length < 3) continue;
      if (Math.abs(polygonSignedArea(clipped)) < 0.25) continue; // skip microscopic clipped slivers (<0.25 mm^2)
      const { pts, indices } = triangulatePolygon(clipped);
      if (pts.length < 3 || indices.length < 3) continue;

      let minTerZ = Infinity;
      let sumTerZ = 0;
      let cx = 0;
      let cy = 0;
      for (const [px, py] of pts) {
        const tz = sampleZ(px / printSizeMm, 1 - py / printSizeMm);
        if (tz < minTerZ) minTerZ = tz;
        sumTerZ += tz;
        cx += px;
        cy += py;
      }
      cx /= pts.length;
      cy /= pts.length;
      const avgTerZ = sumTerZ / pts.length;
      const bHeightMm = Math.max(0.85, b.heightM * mmPerMeter * buildingScale);
      const bottomZ = Math.max(0.4, minTerZ - 1.0);
      const topZ = avgTerZ + bHeightMm;
      const roofShape = b.roofShape || 'flat';
      const roofH = roofShape !== 'flat' && b.roofHeightM > 0
        ? clamp(b.roofHeightM * mmPerMeter * buildingScale, 0.5, bHeightMm * 0.55)
        : 0;
      const eaveZ = roofH > 0 ? Math.max(avgTerZ + 0.5, topZ - roofH) : topZ;
      if (topZ > maxZ) maxZ = topZ;

      buildingPrisms.push({ pts, indices, bottomZ, eaveZ, topZ, roofShape, cx, cy });
    }
  }

  // Dynamic array builder for clean multi-layer packing (terrain, buildings, optional AMS water & road solids)
  const makeLayerBuilder = () => {
    const pos = [];
    const norm = [];
    const col = [];
    return {
      pos,
      norm,
      col,
      pushTri(ax, ay, az, bx, by, bz, cx, cy, cz, cr, cg, cb) {
        const ux = bx - ax, uy = by - ay, uz = bz - az;
        const vx = cx - ax, vy = cy - ay, vz = cz - az;
        let nx = uy * vz - uz * vy;
        let ny = uz * vx - ux * vz;
        let nz = ux * vy - uy * vx;
        const len = Math.hypot(nx, ny, nz) || 1;
        nx /= len; ny /= len; nz /= len;
        pos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
        norm.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
        col.push(cr, cg, cb, cr, cg, cb, cr, cg, cb);
      },
    };
  };

  const terrainBuf = makeLayerBuilder();
  const buildingBuf = makeLayerBuilder();
  const waterLayerBuf = makeLayerBuilder();
  const roadLayerBuf = makeLayerBuilder();

  const tintAtNorm = (u, v, zVal) => {
    if (sampleMask(waterMask, u, v) > 40) return [0.22, 0.56, 0.88];
    if (sampleMask(roadMask, u, v) > 50 && roadMode !== 'off') return [0.76, 0.77, 0.80];
    const hNorm = clamp((zVal - baseLiftMm) / Math.max(1, maxZ - baseLiftMm), 0, 1);
    return [0.34 + hNorm * 0.52, 0.56 + hNorm * 0.34, 0.38 + hNorm * 0.48];
  };

  // =========================================================================
  // 1. Watertight Terrain Manifold (Square Grid OR Polar Circle/Hexagon)
  // =========================================================================
  if (shape === 'square') {
    const stepMm = printSizeMm / (N - 1);
    const xAt = (c) => c * stepMm;
    const yAt = (r) => (N - 1 - r) * stepMm;

    for (let r = 0; r < N - 1; r++) {
      const y0 = yAt(r), y1 = yAt(r + 1);
      for (let c = 0; c < N - 1; c++) {
        const x0 = xAt(c), x1 = xAt(c + 1);
        const z00 = zGrid[r * N + c];
        const z10 = zGrid[r * N + (c + 1)];
        const z01 = zGrid[(r + 1) * N + c];
        const z11 = zGrid[(r + 1) * N + (c + 1)];
        const [tr, tg, tb] = tintAtNorm(c / (N - 1), r / (N - 1), z00);
        terrainBuf.pushTri(x0, y0, z00, x0, y1, z01, x1, y1, z11, tr, tg, tb);
        terrainBuf.pushTri(x0, y0, z00, x1, y1, z11, x1, y0, z10, tr, tg, tb);
        // Bottom baseplate (z = 0, -Z normal)
        terrainBuf.pushTri(x0, y0, 0, x1, y1, 0, x0, y1, 0, 0.48, 0.50, 0.54);
        terrainBuf.pushTri(x0, y0, 0, x1, y0, 0, x1, y1, 0, 0.48, 0.50, 0.54);
      }
    }
    // Four vertical walls
    for (let c = 0; c < N - 1; c++) {
      const x0 = xAt(c), x1 = xAt(c + 1);
      // North (+Y)
      terrainBuf.pushTri(x0, printSizeMm, zGrid[c], x1, printSizeMm, zGrid[c + 1], x1, printSizeMm, 0, 0.52, 0.54, 0.58);
      terrainBuf.pushTri(x0, printSizeMm, zGrid[c], x1, printSizeMm, 0, x0, printSizeMm, 0, 0.52, 0.54, 0.58);
      // South (-Y)
      const s0 = zGrid[(N - 1) * N + c], s1 = zGrid[(N - 1) * N + c + 1];
      terrainBuf.pushTri(x0, 0, s0, x1, 0, 0, x1, 0, s1, 0.52, 0.54, 0.58);
      terrainBuf.pushTri(x0, 0, s0, x0, 0, 0, x1, 0, 0, 0.52, 0.54, 0.58);
    }
    for (let r = 0; r < N - 1; r++) {
      const y0 = yAt(r), y1 = yAt(r + 1);
      // West (-X)
      const w0 = zGrid[r * N], w1 = zGrid[(r + 1) * N];
      terrainBuf.pushTri(0, y0, w0, 0, y1, 0, 0, y1, w1, 0.50, 0.52, 0.56);
      terrainBuf.pushTri(0, y0, w0, 0, y0, 0, 0, y1, 0, 0.50, 0.52, 0.56);
      // East (+X)
      const e0 = zGrid[r * N + (N - 1)], e1 = zGrid[(r + 1) * N + (N - 1)];
      terrainBuf.pushTri(printSizeMm, y0, e0, printSizeMm, y1, e1, printSizeMm, y1, 0, 0.50, 0.52, 0.56);
      terrainBuf.pushTri(printSizeMm, y0, e0, printSizeMm, y1, 0, printSizeMm, y0, 0, 0.50, 0.52, 0.56);
    }
  } else {
    // Polar Radial Watertight Manifold for smooth Circle Coaster or razor-sharp 6-corner Hexagon!
    const perim = getPolarPerimeter(shape, printSizeMm);
    const S = perim.length;
    const rings = clamp(Math.round(N * 0.45), 24, 72);
    const cx = printSizeMm / 2;
    const cy = printSizeMm / 2;
    const zCenter = sampleZ(0.5, 0.5);

    const ringPts = [];
    for (let r = 1; r <= rings; r++) {
      const frac = r / rings;
      const isRim = museumFrame && r >= rings - 1;
      const row = new Array(S);
      for (let s = 0; s < S; s++) {
        const px = cx + (perim[s][0] - cx) * frac;
        const py = cy + (perim[s][1] - cy) * frac;
        const u = px / printSizeMm;
        const v = 1 - py / printSizeMm;
        let pz = sampleZ(u, v);
        if (isRim) pz += 1.4;
        row[s] = [px, py, pz, u, v];
      }
      ringPts.push(row);
    }

    // Center fan (top +Z, bottom -Z)
    const r0 = ringPts[0];
    for (let s = 0; s < S; s++) {
      const a = r0[s];
      const b = r0[(s + 1) % S];
      const [tr, tg, tb] = tintAtNorm(a[3], a[4], a[2]);
      terrainBuf.pushTri(cx, cy, zCenter, a[0], a[1], a[2], b[0], b[1], b[2], tr, tg, tb);
      terrainBuf.pushTri(cx, cy, 0, b[0], b[1], 0, a[0], a[1], 0, 0.48, 0.50, 0.54);
    }

    // Concentric rings (top +Z, bottom -Z)
    for (let r = 0; r < rings - 1; r++) {
      const inner = ringPts[r];
      const outer = ringPts[r + 1];
      for (let s = 0; s < S; s++) {
        const sNext = (s + 1) % S;
        const i0 = inner[s], i1 = inner[sNext];
        const o0 = outer[s], o1 = outer[sNext];
        const [tr, tg, tb] = tintAtNorm(o0[3], o0[4], o0[2]);
        terrainBuf.pushTri(i0[0], i0[1], i0[2], o0[0], o0[1], o0[2], o1[0], o1[1], o1[2], tr, tg, tb);
        terrainBuf.pushTri(i0[0], i0[1], i0[2], o1[0], o1[1], o1[2], i1[0], i1[1], i1[2], tr, tg, tb);
        // Bottom cap (-Z)
        terrainBuf.pushTri(i0[0], i0[1], 0, o1[0], o1[1], 0, o0[0], o0[1], 0, 0.48, 0.50, 0.54);
        terrainBuf.pushTri(i0[0], i0[1], 0, i1[0], i1[1], 0, o1[0], o1[1], 0, 0.48, 0.50, 0.54);
      }
    }

    // Outer perimeter vertical skirt (outward normals)
    const outer = ringPts[rings - 1];
    for (let s = 0; s < S; s++) {
      const a = outer[s];
      const b = outer[(s + 1) % S];
      terrainBuf.pushTri(a[0], a[1], 0, b[0], b[1], 0, b[0], b[1], b[2], 0.52, 0.54, 0.58);
      terrainBuf.pushTri(a[0], a[1], 0, b[0], b[1], b[2], a[0], a[1], a[2], 0.52, 0.54, 0.58);
    }
  }

  // =========================================================================
  // 2. Watertight Extruded 3D Vector Buildings + Iconic Roofs (Flush Clipped!)
  // =========================================================================
  for (const bp of buildingPrisms) {
    const { pts, indices, bottomZ, eaveZ, topZ, roofShape, cx, cy } = bp;
    const br = 0.92, bg = 0.89, bb = 0.84;

    // Bottom cap (-Z)
    for (let i = 0; i < indices.length; i += 3) {
      const a = pts[indices[i]], b = pts[indices[i + 1]], c = pts[indices[i + 2]];
      buildingBuf.pushTri(a[0], a[1], bottomZ, c[0], c[1], bottomZ, b[0], b[1], bottomZ, br * 0.85, bg * 0.85, bb * 0.85);
    }
    // Vertical walls up to eaveZ (CCW ring -> outward normal)
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      buildingBuf.pushTri(a[0], a[1], bottomZ, b[0], b[1], bottomZ, b[0], b[1], eaveZ, br * 0.94, bg * 0.94, bb * 0.94);
      buildingBuf.pushTri(a[0], a[1], bottomZ, b[0], b[1], eaveZ, a[0], a[1], eaveZ, br * 0.94, bg * 0.94, bb * 0.94);
    }

    // Iconic Roof Cap (Pyramidal / Dome / Gabled / Flat — all closed & watertight!)
    const canPeak = topZ > eaveZ + 0.15 && pts.length <= 16;
    if (canPeak && roofShape === 'pyramidal') {
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        buildingBuf.pushTri(a[0], a[1], eaveZ, b[0], b[1], eaveZ, cx, cy, topZ, br * 0.98, bg * 0.94, bb * 0.88);
      }
    } else if (canPeak && roofShape === 'dome') {
      const midZ = eaveZ + (topZ - eaveZ) * 0.62;
      const midPts = pts.map(([px, py]) => [cx + (px - cx) * 0.56, cy + (py - cy) * 0.56]);
      for (let i = 0; i < pts.length; i++) {
        const j = (i + 1) % pts.length;
        const a = pts[i], b = pts[j], ma = midPts[i], mb = midPts[j];
        buildingBuf.pushTri(a[0], a[1], eaveZ, b[0], b[1], eaveZ, mb[0], mb[1], midZ, br * 0.96, bg * 0.92, bb * 0.86);
        buildingBuf.pushTri(a[0], a[1], eaveZ, mb[0], mb[1], midZ, ma[0], ma[1], midZ, br * 0.96, bg * 0.92, bb * 0.86);
        buildingBuf.pushTri(ma[0], ma[1], midZ, mb[0], mb[1], midZ, cx, cy, topZ, br, bg * 0.96, bb * 0.90);
      }
    } else if (canPeak && roofShape === 'gabled') {
      // Subtle inset hipped/gabled ridge ring along building footprint
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const [px, py] of pts) {
        if (px < minX) minX = px; if (px > maxX) maxX = px;
        if (py < minY) minY = py; if (py > maxY) maxY = py;
      }
      const wideX = (maxX - minX) >= (maxY - minY);
      const ridgePts = pts.map(([px, py]) => (
        wideX ? [cx + (px - cx) * 0.68, cy] : [cx, cy + (py - cy) * 0.68]
      ));
      for (let i = 0; i < pts.length; i++) {
        const j = (i + 1) % pts.length;
        const a = pts[i], b = pts[j], ra = ridgePts[i], rb = ridgePts[j];
        buildingBuf.pushTri(a[0], a[1], eaveZ, b[0], b[1], eaveZ, rb[0], rb[1], topZ, br * 0.96, bg * 0.91, bb * 0.85);
        buildingBuf.pushTri(a[0], a[1], eaveZ, rb[0], rb[1], topZ, ra[0], ra[1], topZ, br * 0.96, bg * 0.91, bb * 0.85);
      }
    } else {
      // Standard ear-clipped flat roof (+Z)
      for (let i = 0; i < indices.length; i += 3) {
        const a = pts[indices[i]], b = pts[indices[i + 1]], c = pts[indices[i + 2]];
        buildingBuf.pushTri(a[0], a[1], eaveZ, b[0], b[1], eaveZ, c[0], c[1], eaveZ, br, bg, bb);
      }
    }
  }

  // =========================================================================
  // 3. Dedicated Aligned Multi-Color Water & Road Solid Volumes (for AMS/MMU .ZIP)
  // =========================================================================
  const pushBoxSolid = (buf, x0, y0, x1, y1, zBot, zTop, cr, cg, cb) => {
    // Top (+Z) & Bottom (-Z)
    buf.pushTri(x0, y0, zTop, x1, y0, zTop, x1, y1, zTop, cr, cg, cb);
    buf.pushTri(x0, y0, zTop, x1, y1, zTop, x0, y1, zTop, cr, cg, cb);
    buf.pushTri(x0, y0, zBot, x1, y1, zBot, x1, y0, zBot, cr, cg, cb);
    buf.pushTri(x0, y0, zBot, x0, y1, zBot, x1, y1, zBot, cr, cg, cb);
    // 4 Sides
    buf.pushTri(x0, y0, zBot, x1, y0, zBot, x1, y0, zTop, cr, cg, cb);
    buf.pushTri(x0, y0, zBot, x1, y0, zTop, x0, y0, zTop, cr, cg, cb);
    buf.pushTri(x1, y0, zBot, x1, y1, zBot, x1, y1, zTop, cr, cg, cb);
    buf.pushTri(x1, y0, zBot, x1, y1, zTop, x1, y0, zTop, cr, cg, cb);
    buf.pushTri(x1, y1, zBot, x0, y1, zBot, x0, y1, zTop, cr, cg, cb);
    buf.pushTri(x1, y1, zBot, x0, y1, zTop, x1, y1, zTop, cr, cg, cb);
    buf.pushTri(x0, y1, zBot, x0, y0, zBot, x0, y0, zTop, cr, cg, cb);
    buf.pushTri(x0, y1, zBot, x0, y0, zTop, x0, y1, zTop, cr, cg, cb);
  };

  if (includeWater && (osm?.waterPolys?.length || osm?.waterLines?.length)) {
    const stepMm = printSizeMm / (N - 1);
    for (let r = 0; r < N - 1; r += 2) {
      const yTop = (N - 1 - r) * stepMm;
      const yBot = Math.max(0, yTop - stepMm * 2);
      for (let c = 0; c < N - 1; c += 2) {
        if (waterMask[r * N + c] < 90) continue;
        const x0 = c * stepMm;
        const x1 = Math.min(printSizeMm, x0 + stepMm * 2);
        const mx = (x0 + x1) * 0.5;
        const my = (yTop + yBot) * 0.5;
        if (!pointInConvexPoly(mx, my, tileClipPoly)) continue;
        const zSurf = zGrid[r * N + c];
        pushBoxSolid(waterLayerBuf, x0, yBot, x1, yTop, Math.max(0.4, zSurf - 0.6), zSurf + 0.35, 0.22, 0.56, 0.88);
      }
    }
  }

  if (roadMode !== 'off' && osm?.roads?.length) {
    const pxPerMm = 1 / mmPerMeter;
    for (const road of osm.roads) {
      const halfW = clamp((road.widthM / pxPerMm) * 0.5, 0.32, 1.8);
      for (let i = 0; i < road.pts.length - 1; i++) {
        const ax = road.pts[i][0] * printSizeMm;
        const ay = (1 - road.pts[i][1]) * printSizeMm;
        const bx = road.pts[i + 1][0] * printSizeMm;
        const by = (1 - road.pts[i + 1][1]) * printSizeMm;
        const mx = (ax + bx) * 0.5;
        const my = (ay + by) * 0.5;
        if (!pointInConvexPoly(mx, my, tileClipPoly)) continue;
        const dx = bx - ax, dy = by - ay;
        const len = Math.hypot(dx, dy);
        if (len < 0.2) continue;
        const nx = (-dy / len) * halfW;
        const ny = (dx / len) * halfW;
        const segPoly = clipPolygonConvex([
          [ax + nx, ay + ny],
          [ax - nx, ay - ny],
          [bx - nx, by - ny],
          [bx + nx, by + ny],
        ], tileClipPoly);
        if (segPoly.length < 3) continue;
        const { pts: rp, indices: ri } = triangulatePolygon(segPoly);
        if (rp.length < 3 || ri.length < 3) continue;
        const zBase = sampleZ(mx / printSizeMm, 1 - my / printSizeMm);
        const zBot = Math.max(0.4, zBase - 0.55);
        const zTop = zBase + 0.48;
        for (let k = 0; k < ri.length; k += 3) {
          const p0 = rp[ri[k]], p1 = rp[ri[k + 1]], p2 = rp[ri[k + 2]];
          roadLayerBuf.pushTri(p0[0], p0[1], zTop, p1[0], p1[1], zTop, p2[0], p2[1], zTop, 0.25, 0.27, 0.30);
          roadLayerBuf.pushTri(p0[0], p0[1], zBot, p2[0], p2[1], zBot, p1[0], p1[1], zBot, 0.25, 0.27, 0.30);
        }
        for (let k = 0; k < rp.length; k++) {
          const p0 = rp[k], p1 = rp[(k + 1) % rp.length];
          roadLayerBuf.pushTri(p0[0], p0[1], zBot, p1[0], p1[1], zBot, p1[0], p1[1], zTop, 0.25, 0.27, 0.30);
          roadLayerBuf.pushTri(p0[0], p0[1], zBot, p1[0], p1[1], zTop, p0[0], p0[1], zTop, 0.25, 0.27, 0.30);
        }
      }
    }
  }

  // Pack unified single-color STL arrays (terrain + buildings) + keep separated AMS layer arrays
  const totalFloats = terrainBuf.pos.length + buildingBuf.pos.length;
  const positions = new Float32Array(totalFloats);
  const normals = new Float32Array(totalFloats);
  const colors = new Float32Array(totalFloats);

  positions.set(terrainBuf.pos, 0);
  positions.set(buildingBuf.pos, terrainBuf.pos.length);
  normals.set(terrainBuf.norm, 0);
  normals.set(buildingBuf.norm, terrainBuf.norm.length);
  colors.set(terrainBuf.col, 0);
  colors.set(buildingBuf.col, terrainBuf.col.length);

  const finalTris = totalFloats / 9;

  // Filament weight estimate adjusted for tile shape area (circle = pi/4, hexagon = ~0.65)
  const areaFactor = shape === 'circle' ? 0.785 : shape === 'hexagon' ? 0.65 : 1.0;
  let avgZ = 0;
  for (let i = 0; i < zGrid.length; i++) avgZ += zGrid[i];
  avgZ /= zGrid.length;
  const volCm3 = (printSizeMm * printSizeMm * areaFactor * avgZ) / 1000;
  const estGramsPla = Math.max(4, Math.round(volCm3 * 0.42 + buildingPrisms.length * 0.04));

  return {
    positions,
    normals,
    colors,
    layers: {
      terrain: { positions: new Float32Array(terrainBuf.pos), normals: new Float32Array(terrainBuf.norm) },
      buildings: { positions: new Float32Array(buildingBuf.pos), normals: new Float32Array(buildingBuf.norm) },
      water: { positions: new Float32Array(waterLayerBuf.pos), normals: new Float32Array(waterLayerBuf.norm) },
      roads: { positions: new Float32Array(roadLayerBuf.pos), normals: new Float32Array(roadLayerBuf.norm) },
    },
    zGrid,
    gridSize: N,
    stats: {
      shape,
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

// Multi-Color AMS / MMU 3D Print Pack (.ZIP of aligned watertight per-layer .STL files)
export async function exportMultiColorZip(mesh, placeSlug, JSZipCtor) {
  const zip = new JSZipCtor();
  const layers = mesh.layers || {};
  const included = [];

  if (layers.terrain?.positions?.length >= 9) {
    const b = exportBinaryStl(layers.terrain, `${placeSlug} - 01 Terrain Base`);
    zip.file(`${placeSlug}_01_terrain_base.stl`, b);
    included.push(`- ${placeSlug}_01_terrain_base.stl (Base & Terrain — e.g. Slate / Sage / Wood PLA)`);
  }
  if (layers.buildings?.positions?.length >= 9) {
    const b = exportBinaryStl(layers.buildings, `${placeSlug} - 02 Buildings`);
    zip.file(`${placeSlug}_02_buildings.stl`, b);
    included.push(`- ${placeSlug}_02_buildings.stl (3D Extruded Buildings — e.g. Matte White PLA)`);
  }
  if (layers.water?.positions?.length >= 9) {
    const b = exportBinaryStl(layers.water, `${placeSlug} - 03 Water`);
    zip.file(`${placeSlug}_03_water.stl`, b);
    included.push(`- ${placeSlug}_03_water.stl (Rivers & Lakes — e.g. Ocean Blue / Translucent PLA)`);
  }
  if (layers.roads?.positions?.length >= 9) {
    const b = exportBinaryStl(layers.roads, `${placeSlug} - 04 Roads`);
    zip.file(`${placeSlug}_04_roads.stl`, b);
    included.push(`- ${placeSlug}_04_roads.stl (Streets & Highways — e.g. Charcoal / Matte Black PLA)`);
  }

  const readme = [
    `Sac-Norad 3D Map Print — Multi-Color AMS / MMU Pack`,
    `Generated locally at https://sac-norad.net/#map-3d`,
    ``,
    `Model: ${placeSlug} (${mesh.stats.shape} · ${mesh.stats.widthMm} x ${mesh.stats.depthMm} x ${mesh.stats.heightMm} mm)`,
    ``,
    `Files included (all share the exact same millimeter origin):`,
    ...included,
    ``,
    `How to print in Multi-Color (Bambu Studio / OrcaSlicer / PrusaSlicer):`,
    `1. Select all .stl files in this ZIP together and drag them onto the build plate at once.`,
    `2. When asked "Load these files as a single object with multiple parts?", click YES.`,
    `3. In the Objects tab, assign your desired filament color to each part and slice!`,
  ].join('\n');

  zip.file('README_MULTICOLOR_PRINT.txt', readme);
  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
  return { blob, layerCount: included.length };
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
