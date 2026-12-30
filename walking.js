// Real Pedestrian Walking Route & Multi-Point Terrain Elevation Profile
// Uses FOSSGIS OpenStreetMap genuine `routed-foot` server (sidewalks, footbridges, crossings, steps!)
// Combined with Open-Meteo multi-point elevation sampling & Google Maps-style elevation sparkline.
(() => {
  "use strict";

  const FOOT_API = "https://routing.openstreetmap.de/routed-foot/route/v1/foot";
  const OSRM_DRIVE_BASE = "https://router.project-osrm.org/route/v1/driving";
  const cache = new Map();
  const driveCache = new Map();

  function cacheKey(from, to) {
    return `${from.lat.toFixed(4)},${from.lng.toFixed(4)}>${to.lat.toFixed(4)},${to.lng.toFixed(4)}`;
  }

  function haversineM(lat1, lon1, lat2, lon2) {
    const R = 6371000;
    const toRad = d => (d * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function formatDistSimple(m) {
    if (m < 1000) return `${Math.round(m)} 米`;
    return `${(m / 1000).toFixed(1)} 公里`;
  }

  function translateManeuver(maneuver, name) {
    const type = maneuver?.type || "";
    const mod = maneuver?.modifier || "";
    const street = name ? `「${name}」` : "";

    const dirMap = {
      left: "左轉",
      "slight left": "微左轉",
      "sharp left": "急左轉",
      right: "右轉",
      "slight right": "微右轉",
      "sharp right": "急右轉",
      straight: "直行",
      uturn: "掉頭"
    };

    if (type === "depart") return street ? `出發，沿${street}步行` : "出發向前步行";
    if (type === "arrive") return "到達目標位置";
    if (type === "continue" || type === "new name") return street ? `繼續沿${street}直行` : "繼續直行";
    if (type === "turn" || type === "fork" || type === "end of road" || type === "merge") {
      const action = dirMap[mod] || "轉向";
      return street ? `${action}進入${street}` : action;
    }
    if (type === "roundabout" || type === "rotary") return street ? `經迴旋處往${street}` : "通過迴旋處";
    return street ? `沿${street}步行` : "向前步行";
  }

  // Sample up to maxPts evenly along a polyline to build a real terrain elevation profile
  async function buildElevationProfile(coords, totalDistM) {
    if (!window.HKTerrain?.fetchElevations || !coords || coords.length < 2) return null;

    const maxSamples = Math.min(10, Math.max(2, Math.round(totalDistM / 70) + 1));
    const sampled = [];
    if (coords.length <= maxSamples) {
      for (const [lat, lng] of coords) sampled.push({ lat, lng });
    } else {
      const step = (coords.length - 1) / (maxSamples - 1);
      for (let i = 0; i < maxSamples; i++) {
        const [lat, lng] = coords[Math.round(i * step)];
        sampled.push({ lat, lng });
      }
    }

    const elevs = await window.HKTerrain.fetchElevations(sampled);
    if (!elevs || elevs.some(v => v == null)) return null;

    let uphillM = 0;
    let downhillM = 0;
    let maxUphillGradePct = 0;
    const segments = [];

    for (let i = 0; i < sampled.length - 1; i++) {
      const a = sampled[i];
      const b = sampled[i + 1];
      const d = Math.max(10, haversineM(a.lat, a.lng, b.lat, b.lng));
      const diff = elevs[i + 1] - elevs[i];
      if (diff > 0.5) uphillM += diff;
      else if (diff < -0.5) downhillM += Math.abs(diff);

      const grade = (diff / d) * 100;
      if (grade > maxUphillGradePct) maxUphillGradePct = grade;

      let level = "flat";
      let color = "#475569";
      if (grade <= -4 && diff <= -1.5) {
        level = "downhill";
        color = "#0284c7";
      } else if (grade >= 7 && diff >= 2) {
        level = "steep";
        color = "#ea580c";
      } else if (grade >= 3.5 && diff >= 1.2) {
        level = "gentle";
        color = "#d97706";
      }

      segments.push({ coords: [[a.lat, a.lng], [b.lat, b.lng]], level, color, grade: Math.round(grade * 10) / 10, diff: Math.round(diff) });
    }

    const netDiff = Math.round(elevs[elevs.length - 1] - elevs[0]);
    const uphillRounded = Math.round(uphillM);
    const downhillRounded = Math.round(downhillM);
    const overall =
      uphillRounded >= 12 || (uphillRounded >= 4 && maxUphillGradePct >= 7.5)
        ? "steep"
        : uphillRounded >= 5 || (uphillRounded >= 2 && maxUphillGradePct >= 4)
          ? "gentle"
          : netDiff <= -4
            ? "downhill"
            : "flat";

    // Realistic HK pedestrian time accounting for uphill climb (~+1 min per 10m climbed)
    const baseMin = totalDistM / 72;
    const adjustedMin = Math.max(1, Math.round(baseMin + uphillRounded * 0.095));

    return {
      elevs: elevs.map(v => Math.round(v)),
      uphillM: uphillRounded,
      downhillM: downhillRounded,
      netDiff,
      maxGradePct: Math.round(maxUphillGradePct * 10) / 10,
      overall,
      adjustedMin,
      segments
    };
  }

  function renderElevationSparkline(profile) {
    if (!profile || !profile.elevs || profile.elevs.length < 2) return "";
    const vals = profile.elevs;
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const range = Math.max(4, max - min);
    const w = 220;
    const h = 38;
    const pad = 4;

    const pts = vals.map((v, i) => {
      const x = pad + (i / (vals.length - 1)) * (w - pad * 2);
      const y = h - pad - ((v - min) / range) * (h - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });

    const areaPts = `${pad},${h - pad} ${pts.join(" ")} ${w - pad},${h - pad}`;
    const strokeColor = profile.overall === "steep" ? "#ea580c" : profile.overall === "gentle" ? "#d97706" : profile.overall === "downhill" ? "#0284c7" : "#10b981";
    const fillColor = profile.overall === "steep" ? "rgba(234,88,12,0.16)" : profile.overall === "gentle" ? "rgba(217,119,6,0.14)" : profile.overall === "downhill" ? "rgba(2,132,199,0.14)" : "rgba(16,185,129,0.14)";

    return `
      <div class="elev-chart-wrap">
        <div class="elev-chart-labels">
          <span>起點 ${vals[0]}m</span>
          <span>最高 ${Math.round(max)}m · 爬升 ↑${profile.uphillM}m · 落斜 ↓${profile.downhillM}m</span>
          <span>終點 ${vals[vals.length - 1]}m</span>
        </div>
        <svg viewBox="0 0 ${w} ${h}" class="elev-sparkline" aria-label="步行地型海拔圖">
          <polygon points="${areaPts}" fill="${fillColor}"></polygon>
          <polyline points="${pts.join(" ")}" fill="none" stroke="${strokeColor}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"></polyline>
        </svg>
      </div>
    `;
  }

  async function getWalkingRoute(from, to) {
    if (!from || !to) return null;
    const key = cacheKey(from, to);
    if (cache.has(key)) return cache.get(key);

    const crowDist = Math.round(haversineM(from.lat, from.lng, to.lat, to.lng));
    const gmapsUrl = `https://www.google.com/maps/dir/?api=1&origin=${from.lat},${from.lng}&destination=${to.lat},${to.lng}&travelmode=walking`;

    try {
      const url = `${FOOT_API}/${from.lng.toFixed(6)},${from.lat.toFixed(6)};${to.lng.toFixed(6)},${to.lat.toFixed(6)}?overview=full&geometries=geojson&steps=true&alternatives=true`;
      const res = await fetch(url);
      if (!res.ok) throw new Error("routed-foot unavailable");
      const json = await res.json();
      const routes = json?.routes || [];
      if (!routes.length) throw new Error("no foot route");

      // Pick shortest real pedestrian route among alternatives
      routes.sort((a, b) => (a.distance || Infinity) - (b.distance || Infinity));
      const route = routes[0];
      const footDist = Math.round(route.distance || 0);
      const coords = route.geometry.coordinates.map(([lng, lat]) => [lat, lng]);

      const rawSteps = route.legs?.[0]?.steps || [];
      const steps = rawSteps
        .map(s => ({
          instruction: translateManeuver(s.maneuver, s.name),
          distanceM: Math.round(s.distance || 0),
          distanceText: formatDistSimple(s.distance || 0),
          name: s.name || ""
        }))
        .filter((s, idx) => idx === rawSteps.length - 1 || s.distanceM >= 4);

      const profile = await buildElevationProfile(coords, footDist);
      const result = {
        coords,
        distanceM: footDist,
        durationMin: profile ? profile.adjustedMin : Math.max(1, Math.round(footDist / 72)),
        isRealFoot: true,
        isDirectEstimate: false,
        profile,
        gmapsUrl,
        steps
      };
      cache.set(key, result);
      return result;
    } catch {
      const estDist = Math.round(crowDist * 1.15);
      const coords = [[from.lat, from.lng], [to.lat, to.lng]];
      const profile = await buildElevationProfile(coords, estDist);
      const fallback = {
        coords,
        distanceM: estDist,
        durationMin: profile ? profile.adjustedMin : Math.max(1, Math.round(estDist / 72)),
        isRealFoot: false,
        isDirectEstimate: true,
        profile,
        gmapsUrl,
        steps: [
          {
            instruction: "沿行人路前往（點下方按鈕開啟 Google Maps 實景步行導航）",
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
    const p = walkData.profile;
    const diffBadge = p
      ? p.overall === "steep"
        ? `⛰️ 較斜上坡（爬升 ↑${p.uphillM}m · 最大斜度 ${p.maxGradePct}%）`
        : p.overall === "gentle"
          ? `↗️ 微斜路段（爬升 ↑${p.uphillM}m · 最大斜度 ${p.maxGradePct}%）`
          : p.overall === "downhill"
            ? `↘️ 主要落斜（下降 ↓${p.downhillM}m · 較省力）`
            : `🟢 大致平路（易行）`
      : slopeInfo
        ? `${slopeInfo.icon} 地型：${slopeInfo.label}`
        : "";

    const levelCls = p?.overall || slopeInfo?.level || "flat";
    const slopeLine = diffBadge ? `<div class="walk-terrain-summary ${levelCls}">${diffBadge}</div>` : "";
    const chartHtml = p ? renderElevationSparkline(p) : "";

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

    const label = walkData.isRealFoot
      ? `▾ 展開步行細節（真實行人路 ${walkData.steps.length} 步 · ${walkData.distanceM} 米 · 約 ${walkData.durationMin} 分鐘）`
      : `▾ 展開步行細節（估算 · 約 ${walkData.distanceM} 米）`;

    return `
      <button class="toggle-stops-btn" data-toggle-walk="${idPrefix}" type="button">${label}</button>
      <div class="walk-steps-box hidden" id="walkSteps_${idPrefix}">${slopeLine}${chartHtml}${rows}${gmapsBtn}</div>
    `;
  }

  // Snap multi-stop bus/minibus routes to REAL Hong Kong roads (Google Maps-style polyline!)
  async function getRoadRoute(stops) {
    if (!stops || stops.length < 2) return null;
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
