/* ============================================================================
   script.js — Peshawar Urban Climate Resilience & Spatial Opportunity WebGIS
   Lead Developer: Khadija Parveen (24-ARID-2215) | Team Integration: All 6 Members
   Renders actual Python-generated GeoJSON layers, 30m Landsat/DEM/WorldCover
   overlays, live OpenStreetMap + 3 basemaps, place search, popups & Chart.js.
   ============================================================================ */

const PALETTE = {
  charcoal: "#26352E",
  sage: "#71866B",
  sageDark: "#4F664A",
  olive: "#9BA58A",
  beige: "#B7A58A",
  ivory: "#F8F6F0",
  sand: "#E9E3D7",
  terracotta: "#B55239",
  rust: "#8C3222",
  ochre: "#C98B42",
  waterTeal: "#4A726E",
  deepSage: "#3B6644"
};

const PESHAWAR_CENTER = [34.000, 71.530];
const PESHAWAR_ZOOM = 12;
const HERITAGE_CENTER = [34.0075, 71.563];
const HERITAGE_ZOOM = 14;

const TAB_TITLES = {
  "tab-overview": ["Overview — Integrated Urban Intelligence System", "Greater Urban Peshawar, Khyber Pakhtunkhwa, Pakistan • Live OSM + Coded GIS Layers"],
  "tab-study-area": ["Study Area — Greater Urban Peshawar (372.81 km²)", "Administrative Context, Copernicus DEM 30m Elevation & OpenStreetMap Network"],
  "tab-heat": ["Module 01 — Heat Stress & Cooling Pocket Finder", "Lead: Emaan Abid (24-ARID-2205) • USGS Landsat 8 C2 L2 (2025-06-18)"],
  "tab-vendor": ["Module 02 — Street Vendor Opportunity Map", "Lead: Aqsa Farooq (24-ARID-2202) • OpenStreetMap Road, Market & Transit MCDA"],
  "tab-heritage": ["Module 03 — Heritage Damage Risk Monitor", "Lead: Umm-e-Amara (24-ARID-2245) • 15 Monuments, Multi-Ring Buffers & Exposure Index"],
  "tab-farming": ["Module 04 — Urban Farming Suitability Map", "Lead: Iqra Sajid (24-ARID-2213) • ESA WorldCover, Copernicus Slope & Canal MCDA"],
  "tab-methodology": ["Data Sources & Spatial Methodology", "Full Script-to-Layer Traceability, CRS Standards & Methodological Limitations"],
  "tab-findings": ["Integrated Research Findings & Planning Synergies", "Cross-Module Synthesis for Sustainable Urban Planning in Peshawar"],
  "tab-team": ["Project Team & Equal Work Distribution", "PMAS-Arid Agriculture University Rawalpindi • BS Geo-Informatics (5th Semester)"],
  "tab-downloads": ["Project Deliverables Download Center", "Report PDF/DOCX, 12-Slide PPTX, GIS Data ZIP, GeoJSONs, CSVs & Documentation"]
};

// Global state registries
const DATA_STORE = {};
const MAPS = {};
const MAP_OVERLAY_REFS = { overview: [], heat: [], vendor: [], heritage: [], farming: [] };
const HERITAGE_MARKER_BY_ID = {};
const SEARCH_INDEX = [];
const CHARTS = {};

// ==================== DATA LOADER (HTTP fetch + file:// fallback) ====================
async function loadJSON(relPath, bundleKey) {
  if (window.location.protocol !== "file:") {
    try {
      const resp = await fetch(relPath, { cache: "no-cache" });
      if (resp.ok) return await resp.json();
    } catch (err) {
      console.warn("Fetch fallback for", relPath, err);
    }
  }
  if (window.PESHAWAR_OFFLINE_DATA && window.PESHAWAR_OFFLINE_DATA[bundleKey]) {
    return window.PESHAWAR_OFFLINE_DATA[bundleKey];
  }
  const resp = await fetch(relPath);
  return await resp.json();
}

async function loadAllData() {
  const files = [
    ["study", "data/Study_Area_Peshawar.geojson"],
    ["roads", "data/peshawar_roads.geojson"],
    ["waterways", "data/peshawar_waterways.geojson"],
    ["landmarks", "data/peshawar_landmarks.geojson"],
    ["rasterBounds", "maps/raster_bounds.json"],
    ["m1Summary", "data/module1_heat_summary.json"],
    ["heatHotZones", "data/heat_hotspot_zones.geojson"],
    ["heatHotMarkers", "data/heat_hotspot_markers.geojson"],
    ["coolZones", "data/cooling_pocket_zones.geojson"],
    ["coolMarkers", "data/cooling_pocket_markers.geojson"],
    ["heatGrid", "data/heat_grid_750m.geojson"],
    ["m2Summary", "data/module2_vendor_summary.json"],
    ["vendorZones", "data/vendor_opportunity_zones.geojson"],
    ["vendorSites", "data/vendor_opportunity_sites.geojson"],
    ["vendorMarkets", "data/vendor_markets_commercial.geojson"],
    ["m3Summary", "data/module3_heritage_summary.json"],
    ["heritageSites", "data/heritage_sites.geojson"],
    ["heritageBuffers", "data/heritage_buffers.geojson"],
    ["m4Summary", "data/module4_farming_summary.json"],
    ["farmZones", "data/farming_suitability_zones.geojson"],
    ["farmSites", "data/farming_potential_sites.geojson"]
  ];

  await Promise.all(files.map(async ([key, path]) => {
    try {
      DATA_STORE[key] = await loadJSON(path, key);
    } catch (e) {
      console.error("Failed loading", key, path, e);
    }
  }));
}

// ==================== BASEMAPS & LEAFLET HELPERS ====================
function createBasemaps() {
  const osm = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a> contributors'
  });
  const esriSat = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", {
    maxZoom: 19,
    attribution: "Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics"
  });
  const cartoLight = L.tileLayer("https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png", {
    maxZoom: 19,
    attribution: "&copy; OpenStreetMap contributors &copy; CARTO"
  });
  const cartoDark = L.tileLayer("https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", {
    maxZoom: 19,
    attribution: "&copy; OpenStreetMap contributors &copy; CARTO"
  });
  return {
    "OpenStreetMap": osm,
    "Esri World Imagery": esriSat,
    "CartoDB Positron": cartoLight,
    "CartoDB Dark Matter": cartoDark
  };
}

function createBaseMapInstance(containerId, coordId, center = PESHAWAR_CENTER, zoom = PESHAWAR_ZOOM) {
  const basemaps = createBasemaps();
  const map = L.map(containerId, {
    center,
    zoom,
    layers: [basemaps["OpenStreetMap"]],
    zoomControl: true
  });
  L.control.scale({ metric: true, imperial: false, position: "bottomleft" }).addTo(map);
  map.on("mousemove", (e) => {
    const el = document.getElementById(coordId);
    if (el) {
      el.textContent = `Cursor: ${e.latlng.lat.toFixed(5)}°N, ${e.latlng.lng.toFixed(5)}°E | CRS: EPSG:4326 (WGS 84)`;
    }
  });
  return { map, basemaps };
}

function addStudyBoundary(map) {
  if (!DATA_STORE.study) return null;
  return L.geoJSON(DATA_STORE.study, {
    style: {
      color: PALETTE.charcoal,
      weight: 2.4,
      dashArray: "7,5",
      fillColor: PALETTE.sage,
      fillOpacity: 0.04
    },
    onEachFeature: (f, layer) => {
      const p = f.properties;
      layer.bindPopup(`
        <div class="popup-title">${p.name}</div>
        <table class="popup-table">
          <tr><td>Area:</td><td>${p.area_sq_km} km² (Perimeter: ${p.perimeter_km} km)</td></tr>
          <tr><td>Province:</td><td>${p.province}, ${p.country}</td></tr>
          <tr><td>Metric CRS:</td><td>${p.crs_metric}</td></tr>
          <tr><td>Source:</td><td>${p.boundary_source}</td></tr>
        </table>
      `);
    }
  }).addTo(map);
}

