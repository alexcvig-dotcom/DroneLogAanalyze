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
  },
};

const STORAGE_KEY = 'dla.lang';
let lang = localStorage.getItem(STORAGE_KEY) || 'zh-TW';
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
