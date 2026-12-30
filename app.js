(() => {
  "use strict";

  // =========================================================
  // Configuration & Curated HK Open Places
  // =========================================================
  const KMB_API = "https://data.etabus.gov.hk/v1/transport/kmb";
  const GMB_API = "https://data.etagmb.gov.hk";
  const ALS_API = "https://www.als.gov.hk/lookup";
  const NOMINATIM_API = "https://nominatim.openstreetmap.org/search";

  const IDB_NAME = "hk_smart_bus_cache_v1";
  const IDB_STORE = "datasets";
  const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

  const QUICK_PLACES = [
    { name: "尖沙咀天星碼頭", en: "Tsim Sha Tsui Star Ferry", lat: 22.2939, lng: 114.1687, district: "油尖旺" },
    { name: "旺角朗豪坊", en: "Langham Place, Mong Kok", lat: 22.3183, lng: 114.1687, district: "油尖旺" },
    { name: "中環碼頭", en: "Central Ferry Piers", lat: 22.2869, lng: 114.1604, district: "中西區" },
    { name: "銅鑼灣崇光百貨", en: "SOGO Causeway Bay", lat: 22.2804, lng: 114.1846, district: "灣仔區" },
    { name: "沙田新城市廣場", en: "New Town Plaza, Sha Tin", lat: 22.3818, lng: 114.1881, district: "沙田區" },
    { name: "香港國際機場", en: "HK International Airport", lat: 22.3156, lng: 113.9365, district: "離島區" },
    { name: "觀塘 apm", en: "apm Kwun Tong", lat: 22.3122, lng: 114.2252, district: "觀塘區" },
    { name: "荃灣如心廣場", en: "Nina Mall, Tsuen Wan", lat: 22.3688, lng: 114.1135, district: "荃灣區" },
    { name: "屯門市廣場", en: "Tuen Mun Town Plaza", lat: 22.3929, lng: 113.9768, district: "屯門區" },
    { name: "西九龍高鐵站", en: "West Kowloon Station", lat: 22.3035, lng: 114.1646, district: "油尖旺" },
    { name: "大埔超級城", en: "Tai Po Mega Mall", lat: 22.4519, lng: 114.1695, district: "大埔區" },
    { name: "將軍澳 PopCorn", en: "PopCorn Tseung Kwan O", lat: 22.3078, lng: 114.2597, district: "西貢區" }
  ];

  const SAMPLES = {
    "mk-tst": { from: QUICK_PLACES[1], to: QUICK_PLACES[0] },
    "st-mkt": { from: QUICK_PLACES[4], to: QUICK_PLACES[1] },
    "kt-cwb": { from: QUICK_PLACES[6], to: QUICK_PLACES[3] },
    "mk-air": { from: QUICK_PLACES[1], to: QUICK_PLACES[5] }
  };

  // =========================================================
  // App State
  // =========================================================
  const state = {
    dataReady: false,
    stopsMap: new Map(),      // stopId -> { id, name_tc, name_en, lat, lng }
    stopsList: [],            // array of stops
    routesMap: new Map(),     // key -> route info
    routeStopsMap: new Map(), // key -> [{ seq, stopId }]
    stopToRoutes: new Map(),  // stopId -> [{ key, seq }]

    mode: "route",            // "route" | "nearby"
    origin: null,             // { name, en, lat, lng }
    dest: null,               // { name, en, lat, lng }
    pickingMode: null,        // null | "origin" | "dest"
    sortMode: "time",         // "time" | "smart" | "mixed" | "mtr" | "bus" | "ctb" | "minibus" | "walk" | "direct"

    prefs: {
      wheelchair: false,
      minWalk: false,
      avoidUphill: false,
      arriveBy: ""            // "HH:MM"
    },
    gmbRouteCodes: { HKI: [], KLN: [], NT: [] },
    gmbCatalog: [],           // lightweight searchable GMB summaries

    results: [],
    selectedResultId: null,
    etaCache: new Map(),      // `${stopId}|${route}|${serviceType}` -> { ts, items }
    nearbyStops: [],

    map: null,
    layers: {
      origin: null,
      dest: null,
      route: null,
      nearby: null
    }
  };

  // =========================================================
  // DOM References
  // =========================================================
  const el = {
    statusDot: document.getElementById("statusDot"),
    statusLabel: document.getElementById("statusLabel"),
    tabRoute: document.getElementById("tabRoute"),
    tabDirectory: document.getElementById("tabDirectory"),
    tabNearby: document.getElementById("tabNearby"),
    routePanel: document.getElementById("routePanel"),
    directoryPanel: document.getElementById("directoryPanel"),
    nearbyPanel: document.getElementById("nearbyPanel"),

    dirSearchInput: document.getElementById("dirSearchInput"),
    dirStats: document.getElementById("dirStats"),
    directoryList: document.getElementById("directoryList"),
    directoryDetail: document.getElementById("directoryDetail"),

    aiStatusBadge: document.getElementById("aiStatusBadge"),
    openAiSettingsBtn: document.getElementById("openAiSettingsBtn"),
    aiSettingsModal: document.getElementById("aiSettingsModal"),
    closeAiModalBtn: document.getElementById("closeAiModalBtn"),
    geminiKeyInput: document.getElementById("geminiKeyInput"),
    geminiModelSelect: document.getElementById("geminiModelSelect"),
    aiModalStatus: document.getElementById("aiModalStatus"),
    clearAiKeyBtn: document.getElementById("clearAiKeyBtn"),
    testAiKeyBtn: document.getElementById("testAiKeyBtn"),
    saveAiKeyBtn: document.getElementById("saveAiKeyBtn"),

    originInput: document.getElementById("originInput"),
    destInput: document.getElementById("destInput"),
    originSuggestions: document.getElementById("originSuggestions"),
    destSuggestions: document.getElementById("destSuggestions"),
    locateOriginBtn: document.getElementById("locateOriginBtn"),
    voiceOriginBtn: document.getElementById("voiceOriginBtn"),
    voiceDestBtn: document.getElementById("voiceDestBtn"),
    clearDestBtn: document.getElementById("clearDestBtn"),
    swapBtn: document.getElementById("swapBtn"),
    pickOriginMapBtn: document.getElementById("pickOriginMapBtn"),
    pickDestMapBtn: document.getElementById("pickDestMapBtn"),
    findRoutesBtn: document.getElementById("findRoutesBtn"),

    wheelchairToggle: document.getElementById("wheelchairToggle"),
    minWalkToggle: document.getElementById("minWalkToggle"),
    avoidUphillToggle: document.getElementById("avoidUphillToggle"),
    arriveByInput: document.getElementById("arriveByInput"),
    clearTimeBtn: document.getElementById("clearTimeBtn"),
    askInput: document.getElementById("askInput"),
    askBtn: document.getElementById("askBtn"),
    advisorBubble: document.getElementById("advisorBubble"),

    presetsGrid: document.getElementById("presetsGrid"),
    presetModal: document.getElementById("presetModal"),
    presetModalTitle: document.getElementById("presetModalTitle"),
    closePresetModalBtn: document.getElementById("closePresetModalBtn"),
    presetLabelInput: document.getElementById("presetLabelInput"),
    presetUseOriginBtn: document.getElementById("presetUseOriginBtn"),
    presetUseDestBtn: document.getElementById("presetUseDestBtn"),
    presetUseGpsBtn: document.getElementById("presetUseGpsBtn"),
    presetPickMapBtn: document.getElementById("presetPickMapBtn"),
    presetPlaceSearchInput: document.getElementById("presetPlaceSearchInput"),
    presetPlaceSuggestions: document.getElementById("presetPlaceSuggestions"),
    presetSelectedInfo: document.getElementById("presetSelectedInfo"),
    presetResetBtn: document.getElementById("presetResetBtn"),
    presetSaveBtn: document.getElementById("presetSaveBtn"),

    quickPlaces: document.getElementById("quickPlaces"),
    quickChips: document.getElementById("quickChips"),
    filterBar: document.getElementById("filterBar"),
    progressBanner: document.getElementById("progressBanner"),
    progressText: document.getElementById("progressText"),
    resultsContainer: document.getElementById("resultsContainer"),
    detailView: document.getElementById("detailView"),

    nearbyLocateBtn: document.getElementById("nearbyLocateBtn"),
    nearbyList: document.getElementById("nearbyList"),

    mapPickBanner: document.getElementById("mapPickBanner"),
    mapPickBannerText: document.getElementById("mapPickBannerText"),
    cancelMapPickBtn: document.getElementById("cancelMapPickBtn"),
    fabLocate: document.getElementById("fabLocate"),
    fabFit: document.getElementById("fabFit"),
    toast: document.getElementById("toast")
  };

  // =========================================================
  // Utility Helpers
  // =========================================================
  function showToast(msg, duration = 2600) {
    el.toast.textContent = msg;
    el.toast.classList.remove("hidden");
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => {
      el.toast.classList.add("hidden");
    }, duration);
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function haversineMeters(lat1, lon1, lat2, lon2) {
    const R = 6371000;
    const toRad = d => (d * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function formatDist(meters) {
    if (meters < 1000) return `${Math.round(meters)} 米`;
    return `${(meters / 1000).toFixed(1)} 公里`;
  }

  function walkMinutes(meters) {
    // Realistic HK pedestrian speed (~72 m/min accounting for crossings)
    return Math.max(1, Math.round(meters / 72));
  }

  function isTouristRoute(routeInfo) {
    const r = routeInfo.route || "";
    return /^(HK\d|PN\d|SP\d|R\d{2})/i.test(r) || /九巴遊香港|開篷|特別線/.test(routeInfo.dest_tc || "");
  }

  function isLwbRoute(routeCode) {
    return /^(A|E|NA|S|R8|X33|X36|X40|X43|X47)/i.test(routeCode);
  }

  function getRouteBadgeClass(routeCode) {
    return isLwbRoute(routeCode) ? "lwb" : "";
  }

  function setStatus(type, label) {
    el.statusDot.className = `status-dot ${type}`;
    el.statusLabel.textContent = label;
  }

  function cleanStopName(name) {
    if (!name) return "";
    // Remove internal KMB stop code suffixes like "(MK101)" for cleaner display
    return name.replace(/\s*\([A-Z]{2}\d{2,4}\)\s*/g, "").trim();
  }

  function routeKey(route, bound, serviceType) {
    return `${route}|${bound}|${serviceType}`;
  }

  function debounce(fn, wait = 260) {
    let t;
    return (...args) => {
      clearTimeout(t);
      t = setTimeout(() => fn(...args), wait);
    };
  }

  // =========================================================
  // IndexedDB Cache Layer
  // =========================================================
  function openDB() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function idbGet(key) {
    try {
      const db = await openDB();
      return await new Promise((resolve) => {
        const tx = db.transaction(IDB_STORE, "readonly");
        const req = tx.objectStore(IDB_STORE).get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      });
    } catch {
      return null;
    }
  }

  async function idbSet(key, value) {
    try {
      const db = await openDB();
      await new Promise((resolve) => {
        const tx = db.transaction(IDB_STORE, "readwrite");
        tx.objectStore(IDB_STORE).put(value, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {
      // Ignore storage quota errors
    }
  }

  // =========================================================
  // Load & Index HK Open Data (KMB / LWB)
  // =========================================================
  async function loadOpenData() {
    setStatus("loading", "載入開放數據…");
    try {
      const cached = await idbGet("kmb_bundle");
      let bundle = null;

      if (cached && Date.now() - cached.savedAt < CACHE_TTL_MS && cached.stops?.length) {
        bundle = cached;
        setStatus("ready", "數據已快取");
      } else {
        setStatus("loading", "下載路線圖…");
        const [stopRes, routeRes, routeStopRes] = await Promise.all([
          fetch(`${KMB_API}/stop`),
          fetch(`${KMB_API}/route/`),
          fetch(`${KMB_API}/route-stop/`)
        ]);

        if (!stopRes.ok || !routeRes.ok || !routeStopRes.ok) {
          throw new Error("KMB Open Data API error");
        }

        const [stopJson, routeJson, routeStopJson] = await Promise.all([
          stopRes.json(),
          routeRes.json(),
          routeStopRes.json()
        ]);

        bundle = {
          savedAt: Date.now(),
          stops: stopJson.data || [],
          routes: routeJson.data || [],
          routeStops: routeStopJson.data || []
        };

        // Store asynchronously without blocking UI
        idbSet("kmb_bundle", bundle);
      }

      buildGraphIndex(bundle);
      state.dataReady = true;
      setStatus("ready", `${state.stopsList.length} 站已就緒`);
      updateDirStats();

      // If user already picked origin & dest before load finished, auto-search
      if (state.origin && state.dest) {
        runRouteSearch();
      }
      // Load Green Minibus (GMB) route directory in the background
      loadGmbDirectory();
    } catch (err) {
      console.error("Failed to load HK open bus data:", err);
      setStatus("error", "連線失敗");
      showToast("無法載入香港巴士開放數據，請檢查網絡連線後重試。", 4500);
    }
  }

  function buildGraphIndex(bundle) {
    state.stopsMap.clear();
    state.stopsList = [];
    state.routesMap.clear();
    state.routeStopsMap.clear();
    state.stopToRoutes.clear();

    for (const s of bundle.stops) {
      const lat = parseFloat(s.lat);
      const lng = parseFloat(s.long);
      if (Number.isNaN(lat) || Number.isNaN(lng)) continue;
      const obj = {
        id: s.stop,
        name_tc: cleanStopName(s.name_tc),
        name_en: cleanStopName(s.name_en),
        lat,
        lng
      };
      state.stopsMap.set(s.stop, obj);
      state.stopsList.push(obj);
    }

    for (const r of bundle.routes) {
      const key = routeKey(r.route, r.bound, r.service_type);
      state.routesMap.set(key, {
        key,
        route: r.route,
        bound: r.bound,
        service_type: r.service_type,
        orig_tc: r.orig_tc,
        orig_en: r.orig_en,
        dest_tc: r.dest_tc,
        dest_en: r.dest_en,
        isLwb: isLwbRoute(r.route)
      });
    }

    for (const rs of bundle.routeStops) {
      if (!state.stopsMap.has(rs.stop)) continue;
      const key = routeKey(rs.route, rs.bound, rs.service_type);
      if (!state.routesMap.has(key)) continue;

      const seq = Number(rs.seq);
      if (!state.routeStopsMap.has(key)) {
        state.routeStopsMap.set(key, []);
      }
      state.routeStopsMap.get(key).push({ seq, stopId: rs.stop });

      if (!state.stopToRoutes.has(rs.stop)) {
        state.stopToRoutes.set(rs.stop, []);
      }
      state.stopToRoutes.get(rs.stop).push({ key, seq });
    }

    for (const arr of state.routeStopsMap.values()) {
      arr.sort((a, b) => a.seq - b.seq);
    }
  }

  // =========================================================
  // Leaflet Map Controller
  // =========================================================
  function initMap() {
    state.map = L.map("map", {
      zoomControl: true,
      center: [22.3193, 114.1694], // Hong Kong center (Mong Kok / Kowloon)
      zoom: 12
    });

    // Base Map Layers: Google Maps (default), Google Satellite Hybrid, OpenStreetMap
    state.baseLayers = {
      google: L.tileLayer("https://mt1.google.com/vt/lyrs=m&hl=zh-TW&x={x}&y={y}&z={z}", {
        attribution: '&copy; Google Maps',
        maxZoom: 20,
        minZoom: 10
      }),
      satellite: L.tileLayer("https://mt1.google.com/vt/lyrs=y&hl=zh-TW&x={x}&y={y}&z={z}", {
        attribution: '&copy; Google Maps Satellite',
        maxZoom: 20,
        minZoom: 10
      }),
      osm: L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors',
        maxZoom: 19,
        minZoom: 10
      })
    };
    state.baseLayers.google.addTo(state.map);

    // Layer switcher events
    document.querySelectorAll(".layer-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.layer;
        if (!state.baseLayers[key]) return;
        Object.values(state.baseLayers).forEach(l => state.map.removeLayer(l));
        state.baseLayers[key].addTo(state.map);
        document.querySelectorAll(".layer-btn").forEach(b => b.classList.toggle("active", b === btn));
      });
    });

    // Ensure map cleanly refreshes on container or window resize
    const mapEl = document.getElementById("map");
    if (window.ResizeObserver && mapEl) {
      new ResizeObserver(() => state.map.invalidateSize()).observe(mapEl);
    }
    window.addEventListener("resize", () => state.map.invalidateSize());

    state.layers.route = L.layerGroup().addTo(state.map);
    state.layers.nearby = L.layerGroup().addTo(state.map);

    state.map.on("click", handleMapClick);
  }

  function makePinIcon(label, type) {
    return L.divIcon({
      className: "",
      html: `<div class="custom-pin ${type}"><span>${label}</span></div>`,
      iconSize: [30, 30],
      iconAnchor: [15, 30],
      popupAnchor: [0, -28]
    });
  }

  function makeBusStopIcon(cls = "") {
    return L.divIcon({
      className: "",
      html: `<div class="bus-stop-pin ${cls}">🚌</div>`,
      iconSize: [24, 24],
      iconAnchor: [12, 12],
      popupAnchor: [0, -12]
    });
  }

  function updateEndpointMarkers() {
    if (state.layers.origin) {
      state.map.removeLayer(state.layers.origin);
      state.layers.origin = null;
    }
    if (state.layers.dest) {
      state.map.removeLayer(state.layers.dest);
      state.layers.dest = null;
    }

    if (state.origin) {
      state.layers.origin = L.marker([state.origin.lat, state.origin.lng], {
        icon: makePinIcon("A", "origin"),
        zIndexOffset: 600
      })
        .addTo(state.map)
        .bindPopup(`<strong>起點</strong><br>${escapeHtml(state.origin.name)}`);
    }

    if (state.dest) {
      state.layers.dest = L.marker([state.dest.lat, state.dest.lng], {
        icon: makePinIcon("B", "dest"),
        zIndexOffset: 600
      })
        .addTo(state.map)
        .bindPopup(`<strong>目的地</strong><br>${escapeHtml(state.dest.name)}`);
    }
  }

  function fitCurrentView() {
    const bounds = [];
    if (state.origin) bounds.push([state.origin.lat, state.origin.lng]);
    if (state.dest) bounds.push([state.dest.lat, state.dest.lng]);

    if (state.layers.route && state.layers.route.getLayers().length) {
      state.layers.route.eachLayer(layer => {
        if (layer.getBounds) {
          const b = layer.getBounds();
          if (b.isValid()) {
            bounds.push([b.getSouthWest().lat, b.getSouthWest().lng]);
            bounds.push([b.getNorthEast().lat, b.getNorthEast().lng]);
          }
        } else if (layer.getLatLng) {
          const ll = layer.getLatLng();
          bounds.push([ll.lat, ll.lng]);
        }
      });
    }

    if (bounds.length >= 2) {
      state.map.fitBounds(bounds, { padding: [46, 46], maxZoom: 16 });
    } else if (bounds.length === 1) {
      state.map.setView(bounds[0], 15);
    }
  }

  function drawJourneyOnMap(journey) {
    state.layers.route.clearLayers();
    if (!journey) return;

    const addWalkLine = (from, to, slopeInfo) => {
      const isSteep = slopeInfo?.level === "steep";
      const isDown = slopeInfo?.level === "downhill";
      const color = isSteep ? "#ea580c" : isDown ? "#0284c7" : "#475569";
      const weight = isSteep ? 4.5 : 4;
      const poly = L.polyline([[from.lat, from.lng], [to.lat, to.lng]], {
        color,
        weight,
        dashArray: "7 8",
        opacity: 0.92
      }).addTo(state.layers.route);

      // Upgrade asynchronously to REAL OSM routed-foot pedestrian path + slope-colored elevation segments!
      if (window.HKWalking) {
        const activeLayer = state.layers.route;
        window.HKWalking.getWalkingRoute(from, to).then(walkData => {
          if (!walkData || !activeLayer.hasLayer(poly)) return;
          if (walkData.profile?.segments?.length >= 2 && walkData.isRealFoot) {
            // Draw the real full pedestrian line in base dashed style, then overlay steep/downhill color segments
            poly.setLatLngs(walkData.coords);
            for (const seg of walkData.profile.segments) {
              if (seg.level !== "flat") {
                L.polyline(seg.coords, {
                  color: seg.color,
                  weight: seg.level === "steep" ? 5 : 4.5,
                  dashArray: "5 7",
                  opacity: 0.95
                }).addTo(activeLayer);
              }
            }
          } else if (walkData.coords?.length) {
            poly.setLatLngs(walkData.coords);
          }
        });
      }
    };

    const drawLeg = (leg, legIndex) => {
      const coords = leg.stops.map(s => [s.lat, s.lng]);
      const lineColor = leg.routeInfo.isMtr
        ? (leg.routeInfo.color || "#007dc5")
        : leg.routeInfo.isGmb
          ? "#00843d"
          : leg.routeInfo.isLwb
            ? "#f57c00"
            : legIndex === 1
              ? "#2563eb"
              : "#d90429";
      const iconCls = leg.routeInfo.isMtr
        ? "mtr"
        : leg.routeInfo.isGmb
          ? "gmb"
          : leg.routeInfo.isLwb
            ? "lwb"
            : legIndex === 1
              ? "transfer"
              : "";
      const pinEmoji = leg.routeInfo.isMtr ? "🚇" : leg.routeInfo.isGmb ? "🚐" : "🚌";

      const routePoly = L.polyline(coords, {
        color: lineColor,
        weight: 6,
        opacity: 0.9,
        dashArray: leg.routeInfo.isMtr ? "10 4" : undefined,
        lineJoin: "round",
        lineCap: "round"
      }).addTo(state.layers.route);

      // Snap road vehicles (Bus / Green Minibus / Red Minibus) to real HK roads just like Google Maps!
      if (!leg.routeInfo.isMtr && window.HKWalking?.getRoadRoute && leg.stops.length >= 2) {
        const activeLayer = state.layers.route;
        window.HKWalking.getRoadRoute(leg.stops).then(roadCoords => {
          if (roadCoords && roadCoords.length >= 2 && activeLayer.hasLayer(routePoly)) {
            routePoly.setLatLngs(roadCoords);
          }
        });
      }

      // Intermediate dots
      for (let i = 1; i < leg.stops.length - 1; i++) {
        const s = leg.stops[i];
        L.circleMarker([s.lat, s.lng], {
          radius: 4.5,
          color: "#fff",
          weight: 1.5,
          fillColor: lineColor,
          fillOpacity: 1
        })
          .bindPopup(`<strong>${escapeHtml(s.name_tc)}</strong><br><small>${escapeHtml(s.name_en || "")}</small>`)
          .addTo(state.layers.route);
      }

      // Boarding & Alighting Markers
      const board = leg.boardStop;
      const alight = leg.alightStop;

      const makeIcon = () => L.divIcon({
        className: "",
        html: `<div class="bus-stop-pin ${iconCls}">${pinEmoji}</div>`,
        iconSize: [24, 24],
        iconAnchor: [12, 12],
        popupAnchor: [0, -12]
      });

      L.marker([board.lat, board.lng], { icon: makeIcon(), zIndexOffset: 500 })
        .bindPopup(
          `<strong>上車站 · ${escapeHtml(leg.routeInfo.route)}</strong><br>${escapeHtml(board.name_tc)}<br><small>${escapeHtml(board.name_en || "")}</small>`
        )
        .addTo(state.layers.route);

      L.marker([alight.lat, alight.lng], { icon: makeIcon(), zIndexOffset: 500 })
        .bindPopup(
          `<strong>落車站 · ${escapeHtml(leg.routeInfo.route)}</strong><br>${escapeHtml(alight.name_tc)}<br><small>${escapeHtml(alight.name_en || "")}</small>`
        )
        .addTo(state.layers.route);
    };

    // Start walk
    addWalkLine(state.origin, journey.legs[0].boardStop, journey.terrain?.walkToSlope);

    if (journey.legs.length === 1) {
      drawLeg(journey.legs[0], 0);
      addWalkLine(journey.legs[0].alightStop, state.dest, journey.terrain?.walkFromSlope);
    } else {
      drawLeg(journey.legs[0], 0);
      if (journey.transferWalkDist > 15) {
        addWalkLine(journey.legs[0].alightStop, journey.legs[1].boardStop);
      }
      drawLeg(journey.legs[1], 1);
      addWalkLine(journey.legs[1].alightStop, state.dest, journey.terrain?.walkFromSlope);
    }

    fitCurrentView();
  }

  function startMapPick(target) {
    state.pickingMode = target;
    el.pickOriginMapBtn.classList.toggle("picking", target === "origin");
    el.pickDestMapBtn.classList.toggle("picking", target === "dest");
    el.mapPickBanner.classList.remove("hidden");
    el.mapPickBannerText.textContent =
      target === "origin"
        ? "📍 請喺地圖上點選【起點】位置"
        : target === "preset"
          ? `📌 請喺地圖上點選常設地點位置`
          : "🎯 請喺地圖上點選【目的地】位置";
    state.map.getContainer().style.cursor = "crosshair";
  }

  function stopMapPick() {
    state.pickingMode = null;
    el.pickOriginMapBtn.classList.remove("picking");
    el.pickDestMapBtn.classList.remove("picking");
    el.mapPickBanner.classList.add("hidden");
    state.map.getContainer().style.cursor = "";
  }

  async function handleMapClick(e) {
    const { lat, lng } = e.latlng;

    if (state.mode === "nearby" && !state.pickingMode) {
      exploreNearby(lat, lng, `地圖位置 (${lat.toFixed(4)}, ${lng.toFixed(4)})`);
      return;
    }

    if (state.pickingMode) {
      const target = state.pickingMode;
      stopMapPick();
      const label = `${lat.toFixed(4)}, ${lng.toFixed(4)}`;

      if (target === "preset") {
        pendingPresetPlace = { name: `地圖點選 (${label})`, en: "", lat, lng };
        el.presetPlaceSearchInput.value = pendingPresetPlace.name;
        el.presetSelectedInfo.className = "modal-status";
        el.presetSelectedInfo.textContent = `已從地圖點選：${lat.toFixed(4)}, ${lng.toFixed(4)}（正在查詢地址…）`;
        el.presetModal.classList.remove("hidden");
        // Reverse lookup street/building name
        fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=17&accept-language=zh-HK,en`)
          .then(r => (r.ok ? r.json() : null))
          .then(data => {
            const shortName =
              data?.name ||
              data?.address?.road ||
              data?.address?.suburb ||
              data?.address?.neighbourhood ||
              data?.display_name?.split(",")[0];
            if (shortName && pendingPresetPlace && pendingPresetPlace.lat === lat && pendingPresetPlace.lng === lng) {
              pendingPresetPlace.name = shortName;
              el.presetPlaceSearchInput.value = shortName;
              el.presetSelectedInfo.textContent = `已從地圖點選：${shortName} (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
            }
          })
          .catch(() => {});
        return;
      }

      const place = { name: `地圖點選 (${label})`, en: "", lat, lng };
      setEndpoint(target, place);
      reverseLabelLookup(target, lat, lng);
      if (state.origin && state.dest) {
        runRouteSearch();
      }
    }
  }

  async function reverseLabelLookup(target, lat, lng) {
    try {
      const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=17&accept-language=zh-HK,en`;
      const res = await fetch(url);
      if (!res.ok) return;
      const data = await res.json();
      const shortName =
        data?.name ||
        data?.address?.road ||
        data?.address?.suburb ||
        data?.address?.neighbourhood ||
        data?.display_name?.split(",")[0];
      if (shortName) {
        const updated = { name: shortName, en: "", lat, lng };
        setEndpoint(target, updated, true);
      }
    } catch {
      // Keep coordinate label silently
    }
  }

  // =========================================================
  // Location Search (HK Gov ALS + Nominatim + Local Stops)
  // =========================================================
  async function searchPlaces(query) {
    const q = query.trim();
    if (!q) return [];
    const ql = q.toLowerCase();
    const out = [];
    const seen = new Set();

    const pushUnique = (item) => {
      const key = `${item.name}|${item.lat.toFixed(3)}|${item.lng.toFixed(3)}`;
      if (seen.has(key)) return;
      seen.add(key);
      out.push(item);
    };

    // 0. Core District / Hub lookup (Google Maps-style: saying just "美孚" snaps to its busy core hub!)
    if (window.HKPlaces) {
      const coreHits = window.HKPlaces.matchCoreHubs(q);
      for (const c of coreHits) {
        pushUnique(c);
      }
    }

    // 1. Curated Quick Places
    for (const p of QUICK_PLACES) {
      if (
        p.name.toLowerCase().includes(ql) ||
        p.en.toLowerCase().includes(ql) ||
        p.district.toLowerCase().includes(ql)
      ) {
        pushUnique({ name: p.name, en: p.en, sub: p.district, lat: p.lat, lng: p.lng, source: "熱門" });
      }
    }

    // 2. Live KMB Bus Stop match (fast local search)
    if (state.stopsList.length && q.length >= 2) {
      let stopHits = 0;
      for (const s of state.stopsList) {
        if (s.name_tc.toLowerCase().includes(ql) || s.name_en.toLowerCase().includes(ql)) {
          pushUnique({
            name: s.name_tc,
            en: s.name_en,
            sub: "巴士站",
            lat: s.lat,
            lng: s.lng,
            source: "巴士站"
          });
          if (++stopHits >= 3) break;
        }
      }
    }

    // 3. Parallel HK Gov ALS + OpenStreetMap Nominatim
    const [alsRes, nomRes] = await Promise.allSettled([
      fetch(`${ALS_API}?q=${encodeURIComponent(q)}&n=6`, {
        headers: { Accept: "application/json", "Accept-Language": "zh-Hant,en" }
      }).then(r => (r.ok ? r.json() : null)),
      fetch(`${NOMINATIM_API}?format=json&countrycodes=hk&accept-language=zh-HK,en&limit=5&q=${encodeURIComponent(q)}`).then(r =>
        r.ok ? r.json() : null
      )
    ]);

    if (alsRes.status === "fulfilled" && alsRes.value?.SuggestedAddress) {
      for (const addr of alsRes.value.SuggestedAddress) {
        const geo = addr?.Address?.PremisesAddress?.GeospatialInformation;
        const lat = parseFloat(geo?.Latitude);
        const lng = parseFloat(geo?.Longitude);
        if (Number.isNaN(lat) || Number.isNaN(lng)) continue;

        const chi = addr?.Address?.PremisesAddress?.ChiPremisesAddress;
        const eng = addr?.Address?.PremisesAddress?.EngPremisesAddress;
        const title =
          chi?.BuildingName ||
          chi?.ChiEstate?.EstateName ||
          chi?.ChiStreet?.StreetName ||
          eng?.BuildingName ||
          q;
        const sub = [chi?.ChiDistrict?.DcDistrict, chi?.ChiStreet?.StreetName].filter(Boolean).join(" · ");
        pushUnique({
          name: title,
          en: eng?.BuildingName || "",
          sub: sub || "香港政府地址搜尋",
          lat,
          lng,
          source: "ALS"
        });
      }
    }

    if (nomRes.status === "fulfilled" && Array.isArray(nomRes.value)) {
      for (const item of nomRes.value) {
        const lat = parseFloat(item.lat);
        const lng = parseFloat(item.lon);
        if (Number.isNaN(lat) || Number.isNaN(lng)) continue;
        const parts = (item.display_name || "").split(",");
        pushUnique({
          name: item.name || parts[0]?.trim() || q,
          en: "",
          sub: parts.slice(1, 3).join(",").trim(),
          lat,
          lng,
          source: "OSM"
        });
      }
    }

    return out.slice(0, 10);
  }

  function renderSuggestions(dropdown, items, target) {
    if (!items.length) {
      dropdown.innerHTML = `<div class="suggestion-item"><div class="suggestion-main"><div class="suggestion-title" style="color:#64748b">找不到相關地點</div><div class="suggestion-sub">建議嘗試輸入地區名、建築物名稱或直接喺地圖點選</div></div></div>`;
      dropdown.classList.remove("hidden");
      return;
    }

    dropdown.innerHTML = items
      .map(
        (item, idx) => `
      <div class="suggestion-item" data-idx="${idx}">
        <span class="suggestion-icon">${item.source === "巴士站" ? "🚌" : "📍"}</span>
        <div class="suggestion-main">
          <div class="suggestion-title">${escapeHtml(item.name)}</div>
          <div class="suggestion-sub">${escapeHtml(item.sub || item.en || "")}</div>
        </div>
        <span class="suggestion-badge ${item.source === "核心地段" ? "core" : ""}">${escapeHtml(item.source)}</span>
      </div>`
      )
      .join("");

    dropdown.classList.remove("hidden");

    dropdown.querySelectorAll(".suggestion-item").forEach((node) => {
      const selectItem = (e) => {
        if (e.cancelable) e.preventDefault();
        const item = items[Number(node.dataset.idx)];
        if (!item) return;
        setEndpoint(target, item);
        dropdown.classList.add("hidden");
        if (state.origin && state.dest) {
          runRouteSearch();
        }
      };
      // Use pointerdown/touchend/click for reliable selection on iPhone/iPad Safari
      node.addEventListener("pointerdown", selectItem);
      node.addEventListener("mousedown", selectItem);
      node.addEventListener("click", selectItem);
    });
  }

  function setEndpoint(target, place, quiet = false) {
    if (target === "origin") {
      state.origin = place;
      el.originInput.value = place ? place.name : "";
    } else {
      state.dest = place;
      el.destInput.value = place ? place.name : "";
      el.clearDestBtn.classList.toggle("hidden", !place);
    }
    updateEndpointMarkers();
    if (!quiet && place) {
      if (state.origin && state.dest) {
        fitCurrentView();
      } else {
        state.map.setView([place.lat, place.lng], 15);
      }
    }
  }

  // =========================================================
  // Smart Bus Route Finder (Direct + 1-Transfer)
  // =========================================================
  function findNearbyStops(lat, lng, maxRadius = 1100, limit = 30) {
    const hits = [];
    for (const s of state.stopsList) {
      // Fast bounding box pre-filter (~0.012 deg ~ 1.3km)
      if (Math.abs(s.lat - lat) > 0.013 || Math.abs(s.lng - lng) > 0.013) continue;
      const dist = haversineMeters(lat, lng, s.lat, s.lng);
      if (dist <= maxRadius) {
        hits.push({ stop: s, dist });
      }
    }
    hits.sort((a, b) => a.dist - b.dist);
    return hits.slice(0, limit);
  }

  function computeRoutes(origin, dest) {
    // Expand search radii smartly so every location in HK gets results
    let startStops = findNearbyStops(origin.lat, origin.lng, 550, 28);
    if (startStops.length < 6) startStops = findNearbyStops(origin.lat, origin.lng, 1000, 32);
    if (startStops.length < 3) startStops = findNearbyStops(origin.lat, origin.lng, 1800, 32);

    let destStops = findNearbyStops(dest.lat, dest.lng, 550, 28);
    if (destStops.length < 6) destStops = findNearbyStops(dest.lat, dest.lng, 1000, 32);
    if (destStops.length < 3) destStops = findNearbyStops(dest.lat, dest.lng, 1800, 32);

    if (!startStops.length || !destStops.length) {
      return [];
    }

    const startDistMap = new Map(startStops.map(x => [x.stop.id, x.dist]));
    const destDistMap = new Map(destStops.map(x => [x.stop.id, x.dist]));

    const directCandidates = new Map(); // route number -> best option

    // --- 1. DIRECT ROUTES ---
    const visitedKeys = new Set();
    for (const sEntry of startStops) {
      const routesAtStop = state.stopToRoutes.get(sEntry.stop.id) || [];
      for (const rRef of routesAtStop) {
        if (visitedKeys.has(rRef.key)) continue;
        const stopsSeq = state.routeStopsMap.get(rRef.key);
        if (!stopsSeq) continue;
        visitedKeys.add(rRef.key);

        // Find best boarding stop & alighting stop along this route variant
        const boardOptions = [];
        const alightOptions = [];
        for (let i = 0; i < stopsSeq.length; i++) {
          const sid = stopsSeq[i].stopId;
          if (startDistMap.has(sid)) {
            boardOptions.push({ idx: i, stopId: sid, walk: startDistMap.get(sid) });
          }
          if (destDistMap.has(sid)) {
            alightOptions.push({ idx: i, stopId: sid, walk: destDistMap.get(sid) });
          }
        }
        if (!boardOptions.length || !alightOptions.length) continue;

        let bestPair = null;
        for (const b of boardOptions) {
          for (const a of alightOptions) {
            if (a.idx <= b.idx) continue;
            const numStops = a.idx - b.idx;
            const totalWalk = b.walk + a.walk;
            // Score emphasizes low walking + reasonable stop count
            const score = totalWalk * 1.35 + numStops * 110;
            if (!bestPair || score < bestPair.score) {
              bestPair = { b, a, numStops, totalWalk, score };
            }
          }
        }
        if (!bestPair) continue;

        const routeInfo = state.routesMap.get(rRef.key);
        const legStops = stopsSeq
          .slice(bestPair.b.idx, bestPair.a.idx + 1)
          .map(x => state.stopsMap.get(x.stopId));

        const walkToMin = walkMinutes(bestPair.b.walk);
        const walkFromMin = walkMinutes(bestPair.a.walk);
        const busEstMin = Math.max(3, Math.round(bestPair.numStops * 2.1 + 2));
        const totalEstMin = walkToMin + busEstMin + walkFromMin;

        const touristPenalty = isTouristRoute(routeInfo) ? 450 : 0;
        const candidate = {
          id: `D|${rRef.key}|${bestPair.b.stopId}|${bestPair.a.stopId}`,
          mode: "bus",
          type: "direct",
          wheelchairOk: true,
          wheelchairNote: "九巴/龍運普遍為低地台巴士，設輪椅斜板及輪椅區",
          isTourist: touristPenalty > 0,
          legs: [
            {
              routeInfo,
              boardStop: state.stopsMap.get(bestPair.b.stopId),
              alightStop: state.stopsMap.get(bestPair.a.stopId),
              stops: legStops,
              numStops: bestPair.numStops,
              busEstMin
            }
          ],
          walkToDist: Math.round(bestPair.b.walk),
          walkFromDist: Math.round(bestPair.a.walk),
          transferWalkDist: 0,
          totalWalkDist: Math.round(bestPair.totalWalk),
          totalStops: bestPair.numStops,
          totalEstMin,
          smartScore: totalEstMin * 10 + (bestPair.totalWalk / 50) * 3.5 + touristPenalty
        };

        // Keep best variant per route number
        const prev = directCandidates.get(routeInfo.route);
        if (!prev || candidate.smartScore < prev.smartScore) {
          directCandidates.set(routeInfo.route, candidate);
        }
      }
    }

    let results = Array.from(directCandidates.values());

    // --- 2. ONE-TRANSFER ROUTES (when direct options are fewer than 5) ---
    if (results.length < 5) {
      const transfers = findOneTransferRoutes(startStops.slice(0, 10), destStops.slice(0, 10));
      results = results.concat(transfers);
    }

    // --- 3. MTR ROUTES (built-in open HK MTR graph + live ETA) ---
    if (window.HKMTR) {
      const mtrOptions = window.HKMTR.computeMtrRoutes(origin, dest);
      results = results.concat(mtrOptions);
    }

    // --- 4. GREEN MINIBUS (GMB) SMART MATCHES ---
    const gmbOptions = computeGmbMatches(origin, dest);
    results = results.concat(gmbOptions);

    // --- 4B. RED MINIBUS (RMB) SMART MATCHES ---
    if (window.HKRMB) {
      const rmbOptions = window.HKRMB.matchForTrip(origin, dest);
      results = results.concat(rmbOptions);
    }

    // --- 5. CITYBUS (CTB) SMART MATCHES ---
    if (window.HKCTBGMB) {
      const ctbHits = window.HKCTBGMB.matchCtbForTrip(origin.name, dest.name);
      for (const c of ctbHits) {
        results.push({
          id: `CTB|${c.route}|${c.direction}`,
          mode: "ctb",
          type: "direct",
          wheelchairOk: true,
          wheelchairNote: "城巴普遍為低地台巴士，設輪椅斜板及輪椅停放區",
          legs: [
            {
              routeInfo: {
                route: c.route,
                direction: c.direction,
                dest_tc: c.displayDest,
                isCtb: true
              },
              boardStop: { id: `CTB_O_${c.route}`, name_tc: `${c.displayOrig}`, name_en: c.orig_en, lat: origin.lat, lng: origin.lng },
              alightStop: { id: `CTB_D_${c.route}`, name_tc: `${c.displayDest}`, name_en: c.dest_en, lat: dest.lat, lng: dest.lng },
              stops: [
                { id: `CTB_O_${c.route}`, name_tc: c.displayOrig, lat: origin.lat, lng: origin.lng },
                { id: `CTB_D_${c.route}`, name_tc: c.displayDest, lat: dest.lat, lng: dest.lng }
              ],
              numStops: 12,
              busEstMin: 26
            }
          ],
          walkToDist: 180,
          walkFromDist: 180,
          transferWalkDist: 0,
          totalWalkDist: 360,
          totalStops: 12,
          totalEstMin: 31,
          smartScore: 310 + 25
        });
      }
    }

    // --- 6. MIXED-MODE COMBINATIONS (Bus ↔ MTR, GMB ↔ MTR) ---
    if (window.HKMTR) {
      const mixedOptions = computeMixedRoutes(origin, dest, startStops, destStops);
      results = results.concat(mixedOptions);
    }

    return results;
  }

  // Combine KMB/LWB Bus or Green Minibus (GMB) with MTR to find faster mixed-mode options
  function computeMixedRoutes(origin, dest, startStops, destStops) {
    const out = [];
    const seenSig = new Set();
    const pushUnique = (item, sig) => {
      if (seenSig.has(sig)) return;
      seenSig.add(sig);
      out.push(item);
    };

    const destMtrStas = window.HKMTR.findNearestStations(dest.lat, dest.lng, 1600, 1);
    const origMtrStas = window.HKMTR.findNearestStations(origin.lat, origin.lng, 1600, 1);

    // 6A. BUS → MTR (ride a short bus hop to nearest MTR station, then fast MTR to dest)
    if (destMtrStas.length) {
      const busToMtrCandidates = [];
      const checkedKeys = new Set();

      for (const sEntry of startStops.slice(0, 8)) {
        const refs = state.stopToRoutes.get(sEntry.stop.id) || [];
        for (const rRef of refs) {
          if (checkedKeys.has(rRef.key)) continue;
          const rInfo = state.routesMap.get(rRef.key);
          if (!rInfo || isTouristRoute(rInfo)) continue;
          checkedKeys.add(rRef.key);

          const seq = state.routeStopsMap.get(rRef.key);
          if (!seq) continue;
          const boardIdx = seq.findIndex(x => x.stopId === sEntry.stop.id);
          if (boardIdx === -1) continue;

          const maxIdx = Math.min(seq.length, boardIdx + 8);
          for (let i = boardIdx + 1; i < maxIdx; i++) {
            const midStop = state.stopsMap.get(seq[i].stopId);
            if (!midStop) continue;
            const nearMtr = window.HKMTR.findNearestStations(midStop.lat, midStop.lng, 280, 1);
            if (!nearMtr.length) continue;
            const mtrSta = nearMtr[0];
            if (mtrSta.code === destMtrStas[0].code) continue;

            const mtrRoutes = window.HKMTR.computeMtrRoutes(
              { lat: mtrSta.lat, lng: mtrSta.lng },
              dest
            );
            if (!mtrRoutes.length) continue;
            const mtrBest = mtrRoutes[0];

            const numBusStops = i - boardIdx;
            const busMin = Math.max(3, Math.round(numBusStops * 2.0 + 1));
            const transferWalk = Math.round(mtrSta.dist);
            const transferMin = Math.max(2, walkMinutes(transferWalk) + 2);
            const mtrRideMin = mtrBest.legs.reduce((sum, l) => sum + l.busEstMin, 0) + (mtrBest.legs.length - 1) * 3;
            const totalEstMin = walkMinutes(sEntry.dist) + busMin + transferMin + mtrRideMin + walkMinutes(mtrBest.walkFromDist);
            const totalWalkDist = Math.round(sEntry.dist + transferWalk + mtrBest.walkFromDist);

            const busStopsSlice = seq.slice(boardIdx, i + 1).map(x => state.stopsMap.get(x.stopId));
            const busLeg = {
              routeInfo: rInfo,
              boardStop: sEntry.stop,
              alightStop: midStop,
              stops: busStopsSlice,
              numStops: numBusStops,
              busEstMin: busMin
            };

            const sig = `BM|${rInfo.route}|${mtrSta.code}|${mtrBest.legs[mtrBest.legs.length - 1].alightStop.code}`;
            busToMtrCandidates.push({
              sig,
              item: {
                id: `MIX|${sig}`,
                mode: "mixed",
                comboLabel: "巴士 + 港鐵",
                type: "transfer",
                wheelchairOk: true,
                wheelchairNote: "低地台巴士 + 港鐵無障礙升降機（請預留轉乘時間）",
                legs: [busLeg, ...mtrBest.legs],
                walkToDist: Math.round(sEntry.dist),
                walkFromDist: mtrBest.walkFromDist,
                transferWalkDist: transferWalk,
                totalWalkDist,
                totalStops: numBusStops + mtrBest.totalStops,
                totalEstMin,
                smartScore: totalEstMin * 10 + (totalWalkDist / 50) * 3.2 + 25
              }
            });
            break; // only take first MTR station along this bus route
          }
        }
      }

      busToMtrCandidates
        .sort((a, b) => a.item.totalEstMin - b.item.totalEstMin || a.item.totalWalkDist - b.item.totalWalkDist)
        .slice(0, 3)
        .forEach(c => pushUnique(c.item, c.sig));
    }

    // 6B. MTR → BUS (ride fast MTR to an interchange station near dest, then short bus ride)
    if (origMtrStas.length) {
      const mtrToBusCandidates = [];
      const checkedKeys = new Set();

      for (const dEntry of destStops.slice(0, 8)) {
        const refs = state.stopToRoutes.get(dEntry.stop.id) || [];
        for (const rRef of refs) {
          if (checkedKeys.has(rRef.key)) continue;
          const rInfo = state.routesMap.get(rRef.key);
          if (!rInfo || isTouristRoute(rInfo)) continue;
          checkedKeys.add(rRef.key);

          const seq = state.routeStopsMap.get(rRef.key);
          if (!seq) continue;
          const alightIdx = seq.findIndex(x => x.stopId === dEntry.stop.id);
          if (alightIdx <= 0) continue;

          const minIdx = Math.max(0, alightIdx - 8);
          for (let i = alightIdx - 1; i >= minIdx; i--) {
            const midStop = state.stopsMap.get(seq[i].stopId);
            if (!midStop) continue;
            const nearMtr = window.HKMTR.findNearestStations(midStop.lat, midStop.lng, 280, 1);
            if (!nearMtr.length) continue;
            const mtrSta = nearMtr[0];
            if (mtrSta.code === origMtrStas[0].code) continue;

            const mtrRoutes = window.HKMTR.computeMtrRoutes(
              origin,
              { lat: mtrSta.lat, lng: mtrSta.lng }
            );
            if (!mtrRoutes.length) continue;
            const mtrBest = mtrRoutes[0];

            const numBusStops = alightIdx - i;
            const busMin = Math.max(3, Math.round(numBusStops * 2.0 + 1));
            const transferWalk = Math.round(mtrSta.dist);
            const transferMin = Math.max(2, walkMinutes(transferWalk) + 3);
            const mtrRideMin = mtrBest.legs.reduce((sum, l) => sum + l.busEstMin, 0) + (mtrBest.legs.length - 1) * 3;
            const totalEstMin = walkMinutes(mtrBest.walkToDist) + mtrRideMin + transferMin + busMin + walkMinutes(dEntry.dist);
            const totalWalkDist = Math.round(mtrBest.walkToDist + transferWalk + dEntry.dist);

            const busStopsSlice = seq.slice(i, alightIdx + 1).map(x => state.stopsMap.get(x.stopId));
            const busLeg = {
              routeInfo: rInfo,
              boardStop: midStop,
              alightStop: dEntry.stop,
              stops: busStopsSlice,
              numStops: numBusStops,
              busEstMin: busMin
            };

            const sig = `MB|${mtrSta.code}|${rInfo.route}|${dEntry.stop.id}`;
            mtrToBusCandidates.push({
              sig,
              item: {
                id: `MIX|${sig}`,
                mode: "mixed",
                comboLabel: "港鐵 + 巴士",
                type: "transfer",
                wheelchairOk: true,
                wheelchairNote: "港鐵無障礙升降機 + 低地台巴士（請預留轉乘時間）",
                legs: [...mtrBest.legs, busLeg],
                walkToDist: mtrBest.walkToDist,
                walkFromDist: Math.round(dEntry.dist),
                transferWalkDist: transferWalk,
                totalWalkDist,
                totalStops: mtrBest.totalStops + numBusStops,
                totalEstMin,
                smartScore: totalEstMin * 10 + (totalWalkDist / 50) * 3.2 + 25
              }
            });
            break;
          }
        }
      }

      mtrToBusCandidates
        .sort((a, b) => a.item.totalEstMin - b.item.totalEstMin || a.item.totalWalkDist - b.item.totalWalkDist)
        .slice(0, 3)
        .forEach(c => pushUnique(c.item, c.sig));
    }

    // 6C. GMB ↔ MTR quick combos (for popular minibus feeders to MTR stations)
    for (const g of POPULAR_GMB) {
      const dOrigToG1 = haversineMeters(origin.lat, origin.lng, g.origLat, g.origLng);
      const dOrigToG2 = haversineMeters(origin.lat, origin.lng, g.destLat, g.destLng);
      if (dOrigToG1 <= 750 && destMtrStas.length) {
        const nearMtr = window.HKMTR.findNearestStations(g.destLat, g.destLng, 400, 1);
        if (nearMtr.length && nearMtr[0].code !== destMtrStas[0].code) {
          const mtrBest = window.HKMTR.computeMtrRoutes({ lat: nearMtr[0].lat, lng: nearMtr[0].lng }, dest)[0];
          if (mtrBest) {
            const gmbLeg = {
              routeInfo: { route: g.route, region: g.region, dest_tc: g.dest, isGmb: true },
              boardStop: { id: `GMB_${g.route}_O`, name_tc: `${g.orig}小巴站`, name_en: g.orig, lat: g.origLat, lng: g.origLng },
              alightStop: { id: `GMB_${g.route}_D`, name_tc: `${g.dest}小巴站`, name_en: g.dest, lat: g.destLat, lng: g.destLng },
              stops: [
                { id: `GMB_${g.route}_O`, name_tc: g.orig, lat: g.origLat, lng: g.origLng },
                { id: `GMB_${g.route}_D`, name_tc: g.dest, lat: g.destLat, lng: g.destLng }
              ],
              numStops: Math.max(4, Math.round(g.estMin / 2.2)),
              busEstMin: g.estMin
            };
            const mtrRideMin = mtrBest.legs.reduce((sum, l) => sum + l.busEstMin, 0);
            const totalEstMin = walkMinutes(dOrigToG1) + g.estMin + 3 + mtrRideMin + walkMinutes(mtrBest.walkFromDist);
            const totalWalkDist = Math.round(dOrigToG1 + nearMtr[0].dist + mtrBest.walkFromDist);
            const sig = `GM|${g.route}|${nearMtr[0].code}`;
            pushUnique({
              id: `MIX|${sig}`,
              mode: "mixed",
              comboLabel: "小巴 + 港鐵",
              type: "transfer",
              wheelchairOk: false,
              wheelchairNote: "小巴段一般並非低地台，輪椅用戶建議只選港鐵或巴士",
              legs: [gmbLeg, ...mtrBest.legs],
              walkToDist: Math.round(dOrigToG1),
              walkFromDist: mtrBest.walkFromDist,
              transferWalkDist: Math.round(nearMtr[0].dist),
              totalWalkDist,
              totalStops: gmbLeg.numStops + mtrBest.totalStops,
              totalEstMin,
              smartScore: totalEstMin * 10 + (totalWalkDist / 50) * 3.2 + 35
            }, sig);
          }
        }
      }
      if (dOrigToG2 <= 750 && destMtrStas.length) {
        const nearMtr = window.HKMTR.findNearestStations(g.origLat, g.origLng, 400, 1);
        if (nearMtr.length && nearMtr[0].code !== destMtrStas[0].code) {
          const mtrBest = window.HKMTR.computeMtrRoutes({ lat: nearMtr[0].lat, lng: nearMtr[0].lng }, dest)[0];
          if (mtrBest) {
            const gmbLeg = {
              routeInfo: { route: g.route, region: g.region, dest_tc: g.orig, isGmb: true },
              boardStop: { id: `GMB_${g.route}_D`, name_tc: `${g.dest}小巴站`, name_en: g.dest, lat: g.destLat, lng: g.destLng },
              alightStop: { id: `GMB_${g.route}_O`, name_tc: `${g.orig}小巴站`, name_en: g.orig, lat: g.origLat, lng: g.origLng },
              stops: [
                { id: `GMB_${g.route}_D`, name_tc: g.dest, lat: g.destLat, lng: g.destLng },
                { id: `GMB_${g.route}_O`, name_tc: g.orig, lat: g.origLat, lng: g.origLng }
              ],
              numStops: Math.max(4, Math.round(g.estMin / 2.2)),
              busEstMin: g.estMin
            };
            const mtrRideMin = mtrBest.legs.reduce((sum, l) => sum + l.busEstMin, 0);
            const totalEstMin = walkMinutes(dOrigToG2) + g.estMin + 3 + mtrRideMin + walkMinutes(mtrBest.walkFromDist);
            const totalWalkDist = Math.round(dOrigToG2 + nearMtr[0].dist + mtrBest.walkFromDist);
            const sig = `GM|${g.route}|${nearMtr[0].code}`;
            pushUnique({
              id: `MIX|${sig}`,
              mode: "mixed",
              comboLabel: "小巴 + 港鐵",
              type: "transfer",
              wheelchairOk: false,
              wheelchairNote: "小巴段一般並非低地台，輪椅用戶建議只選港鐵或巴士",
              legs: [gmbLeg, ...mtrBest.legs],
              walkToDist: Math.round(dOrigToG2),
              walkFromDist: mtrBest.walkFromDist,
              transferWalkDist: Math.round(nearMtr[0].dist),
              totalWalkDist,
              totalStops: gmbLeg.numStops + mtrBest.totalStops,
              totalEstMin,
              smartScore: totalEstMin * 10 + (totalWalkDist / 50) * 3.2 + 35
            }, sig);
          }
        }
      }
    }

    // 6D. CITYBUS (CTB) ↔ MTR combos (for cross-harbour / HK Island / airport feeders)
    if (window.HKCTBGMB && destMtrStas.length) {
      const ctbFeeders = window.HKCTBGMB.matchCtbForTrip(origin.name, destMtrStas[0].name_tc);
      for (const c of ctbFeeders.slice(0, 2)) {
        const mtrBest = window.HKMTR.computeMtrRoutes(
          { lat: destMtrStas[0].lat, lng: destMtrStas[0].lng },
          dest
        )[0];
        if (!mtrBest) continue;
        const ctbLeg = {
          routeInfo: { route: c.route, direction: c.direction, dest_tc: c.displayDest, isCtb: true },
          boardStop: { id: `CTB_O_${c.route}`, name_tc: c.displayOrig, name_en: c.orig_en, lat: origin.lat, lng: origin.lng },
          alightStop: { id: `CTB_D_${c.route}`, name_tc: c.displayDest, name_en: c.dest_en, lat: destMtrStas[0].lat, lng: destMtrStas[0].lng },
          stops: [
            { id: `CTB_O_${c.route}`, name_tc: c.displayOrig, lat: origin.lat, lng: origin.lng },
            { id: `CTB_D_${c.route}`, name_tc: c.displayDest, lat: destMtrStas[0].lat, lng: destMtrStas[0].lng }
          ],
          numStops: 8,
          busEstMin: 18
        };
        const mtrRideMin = mtrBest.legs.reduce((sum, l) => sum + l.busEstMin, 0);
        const totalWalkDist = Math.round(160 + 120 + mtrBest.walkFromDist);
        const totalEstMin = 2 + 18 + 4 + mtrRideMin + walkMinutes(mtrBest.walkFromDist);
        const sig = `CM|${c.route}|${destMtrStas[0].code}`;
        pushUnique({
          id: `MIX|${sig}`,
          mode: "mixed",
          comboLabel: "城巴 + 港鐵",
          type: "transfer",
          wheelchairOk: true,
          wheelchairNote: "低地台城巴 + 港鐵無障礙升降機（請預留轉乘時間）",
          legs: [ctbLeg, ...mtrBest.legs],
          walkToDist: 160,
          walkFromDist: mtrBest.walkFromDist,
          transferWalkDist: 120,
          totalWalkDist,
          totalStops: 8 + mtrBest.totalStops,
          totalEstMin,
          smartScore: totalEstMin * 10 + (totalWalkDist / 72) * 3.5 + 25
        }, sig);
      }
    }

    // 6E. MTR → GMB (ride MTR fast to an interchange near destination, then short minibus feeder)
    if (origMtrStas.length) {
      for (const g of POPULAR_GMB) {
        const dDestToG1 = haversineMeters(dest.lat, dest.lng, g.destLat, g.destLng);
        const dDestToG2 = haversineMeters(dest.lat, dest.lng, g.origLat, g.origLng);
        const tryMtrToGmb = (boardLat, boardLng, boardName, alightLat, alightLng, alightName, walkFrom) => {
          const nearMtr = window.HKMTR.findNearestStations(boardLat, boardLng, 400, 1);
          if (!nearMtr.length || nearMtr[0].code === origMtrStas[0].code) return;
          const mtrBest = window.HKMTR.computeMtrRoutes(origin, { lat: nearMtr[0].lat, lng: nearMtr[0].lng })[0];
          if (!mtrBest) return;
          const gmbLeg = {
            routeInfo: { route: g.route, region: g.region, dest_tc: alightName, isGmb: true },
            boardStop: { id: `GMB_${g.route}_B`, name_tc: `${boardName}小巴站`, name_en: boardName, lat: boardLat, lng: boardLng },
            alightStop: { id: `GMB_${g.route}_A`, name_tc: `${alightName}小巴站`, name_en: alightName, lat: alightLat, lng: alightLng },
            stops: [
              { id: `GMB_${g.route}_B`, name_tc: boardName, lat: boardLat, lng: boardLng },
              { id: `GMB_${g.route}_A`, name_tc: alightName, lat: alightLat, lng: alightLng }
            ],
            numStops: Math.max(4, Math.round(g.estMin / 2.2)),
            busEstMin: g.estMin
          };
          const mtrRideMin = mtrBest.legs.reduce((sum, l) => sum + l.busEstMin, 0);
          const totalEstMin = walkMinutes(mtrBest.walkToDist) + mtrRideMin + 4 + g.estMin + walkMinutes(walkFrom);
          const totalWalkDist = Math.round(mtrBest.walkToDist + nearMtr[0].dist + walkFrom);
          const sig = `MG|${nearMtr[0].code}|${g.route}`;
          pushUnique({
            id: `MIX|${sig}`,
            mode: "mixed",
            comboLabel: "港鐵 + 小巴",
            type: "transfer",
            wheelchairOk: false,
            wheelchairNote: "小巴段一般並非低地台，輪椅用戶建議只選港鐵或巴士",
            legs: [...mtrBest.legs, gmbLeg],
            walkToDist: mtrBest.walkToDist,
            walkFromDist: Math.round(walkFrom),
            transferWalkDist: Math.round(nearMtr[0].dist),
            totalWalkDist,
            totalStops: mtrBest.totalStops + gmbLeg.numStops,
            totalEstMin,
            smartScore: totalEstMin * 10 + (totalWalkDist / 72) * 3.5 + 35
          }, sig);
        };
        if (dDestToG1 <= 750) tryMtrToGmb(g.origLat, g.origLng, g.orig, g.destLat, g.destLng, g.dest, dDestToG1);
        if (dDestToG2 <= 750) tryMtrToGmb(g.destLat, g.destLng, g.dest, g.origLat, g.origLng, g.orig, dDestToG2);
      }
    }

    return out
      .sort((a, b) => a.totalEstMin - b.totalEstMin || a.totalWalkDist - b.totalWalkDist)
      .slice(0, 8);
  }

  // Curated popular HK Green Minibus (GMB) routes with live ETA link via data.etagmb.gov.hk
  const POPULAR_GMB = [
    // Kowloon (九龍 KLN)
    { region: "KLN", route: "2", orig: "黃埔", dest: "又一城", origLat: 22.3052, origLng: 114.1897, destLat: 22.3369, destLng: 114.1761, estMin: 22 },
    { region: "KLN", route: "6", orig: "黃埔", dest: "尖沙咀", origLat: 22.3052, origLng: 114.1897, destLat: 22.2979, destLng: 114.1722, estMin: 18 },
    { region: "KLN", route: "8", orig: "尖沙咀", dest: "何文田", origLat: 22.2979, origLng: 114.1722, destLat: 22.3130, destLng: 114.1800, estMin: 16 },
    { region: "KLN", route: "12S", orig: "大角咀", dest: "旺角", origLat: 22.3204, origLng: 114.1623, destLat: 22.3186, destLng: 114.1695, estMin: 10 },
    { region: "KLN", route: "17M", orig: "太子", dest: "九龍醫院", origLat: 22.3245, origLng: 114.1683, destLat: 22.3238, destLng: 114.1818, estMin: 12 },
    { region: "KLN", route: "19M", orig: "鑽石山", dest: "慈雲山", origLat: 22.3401, origLng: 114.2016, destLat: 22.3484, destLng: 114.2008, estMin: 10 },
    { region: "KLN", route: "22A", orig: "觀塘", dest: "樂華邨", origLat: 22.3122, origLng: 114.2264, destLat: 22.3207, destLng: 114.2225, estMin: 10 },
    { region: "KLN", route: "26", orig: "土瓜灣", dest: "九龍站", origLat: 22.3170, origLng: 114.1873, destLat: 22.3049, destLng: 114.1615, estMin: 22 },
    { region: "KLN", route: "27M", orig: "樂民新村", dest: "旺角", origLat: 22.3168, origLng: 114.1856, destLat: 22.3183, destLng: 114.1687, estMin: 15 },
    { region: "KLN", route: "43M", orig: "大角咀", dest: "油麻地", origLat: 22.3204, origLng: 114.1623, destLat: 22.3132, destLng: 114.1707, estMin: 10 },
    { region: "KLN", route: "46", orig: "麗晶花園", dest: "維港灣", origLat: 22.3304, origLng: 114.2055, destLat: 22.3180, destLng: 114.1583, estMin: 25 },
    { region: "KLN", route: "54", orig: "順天", dest: "樂富", origLat: 22.3249, origLng: 114.2262, destLat: 22.3381, destLng: 114.1872, estMin: 22 },
    { region: "KLN", route: "74", orig: "九龍站", dest: "旺角", origLat: 22.3049, origLng: 114.1615, destLat: 22.3183, destLng: 114.1687, estMin: 12 },
    { region: "KLN", route: "77M", orig: "九龍站", dest: "尖東", origLat: 22.3049, origLng: 114.1615, destLat: 22.2956, destLng: 114.1753, estMin: 12 },
    { region: "KLN", route: "78", orig: "維港灣", dest: "尖沙咀", origLat: 22.3180, origLng: 114.1583, destLat: 22.2979, destLng: 114.1722, estMin: 16 },
    { region: "KLN", route: "80M", orig: "九龍塘", dest: "老龍坑", origLat: 22.3369, origLng: 114.1761, destLat: 22.3118, destLng: 114.1835, estMin: 14 },
    { region: "KLN", route: "83A", orig: "彩福", dest: "坪石", origLat: 22.3292, origLng: 114.2152, destLat: 22.3350, destLng: 114.2089, estMin: 8 },
    { region: "KLN", route: "88", orig: "啟德", dest: "黃大仙", origLat: 22.3304, origLng: 114.1984, destLat: 22.3418, destLng: 114.1939, estMin: 12 },

    // Hong Kong Island (港島 HKI)
    { region: "HKI", route: "1", orig: "中環", dest: "山頂", origLat: 22.2819, origLng: 114.1583, destLat: 22.2712, destLng: 114.1499, estMin: 20 },
    { region: "HKI", route: "4A", orig: "香港仔", dest: "銅鑼灣", origLat: 22.2482, origLng: 114.1544, destLat: 22.2804, destLng: 114.1846, estMin: 22 },
    { region: "HKI", route: "4C", orig: "香港仔", dest: "銅鑼灣", origLat: 22.2482, origLng: 114.1544, destLat: 22.2804, destLng: 114.1846, estMin: 20 },
    { region: "HKI", route: "10", orig: "銅鑼灣", dest: "數碼港", origLat: 22.2804, origLng: 114.1846, destLat: 22.2610, destLng: 114.1300, estMin: 25 },
    { region: "HKI", route: "22", orig: "中環", dest: "薄扶林花園", origLat: 22.2819, origLng: 114.1583, destLat: 22.2620, destLng: 114.1365, estMin: 20 },
    { region: "HKI", route: "25", orig: "銅鑼灣", dest: "寶馬山", origLat: 22.2804, origLng: 114.1846, destLat: 22.2882, destLng: 114.2000, estMin: 15 },
    { region: "HKI", route: "31", orig: "銅鑼灣", dest: "田灣", origLat: 22.2804, origLng: 114.1846, destLat: 22.2494, destLng: 114.1489, estMin: 24 },
    { region: "HKI", route: "39M", orig: "漁安苑", dest: "天后", origLat: 22.2439, origLng: 114.1584, destLat: 22.2827, destLng: 114.1917, estMin: 22 },
    { region: "HKI", route: "40", orig: "銅鑼灣", dest: "赤柱", origLat: 22.2804, origLng: 114.1846, destLat: 22.2186, destLng: 114.2128, estMin: 30 },
    { region: "HKI", route: "47M", orig: "柴灣", dest: "小西灣", origLat: 22.2647, origLng: 114.2371, destLat: 22.2633, destLng: 114.2492, estMin: 9 },
    { region: "HKI", route: "52", orig: "香港仔", dest: "赤柱", origLat: 22.2482, origLng: 114.1544, destLat: 22.2186, destLng: 114.2128, estMin: 26 },
    { region: "HKI", route: "54", orig: "中環", dest: "瑪麗醫院", origLat: 22.2819, origLng: 114.1583, destLat: 22.2704, destLng: 114.1310, estMin: 18 },
    { region: "HKI", route: "55", orig: "中環", dest: "瑪麗醫院", origLat: 22.2845, origLng: 114.1590, destLat: 22.2704, destLng: 114.1310, estMin: 20 },
    { region: "HKI", route: "56", orig: "北角", dest: "羅便臣道", origLat: 22.2908, origLng: 114.2007, destLat: 22.2800, destLng: 114.1510, estMin: 25 },
    { region: "HKI", route: "69", orig: "數碼港", dest: "鰂魚涌", origLat: 22.2610, origLng: 114.1300, destLat: 22.2879, destLng: 114.2096, estMin: 30 },

    // New Territories (新界 NT)
    { region: "NT", route: "1A", orig: "彩虹", dest: "西貢", origLat: 22.3350, origLng: 114.2089, destLat: 22.3826, destLng: 114.2738, estMin: 24 },
    { region: "NT", route: "11", orig: "彩虹", dest: "科大", origLat: 22.3350, origLng: 114.2089, destLat: 22.3364, destLng: 114.2655, estMin: 18 },
    { region: "NT", route: "11M", orig: "坑口", dest: "科大", origLat: 22.3157, origLng: 114.2644, destLat: 22.3364, destLng: 114.2655, estMin: 12 },
    { region: "NT", route: "20A", orig: "大埔墟", dest: "大埔超級城", origLat: 22.4446, origLng: 114.1704, destLat: 22.4519, destLng: 114.1695, estMin: 10 },
    { region: "NT", route: "28K", orig: "大埔墟", dest: "沙田", origLat: 22.4446, origLng: 114.1704, destLat: 22.3827, destLng: 114.1875, estMin: 28 },
    { region: "NT", route: "44", orig: "屯門市廣場", dest: "上水", origLat: 22.3929, origLng: 113.9768, destLat: 22.5011, destLng: 114.1280, estMin: 35 },
    { region: "NT", route: "65A", orig: "沙田", dest: "黃泥頭", origLat: 22.3827, origLng: 114.1875, destLat: 22.3790, destLng: 114.2140, estMin: 14 },
    { region: "NT", route: "81K", orig: "新田圍", dest: "穗禾苑", origLat: 22.3712, origLng: 114.1877, destLat: 22.3991, destLng: 114.1955, estMin: 22 },
    { region: "NT", route: "46M", orig: "浩景臺", dest: "荔景站", origLat: 22.3490, origLng: 114.1325, destLat: 22.3484, destLng: 114.1261, estMin: 12 },
    { region: "NT", route: "89", orig: "荃灣", dest: "葵芳", origLat: 22.3736, origLng: 114.1178, destLat: 22.3570, destLng: 114.1279, estMin: 14 },
    { region: "NT", route: "90A", orig: "葵涌醫院", dest: "美孚", origLat: 22.3413, origLng: 114.1322, destLat: 22.3377, destLng: 114.1376, estMin: 10 },
    // Also make sure GMB 90M (浩景臺 ⇄ 美孚, right outside 瑪嘉烈醫院荔景大樓!) is accurately indexed in HK & mixed routing
    { region: "NT", route: "90M", orig: "浩景臺", dest: "美孚", origLat: 22.3490, origLng: 114.1325, destLat: 22.3377, destLng: 114.1376, estMin: 14, note: "經瑪嘉烈醫院荔景大樓" },
    { region: "NT", route: "90P", orig: "瑪嘉烈醫院", dest: "美孚", origLat: 22.3424, origLng: 114.1342, destLat: 22.3377, destLng: 114.1376, estMin: 10 },
    { region: "NT", route: "91A", orig: "浩景臺", dest: "葵芳", origLat: 22.3490, origLng: 114.1325, destLat: 22.3570, destLng: 114.1279, estMin: 14 },
    { region: "NT", route: "95", orig: "荃灣", dest: "深井", origLat: 22.3736, origLng: 114.1178, destLat: 22.3670, destLng: 114.0600, estMin: 18 },
    { region: "NT", route: "101M", orig: "坑口", dest: "西貢", origLat: 22.3157, origLng: 114.2644, destLat: 22.3826, destLng: 114.2738, estMin: 22 },
    { region: "NT", route: "102", orig: "坑口", dest: "新蒲崗", origLat: 22.3157, origLng: 114.2644, destLat: 22.3358, destLng: 114.1966, estMin: 25 },
    { region: "NT", route: "110", orig: "調景嶺", dest: "九龍城", origLat: 22.3042, origLng: 114.2525, destLat: 22.3282, destLng: 114.1890, estMin: 26 },
    { region: "NT", route: "301", orig: "荃灣", dest: "荃灣廣場", origLat: 22.3736, origLng: 114.1178, destLat: 22.3709, destLng: 114.1114, estMin: 8 },
    { region: "NT", route: "313", orig: "荃灣", dest: "瑪嘉烈醫院", origLat: 22.3736, origLng: 114.1178, destLat: 22.3424, destLng: 114.1342, estMin: 16 },
    { region: "NT", route: "407", orig: "長宏", dest: "瑪嘉烈醫院", origLat: 22.3602, origLng: 114.0983, destLat: 22.3424, destLng: 114.1342, estMin: 22 },
    { region: "NT", route: "407A", orig: "葵芳", dest: "瑪嘉烈醫院", origLat: 22.3570, origLng: 114.1279, destLat: 22.3424, destLng: 114.1342, estMin: 12 },
    { region: "NT", route: "411", orig: "浩景臺", dest: "深水埗", origLat: 22.3490, origLng: 114.1325, destLat: 22.3309, destLng: 114.1622, estMin: 22 },
    { region: "NT", route: "481", orig: "荃灣", dest: "火炭", origLat: 22.3736, origLng: 114.1178, destLat: 22.3952, destLng: 114.1983, estMin: 26 },
    { region: "NT", route: "501S", orig: "觀塘", dest: "將軍澳", origLat: 22.3122, origLng: 114.2264, destLat: 22.3078, destLng: 114.2597, estMin: 18 },
    { region: "NT", route: "601", orig: "元朗", dest: "北圍村", origLat: 22.4461, origLng: 114.0352, destLat: 22.4418, destLng: 114.0604, estMin: 14 },
    { region: "NT", route: "803", orig: "利安", dest: "顯徑", origLat: 22.4267, origLng: 114.2421, destLat: 22.3645, destLng: 114.1707, estMin: 24 }
  ];

  async function loadGmbDirectory() {
    try {
      const [hki, kln, nt] = await Promise.allSettled([
        fetch(`${GMB_API}/route/HKI`).then(r => (r.ok ? r.json() : null)),
        fetch(`${GMB_API}/route/KLN`).then(r => (r.ok ? r.json() : null)),
        fetch(`${GMB_API}/route/NT`).then(r => (r.ok ? r.json() : null))
      ]);
      if (hki.status === "fulfilled" && hki.value?.data?.routes) state.gmbRouteCodes.HKI = hki.value.data.routes;
      if (kln.status === "fulfilled" && kln.value?.data?.routes) state.gmbRouteCodes.KLN = kln.value.data.routes;
      if (nt.status === "fulfilled" && nt.value?.data?.routes) state.gmbRouteCodes.NT = nt.value.data.routes;
    } catch {
      // Non-blocking fallback to curated list
    }
  }

  function computeGmbMatches(origin, dest) {
    const out = [];
    for (const g of POPULAR_GMB) {
      const d1Orig = haversineMeters(origin.lat, origin.lng, g.origLat, g.origLng);
      const d1Dest = haversineMeters(dest.lat, dest.lng, g.destLat, g.destLng);
      const d2Orig = haversineMeters(origin.lat, origin.lng, g.destLat, g.destLng);
      const d2Dest = haversineMeters(dest.lat, dest.lng, g.origLat, g.origLng);

      let matched = null;
      if (d1Orig <= 550 && d1Dest <= 550) {
        matched = {
          walkTo: d1Orig,
          walkFrom: d1Dest,
          board: { id: `GMB_${g.route}_O`, name_tc: `${g.orig}小巴站`, name_en: g.orig, lat: g.origLat, lng: g.origLng },
          alight: { id: `GMB_${g.route}_D`, name_tc: `${g.dest}小巴站`, name_en: g.dest, lat: g.destLat, lng: g.destLng },
          destLabel: g.dest
        };
      } else if (d2Orig <= 550 && d2Dest <= 550) {
        matched = {
          walkTo: d2Orig,
          walkFrom: d2Dest,
          board: { id: `GMB_${g.route}_D`, name_tc: `${g.dest}小巴站`, name_en: g.dest, lat: g.destLat, lng: g.destLng },
          alight: { id: `GMB_${g.route}_O`, name_tc: `${g.orig}小巴站`, name_en: g.orig, lat: g.origLat, lng: g.origLng },
          destLabel: g.orig
        };
      }
      if (!matched) continue;

      const walkToDist = Math.round(matched.walkTo);
      const walkFromDist = Math.round(matched.walkFrom);
      const totalWalkDist = walkToDist + walkFromDist;
      const totalEstMin = walkMinutes(walkToDist) + g.estMin + walkMinutes(walkFromDist);

      out.push({
        id: `GMB|${g.region}|${g.route}|${matched.destLabel}`,
        mode: "minibus",
        type: "direct",
        wheelchairOk: false,
        wheelchairNote: "一般綠色專線小巴並非低地台設計，不建議輪椅或大件嬰兒車使用",
        legs: [
          {
            routeInfo: {
              route: g.route,
              region: g.region,
              dest_tc: matched.destLabel,
              isGmb: true
            },
            boardStop: matched.board,
            alightStop: matched.alight,
            stops: [matched.board, matched.alight],
            numStops: Math.max(4, Math.round(g.estMin / 2.2)),
            busEstMin: g.estMin
          }
        ],
        walkToDist,
        walkFromDist,
        transferWalkDist: 0,
        totalWalkDist,
        totalStops: Math.max(4, Math.round(g.estMin / 2.2)),
        totalEstMin,
        smartScore: totalEstMin * 10 + (totalWalkDist / 50) * 3.5 + 35
      });
    }
    return out;
  }

  function findOneTransferRoutes(startStops, destStops) {
    // Map: intermediateStopId -> best leg1
    const reachableFromStart = new Map();
    const checkedStartKeys = new Set();

    for (const sEntry of startStops) {
      const refs = state.stopToRoutes.get(sEntry.stop.id) || [];
      for (const rRef of refs) {
        if (checkedStartKeys.has(rRef.key)) continue;
        checkedStartKeys.add(rRef.key);
        const seq = state.routeStopsMap.get(rRef.key);
        if (!seq) continue;

        const boardIdx = seq.findIndex(x => x.stopId === sEntry.stop.id);
        if (boardIdx === -1) continue;

        const maxJump = Math.min(seq.length, boardIdx + 22);
        for (let i = boardIdx + 1; i < maxJump; i++) {
          const midId = seq[i].stopId;
          const numStops = i - boardIdx;
          const score = sEntry.dist * 1.2 + numStops * 120;
          const prev = reachableFromStart.get(midId);
          if (!prev || score < prev.score) {
            reachableFromStart.set(midId, {
              key: rRef.key,
              boardIdx,
              alightIdx: i,
              boardStopId: sEntry.stop.id,
              alightStopId: midId,
              walkTo: sEntry.dist,
              numStops,
              score
            });
          }
        }
      }
    }

    const transferMap = new Map();
    const checkedDestKeys = new Set();

    for (const dEntry of destStops) {
      const refs = state.stopToRoutes.get(dEntry.stop.id) || [];
      for (const rRef of refs) {
        if (checkedDestKeys.has(rRef.key)) continue;
        checkedDestKeys.add(rRef.key);
        const seq = state.routeStopsMap.get(rRef.key);
        if (!seq) continue;

        const alightIdx = seq.findIndex(x => x.stopId === dEntry.stop.id);
        if (alightIdx <= 0) continue;

        const minStart = Math.max(0, alightIdx - 22);
        for (let i = minStart; i < alightIdx; i++) {
          const midId = seq[i].stopId;
          const leg1 = reachableFromStart.get(midId);
          if (!leg1 || leg1.key === rRef.key) continue;

          const r1 = state.routesMap.get(leg1.key);
          const r2 = state.routesMap.get(rRef.key);
          if (r1.route === r2.route) continue;

          const pairKey = `${r1.route}>${r2.route}`;
          const numStops2 = alightIdx - i;
          const totalWalk = leg1.walkTo + dEntry.dist;
          const busMin1 = Math.max(3, Math.round(leg1.numStops * 2.1 + 2));
          const busMin2 = Math.max(3, Math.round(numStops2 * 2.1 + 2));
          const totalEstMin = walkMinutes(leg1.walkTo) + busMin1 + 6 + busMin2 + walkMinutes(dEntry.dist);
          const smartScore = totalEstMin * 10 + (totalWalk / 50) * 3.5 + 85; // transfer penalty

          const prev = transferMap.get(pairKey);
          if (prev && prev.smartScore <= smartScore) continue;

          const leg1Stops = state.routeStopsMap
            .get(leg1.key)
            .slice(leg1.boardIdx, leg1.alightIdx + 1)
            .map(x => state.stopsMap.get(x.stopId));
          const leg2Stops = seq.slice(i, alightIdx + 1).map(x => state.stopsMap.get(x.stopId));

          transferMap.set(pairKey, {
            id: `T|${leg1.key}|${rRef.key}|${midId}`,
            mode: "bus",
            type: "transfer",
            wheelchairOk: true,
            wheelchairNote: "低地台巴士設輪椅位（轉車請預留額外上落時間）",
            legs: [
              {
                routeInfo: r1,
                boardStop: state.stopsMap.get(leg1.boardStopId),
                alightStop: state.stopsMap.get(midId),
                stops: leg1Stops,
                numStops: leg1.numStops,
                busEstMin: busMin1
              },
              {
                routeInfo: r2,
                boardStop: state.stopsMap.get(midId),
                alightStop: state.stopsMap.get(dEntry.stop.id),
                stops: leg2Stops,
                numStops: numStops2,
                busEstMin: busMin2
              }
            ],
            walkToDist: Math.round(leg1.walkTo),
            walkFromDist: Math.round(dEntry.dist),
            transferWalkDist: 0,
            totalWalkDist: Math.round(totalWalk),
            totalStops: leg1.numStops + numStops2,
            totalEstMin,
            smartScore
          });
        }
      }
    }

    return Array.from(transferMap.values())
      .sort((a, b) => a.smartScore - b.smartScore)
      .slice(0, 6);
  }

  function computeDynamicScore(r) {
    // Convenience principle: Fastest arrival time + reasonable walking distance
    let score = r.totalEstMin * 10 + (r.totalWalkDist / 72) * 3.5 + (r.isTourist ? 450 : 0);
    if (state.prefs.minWalk) {
      score = r.totalWalkDist * 0.9 + r.totalEstMin * 4 + (r.isTourist ? 450 : 0);
    }
    if (state.prefs.wheelchair) {
      if (!r.wheelchairOk) score += 9999;
      if (r.mode === "mtr") score -= 60; // Lifts & guaranteed level boarding
      if (r.type === "transfer") score += 70; // Avoid transfers if possible
    }
    if (r.terrain) {
      if (state.prefs.avoidUphill) {
        score += r.terrain.totalUphillM * 18;
        if (r.terrain.overall === "steep") score += 160;
        if (r.terrain.overall === "downhill") score -= 25;
      } else {
        // Gentle default tie-breaker favoring flatter walks
        score += r.terrain.totalUphillM * 1.5;
      }
    }
    return score;
  }

  function getSortedResults() {
    let list = [...state.results];
    if (state.prefs.wheelchair && state.sortMode !== "minibus") {
      list = list.filter(r => r.wheelchairOk);
    }

    if (state.sortMode === "mixed") {
      list = list.filter(r => r.mode === "mixed");
      list.sort((a, b) => a.totalEstMin - b.totalEstMin || computeDynamicScore(a) - computeDynamicScore(b));
    } else if (state.sortMode === "mtr") {
      list = list.filter(r => r.mode === "mtr");
      list.sort((a, b) => computeDynamicScore(a) - computeDynamicScore(b));
    } else if (state.sortMode === "bus") {
      list = list.filter(r => r.mode === "bus");
      list.sort((a, b) => computeDynamicScore(a) - computeDynamicScore(b));
    } else if (state.sortMode === "ctb") {
      list = list.filter(r => r.mode === "ctb");
      list.sort((a, b) => computeDynamicScore(a) - computeDynamicScore(b));
    } else if (state.sortMode === "minibus") {
      list = list.filter(r => r.mode === "minibus");
      list.sort((a, b) => computeDynamicScore(a) - computeDynamicScore(b));
    } else if (state.sortMode === "direct") {
      list = list.filter(r => r.type === "direct");
      list.sort((a, b) => computeDynamicScore(a) - computeDynamicScore(b));
    } else if (state.sortMode === "walk") {
      list.sort((a, b) => a.totalWalkDist - b.totalWalkDist || a.totalEstMin - b.totalEstMin);
    } else if (state.sortMode === "time") {
      list.sort((a, b) => (a.totalEstMin + (a.isTourist ? 40 : 0)) - (b.totalEstMin + (b.isTourist ? 40 : 0)) || a.totalWalkDist - b.totalWalkDist);
    } else {
      list.sort((a, b) => computeDynamicScore(a) - computeDynamicScore(b));
    }
    return list;
  }

  function formatArriveByInfo(route) {
    if (!state.prefs.arriveBy) return null;
    const [hh, mm] = state.prefs.arriveBy.split(":").map(Number);
    if (Number.isNaN(hh) || Number.isNaN(mm)) return null;

    const now = new Date();
    const target = new Date(now);
    target.setHours(hh, mm, 0, 0);
    if (target.getTime() < now.getTime() - 10 * 60000) {
      // Assume tomorrow if user picks an earlier clock time
      target.setDate(target.getDate() + 1);
    }

    const bufferMin = route.mode === "mtr" ? 4 : 7;
    const depart = new Date(target.getTime() - (route.totalEstMin + bufferMin) * 60000);
    const dStr = `${String(depart.getHours()).padStart(2, "0")}:${String(depart.getMinutes()).padStart(2, "0")}`;
    const isLate = depart.getTime() < now.getTime();
    return {
      text: isLate ? `⚠️ 時間緊迫（原需 ${dStr} 出門）` : `建議 ${dStr} 前出門`,
      isLate,
      departStr: dStr
    };
  }

  // =========================================================
  // Live ETA Fetching (KMB / LWB)
  // =========================================================
  async function fetchRouteEta(stopId, route, serviceType, force = false) {
    const cacheKey = `${stopId}|${route}|${serviceType}`;
    const cached = state.etaCache.get(cacheKey);
    if (!force && cached && Date.now() - cached.ts < 25000) {
      return cached.items;
    }

    try {
      const res = await fetch(`${KMB_API}/eta/${encodeURIComponent(stopId)}/${encodeURIComponent(route)}/${encodeURIComponent(serviceType)}`);
      if (!res.ok) return [];
      const json = await res.json();
      const now = Date.now();
      const items = (json.data || [])
        .filter(d => d.eta)
        .map(d => {
          const diffMin = Math.round((new Date(d.eta).getTime() - now) / 60000);
          return { min: Math.max(0, diffMin), rmk_tc: d.rmk_tc || "" };
        })
        .filter(d => d.min <= 90)
        .slice(0, 3);

      state.etaCache.set(cacheKey, { ts: now, items });
      return items;
    } catch {
      return [];
    }
  }

  function renderEtaChipsHtml(items) {
    if (!items || !items.length) {
      return `<span class="eta-chip none">暫無班次資料</span>`;
    }
    return items
      .map(it => {
        if (it.min <= 1) return `<span class="eta-chip soon">即將到站</span>`;
        if (it.min <= 4) return `<span class="eta-chip soon">${it.min} 分鐘</span>`;
        return `<span class="eta-chip">${it.min} 分鐘</span>`;
      })
      .join("");
  }

  // =========================================================
  // Route Search Orchestration & UI Rendering
  // =========================================================
  async function resolveMissingEndpoints() {
    const oText = el.originInput.value.trim();
    const dText = el.destInput.value.trim();

    if ((!state.origin || state.origin.name !== oText) && oText) {
      const hits = await searchPlaces(oText);
      if (hits.length) setEndpoint("origin", hits[0], true);
    }
    if ((!state.dest || state.dest.name !== dText) && dText) {
      const hits = await searchPlaces(dText);
      if (hits.length) setEndpoint("dest", hits[0], true);
    }
  }

  function scrollResultsIntoViewOnMobile() {
    // Auto-scroll to show the #1 recommended route card right after every search (desktop, iPad & iPhone)
    const panel = el.routePanel;
    if (!panel) return;
    setTimeout(() => {
      const recCard = el.resultsContainer?.querySelector(".route-card.recommended");
      const target = recCard || el.resultsContainer;
      if (target) {
        const panelRect = panel.getBoundingClientRect();
        const targetRect = target.getBoundingClientRect();
        const nextTop = panel.scrollTop + (targetRect.top - panelRect.top) - 12;
        panel.scrollTo({ top: Math.max(0, nextTop), behavior: "smooth" });
      }
    }, 100);
  }

  async function runRouteSearch() {
    if (!state.origin || !state.dest) {
      await resolveMissingEndpoints();
    }
    if (!state.origin || !state.dest) {
      showToast("請先輸入起點同目的地！");
      return;
    }
    if (!state.dataReady) {
      showToast("正在載入香港巴士開放數據，請稍候兩秒…");
      return;
    }

    const crowDist = haversineMeters(state.origin.lat, state.origin.lng, state.dest.lat, state.dest.lng);
    if (crowDist < 120) {
      showToast("起點同目的地距離非常近，步行即可到達！");
    }

    closeDetailView();
    el.originSuggestions?.classList.add("hidden");
    el.destSuggestions?.classList.add("hidden");
    el.quickPlaces.classList.add("hidden");
    el.progressBanner.classList.remove("hidden");
    el.progressText.textContent = "正在分析最就近車站與巴士路線…";

    setTimeout(() => {
      state.results = computeRoutes(state.origin, state.dest);
      el.progressBanner.classList.add("hidden");
      renderResultsList();

      const sorted = getSortedResults();
      if (state.results.length) {
        el.filterBar.classList.remove("hidden");
      } else {
        el.filterBar.classList.add("hidden");
      }
      if (sorted.length) {
        drawJourneyOnMap(sorted[0]);
        hydrateEtasForTopResults(sorted.slice(0, 8));
        showSmartOriginHubAdvice();
        scrollResultsIntoViewOnMobile();
        // Enrich walking segments with real elevation/slope data asynchronously
        if (window.HKTerrain) {
          const origRef = state.origin;
          const destRef = state.dest;
          window.HKTerrain.enrichRoutes(origRef, destRef, sorted).then(() => {
            if (state.origin === origRef && state.dest === destRef && !state.selectedResultId) {
              renderResultsList();
              const refreshed = getSortedResults();
              if (refreshed.length) drawJourneyOnMap(refreshed[0]);
            }
          });
        }

        // Real stop-level Green Minibus (GMB) matching using official Transport Dept stop sequences!
        if (window.HKCTBGMB?.matchGmbRoutesByStops) {
          const origRef = state.origin;
          const destRef = state.dest;
          window.HKCTBGMB.matchGmbRoutesByStops(origRef, destRef, POPULAR_GMB, 550).then(realGmbRoutes => {
            if (!realGmbRoutes.length || state.origin !== origRef || state.dest !== destRef) return;
            // Replace coarse endpoint-only GMB guesses with real stop-level GMB routes
            const realRouteCodes = new Set(realGmbRoutes.map(x => `${x.legs[0].routeInfo.region}|${x.legs[0].routeInfo.route}`));
            state.results = state.results.filter(r => {
              if (r.mode !== "minibus" || r.isRedMinibus || r.isRealGmbStops) return true;
              const code = `${r.legs[0].routeInfo.region}|${r.legs[0].routeInfo.route}`;
              return !realRouteCodes.has(code);
            });
            // Deduplicate if already added
            const existingIds = new Set(state.results.map(x => x.id));
            for (const gr of realGmbRoutes) {
              if (!existingIds.has(gr.id)) state.results.push(gr);
            }
            if (!state.selectedResultId) {
              renderResultsList();
              showSmartOriginHubAdvice();
            }
          });
        }
      } else {
        el.filterBar.classList.add("hidden");
        state.layers.route.clearLayers();
        fitCurrentView();
        scrollResultsIntoViewOnMobile();
      }
    }, 30);
  }

  // Smart Origin Hub Comparison: even when user picks a bus interchange like 美孚轉車站,
  // automatically compare walking distance & fastest arrival time across MTR, KMB, CTB, GMB & Mixed!
  function showSmartOriginHubAdvice() {
    if (!state.origin || !state.dest || !state.results.length) return;
    const isBusHubName = /轉車站|巴士總站|總站|交匯處|bus terminus|interchange/i.test(state.origin.name || "");

    const fastestOf = (mode) =>
      state.results
        .filter(x => x.mode === mode && (!state.prefs.wheelchair || x.wheelchairOk) && !x.isTourist)
        .sort((a, b) => a.totalEstMin - b.totalEstMin || a.totalWalkDist - b.totalWalkDist)[0];

    const fMtr = fastestOf("mtr");
    const fBus = fastestOf("bus");
    const fCtb = fastestOf("ctb");
    const fGmb = fastestOf("minibus");
    const fMix = fastestOf("mixed");

    const compareItems = [
      fMtr ? { icon: "🚇", label: "只搭港鐵", min: fMtr.totalEstMin, walk: fMtr.totalWalkDist, route: fMtr.legs.map(l => l.routeInfo.route).join("→"), mode: "mtr", big: true } : null,
      fBus ? { icon: "🚌", label: "只搭九巴", min: fBus.totalEstMin, walk: fBus.totalWalkDist, route: fBus.legs.map(l => l.routeInfo.route).join("→"), mode: "bus", big: true } : null,
      fMix ? { icon: "🔀", label: "混合轉乘", min: fMix.totalEstMin, walk: fMix.totalWalkDist, route: fMix.legs.map(l => l.routeInfo.route).join("→"), mode: "mixed", big: true } : null,
      fCtb ? { icon: "🟡", label: "城巴", min: fCtb.totalEstMin, walk: fCtb.totalWalkDist, route: fCtb.legs.map(l => l.routeInfo.route).join("→"), mode: "ctb", big: false } : null,
      fGmb ? { icon: "🚐", label: "只搭小巴", min: fGmb.totalEstMin, walk: fGmb.totalWalkDist, route: fGmb.legs.map(l => l.routeInfo.route).join("→"), mode: "minibus", big: true } : null
    ].filter(Boolean);

    if (!compareItems.length) return;
    const minTime = Math.min(...compareItems.map(x => x.min));
    const winner = compareItems.find(x => x.min === minTime) || compareItems[0];

    let msg = `按<strong>最快到達 + 步行距離</strong>分析：從「${escapeHtml(state.origin.name)}」出發，最快為 <strong>${winner.icon} ${winner.label}（${escapeHtml(winner.route)}）</strong>，全程約 <strong>${winner.min} 分鐘</strong>（總步行 ${formatDist(winner.walk)}）。`;

    if (isBusHubName && fMtr && fMtr.totalEstMin <= (fBus?.totalEstMin ?? Infinity)) {
      msg = `💡 雖然你選咗巴士站「<strong>${escapeHtml(state.origin.name)}</strong>」，但步行 <strong>${formatDist(fMtr.walkToDist || fMtr.totalWalkDist)}</strong> 去附近 <strong>${escapeHtml(fMtr.legs[0].boardStop.name_tc)}</strong> 搭港鐵會更快到達（約 <strong>${fMtr.totalEstMin} 分鐘</strong>）！`;
    }

    const gridHtml = `<div class="mode-compare-grid">${compareItems
      .map(
        c =>
          `<div class="mode-compare-chip ${c.min === minTime ? "winner" : ""}"><span class="cmp-label-wrap"><span class="${c.big ? "cmp-icon" : ""}">${c.icon}</span><span>${c.label}</span></span><span>約 ${c.min} 分</span></div>`
      )
      .join("")}</div>`;

    el.advisorBubble.classList.remove("hidden");
    el.advisorBubble.innerHTML = `
      <div class="advisor-header">
        <span class="advisor-title">🚪 起點智能建議 · 跨模式最快比較</span>
        <button class="advisor-close" id="closeAdvisorBtn">×</button>
      </div>
      <div>${msg}</div>
      ${gridHtml}
    `;
    document.getElementById("closeAdvisorBtn")?.addEventListener("click", () => el.advisorBubble.classList.add("hidden"));
  }

  async function hydrateEtasForTopResults(results) {
    await Promise.all(
      results.map(async (r) => {
        const container = document.querySelector(`[data-eta-id="${CSS.escape(r.id)}"]`);
        if (!container) return;
        const leg = r.legs[0];

        if (leg.routeInfo.isMtr && window.HKMTR) {
          const items = await window.HKMTR.fetchMtrEta(leg.routeInfo.shortCode, leg.boardStop.code);
          container.innerHTML = items.length
            ? renderEtaChipsHtml(items)
            : `<span class="eta-chip">約 3-5 分鐘一班</span>`;
          return;
        }

        if (leg.routeInfo.isRmb) {
          container.innerHTML = `<span class="eta-chip">${escapeHtml(leg.routeInfo.fare || "紅色小巴")} · 舉手上落</span>`;
          return;
        }

        if (leg.routeInfo.isGmb) {
          if (leg.routeInfo.routeId && leg.boardStop.seq && window.HKCTBGMB?.fetchGmbEta) {
            const items = await window.HKCTBGMB.fetchGmbEta(leg.routeInfo.routeId, leg.routeInfo.routeSeq, leg.boardStop.seq);
            container.innerHTML = items.length
              ? renderEtaChipsHtml(items)
              : `<span class="eta-chip">專線小巴 ${escapeHtml(leg.routeInfo.region)}</span>`;
            return;
          }
          container.innerHTML = `<span class="eta-chip">專線小巴 ${escapeHtml(leg.routeInfo.region)}</span>`;
          return;
        }

        if (leg.routeInfo.isCtb) {
          container.innerHTML = `<span class="eta-chip">城巴 · 點擊載入車站</span>`;
          return;
        }

        const items = await fetchRouteEta(leg.boardStop.id, leg.routeInfo.route, leg.routeInfo.service_type);
        container.innerHTML = renderEtaChipsHtml(items);
      })
    );
  }

  function getLegBadgeHtml(leg) {
    if (leg.routeInfo.isMtr) {
      return `<span class="bus-badge mtr" style="background:${leg.routeInfo.color || "#007dc5"}">${escapeHtml(leg.routeInfo.route)}</span>`;
    }
    if (leg.routeInfo.isRmb) {
      return `<span class="bus-badge rmb">${escapeHtml(leg.routeInfo.route)}</span>`;
    }
    if (leg.routeInfo.isGmb) {
      return `<span class="bus-badge gmb">小巴 ${escapeHtml(leg.routeInfo.route)}</span>`;
    }
    if (leg.routeInfo.isCtb) {
      return `<span class="bus-badge ctb">城巴 ${escapeHtml(leg.routeInfo.route)}</span>`;
    }
    return `<span class="bus-badge ${getRouteBadgeClass(leg.routeInfo.route)}">${escapeHtml(leg.routeInfo.route)}</span>`;
  }

  function renderResultsList() {
    const sorted = getSortedResults();

    if (!sorted.length) {
      const gmapsLink =
        state.origin && state.dest
          ? `<div style="margin-top:12px;">
              <a class="ext-link-btn" target="_blank" rel="noopener"
                 href="https://www.google.com/maps/dir/?api=1&origin=${state.origin.lat},${state.origin.lng}&destination=${state.dest.lat},${state.dest.lng}&travelmode=transit">
                🗺️ 在 Google 地圖查看全部交通路線
              </a>
            </div>`
          : "";
      el.resultsContainer.innerHTML = `
        <div class="empty-state compact">
          <div class="empty-illustration">🤔</div>
          <h3>暫時搵唔到符合條件嘅路線</h3>
          <p>可以試下關閉「輪椅友善」或切換「全部」交通模式，或者用下方 Google 地圖查看全部選項。</p>
          ${gmapsLink}
        </div>
      `;
      return;
    }

    const mtrCnt = sorted.filter(x => x.mode === "mtr").length;
    const busCnt = sorted.filter(x => x.mode === "bus").length;
    const ctbCnt = sorted.filter(x => x.mode === "ctb").length;
    const gmbCnt = sorted.filter(x => x.mode === "minibus").length;
    const mixCnt = sorted.filter(x => x.mode === "mixed").length;

    const headerHtml = `
      <div class="results-summary">
        <span>共 <strong>${sorted.length}</strong> 方案（港鐵${mtrCnt}·九巴${busCnt}·混合${mixCnt}·城巴${ctbCnt}·小巴${gmbCnt}）</span>
        <span>${formatDist(haversineMeters(state.origin.lat, state.origin.lng, state.dest.lat, state.dest.lng))}</span>
      </div>
    `;

    const cardsHtml = sorted
      .slice(0, 24)
      .map((r, idx) => {
        const isRec = idx === 0;
        const badges = r.legs.map(getLegBadgeHtml).join(`<span class="transfer-arrow">→</span>`);

        const leg0 = r.legs[0];
        const modeLabel = r.mode === "mixed"
          ? `<span class="mode-label-pill mixed">🔀 ${escapeHtml(r.comboLabel || "混合")}</span>`
          : r.mode === "mtr"
            ? `<span class="mode-label-pill mtr">港鐵</span>`
            : r.mode === "ctb"
              ? `<span class="mode-label-pill ctb">城巴</span>`
              : r.isRedMinibus
                ? `<span class="mode-label-pill rmb">紅Van</span>`
                : r.mode === "minibus"
                  ? `<span class="mode-label-pill gmb">小巴</span>`
                  : `<span class="mode-label-pill bus">九巴</span>`;

        const dirText =
          r.mode === "mixed"
            ? `${leg0.boardStop.name_tc} → ${r.legs[r.legs.length - 1].alightStop.name_tc}`
            : r.mode === "mtr"
              ? `${leg0.boardStop.name_tc} → ${r.legs[r.legs.length - 1].alightStop.name_tc}`
              : r.type === "direct"
                ? `往 ${leg0.routeInfo.dest_tc}`
                : `轉乘：${leg0.routeInfo.route} 轉 ${r.legs[1].routeInfo.route}（喺 ${leg0.alightStop.name_tc}）`;

        const stopsBrief =
          r.type === "direct"
            ? `喺「${leg0.boardStop.name_tc}」上車 → 「${leg0.alightStop.name_tc}」落車`
            : `步行 ${formatDist(r.walkToDist)} 到「${leg0.boardStop.name_tc}」上車`;

        const arriveInfo = formatArriveByInfo(r);
        const accessTag = r.wheelchairOk
          ? (state.prefs.wheelchair || r.mode === "mtr" ? `<span class="access-tag">♿ 無障礙友善</span>` : "")
          : `<span class="access-tag warn">⚠️ 一般非低地台</span>`;
        const departTag = arriveInfo
          ? `<span class="depart-tag ${arriveInfo.isLate ? "late" : ""}">${escapeHtml(arriveInfo.text)}</span>`
          : "";
        const slopeTag = r.terrain
          ? `<span class="slope-tag ${r.terrain.overall}">${r.terrain.overall === "steep" ? "⛰️" : r.terrain.overall === "downhill" ? "↘️" : r.terrain.overall === "gentle" ? "↗️" : "🟢"} ${escapeHtml(r.terrain.badgeText)}</span>`
          : "";

        return `
        <article class="route-card ${isRec ? "recommended" : ""}" data-result-id="${escapeHtml(r.id)}">
          ${isRec ? `<span class="rec-tag">✨ 最推薦</span>` : ""}
          <div class="route-card-top">
            <div class="route-badges">${modeLabel}${badges}</div>
            <div class="route-duration">
              <span class="duration-num">約 ${r.totalEstMin}</span>
              <span class="duration-unit"> 分鐘</span>
            </div>
          </div>
          <div class="route-card-mid">
            <div class="route-direction">${escapeHtml(dirText)}</div>
            <div class="route-stops-brief">${escapeHtml(stopsBrief)}</div>
          </div>
          ${accessTag || departTag || slopeTag ? `<div class="card-tags-row">${departTag}${slopeTag}${accessTag}</div>` : ""}
          <div class="route-meta-row">
            <div class="meta-stats">
              <span>🚶 共步行 ${formatDist(r.totalWalkDist)}</span>
              <span>•</span>
              <span>${r.totalStops} 個站</span>
              ${r.type === "transfer" ? `<span>• 轉車${r.legs.length - 1}次</span>` : ""}
            </div>
            <div class="eta-chips" data-eta-id="${escapeHtml(r.id)}">
              <span class="eta-chip loading">讀取班次…</span>
            </div>
          </div>
        </article>`;
      })
      .join("");

    el.resultsContainer.innerHTML = headerHtml + cardsHtml;

    el.resultsContainer.querySelectorAll(".route-card").forEach(card => {
      card.addEventListener("click", () => {
        const rid = card.dataset.resultId;
        const found = state.results.find(x => x.id === rid);
        if (found) openDetailView(found);
      });
    });

    hydrateEtasForTopResults(sorted.slice(0, 10));
  }

  async function openDetailView(journey) {
    state.selectedResultId = journey.id;
    el.resultsContainer.classList.add("hidden");
    el.filterBar.classList.add("hidden");
    el.detailView.classList.remove("hidden");
    drawJourneyOnMap(journey);

    const leg0 = journey.legs[0];
    const badges = journey.legs.map(getLegBadgeHtml).join(`<span class="transfer-arrow">→</span>`);
    const arriveInfo = formatArriveByInfo(journey);
    const accessLine = journey.wheelchairOk
      ? `<div class="access-tag" style="margin-top:8px;display:inline-block;">♿ ${escapeHtml(journey.wheelchairNote || "無障礙友善")}</div>`
      : `<div class="access-tag warn" style="margin-top:8px;display:inline-block;">⚠️ ${escapeHtml(journey.wheelchairNote || "非低地台小巴")}</div>`;

    const renderLegTimeline = (leg, idx) => {
      const lwbCls = leg.routeInfo.isLwb ? "lwb" : "";
      const lineStyle = leg.routeInfo.isMtr
        ? `style="background:${leg.routeInfo.color || "#007dc5"}"`
        : leg.routeInfo.isGmb
          ? `style="background:#00843d"`
          : "";
      const midStops = leg.stops.slice(1, -1);
      const midHtml = midStops
        .map((s, i) => `<div class="inter-stop-row"><span class="seq">${i + 1}</span><span>${escapeHtml(s.name_tc)}</span></div>`)
        .join("");

      const isLastLeg = idx === journey.legs.length - 1;
      const dotColorStyle = leg.routeInfo.isMtr
        ? `style="background:${leg.routeInfo.color || "#007dc5"};box-shadow:0 0 0 2px ${leg.routeInfo.color || "#007dc5"}"`
        : leg.routeInfo.isGmb
          ? `style="background:#00843d;box-shadow:0 0 0 2px #00843d"`
          : "";

      return `
        <div class="tl-step">
          <div class="tl-rail">
            <span class="tl-dot ${idx > 0 ? "transfer" : "bus-stop"}" ${dotColorStyle}></span>
            <span class="tl-line bus ${lwbCls}" ${lineStyle}></span>
          </div>
          <div class="tl-content">
            <div class="tl-title">${escapeHtml(leg.boardStop.name_tc)}</div>
            <div class="tl-sub">${escapeHtml(leg.boardStop.name_en || "")}</div>
            <div class="tl-action-box bus-box ${lwbCls}">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                <span>搭 ${getLegBadgeHtml(leg)} 往 <strong>${escapeHtml(leg.routeInfo.dest_tc)}</strong></span>
                <span class="eta-chips" id="detailEta_${idx}"><span class="eta-chip loading">讀取 ETA…</span></span>
              </div>
              <div style="margin-top:6px;">乘坐 <strong>${leg.numStops}</strong> 個站 · 車程約 <strong>${leg.busEstMin}</strong> 分鐘</div>
              ${leg.routeInfo.isMtr ? `<div id="mtrSchedBox_${idx}"></div>` : ""}
              ${
                midStops.length
                  ? `<button class="toggle-stops-btn" data-toggle-stops="${idx}">▾ 展開中途站 (${midStops.length} 站)</button>
                     <div class="intermediate-stops hidden" id="midStops_${idx}">${midHtml}</div>`
                  : ""
              }
            </div>
          </div>
        </div>
        ${
          !isLastLeg
            ? `
        <div class="tl-step">
          <div class="tl-rail">
            <span class="tl-dot transfer"></span>
            <span class="tl-line walk"></span>
          </div>
          <div class="tl-content">
            <div class="tl-title">喺「${escapeHtml(leg.alightStop.name_tc)}」轉車</div>
            <div class="tl-sub">預留約 4-6 分鐘轉乘下一程</div>
          </div>
        </div>`
            : `
        <div class="tl-step">
          <div class="tl-rail">
            <span class="tl-dot bus-stop" ${dotColorStyle}></span>
            <span class="tl-line walk"></span>
          </div>
          <div class="tl-content">
            <div class="tl-title">${escapeHtml(leg.alightStop.name_tc)} 落車</div>
            <div class="tl-sub">${escapeHtml(leg.alightStop.name_en || "")}</div>
            <div class="tl-action-box">
              🚶 步行約 <strong>${walkMinutes(journey.walkFromDist)}</strong> 分鐘 (${formatDist(journey.walkFromDist)}) 到目的地
              ${
                journey.terrain?.walkFromSlope
                  ? `<div style="margin-top:4px;"><span class="slope-tag ${journey.terrain.walkFromSlope.level}">${journey.terrain.walkFromSlope.icon} ${escapeHtml(journey.terrain.walkFromSlope.label)}</span></div>`
                  : ""
              }
              <div id="walkStepsHost_end"></div>
            </div>
          </div>
        </div>`
        }
      `;
    };

    const gmapsWalkUrl = `https://www.google.com/maps/dir/?api=1&origin=${state.origin.lat},${state.origin.lng}&destination=${leg0.boardStop.lat},${leg0.boardStop.lng}&travelmode=walking`;
    const gmapsFullUrl = `https://www.google.com/maps/dir/?api=1&origin=${state.origin.lat},${state.origin.lng}&destination=${state.dest.lat},${state.dest.lng}&travelmode=transit`;

    el.detailView.innerHTML = `
      <div class="detail-header">
        <button class="back-btn" id="backToListBtn">← 返回路線列表</button>
        <button class="refresh-eta-btn" id="refreshDetailEtaBtn">↻ 更新到站時間</button>
      </div>

      <div class="detail-summary-card">
        <div class="detail-summary-top">
          <div class="route-badges">${badges}</div>
          <div class="route-duration">
            <span class="duration-num">約 ${journey.totalEstMin}</span>
            <span class="duration-unit"> 分鐘</span>
          </div>
        </div>
        <div class="detail-stats">
          <span>🚶 總步行 ${formatDist(journey.totalWalkDist)}</span>
          <span>${journey.mode === "mtr" ? "🚇" : journey.mode === "minibus" ? "🚐" : "🚌"} 共 ${journey.totalStops} 站</span>
          <span>${journey.type === "direct" ? "🎯 直達免轉車" : `🔄 轉車 ${journey.legs.length - 1} 次`}</span>
        </div>
        ${arriveInfo ? `<div class="depart-tag ${arriveInfo.isLate ? "late" : ""}" style="margin-top:8px;display:inline-block;">⏰ ${escapeHtml(arriveInfo.text)}</div>` : ""}
        ${accessLine}
      </div>

      <div class="timeline">
        <div class="tl-step">
          <div class="tl-rail">
            <span class="tl-dot origin"></span>
            <span class="tl-line walk"></span>
          </div>
          <div class="tl-content">
            <div class="tl-title">起點：${escapeHtml(state.origin.name)}</div>
            <div class="tl-action-box">
              🚶 步行約 <strong>${walkMinutes(journey.walkToDist)}</strong> 分鐘 (${formatDist(journey.walkToDist)}) 前往車站
              ${
                journey.terrain?.walkToSlope
                  ? `<div style="margin-top:4px;"><span class="slope-tag ${journey.terrain.walkToSlope.level}">${journey.terrain.walkToSlope.icon} ${escapeHtml(journey.terrain.walkToSlope.label)}</span></div>`
                  : ""
              }
              <div id="walkStepsHost_start"></div>
            </div>
          </div>
        </div>

        ${journey.legs.map((leg, i) => renderLegTimeline(leg, i)).join("")}

        <div class="tl-step">
          <div class="tl-rail">
            <span class="tl-dot dest"></span>
          </div>
          <div class="tl-content">
            <div class="tl-title">到達目的地：${escapeHtml(state.dest.name)}</div>
            <div class="tl-sub">祝你旅途愉快！🚪✨</div>
          </div>
        </div>
      </div>

      <div class="detail-ext-links">
        <a class="ext-link-btn" href="${gmapsWalkUrl}" target="_blank" rel="noopener">🚶 步行去車站導航</a>
        <a class="ext-link-btn" href="${gmapsFullUrl}" target="_blank" rel="noopener">🗺️ Google 地圖檢視</a>
      </div>
    `;

    document.getElementById("backToListBtn").addEventListener("click", closeDetailView);
    document.getElementById("refreshDetailEtaBtn").addEventListener("click", () => loadDetailEtas(journey, true));

    el.detailView.querySelectorAll("[data-toggle-stops]").forEach(btn => {
      btn.addEventListener("click", () => {
        const idx = btn.dataset.toggleStops;
        const box = document.getElementById(`midStops_${idx}`);
        const hidden = box.classList.toggle("hidden");
        btn.textContent = hidden
          ? `▾ 展開中途站 (${box.children.length} 站)`
          : `▴ 收起中途站`;
      });
    });

    loadDetailEtas(journey, false);

    // Load real street-level walking turn-by-turn steps into timeline
    if (window.HKWalking) {
      const bindWalkToggle = (hostId, prefix, walkData, slopeInfo) => {
        const host = document.getElementById(hostId);
        if (!host || !walkData) return;
        host.innerHTML = window.HKWalking.renderStepsHtml(walkData, prefix, slopeInfo);
        const btn = host.querySelector(`[data-toggle-walk="${prefix}"]`);
        const box = host.querySelector(`#walkSteps_${prefix}`);
        if (btn && box) {
          btn.addEventListener("click", () => {
            const hidden = box.classList.toggle("hidden");
            const lbl = walkData.isRealFoot
              ? `▾ 展開步行細節（真實行人路 ${walkData.steps.length} 步 · ${walkData.distanceM} 米 · 約 ${walkData.durationMin} 分鐘）`
              : `▾ 展開步行細節（估算 · 約 ${walkData.distanceM} 米）`;
            btn.textContent = hidden ? lbl : `▴ 收起步行細節`;
          });
        }
      };

      const legLast = journey.legs[journey.legs.length - 1];
      window.HKWalking.getWalkingRoute(state.origin, leg0.boardStop).then(w => bindWalkToggle("walkStepsHost_start", "start", w, journey.terrain?.walkToSlope));
      window.HKWalking.getWalkingRoute(legLast.alightStop, state.dest).then(w => bindWalkToggle("walkStepsHost_end", "end", w, journey.terrain?.walkFromSlope));
    }
  }

  function renderMtrScheduleTableHtml(sched) {
    if (!sched || !sched.info) return "";
    const renderDir = (list, label) => {
      if (!list || !list.length) return "";
      return `
        <div class="mtr-dir-group">
          <div class="mtr-dir-title">${label}</div>
          ${list
            .map(
              t => `
            <div class="mtr-train-row">
              <div class="mtr-train-left">
                ${t.plat ? `<span class="mtr-plat-pill">${escapeHtml(t.plat)} 月台</span>` : ""}
                <span>往 <strong>${escapeHtml(t.dest_tc)}</strong></span>
              </div>
              <div style="display:flex;align-items:center;gap:6px;">
                ${t.timeStr ? `<span class="mtr-train-clock">${escapeHtml(t.timeStr)}</span>` : ""}
                <span class="eta-chip ${t.min <= 2 ? "soon" : ""}">${t.min <= 1 ? "即將到站" : `${t.min} 分鐘`}</span>
              </div>
            </div>`
            )
            .join("")}
        </div>`;
    };

    const info = sched.info;
    const upHtml = renderDir(sched.up, "上行方向列車");
    const downHtml = renderDir(sched.down, "下行方向列車");
    const body = upHtml || downHtml
      ? `${upHtml}${downHtml}`
      : `<div style="font-size:11.5px;color:#64748b;">現時暫無即時班次資料，參考班距：${escapeHtml(info.currentHeadway)}</div>`;

    return `
      <div class="mtr-sched-meta">
        <span>🕒 服務時間：${escapeHtml(info.hours)}</span>
        <span>${escapeHtml(info.periodLabel)}約 ${escapeHtml(info.currentHeadway)}</span>
      </div>
      <div style="font-size:10.5px;color:#475569;">繁忙 ${escapeHtml(info.peak)} · 非繁忙 ${escapeHtml(info.offPeak)}</div>
      ${body}
    `;
  }

  async function loadDetailEtas(journey, force) {
    for (let i = 0; i < journey.legs.length; i++) {
      const leg = journey.legs[i];
      const box = document.getElementById(`detailEta_${i}`);
      if (!box) continue;
      if (force) box.innerHTML = `<span class="eta-chip loading">更新中…</span>`;

      if (leg.routeInfo.isMtr && window.HKMTR) {
        const sched = await window.HKMTR.fetchMtrSchedule(leg.routeInfo.shortCode, leg.boardStop.code);
        const merged = [...sched.up, ...sched.down].sort((a, b) => a.min - b.min).slice(0, 3);
        box.innerHTML = merged.length
          ? renderEtaChipsHtml(merged)
          : `<span class="eta-chip">${escapeHtml(sched.info?.currentHeadway || "約 3-5 分鐘")}一班</span>`;

        const schedHost = document.getElementById(`mtrSchedBox_${i}`);
        if (schedHost) {
          schedHost.innerHTML = `<div class="mtr-sched-box">${renderMtrScheduleTableHtml(sched)}</div>`;
        }
        continue;
      }

      if (leg.routeInfo.isGmb) {
        if (leg.routeInfo.routeId && leg.boardStop.seq && window.HKCTBGMB?.fetchGmbEta) {
          const items = await window.HKCTBGMB.fetchGmbEta(leg.routeInfo.routeId, leg.routeInfo.routeSeq, leg.boardStop.seq);
          box.innerHTML = items.length
            ? renderEtaChipsHtml(items)
            : `<span class="eta-chip">綠色專線小巴 (${escapeHtml(leg.routeInfo.region)})</span>`;
          continue;
        }
        box.innerHTML = `<span class="eta-chip">綠色專線小巴 (${escapeHtml(leg.routeInfo.region)})</span>`;
        continue;
      }

      if (leg.routeInfo.isCtb) {
        box.innerHTML = `<span class="eta-chip">城巴</span>`;
        continue;
      }

      const items = await fetchRouteEta(leg.boardStop.id, leg.routeInfo.route, leg.routeInfo.service_type, force);
      box.innerHTML = renderEtaChipsHtml(items);
    }
  }

  function closeDetailView() {
    state.selectedResultId = null;
    el.detailView.classList.add("hidden");
    el.resultsContainer.classList.remove("hidden");
    if (state.results.length) {
      el.filterBar.classList.remove("hidden");
    }
  }

  // =========================================================
  // Nearby Stops Explorer Tab
  // =========================================================
  async function exploreNearby(lat, lng, label = "所選位置") {
    if (!state.dataReady) {
      showToast("正在載入車站資料，請稍候…");
      return;
    }

    state.layers.nearby.clearLayers();
    const stops = findNearbyStops(lat, lng, 500, 12);
    state.nearbyStops = stops;

    // Reference pin
    L.circleMarker([lat, lng], {
      radius: 8,
      color: "#fff",
      weight: 2.5,
      fillColor: "#ff4d7d",
      fillOpacity: 1
    })
      .bindPopup(`<strong>${escapeHtml(label)}</strong>`)
      .addTo(state.layers.nearby);

    L.circle([lat, lng], {
      radius: 500,
      color: "#0077e6",
      weight: 1.5,
      fillColor: "#0077e6",
      fillOpacity: 0.06,
      dashArray: "5 5"
    }).addTo(state.layers.nearby);

    state.map.setView([lat, lng], 16);

    if (!stops.length) {
      el.nearbyList.innerHTML = `
        <div class="empty-state compact">
          <div class="empty-illustration">📭</div>
          <h3>500 米內暫無九巴/龍運車站</h3>
          <p>請點擊地圖其他較接近大路嘅位置再試一次。</p>
        </div>
      `;
      return;
    }

    el.nearbyList.innerHTML = `
      <div class="results-summary">
        <span>「${escapeHtml(label)}」附近 <strong>${stops.length}</strong> 個車站</span>
        <span>500 米範圍</span>
      </div>
    ` + stops
      .map(
        ({ stop, dist }) => `
      <article class="stop-card" data-stop-id="${escapeHtml(stop.id)}">
        <div class="stop-card-head">
          <div>
            <div class="stop-name">${escapeHtml(stop.name_tc)}</div>
            <div class="stop-name-en">${escapeHtml(stop.name_en)}</div>
          </div>
          <span class="stop-dist-pill">${formatDist(dist)}</span>
        </div>
        <div class="stop-eta-list" id="stopEta_${escapeHtml(stop.id)}">
          <span class="eta-chip loading">讀取實時班次…</span>
        </div>
      </article>`
      )
      .join("");

    // Markers + Click events
    for (const { stop, dist } of stops) {
      L.marker([stop.lat, stop.lng], { icon: makeBusStopIcon("nearby") })
        .bindPopup(`<strong>${escapeHtml(stop.name_tc)}</strong><br><small>${escapeHtml(stop.name_en)} · ${formatDist(dist)}</small>`)
        .addTo(state.layers.nearby);
    }

    el.nearbyList.querySelectorAll(".stop-card").forEach(card => {
      card.addEventListener("click", () => {
        const stop = state.stopsMap.get(card.dataset.stopId);
        if (stop) state.map.setView([stop.lat, stop.lng], 17);
      });
    });

    // Fetch live stop-eta in parallel for top 6 stops
    stops.slice(0, 6).forEach(async ({ stop }) => {
      const box = document.getElementById(`stopEta_${stop.id}`);
      if (!box) return;
      try {
        const res = await fetch(`${KMB_API}/stop-eta/${encodeURIComponent(stop.id)}`);
        if (!res.ok) throw new Error("eta error");
        const json = await res.json();
        const now = Date.now();

        // Group next arrival per route+dest
        const grouped = new Map();
        for (const item of json.data || []) {
          if (!item.eta) continue;
          const min = Math.max(0, Math.round((new Date(item.eta).getTime() - now) / 60000));
          if (min > 60) continue;
          const key = `${item.route}|${item.dest_tc}`;
          if (!grouped.has(key)) {
            grouped.set(key, { route: item.route, dest_tc: item.dest_tc, min });
          } else if (min < grouped.get(key).min) {
            grouped.get(key).min = min;
          }
        }

        const list = Array.from(grouped.values())
          .sort((a, b) => a.min - b.min)
          .slice(0, 5);

        if (!list.length) {
          box.innerHTML = `<span class="eta-chip none">暫無即時班次</span>`;
          return;
        }

        box.innerHTML = list
          .map(
            it => `
          <div class="stop-eta-row">
            <div class="stop-eta-left">
              <span class="bus-badge small ${getRouteBadgeClass(it.route)}">${escapeHtml(it.route)}</span>
              <span class="stop-eta-dest">往 ${escapeHtml(it.dest_tc)}</span>
            </div>
            <span class="eta-chip ${it.min <= 4 ? "soon" : ""}">${it.min <= 1 ? "即將到達" : `${it.min} 分鐘`}</span>
          </div>`
          )
          .join("");
      } catch {
        box.innerHTML = `<span class="eta-chip none">未能讀取到站時間</span>`;
      }
    });
  }

  // =========================================================
  // Smart Natural-Language Q&A Transit Advisor
  // =========================================================
  function parseArrivalTimeFromText(text) {
    // 1. Relative time e.g. "半個鐘後", "30分鐘後", "1個鐘後"
    if (/半(個)?鐘|半小時/.test(text)) {
      const d = new Date(Date.now() + 30 * 60000);
      return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    }
    const relMin = text.match(/(\d{1,3})\s*(分鐘|分|min)/i);
    if (relMin && /後|內/.test(text)) {
      const d = new Date(Date.now() + Number(relMin[1]) * 60000);
      return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    }
    const relHr = text.match(/(\d)\s*(個)?(鐘|小時|hr)/i);
    if (relHr && /後|內/.test(text)) {
      const d = new Date(Date.now() + Number(relHr[1]) * 60 * 60000);
      return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    }

    // 2. HH:MM format (e.g. 15:30, 9:05)
    const hhmm = text.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
    if (hhmm) {
      return `${String(hhmm[1]).padStart(2, "0")}:${hhmm[2]}`;
    }

    // 3. Cantonese "3點半", "下午4點", "下晝5點15"
    const chTime = text.match(/(下晝|下午|夜晚|晚上|朝早|上午)?\s*(\d{1,2})\s*點\s*(半|\d{1,2})?/);
    if (chTime) {
      let hh = Number(chTime[2]);
      const mm = chTime[3] === "半" ? 30 : chTime[3] ? Number(chTime[3]) : 0;
      if (/下晝|下午|夜晚|晚上/.test(chTime[1] || "") && hh < 12) hh += 12;
      if (!chTime[1] && hh >= 1 && hh <= 6) hh += 12; // intuitive default afternoon
      if (hh <= 23 && mm <= 59) {
        return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
      }
    }
    return null;
  }

  function syncPrefUi() {
    el.wheelchairToggle.classList.toggle("active", state.prefs.wheelchair);
    el.minWalkToggle.classList.toggle("active", state.prefs.minWalk);
    el.avoidUphillToggle?.classList.toggle("active", state.prefs.avoidUphill);
    el.arriveByInput.value = state.prefs.arriveBy || "";
    el.clearTimeBtn.classList.toggle("hidden", !state.prefs.arriveBy);
  }

  function setActiveFilterPill(sortKey) {
    state.sortMode = sortKey;
    el.filterBar.querySelectorAll(".filter-pill").forEach(p => {
      p.classList.toggle("active", p.dataset.sort === sortKey);
    });
  }

  function handleAdvisorQuestion(rawText) {
    const text = (rawText || "").trim();
    if (!text) return;

    const tags = [];
    const wantWheelchair = /輪椅|無障礙|bb車|嬰兒車|推車|行動不便|升降機|電梯|wheelchair|accessible|step.?free/i.test(text);
    const wantMinWalk = /唔想行|唔好行|行少|行最少|最近|少行|懶得行|步行|near|less walk|min walk/i.test(text);
    const wantAvoidUphill = /上斜|斜路|好斜|平路|少斜|減少上斜|唔好斜|坡|長者|老人家|膝頭|uphill|slope|hill|flat/i.test(text);
    const wantFast = /最快|快啲|趕時間|準時|唔好塞車|穩陣|fast|quick|urgent/i.test(text);
    const wantDirect = /直達|唔好轉車|唔想轉車|行李|direct|luggage/i.test(text);
    const wantMtr = /港鐵|地鐵|mtr|train/i.test(text);
    const wantBus = /巴士|九巴|bus/i.test(text);
    const wantMixed = /混合|轉乘|拼合|組合|港鐵轉巴士|巴士轉港鐵|小巴轉港鐵|mix|combo/i.test(text);
    const wantMinibus = /小巴|minibus|gmb/i.test(text);
    const parsedTime = parseArrivalTimeFromText(text);

    if (wantWheelchair) {
      state.prefs.wheelchair = true;
      tags.push({ text: "♿ 輪椅友善", cls: "green" });
    }
    if (wantMinWalk) {
      state.prefs.minWalk = true;
      tags.push({ text: "🚶 最少步行", cls: "" });
    }
    if (wantAvoidUphill) {
      state.prefs.avoidUphill = true;
      tags.push({ text: "⛰️ 減少上斜", cls: "amber" });
    }
    if (parsedTime) {
      state.prefs.arriveBy = parsedTime;
      tags.push({ text: `⏰ ${parsedTime} 前到達`, cls: "amber" });
    }

    // Try detecting a destination mentioned in the question if dest isn't set
    if (!state.dest || /去/.test(text)) {
      const matchedPlace = QUICK_PLACES.find(p =>
        text.includes(p.name.slice(0, 2)) || text.includes(p.name) || text.toLowerCase().includes(p.en.toLowerCase())
      );
      if (matchedPlace && !state.dest) {
        setEndpoint("dest", matchedPlace);
        tags.push({ text: `📍 目的地：${matchedPlace.name}`, cls: "" });
      }
    }

    if (wantMixed) {
      setActiveFilterPill("mixed");
      tags.push({ text: "🔀 混合轉乘", cls: "" });
    } else if (wantMtr && !wantBus) {
      setActiveFilterPill("mtr");
      tags.push({ text: "🚇 優先港鐵", cls: "" });
    } else if (wantBus && !wantMtr) {
      setActiveFilterPill("bus");
      tags.push({ text: "🚌 優先巴士", cls: "" });
    } else if (wantMinibus) {
      setActiveFilterPill("minibus");
      tags.push({ text: "🚐 優先小巴", cls: "" });
    } else if (wantFast) {
      setActiveFilterPill("time");
      tags.push({ text: "⚡ 最快到達", cls: "amber" });
    } else if (wantMinWalk) {
      setActiveFilterPill("walk");
    } else if (wantDirect) {
      setActiveFilterPill("direct");
      tags.push({ text: "🎯 優先直達", cls: "" });
    } else {
      setActiveFilterPill("time");
    }

    syncPrefUi();

    if (!state.origin || !state.dest) {
      el.advisorBubble.classList.remove("hidden");
      el.advisorBubble.innerHTML = `
        <div class="advisor-header">
          <span class="advisor-title">🚪 隨意門助手</span>
          <button class="advisor-close" id="closeAdvisorBtn">×</button>
        </div>
        <div>已幫你套用查詢條件！請先揀選<strong>起點</strong>同<strong>目的地</strong>（或直接撳下方熱門路線），我即刻幫你比較港鐵、巴士同小巴。</div>
        ${tags.length ? `<div class="advisor-tags">${tags.map(t => `<span class="advisor-tag ${t.cls}">${escapeHtml(t.text)}</span>`).join("")}</div>` : ""}
      `;
      document.getElementById("closeAdvisorBtn")?.addEventListener("click", () => el.advisorBubble.classList.add("hidden"));
      return;
    }

    if (!state.results.length) {
      state.results = computeRoutes(state.origin, state.dest);
    }

    renderResultsList();
    const sorted = getSortedResults();
    if (!sorted.length) {
      showToast("暫時冇完全符合條件嘅路線，已顯示全部選項。", 2800);
      return;
    }

    const best = sorted[0];
    const modeName = best.mode === "mixed"
      ? `混合轉乘（${best.comboLabel || "跨模式"}）`
      : best.mode === "mtr"
        ? "港鐵"
        : best.mode === "minibus"
          ? "綠色專線小巴"
          : best.mode === "ctb"
            ? "城巴"
            : "九巴/龍運巴士";
    const routeName = best.legs.map(l => l.routeInfo.route).join(" 轉 ");
    const arriveInfo = formatArriveByInfo(best);

    // Side-by-side fastest option per category
    const fastestOf = (mode) =>
      state.results
        .filter(x => x.mode === mode && (!state.prefs.wheelchair || x.wheelchairOk))
        .sort((a, b) => a.totalEstMin - b.totalEstMin)[0];
    const fMtr = fastestOf("mtr");
    const fBus = fastestOf("bus");
    const fMix = fastestOf("mixed");
    const fGmb = fastestOf("minibus");
    const compareItems = [
      fMtr ? { label: "🚇 只搭港鐵", min: fMtr.totalEstMin, mode: "mtr" } : null,
      fBus ? { label: "🚌 只搭九巴", min: fBus.totalEstMin, mode: "bus" } : null,
      fMix ? { label: "🔀 混合轉乘", min: fMix.totalEstMin, mode: "mixed" } : null,
      fGmb ? { label: "🚐 專線小巴", min: fGmb.totalEstMin, mode: "minibus" } : null
    ].filter(Boolean);
    const minAll = compareItems.length ? Math.min(...compareItems.map(x => x.min)) : null;
    const compareGridHtml = compareItems.length
      ? `<div class="mode-compare-grid">${compareItems
          .map(
            c =>
              `<div class="mode-compare-chip ${c.min === minAll ? "winner" : ""}"><span>${c.label}</span><span>約 ${c.min} 分</span></div>`
          )
          .join("")}</div>`
      : "";

    let advice = `綜合比較後，最推薦乘搭 <strong>${modeName} ${escapeHtml(routeName)}</strong>，預計全程約 <strong>${best.totalEstMin} 分鐘</strong>，總步行約 <strong>${formatDist(best.totalWalkDist)}</strong>。`;

    if (wantWheelchair) {
      advice += best.mode === "mtr"
        ? ` 港鐵全線站內設有<strong>無障礙升降機及水平上落月台</strong>，對輪椅同嬰兒車最穩定方便。`
        : ` 已自動排除一般非低地台小巴，優先推薦低地台巴士（設輪椅斜板及輪椅停放區）。`;
    } else if (wantFast) {
      const mtrBest = state.results.filter(x => x.mode === "mtr").sort((a, b) => a.totalEstMin - b.totalEstMin)[0];
      const busBest = state.results.filter(x => x.mode === "bus").sort((a, b) => a.totalEstMin - b.totalEstMin)[0];
      if (mtrBest && busBest) {
        advice += `（對比：港鐵最快約 ${mtrBest.totalEstMin} 分鐘，路面巴士最快約 ${busBest.totalEstMin} 分鐘；趕時間建議優先考慮唔受塞車影響嘅港鐵。）`;
      }
    } else if (wantAvoidUphill) {
      advice += best.terrain
        ? ` 已按香港真實海拔地型重新排序，目前方案總步行爬升約 <strong>+${best.terrain.totalUphillM} 米（${escapeHtml(best.terrain.badgeText)}）</strong>，較為省力易行。`
        : ` 已開啟「減少上斜」模式，正在分析各車站高低差並優先平路路線。`;
    } else if (wantMinWalk) {
      advice += ` 已按「最少步行」重新排序，幫你揀最就近門口嘅上落車站。`;
    }

    if (arriveInfo) {
      advice += ` 若想 <strong>${escapeHtml(state.prefs.arriveBy)}</strong> 前到達，<strong>${escapeHtml(arriveInfo.text)}</strong>。`;
    }

    el.advisorBubble.classList.remove("hidden");
    el.advisorBubble.innerHTML = `
      <div class="advisor-header">
        <span class="advisor-title">🚪 隨意門助手 · 最快混合比較</span>
        <button class="advisor-close" id="closeAdvisorBtn">×</button>
      </div>
      <div>${advice}</div>
      ${compareGridHtml}
      ${tags.length ? `<div class="advisor-tags">${tags.map(t => `<span class="advisor-tag ${t.cls}">${escapeHtml(t.text)}</span>`).join("")}</div>` : ""}
    `;
    document.getElementById("closeAdvisorBtn")?.addEventListener("click", () => el.advisorBubble.classList.add("hidden"));

    drawJourneyOnMap(best);
  }

  function syncAiBadge() {
    if (!el.aiStatusBadge) return;
    if (window.HKAIAdvisor && window.HKAIAdvisor.isConfigured()) {
      el.aiStatusBadge.textContent = `✨ Gemini AI 已連線 (${window.HKAIAdvisor.getModel()})`;
      el.aiStatusBadge.classList.add("connected");
    } else {
      el.aiStatusBadge.textContent = "🧠 本地智能助手（可接駁 AI）";
      el.aiStatusBadge.classList.remove("connected");
    }
  }

  async function submitSmartQuestion(rawText) {
    const text = (rawText || "").trim();
    if (!text) return;

    // If real Gemini API key is configured, use LLM for free-form multi-turn conversation!
    if (window.HKAIAdvisor && window.HKAIAdvisor.isConfigured()) {
      if (state.origin && state.dest && !state.results.length && state.dataReady) {
        state.results = computeRoutes(state.origin, state.dest);
      }

      el.advisorBubble.classList.remove("hidden");
      el.advisorBubble.innerHTML = `
        <div class="advisor-header">
          <span class="advisor-title">✨ Gemini AI 思考中…</span>
        </div>
        <div style="display:flex;align-items:center;gap:8px;color:#526071;"><span class="spinner"></span> 正在分析即時港鐵、九巴、城巴及小巴路線…</div>
      `;

      try {
        const res = await window.HKAIAdvisor.ask({
          userMessage: text,
          origin: state.origin,
          dest: state.dest,
          prefs: state.prefs,
          routes: getSortedResults()
        });

        if (res.usedLlm) {
          const act = res.actions || {};
          if (typeof act.wheelchair === "boolean") state.prefs.wheelchair = act.wheelchair;
          if (typeof act.minWalk === "boolean") state.prefs.minWalk = act.minWalk;
          if (typeof act.avoidUphill === "boolean") state.prefs.avoidUphill = act.avoidUphill;
          if (typeof act.arriveBy === "string") state.prefs.arriveBy = act.arriveBy;
          if (act.sortMode) setActiveFilterPill(act.sortMode);
          syncPrefUi();

          if (state.origin && state.dest) {
            renderResultsList();
            const sorted = getSortedResults();
            if (sorted.length) drawJourneyOnMap(sorted[0]);
          }

          const tags = [];
          if (state.prefs.wheelchair) tags.push({ text: "♿ 輪椅友善", cls: "green" });
          if (state.prefs.minWalk) tags.push({ text: "🚶 最少步行", cls: "" });
          if (state.prefs.avoidUphill) tags.push({ text: "⛰️ 減少上斜", cls: "amber" });
          if (state.prefs.arriveBy) tags.push({ text: `⏰ ${state.prefs.arriveBy} 前到`, cls: "amber" });

          el.advisorBubble.innerHTML = `
            <div class="advisor-header">
              <span class="advisor-title">✨ Gemini AI · 自由對話助手</span>
              <button class="advisor-close" id="closeAdvisorBtn">×</button>
            </div>
            <div>${res.reply}</div>
            ${tags.length ? `<div class="advisor-tags">${tags.map(t => `<span class="advisor-tag ${t.cls}">${escapeHtml(t.text)}</span>`).join("")}</div>` : ""}
          `;
          document.getElementById("closeAdvisorBtn")?.addEventListener("click", () => el.advisorBubble.classList.add("hidden"));
          return;
        }
      } catch (err) {
        showToast(`AI 連線失敗，已自動切換本地助手：${err.message}`, 4000);
      }
    }

    // Fast built-in local Cantonese parser fallback
    handleAdvisorQuestion(text);
  }

  // =========================================================
  // Full HK Route Directory (Citybus CTB + Green Minibus GMB)
  // =========================================================
  let dirOperator = "all";
  let dirGmbRegion = "ALL";
  let gmbEnrichToken = 0;

  function renderDirectoryList() {
    if (!el.directoryList) return;
    const q = (el.dirSearchInput.value || "").trim().toLowerCase();
    const items = [];

    // 1. MTR (10 lines)
    if ((dirOperator === "all" || dirOperator === "mtr") && window.HKMTR) {
      for (const [code, line] of Object.entries(window.HKMTR.LINES)) {
        if (!q || code.toLowerCase().includes(q) || line.name_tc.includes(q) || line.name_en.toLowerCase().includes(q)) {
          items.push({
            type: "mtr",
            badge: code,
            color: line.color,
            title: `${line.name_tc}（${line.name_en}）`,
            sub: `服務 ${line.hours} · 繁忙 ${line.peak} · 非繁忙 ${line.offPeak}`,
            raw: line
          });
        }
      }
    }

    // 2. KMB / LWB (九巴/龍運)
    if ((dirOperator === "all" || dirOperator === "kmb") && state.routesMap.size) {
      let kmbHits = 0;
      const seenKmb = new Set();
      for (const r of state.routesMap.values()) {
        if (seenKmb.has(r.route)) continue;
        if (
          !q ||
          r.route.toLowerCase().includes(q) ||
          (r.orig_tc || "").toLowerCase().includes(q) ||
          (r.dest_tc || "").toLowerCase().includes(q) ||
          (r.orig_en || "").toLowerCase().includes(q) ||
          (r.dest_en || "").toLowerCase().includes(q)
        ) {
          seenKmb.add(r.route);
          items.push({
            type: "kmb",
            badge: r.route,
            title: `${r.orig_tc} ⇄ ${r.dest_tc}`,
            sub: `九巴/龍運 · ${r.orig_en || ""} - ${r.dest_en || ""}`,
            raw: r
          });
          if (++kmbHits >= (dirOperator === "kmb" ? 60 : 25)) break;
        }
      }
    }

    // 3. Citybus (CTB) & Green Minibus (GMB)
    if (window.HKCTBGMB && (dirOperator === "all" || dirOperator === "ctb" || dirOperator === "gmb")) {
      items.push(...window.HKCTBGMB.searchDirectory(el.dirSearchInput.value, dirOperator, dirGmbRegion));
    }

    // 4. Red Minibus (紅色小巴 RMB)
    if ((dirOperator === "all" || dirOperator === "rmb") && window.HKRMB) {
      const rmbHits = window.HKRMB.search(q);
      for (const r of rmbHits) {
        items.push({
          type: "rmb",
          badge: "紅Van",
          title: `${r.orig} ⇄ ${r.dest}`,
          sub: `${r.regionName} · ${r.fare} · ${r.note}`,
          raw: r
        });
      }
    }

    el.directoryDetail.classList.add("hidden");
    el.directoryList.classList.remove("hidden");

    if (!items.length) {
      el.directoryList.innerHTML = `<div class="empty-state compact"><div class="empty-illustration">🔍</div><h3>搵唔到相關路線</h3><p>試下輸入其他路線號（如 TWL、1A、10、962X、40、A11）或地區名。</p></div>`;
      return;
    }

    const typeLabel = t => (t === "mtr" ? "港鐵" : t === "kmb" ? "九巴" : t === "ctb" ? "城巴" : t === "rmb" ? "紅Van" : "專線小巴");
    const badgeCls = t => (t === "mtr" ? "mtr" : t === "kmb" ? "" : t === "ctb" ? "ctb" : t === "rmb" ? "rmb" : "gmb");

    el.directoryList.innerHTML = items
      .map(
        (it, idx) => `
      <div class="dir-item-card" data-dir-idx="${idx}">
        <span class="bus-badge ${badgeCls(it.type)}" ${it.color ? `style="background:${it.color}"` : ""}>${escapeHtml(it.badge)}</span>
        <div class="dir-item-main">
          <div class="dir-item-title">${escapeHtml(it.title)}</div>
          <div class="dir-item-sub">${escapeHtml(it.sub)}</div>
        </div>
        <span class="mode-label-pill ${it.type === "kmb" ? "bus" : it.type}">${typeLabel(it.type)}</span>
      </div>`
      )
      .join("");

    el.directoryList.querySelectorAll(".dir-item-card").forEach(card => {
      card.addEventListener("click", () => openDirectoryRoute(items[Number(card.dataset.dirIdx)]));
    });

    // Progressively enrich visible Green Minibus cards with real orig ⇄ dest from data.etagmb.gov.hk
    if (window.HKCTBGMB && dirOperator === "gmb") {
      const myToken = ++gmbEnrichToken;
      const gmbCards = items
        .map((it, idx) => ({ it, idx }))
        .filter(x => x.it.type === "gmb" && x.it.title.includes("專線小巴 "))
        .slice(0, 24);
      (async () => {
        const batchSize = 6;
        for (let i = 0; i < gmbCards.length; i += batchSize) {
          if (myToken !== gmbEnrichToken) return;
          const slice = gmbCards.slice(i, i + batchSize);
          await Promise.all(
            slice.map(async ({ it, idx }) => {
              const sum = await window.HKCTBGMB.fetchGmbSummary(it.raw.region, it.raw.route);
              if (!sum || myToken !== gmbEnrichToken) return;
              const card = el.directoryList.querySelector(`[data-dir-idx="${idx}"]`);
              if (card && sum.orig_tc && sum.dest_tc) {
                const tEl = card.querySelector(".dir-item-title");
                const sEl = card.querySelector(".dir-item-sub");
                const regionNames = { HKI: "港島", KLN: "九龍", NT: "新界" };
                if (tEl) tEl.textContent = `${sum.orig_tc} ⇄ ${sum.dest_tc}`;
                if (sEl) sEl.textContent = `${regionNames[it.raw.region]} (${it.raw.region})${sum.description_tc ? ` · ${sum.description_tc}` : ""} · 點擊載入車站及 ETA`;
              }
            })
          );
        }
      })();
    }
  }

  async function openDirectoryRoute(item) {
    el.directoryList.classList.add("hidden");
    el.directoryDetail.classList.remove("hidden");
    el.directoryDetail.innerHTML = `
      <div class="detail-header">
        <button class="back-btn" id="dirBackBtn">← 返回目錄</button>
      </div>
      <div class="progress-banner"><span class="spinner"></span><span>正在從香港政府開放數據載入「${escapeHtml(item.badge)}」全部車站及座標…</span></div>
    `;
    document.getElementById("dirBackBtn")?.addEventListener("click", () => {
      el.directoryDetail.classList.add("hidden");
      el.directoryList.classList.remove("hidden");
    });

    try {
      let stops = [];
      let title = item.title;
      let lineColor = "#f5b700";
      let gmbMeta = null;

      if (item.type === "mtr" && window.HKMTR) {
        stops = window.HKMTR.getLineStations(item.raw.code);
        lineColor = item.raw.color;
        title = `${item.raw.name_tc} · 服務 ${item.raw.hours}（繁忙 ${item.raw.peak} / 非繁忙 ${item.raw.offPeak}）`;
      } else if (item.type === "kmb") {
        const rs = state.routeStopsMap.get(item.raw.key) || [];
        stops = rs.map((x, i) => {
          const s = state.stopsMap.get(x.stopId);
          return s ? { ...s, seq: x.seq || i + 1 } : null;
        }).filter(Boolean);
        lineColor = item.raw.isLwb ? "#f57c00" : "#d90429";
        title = `九巴/龍運 ${item.raw.route} · ${item.raw.orig_tc} → ${item.raw.dest_tc}`;
      } else if (item.type === "rmb") {
        stops = [
          { id: `${item.raw.id}_O`, name_tc: `${item.raw.orig}紅Van上落區`, name_en: item.raw.orig, lat: item.raw.origLat, lng: item.raw.origLng },
          { id: `${item.raw.id}_D`, name_tc: `${item.raw.dest}紅Van上落區`, name_en: item.raw.dest, lat: item.raw.destLat, lng: item.raw.destLng }
        ];
        lineColor = "#dc2626";
        title = `紅色小巴 ${item.raw.orig} ⇄ ${item.raw.dest}（參考車費 ${item.raw.fare} · ${item.raw.note}）`;
      } else if (item.type === "ctb") {
        stops = await window.HKCTBGMB.loadCtbRouteStops(item.raw.route, "outbound");
        lineColor = "#e6a800";
      } else {
        const detail = await window.HKCTBGMB.loadGmbRouteDetail(item.raw.region, item.raw.route);
        if (detail) {
          stops = detail.stops;
          title = `${detail.orig_tc} → ${detail.dest_tc}`;
          gmbMeta = detail;
          lineColor = "#00843d";
        }
      }

      if (!stops.length) {
        el.directoryDetail.innerHTML = `
          <div class="detail-header"><button class="back-btn" id="dirBackBtn">← 返回目錄</button></div>
          <div class="empty-state compact"><div class="empty-illustration">📭</div><h3>未能載入該路線車站資料</h3><p>此路線可能為特別班次或暫停服務。</p></div>
        `;
        document.getElementById("dirBackBtn")?.addEventListener("click", renderDirectoryList);
        return;
      }

      // Draw full real route polyline on the map (and snap road vehicles to real HK streets!)
      state.layers.route.clearLayers();
      const coords = stops.map(s => [s.lat, s.lng]);
      const dirPoly = L.polyline(coords, { color: lineColor, weight: 6, opacity: 0.9, lineJoin: "round", lineCap: "round" }).addTo(state.layers.route);
      if (item.type !== "mtr" && window.HKWalking?.getRoadRoute && stops.length >= 2) {
        const activeLayer = state.layers.route;
        window.HKWalking.getRoadRoute(stops).then(roadCoords => {
          if (roadCoords && roadCoords.length >= 2 && activeLayer.hasLayer(dirPoly)) {
            dirPoly.setLatLngs(roadCoords);
          }
        });
      }
      stops.forEach((s, i) => {
        const roleLabel = i === 0 ? "起點" : i === stops.length - 1 ? "終點" : "途經站";
        L.circleMarker([s.lat, s.lng], {
          radius: i === 0 || i === stops.length - 1 ? 7 : 4.5,
          color: "#fff",
          weight: i === 0 || i === stops.length - 1 ? 2.5 : 1.5,
          fillColor: i === 0 ? "#10b981" : i === stops.length - 1 ? "#ef4444" : lineColor,
          fillOpacity: 1
        })
          .bindPopup(`<strong>${i + 1}. ${escapeHtml(s.name_tc)}（${roleLabel}）</strong><br><small>${escapeHtml(s.name_en || "")}</small>`)
          .addTo(state.layers.route);
      });
      state.map.fitBounds(L.latLngBounds(coords), { padding: [40, 40], maxZoom: 15 });

      el.directoryDetail.innerHTML = `
        <div class="detail-header">
          <button class="back-btn" id="dirBackBtn">← 返回全港目錄</button>
          <span class="bus-badge ${item.type === "ctb" ? "ctb" : "gmb"}">${escapeHtml(item.badge)}</span>
        </div>
        <div class="detail-summary-card">
          <div style="font-weight:800;font-size:14px;">${escapeHtml(title)}</div>
          <div style="font-size:12px;color:#526071;margin-top:4px;">共 ${stops.length} 個真實開放數據車站 · 點擊任何車站查詢實時到站時間 (ETA)</div>
        </div>
        <div style="display:flex;flex-direction:column;gap:6px;" id="dirStopsList">
          ${stops
            .map(
              (s, i) => `
            <div class="dir-stop-row" data-sidx="${i}">
              <div style="min-width:0;">
                <div style="font-size:13px;font-weight:700;">${i + 1}. ${escapeHtml(s.name_tc)}</div>
                <div style="font-size:11px;color:#64748b;">${escapeHtml(s.name_en || "")}</div>
              </div>
              <span class="eta-chips" id="dirEta_${i}"><span class="eta-chip loading" style="font-size:10px;">點擊查 ETA</span></span>
            </div>`
            )
            .join("")}
        </div>
      `;

      document.getElementById("dirBackBtn")?.addEventListener("click", renderDirectoryList);
      el.directoryDetail.querySelectorAll(".dir-stop-row").forEach(row => {
        row.addEventListener("click", async () => {
          const i = Number(row.dataset.sidx);
          const s = stops[i];
          state.map.setView([s.lat, s.lng], 17);
          const etaBox = document.getElementById(`dirEta_${i}`);
          if (!etaBox) return;
          etaBox.innerHTML = `<span class="eta-chip loading">讀取中…</span>`;
          let etas = [];
          if (item.type === "mtr" && window.HKMTR) {
            const sched = await window.HKMTR.fetchMtrSchedule(item.raw.code, s.code);
            etaBox.innerHTML = `<span class="eta-chip">已載入班次</span>`;
            const hostId = `dirMtrDetail_${i}`;
            let host = document.getElementById(hostId);
            if (!host) {
              host = document.createElement("div");
              host.id = hostId;
              host.className = "mtr-sched-box";
              row.insertAdjacentElement("afterend", host);
            }
            host.innerHTML = renderMtrScheduleTableHtml(sched);
            return;
          } else if (item.type === "kmb") {
            etas = await fetchRouteEta(s.id, item.raw.route, item.raw.service_type, true);
          } else if (item.type === "rmb") {
            etaBox.innerHTML = `<span class="eta-chip">${escapeHtml(item.raw.fare)} · 舉手上落</span>`;
            return;
          } else if (item.type === "ctb") {
            etas = await window.HKCTBGMB.fetchCtbEta(s.id, item.raw.route);
          } else if (gmbMeta) {
            etas = await window.HKCTBGMB.fetchGmbEta(gmbMeta.routeId, gmbMeta.routeSeq, s.seq);
          }
          etaBox.innerHTML = renderEtaChipsHtml(etas);
        });
      });
    } catch (err) {
      el.directoryDetail.innerHTML = `
        <div class="detail-header"><button class="back-btn" id="dirBackBtn">← 返回目錄</button></div>
        <div class="empty-state compact"><h3>載入失敗</h3><p>${escapeHtml(err.message)}</p></div>
      `;
      document.getElementById("dirBackBtn")?.addEventListener("click", renderDirectoryList);
    }
  }

  // =========================================================
  // Geolocation
  // =========================================================
  function locateUser(callback) {
    if (!navigator.geolocation) {
      showToast("你的瀏覽器不支援 GPS 定位功能。");
      return;
    }
    showToast("正在獲取目前位置…", 1800);
    navigator.geolocation.getCurrentPosition(
      pos => {
        const { latitude: lat, longitude: lng } = pos.coords;
        callback(lat, lng);
      },
      () => {
        showToast("未能獲取位置，請確認已開啟定位權限或直接喺地圖點選。", 3500);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }

  // =========================================================
  // Event Binding & Boot
  // =========================================================
  function bindEvents() {
    // Tabs
    const switchMode = (mode) => {
      state.mode = mode;
      stopMapPick();
      el.tabRoute.classList.toggle("active", mode === "route");
      el.tabDirectory.classList.toggle("active", mode === "directory");
      el.tabNearby.classList.toggle("active", mode === "nearby");
      el.routePanel.classList.toggle("hidden", mode !== "route");
      el.directoryPanel.classList.toggle("hidden", mode !== "directory");
      el.nearbyPanel.classList.toggle("hidden", mode !== "nearby");
      if (mode === "route") {
        state.layers.nearby.clearLayers();
      } else if (mode === "directory") {
        state.layers.nearby.clearLayers();
        renderDirectoryList();
      }
    };
    el.tabRoute.addEventListener("click", () => switchMode("route"));
    el.tabDirectory.addEventListener("click", () => switchMode("directory"));
    el.tabNearby.addEventListener("click", () => switchMode("nearby"));

    // Directory search & filters
    el.dirSearchInput?.addEventListener("input", debounce(() => renderDirectoryList(), 180));
    el.directoryPanel?.querySelectorAll("[data-dir]").forEach(btn => {
      btn.addEventListener("click", () => {
        el.directoryPanel.querySelectorAll("[data-dir]").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        dirOperator = btn.dataset.dir;
        document.getElementById("gmbRegionPills")?.classList.toggle("hidden", dirOperator !== "gmb");
        renderDirectoryList();
      });
    });

    document.querySelectorAll("[data-gmb-region]").forEach(btn => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("[data-gmb-region]").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        dirGmbRegion = btn.dataset.gmbRegion;
        renderDirectoryList();
      });
    });

    // AI Settings Modal
    el.openAiSettingsBtn?.addEventListener("click", () => {
      el.geminiKeyInput.value = window.HKAIAdvisor?.getApiKey() || "";
      el.geminiModelSelect.value = window.HKAIAdvisor?.getModel() || "gemini-3.8-flash";
      el.aiModalStatus.classList.add("hidden");
      el.aiSettingsModal.classList.remove("hidden");
    });
    el.closeAiModalBtn?.addEventListener("click", () => el.aiSettingsModal.classList.add("hidden"));
    el.aiSettingsModal?.addEventListener("click", (e) => {
      if (e.target === el.aiSettingsModal) el.aiSettingsModal.classList.add("hidden");
    });
    el.saveAiKeyBtn?.addEventListener("click", () => {
      window.HKAIAdvisor?.setApiKey(el.geminiKeyInput.value);
      window.HKAIAdvisor?.setModel(el.geminiModelSelect.value);
      window.HKAIAdvisor?.resetHistory();
      syncAiBadge();
      el.aiSettingsModal.classList.add("hidden");
      showToast(window.HKAIAdvisor?.isConfigured() ? "已儲存 Gemini AI 設定，而家可以自由對話！" : "已切換回本地智能助手");
    });
    el.clearAiKeyBtn?.addEventListener("click", () => {
      el.geminiKeyInput.value = "";
      window.HKAIAdvisor?.setApiKey("");
      window.HKAIAdvisor?.resetHistory();
      syncAiBadge();
      el.aiModalStatus.textContent = "已清除 API Key，已切回本地助手。";
      el.aiModalStatus.className = "modal-status";
    });
    el.testAiKeyBtn?.addEventListener("click", async () => {
      el.aiModalStatus.className = "modal-status";
      el.aiModalStatus.textContent = "正在測試 Gemini API 連線…";
      try {
        const res = await window.HKAIAdvisor.testConnection(el.geminiKeyInput.value, el.geminiModelSelect.value);
        el.aiModalStatus.textContent = `✅ 連線成功！模型：${res.model}`;
      } catch (err) {
        el.aiModalStatus.className = "modal-status error";
        el.aiModalStatus.textContent = `❌ 連線失敗：${err.message}`;
      }
    });

    // Quick Place Chips
    el.quickChips.innerHTML = QUICK_PLACES.slice(0, 8)
      .map((p, i) => `<button class="place-chip" data-qp="${i}">${escapeHtml(p.name)}</button>`)
      .join("");
    el.quickChips.querySelectorAll(".place-chip").forEach(btn => {
      btn.addEventListener("click", () => {
        const place = QUICK_PLACES[Number(btn.dataset.qp)];
        setEndpoint("dest", place);
        if (state.origin) {
          runRouteSearch();
        } else {
          showToast(`已設目的地為「${place.name}」，請再輸入或定位起點！`);
        }
      });
    });

    // Sample Route Buttons
    el.resultsContainer.querySelectorAll("[data-sample]").forEach(btn => {
      btn.addEventListener("click", () => {
        const sample = SAMPLES[btn.dataset.sample];
        if (!sample) return;
        setEndpoint("origin", sample.from);
        setEndpoint("dest", sample.to);
        runRouteSearch();
      });
    });

    // Autocomplete Inputs
    const setupAutocomplete = (input, dropdown, target) => {
      const doSearch = debounce(async () => {
        const val = input.value.trim();
        if (val.length < 1) {
          dropdown.classList.add("hidden");
          return;
        }
        const hits = await searchPlaces(val);
        renderSuggestions(dropdown, hits, target);
      }, 240);

      input.addEventListener("input", () => {
        if (target === "dest") el.clearDestBtn.classList.toggle("hidden", !input.value);
        doSearch();
      });

      input.addEventListener("focus", () => {
        if (input.value.trim().length >= 1) doSearch();
      });

      input.addEventListener("blur", () => {
        setTimeout(() => dropdown.classList.add("hidden"), 280);
      });

      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          dropdown.classList.add("hidden");
          input.blur();
          runRouteSearch();
        }
      });
    };

    setupAutocomplete(el.originInput, el.originSuggestions, "origin");
    setupAutocomplete(el.destInput, el.destSuggestions, "dest");

    // Buttons
    el.locateOriginBtn.addEventListener("click", () => {
      locateUser((lat, lng) => {
        setEndpoint("origin", { name: "我的位置", en: "My Location", lat, lng });
        reverseLabelLookup("origin", lat, lng);
        if (state.dest) runRouteSearch();
      });
    });

    const wireVoiceButton = (btn, target) => {
      if (!btn) return;
      btn.addEventListener("click", () => {
        if (!window.HKPlaces) return;
        window.HKPlaces.startVoiceInput({
          onStart: () => {
            btn.classList.add("listening");
            showToast(target === "origin" ? "🎤 請講出起點（例如：美孚、旺角）" : "🎤 請講出目的地（例如：尖沙咀、沙田）", 3500);
          },
          onEnd: () => {
            btn.classList.remove("listening");
          },
          onError: (msg) => {
            btn.classList.remove("listening");
            showToast(msg, 3500);
          },
          onResult: async (cleaned, raw) => {
            showToast(`🎙️ 聽到：「${raw}」→ 定位「${cleaned}」`, 2600);
            const coreHits = window.HKPlaces.matchCoreHubs(cleaned);
            const best = coreHits[0] || (await searchPlaces(cleaned))[0];
            if (best) {
              setEndpoint(target, best);
              if (state.origin && state.dest) runRouteSearch();
            } else {
              if (target === "origin") el.originInput.value = cleaned;
              else el.destInput.value = cleaned;
              showToast(`搵唔到「${cleaned}」，請試講其他地段名`);
            }
          }
        });
      });
    };
    wireVoiceButton(el.voiceOriginBtn, "origin");
    wireVoiceButton(el.voiceDestBtn, "dest");

    el.clearDestBtn.addEventListener("click", () => {
      setEndpoint("dest", null);
      el.destInput.focus();
    });

    el.swapBtn.addEventListener("click", () => {
      const tmp = state.origin;
      setEndpoint("origin", state.dest, true);
      setEndpoint("dest", tmp, true);
      if (state.origin && state.dest) runRouteSearch();
    });

    el.pickOriginMapBtn.addEventListener("click", () => startMapPick("origin"));
    el.pickDestMapBtn.addEventListener("click", () => startMapPick("dest"));
    el.cancelMapPickBtn.addEventListener("click", stopMapPick);
    el.findRoutesBtn.addEventListener("click", runRouteSearch);

    // Filter Pills
    el.filterBar.querySelectorAll(".filter-pill").forEach(pill => {
      pill.addEventListener("click", () => {
        el.filterBar.querySelectorAll(".filter-pill").forEach(p => p.classList.remove("active"));
        pill.classList.add("active");
        state.sortMode = pill.dataset.sort;
        renderResultsList();
        const sorted = getSortedResults();
        if (sorted.length) drawJourneyOnMap(sorted[0]);
      });
    });

    // Smart Preference Toggles
    el.wheelchairToggle.addEventListener("click", () => {
      state.prefs.wheelchair = !state.prefs.wheelchair;
      syncPrefUi();
      if (state.results.length) {
        renderResultsList();
        const sorted = getSortedResults();
        if (sorted.length) drawJourneyOnMap(sorted[0]);
      }
      showToast(state.prefs.wheelchair ? "已開啟「輪椅友善」模式：優先港鐵及低地台巴士" : "已關閉「輪椅友善」篩選");
    });

    el.minWalkToggle.addEventListener("click", () => {
      state.prefs.minWalk = !state.prefs.minWalk;
      syncPrefUi();
      if (state.results.length) {
        renderResultsList();
        const sorted = getSortedResults();
        if (sorted.length) drawJourneyOnMap(sorted[0]);
      }
    });

    el.avoidUphillToggle?.addEventListener("click", () => {
      state.prefs.avoidUphill = !state.prefs.avoidUphill;
      syncPrefUi();
      if (state.results.length) {
        renderResultsList();
        const sorted = getSortedResults();
        if (sorted.length) drawJourneyOnMap(sorted[0]);
      }
      showToast(state.prefs.avoidUphill ? "已開啟「減少上斜」模式：優先平路及較少爬升嘅車站" : "已關閉「減少上斜」排序");
    });

    el.arriveByInput.addEventListener("change", () => {
      state.prefs.arriveBy = el.arriveByInput.value;
      el.clearTimeBtn.classList.toggle("hidden", !state.prefs.arriveBy);
      if (state.results.length) renderResultsList();
    });

    el.clearTimeBtn.addEventListener("click", () => {
      state.prefs.arriveBy = "";
      el.arriveByInput.value = "";
      el.clearTimeBtn.classList.add("hidden");
      if (state.results.length) renderResultsList();
    });

    // Smart Q&A Advisor Events (safely guarded if removed)
    el.askBtn?.addEventListener("click", () => submitSmartQuestion(el.askInput?.value || ""));
    el.askInput?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        submitSmartQuestion(el.askInput?.value || "");
      }
    });
    document.querySelectorAll(".ask-chip").forEach(chip => {
      chip.addEventListener("click", () => {
        const q = chip.dataset.ask;
        if (el.askInput) el.askInput.value = q;
        submitSmartQuestion(q);
      });
    });

    // Nearby Locate
    el.nearbyLocateBtn.addEventListener("click", () => {
      locateUser((lat, lng) => exploreNearby(lat, lng, "我的目前位置"));
    });

    // Floating Map Controls
    el.fabLocate.addEventListener("click", () => {
      locateUser((lat, lng) => {
        state.map.setView([lat, lng], 16);
        if (state.mode === "nearby") {
          exploreNearby(lat, lng, "我的目前位置");
        } else {
          setEndpoint("origin", { name: "我的位置", en: "My Location", lat, lng });
          reverseLabelLookup("origin", lat, lng);
        }
      });
    });

    el.fabFit.addEventListener("click", fitCurrentView);
  }

  // =========================================================
  // 4 Saved Preset Origin / Destination Slots (localStorage)
  // =========================================================
  const PRESETS_KEY = "hk_transit_saved_places_v1";
  const DEFAULT_PRESETS = [
    { id: "p1", label: "🏠 屋企", name: "旺角朗豪坊", en: "Langham Place, Mong Kok", lat: 22.3183, lng: 114.1687 },
    { id: "p2", label: "🏢 公司", name: "中環碼頭", en: "Central Ferry Piers", lat: 22.2869, lng: 114.1604 },
    { id: "p3", label: "🏫 學校", name: "沙田新城市廣場", en: "New Town Plaza, Sha Tin", lat: 22.3818, lng: 114.1881 },
    { id: "p4", label: "⭐ 常用", name: "尖沙咀天星碼頭", en: "Tsim Sha Tsui Star Ferry", lat: 22.2939, lng: 114.1687 }
  ];

  let presets = loadPresets();
  let editingPresetIdx = -1;
  let pendingPresetPlace = null;

  function loadPresets() {
    try {
      const raw = localStorage.getItem(PRESETS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length === 4) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_PRESETS.map(p => ({ ...p }));
  }

  function savePresets() {
    try {
      localStorage.setItem(PRESETS_KEY, JSON.stringify(presets));
    } catch {
      // ignore storage errors
    }
  }

  function renderPresets() {
    if (!el.presetsGrid) return;
    el.presetsGrid.innerHTML = presets
      .map(
        (p, i) => `
      <div class="preset-card" data-preset-idx="${i}">
        <div class="preset-top">
          <span class="preset-name">${escapeHtml(p.label)}</span>
          <button class="preset-edit-btn" type="button" data-preset-edit="${i}" title="編輯常設地點">✎</button>
        </div>
        <div class="preset-place-text">${escapeHtml(p.name || "未設定")}</div>
        <div class="preset-actions">
          <button class="preset-set-btn origin" type="button" data-preset-origin="${i}">設為起點</button>
          <button class="preset-set-btn dest" type="button" data-preset-dest="${i}">設為終點</button>
        </div>
      </div>`
      )
      .join("");

    el.presetsGrid.querySelectorAll("[data-preset-origin]").forEach(btn => {
      btn.addEventListener("click", () => {
        const p = presets[Number(btn.dataset.presetOrigin)];
        if (!p) return;
        setEndpoint("origin", { name: p.name, en: p.en || "", lat: p.lat, lng: p.lng });
        showToast(`起點已設為「${p.label} · ${p.name}」`);
        if (state.dest) runRouteSearch();
      });
    });

    el.presetsGrid.querySelectorAll("[data-preset-dest]").forEach(btn => {
      btn.addEventListener("click", () => {
        const p = presets[Number(btn.dataset.presetDest)];
        if (!p) return;
        setEndpoint("dest", { name: p.name, en: p.en || "", lat: p.lat, lng: p.lng });
        showToast(`目的地已設為「${p.label} · ${p.name}」`);
        if (state.origin) runRouteSearch();
      });
    });

    el.presetsGrid.querySelectorAll("[data-preset-edit]").forEach(btn => {
      btn.addEventListener("click", () => openPresetModal(Number(btn.dataset.presetEdit)));
    });
  }

  function openPresetModal(idx) {
    editingPresetIdx = idx;
    const p = presets[idx];
    if (!p) return;
    pendingPresetPlace = { name: p.name, en: p.en || "", lat: p.lat, lng: p.lng };
    el.presetModalTitle.textContent = `📌 編輯常設地點 #${idx + 1}`;
    el.presetLabelInput.value = p.label;
    el.presetPlaceSearchInput.value = p.name;
    el.presetPlaceSuggestions.classList.add("hidden");
    el.presetSelectedInfo.className = "modal-status";
    el.presetSelectedInfo.textContent = `目前地點：${p.name} (${p.lat.toFixed(4)}, ${p.lng.toFixed(4)})`;
    el.presetModal.classList.remove("hidden");
  }

  function bindPresetEvents() {
    el.closePresetModalBtn?.addEventListener("click", () => el.presetModal.classList.add("hidden"));

    // Guard against iPhone/iPad ghost-click closing the modal when tapping inside or on dropdown items
    let presetBackdropDown = false;
    const presetCard = el.presetModal?.querySelector(".modal-card");
    presetCard?.addEventListener("click", (e) => e.stopPropagation());
    el.presetModal?.addEventListener("pointerdown", (e) => {
      presetBackdropDown = e.target === el.presetModal;
    });
    el.presetModal?.addEventListener("click", (e) => {
      if (presetBackdropDown && e.target === el.presetModal) {
        el.presetModal.classList.add("hidden");
      }
      presetBackdropDown = false;
    });

    el.presetUseOriginBtn?.addEventListener("click", () => {
      if (!state.origin) {
        showToast("目前未設定起點！");
        return;
      }
      pendingPresetPlace = { ...state.origin };
      el.presetPlaceSearchInput.value = state.origin.name;
      el.presetSelectedInfo.className = "modal-status";
      el.presetSelectedInfo.textContent = `已套用目前起點：${state.origin.name}`;
    });

    el.presetUseDestBtn?.addEventListener("click", () => {
      if (!state.dest) {
        showToast("目前未設定終點！");
        return;
      }
      pendingPresetPlace = { ...state.dest };
      el.presetPlaceSearchInput.value = state.dest.name;
      el.presetSelectedInfo.className = "modal-status";
      el.presetSelectedInfo.textContent = `已套用目前終點：${state.dest.name}`;
    });

    el.presetUseGpsBtn?.addEventListener("click", () => {
      locateUser((lat, lng) => {
        pendingPresetPlace = { name: "我的 GPS 位置", en: "", lat, lng };
        el.presetPlaceSearchInput.value = pendingPresetPlace.name;
        el.presetSelectedInfo.className = "modal-status";
        el.presetSelectedInfo.textContent = `已套用 GPS 座標：${lat.toFixed(4)}, ${lng.toFixed(4)}`;
      });
    });

    el.presetPickMapBtn?.addEventListener("click", () => {
      el.presetModal.classList.add("hidden");
      startMapPick("preset");
      showToast("請直接點擊地圖上任何位置作為呢個常設地點！", 3000);
    });

    const doPresetSearch = debounce(async () => {
      const q = el.presetPlaceSearchInput.value.trim();
      if (!q) {
        el.presetPlaceSuggestions.classList.add("hidden");
        return;
      }
      const hits = await searchPlaces(q);
      if (!hits.length) {
        el.presetPlaceSuggestions.innerHTML = `<div class="suggestion-item"><div class="suggestion-main"><div class="suggestion-title" style="color:#64748b">找不到相關地點</div></div></div>`;
        el.presetPlaceSuggestions.classList.remove("hidden");
        return;
      }
      el.presetPlaceSuggestions.innerHTML = hits
        .map(
          (item, i) => `
        <button type="button" class="suggestion-item" data-psidx="${i}">
          <span class="suggestion-icon">📍</span>
          <div class="suggestion-main">
            <div class="suggestion-title">${escapeHtml(item.name)}</div>
            <div class="suggestion-sub">${escapeHtml(item.sub || item.en || "")}</div>
          </div>
          <span class="suggestion-badge ${item.source === "核心地段" ? "core" : ""}">${escapeHtml(item.source)}</span>
        </button>`
        )
        .join("");
      el.presetPlaceSuggestions.classList.remove("hidden");
      el.presetPlaceSuggestions.querySelectorAll(".suggestion-item").forEach(node => {
        // Use click only (no pointerdown hide!) so iPhone/iPad never ghost-click through to the backdrop
        node.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          const item = hits[Number(node.dataset.psidx)];
          if (!item) return;
          pendingPresetPlace = { name: item.name, en: item.en || "", lat: item.lat, lng: item.lng };
          el.presetPlaceSearchInput.value = item.name;
          el.presetPlaceSearchInput.blur();
          el.presetPlaceSuggestions.classList.add("hidden");
          el.presetSelectedInfo.className = "modal-status";
          el.presetSelectedInfo.textContent = `✅ 已選擇：${item.name}（請按「儲存地點」）`;
        });
      });
    }, 240);

    el.presetPlaceSearchInput?.addEventListener("input", doPresetSearch);
    // Intentionally keep inline dropdown open on blur so touch users can scroll & tap comfortably

    el.presetResetBtn?.addEventListener("click", () => {
      if (editingPresetIdx < 0) return;
      const def = DEFAULT_PRESETS[editingPresetIdx];
      presets[editingPresetIdx] = { ...def };
      savePresets();
      renderPresets();
      el.presetModal.classList.add("hidden");
      showToast(`已重設「${def.label}」為預設地點`);
    });

    el.presetSaveBtn?.addEventListener("click", async () => {
      if (editingPresetIdx < 0) return;
      const typed = el.presetPlaceSearchInput.value.trim();
      // Auto-resolve if user typed a new address and pressed Save directly
      if (typed && (!pendingPresetPlace || pendingPresetPlace.name !== typed)) {
        const hits = await searchPlaces(typed);
        if (hits.length) {
          pendingPresetPlace = { name: hits[0].name, en: hits[0].en || "", lat: hits[0].lat, lng: hits[0].lng };
        }
      }
      if (!pendingPresetPlace) {
        showToast("請先搜尋或在地圖點選地點！");
        return;
      }
      const label = el.presetLabelInput.value.trim() || DEFAULT_PRESETS[editingPresetIdx].label;
      presets[editingPresetIdx] = {
        ...presets[editingPresetIdx],
        label,
        name: pendingPresetPlace.name,
        en: pendingPresetPlace.en || "",
        lat: pendingPresetPlace.lat,
        lng: pendingPresetPlace.lng
      };
      savePresets();
      renderPresets();
      el.presetModal.classList.add("hidden");
      showToast(`已儲存「${label} · ${pendingPresetPlace.name}」`);
    });
  }

  function updateDirStats() {
    if (!el.dirStats) return;
    const summary = window.HKCTBGMB?.getSummary?.() || { ctbCount: 0, gmbCount: 0, gmbByRegion: { HKI: 0, KLN: 0, NT: 0 } };
    const rmbCnt = window.HKRMB ? window.HKRMB.ROUTES.length : 0;
    const kmbCnt = new Set(Array.from(state.routesMap.values()).map(r => r.route)).size;
    el.dirStats.textContent = `港鐵 10 條 · 九巴 ${kmbCnt || "載入中"} 條 · 城巴 ${summary.ctbCount} 條 · 專線小巴 ${summary.gmbCount} 條（HKI ${summary.gmbByRegion.HKI}/KLN ${summary.gmbByRegion.KLN}/NT ${summary.gmbByRegion.NT}）· 紅色小巴 ${rmbCnt} 條`;
  }

  // Boot Application
  initMap();
  bindEvents();
  renderPresets();
  bindPresetEvents();
  syncAiBadge();
  loadOpenData();
  if (window.HKCTBGMB) {
    window.HKCTBGMB.init().then(() => updateDirStats());
  }
})();