function addLegendControl(map, htmlContent, position = "bottomright") {
  const ctrl = L.control({ position });
  ctrl.onAdd = () => {
    const div = L.DomUtil.create("div", "map-legend");
    div.innerHTML = htmlContent;
    L.DomEvent.disableClickPropagation(div);
    return div;
  };
  ctrl.addTo(map);
  return ctrl;
}

function makeCircleMarker(latlng, fillColor, radius = 7, borderColor = PALETTE.ivory) {
  return L.circleMarker(latlng, {
    radius,
    fillColor,
    color: borderColor,
    weight: 2,
    opacity: 1,
    fillOpacity: 0.92
  });
}

function makePopupHTML(title, rows, disclaimer = "") {
  const trs = rows.map(([k, v]) => `<tr><td>${k}:</td><td>${v}</td></tr>`).join("");
  const disc = disclaimer ? `<div class="popup-disclaimer">${disclaimer}</div>` : "";
  return `<div class="popup-title">${title}</div><table class="popup-table">${trs}</table>${disc}`;
}

// ==================== MAP 1: MAIN INTEGRATED OVERVIEW MAP ====================
function initOverviewMap() {
  if (MAPS.overview) return;
  const { map, basemaps } = createBaseMapInstance("map-overview", "coord-overview", PESHAWAR_CENTER, PESHAWAR_ZOOM);
  MAPS.overview = map;

  const boundaryLayer = addStudyBoundary(map);
  const rb = DATA_STORE.rasterBounds || {};

  const lstOverlay = rb.lst ? L.imageOverlay(rb.lst.file, rb.lst.bounds, { opacity: 0.65 }) : null;
  const farmOverlay = rb.farming_suitability ? L.imageOverlay(rb.farming_suitability.file, rb.farming_suitability.bounds, { opacity: 0.65 }) : null;
  if (lstOverlay) {
    lstOverlay.addTo(map);
    MAP_OVERLAY_REFS.overview.push(lstOverlay);
  }
  if (farmOverlay) MAP_OVERLAY_REFS.overview.push(farmOverlay);

  // Heat Hotspot Markers
  const hotLayer = L.geoJSON(DATA_STORE.heatHotMarkers, {
    pointToLayer: (f, ll) => makeCircleMarker(ll, PALETTE.rust, 7),
    onEachFeature: (f, l) => {
      const p = f.properties;
      l.bindPopup(makePopupHTML(p.label, [
        ["Module", "M01 Heat Stress Hotspot"],
        ["Mean LST", `${p.mean_lst_c} °C (+${p.delta_vs_mean_c}°C vs city mean)`],
        ["Peak LST", `${p.peak_lst_c} °C`],
        ["Mean NDVI", p.mean_ndvi],
        ["Cluster Area", `${p.area_ha} ha`]
      ], "Landsat 8 ST_B10 skin surface temperature (2025-06-18), not 2m air temperature."));
    }
  }).addTo(map);

  // Cooling Pocket Markers
  const coolLayer = L.geoJSON(DATA_STORE.coolMarkers, {
    pointToLayer: (f, ll) => makeCircleMarker(ll, PALETTE.waterTeal, 7),
    onEachFeature: (f, l) => {
      const p = f.properties;
      l.bindPopup(makePopupHTML(p.label, [
        ["Module", "M01 Urban Cooling Pocket"],
        ["Mean LST", `${p.mean_lst_c} °C (${p.delta_vs_mean_c}°C vs city mean)`],
        ["Min LST", `${p.min_lst_c} °C`],
        ["Mean NDVI", p.mean_ndvi],
        ["Cluster Area", `${p.area_ha} ha`]
      ]));
    }
  }).addTo(map);

  // Heritage Sites
  const herColors = { High: PALETTE.rust, Moderate: PALETTE.ochre, Low: PALETTE.sage };
  const heritageLayer = L.geoJSON(DATA_STORE.heritageSites, {
    pointToLayer: (f, ll) => makeCircleMarker(ll, herColors[f.properties.exposure_class] || PALETTE.charcoal, 8),
    onEachFeature: (f, l) => {
      const p = f.properties;
      l.bindPopup(makePopupHTML(`${p.name} (${p.site_id})`, [
        ["Module", "M03 Heritage Exposure Monitor"],
        ["Period", p.period],
        ["Exposure Class", `<strong>${p.exposure_class}</strong> (${p.vulnerability_score}/100)`],
        ["300m Built-up", `${p.builtup_300m_pct}%`],
        ["Nearest Road", `${p.nearest_road_m} m`],
        ["300m Mean LST", `${p.mean_lst_300m_c} °C`]
      ], p.assessment_note));
    }
  }).addTo(map);

  // Street Vendor Candidate Opportunity Nodes
  const vendorLayer = L.geoJSON(DATA_STORE.vendorSites, {
    pointToLayer: (f, ll) => makeCircleMarker(ll, PALETTE.ochre, 6.5, PALETTE.charcoal),
    onEachFeature: (f, l) => {
      const p = f.properties;
      l.bindPopup(makePopupHTML(p.site_label, [
        ["Module", "M02 Potential Street Vendor Zone"],
        ["Suitability Score", `${p.opportunity_score} / 100 (${p.suitability_class})`],
        ["Nearest Market", `${p.nearest_market} (${p.market_dist_m} m)`],
        ["Nearest Road", `${p.road_dist_m} m`]
      ], p.disclaimer));
    }
  });

  // Urban Farming Candidate Pockets
  const farmLayer = L.geoJSON(DATA_STORE.farmSites, {
    pointToLayer: (f, ll) => makeCircleMarker(ll, PALETTE.deepSage, 6.5),
    onEachFeature: (f, l) => {
      const p = f.properties;
      l.bindPopup(makePopupHTML(p.site_label, [
        ["Module", "M04 Urban Farming Suitability"],
        ["Suitability Score", `${p.suitability_score} / 100`],
        ["Parcel Area", `${p.area_ha} ha`],
        ["Mean Slope", `${p.mean_slope_deg}°`],
        ["Waterway Dist.", `${p.water_dist_m} m`]
      ], p.disclaimer));
    }
  });

  const overlays = {
    "Study Area Boundary": boundaryLayer,
    "M01: Landsat 8 LST Surface (30m)": lstOverlay,
    "M01: Heat Hotspot Markers": hotLayer,
    "M01: Cooling Pocket Markers": coolLayer,
    "M02: Potential Vendor Opportunity Nodes": vendorLayer,
    "M03: Heritage Sites (15 Monuments)": heritageLayer,
    "M04: Urban Farming Suitability (30m)": farmOverlay,
    "M04: Farming Candidate Pockets": farmLayer
  };
  Object.keys(overlays).forEach(k => { if (!overlays[k]) delete overlays[k]; });
  L.control.layers(basemaps, overlays, { collapsed: false, position: "topright" }).addTo(map);

  addLegendControl(map, `
    <h4>Integrated Map Legend</h4>
    <div class="legend-row"><span class="legend-circle" style="background:${PALETTE.rust}"></span> Heat Hotspots / High Heritage Risk</div>
    <div class="legend-row"><span class="legend-circle" style="background:${PALETTE.waterTeal}"></span> Urban Cooling Pockets</div>
    <div class="legend-row"><span class="legend-circle" style="background:${PALETTE.ochre}"></span> Vendor Potential / Mod. Heritage</div>
    <div class="legend-row"><span class="legend-circle" style="background:${PALETTE.deepSage}"></span> Farming Pockets / Low Heritage</div>
    <div style="margin-top:6px; font-weight:600;">Landsat 8 LST (°C)</div>
    <div class="legend-gradient" style="background:linear-gradient(90deg,#3B6E68,#71866B,#C8BE94,#D99852,#B55239,#7A2218)"></div>
    <div class="legend-minmax"><span>${rb.lst ? rb.lst.min : 41}°C</span><span>${rb.lst ? rb.lst.max : 52}°C</span></div>
  `);
}

