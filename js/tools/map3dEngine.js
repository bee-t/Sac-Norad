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
  { id: 'munich', name: 'Munich Old Town', lat: 48.1372, lon: 11.5756, spanM: 600, zoom: 16, hint: 'Dense historic buildings + plazas' },
  { id: 'paderborn', name: 'Paderborn', lat: 51.70541, lon: 8.78455, spanM: 300, zoom: 17, hint: 'Intimate European gabled neighborhood block' },
  { id: 'manhattan', name: 'Manhattan Midtown', lat: 40.7549, lon: -73.9840, spanM: 1000, zoom: 15, hint: 'Skyscrapers + avenue grid' },
  { id: 'matterhorn', name: 'Matterhorn Alps', lat: 45.9766, lon: 7.6586, spanM: 7500, zoom: 12, hint: 'Dramatic alpine peak elevation' },
  { id: 'sf', name: 'San Francisco Bay', lat: 37.8024, lon: -122.4058, spanM: 1200, zoom: 15, hint: 'Hills + Coit Tower + waterfront' },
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

function parseRoofSpec(tags = {}, totalHeightM = 11.5, spanMeters = 1000) {
  const rs = String(tags['roof:shape'] || '').toLowerCase();
  const btype = String(tags.building || '').toLowerCase();
  let shape = 'flat';
  if (rs === 'flat') {
    shape = 'flat';
  } else if (/pyramidal|cone|spire/.test(rs) || (!rs && /church|cathedral|tower|chapel/.test(btype))) {
    shape = 'pyramidal';
  } else if (/dome|onion|round/.test(rs)) {
    shape = 'dome';
  } else if (/gabled|hipped|pitched|saltbox|half-hipped/.test(rs)) {
    shape = 'gabled';
  } else if (
    !rs &&
    spanMeters <= 1800 &&
    totalHeightM >= 5.5 &&
    totalHeightM <= 18 &&
    !/industrial|warehouse|retail|supermarket|garage|shed|kiosk|roof|skyscraper|commercial|office/.test(btype)
  ) {
    // Architectural diorama auto-gable for low/mid-rise residential & historic buildings
    shape = 'gabled';
  }
  const rawRh = parseFloat(String(tags['roof:height'] || '').replace(',', '.'));
  const roofH = Number.isFinite(rawRh) && rawRh > 0.5
    ? clamp(rawRh, 0.8, totalHeightM * 0.55)
    : shape === 'pyramidal' ? clamp(totalHeightM * 0.34, 2.2, 16)
    : shape === 'dome' ? clamp(totalHeightM * 0.28, 2.0, 12)
    : shape === 'gabled' ? clamp(totalHeightM * 0.30, 2.2, 6.5)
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
export async function fetchOsmFeatures(bounds, { includeBuildings = true, includeRoads = true, includeWater = true, includeAiBuildings = true } = {}) {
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
    if (bounds.spanMeters <= 2500) {
      clauses.push(`way["leisure"~"^(park|garden|playground|pitch|common)$"](${bbox});`);
      clauses.push(`way["landuse"~"^(grass|meadow|forest|recreation_ground|village_green|cemetery)$"](${bbox});`);
      clauses.push(`way["natural"~"^(wood|grassland)$"](${bbox});`);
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
      parkPolys: [],
      trees: [],
      skippedBuildingsForScale: includeBuildings && !allowBuildings,
      warning: lastErr ? 'OSM servers busy — generated terrain-only model (try again in a moment)' : '',
    };
  }

  // Index node coordinates if response came from official OSM /api/0.6/map.json
  const nodeMap = new Map();
  const toNorm = (pt) => [
    (pt.lon - bounds.west) / (bounds.east - bounds.west),
    (bounds.north - pt.lat) / (bounds.north - bounds.south),
  ];

  const trees = [];
  for (const el of json.elements) {
    if (el.type === 'node' && typeof el.lat === 'number' && typeof el.lon === 'number') {
      nodeMap.set(el.id, el);
      if (el.tags && el.tags.natural === 'tree') {
        const [u, v] = toNorm(el);
        if (u > 0.02 && u < 0.98 && v > 0.02 && v < 0.98) {
          trees.push([u, v]);
        }
      }
    }
  }

  const buildings = [];
  const roads = [];
  const waterPolys = [];
  const waterLines = [];
  const parkPolys = [];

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
          const { roofShape, roofHeightM } = parseRoofSpec(tags, heightM, bounds.spanMeters);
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

    if (
      pts.length >= 4 &&
      (/^(park|garden|playground|pitch|common)$/.test(tags.leisure || '') ||
        /^(grass|meadow|forest|recreation_ground|village_green|cemetery)$/.test(tags.landuse || '') ||
        /^(wood|grassland)$/.test(tags.natural || ''))
    ) {
      parkPolys.push(pts);
      continue;
    }

    if (includeRoads) {
      const rw = classifyRoadWidthMeters(tags, bounds.spanMeters);
      if (rw > 0) {
        roads.push({ pts, widthM: rw });
      }
    }
  }

  const osmBuildings = buildings.slice(0, 1600);
  let aiAdded = 0;
  if (allowBuildings && includeAiBuildings) {
    try {
      const aiBuildings = await fetchVidaAiBuildingsForBounds(bounds, osmBuildings, Math.max(0, 2200 - osmBuildings.length));
      if (aiBuildings.length) {
        osmBuildings.push(...aiBuildings);
        aiAdded = aiBuildings.length;
      }
    } catch {
      // Graceful offline/timeout fallback — keep OSM buildings intact
    }
  }

  return {
    buildings: osmBuildings,
    aiBuildingCount: aiAdded,
    roads: roads.slice(0, 1400),
    waterPolys: waterPolys.slice(0, 300),
    waterLines: waterLines.slice(0, 300),
    parkPolys: parkPolys.slice(0, 350),
    trees: trees.slice(0, 260),
    skippedBuildingsForScale: includeBuildings && !allowBuildings,
    warning: '',
  };
}

