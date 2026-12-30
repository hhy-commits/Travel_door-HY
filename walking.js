// Real Street-Level Walking Route & Turn-by-Turn Details Module
// Uses OSRM Foot Routing API (free, no API key required, CORS-enabled)
(() => {
  "use strict";

  const OSRM_BASE = "https://router.project-osrm.org/route/v1/foot";
  const cache = new Map();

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

  async function getWalkingRoute(from, to) {
    if (!from || !to) return null;
    const key = cacheKey(from, to);
    if (cache.has(key)) return cache.get(key);

    try {
      const url = `${OSRM_BASE}/${from.lng.toFixed(6)},${from.lat.toFixed(6)};${to.lng.toFixed(6)},${to.lat.toFixed(6)}?overview=full&geometries=geojson&steps=true`;
      const res = await fetch(url);
      if (!res.ok) return null;
      const json = await res.json();
      const route = json?.routes?.[0];
      if (!route || !route.geometry?.coordinates?.length) return null;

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
        distanceM: Math.round(route.distance || 0),
        durationMin: Math.max(1, Math.round((route.distance || 0) / 72)),
        steps
      };
      cache.set(key, result);
      return result;
    } catch {
      return null;
    }
  }

  function renderStepsHtml(walkData, idPrefix) {
    if (!walkData || !walkData.steps?.length) return "";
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

    return `
      <button class="toggle-stops-btn" data-toggle-walk="${idPrefix}" type="button">
        ▾ 展開步行細節（${walkData.steps.length} 步 · 約 ${walkData.distanceM} 米）
      </button>
      <div class="walk-steps-box hidden" id="walkSteps_${idPrefix}">${rows}</div>
    `;
  }

  window.HKWalking = {
    getWalkingRoute,
    renderStepsHtml
  };
})();