// ==================== MAP 2: STUDY AREA MAP ====================
function initStudyAreaMap() {
  if (MAPS.study) return;
  const { map, basemaps } = createBaseMapInstance("map-study", "coord-study", PESHAWAR_CENTER, PESHAWAR_ZOOM);
  MAPS.study = map;

  const boundary = addStudyBoundary(map);
  const roadColors = { motorway: PALETTE.rust, trunk: PALETTE.terracotta, primary: PALETTE.ochre, secondary: PALETTE.sage };
  const roadsLayer = L.geoJSON(DATA_STORE.roads, {
    style: f => ({
      color: roadColors[f.properties.highway] || PALETTE.beige,
      weight: f.properties.highway === "motorway" ? 3 : (f.properties.highway === "trunk" || f.properties.highway === "primary" ? 2.2 : 1.3),
      opacity: 0.85
    }),
    onEachFeature: (f, l) => l.bindPopup(makePopupHTML(f.properties.name || "Peshawar Road", [["Highway Class", f.properties.highway], ["Source", "OpenStreetMap Overpass"]]))
  }).addTo(map);

  const waterLayer = L.geoJSON(DATA_STORE.waterways, {
    style: { color: PALETTE.waterTeal, weight: 2, opacity: 0.85 },
    onEachFeature: (f, l) => l.bindPopup(makePopupHTML(f.properties.name || "Waterway", [["Type", f.properties.waterway], ["Source", "OpenStreetMap"]]))
  }).addTo(map);

  const lmLayer = L.geoJSON(DATA_STORE.landmarks, {
    pointToLayer: (f, ll) => makeCircleMarker(ll, PALETTE.charcoal, 7.5),
    onEachFeature: (f, l) => {
      const p = f.properties;
      l.bindPopup(makePopupHTML(p.name, [["Category", p.type], ["Coordinates", `${p.lat}°N, ${p.lon}°E`]]));
    }
  }).addTo(map);

  L.control.layers(basemaps, {
    "Study Area Boundary": boundary,
    "Major Road Network (OSM)": roadsLayer,
    "Canals & Waterways (OSM)": waterLayer,
    "Key Peshawar Landmarks": lmLayer
  }, { collapsed: false }).addTo(map);

  addLegendControl(map, `
    <h4>Study Area Legend</h4>
    <div class="legend-row"><span class="legend-swatch" style="background:transparent;border:2px dashed ${PALETTE.charcoal}"></span> Greater Urban Peshawar</div>
    <div class="legend-row"><span class="legend-swatch" style="background:${PALETTE.terracotta}"></span> Motorway / Trunk / Primary</div>
    <div class="legend-row"><span class="legend-swatch" style="background:${PALETTE.sage}"></span> Secondary Roads</div>
    <div class="legend-row"><span class="legend-swatch" style="background:${PALETTE.waterTeal}"></span> Canals &amp; Rivers</div>
    <div class="legend-row"><span class="legend-circle" style="background:${PALETTE.charcoal}"></span> Urban Landmarks (12)</div>
  `);
}

// ==================== MAP 3: MODULE 01 — HEAT STRESS & COOLING ====================
function initHeatMap() {
  if (MAPS.heat) return;
  const { map, basemaps } = createBaseMapInstance("map-heat", "coord-heat", PESHAWAR_CENTER, PESHAWAR_ZOOM);
  MAPS.heat = map;

  const boundary = addStudyBoundary(map);
  const rb = DATA_STORE.rasterBounds || {};
  const lstOvl = rb.lst ? L.imageOverlay(rb.lst.file, rb.lst.bounds, { opacity: 0.72 }).addTo(map) : null;
  const ndviOvl = rb.ndvi ? L.imageOverlay(rb.ndvi.file, rb.ndvi.bounds, { opacity: 0.72 }) : null;
  const ndbiOvl = rb.ndbi ? L.imageOverlay(rb.ndbi.file, rb.ndbi.bounds, { opacity: 0.72 }) : null;
  [lstOvl, ndviOvl, ndbiOvl].forEach(o => { if (o) MAP_OVERLAY_REFS.heat.push(o); });

  const hotPolys = L.geoJSON(DATA_STORE.heatHotZones, {
    style: { color: PALETTE.rust, weight: 1.4, fillColor: PALETTE.terracotta, fillOpacity: 0.28 },
    onEachFeature: (f, l) => {
      const p = f.properties;
      l.bindPopup(makePopupHTML(`Heat Hotspot Cluster — ${p.locality}`, [
        ["Mean LST", `${p.mean_lst_c} °C`], ["Peak LST", `${p.peak_lst_c} °C`],
        ["Mean NDVI", p.mean_ndvi], ["Mean NDBI", p.mean_ndbi], ["Area", `${p.area_ha} ha`]
      ]));
    }
  });

  const coolPolys = L.geoJSON(DATA_STORE.coolZones, {
    style: { color: PALETTE.waterTeal, weight: 1.4, fillColor: PALETTE.sage, fillOpacity: 0.30 },
    onEachFeature: (f, l) => {
      const p = f.properties;
      l.bindPopup(makePopupHTML(`Cooling Pocket Zone — ${p.locality}`, [
        ["Mean LST", `${p.mean_lst_c} °C`], ["Min LST", `${p.min_lst_c} °C`],
        ["Mean NDVI", p.mean_ndvi], ["Area", `${p.area_ha} ha`]
      ]));
    }
  });

  const hotMarkers = L.geoJSON(DATA_STORE.heatHotMarkers, {
    pointToLayer: (f, ll) => makeCircleMarker(ll, PALETTE.rust, 7.5),
    onEachFeature: (f, l) => {
      const p = f.properties;
      l.bindPopup(makePopupHTML(p.label, [
        ["Mean LST", `${p.mean_lst_c} °C (+${p.delta_vs_mean_c}°C vs mean)`],
        ["Peak LST", `${p.peak_lst_c} °C`], ["Mean NDVI", p.mean_ndvi],
        ["Mean NDBI", p.mean_ndbi], ["Area", `${p.area_ha} ha`]
      ], "Landsat 8 ST_B10 skin surface temperature (not 2m air temperature)."));
    }
  }).addTo(map);

  const coolMarkers = L.geoJSON(DATA_STORE.coolMarkers, {
    pointToLayer: (f, ll) => makeCircleMarker(ll, PALETTE.waterTeal, 7.5),
    onEachFeature: (f, l) => {
      const p = f.properties;
      l.bindPopup(makePopupHTML(p.label, [
        ["Mean LST", `${p.mean_lst_c} °C (${p.delta_vs_mean_c}°C vs mean)`],
        ["Min LST", `${p.min_lst_c} °C`], ["Mean NDVI", p.mean_ndvi], ["Area", `${p.area_ha} ha`]
      ]));
    }
  }).addTo(map);

  // Interactive 750m click-anywhere inspector grid
  const gridLayer = L.geoJSON(DATA_STORE.heatGrid, {
    style: { color: "transparent", weight: 0.4, fillColor: "#000", fillOpacity: 0.01 },
    onEachFeature: (f, l) => {
      const p = f.properties;
      l.bindPopup(makePopupHTML(`750m Thermal Cell — ${p.locality}`, [
        ["Thermal Class", `<strong>${p.heat_class}</strong>`],
        ["Mean LST", `${p.mean_lst_c} °C`],
        ["Mean NDVI", p.mean_ndvi],
        ["Mean NDBI", p.mean_ndbi]
      ]));
    }
  }).addTo(map);

  const overlays = {
    "Landsat 8 LST Surface (30m)": lstOvl,
    "Landsat 8 NDVI Vegetation (30m)": ndviOvl,
    "Landsat 8 NDBI Built-up (30m)": ndbiOvl,
    "Heat Hotspot Markers (Top 15)": hotMarkers,
    "Cooling Pocket Markers (Top 15)": coolMarkers,
    "Heat Hotspot Polygons": hotPolys,
    "Cooling Pocket Polygons": coolPolys,
    "Interactive 750m Thermal Inspector": gridLayer,
    "Study Area Boundary": boundary
  };
  Object.keys(overlays).forEach(k => { if (!overlays[k]) delete overlays[k]; });
  L.control.layers(basemaps, overlays, { collapsed: false }).addTo(map);

  addLegendControl(map, `
    <h4>Heat Stress &amp; Cooling Legend</h4>
    <div style="font-weight:600;">Land Surface Temp (°C)</div>
    <div class="legend-gradient" style="background:linear-gradient(90deg,#3B6E68,#71866B,#C8BE94,#D99852,#B55239,#7A2218)"></div>
    <div class="legend-minmax"><span>${rb.lst ? rb.lst.min : 41}°C</span><span>${rb.lst ? rb.lst.max : 52}°C</span></div>
    <div style="margin-top:6px; font-weight:600;">NDVI Vegetation</div>
    <div class="legend-gradient" style="background:linear-gradient(90deg,#A48368,#D6CBB8,#B8C09B,#71866B,#1F3B28)"></div>
    <div class="legend-minmax"><span>-0.05</span><span>+0.55</span></div>
    <div style="margin-top:6px;"></div>
    <div class="legend-row"><span class="legend-circle" style="background:${PALETTE.rust}"></span> Heat Hotspot (≥ 49.4°C)</div>
    <div class="legend-row"><span class="legend-circle" style="background:${PALETTE.waterTeal}"></span> Cooling Pocket (≤ 43.3°C)</div>
  `);
}

