// Full Hong Kong Citybus (CTB) & Green Minibus (GMB) Open Data Module
// Sources:
// - Citybus: https://rt.data.gov.hk/v2/transport/citybus/
// - GMB:     https://data.etagmb.gov.hk/
(() => {
  "use strict";

  const CTB_API = "https://rt.data.gov.hk/v2/transport/citybus";
  const GMB_API = "https://data.etagmb.gov.hk";
  const CACHE_DB = "hk_ctb_gmb_cache_v1";
  const CACHE_STORE = "data";
  const TTL = 24 * 60 * 60 * 1000;

  const state = {
    ready: false,
    ctbRoutes: [],              // [{ route, orig_tc, orig_en, dest_tc, dest_en }]
    gmbRoutes: { HKI: [], KLN: [], NT: [] }, // array of route code strings per region
    ctbStopCache: new Map(),    // stopId -> { id, name_tc, name_en, lat, lng }
    gmbStopCache: new Map(),    // stopId -> { id, name_tc, name_en, lat, lng }
    gmbMetaCache: new Map(),    // `${region}|${route}` -> route detail array
    gmbSummaryCache: new Map()  // `${region}|${route}` -> { orig_tc, dest_tc, description_tc, route_id }
  };

  function openDB() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(CACHE_DB, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(CACHE_STORE)) {
          req.result.createObjectStore(CACHE_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function idbGet(key) {
    try {
      const db = await openDB();
      return await new Promise(resolve => {
        const req = db.transaction(CACHE_STORE, "readonly").objectStore(CACHE_STORE).get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      });
    } catch {
      return null;
    }
  }

  async function idbSet(key, val) {
    try {
      const db = await openDB();
      await new Promise(resolve => {
        const tx = db.transaction(CACHE_STORE, "readwrite");
        tx.objectStore(CACHE_STORE).put(val, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {
      // ignore quota errors
    }
  }

  async function init() {
    try {
      const cached = await idbGet("directory");
      if (cached && Date.now() - cached.savedAt < TTL && cached.ctbRoutes?.length) {
        state.ctbRoutes = cached.ctbRoutes;
        state.gmbRoutes = cached.gmbRoutes || state.gmbRoutes;
        state.ready = true;
        return getSummary();
      }

      const [ctbRes, hkiRes, klnRes, ntRes] = await Promise.allSettled([
        fetch(`${CTB_API}/route/ctb`).then(r => (r.ok ? r.json() : null)),
        fetch(`${GMB_API}/route/HKI`).then(r => (r.ok ? r.json() : null)),
        fetch(`${GMB_API}/route/KLN`).then(r => (r.ok ? r.json() : null)),
        fetch(`${GMB_API}/route/NT`).then(r => (r.ok ? r.json() : null))
      ]);

      if (ctbRes.status === "fulfilled" && Array.isArray(ctbRes.value?.data)) {
        state.ctbRoutes = ctbRes.value.data.map(r => ({
          co: "CTB",
          route: r.route,
          orig_tc: r.orig_tc || "",
          orig_en: r.orig_en || "",
          dest_tc: r.dest_tc || "",
          dest_en: r.dest_en || ""
        }));
      }
      if (hkiRes.status === "fulfilled" && hkiRes.value?.data?.routes) {
        state.gmbRoutes.HKI = hkiRes.value.data.routes;
      }
      if (klnRes.status === "fulfilled" && klnRes.value?.data?.routes) {
        state.gmbRoutes.KLN = klnRes.value.data.routes;
      }
      if (ntRes.status === "fulfilled" && ntRes.value?.data?.routes) {
        state.gmbRoutes.NT = ntRes.value.data.routes;
      }

      idbSet("directory", {
        savedAt: Date.now(),
        ctbRoutes: state.ctbRoutes,
        gmbRoutes: state.gmbRoutes
      });

      state.ready = true;
    } catch (err) {
      console.warn("CTB/GMB init error:", err);
    }
    return getSummary();
  }

  function getSummary() {
    const gmbTotal =
      (state.gmbRoutes.HKI?.length || 0) +
      (state.gmbRoutes.KLN?.length || 0) +
      (state.gmbRoutes.NT?.length || 0);
    return {
      ctbCount: state.ctbRoutes.length,
      gmbCount: gmbTotal,
      gmbByRegion: {
        HKI: state.gmbRoutes.HKI.length,
        KLN: state.gmbRoutes.KLN.length,
        NT: state.gmbRoutes.NT.length
      }
    };
  }

  // Search ALL Citybus & GMB routes by route code, region, or destination text
  function searchDirectory(query, operatorFilter = "all", gmbRegion = "ALL") {
    const q = (query || "").trim().toLowerCase();
    const results = [];

    if (operatorFilter === "all" || operatorFilter === "ctb") {
      for (const r of state.ctbRoutes) {
        if (
          !q ||
          r.route.toLowerCase().includes(q) ||
          r.orig_tc.toLowerCase().includes(q) ||
          r.dest_tc.toLowerCase().includes(q) ||
          r.orig_en.toLowerCase().includes(q) ||
          r.dest_en.toLowerCase().includes(q)
        ) {
          results.push({
            type: "ctb",
            badge: r.route,
            title: `${r.orig_tc} ⇄ ${r.dest_tc}`,
            sub: `${r.orig_en} - ${r.dest_en}`,
            raw: r
          });
          if (results.length >= 45 && operatorFilter === "ctb") break;
        }
      }
    }

    if (operatorFilter === "all" || operatorFilter === "gmb") {
      const regionNames = { HKI: "港島", KLN: "九龍", NT: "新界" };
      const regions = gmbRegion && gmbRegion !== "ALL" ? [gmbRegion] : ["HKI", "KLN", "NT"];
      const cap = operatorFilter === "gmb" ? 180 : 60;
      for (const region of regions) {
        for (const code of state.gmbRoutes[region] || []) {
          const sum = state.gmbSummaryCache.get(`${region}|${code}`);
          const matchText =
            !q ||
            code.toLowerCase().includes(q) ||
            region.toLowerCase().includes(q) ||
            regionNames[region].includes(q) ||
            (sum?.orig_tc || "").toLowerCase().includes(q) ||
            (sum?.dest_tc || "").toLowerCase().includes(q) ||
            (sum?.description_tc || "").toLowerCase().includes(q);
          if (matchText) {
            results.push({
              type: "gmb",
              region,
              badge: code,
              title: sum && sum.orig_tc && sum.dest_tc
                ? `${sum.orig_tc} ⇄ ${sum.dest_tc}`
                : `${regionNames[region]}專線小巴 ${code}`,
              sub: sum
                ? `${regionNames[region]} (${region})${sum.description_tc ? ` · ${sum.description_tc}` : ""} · 點擊載入車站及 ETA`
                : `區域：${regionNames[region]} (${region}) · 點擊載入實時路線及車站`,
              raw: { region, route: code }
            });
            if (results.length >= cap && operatorFilter === "gmb") break;
          }
          if (results.length >= 120 && operatorFilter === "all") break;
        }
      }
    }

    return results.slice(0, operatorFilter === "gmb" ? 180 : 120);
  }

  // Lazy-fetch real GMB origin/destination metadata for a single route (cached!)
  async function fetchGmbSummary(region, routeCode) {
    const key = `${region}|${routeCode}`;
    if (state.gmbSummaryCache.has(key)) return state.gmbSummaryCache.get(key);
    try {
      let meta = state.gmbMetaCache.get(key);
      if (!meta) {
        const res = await fetch(`${GMB_API}/route/${encodeURIComponent(region)}/${encodeURIComponent(routeCode)}`);
        if (!res.ok) return null;
        const json = await res.json();
        meta = json?.data || [];
        state.gmbMetaCache.set(key, meta);
      }
      const first = meta[0];
      const dir = first?.directions?.[0];
      if (!dir) return null;
      const sum = {
        route_id: first.route_id,
        orig_tc: dir.orig_tc || "",
        dest_tc: dir.dest_tc || "",
        orig_en: dir.orig_en || "",
        dest_en: dir.dest_en || "",
        description_tc: first.description_tc || ""
      };
      state.gmbSummaryCache.set(key, sum);
      return sum;
    } catch {
      return null;
    }
  }

  // Fetch Citybus stop detail with cache
  async function fetchCtbStop(stopId) {
    if (state.ctbStopCache.has(stopId)) return state.ctbStopCache.get(stopId);
    try {
      const res = await fetch(`${CTB_API}/stop/${encodeURIComponent(stopId)}`);
      if (!res.ok) return null;
      const json = await res.json();
      const d = json?.data;
      if (!d) return null;
      const obj = {
        id: stopId,
        name_tc: d.name_tc || stopId,
        name_en: d.name_en || "",
        lat: parseFloat(d.lat),
        lng: parseFloat(d.long)
      };
      if (Number.isNaN(obj.lat) || Number.isNaN(obj.lng)) return null;
      state.ctbStopCache.set(stopId, obj);
      return obj;
    } catch {
      return null;
    }
  }

  // Load FULL real stop sequence for ANY Citybus route
  async function loadCtbRouteStops(route, direction = "outbound") {
    const res = await fetch(`${CTB_API}/route-stop/ctb/${encodeURIComponent(route)}/${direction}`);
    if (!res.ok) return [];
    const json = await res.json();
    const list = json?.data || [];
    if (!list.length) return [];

    // Fetch stop details in controlled parallel batches (max 8 concurrent)
    const stops = new Array(list.length);
    const batchSize = 8;
    for (let i = 0; i < list.length; i += batchSize) {
      const slice = list.slice(i, i + batchSize);
      const fetched = await Promise.all(slice.map(item => fetchCtbStop(item.stop)));
      fetched.forEach((s, j) => {
        if (s) stops[i + j] = { ...s, seq: Number(slice[j].seq) };
      });
    }
    return stops.filter(Boolean);
  }

  async function fetchCtbEta(stopId, route) {
    try {
      const res = await fetch(`${CTB_API}/eta/ctb/${encodeURIComponent(stopId)}/${encodeURIComponent(route)}`);
      if (!res.ok) return [];
      const json = await res.json();
      const now = Date.now();
      return (json?.data || [])
        .filter(d => d.eta)
        .map(d => ({
          min: Math.max(0, Math.round((new Date(d.eta).getTime() - now) / 60000)),
          dest_tc: d.dest_tc || "",
          rmk_tc: d.rmk_tc || ""
        }))
        .filter(d => d.min <= 90)
        .slice(0, 3);
    } catch {
      return [];
    }
  }

  // Load FULL real route metadata & stop coordinates for ANY Green Minibus (GMB) route (all directions!)
  async function loadGmbRouteDetail(region, routeCode, preferredSeq = null) {
    const key = `${region}|${routeCode}`;
    let meta = state.gmbMetaCache.get(key);
    if (!meta) {
      const res = await fetch(`${GMB_API}/route/${encodeURIComponent(region)}/${encodeURIComponent(routeCode)}`);
      if (!res.ok) return null;
      const json = await res.json();
      meta = json?.data || [];
      state.gmbMetaCache.set(key, meta);
    }
    if (!meta.length) return null;

    const first = meta[0];
    const dir = (preferredSeq != null && first.directions?.find(d => d.route_seq === preferredSeq)) || first.directions?.[0];
    if (!dir) return null;

    const rsRes = await fetch(`${GMB_API}/route-stop/${first.route_id}/${dir.route_seq}`);
    if (!rsRes.ok) return null;
    const rsJson = await rsRes.json();
    const rsList = rsJson?.data?.route_stops || [];

    const stops = new Array(rsList.length);
    const batchSize = 10;
    for (let i = 0; i < rsList.length; i += batchSize) {
      const slice = rsList.slice(i, i + batchSize);
      const fetched = await Promise.all(
        slice.map(async item => {
          const cached = state.gmbStopCache.get(item.stop_id);
          if (cached) return { ...cached, seq: item.stop_seq, name_tc: item.name_tc || cached.name_tc, name_en: item.name_en || cached.name_en };
          try {
            const sr = await fetch(`${GMB_API}/stop/${item.stop_id}`);
            if (!sr.ok) return null;
            const sj = await sr.json();
            const w = sj?.data?.coordinates?.wgs84;
            if (!w) return null;
            const obj = {
              id: item.stop_id,
              seq: item.stop_seq,
              name_tc: item.name_tc || `站 ${item.stop_seq}`,
              name_en: item.name_en || "",
              lat: Number(w.latitude),
              lng: Number(w.longitude)
            };
            state.gmbStopCache.set(item.stop_id, obj);
            return obj;
          } catch {
            return null;
          }
        })
      );
      fetched.forEach((s, j) => {
        if (s) stops[i + j] = s;
      });
    }

    return {
      routeId: first.route_id,
      routeSeq: dir.route_seq,
      route: routeCode,
      region,
      orig_tc: dir.orig_tc || "",
      dest_tc: dir.dest_tc || "",
      orig_en: dir.orig_en || "",
      dest_en: dir.dest_en || "",
      description_tc: first.description_tc || "",
      directions: first.directions || [],
      stops: stops.filter(Boolean)
    };
  }

  // Load ALL directions for a GMB route (cached)
  const gmbAllDirsCache = new Map();
  async function loadGmbAllDirections(region, routeCode) {
    const key = `${region}|${routeCode}`;
    if (gmbAllDirsCache.has(key)) return gmbAllDirsCache.get(key);
    try {
      const first = await loadGmbRouteDetail(region, routeCode);
      if (!first) return [];
      const results = [first];
      const extraDirs = (first.directions || []).slice(1, 2);
      for (const d of extraDirs) {
        const other = await loadGmbRouteDetail(region, routeCode, d.route_seq);
        if (other && other.stops?.length) results.push(other);
      }
      gmbAllDirsCache.set(key, results);
      return results;
    } catch {
      return [];
    }
  }

  function haversineMetersLocal(lat1, lon1, lat2, lon2) {
    const R = 6371000;
    const toRad = d => (d * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  // Real stop-level Green Minibus route matching (considers ALL intermediate stops & directions!)
  // Uses realistic 550m max walk so distant stops (like 313 Block K vs Lai King Building) are not falsely matched!
  async function matchGmbRoutesByStops(origin, dest, candidateRoutes, maxWalkM = 550) {
    if (!origin || !dest || !candidateRoutes?.length) return [];

    // Filter candidate routes close to the origin/dest corridor (within 4km)
    const nearbyCandidates = candidateRoutes.filter(g => {
      const minLat = Math.min(g.origLat, g.destLat) - 0.035;
      const maxLat = Math.max(g.origLat, g.destLat) + 0.035;
      const minLng = Math.min(g.origLng, g.destLng) - 0.035;
      const maxLng = Math.max(g.origLng, g.destLng) + 0.035;
      const oIn = origin.lat >= minLat && origin.lat <= maxLat && origin.lng >= minLng && origin.lng <= maxLng;
      const dIn = dest.lat >= minLat && dest.lat <= maxLat && dest.lng >= minLng && dest.lng <= maxLng;
      return oIn && dIn;
    }).slice(0, 14);

    if (!nearbyCandidates.length) return [];

    const matches = [];
    const seen = new Set();

    await Promise.all(
      nearbyCandidates.map(async g => {
        const dirs = await loadGmbAllDirections(g.region, g.route);
        let bestForRoute = null;

        for (const detail of dirs) {
          const stops = detail.stops || [];
          if (stops.length < 2) continue;

          const boardOptions = [];
          const alightOptions = [];
          for (let i = 0; i < stops.length; i++) {
            const s = stops[i];
            const dO = haversineMetersLocal(origin.lat, origin.lng, s.lat, s.lng);
            const dD = haversineMetersLocal(dest.lat, dest.lng, s.lat, s.lng);
            if (dO <= maxWalkM) boardOptions.push({ idx: i, stop: s, dist: dO });
            if (dD <= maxWalkM) alightOptions.push({ idx: i, stop: s, dist: dD });
          }

          if (!boardOptions.length || !alightOptions.length) continue;

          for (const b of boardOptions) {
            for (const a of alightOptions) {
              if (a.idx <= b.idx) continue;
              const numStops = a.idx - b.idx;
              const totalWalk = b.dist + a.dist;
              const score = totalWalk * 1.2 + numStops * 95;
              if (!bestForRoute || score < bestForRoute.score) {
                bestForRoute = {
                  score,
                  detail,
                  boardIdx: b.idx,
                  alightIdx: a.idx,
                  boardStop: b.stop,
                  alightStop: a.stop,
                  walkTo: b.dist,
                  walkFrom: a.dist,
                  numStops,
                  totalWalk
                };
              }
            }
          }
        }

        if (bestForRoute) {
          const sig = `${g.region}|${g.route}`;
          if (seen.has(sig)) return;
          seen.add(sig);

          const { detail, boardIdx, alightIdx, boardStop, alightStop, walkTo, walkFrom, numStops, totalWalk } = bestForRoute;
          const legStops = detail.stops.slice(boardIdx, alightIdx + 1);
          const walkToDist = Math.round(walkTo);
          const walkFromDist = Math.round(walkFrom);
          const busEstMin = Math.max(4, Math.round(numStops * 2.0 + 2));
          const totalEstMin = Math.max(1, Math.round(walkToDist / 72)) + busEstMin + Math.max(1, Math.round(walkFromDist / 72));

          matches.push({
            id: `GMBSTOP|${g.region}|${g.route}|${detail.routeSeq}|${boardStop.id}|${alightStop.id}`,
            mode: "minibus",
            type: "direct",
            isRealGmbStops: true,
            wheelchairOk: false,
            wheelchairNote: "一般綠色專線小巴並非低地台設計，不建議輪椅或大件嬰兒車使用",
            legs: [
              {
                routeInfo: {
                  route: g.route,
                  region: g.region,
                  routeId: detail.routeId,
                  routeSeq: detail.routeSeq,
                  dest_tc: detail.dest_tc || g.dest,
                  isGmb: true
                },
                boardStop,
                alightStop,
                stops: legStops,
                numStops,
                busEstMin
              }
            ],
            walkToDist,
            walkFromDist,
            transferWalkDist: 0,
            totalWalkDist: Math.round(totalWalk),
            totalStops: numStops,
            totalEstMin,
            smartScore: totalEstMin * 10 + (totalWalk / 72) * 3.5 + 15
          });
        }
      })
    );

    return matches;
  }

  async function fetchGmbEta(routeId, routeSeq, stopSeq) {
    try {
      const res = await fetch(`${GMB_API}/eta/route-stop/${routeId}/${routeSeq}/${stopSeq}`);
      if (!res.ok) return [];
      const json = await res.json();
      const items = json?.data?.eta || [];
      return items
        .filter(e => e.diff != null && e.diff >= 0 && e.diff <= 90)
        .map(e => ({ min: Math.round(e.diff), rmk_tc: e.remarks_tc || "" }))
        .slice(0, 3);
    } catch {
      return [];
    }
  }

  // Keyword matching to surface relevant real Citybus (CTB) routes during trip planning
  function matchCtbForTrip(originName, destName) {
    if (!state.ctbRoutes.length || !originName || !destName) return [];
    const norm = s => (s || "").replace(/(站|碼頭|廣場|總站|百貨|商場|邨|苑|中心|大廈)/g, "").slice(0, 2);
    const oKey = norm(originName);
    const dKey = norm(destName);
    if (oKey.length < 2 || dKey.length < 2) return [];

    const out = [];
    for (const r of state.ctbRoutes) {
      const hitFwd = r.orig_tc.includes(oKey) && r.dest_tc.includes(dKey);
      const hitRev = r.orig_tc.includes(dKey) && r.dest_tc.includes(oKey);
      if (hitFwd || hitRev) {
        out.push({
          ...r,
          direction: hitFwd ? "outbound" : "inbound",
          displayOrig: hitFwd ? r.orig_tc : r.dest_tc,
          displayDest: hitFwd ? r.dest_tc : r.orig_tc
        });
      }
      if (out.length >= 6) break;
    }
    return out;
  }

  window.HKCTBGMB = {
    state,
    init,
    getSummary,
    searchDirectory,
    fetchGmbSummary,
    loadCtbRouteStops,
    fetchCtbEta,
    loadGmbRouteDetail,
    loadGmbAllDirections,
    matchGmbRoutesByStops,
    fetchGmbEta,
    matchCtbForTrip
  };
})();
