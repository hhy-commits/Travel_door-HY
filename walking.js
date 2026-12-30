// Real Street-Level Walking Route & Turn-by-Turn Details Module
// Uses OSRM Foot Routing API (free, no API key required, CORS-enabled)
(() => {
  "use strict";

  const OSRM_BASE = "https://router.project-osrm.org/route/v1/foot";
  const OSRM_DRIVE_BASE = "https://router.project-osrm.org/route/v1/driving";
  const cache = new Map();
  const driveCache = new Map();

  function cacheKey(from, to) {
    return `${from.lat.toFixed(4)},${from.lng.toFixed(4)}>${to.lat.toFixed(4)},${to.lng.toFixed(4)}`;
  }

  function translateManeuver(maneuver, name) {
    const type = maneuver?.type || "";
    const mod = maneuver?.modifier || "";
    const street = name ? `「${name}」` : "";

    const dirMap = {
      "left": "左轉",
      "slight left": "微左轉",
      "sharp left": "急左轉",
      "right": "右轉",
      "slight right": "微右轉",
      "sharp right": "急右轉",
      "straight": "直行",
      "uturn": "掉頭"
    };

    if (type === "depart") {
      return street ? `出發，沿${street}步行` : "出發向前步行";
    }
    if (type === "arrive") {
      return "到達目的地附近";
    }
    if (type === "continue" || type === "new name") {
      return street ? `繼續沿${street}直行` : "繼續直行";
    }
    if (type === "turn" || type === "fork" || type === "end of road" || type === "merge") {
      const action = dirMap[mod] || "轉向";
      return street ? `${action}進入${street}` : action;
    }
    if (type === "roundabout" || type === "rotary") {
      return street ? `經迴旋處往${street}` : "通過迴旋處";
    }
    return street ? `沿${street}步行` : "向前步行";
  }

  function formatDistSimple(m) {
    if (m < 1000) return `${Math.round(m)} 米`;
    return `${(m / 1000).toFixed(1)} 公里`;
  }

  function haversineM(lat1, lon1, lat2, lon2) {
    const R = 6371000;
    const toRad = d => (d * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  async function getWalkingRoute(from, to) {
    if (!from || !to) return null;
    const key = cacheKey(from, to);
    if (cache.has(key)) return cache.get(key);

    const crowDist = Math.round(haversineM(from.lat, from.lng, to.lat, to.lng));
    const gmapsUrl = `https://www.google.com/maps/dir/?api=1&origin=${from.lat},${from.lng}&destination=${to.lat},${to.lng}&travelmode=walking`;

    try {
      const url = `${OSRM_BASE}/${from.lng.toFixed(6)},${from.lat.toFixed(6)};${to.lng.toFixed(6)},${to.lat.toFixed(6)}?overview=full&geometries=geojson&steps=true`;
      const res = await fetch(url);
      if (!res.ok) throw new Error("osrm fail");
      const json = await res.json();
      const route = json?.routes?.[0];
      if (!route || !route.geometry?.coordinates?.length) throw new Error("no route");

      const osrmDist = Math.round(route.distance || 0);
      // IMPORTANT: Public OSRM demo often obeys ONE-WAY car streets and ignores HK footbridges/MTR exits!
      // Reject absurd detours (>1.8x straight-line, or >crow+200m for short walks) and use realistic pedestrian path.
      const isBadDetour =
        osrmDist > Math.max(crowDist * 1.8, crowDist + 200) ||
        (crowDist <= 220 && osrmDist > crowDist * 2.1);

      if (isBadDetour) {
        const estDist = Math.round(crowDist * 1.15);
        const fallback = {
          coords: [[from.lat, from.lng], [to.lat, to.lng]],
          distanceM: estDist,
          durationMin: Math.max(1, Math.round(estDist / 72)),
          isDirectEstimate: true,
          gmapsUrl,
          steps: [
            {
              instruction: "可經行人過路處、天橋或港鐵站出口直達（已避開行車單程路繞路）",
              distanceM: estDist,
              distanceText: formatDistSimple(estDist),
              name: ""
            }
          ]
        };
        cache.set(key, fallback);
        return fallback;
      }

      // GeoJSON [lng, lat] -> Leaflet [lat, lng]
      const coords = route.geometry.coordinates.map(([lng, lat]) => [lat, lng]);
      const rawSteps = route.legs?.[0]?.steps || [];
      const steps = rawSteps
        .map(s => ({
          instruction: translateManeuver(s.maneuver, s.name),
          distanceM: Math.round(s.distance || 0),
          distanceText: formatDistSimple(s.distance || 0),
          name: s.name || ""
        }))
        .filter((s, idx) => idx === rawSteps.length - 1 || s.distanceM >= 5);

      const result = {
        coords,
        distanceM: osrmDist,
        durationMin: Math.max(1, Math.round(osrmDist / 72)),
        isDirectEstimate: false,
        gmapsUrl,
        steps
      };
      cache.set(key, result);
      return result;
    } catch {
      const estDist = Math.round(crowDist * 1.15);
      const fallback = {
        coords: [[from.lat, from.lng], [to.lat, to.lng]],
        distanceM: estDist,
        durationMin: Math.max(1, Math.round(estDist / 72)),
        isDirectEstimate: true,
        gmapsUrl,
        steps: [
          {
            instruction: "沿行人路直接前往（點下方按鈕開啟 Google Maps 實景步行導航）",
            distanceM: estDist,
            distanceText: formatDistSimple(estDist),
            name: ""
          }
        ]
      };
      cache.set(key, fallback);
      return fallback;
    }
  }

  function renderStepsHtml(walkData, idPrefix, slopeInfo = null) {
    if (!walkData || !walkData.steps?.length) return "";
    const slopeLine = slopeInfo
      ? `<div class="walk-terrain-summary ${slopeInfo.level}">${slopeInfo.icon} 地型：${slopeInfo.label}（起點海拔 ${slopeInfo.fromElev}m → 終點 ${slopeInfo.toElev}m）</div>`
      : "";
    const rows = walkData.steps
      .map(
        (s, i) => `
      <div class="walk-step-row">
        <span class="walk-step-num">${i + 1}</span>
        <span class="walk-step-text">${s.instruction}</span>
        <span class="walk-step-dist">${s.distanceM > 0 ? s.distanceText : ""}</span>
      </div>`
      )
      .join("");

    const gmapsBtn = walkData.gmapsUrl
      ? `<a class="walk-gmaps-link" href="${walkData.gmapsUrl}" target="_blank" rel="noopener">🧭 開啟 Google Maps 精準步行導航</a>`
      : "";

    return `
      <button class="toggle-stops-btn" data-toggle-walk="${idPrefix}" type="button">
        ▾ 展開步行細節（${walkData.isDirectEstimate ? "直線步行估算" : `${walkData.steps.length} 步`} · 約 ${walkData.distanceM} 米）
      </button>
      <div class="walk-steps-box hidden" id="walkSteps_${idPrefix}">${slopeLine}${rows}${gmapsBtn}</div>
    `;
  }

  // Snap multi-stop bus/minibus routes to REAL Hong Kong roads (Google Maps-style polyline!)
  async function getRoadRoute(stops) {
    if (!stops || stops.length < 2) return null;
    // Limit to max 22 evenly-sampled waypoints for OSRM URL safety
    let pts = stops;
    if (stops.length > 22) {
      pts = [stops[0]];
      const step = (stops.length - 1) / 21;
      for (let i = 1; i < 21; i++) pts.push(stops[Math.round(i * step)]);
      pts.push(stops[stops.length - 1]);
    }

    const key = pts.map(p => `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`).join(";");
    if (driveCache.has(key)) return driveCache.get(key);

    try {
      const coordStr = pts.map(p => `${p.lng.toFixed(5)},${p.lat.toFixed(5)}`).join(";");
      const res = await fetch(`${OSRM_DRIVE_BASE}/${coordStr}?overview=full&geometries=geojson`);
      if (!res.ok) return null;
      const json = await res.json();
      const coords = json?.routes?.[0]?.geometry?.coordinates;
      if (!Array.isArray(coords) || coords.length < 2) return null;
      const latLngs = coords.map(([lng, lat]) => [lat, lng]);
      driveCache.set(key, latLngs);
      return latLngs;
    } catch {
      return null;
    }
  }

  window.HKWalking = {
    getWalkingRoute,
    getRoadRoute,
    renderStepsHtml
  };
})();