// ==================== MAP 4: MODULE 02 — STREET VENDOR OPPORTUNITY ====================
function initVendorMap() {
  if (MAPS.vendor) return;
  const { map, basemaps } = createBaseMapInstance("map-vendor", "coord-vendor", PESHAWAR_CENTER, PESHAWAR_ZOOM);
  MAPS.vendor = map;

  const boundary = addStudyBoundary(map);
  const vColors = { High: PALETTE.terracotta, Moderate: PALETTE.ochre, Low: "#DED7C8" };

  const zoneLayer = L.geoJSON(DATA_STORE.vendorZones, {
    style: f => ({
      fillColor: vColors[f.properties.suitability_class] || "#DED7C8",
      fillOpacity: 0.58,
      color: "#C5BBA8",
      weight: 0.35
    }),
    onEachFeature: (f, l) => {
      const p = f.properties;
      l.bindPopup(makePopupHTML(`Opportunity Cell — ${p.locality}`, [
        ["Suitability Class", `<strong>${p.suitability_class}</strong> (${p.opportunity_score}/100)`],
        ["Accessibility Index", `${p.access_index}/100`],
        ["Nearest Road", `${p.road_dist_m} m`],
        ["Nearest Market", `${p.nearest_market} (${p.market_dist_m} m)`],
        ["Built-up Density", `${p.builtup_pct}%`]
      ], p.status_note));
    }
  }).addTo(map);
  MAP_OVERLAY_REFS.vendor.push(zoneLayer);

  const roadLayer = L.geoJSON(DATA_STORE.roads, {
    style: { color: PALETTE.charcoal, weight: 1.4, opacity: 0.65 }
  }).addTo(map);

  const mktLayer = L.geoJSON(DATA_STORE.vendorMarkets, {
    pointToLayer: (f, ll) => makeCircleMarker(ll, f.properties.poi_group === "Market / Commercial" ? PALETTE.sage : PALETTE.waterTeal, 5, PALETTE.ivory),
    onEachFeature: (f, l) => {
      const p = f.properties;
      l.bindPopup(makePopupHTML(p.name, [["Group", p.poi_group], ["OSM Category", p.category]]));
    }
  });

  const siteLayer = L.geoJSON(DATA_STORE.vendorSites, {
    pointToLayer: (f, ll) => makeCircleMarker(ll, PALETTE.charcoal, 7.5, PALETTE.ivory),
    onEachFeature: (f, l) => {
      const p = f.properties;
      l.bindPopup(makePopupHTML(p.site_label, [
        ["Opportunity Score", `<strong>${p.opportunity_score} / 100</strong> (${p.suitability_class})`],
        ["Accessibility Index", `${p.access_index} / 100`],
        ["Nearest Market", `${p.nearest_market} (${p.market_dist_m} m)`],
        ["Nearest Major Road", `${p.road_dist_m} m`],
        ["Built-up Density", `${p.builtup_pct}%`]
      ], p.disclaimer));
    }
  }).addTo(map);

  L.control.layers(basemaps, {
    "Potential Opportunity Zones (Grid)": zoneLayer,
    "Top 18 Candidate Opportunity Nodes": siteLayer,
    "Major Road Network (OSM)": roadLayer,
    "Existing Markets & Facilities (OSM)": mktLayer,
    "Study Area Boundary": boundary
  }, { collapsed: false }).addTo(map);

  addLegendControl(map, `
    <h4>Vendor Opportunity Legend</h4>
    <div class="legend-row"><span class="legend-swatch" style="background:${PALETTE.terracotta}"></span> High Potential (≥ 62.7)</div>
    <div class="legend-row"><span class="legend-swatch" style="background:${PALETTE.ochre}"></span> Moderate Potential (38.0–62.7)</div>
    <div class="legend-row"><span class="legend-swatch" style="background:#DED7C8"></span> Low Potential (&lt; 38.0)</div>
    <div class="legend-row"><span class="legend-circle" style="background:${PALETTE.charcoal}"></span> Proposed Opportunity Nodes</div>
    <div class="legend-row"><span class="legend-circle" style="background:${PALETTE.sage}"></span> Existing OSM Markets</div>
  `);
}

