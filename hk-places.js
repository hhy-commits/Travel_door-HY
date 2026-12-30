// Hong Kong Core Districts / Hubs Index + Cantonese Voice Search Helper
// Lets users speak or type just a district name (e.g. "美孚") and snaps to its core busy hub
(() => {
  "use strict";

  // [shortName, displayName, englishName, lat, lng, aliases]
  const CORE_HUBS = [
    // Kowloon West / Central
    ["美孚", "美孚（核心地段 / 美孚站）", "Mei Foo Hub / Station", 22.3377, 114.1376, ["美孚新邨", "mei foo", "meifoo"]],
    ["荔枝角", "荔枝角（核心地段 / 荔枝角站）", "Lai Chi Kok Hub", 22.3374, 114.1483, ["lai chi kok", "d2 place"]],
    ["長沙灣", "長沙灣（核心地段 / 長沙灣站）", "Cheung Sha Wan Hub", 22.3355, 114.1563, ["cheung sha wan"]],
    ["深水埗", "深水埗（核心地段 / 深水埗站）", "Sham Shui Po Hub", 22.3309, 114.1622, ["sham shui po", "黃金"]],
    ["太子", "太子（核心地段 / 太子站）", "Prince Edward Hub", 22.3245, 114.1683, ["prince edward", "始創"]],
    ["旺角", "旺角（核心地段 / 朗豪坊・旺角站）", "Mong Kok Core / Langham Place", 22.3193, 114.1694, ["mong kok", "mk", "朗豪坊", "亞皆老街"]],
    ["油麻地", "油麻地（核心地段 / 油麻地站）", "Yau Ma Tei Hub", 22.3132, 114.1707, ["yau ma tei", "ymt"]],
    ["佐敦", "佐敦（核心地段 / 佐敦站）", "Jordan Hub", 22.3049, 114.1717, ["jordan"]],
    ["尖沙咀", "尖沙咀（核心地段 / 海港城・尖沙咀站）", "Tsim Sha Tsui Core", 22.2979, 114.1722, ["tsim sha tsui", "tst", "尖東", "海港城"]],
    ["紅磡", "紅磡（核心地段 / 紅磡站）", "Hung Hom Hub / Station", 22.3030, 114.1816, ["hung hom", "紅館"]],
    ["何文田", "何文田（核心地段 / 何文田站）", "Ho Man Tin Hub", 22.3092, 114.1827, ["ho man tin"]],
    ["土瓜灣", "土瓜灣（核心地段 / 土瓜灣站）", "To Kwa Wan Hub", 22.3170, 114.1873, ["to kwa wan"]],
    ["黃埔", "黃埔（核心地段 / 黃埔花園・黃埔站）", "Whampoa Garden Hub", 22.3052, 114.1897, ["whampoa", "黃埔花園"]],
    ["奧運", "奧運（核心地段 / 奧海城・奧運站）", "Olympic / Olympian City", 22.3178, 114.1603, ["olympic", "奧海城"]],
    ["南昌", "南昌（核心地段 / V Walk・南昌站）", "Nam Cheong / V Walk", 22.3267, 114.1534, ["nam cheong", "v walk"]],
    ["大角咀", "大角咀（核心地段 / 奧海城）", "Tai Kok Tsui Hub", 22.3204, 114.1623, ["tai kok tsui"]],

    // Kowloon East
    ["石硤尾", "石硤尾（核心地段 / 石硤尾站）", "Shek Kip Mei Hub", 22.3321, 114.1687, ["shek kip mei"]],
    ["九龍塘", "九龍塘（核心地段 / 又一城・九龍塘站）", "Kowloon Tong / Festival Walk", 22.3369, 114.1761, ["kowloon tong", "又一城"]],
    ["樂富", "樂富（核心地段 / 樂富廣場）", "Lok Fu Place Hub", 22.3381, 114.1872, ["lok fu", "樂富廣場"]],
    ["黃大仙", "黃大仙（核心地段 / 黃大仙中心）", "Wong Tai Sin Hub", 22.3418, 114.1939, ["wong tai sin"]],
    ["慈雲山", "慈雲山（核心地段 / 慈雲山中心）", "Tsz Wan Shan Centre", 22.3484, 114.2008, ["tsz wan shan", "慈雲山中心"]],
    ["鑽石山", "鑽石山（核心地段 / 荷里活廣場）", "Diamond Hill / Plaza Hollywood", 22.3401, 114.2016, ["diamond hill", "荷里活廣場"]],
    ["啟德", "啟德（核心地段 / AIRSIDE・啟德站）", "Kai Tak / AIRSIDE", 22.3304, 114.1984, ["kai tak", "airside"]],
    ["宋皇臺", "宋皇臺（核心地段 / 宋皇臺站）", "Sung Wong Toi Hub", 22.3257, 114.1912, ["sung wong toi", "九龍城"]],
    ["九龍城", "九龍城（核心地段 / 九龍城廣場）", "Kowloon City Core", 22.3282, 114.1890, ["kowloon city", "九龍城廣場"]],
    ["彩虹", "彩虹（核心地段 / 彩虹站）", "Choi Hung Hub", 22.3350, 114.2089, ["choi hung"]],
    ["九龍灣", "九龍灣（核心地段 / 德福廣場・九龍灣站）", "Kowloon Bay / Telford Plaza", 22.3235, 114.2143, ["kowloon bay", "德福"]],
    ["牛頭角", "牛頭角（核心地段 / 牛頭角站）", "Ngau Tau Kok Hub", 22.3154, 114.2191, ["ngau tau kok"]],
    ["觀塘", "觀塘（核心地段 / apm・觀塘站）", "Kwun Tong Core / apm", 22.3122, 114.2264, ["kwun tong", "apm", "裕民坊"]],
    ["藍田", "藍田（核心地段 / 啟田・藍田站）", "Lam Tin Hub", 22.3067, 114.2332, ["lam tin", "啟田"]],
    ["油塘", "油塘（核心地段 / 大本型・油塘站）", "Yau Tong / Domain", 22.2977, 114.2374, ["yau tong", "大本型"]],

    // Hong Kong Island
    ["堅尼地城", "堅尼地城（核心地段 / 堅尼地城站）", "Kennedy Town Hub", 22.2814, 114.1286, ["kennedy town", "西環"]],
    ["西環", "西環（核心地段 / 堅尼地城・香港大學）", "Sai Wan Core", 22.2840, 114.1356, ["sai wan"]],
    ["香港大學", "香港大學（核心地段 / HKU站）", "HKU Hub", 22.2840, 114.1356, ["hku", "港大"]],
    ["西營盤", "西營盤（核心地段 / 西營盤站）", "Sai Ying Pun Hub", 22.2859, 114.1426, ["sai ying pun"]],
    ["上環", "上環（核心地段 / 信德中心・上環站）", "Sheung Wan Hub", 22.2869, 114.1518, ["sheung wan", "信德"]],
    ["中環", "中環（核心地段 / IFC・中環站）", "Central Core / IFC", 22.2819, 114.1583, ["central", "ifc", "置地"]],
    ["金鐘", "金鐘（核心地段 / 太古廣場・金鐘站）", "Admiralty / Pacific Place", 22.2790, 114.1655, ["admiralty", "太古廣場"]],
    ["灣仔", "灣仔（核心地段 / 灣仔站）", "Wan Chai Core", 22.2775, 114.1731, ["wan chai", "會展"]],
    ["銅鑼灣", "銅鑼灣（核心地段 / 時代廣場・崇光）", "Causeway Bay Core", 22.2802, 114.1850, ["causeway bay", "cwb", "崇光", "sogo", "時代廣場"]],
    ["天后", "天后（核心地段 / 天后站）", "Tin Hau Hub", 22.2827, 114.1917, ["tin hau"]],
    ["炮台山", "炮台山（核心地段 / 炮台山站）", "Fortress Hill Hub", 22.2877, 114.1939, ["fortress hill"]],
    ["北角", "北角（核心地段 / 北角站）", "North Point Hub", 22.2908, 114.2007, ["north point"]],
    ["鰂魚涌", "鰂魚涌（核心地段 / 太古坊・鰂魚涌站）", "Quarry Bay Hub", 22.2879, 114.2096, ["quarry bay", "太古坊"]],
    ["太古", "太古（核心地段 / 太古城中心・太古站）", "Tai Koo / Cityplaza", 22.2846, 114.2165, ["tai koo", "太古城"]],
    ["西灣河", "西灣河（核心地段 / 西灣河站）", "Sai Wan Ho Hub", 22.2821, 114.2221, ["sai wan ho"]],
    ["筲箕灣", "筲箕灣（核心地段 / 筲箕灣站）", "Shau Kei Wan Hub", 22.2791, 114.2286, ["shau kei wan"]],
    ["杏花邨", "杏花邨（核心地段 / 杏花新城）", "Heng Fa Chuen Hub", 22.2768, 114.2395, ["heng fa chuen"]],
    ["柴灣", "柴灣（核心地段 / 新翠商場・柴灣站）", "Chai Wan Hub", 22.2647, 114.2371, ["chai wan"]],
    ["香港仔", "香港仔（核心地段 / 香港仔中心）", "Aberdeen Centre Hub", 22.2482, 114.1544, ["aberdeen", "香港仔中心"]],
    ["黃竹坑", "黃竹坑（核心地段 / THE SOUTHSIDE）", "Wong Chuk Hang Hub", 22.2482, 114.1682, ["wong chuck hang", "wong chuk hang"]],
    ["海洋公園", "海洋公園（核心地段 / 正門）", "Ocean Park Entrance", 22.2484, 114.1743, ["ocean park"]],
    ["赤柱", "赤柱（核心地段 / 赤柱廣場）", "Stanley Plaza Hub", 22.2186, 114.2128, ["stanley"]],

    // New Territories & Lantau
    ["沙田", "沙田（核心地段 / 新城市廣場・沙田站）", "Sha Tin Core / New Town Plaza", 22.3827, 114.1875, ["sha tin", "shatin", "新城市"]],
    ["大圍", "大圍（核心地段 / 圍方・大圍站）", "Tai Wai / The Wai", 22.3730, 114.1786, ["tai wai", "圍方"]],
    ["馬鞍山", "馬鞍山（核心地段 / 新港城・馬鞍山站）", "Ma On Shan Core", 22.4248, 114.2316, ["ma on shan", "mos"]],
    ["烏溪沙", "烏溪沙（核心地段 / 烏溪沙站）", "Wu Kai Sha Hub", 22.4291, 114.2438, ["wu kai sha"]],
    ["火炭", "火炭（核心地段 / 火炭站）", "Fo Tan Hub", 22.3952, 114.1983, ["fo tan"]],
    ["大埔", "大埔（核心地段 / 大埔超級城・大埔墟）", "Tai Po Core", 22.4446, 114.1704, ["tai po", "大埔墟", "太和"]],
    ["粉嶺", "粉嶺（核心地段 / 粉嶺名都・粉嶺站）", "Fanling Hub", 22.4922, 114.1387, ["fanling"]],
    ["上水", "上水（核心地段 / 上水廣場・上水站）", "Sheung Shui Core", 22.5011, 114.1280, ["sheung shui"]],
    ["將軍澳", "將軍澳（核心地段 / PopCorn・將軍澳站）", "Tseung Kwan O / PopCorn", 22.3075, 114.2600, ["tseung kwan o", "tko", "popcorn"]],
    ["調景嶺", "調景嶺（核心地段 / 都會駅・調景嶺站）", "Tiu Keng Leng Hub", 22.3042, 114.2525, ["tiu keng leng"]],
    ["坑口", "坑口（核心地段 / 東港城・坑口站）", "Hang Hau / East Point City", 22.3157, 114.2644, ["hang hau", "東港城"]],
    ["寶琳", "寶琳（核心地段 / 新都城・寶琳站）", "Po Lam / MCP", 22.3225, 114.2581, ["po lam", "新都城"]],
    ["康城", "康城（核心地段 / The LOHAS 康城）", "LOHAS Park Core", 22.2957, 114.2688, ["lohas", "日出康城"]],
    ["西貢", "西貢（核心地段 / 西貢市中心・碼頭）", "Sai Kung Town Centre", 22.3826, 114.2738, ["sai kung"]],
    ["葵芳", "葵芳（核心地段 / 新都會廣場・葵芳站）", "Kwai Fong / Metroplaza", 22.3570, 114.1279, ["kwai fong", "新都會"]],
    ["葵興", "葵興（核心地段 / 葵興站）", "Kwai Hing Hub", 22.3633, 114.1312, ["kwai hing"]],
    ["荔景", "荔景（核心地段 / 荔景站）", "Lai King Hub / Station", 22.3484, 114.1261, ["lai king"]],
    ["瑪嘉烈醫院荔景大樓", "瑪嘉烈醫院荔景大樓（荔崗街10號・近浩景臺）", "PMH Lai King Building", 22.3480, 114.1310, ["荔景大樓", "lai king building", "pmh lkb", "瑪嘉烈荔景大樓", "荔崗街10號"]],
    ["瑪嘉烈醫院K座", "瑪嘉烈醫院 K座 / 主座（瑪嘉烈醫院道）", "PMH Block K / Main Block", 22.3424, 114.1342, ["k座", "block k", "瑪嘉烈k座", "瑪嘉烈醫院k座"]],
    ["瑪嘉烈醫院", "瑪嘉烈醫院（主座 / K座・瑪嘉烈醫院道）", "Princess Margaret Hospital", 22.3424, 114.1342, ["pmh", "princess margaret", "瑪嘉烈", "瑪嘉烈主座"]],
    ["荃灣", "荃灣（核心地段 / 荃灣廣場・荃灣站）", "Tsuen Wan Core", 22.3736, 114.1178, ["tsuen wan", "荃灣西", "如心"]],
    ["青衣", "青衣（核心地段 / 青衣城・青衣站）", "Tsing Yi / Maritime Square", 22.3585, 114.1069, ["tsing yi", "青衣城"]],
    ["元朗", "元朗（核心地段 / 形點・元朗站）", "Yuen Long Core / YOHO", 22.4461, 114.0352, ["yuen long", "yoho", "形點"]],
    ["天水圍", "天水圍（核心地段 / +WOO・天水圍站）", "Tin Shui Wai Core", 22.4480, 114.0041, ["tin shui wai"]],
    ["屯門", "屯門（核心地段 / 屯門市廣場・屯門站）", "Tuen Mun Core", 22.3929, 113.9768, ["tuen mun", "屯門市廣場"]],
    ["東涌", "東涌（核心地段 / 東薈城・東涌站）", "Tung Chung / Citygate", 22.2892, 113.9416, ["tung chung", "東薈城"]],
    ["機場", "香港國際機場（核心地段 / 一號客運大樓）", "HK International Airport T1", 22.3156, 113.9365, ["airport", "hkia", "赤鱲角"]],
    ["迪士尼", "香港迪士尼樂園（核心地段 / 正門）", "Hong Kong Disneyland", 22.3156, 114.0450, ["disneyland"]]
  ];

  // Clean spoken Cantonese phrases into a crisp place query
  function cleanSpokenPlace(raw) {
    return (raw || "")
      .replace(/[。，、！!？?,.]/g, "")
      .replace(/^(我要去|我想去|我想由|起點係|終點係|目的地係|由|從|去到|去|喺|在|搭車去|去返)/, "")
      .replace(/(嗰邊|附近|一帶|核心|中心地段|呀|啊|啦|呢|囉|嗎|好唔好|謝謝|唔該)+$/, "")
      .trim();
  }

  // Exact/core district lookup (prioritizes the busiest hub of a district)
  function matchCoreHubs(rawQuery) {
    const q = cleanSpokenPlace(rawQuery).toLowerCase();
    if (!q) return [];
    const exact = [];
    const partial = [];

    for (const [shortName, displayName, en, lat, lng, aliases] of CORE_HUBS) {
      const sLow = shortName.toLowerCase();
      const aliasHit = aliases.some(a => a.toLowerCase() === q);
      if (sLow === q || aliasHit) {
        exact.push({ name: displayName, en, sub: "核心熱門地段（最多人搜尋）", lat, lng, source: "核心地段", priority: 1 });
      } else if (
        sLow.includes(q) ||
        q.includes(sLow) ||
        displayName.toLowerCase().includes(q) ||
        en.toLowerCase().includes(q) ||
        aliases.some(a => a.toLowerCase().includes(q))
      ) {
        partial.push({ name: displayName, en, sub: "核心熱門地段", lat, lng, source: "核心地段", priority: 2 });
      }
    }
    return [...exact, ...partial].slice(0, 4);
  }

  // Web Speech API (Google Maps-style voice location input, Cantonese zh-HK)
  function startVoiceInput({ onResult, onStart, onEnd, onError }) {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      if (onError) onError("此瀏覽器暫不支援語音輸入，請直接輸入地點名稱。");
      return null;
    }

    const rec = new SpeechRecognition();
    rec.lang = "zh-HK";
    rec.interimResults = false;
    rec.maxAlternatives = 1;

    rec.onstart = () => onStart && onStart();
    rec.onend = () => onEnd && onEnd();
    rec.onerror = (e) => {
      const msg = e.error === "not-allowed"
        ? "未取得咪高峰權限，請於瀏覽器允許存取咪高峰。"
        : e.error === "no-speech"
          ? "聽唔到聲音，請再撳一次咪高峰講出地點（例如：美孚）。"
          : `語音辨識錯誤：${e.error}`;
      onError && onError(msg);
    };
    rec.onresult = (event) => {
      const transcript = event?.results?.[0]?.[0]?.transcript || "";
      const cleaned = cleanSpokenPlace(transcript);
      onResult && onResult(cleaned || transcript, transcript);
    };

    try {
      rec.start();
    } catch (err) {
      onError && onError("無法啟動咪高峰，請稍後再試。");
    }
    return rec;
  }

  window.HKPlaces = {
    CORE_HUBS,
    cleanSpokenPlace,
    matchCoreHubs,
    startVoiceInput
  };
})();