let vidaSlicerPm = null;
const VIDA_SLICER_URL = 'https://data.source.coop/vida/google-microsoft-open-buildings/pmtiles/go_ms_building_footprints.pmtiles';

function pointInRing2d(px, py, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1];
    const xj = ring[j][0], yj = ring[j][1];
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

async function fetchVidaAiBuildingsForBounds(bounds, existingBuildings, maxAdd = 1600) {
  if (!maxAdd || maxAdd <= 0) return [];
  const [{ PMTiles }, { VectorTile, classifyRings }, { PbfReader }] = await Promise.all([
    import('https://esm.sh/pmtiles@4.5.0'),
    import('https://esm.sh/@mapbox/vector-tile@3.0.0'),
    import('https://esm.sh/pbf@5.2.1'),
  ]);
  if (!vidaSlicerPm) vidaSlicerPm = new PMTiles(VIDA_SLICER_URL);

  const z = bounds.spanMeters <= 1050 ? 15 : bounds.spanMeters <= 2400 ? 14 : 13;
  const nw = latLonToTileFloat(bounds.north, bounds.west, z);
  const se = latLonToTileFloat(bounds.south, bounds.east, z);
  const tiles = [];
  const maxTile = (1 << z) - 1;
  for (let tx = Math.floor(nw.x); tx <= Math.floor(se.x); tx++) {
    for (let ty = Math.max(0, Math.floor(nw.y)); ty <= Math.min(maxTile, Math.floor(se.y)); ty++) {
      tiles.push({ x: tx, y: ty });
    }
  }
  if (!tiles.length || tiles.length > 16) return [];

  // Index existing OSM buildings in normalized [0..1] 24x24 grid for fast overlap skip
  const grid = new Map();
  const gCell = 24;
  const addRec = (ring) => {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, sx = 0, sy = 0;
    for (const p of ring) {
      if (p[0] < minX) minX = p[0];
      if (p[0] > maxX) maxX = p[0];
      if (p[1] < minY) minY = p[1];
      if (p[1] > maxY) maxY = p[1];
      sx += p[0]; sy += p[1];
    }
    const rec = { ring, minX, maxX, minY, maxY, cx: sx / ring.length, cy: sy / ring.length };
    for (let gx = Math.max(0, Math.floor(minX * gCell)); gx <= Math.min(gCell, Math.floor(maxX * gCell)); gx++) {
      for (let gy = Math.max(0, Math.floor(minY * gCell)); gy <= Math.min(gCell, Math.floor(maxY * gCell)); gy++) {
        const k = gx * 64 + gy;
        const arr = grid.get(k);
        if (arr) arr.push(rec);
        else grid.set(k, [rec]);
      }
    }
  };
  for (const b of existingBuildings) {
    if (b?.ring?.length >= 3) addRec(b.ring);
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5500);
  const fetched = [];
  try {
    await Promise.all(tiles.map(async (t) => {
      const wx = ((t.x % (1 << z)) + (1 << z)) % (1 << z);
      const res = await vidaSlicerPm.getZxy(z, wx, t.y, ctrl.signal);
      if (res?.data) fetched.push({ x: t.x, y: t.y, bytes: new Uint8Array(res.data) });
    }));
  } finally {
    clearTimeout(timer);
  }

  const lat = bounds.centerLat;
  const lon = bounds.centerLon;
  const flatRegion = (lat > 10 && lat < 37 && lon > -18 && lon < 88) || (lat > 14 && lat < 25.8 && lon > -115 && lon < -88);
  const lonSpan = Math.max(1e-7, bounds.east - bounds.west);
  const latSpan = Math.max(1e-7, bounds.north - bounds.south);
  const added = [];

  for (const tile of fetched) {
    if (added.length >= maxAdd) break;
    const vt = new VectorTile(new PbfReader(tile.bytes));
    const layer = vt.layers.building_footprints || vt.layers.building;
    if (!layer?.length) continue;
    const ext = layer.extent || 4096;

    for (let i = 0; i < layer.length && added.length < maxAdd; i++) {
      const feat = layer.feature(i);
      const pr = feat.properties || {};
      if (pr.confidence != null && Number(pr.confidence) < 0.7) continue;
      const areaM = Number(pr.area_in_meters) || 0;
      if (areaM > 0 && areaM < 10) continue;

      const polys = classifyRings(feat.loadGeometry());
      for (const poly of polys) {
        if (!poly.length || poly[0].length < 4) continue;
        const outer = poly[0];
        const ring = [];
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, sx = 0, sy = 0;
        for (let k = 0; k < outer.length - 1; k++) {
          const ll = tileFloatToLatLon(tile.x + outer[k].x / ext, tile.y + outer[k].y / ext, z);
          const u = (ll.lon - bounds.west) / lonSpan;
          const v = (bounds.north - ll.lat) / latSpan;
          if (u < minX) minX = u; if (u > maxX) maxX = u;
          if (v < minY) minY = v; if (v > maxY) maxY = v;
          sx += u; sy += v;
          ring.push([u, v]);
        }
        if (ring.length < 3 || maxX <= 0.002 || minX >= 0.998 || maxY <= 0.002 || minY >= 0.998) continue;
        const cx = sx / ring.length;
        const cy = sy / ring.length;

        let overlaps = false;
        if (grid.size) {
          for (let gx = Math.max(0, Math.floor(minX * gCell)); gx <= Math.min(gCell, Math.floor(maxX * gCell)) && !overlaps; gx++) {
            for (let gy = Math.max(0, Math.floor(minY * gCell)); gy <= Math.min(gCell, Math.floor(maxY * gCell)) && !overlaps; gy++) {
              const arr = grid.get(gx * 64 + gy);
              if (!arr) continue;
              for (const rec of arr) {
                if (maxX < rec.minX || minX > rec.maxX || maxY < rec.minY || minY > rec.maxY) continue;
                if (pointInRing2d(cx, cy, rec.ring) || pointInRing2d(rec.cx, rec.cy, ring)) {
                  overlaps = true;
                  break;
                }
              }
            }
          }
        }
        if (overlaps) continue;

        const seed = Math.abs(Math.sin(cx * 129.898 + cy * 782.33) * 43758.5453) % 1;
        const heightM = areaM > 0 && areaM < 45
          ? 3.4 + seed * 1.4
          : areaM > 220
            ? 6.8 + seed * 6.5
            : 4.8 + seed * 3.8;
        const roofShape = flatRegion ? 'flat' : (heightM <= 12 && bounds.spanMeters <= 1800 ? 'gabled' : 'flat');
        const roofHeightM = roofShape === 'gabled' ? clamp(heightM * 0.28, 1.8, 4.5) : 0;
        added.push({ ring, heightM, roofShape, roofHeightM });
        if (added.length >= maxAdd) break;
      }
    }
  }
  return added;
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
  const parkPolys = [
    [[0.14, 0.14], [0.36, 0.14], [0.38, 0.34], [0.16, 0.36]],
    [[0.74, 0.72], [0.90, 0.72], [0.90, 0.88], [0.74, 0.88]],
  ];
  const trees = [
    [0.20, 0.20], [0.27, 0.24], [0.32, 0.19], [0.23, 0.30],
    [0.79, 0.78], [0.85, 0.82], [0.82, 0.75],
    [0.40, 0.50], [0.60, 0.58], [0.70, 0.45],
  ];
  return {
    bounds: boundsFromCenter(51.70541, 8.78455, 350),
    terrain: { gridSize, heights, minElev, maxElev, tilesLoaded: 1, zoomUsed: 14 },
    osm: { buildings, roads, waterPolys, waterLines: [], parkPolys, trees, skippedBuildingsForScale: false, warning: '' },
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

// Rasterize roads, water & park polygons onto exact N x N masks aligned with terrain grid
function buildSurfaceFeatureMasks(gridSize, spanMeters, osm, { includeRoads, includeWater }) {
  const roadMask = new Uint8Array(gridSize * gridSize);
  const waterMask = new Uint8Array(gridSize * gridSize);
  const parkMask = new Uint8Array(gridSize * gridSize);
  if (!osm) return { roadMask, waterMask, parkMask };

  const pxPerMeter = gridSize / Math.max(100, spanMeters);

  if (osm.parkPolys?.length) {
    const pc = document.createElement('canvas');
    pc.width = gridSize;
    pc.height = gridSize;
    const pg = pc.getContext('2d', { willReadFrequently: true });
    pg.fillStyle = '#000';
    pg.fillRect(0, 0, gridSize, gridSize);
    pg.fillStyle = '#fff';
    for (const poly of osm.parkPolys) {
      if (poly.length < 3) continue;
      pg.beginPath();
      pg.moveTo(poly[0][0] * (gridSize - 1), poly[0][1] * (gridSize - 1));
      for (let i = 1; i < poly.length; i++) {
        pg.lineTo(poly[i][0] * (gridSize - 1), poly[i][1] * (gridSize - 1));
      }
      pg.closePath();
      pg.fill();
    }
    const pData = pg.getImageData(0, 0, gridSize, gridSize).data;
    for (let i = 0; i < gridSize * gridSize; i++) parkMask[i] = pData[i * 4];
  }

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
    // 3x supersampled road rasterization + smooth 3x3 bevel filter for silky engraved channels
    const ss = 3;
    const sw = gridSize * ss;
    const rc = document.createElement('canvas');
    rc.width = sw;
    rc.height = sw;
    const rg = rc.getContext('2d', { willReadFrequently: true });
    rg.fillStyle = '#000';
    rg.fillRect(0, 0, sw, sw);
    rg.strokeStyle = '#fff';
    rg.lineCap = 'round';
    rg.lineJoin = 'round';

    for (const road of osm.roads) {
      if (road.pts.length < 2) continue;
      const wPx = clamp(road.widthM * pxPerMeter, 1.35, 7.5) * ss;
      rg.lineWidth = wPx;
      rg.beginPath();
      rg.moveTo(road.pts[0][0] * (sw - 1), road.pts[0][1] * (sw - 1));
      for (let i = 1; i < road.pts.length; i++) {
        rg.lineTo(road.pts[i][0] * (sw - 1), road.pts[i][1] * (sw - 1));
      }
      rg.stroke();
    }
    const rData = rg.getImageData(0, 0, sw, sw).data;
    const tmp = new Float32Array(gridSize * gridSize);
    for (let y = 0; y < gridSize; y++) {
      for (let x = 0; x < gridSize; x++) {
        let sum = 0;
        for (let dy = 0; dy < ss; dy++) {
          const rowOff = (y * ss + dy) * sw;
          for (let dx = 0; dx < ss; dx++) {
            sum += rData[(rowOff + x * ss + dx) * 4];
          }
        }
        tmp[y * gridSize + x] = sum / (ss * ss);
      }
    }
    // Gentle 3x3 Gaussian bevel kernel eliminates diagonal staircase jaggies on engraved grooves
    for (let y = 0; y < gridSize; y++) {
      for (let x = 0; x < gridSize; x++) {
        let acc = 0, wSum = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const yy = clamp(y + dy, 0, gridSize - 1);
          const wy = dy === 0 ? 2 : 1;
          for (let dx = -1; dx <= 1; dx++) {
            const xx = clamp(x + dx, 0, gridSize - 1);
            const wt = wy * (dx === 0 ? 2 : 1);
            acc += tmp[yy * gridSize + xx] * wt;
            wSum += wt;
          }
        }
        roadMask[y * gridSize + x] = Math.round(acc / wSum);
      }
    }
  }

  return { roadMask, waterMask, parkMask };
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
  const includeTrees = Boolean(options.includeTrees);
  const roadMode = options.roadMode || 'raised'; // 'raised' | 'engraved' | 'off'
  const includeWater = options.includeWater !== false;
  const museumFrame = Boolean(options.museumFrame);

  const spanMeters = Math.max(100, bounds?.spanMeters || 1000);
  const mmPerMeter = printSizeMm / spanMeters;

  const { roadMask, waterMask, parkMask } = buildSurfaceFeatureMasks(N, spanMeters, osm, {
    includeRoads: roadMode === 'engraved',
    includeWater,
  });

  // Compute physical Z height (in mm) for every grid vertex
  const zGrid = new Float32Array(N * N);
  const zBaseTerrain = new Float32Array(N * N); // uncarved terrain height for crisp vector road placement
  const minElev = terrain.minElev;
  const maxElev = terrain.maxElev;
  const elevSpan = Math.max(0.01, maxElev - minElev);

  const rawMaxReliefMm = elevSpan * mmPerMeter * terrainExag;
  const reliefScale = rawMaxReliefMm > printSizeMm * 0.55
    ? (printSizeMm * 0.55) / elevSpan
    : mmPerMeter * terrainExag;

  const waterCarveMm = includeWater ? Math.min(1.3, Math.max(0.65, baseThickMm * 0.3)) : 0;
  const roadCarveMm = roadMode === 'engraved' ? 0.52 : 0;
  const baseLiftMm = baseThickMm + waterCarveMm;

  let maxZ = baseLiftMm;

  for (let row = 0; row < N; row++) {
    for (let col = 0; col < N; col++) {
      const i = row * N + col;
      let zRaw = baseLiftMm + (terrain.heights[i] - minElev) * reliefScale;
      const wVal = waterMask[i] / 255;
      if (wVal > 0.15) {
        zRaw -= waterCarveMm * wVal;
      }
      if (shape === 'square' && museumFrame && (row === 0 || row === N - 1 || col === 0 || col === N - 1 || row === 1 || row === N - 2 || col === 1 || col === N - 2)) {
        zRaw += 1.4;
      }
      zRaw = Math.max(1.2, zRaw);
      zBaseTerrain[i] = zRaw;

      let z = zRaw;
      if (roadCarveMm > 0 && wVal <= 0.15) {
        const rVal = roadMask[i] / 255;
        if (rVal > 0.04) {
          // Smoothstep bevel for clean recessed engraved streets without staircase walls
          const bevel = rVal * rVal * (3 - 2 * rVal);
          z = Math.max(1.2, z - roadCarveMm * bevel);
        }
      }
      zGrid[i] = z;
      if (z > maxZ) maxZ = z;
    }
  }

  // Helper to sample physical Z & feature masks at normalized (u: 0..1 west->east, v: 0..1 north->south)
  const sampleGrid = (grid, u, v) => {
    const fx = clamp(u, 0, 1) * (N - 1);
    const fy = clamp(v, 0, 1) * (N - 1);
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const x1 = Math.min(N - 1, x0 + 1);
    const y1 = Math.min(N - 1, y0 + 1);
    const tx = fx - x0;
    const ty = fy - y0;
    const z00 = grid[y0 * N + x0];
    const z10 = grid[y0 * N + x1];
    const z01 = grid[y1 * N + x0];
    const z11 = grid[y1 * N + x1];
    return (z00 * (1 - tx) + z10 * tx) * (1 - ty) + (z01 * (1 - tx) + z11 * tx) * ty;
  };
  const sampleZ = (u, v) => sampleGrid(zGrid, u, v);
  const sampleBaseZ = (u, v) => sampleGrid(zBaseTerrain, u, v);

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
  const treeBuf = makeLayerBuilder();
  const waterLayerBuf = makeLayerBuilder();
  const roadLayerBuf = makeLayerBuilder();

  const isUrbanDiorama = spanMeters <= 2500 && buildingPrisms.length > 0;
  const tintAtNorm = (u, v, zVal) => {
    if (sampleMask(waterMask, u, v) > 40) return [0.30, 0.62, 0.88];
    if (roadMode === 'engraved') {
      const rVal = sampleMask(roadMask, u, v) / 255;
      if (rVal > 0.28) return isUrbanDiorama ? [0.71, 0.72, 0.76] : [0.68, 0.70, 0.74];
    }
    if (sampleMask(parkMask, u, v) > 40) return [0.49, 0.68, 0.36];
    if (isUrbanDiorama) return [0.87, 0.85, 0.81];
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
    // Four vertical walls (clean architectural limestone plinth rim)
    const sr = isUrbanDiorama ? 0.86 : 0.56;
    const sg = isUrbanDiorama ? 0.83 : 0.58;
    const sb = isUrbanDiorama ? 0.78 : 0.62;
    for (let c = 0; c < N - 1; c++) {
      const x0 = xAt(c), x1 = xAt(c + 1);
      // North (+Y)
      terrainBuf.pushTri(x0, printSizeMm, zGrid[c], x1, printSizeMm, zGrid[c + 1], x1, printSizeMm, 0, sr, sg, sb);
      terrainBuf.pushTri(x0, printSizeMm, zGrid[c], x1, printSizeMm, 0, x0, printSizeMm, 0, sr, sg, sb);
      // South (-Y)
      const s0 = zGrid[(N - 1) * N + c], s1 = zGrid[(N - 1) * N + c + 1];
      terrainBuf.pushTri(x0, 0, s0, x1, 0, 0, x1, 0, s1, sr, sg, sb);
      terrainBuf.pushTri(x0, 0, s0, x0, 0, 0, x1, 0, 0, sr, sg, sb);
    }
    for (let r = 0; r < N - 1; r++) {
      const y0 = yAt(r), y1 = yAt(r + 1);
      // West (-X)
      const w0 = zGrid[r * N], w1 = zGrid[(r + 1) * N];
      terrainBuf.pushTri(0, y0, w0, 0, y1, 0, 0, y1, w1, sr * 0.96, sg * 0.96, sb * 0.96);
      terrainBuf.pushTri(0, y0, w0, 0, y0, 0, 0, y1, 0, sr * 0.96, sg * 0.96, sb * 0.96);
      // East (+X)
      const e0 = zGrid[r * N + (N - 1)], e1 = zGrid[(r + 1) * N + (N - 1)];
      terrainBuf.pushTri(printSizeMm, y0, e0, printSizeMm, y1, e1, printSizeMm, y1, 0, sr * 0.96, sg * 0.96, sb * 0.96);
      terrainBuf.pushTri(printSizeMm, y0, e0, printSizeMm, y1, 0, printSizeMm, y0, 0, sr * 0.96, sg * 0.96, sb * 0.96);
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
  // 2. Watertight Extruded 3D Vector Buildings + Oriented Gabled/Iconic Roofs
  // =========================================================================
  for (let bIdx = 0; bIdx < buildingPrisms.length; bIdx++) {
    const bp = buildingPrisms[bIdx];
    const { pts, indices, bottomZ, eaveZ, topZ, roofShape, cx, cy } = bp;
    // Subtle architectural facade & terracotta roof palette variation
    const vTint = ((bIdx * 37) % 11) * 0.006 - 0.03;
    const wr = clamp(0.93 + vTint, 0.84, 0.98);
    const wg = clamp(0.89 + vTint, 0.80, 0.95);
    const wb = clamp(0.82 + vTint, 0.74, 0.90);
    // Warm architectural terracotta roof color for pitched/pyramidal/dome roofs
    const rr = clamp(0.82 + vTint * 1.4, 0.72, 0.90);
    const rg = clamp(0.47 + vTint, 0.38, 0.56);
    const rb = clamp(0.35 + vTint, 0.27, 0.44);

    // Bottom cap (-Z)
    for (let i = 0; i < indices.length; i += 3) {
      const a = pts[indices[i]], b = pts[indices[i + 1]], c = pts[indices[i + 2]];
      buildingBuf.pushTri(a[0], a[1], bottomZ, c[0], c[1], bottomZ, b[0], b[1], bottomZ, wr * 0.82, wg * 0.82, wb * 0.82);
    }
    // Vertical walls up to eaveZ (CCW ring -> outward normal)
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      buildingBuf.pushTri(a[0], a[1], bottomZ, b[0], b[1], bottomZ, b[0], b[1], eaveZ, wr, wg, wb);
      buildingBuf.pushTri(a[0], a[1], bottomZ, b[0], b[1], eaveZ, a[0], a[1], eaveZ, wr, wg, wb);
    }

    // Iconic Roof Cap (Pyramidal / Dome / Oriented Gabled / Flat — all closed & watertight!)
    const canPeak = topZ > eaveZ + 0.15 && pts.length <= 16;
    if (canPeak && roofShape === 'pyramidal') {
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        buildingBuf.pushTri(a[0], a[1], eaveZ, b[0], b[1], eaveZ, cx, cy, topZ, rr, rg, rb);
      }
    } else if (canPeak && roofShape === 'dome') {
      const midZ = eaveZ + (topZ - eaveZ) * 0.62;
      const midPts = pts.map(([px, py]) => [cx + (px - cx) * 0.56, cy + (py - cy) * 0.56]);
      for (let i = 0; i < pts.length; i++) {
        const j = (i + 1) % pts.length;
        const a = pts[i], b = pts[j], ma = midPts[i], mb = midPts[j];
        buildingBuf.pushTri(a[0], a[1], eaveZ, b[0], b[1], eaveZ, mb[0], mb[1], midZ, rr * 0.96, rg * 0.96, rb * 0.96);
        buildingBuf.pushTri(a[0], a[1], eaveZ, mb[0], mb[1], midZ, ma[0], ma[1], midZ, rr * 0.96, rg * 0.96, rb * 0.96);
        buildingBuf.pushTri(ma[0], ma[1], midZ, mb[0], mb[1], midZ, cx, cy, topZ, rr, rg * 1.04, rb * 1.04);
      }
    } else if (canPeak && roofShape === 'gabled') {
      // Align ridge along building's true longest edge direction (true oriented hipped/gabled roof!)
      let bestLen = -1;
      let ax = 1, ay = 0;
      for (let i = 0; i < pts.length; i++) {
        const p0 = pts[i], p1 = pts[(i + 1) % pts.length];
        const dx = p1[0] - p0[0], dy = p1[1] - p0[1];
        const d = Math.hypot(dx, dy);
        if (d > bestLen) { bestLen = d; ax = dx / (d || 1); ay = dy / (d || 1); }
      }
      const ridgePts = pts.map(([px, py]) => {
        const proj = ((px - cx) * ax + (py - cy) * ay) * 0.64;
        return [cx + ax * proj, cy + ay * proj];
      });
      for (let i = 0; i < pts.length; i++) {
        const j = (i + 1) % pts.length;
        const a = pts[i], b = pts[j], ra = ridgePts[i], rbPt = ridgePts[j];
        buildingBuf.pushTri(a[0], a[1], eaveZ, b[0], b[1], eaveZ, rbPt[0], rbPt[1], topZ, rr, rg, rb);
        buildingBuf.pushTri(a[0], a[1], eaveZ, rbPt[0], rbPt[1], topZ, ra[0], ra[1], topZ, rr, rg, rb);
      }
    } else {
      // Standard ear-clipped flat roof (+Z)
      for (let i = 0; i < indices.length; i += 3) {
        const a = pts[indices[i]], b = pts[indices[i + 1]], c = pts[indices[i + 2]];
        buildingBuf.pushTri(a[0], a[1], eaveZ, b[0], b[1], eaveZ, c[0], c[1], eaveZ, wr * 0.96, wg * 0.96, wb * 0.96);
      }
    }
  }

  // =========================================================================
  // 2b. Optional Watertight Printable Low-Poly Trees (OSM nodes + park scatter)
  // =========================================================================
  let treeCount = 0;
  if (includeTrees && spanMeters <= 2500) {
    const treePts = [];
    const seenCells = new Set();
    const minSepMm = clamp(printSizeMm / 36, 2.2, 4.2);

    const tryAddTree = (u, v) => {
      if (treePts.length >= 160) return;
      const px = u * printSizeMm;
      const py = (1 - v) * printSizeMm;
      if (!pointInConvexPoly(px, py, tileClipPoly)) return;
      if (sampleMask(waterMask, u, v) > 40 || sampleMask(roadMask, u, v) > 40) return;
      const gx = Math.floor(px / minSepMm);
      const gy = Math.floor(py / minSepMm);
      const cellKey = `${gx},${gy}`;
      if (seenCells.has(cellKey)) return;
      // Avoid placing trees inside building footprints
      for (let k = 0; k < buildingPrisms.length; k++) {
        const bp = buildingPrisms[k];
        if (Math.hypot(bp.cx - px, bp.cy - py) < 2.1) return;
      }
      seenCells.add(cellKey);
      treePts.push([px, py, sampleZ(u, v)]);
    };

    for (const [u, v] of osm?.trees || []) tryAddTree(u, v);

    // Deterministic park & courtyard green scatter when OSM has sparse tree nodes
    if (treePts.length < 48) {
      let seed = 1337;
      const rand = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      for (let attempt = 0; attempt < 550 && treePts.length < 56; attempt++) {
        const u = 0.04 + rand() * 0.92;
        const v = 0.04 + rand() * 0.92;
        if (sampleMask(parkMask, u, v) > 40 || (attempt < 240 && treePts.length < 34)) {
          tryAddTree(u, v);
        }
      }
    }

    // Build chunky, slicer-safe manifold low-poly tree (hexagonal trunk + hexagonal bipyramid canopy)
    const addPrintableTree = (cx, cy, zGround, idx) => {
      const s = clamp(mmPerMeter * 3.6, 1.05, 2.35) * (0.85 + ((idx * 17) % 5) * 0.08);
      const trunkR = Math.max(0.42, s * 0.28);
      const canopyR = Math.max(0.95, s * 0.82);
      const zBot = Math.max(0.4, zGround - 0.6);
      const zTrunkTop = zGround + s * 0.85;
      const zCanopyMid = zTrunkTop + s * 0.65;
      const zTip = zCanopyMid + s * 1.15;
      const sides = 6;
      const trR = 0.44, trG = 0.30, trB = 0.19;
      const lfShift = ((idx * 29) % 7) * 0.018 - 0.05;
      const lfR = clamp(0.24 + lfShift, 0.16, 0.34);
      const lfG = clamp(0.50 + lfShift, 0.38, 0.62);
      const lfB = clamp(0.21 + lfShift * 0.5, 0.14, 0.30);

      for (let i = 0; i < sides; i++) {
        const a0 = (i / sides) * Math.PI * 2;
        const a1 = ((i + 1) / sides) * Math.PI * 2;
        const c0 = Math.cos(a0), s0 = Math.sin(a0);
        const c1 = Math.cos(a1), s1 = Math.sin(a1);
        // Trunk bottom cap & side wall
        treeBuf.pushTri(cx, cy, zBot, cx + trunkR * c1, cy + trunkR * s1, zBot, cx + trunkR * c0, cy + trunkR * s0, zBot, trR, trG, trB);
        treeBuf.pushTri(cx + trunkR * c0, cy + trunkR * s0, zBot, cx + trunkR * c1, cy + trunkR * s1, zBot, cx + trunkR * c1, cy + trunkR * s1, zTrunkTop, trR, trG, trB);
        treeBuf.pushTri(cx + trunkR * c0, cy + trunkR * s0, zBot, cx + trunkR * c1, cy + trunkR * s1, zTrunkTop, cx + trunkR * c0, cy + trunkR * s0, zTrunkTop, trR, trG, trB);
        // Canopy lower bevel (trunk top -> canopy rim) & upper crown (canopy rim -> tip)
        treeBuf.pushTri(cx + trunkR * c0, cy + trunkR * s0, zTrunkTop, cx + trunkR * c1, cy + trunkR * s1, zTrunkTop, cx + canopyR * c1, cy + canopyR * s1, zCanopyMid, lfR * 0.82, lfG * 0.82, lfB * 0.82);
        treeBuf.pushTri(cx + trunkR * c0, cy + trunkR * s0, zTrunkTop, cx + canopyR * c1, cy + canopyR * s1, zCanopyMid, cx + canopyR * c0, cy + canopyR * s0, zCanopyMid, lfR * 0.82, lfG * 0.82, lfB * 0.82);
        treeBuf.pushTri(cx + canopyR * c0, cy + canopyR * s0, zCanopyMid, cx + canopyR * c1, cy + canopyR * s1, zCanopyMid, cx, cy, zTip, lfR, lfG, lfB);
      }
      if (zTip > maxZ) maxZ = zTip;
    };

    treePts.forEach(([px, py, tz], idx) => addPrintableTree(px, py, tz, idx));
    treeCount = treePts.length;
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

  // Razor-sharp terrain-hugging vector 3D road network (smooth round-cap joints, zero staircase jaggies!)
  if (roadMode !== 'off' && osm?.roads?.length) {
    const roadTopOffset = roadMode === 'engraved' ? -0.22 : 0.42;
    const roadCol = isUrbanDiorama ? [0.69, 0.70, 0.75] : [0.66, 0.68, 0.73];
    const [rr, rg, rb] = roadCol;
    const sideCol = [rr * 0.88, rg * 0.88, rb * 0.90];
    const [sr, sg, sb] = sideCol;

    const zTopAt = (px, py) => Math.max(1.0, sampleBaseZ(px / printSizeMm, 1 - py / printSizeMm) + roadTopOffset);
    const zBotAt = (px, py) => Math.max(0.45, sampleBaseZ(px / printSizeMm, 1 - py / printSizeMm) - 0.85);

    const pushExtrudedRoadPoly = (poly) => {
      const clipped = clipPolygonConvex(poly, tileClipPoly);
      if (clipped.length < 3) return;
      const { pts: rp, indices: ri } = triangulatePolygon(clipped);
      if (rp.length < 3 || ri.length < 3) return;
      const zTops = rp.map(([px, py]) => zTopAt(px, py));
      const zBots = rp.map(([px, py]) => zBotAt(px, py));
      for (let k = 0; k < ri.length; k += 3) {
        const i0 = ri[k], i1 = ri[k + 1], i2 = ri[k + 2];
        const p0 = rp[i0], p1 = rp[i1], p2 = rp[i2];
        roadLayerBuf.pushTri(p0[0], p0[1], zTops[i0], p1[0], p1[1], zTops[i1], p2[0], p2[1], zTops[i2], rr, rg, rb);
        roadLayerBuf.pushTri(p0[0], p0[1], zBots[i0], p2[0], p2[1], zBots[i2], p1[0], p1[1], zBots[i1], sr, sg, sb);
      }
      for (let k = 0; k < rp.length; k++) {
        const n = (k + 1) % rp.length;
        const p0 = rp[k], p1 = rp[n];
        roadLayerBuf.pushTri(p0[0], p0[1], zBots[k], p1[0], p1[1], zBots[n], p1[0], p1[1], zTops[n], sr, sg, sb);
        roadLayerBuf.pushTri(p0[0], p0[1], zBots[k], p1[0], p1[1], zTops[n], p0[0], p0[1], zTops[k], sr, sg, sb);
      }
    };

    const jointCache = new Set();
    const pushRoundJoint = (jx, jy, radius) => {
      if (radius < 0.34) return;
      if (!pointInConvexPoly(jx, jy, tileClipPoly)) return;
      const key = `${Math.round(jx * 3)},${Math.round(jy * 3)},${Math.round(radius * 4)}`;
      if (jointCache.has(key)) return;
      jointCache.add(key);
      const segs = 10;
      const disc = [];
      for (let s = 0; s < segs; s++) {
        const a = (s / segs) * Math.PI * 2;
        disc.push([jx + Math.cos(a) * radius, jy + Math.sin(a) * radius]);
      }
      pushExtrudedRoadPoly(disc);
    };

    // Sort narrow paths before major avenues so wider roads cleanly dominate intersections
    const sortedRoads = osm.roads.slice().sort((a, b) => (a.widthM || 0) - (b.widthM || 0));
    for (const road of sortedRoads) {
      const halfW = clamp((road.widthM * mmPerMeter) * 0.5, 0.30, 2.8);
      for (let i = 0; i < road.pts.length - 1; i++) {
        const x0 = road.pts[i][0] * printSizeMm;
        const y0 = (1 - road.pts[i][1]) * printSizeMm;
        const x1 = road.pts[i + 1][0] * printSizeMm;
        const y1 = (1 - road.pts[i + 1][1]) * printSizeMm;
        const dx = x1 - x0, dy = y1 - y0;
        const len = Math.hypot(dx, dy);
        if (len < 0.15) continue;
        // Quick bbox cull against [0..printSizeMm]
        if (
          Math.max(x0, x1) < -halfW || Math.min(x0, x1) > printSizeMm + halfW ||
          Math.max(y0, y1) < -halfW || Math.min(y0, y1) > printSizeMm + halfW
        ) continue;

        const nx = (-dy / len) * halfW;
        const ny = (dx / len) * halfW;
        // Subdivide long segments every ~5 mm so roads hug hills seamlessly
        const steps = Math.max(1, Math.min(12, Math.ceil(len / 5.0)));
        for (let st = 0; st < steps; st++) {
          const t0 = st / steps;
          const t1 = (st + 1) / steps;
          const ax = x0 + dx * t0, ay = y0 + dy * t0;
          const bx = x0 + dx * t1, by = y0 + dy * t1;
          pushExtrudedRoadPoly([
            [ax + nx, ay + ny],
            [ax - nx, ay - ny],
            [bx - nx, by - ny],
            [bx + nx, by + ny],
          ]);
        }
        // Smooth round-cap joint at segment vertices for seamless curves & intersections
        pushRoundJoint(x0, y0, halfW);
        if (i === road.pts.length - 2) pushRoundJoint(x1, y1, halfW);
      }
    }
  }

  // Pack unified single-color STL arrays (terrain + crisp vector roads + buildings + optional trees)
  // Keep separated AMS layer arrays intact for Multi-Color .ZIP!
  const includeVectorRoadsInMain = roadMode !== 'off' && roadLayerBuf.pos.length > 0;
  const totalFloats =
    terrainBuf.pos.length +
    (includeVectorRoadsInMain ? roadLayerBuf.pos.length : 0) +
    buildingBuf.pos.length +
    treeBuf.pos.length;
  const positions = new Float32Array(totalFloats);
  const normals = new Float32Array(totalFloats);
  const colors = new Float32Array(totalFloats);

  let off = 0;
  positions.set(terrainBuf.pos, off);
  normals.set(terrainBuf.norm, off);
  colors.set(terrainBuf.col, off);
  off += terrainBuf.pos.length;

  if (includeVectorRoadsInMain) {
    positions.set(roadLayerBuf.pos, off);
    normals.set(roadLayerBuf.norm, off);
    colors.set(roadLayerBuf.col, off);
    off += roadLayerBuf.pos.length;
  }

  positions.set(buildingBuf.pos, off);
  normals.set(buildingBuf.norm, off);
  colors.set(buildingBuf.col, off);
  off += buildingBuf.pos.length;

  if (treeBuf.pos.length) {
    positions.set(treeBuf.pos, off);
    normals.set(treeBuf.norm, off);
    colors.set(treeBuf.col, off);
  }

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
      trees: { positions: new Float32Array(treeBuf.pos), normals: new Float32Array(treeBuf.norm) },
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
      treeCount,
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
    included.push(`- ${placeSlug}_02_buildings.stl (3D Extruded Buildings — e.g. Matte White / Terracotta PLA)`);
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
  if (layers.trees?.positions?.length >= 9) {
    const b = exportBinaryStl(layers.trees, `${placeSlug} - 05 Trees`);
    zip.file(`${placeSlug}_05_trees.stl`, b);
    included.push(`- ${placeSlug}_05_trees.stl (Low-Poly Printable Trees — e.g. Forest Green PLA)`);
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

// Binary glTF 2.0 (.GLB) Exporter — Full vertex colors, Y-up centered (Blender, Bambu Studio, macOS Quick Look)
export function exportBinaryGlb(mesh, label = 'sac_norad_city_3d') {
  const srcPos = mesh.positions;
  const srcNorm = mesh.normals;
  const srcCol = mesh.colors;
  const vertCount = Math.floor(srcPos.length / 3);
  const half = (mesh.stats?.widthMm || 120) * 0.5;

  // Convert Z-up mm -> Y-up meters (centered around X=0, Z=0, base on Y=0) & sRGB -> linear vertex color
  const pos = new Float32Array(vertCount * 3);
  const norm = new Float32Array(vertCount * 3);
  const col = new Float32Array(vertCount * 3);
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  const toLin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));

  for (let i = 0; i < vertCount; i++) {
    const o = i * 3;
    const x = (srcPos[o] - half) * 0.001;
    const y = srcPos[o + 2] * 0.001;
    const z = -(srcPos[o + 1] - half) * 0.001;
    pos[o] = x; pos[o + 1] = y; pos[o + 2] = z;
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;

    norm[o] = srcNorm[o];
    norm[o + 1] = srcNorm[o + 2];
    norm[o + 2] = -srcNorm[o + 1];

    col[o] = toLin(clamp(srcCol[o], 0, 1));
    col[o + 1] = toLin(clamp(srcCol[o + 1], 0, 1));
    col[o + 2] = toLin(clamp(srcCol[o + 2], 0, 1));
  }

  const posBytes = pos.byteLength;
  const normBytes = norm.byteLength;
  const colBytes = col.byteLength;
  const rawBinLen = posBytes + normBytes + colBytes;
  const binLen = (rawBinLen + 3) & ~3;

  const gltf = {
    asset: { version: '2.0', generator: 'Sac-Norad 3D Map Print Studio (sac-norad.net)' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name: label }],
    materials: [{
      name: 'DioramaMatte',
      pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], metallicFactor: 0.0, roughnessFactor: 0.86 },
      doubleSided: false,
    }],
    meshes: [{
      name: label,
      primitives: [{
        attributes: { POSITION: 0, NORMAL: 1, COLOR_0: 2 },
        material: 0,
        mode: 4,
      }],
    }],
    buffers: [{ byteLength: binLen }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: posBytes, target: 34962 },
      { buffer: 0, byteOffset: posBytes, byteLength: normBytes, target: 34962 },
      { buffer: 0, byteOffset: posBytes + normBytes, byteLength: colBytes, target: 34962 },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: vertCount, type: 'VEC3', min: [minX, minY, minZ], max: [maxX, maxY, maxZ] },
      { bufferView: 1, componentType: 5126, count: vertCount, type: 'VEC3' },
      { bufferView: 2, componentType: 5126, count: vertCount, type: 'VEC3' },
    ],
  };

  const jsonBytesRaw = new TextEncoder().encode(JSON.stringify(gltf));
  const jsonLen = (jsonBytesRaw.length + 3) & ~3;
  const totalLen = 12 + 8 + jsonLen + 8 + binLen;
  const glb = new ArrayBuffer(totalLen);
  const view = new DataView(glb);
  const out = new Uint8Array(glb);

  // GLB Header: magic 'glTF', version 2, totalLength
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, totalLen, true);

  // Chunk 0: JSON
  view.setUint32(12, jsonLen, true);
  view.setUint32(16, 0x4e4f534a, true);
  out.set(jsonBytesRaw, 20);
  for (let i = jsonBytesRaw.length; i < jsonLen; i++) out[20 + i] = 0x20;

  // Chunk 1: BIN
  const binOff = 20 + jsonLen;
  view.setUint32(binOff, binLen, true);
  view.setUint32(binOff + 4, 0x004e4942, true);
  const bStart = binOff + 8;
  out.set(new Uint8Array(pos.buffer), bStart);
  out.set(new Uint8Array(norm.buffer), bStart + posBytes);
  out.set(new Uint8Array(col.buffer), bStart + posBytes + normBytes);

  return new Blob([glb], { type: 'model/gltf-binary' });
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