// ==================== MAP 5: MODULE 03 — HERITAGE DAMAGE RISK ====================
function initHeritageMap() {
  if (MAPS.heritage) return;
  const { map, basemaps } = createBaseMapInstance("map-heritage", "coord-heritage", HERITAGE_CENTER, HERITAGE_ZOOM);
  MAPS.heritage = map;

  const rb = DATA_STORE.rasterBounds || {};
  const ndbiOvl = rb.ndbi ? L.imageOverlay(rb.ndbi.file, rb.ndbi.bounds, { opacity: 0.45 }).addTo(map) : null;
  if (ndbiOvl) MAP_OVERLAY_REFS.heritage.push(ndbiOvl);

  const roadLayer = L.geoJSON(DATA_STORE.roads, {
    style: { color: PALETTE.charcoal, weight: 1.4, opacity: 0.5 }
  }).addTo(map);

  const makeBufferLayer = (radiusM, color, fillOp) => L.geoJSON(DATA_STORE.heritageBuffers, {
    filter: f => f.properties.buffer_m === radiusM,
    style: { color, weight: 1.3, fillColor: color, fillOpacity: fillOp, dashArray: radiusM === 500 ? "4,4" : null },
    onEachFeature: (f, l) => l.bindPopup(makePopupHTML(`${f.properties.site_name} — ${f.properties.buffer_label}`, [
      ["Exposure Class", f.properties.exposure_class],
      ["Vulnerability Score", `${f.properties.vulnerability_score} / 100`]
    ]))
  });

  const buf500 = makeBufferLayer(500, PALETTE.olive, 0.14);
  const buf300 = makeBufferLayer(300, PALETTE.ochre, 0.22).addTo(map);
  const buf100 = makeBufferLayer(100, PALETTE.terracotta, 0.34).addTo(map);

  const riskCols = { High: PALETTE.rust, Moderate: PALETTE.ochre, Low: PALETTE.sage };
  const sitesLayer = L.geoJSON(DATA_STORE.heritageSites, {
    pointToLayer: (f, ll) => makeCircleMarker(ll, riskCols[f.properties.exposure_class] || PALETTE.charcoal, 9),
    onEachFeature: (f, l) => {
      const p = f.properties;
      HERITAGE_MARKER_BY_ID[p.site_id] = l;
      l.bindPopup(makePopupHTML(`${p.name} (${p.site_id})`, [
        ["Category / Period", `${p.category} (${p.period})`],
        ["Locality", p.locality],
        ["Spatial Exposure", `<strong>${p.exposure_class}</strong> (${p.vulnerability_score}/100)`],
        ["300m Built-up", `${p.builtup_300m_pct}%`],
        ["Nearest Road", `${p.nearest_road_m} m (${p.road_len_300m_km} km in 300m)`],
        ["300m Mean LST", `${p.mean_lst_300m_c} °C`],
        ["300m Mean NDVI", p.mean_ndvi_300m],
        ["2016–2025 ΔNDBI", `${p.delta_ndbi_2016_2025 >= 0 ? "+" : ""}${p.delta_ndbi_2016_2025}`]
      ], p.assessment_note));
    }
  }).addTo(map);

  const overlays = {
    "Heritage Sites (15 Monuments)": sitesLayer,
    "100m Core Protection Buffers": buf100,
    "300m Urban Pressure Buffers": buf300,
    "500m Extended Context Buffers": buf500,
    "Landsat NDBI Built-up Exposure": ndbiOvl,
    "OSM Road Network": roadLayer
  };
  Object.keys(overlays).forEach(k => { if (!overlays[k]) delete overlays[k]; });
  L.control.layers(basemaps, overlays, { collapsed: false }).addTo(map);

  addLegendControl(map, `
    <h4>Heritage Exposure Legend</h4>
    <div class="legend-row"><span class="legend-circle" style="background:${PALETTE.rust}"></span> High Exposure (≥ 70.0)</div>
    <div class="legend-row"><span class="legend-circle" style="background:${PALETTE.ochre}"></span> Moderate Exposure (65.5–69.9)</div>
    <div class="legend-row"><span class="legend-circle" style="background:${PALETTE.sage}"></span> Low Relative Exposure (&lt; 65.5)</div>
    <div style="margin-top:5px;"></div>
    <div class="legend-row"><span class="legend-swatch" style="background:${PALETTE.terracotta};opacity:0.6"></span> 100m Core Buffer</div>
    <div class="legend-row"><span class="legend-swatch" style="background:${PALETTE.ochre};opacity:0.45"></span> 300m Pressure Buffer</div>
  `);
}

// ==================== MAP 6: MODULE 04 — URBAN FARMING SUITABILITY ====================
function initFarmingMap() {
  if (MAPS.farming) return;
  const { map, basemaps } = createBaseMapInstance("map-farming", "coord-farming", PESHAWAR_CENTER, PESHAWAR_ZOOM);
  MAPS.farming = map;

  const boundary = addStudyBoundary(map);
  const rb = DATA_STORE.rasterBounds || {};
  const suitOvl = rb.farming_suitability ? L.imageOverlay(rb.farming_suitability.file, rb.farming_suitability.bounds, { opacity: 0.72 }).addTo(map) : null;
  const lulcOvl = rb.lulc ? L.imageOverlay(rb.lulc.file, rb.lulc.bounds, { opacity: 0.72 }) : null;
  const slopeOvl = rb.slope ? L.imageOverlay(rb.slope.file, rb.slope.bounds, { opacity: 0.72 }) : null;
  const ndviOvl = rb.ndvi ? L.imageOverlay(rb.ndvi.file, rb.ndvi.bounds, { opacity: 0.72 }) : null;
  [suitOvl, lulcOvl, slopeOvl, ndviOvl].forEach(o => { if (o) MAP_OVERLAY_REFS.farming.push(o); });

  const waterLayer = L.geoJSON(DATA_STORE.waterways, {
    style: { color: PALETTE.waterTeal, weight: 2, opacity: 0.85 }
  }).addTo(map);

  const zonesLayer = L.geoJSON(DATA_STORE.farmZones, {
    style: { color: PALETTE.deepSage, weight: 1.2, fillColor: PALETTE.sage, fillOpacity: 0.25 },
    onEachFeature: (f, l) => {
      const p = f.properties;
      l.bindPopup(makePopupHTML(`High Suitability Parcel — ${p.locality}`, [
        ["Suitability Score", `${p.suitability_score} / 100`],
        ["Parcel Area", `${p.area_ha} ha`],
        ["Mean Slope", `${p.mean_slope_deg}°`],
        ["Mean NDVI", p.mean_ndvi],
        ["Waterway Distance", `${p.water_dist_m} m`]
      ]));
    }
  });

  const siteLayer = L.geoJSON(DATA_STORE.farmSites, {
    pointToLayer: (f, ll) => makeCircleMarker(ll, PALETTE.charcoal, 7.5, PALETTE.ivory),
    onEachFeature: (f, l) => {
      const p = f.properties;
      l.bindPopup(makePopupHTML(p.site_label, [
        ["Suitability Score", `<strong>${p.suitability_score} / 100</strong> (${p.suitability_class})`],
        ["Contiguous Area", `${p.area_ha} ha`],
        ["Mean Slope (DEM)", `${p.mean_slope_deg}°`],
        ["Mean NDVI", p.mean_ndvi],
        ["Canal/Water Dist.", `${p.water_dist_m} m`],
        ["Road Distance", `${p.road_dist_m} m`]
      ], p.disclaimer));
    }
  }).addTo(map);

  const overlays = {
    "Farming Suitability Classes (30m)": suitOvl,
    "ESA WorldCover 2021 LULC (30m)": lulcOvl,
    "Copernicus DEM Terrain Slope (30m)": slopeOvl,
    "Landsat 8 Vegetation NDVI (30m)": ndviOvl,
    "Top 15 Candidate Farming Pockets": siteLayer,
    "High Suitability Vector Parcels": zonesLayer,
    "Irrigation Canals & Waterways": waterLayer,
    "Study Area Boundary": boundary
  };
  Object.keys(overlays).forEach(k => { if (!overlays[k]) delete overlays[k]; });
  L.control.layers(basemaps, overlays, { collapsed: false }).addTo(map);

  addLegendControl(map, `
    <h4>Farming Suitability Legend</h4>
    <div class="legend-row"><span class="legend-swatch" style="background:#3B6644"></span> High Suitability (156.4 km²)</div>
    <div class="legend-row"><span class="legend-swatch" style="background:#9BA58A"></span> Moderate Suitability (48.5 km²)</div>
    <div class="legend-row"><span class="legend-swatch" style="background:#DFD5C2"></span> Low Suitability (1.3 km²)</div>
    <div class="legend-row"><span class="legend-swatch" style="background:#C4B7A6"></span> Built-up / Constrained</div>
    <div class="legend-row"><span class="legend-circle" style="background:${PALETTE.charcoal}"></span> Priority Farming Pockets (15)</div>
  `);
}

