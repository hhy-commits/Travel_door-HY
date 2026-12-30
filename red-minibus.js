// Hong Kong Red Minibus (紅色小巴 RMB) Open Directory Dataset
// Covers Hong Kong Island (港島), Kowloon (九龍), New Territories (新界) & Cross-Harbour (過海)
(() => {
  "use strict";

  const RMB_ROUTES = [
    // Hong Kong Island (港島)
    { id: "rmb_hki_1", region: "HKI", regionName: "港島", code: "紅Van", orig: "銅鑼灣", dest: "西環", origLat: 22.2804, origLng: 114.1846, destLat: 22.2869, destLng: 114.1380, estMin: 22, fare: "$8-$10", note: "經灣仔、中環、上環" },
    { id: "rmb_hki_2", region: "HKI", regionName: "港島", code: "紅Van", orig: "銅鑼灣", dest: "筲箕灣", origLat: 22.2804, origLng: 114.1846, destLat: 22.2791, destLng: 114.2286, estMin: 20, fare: "$8-$9", note: "經北角、鰂魚涌、太古" },
    { id: "rmb_hki_3", region: "HKI", regionName: "港島", code: "紅Van", orig: "香港仔", dest: "石排灣", origLat: 22.2482, origLng: 114.1544, destLat: 22.2533, destLng: 114.1558, estMin: 8, fare: "$4-$5", note: "香港仔區內循環" },
    { id: "rmb_hki_4", region: "HKI", regionName: "港島", code: "紅Van", orig: "香港仔", dest: "中環", origLat: 22.2482, origLng: 114.1544, destLat: 22.2819, destLng: 114.1583, estMin: 22, fare: "$10-$12", note: "經薄扶林道、香港大學" },
    { id: "rmb_hki_5", region: "HKI", regionName: "港島", code: "紅Van", orig: "北角", dest: "柴灣", origLat: 22.2908, origLng: 114.2007, destLat: 22.2647, destLng: 114.2371, estMin: 22, fare: "$8-$9", note: "經鰂魚涌、西灣河、筲箕灣" },
    { id: "rmb_hki_6", region: "HKI", regionName: "港島", code: "紅Van", orig: "西環", dest: "旺角", origLat: 22.2869, origLng: 114.1380, destLat: 22.3183, destLng: 114.1687, estMin: 25, fare: "$16-$18", note: "過海線・經西隧/紅隧" },

    // Kowloon (九龍)
    { id: "rmb_kln_1", region: "KLN", regionName: "九龍", code: "紅Van", orig: "旺角", dest: "觀塘", origLat: 22.3183, origLng: 114.1687, destLat: 22.3122, destLng: 114.2264, estMin: 22, fare: "$8-$9", note: "經太子道東、九龍灣" },
    { id: "rmb_kln_2", region: "KLN", regionName: "九龍", code: "紅Van", orig: "旺角", dest: "藍田", origLat: 22.3183, origLng: 114.1687, destLat: 22.3067, destLng: 114.2332, estMin: 25, fare: "$9-$10", note: "經九龍城、觀塘" },
    { id: "rmb_kln_3", region: "KLN", regionName: "九龍", code: "紅Van", orig: "旺角", dest: "黃大仙", origLat: 22.3183, origLng: 114.1687, destLat: 22.3418, destLng: 114.1939, estMin: 18, fare: "$7-$8", note: "經新蒲崗、九龍城" },
    { id: "rmb_kln_4", region: "KLN", regionName: "九龍", code: "紅Van", orig: "旺角", dest: "土瓜灣", origLat: 22.3183, origLng: 114.1687, destLat: 22.3170, destLng: 114.1873, estMin: 14, fare: "$6-$7", note: "經何文田、紅磡" },
    { id: "rmb_kln_5", region: "KLN", regionName: "九龍", code: "紅Van", orig: "旺角", dest: "慈雲山", origLat: 22.3183, origLng: 114.1687, destLat: 22.3484, destLng: 114.2008, estMin: 22, fare: "$8-$9", note: "經鑽石山、黃大仙" },
    { id: "rmb_kln_6", region: "KLN", regionName: "九龍", code: "紅Van", orig: "佐敦", dest: "觀塘", origLat: 22.3049, origLng: 114.1717, destLat: 22.3122, destLng: 114.2264, estMin: 24, fare: "$8-$10", note: "經土瓜灣、九龍灣" },
    { id: "rmb_kln_7", region: "KLN", regionName: "九龍", code: "紅Van", orig: "尖沙咀", dest: "荃灣", origLat: 22.2979, origLng: 114.1722, destLat: 22.3736, destLng: 114.1178, estMin: 28, fare: "$14-$16", note: "經佐敦、旺角、深水埗、葵涌" },
    { id: "rmb_kln_8", region: "KLN", regionName: "九龍", code: "紅Van", orig: "深水埗", dest: "觀塘", origLat: 22.3309, origLng: 114.1622, destLat: 22.3122, destLng: 114.2264, estMin: 22, fare: "$8-$9", note: "經九龍城、新蒲崗" },
    { id: "rmb_kln_9", region: "KLN", regionName: "九龍", code: "紅Van", orig: "美孚", dest: "旺角", origLat: 22.3377, origLng: 114.1376, destLat: 22.3183, destLng: 114.1687, estMin: 15, fare: "$6-$8", note: "經長沙灣道、深水埗" },
    { id: "rmb_kln_10", region: "KLN", regionName: "九龍", code: "紅Van", orig: "紅磡", dest: "荃灣", origLat: 22.3030, origLng: 114.1816, destLat: 22.3736, destLng: 114.1178, estMin: 28, fare: "$14-$15", note: "經旺角、美孚、葵涌" },

    // New Territories (新界)
    { id: "rmb_nt_1", region: "NT", regionName: "新界", code: "紅Van", orig: "旺角", dest: "荃灣", origLat: 22.3183, origLng: 114.1687, destLat: 22.3736, destLng: 114.1178, estMin: 22, fare: "$11-$13", note: "經西九龍走廊/長沙灣道" },
    { id: "rmb_nt_2", region: "NT", regionName: "新界", code: "紅Van", orig: "旺角", dest: "大埔", origLat: 22.3183, origLng: 114.1687, destLat: 22.4446, destLng: 114.1704, estMin: 30, fare: "$18-$20", note: "經獅子山隧道、吐露港" },
    { id: "rmb_nt_3", region: "NT", regionName: "新界", code: "紅Van", orig: "旺角", dest: "上水", origLat: 22.3183, origLng: 114.1687, destLat: 22.5011, destLng: 114.1280, estMin: 38, fare: "$22-$25", note: "經吐露港公路、粉嶺" },
    { id: "rmb_nt_4", region: "NT", regionName: "新界", code: "紅Van", orig: "旺角", dest: "元朗", origLat: 22.3183, origLng: 114.1687, destLat: 22.4461, destLng: 114.0352, estMin: 38, fare: "$22-$24", note: "經大欖隧道" },
    { id: "rmb_nt_5", region: "NT", regionName: "新界", code: "紅Van", orig: "旺角", dest: "屯門", origLat: 22.3183, origLng: 114.1687, destLat: 22.3953, destLng: 113.9731, estMin: 40, fare: "$22-$25", note: "經屯門公路" },
    { id: "rmb_nt_6", region: "NT", regionName: "新界", code: "紅Van", orig: "觀塘", dest: "荃灣", origLat: 22.3122, origLng: 114.2264, destLat: 22.3736, destLng: 114.1178, estMin: 30, fare: "$13-$15", note: "經龍翔道、葵涌" },
    { id: "rmb_nt_7", region: "NT", regionName: "新界", code: "紅Van", orig: "荃灣", dest: "元朗", origLat: 22.3736, origLng: 114.1178, destLat: 22.4461, destLng: 114.0352, estMin: 26, fare: "$14-$16", note: "經大欖隧道/青山公路" },
    { id: "rmb_nt_8", region: "NT", regionName: "新界", code: "紅Van", orig: "荃灣", dest: "西貢", origLat: 22.3736, origLng: 114.1178, destLat: 22.3826, destLng: 114.2738, estMin: 38, fare: "$18-$22", note: "經彩虹、清水灣道" },
    { id: "rmb_nt_9", region: "NT", regionName: "新界", code: "紅Van", orig: "旺角", dest: "西貢", origLat: 22.3183, origLng: 114.1687, destLat: 22.3826, destLng: 114.2738, estMin: 34, fare: "$18-$20", note: "經彩虹、科大/西貢公路" },
    { id: "rmb_nt_10", region: "NT", regionName: "新界", code: "紅Van", orig: "佐敦", dest: "元朗", origLat: 22.3049, origLng: 114.1717, destLat: 22.4461, destLng: 114.0352, estMin: 40, fare: "$22-$24", note: "經大欖隧道" },

    // Cross-Harbour (過海)
    { id: "rmb_xh_1", region: "HKI", regionName: "過海", code: "紅Van", orig: "銅鑼灣", dest: "旺角", origLat: 22.2804, origLng: 114.1846, destLat: 22.3183, destLng: 114.1687, estMin: 24, fare: "$16-$18", note: "經紅磡海底隧道" },
    { id: "rmb_xh_2", region: "HKI", regionName: "過海", code: "紅Van", orig: "銅鑼灣", dest: "觀塘", origLat: 22.2804, origLng: 114.1846, destLat: 22.3122, destLng: 114.2264, estMin: 26, fare: "$16-$19", note: "經東區海底隧道" },
    { id: "rmb_xh_3", region: "HKI", regionName: "過海", code: "紅Van", orig: "灣仔", dest: "觀塘", origLat: 22.2775, origLng: 114.1731, destLat: 22.3122, destLng: 114.2264, estMin: 28, fare: "$16-$19", note: "經東區海底隧道" },
    { id: "rmb_xh_4", region: "HKI", regionName: "過海", code: "紅Van", orig: "中環", dest: "荃灣", origLat: 22.2819, origLng: 114.1583, destLat: 22.3736, destLng: 114.1178, estMin: 32, fare: "$19-$22", note: "經西隧" }
  ];

  function search(query) {
    const q = (query || "").trim().toLowerCase();
    return RMB_ROUTES.filter(r =>
      !q ||
      r.orig.toLowerCase().includes(q) ||
      r.dest.toLowerCase().includes(q) ||
      r.regionName.includes(q) ||
      r.note.toLowerCase().includes(q) ||
      "紅色小巴".includes(q) ||
      "紅van".includes(q)
    );
  }

  function haversine(lat1, lon1, lat2, lon2) {
    const R = 6371000;
    const toRad = d => (d * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function matchForTrip(origin, dest) {
    if (!origin || !dest) return [];
    const out = [];
    for (const r of RMB_ROUTES) {
      const d1O = haversine(origin.lat, origin.lng, r.origLat, r.origLng);
      const d1D = haversine(dest.lat, dest.lng, r.destLat, r.destLng);
      const d2O = haversine(origin.lat, origin.lng, r.destLat, r.destLng);
      const d2D = haversine(dest.lat, dest.lng, r.origLat, r.origLng);

      let matched = null;
      if (d1O <= 1100 && d1D <= 1100) {
        matched = {
          walkTo: d1O,
          walkFrom: d1D,
          board: { id: `${r.id}_O`, name_tc: `${r.orig}紅Van站`, name_en: r.orig, lat: r.origLat, lng: r.origLng },
          alight: { id: `${r.id}_D`, name_tc: `${r.dest}紅Van站`, name_en: r.dest, lat: r.destLat, lng: r.destLng },
          destLabel: r.dest
        };
      } else if (d2O <= 1100 && d2D <= 1100) {
        matched = {
          walkTo: d2O,
          walkFrom: d2D,
          board: { id: `${r.id}_D`, name_tc: `${r.dest}紅Van站`, name_en: r.dest, lat: r.destLat, lng: r.destLng },
          alight: { id: `${r.id}_O`, name_tc: `${r.orig}紅Van站`, name_en: r.orig, lat: r.origLat, lng: r.origLng },
          destLabel: r.orig
        };
      }
      if (!matched) continue;

      const walkToDist = Math.round(matched.walkTo);
      const walkFromDist = Math.round(matched.walkFrom);
      const totalWalkDist = walkToDist + walkFromDist;
      const totalEstMin = Math.max(1, Math.round(walkToDist / 72)) + r.estMin + Math.max(1, Math.round(walkFromDist / 72));

      out.push({
        id: `RMB|${r.id}|${matched.destLabel}`,
        mode: "minibus",
        isRedMinibus: true,
        type: "direct",
        wheelchairOk: false,
        wheelchairNote: "紅色小巴並非低地台設計，不適合輪椅使用；一般可隨時舉手上落（禁區除外）",
        legs: [
          {
            routeInfo: {
              route: `紅Van ${r.orig}⇄${r.dest}`,
              region: r.regionName,
              dest_tc: `${matched.destLabel}（參考車費 ${r.fare}）`,
              fare: r.fare,
              note: r.note,
              isRmb: true
            },
            boardStop: matched.board,
            alightStop: matched.alight,
            stops: [matched.board, matched.alight],
            numStops: Math.max(5, Math.round(r.estMin / 2.2)),
            busEstMin: r.estMin
          }
        ],
        walkToDist,
        walkFromDist,
        transferWalkDist: 0,
        totalWalkDist,
        totalStops: Math.max(5, Math.round(r.estMin / 2.2)),
        totalEstMin,
        smartScore: totalEstMin * 10 + (totalWalkDist / 72) * 3.5 + 30
      });
    }
    return out;
  }

  window.HKRMB = {
    ROUTES: RMB_ROUTES,
    search,
    matchForTrip
  };
})();
