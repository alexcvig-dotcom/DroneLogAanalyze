// Minimal i18n: Traditional Chinese (default) and English.

const DICT = {
  'zh-TW': {
    'app.title': '無人機飛行 Log 分析器',
    'app.subtitle': 'ArduPilot 飛行紀錄失事分析工具',
    'app.privacy': '所有解析都在你的瀏覽器內完成，Log 檔案不會上傳到任何伺服器。',
    'drop.title': '拖放 Log 檔案到這裡',
    'drop.hint': '支援飛控 SD 卡的 .bin（DataFlash）與 Mission Planner 的 .tlog',
    'drop.button': '選擇檔案',
    'status.reading': '讀取檔案中…',
    'status.parsing': '解析中… {pct}%',
    'status.done': '解析完成，用時 {sec} 秒',
    'error.unsupported': '無法辨識的檔案格式，請選擇 .bin 或 .tlog 檔案。',
    'error.generic': '解析失敗：{msg}',
    'error.empty': '檔案中找不到可解析的紀錄。',
    'summary.title': '飛行摘要',
    'summary.file': '檔案',
    'summary.format': '格式',
    'summary.vehicle': '機型',
    'summary.firmware': '韌體',
    'summary.duration': '紀錄長度',
    'summary.start': '開始時間',
    'summary.records': '紀錄筆數',
    'summary.params': '參數數量',
    'summary.skipped': '略過的損壞位元組',
    'summary.badcrc': 'CRC 錯誤封包',
    'vehicle.copter': '多旋翼 (Copter)',
    'vehicle.plane': '固定翼 / VTOL (Plane)',
    'vehicle.rover': '車 / 船 (Rover)',
    'vehicle.sub': '水下載具 (Sub)',
    'vehicle.unknown': '未知',
    'modes.title': '飛行模式變化',
    'texts.title': '飛控訊息',
    'types.title': '紀錄訊息類型',
    'types.name': '名稱',
    'types.count': '筆數',
    'types.fields': '欄位',
    'col.time': '時間',
    'col.mode': '模式',
    'col.message': '訊息',
    'none': '無',
    'footer.source': '原始碼',
    'metrics.title': '飛行指標',
    'm.flightTime': '解鎖飛行時間',
    'm.maxAlt': '最高高度',
    'm.maxDist': '離起點最遠',
    'm.pathLen': '飛行距離',
    'm.maxSpeed': '最高地速',
    'm.maxClimb': '最大爬升 / 下降率',
    'm.volt': '電壓（起始 → 最低）',
    'm.maxCurr': '最大電流',
    'm.mah': '耗電量',
    'm.minSats': '最少衛星數',
    'm.maxVibe': '最大震動',
    'm.errors': '錯誤事件',
    'map.title': '飛行軌跡',
    'map.satellite': '衛星影像',
    'map.street': '街道地圖',
    'map.start': '起點',
    'map.end': '終點',
    'map.note': '地圖底圖由 Esri / OpenStreetMap 提供，Log 資料不會傳出。',
    'charts.title': '時間軸圖表',
    'charts.hint': '在圖上拖曳可放大時間範圍，雙擊還原。所有圖表同步縮放。',
    'chart.alt': '高度與爬升率',
    'chart.att': '姿態（實際 vs 期望）',
    'chart.power': '電池電壓與電流',
    'chart.vibe': '震動（虛線：30 注意 / 60 危險）',
    'chart.gps': 'GPS 衛星數與 HDop',
    'chart.motors': '馬達 / 伺服輸出',
    's.alt': '高度',
    's.altTarget': '目標高度',
    's.climb': '爬升率',
    's.roll': '橫滾',
    's.desRoll': '期望橫滾',
    's.pitch': '俯仰',
    's.desPitch': '期望俯仰',
    's.volt': '電壓',
    's.curr': '電流',
    's.clip': '削波次數',
    's.sats': '衛星數',
    's.out': '輸出',
    'events.title': '事件與錯誤',
    'col.event': '事件',
  },
  en: {
    'app.title': 'Drone Flight Log Analyzer',
    'app.subtitle': 'Crash analysis for ArduPilot flight logs',
    'app.privacy': 'Everything is parsed inside your browser. Log files are never uploaded.',
    'drop.title': 'Drop a log file here',
    'drop.hint': 'Supports DataFlash .bin from the flight controller SD card and Mission Planner .tlog',
    'drop.button': 'Choose file',
    'status.reading': 'Reading file…',
    'status.parsing': 'Parsing… {pct}%',
    'status.done': 'Parsed in {sec} s',
    'error.unsupported': 'Unrecognized file format. Please choose a .bin or .tlog file.',
    'error.generic': 'Parse failed: {msg}',
    'error.empty': 'No readable records found in this file.',
    'summary.title': 'Flight summary',
    'summary.file': 'File',
    'summary.format': 'Format',
    'summary.vehicle': 'Vehicle',
    'summary.firmware': 'Firmware',
    'summary.duration': 'Log length',
    'summary.start': 'Start time',
    'summary.records': 'Records',
    'summary.params': 'Parameters',
    'summary.skipped': 'Skipped corrupt bytes',
    'summary.badcrc': 'Packets with bad CRC',
    'vehicle.copter': 'Multirotor (Copter)',
    'vehicle.plane': 'Fixed wing / VTOL (Plane)',
    'vehicle.rover': 'Rover / Boat',
    'vehicle.sub': 'Submarine (Sub)',
    'vehicle.unknown': 'Unknown',
    'modes.title': 'Flight mode changes',
    'texts.title': 'Autopilot messages',
    'types.title': 'Logged message types',
    'types.name': 'Name',
    'types.count': 'Count',
    'types.fields': 'Fields',
    'col.time': 'Time',
    'col.mode': 'Mode',
    'col.message': 'Message',
    'none': 'None',
    'footer.source': 'Source code',
    'metrics.title': 'Flight metrics',
    'm.flightTime': 'Armed time',
    'm.maxAlt': 'Max altitude',
    'm.maxDist': 'Max distance from start',
    'm.pathLen': 'Distance flown',
    'm.maxSpeed': 'Max ground speed',
    'm.maxClimb': 'Max climb / sink rate',
    'm.volt': 'Voltage (start → min)',
    'm.maxCurr': 'Max current',
    'm.mah': 'Consumed',
    'm.minSats': 'Min satellites',
    'm.maxVibe': 'Max vibration',
    'm.errors': 'Error events',
    'map.title': 'Flight path',
    'map.satellite': 'Satellite',
    'map.street': 'Street map',
    'map.start': 'Start',
    'map.end': 'End',
    'map.note': 'Map tiles from Esri / OpenStreetMap. Log data is not sent anywhere.',
    'charts.title': 'Timeline charts',
    'charts.hint': 'Drag on a chart to zoom in, double-click to reset. All charts zoom together.',
    'chart.alt': 'Altitude and climb rate',
    'chart.att': 'Attitude (actual vs desired)',
    'chart.power': 'Battery voltage and current',
    'chart.vibe': 'Vibration (dashed: 30 caution / 60 danger)',
    'chart.gps': 'GPS satellites and HDop',
    'chart.motors': 'Motor / servo outputs',
    's.alt': 'Altitude',
    's.altTarget': 'Target alt',
    's.climb': 'Climb rate',
    's.roll': 'Roll',
    's.desRoll': 'Desired roll',
    's.pitch': 'Pitch',
    's.desPitch': 'Desired pitch',
    's.volt': 'Voltage',
    's.curr': 'Current',
    's.clip': 'Clipping',
    's.sats': 'Satellites',
    's.out': 'Out',
    'events.title': 'Events and errors',
    'col.event': 'Event',
  },
};

const STORAGE_KEY = 'dla.lang';
let lang = (typeof localStorage !== 'undefined' && localStorage.getItem(STORAGE_KEY)) || 'zh-TW';
const listeners = new Set();

export function t(key, vars = {}) {
  const s = DICT[lang]?.[key] ?? DICT['zh-TW'][key] ?? key;
  return s.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? vars[k] : `{${k}}`));
}

export function getLang() {
  return lang;
}

export function setLang(l) {
  if (!DICT[l]) return;
  lang = l;
  localStorage.setItem(STORAGE_KEY, l);
  document.documentElement.lang = l;
  applyStatic();
  listeners.forEach((fn) => fn(l));
}

export function onLangChange(fn) {
  listeners.add(fn);
}

/** Fill every element that has data-i18n="key". */
export function applyStatic(root = document) {
  root.querySelectorAll('[data-i18n]').forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  document.title = t('app.title');
}

export const LANGS = { 'zh-TW': '繁體中文', en: 'English' };