// ==================== POPULATE DYNAMIC KPIs, TABLE & CHARTS ====================
function populateKPIsAndTables() {
  const m1 = DATA_STORE.m1Summary;
  const m2 = DATA_STORE.m2Summary;
  const m3 = DATA_STORE.m3Summary;
  const m4 = DATA_STORE.m4Summary;

  if (m1) {
    document.getElementById("kpiMeanLst").textContent = `${m1.mean_lst_c.toFixed(1)}°C`;
    document.getElementById("kpiHotspotNote").textContent = `Hotspots ≥ ${m1.hotspot_threshold_c}°C • r(NDVI,LST) = ${m1.pearson_r_ndvi_lst}`;
    document.getElementById("m1MeanLst").textContent = `${m1.mean_lst_c}°C`;
    document.getElementById("m1RangeLst").textContent = `Range: ${m1.min_lst_c}°C – ${m1.max_lst_c}°C (SD: ${m1.std_lst_c}°C)`;
    document.getElementById("m1HotArea").textContent = `${m1.hotspot_area_km2} km²`;
    document.getElementById("m1HotThresh").textContent = `Threshold: LST ≥ ${m1.hotspot_threshold_c}°C (Mean + 1 SD)`;
    document.getElementById("m1CoolArea").textContent = `${m1.cooling_area_km2} km²`;
    document.getElementById("m1CoolThresh").textContent = `Threshold: LST ≤ ${m1.cooling_threshold_c}°C & NDVI ≥ 0.18`;
    document.getElementById("m1CorrR").textContent = `${m1.pearson_r_ndvi_lst}`;
    document.getElementById("m1CorrNdbi").textContent = `r(NDBI, LST) = +${m1.pearson_r_ndbi_lst} (built-up UHI link)`;
  }

  if (m2) {
    const hi = m2.class_breakdown[0];
    const mod = m2.class_breakdown[1];
    document.getElementById("kpiVendorArea").textContent = `${hi.Area_sq_km} km²`;
    document.getElementById("kpiVendorNote").textContent = `${m2.total_road_km} km OSM roads • ${m2.candidate_sites_count} candidate zones`;
    document.getElementById("m2HighArea").textContent = `${hi.Area_sq_km} km²`;
    document.getElementById("m2HighPct").textContent = `${hi.Area_Percent}% of study extent (Score ≥ ${m2.high_threshold})`;
    document.getElementById("m2ModArea").textContent = `${mod.Area_sq_km} km²`;
    document.getElementById("m2PoiCount").textContent = `${m2.markets_commercial_count + m2.public_facilities_count} POIs`;
    document.getElementById("m2SitesCount").textContent = `${m2.candidate_sites_count} Zones`;
  }

  if (m3) {
    document.getElementById("kpiHeritageCount").textContent = `${m3.total_sites} Sites`;
    document.getElementById("kpiHeritageNote").textContent = `${m3.high_exposure_count} High • ${m3.moderate_exposure_count} Mod • ${m3.low_exposure_count} Low exposure`;
    document.getElementById("m3HighCnt").textContent = `${m3.high_exposure_count} Sites`;
    document.getElementById("m3ModCnt").textContent = `${m3.moderate_exposure_count} Sites`;
    document.getElementById("m3LowCnt").textContent = `${m3.low_exposure_count} Sites`;
    document.getElementById("m3MeanBuilt").textContent = `${m3.mean_builtup_300m_pct}%`;
    document.getElementById("m3MeanLst").textContent = `Mean 300m LST: ${m3.mean_lst_300m_c}°C • 2016–2025 ΔNDBI`;

    const tbody = document.querySelector("#heritageTable tbody");
    if (tbody) {
      tbody.innerHTML = m3.sites.map(s => {
        const badgeCls = s.exposure_class === "High" ? "badge-high" : (s.exposure_class === "Moderate" ? "badge-mod" : "badge-low");
        return `
          <tr class="clickable-row" onclick="flyToHeritageSite('${s.site_id}', ${s.lat}, ${s.lon})">
            <td><strong>${s.name}</strong><br/><span style="font-size:0.7rem;color:var(--text-muted);">${s.site_id} • ${s.locality}</span></td>
            <td>${s.builtup_300m_pct}%</td>
            <td>${s.nearest_road_m}</td>
            <td>${s.mean_lst_300m_c}</td>
            <td><strong>${s.vulnerability_score}</strong></td>
            <td><span class="badge ${badgeCls}">${s.exposure_class}</span></td>
          </tr>
        `;
      }).join("");
    }
  }

  if (m4) {
    const hi = m4.suitability_breakdown[0];
    const mod = m4.suitability_breakdown[1];
    const con = m4.suitability_breakdown[3];
    document.getElementById("kpiFarmingArea").textContent = `${hi.Area_sq_km} km²`;
    document.getElementById("kpiFarmingNote").textContent = `${hi.Area_Percent}% High Suitability • ${m4.candidate_pockets_count} pockets`;
    document.getElementById("m4HighArea").textContent = `${hi.Area_sq_km} km²`;
    document.getElementById("m4HighPct").textContent = `${hi.Area_Percent}% of study extent (peri-urban belts)`;
    document.getElementById("m4ModArea").textContent = `${mod.Area_sq_km} km²`;
    document.getElementById("m4BuiltArea").textContent = `${con.Area_sq_km} km²`;
    document.getElementById("m4FlatPct").textContent = `${m4.pct_flat_terrain_lt5deg}%`;
    document.getElementById("m4MeanSlope").textContent = `Mean Slope: ${m4.mean_slope_deg}° (Copernicus DEM 30m)`;
  }
}

function buildCharts() {
  Chart.defaults.color = PALETTE.charcoal;
  Chart.defaults.font.family = "'Inter', 'Segoe UI', sans-serif";
  Chart.defaults.font.size = 11;

  const m1 = DATA_STORE.m1Summary;
  const m2 = DATA_STORE.m2Summary;
  const m3 = DATA_STORE.m3Summary;
  const m4 = DATA_STORE.m4Summary;

  // 1. Overview Cross-Module Area Comparison
  if (m1 && m2 && m4) {
    CHARTS.overviewMix = new Chart(document.getElementById("chartOverviewMix"), {
      type: "bar",
      data: {
        labels: ["Heat Hotspots\n(M01)", "Cooling Pockets\n(M01)", "High Vendor\nPotential (M02)", "High Farming\nSuitability (M04)", "Built-up Urban\nFootprint (M04)"],
        datasets: [{
          label: "Mapped Area (km²)",
          data: [m1.hotspot_area_km2, m1.cooling_area_km2, m2.class_breakdown[0].Area_sq_km, m4.suitability_breakdown[0].Area_sq_km, m4.suitability_breakdown[3].Area_sq_km],
          backgroundColor: [PALETTE.rust, PALETTE.waterTeal, PALETTE.ochre, PALETTE.deepSage, PALETTE.beige],
          borderColor: PALETTE.charcoal,
          borderWidth: 1,
          borderRadius: 5
        }]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, title: { display: true, text: "Area (km²)" } } } }
    });
  }

  // 2. Module 01: NDVI vs LST Profile
  if (m1 && m1.ndvi_lst_profile) {
    CHARTS.heatProfile = new Chart(document.getElementById("chartHeatProfile"), {
      type: "line",
      data: {
        labels: m1.ndvi_lst_profile.map(r => r.NDVI_Bin_Mid.toFixed(2)),
        datasets: [{
          label: "Mean Land Surface Temp (°C)",
          data: m1.ndvi_lst_profile.map(r => r.Mean_LST_C),
          borderColor: PALETTE.terracotta,
          backgroundColor: "rgba(181, 82, 57, 0.16)",
          fill: true,
          tension: 0.3,
          pointRadius: 4,
          pointBackgroundColor: PALETTE.charcoal
        }]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        scales: {
          x: { title: { display: true, text: "Landsat 8 NDVI Bin Midpoint" } },
          y: { title: { display: true, text: "Mean LST (°C)" } }
        }
      }
    });

    CHARTS.heatZones = new Chart(document.getElementById("chartHeatZones"), {
      type: "bar",
      data: {
        labels: m1.zone_breakdown.map(z => z.Thermal_Class.split("(")[0].trim()),
        datasets: [{
          label: "Area (km²)",
          data: m1.zone_breakdown.map(z => z.Area_sq_km),
          backgroundColor: [PALETTE.waterTeal, PALETTE.sage, PALETTE.sand, PALETTE.ochre, PALETTE.rust],
          borderColor: PALETTE.charcoal,
          borderWidth: 1,
          borderRadius: 4
        }]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, title: { display: true, text: "Area (km²)" } } } }
    });
  }

  // 3. Module 02: Vendor Suitability Breakdown & Top Candidate Zones
  if (m2 && DATA_STORE.vendorSites) {
    CHARTS.vendorDist = new Chart(document.getElementById("chartVendorDist"), {
      type: "doughnut",
      data: {
        labels: m2.class_breakdown.map(c => `${c.Suitability_Class} (${c.Area_sq_km} km²)`),
        datasets: [{
          data: m2.class_breakdown.map(c => c.Area_sq_km),
          backgroundColor: [PALETTE.terracotta, PALETTE.ochre, PALETTE.sand],
          borderColor: PALETTE.charcoal,
          borderWidth: 1
        }]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: "bottom" } } }
    });

    const topV = DATA_STORE.vendorSites.features.slice(0, 8).map(f => f.properties);
    CHARTS.vendorTop = new Chart(document.getElementById("chartVendorTop"), {
      type: "bar",
      data: {
        labels: topV.map(v => `#${v.rank} ${v.locality.slice(0, 16)}`),
        datasets: [{
          label: "Opportunity Score (0–100)",
          data: topV.map(v => v.opportunity_score),
          backgroundColor: PALETTE.sage,
          borderColor: PALETTE.charcoal,
          borderWidth: 1,
          borderRadius: 4
        }]
      },
      options: { indexAxis: "y", responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { min: 50, max: 100 } } }
    });
  }

  // 4. Module 03: Heritage Exposure Ranking
  if (m3) {
    const sites = [...m3.sites];
    const rMap = { High: PALETTE.rust, Moderate: PALETTE.ochre, Low: PALETTE.sage };
    CHARTS.heritageRank = new Chart(document.getElementById("chartHeritageRank"), {
      type: "bar",
      data: {
        labels: sites.map(s => `${s.site_id.replace("PES-", "")}: ${s.name.slice(0, 18)}`),
        datasets: [{
          label: "Spatial Exposure Score (0–100)",
          data: sites.map(s => s.vulnerability_score),
          backgroundColor: sites.map(s => rMap[s.exposure_class]),
          borderColor: PALETTE.charcoal,
          borderWidth: 0.8,
          borderRadius: 3
        }]
      },
      options: { indexAxis: "y", responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { min: 0, max: 100 } } }
    });
  }

  // 5. Module 04: Farming Suitability & ESA WorldCover LULC
  if (m4) {
    CHARTS.farmSuit = new Chart(document.getElementById("chartFarmSuit"), {
      type: "bar",
      data: {
        labels: m4.suitability_breakdown.map(r => r.Suitability_Class),
        datasets: [{
          label: "Area (km²)",
          data: m4.suitability_breakdown.map(r => r.Area_sq_km),
          backgroundColor: [PALETTE.deepSage, PALETTE.olive, "#DFD5C2", PALETTE.beige],
          borderColor: PALETTE.charcoal,
          borderWidth: 1,
          borderRadius: 4
        }]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, title: { display: true, text: "Area (km²)" } } } }
    });

    CHARTS.farmLulc = new Chart(document.getElementById("chartFarmLulc"), {
      type: "doughnut",
      data: {
        labels: m4.lulc_breakdown.map(r => `${r.LULC_Class} (${r.Percent}%)`),
        datasets: [{
          data: m4.lulc_breakdown.map(r => r.Area_sq_km),
          backgroundColor: ["#2F5239", "#8A9A6E", "#B2BF8B", "#71866B", "#A65A3E", "#D4C5AA", "#4A726E"],
          borderColor: PALETTE.ivory,
          borderWidth: 1.5
        }]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: "right" } } }
    });
  }

  // 6. Research Findings Cross-Module Charts
  if (m1 && m2 && m3 && m4) {
    CHARTS.findingsCompare = new Chart(document.getElementById("chartFindingsCompare"), {
      type: "bar",
      data: {
        labels: ["M01: Heat Stress", "M02: Street Vending", "M04: Urban Farming"],
        datasets: [
          { label: "Priority / High Class (%)", data: [m1.hotspot_area_pct, m2.class_breakdown[0].Area_Percent, m4.suitability_breakdown[0].Area_Percent], backgroundColor: PALETTE.terracotta, borderRadius: 4 },
          { label: "Moderate / Cooling (%)", data: [m1.cooling_area_pct, m2.class_breakdown[1].Area_Percent, m4.suitability_breakdown[1].Area_Percent], backgroundColor: PALETTE.sage, borderRadius: 4 }
        ]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { title: { display: true, text: "Share of Greater Urban Peshawar Extent by Module (%)" } },
        scales: { y: { beginAtZero: true, max: 60 } }
      }
    });

    CHARTS.findingsHeatHeritage = new Chart(document.getElementById("chartFindingsHeatHeritage"), {
      type: "scatter",
      data: {
        datasets: [{
          label: "Heritage Sites (300m Built-up % vs. Exposure Score)",
          data: m3.sites.map(s => ({ x: s.builtup_300m_pct, y: s.vulnerability_score, name: s.name })),
          backgroundColor: PALETTE.charcoal,
          borderColor: PALETTE.terracotta,
          pointRadius: 6.5
        }]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: {
          title: { display: true, text: "Heritage Spatial Exposure vs. Surrounding 300m Built-up Density" },
          tooltip: { callbacks: { label: ctx => `${ctx.raw.name}: Built-up ${ctx.raw.x}%, Score ${ctx.raw.y}` } }
        },
        scales: {
          x: { title: { display: true, text: "300m Built-up Exposure (%)" }, min: 65, max: 100 },
          y: { title: { display: true, text: "Composite Spatial Vulnerability Score" }, min: 45, max: 80 }
        }
      }
    });
  }
}

// ==================== GLOBAL SEARCH ACROSS ALL PESHAWAR LAYERS ====================
function buildSearchIndex() {
  SEARCH_INDEX.length = 0;
  const pushFC = (fc, tab, cat, getName, getSub) => {
    if (!fc || !fc.features) return;
    fc.features.forEach(f => {
      if (!f.geometry || f.geometry.type !== "Point") return;
      const [lon, lat] = f.geometry.coordinates;
      SEARCH_INDEX.push({
        name: getName(f.properties),
        sub: getSub(f.properties),
        cat, tab, lat, lon,
        siteId: f.properties.site_id || null
      });
    });
  };
  pushFC(DATA_STORE.landmarks, "tab-study-area", "Landmark", p => p.name, p => p.type);
  pushFC(DATA_STORE.heritageSites, "tab-heritage", "Heritage Site", p => p.name, p => `${p.exposure_class} Exposure (${p.vulnerability_score}) • ${p.locality}`);
  pushFC(DATA_STORE.heatHotMarkers, "tab-heat", "Heat Hotspot", p => p.label, p => `Mean LST: ${p.mean_lst_c}°C • Peak: ${p.peak_lst_c}°C`);
  pushFC(DATA_STORE.coolMarkers, "tab-heat", "Cooling Pocket", p => p.label, p => `Mean LST: ${p.mean_lst_c}°C • NDVI: ${p.mean_ndvi}`);
  pushFC(DATA_STORE.vendorSites, "tab-vendor", "Vendor Opportunity", p => p.site_label, p => `Score: ${p.opportunity_score}/100 • Near ${p.nearest_market}`);
  pushFC(DATA_STORE.farmSites, "tab-farming", "Farming Pocket", p => p.site_label, p => `Score: ${p.suitability_score}/100 • ${p.area_ha} ha`);
}

function setupSearchUI() {
  const input = document.getElementById("globalSearchInput");
  const box = document.getElementById("globalSearchResults");
  const btn = document.getElementById("globalSearchBtn");

  const runSearch = () => {
    const q = input.value.trim().toLowerCase();
    if (!q) { box.classList.remove("open"); return; }
    const matches = SEARCH_INDEX.filter(item =>
      item.name.toLowerCase().includes(q) || item.sub.toLowerCase().includes(q) || item.cat.toLowerCase().includes(q)
    ).slice(0, 10);

    if (matches.length === 0) {
      box.innerHTML = `<div class="search-item"><strong>No local GIS match for "${input.value}"</strong><span>Try: Sethi House, Qissa Khwani, Hayatabad, Karkhano, Warsak, Saddar, Hotspot, Cooling</span></div>`;
    } else {
      box.innerHTML = matches.map((m, idx) => `
        <div class="search-item" data-sidx="${idx}">
          <strong>${m.name}</strong>
          <span>${m.cat} • ${m.sub}</span>
        </div>
      `).join("");
      box.querySelectorAll(".search-item").forEach((el, idx) => {
        el.addEventListener("click", () => {
          const item = matches[idx];
          box.classList.remove("open");
          input.value = item.name;
          switchTab(item.tab);
          setTimeout(() => {
            const mapKey = item.tab === "tab-study-area" ? "study" :
              item.tab === "tab-heat" ? "heat" :
              item.tab === "tab-vendor" ? "vendor" :
              item.tab === "tab-heritage" ? "heritage" :
              item.tab === "tab-farming" ? "farming" : "overview";
            const m = MAPS[mapKey];
            if (m) {
              m.flyTo([item.lat, item.lon], 15, { duration: 0.8 });
              if (item.siteId && HERITAGE_MARKER_BY_ID[item.siteId]) {
                setTimeout(() => HERITAGE_MARKER_BY_ID[item.siteId].openPopup(), 850);
              } else {
                L.popup().setLatLng([item.lat, item.lon]).setContent(`<strong>${item.name}</strong><br/>${item.sub}`).openOn(m);
              }
            }
          }, 260);
        });
      });
    }
    box.classList.add("open");
  };

  input.addEventListener("input", runSearch);
  btn.addEventListener("click", runSearch);
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".search-box")) box.classList.remove("open");
  });
}

// ==================== NAVIGATION, CONTROLS & UTILITIES ====================
function switchTab(tabId) {
  document.querySelectorAll(".tab-panel").forEach(p => p.classList.toggle("active", p.id === tabId));
  document.querySelectorAll(".nav-btn").forEach(b => b.classList.toggle("active", b.dataset.tab === tabId));

  const [title, sub] = TAB_TITLES[tabId] || ["Peshawar Urban WebGIS", ""];
  document.getElementById("topbarTitle").textContent = title;
  document.getElementById("topbarSubtitle").textContent = sub;

  // Close mobile sidebar
  document.getElementById("sidebar").classList.remove("open");

  // Lazy-init and refresh Leaflet map size for the active tab
  setTimeout(() => {
    if (tabId === "tab-overview") { initOverviewMap(); MAPS.overview.invalidateSize(); }
    if (tabId === "tab-study-area") { initStudyAreaMap(); MAPS.study.invalidateSize(); }
    if (tabId === "tab-heat") { initHeatMap(); MAPS.heat.invalidateSize(); }
    if (tabId === "tab-vendor") { initVendorMap(); MAPS.vendor.invalidateSize(); }
    if (tabId === "tab-heritage") { initHeritageMap(); MAPS.heritage.invalidateSize(); }
    if (tabId === "tab-farming") { initFarmingMap(); MAPS.farming.invalidateSize(); }
  }, 60);
}

window.resetMapView = function(mapKey) {
  const m = MAPS[mapKey];
  if (!m) return;
  if (mapKey === "heritage") m.setView(HERITAGE_CENTER, HERITAGE_ZOOM);
  else m.setView(PESHAWAR_CENTER, PESHAWAR_ZOOM);
};

window.toggleFullscreen = function(wrapId, mapKey) {
  const el = document.getElementById(wrapId);
  if (!el) return;
  el.classList.toggle("fullscreen-active");
  setTimeout(() => { if (MAPS[mapKey]) MAPS[mapKey].invalidateSize(); }, 180);
};

window.setOverlayOpacity = function(mapKey, val) {
  const op = parseFloat(val);
  (MAP_OVERLAY_REFS[mapKey] || []).forEach(layer => {
    if (typeof layer.setOpacity === "function") layer.setOpacity(op);
    else if (typeof layer.setStyle === "function") layer.setStyle({ fillOpacity: op });
  });
};

window.flyToHeritageSite = function(siteId, lat, lon) {
  if (!MAPS.heritage) return;
  MAPS.heritage.flyTo([lat, lon], 16, { duration: 0.75 });
  const mkr = HERITAGE_MARKER_BY_ID[siteId];
  if (mkr) setTimeout(() => mkr.openPopup(), 780);
};

window.openLightbox = function(src, caption) {
  document.getElementById("lightboxImg").src = src;
  document.getElementById("lightboxCaption").textContent = caption;
  document.getElementById("lightboxModal").classList.add("open");
};

window.closeLightbox = function() {
  document.getElementById("lightboxModal").classList.remove("open");
};

// ==================== BOOTSTRAP APPLICATION ====================
document.addEventListener("DOMContentLoaded", async () => {
  // Wire sidebar nav buttons & overview jump cards
  document.querySelectorAll(".nav-btn").forEach(btn => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });
  document.querySelectorAll(".module-card[data-jump]").forEach(card => {
    card.addEventListener("click", () => switchTab(card.dataset.jump));
  });
  document.getElementById("menuToggle").addEventListener("click", () => {
    document.getElementById("sidebar").classList.toggle("open");
  });

  await loadAllData();
  populateKPIsAndTables();
  buildCharts();
  buildSearchIndex();
  setupSearchUI();
  const params = new URLSearchParams(window.location.search);
  const startTab = params.get("tab");
  if (startTab && document.getElementById(startTab)) {
    switchTab(startTab);
  } else {
    initOverviewMap();
  }
});
