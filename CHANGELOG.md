# Changelog

本專案遵循 [語意化版本](https://semver.org/lang/zh-TW/)。 / This project follows [Semantic Versioning](https://semver.org/).

## [1.3.0] - 2026-12-09

### 新增 / Added
- 3D 飛行路線模擬（Three.js）：航線依高度、速度或飛行模式上色，附地面投影與高度垂線；四軸機體模型依 Log 的位置與 Roll/Pitch/Yaw 播放飛行，可調速度（1×–200×）、高度放大、鏡頭跟隨，點錯誤事件可跳到該時間 / 3D flight replay: path coloured by altitude, speed or mode, quadcopter replaying logged position and attitude, speed 1×–200×, altitude scale, follow camera, jump to error events
- 3D 視圖與圖表游標、地圖同步；PDF 報告附 3D 視角截圖 / 3D view synced with the chart cursor and map; PDF report includes a 3D snapshot
- Three.js 只在有 GPS 軌跡時才載入，不影響首頁載入速度 / Three.js loads only when a GPS track exists

## [1.2.0] - 2026-12-09

### 新增 / Added
- 首頁內建 6 個展示範例，一鍵載入：正常飛行、震動過大、馬達故障墜機、空中斷電、GPS 訊號遺失、羅盤干擾 / 6 built-in demo logs on the home page: normal, vibration, motor failure, power loss, GPS loss, compass interference
- 範例為自行模擬產生的 ArduCopter DataFlash Log（`scripts/make-demo-logs.mjs`），無第三方授權問題 / Demos are self-generated simulated logs, free of third-party licenses
- 範例診斷結果的回歸測試 / Regression tests for the demo diagnoses

## [1.1.0] - 2026-12-09

### 變更 / Changed
- 程式標題改為「實踐大學 AI無人機中心」，頁首加入校徽，網站圖示改為校徽 / Title changed to Shih Chien University AI Drone Center, university logo in header and favicon
- 頁尾與 PDF 報告加入版權、設計者與版本資訊 / Copyright, designer and version in footer and PDF report

### 新增 / Added
- 震動頻譜（FFT）分析：使用 IMU 批次取樣（ISBH/ISBD）或一般 IMU 資料，顯示陀螺儀與加速度計的 X/Y/Z 頻譜、標出共振峰與陷波濾波器的濾除範圍 / Vibration spectrum (FFT) from IMU batch sampling or regular IMU data, with resonance peaks and notch stop bands
- 頻譜診斷：未啟用諧波陷波濾波器、陷波頻率與噪聲峰不符、低頻姿態振盪，並建議 INS_HNTCH_* 設定值（中英文）/ Spectrum findings with suggested INS_HNTCH_* values
- PDF 報告加入頻譜圖 / Spectrum charts in the PDF report

### 改善 / Improved
- 真實失事案例診斷準確度：Top-1 由 37% 提升到 53%、Top-3 由 56% 提升到 67%（43 份論壇 Log），模擬故障維持 70/70 / Real-crash accuracy top-1 37% → 53%, top-3 56% → 67%; SITL still 70/70
- 新增偵測：多顆羅盤方向不一致、EKF 不信任羅盤資料、姿態來回振盪（PID 過高） / New checks: compasses disagree, EKF rejecting compass, growing attitude oscillation
- 起飛後不久 Log 中斷也判為空中斷電 / Log ending right after take-off now counts as in-air power loss
- 新增 `scripts/eval-real.mjs` 可重現準確度驗證 / Reproducible accuracy script

### 修正 / Fixed
- 尚未載入檔案時不再顯示空的進度條 / Empty progress bar no longer shows before a file is loaded
- 飛控不量測 Vcc（數值為 0）時不再誤報供電異常 / No false board-power alarm when Vcc is not measured
- 墜機時間點不再被較早的重落地衝擊誤導 / Crash time no longer anchored on an earlier hard-landing spike

## [1.0.0] - 2026-12-08

第一個正式版本。 / First stable release.

### 新增 / Added
- 一鍵匯出 PDF 診斷報告（瀏覽器列印為 PDF，中文清晰可搜尋）：診斷結果、飛行摘要、軌跡圖、指標、所有發現與改善建議、時間軸圖表 / PDF report export via the browser's print to PDF
- 中英文使用說明 `docs/USAGE.md`：如何取得 Log、建議記錄參數、如何解讀結果 / Bilingual user guide
- 頁尾加入使用說明連結 / User guide link in the footer

## [0.3.0] - 2026-12-08

### 新增 / Added
- 自動診斷引擎，12 組規則：震動、IMU 一致性、電源、GPS、羅盤、EKF、氣壓計、動力系統、姿態控制、遙控/失效保護、墜機偵測、飛控硬體 / Diagnosis engine with 12 rule groups
- 推估最可能的失事主因與信心程度，並列出其他相關因素 / Most likely root cause with confidence and related factors
- 每項發現附中英文說明與改善建議，點擊時間可跳到圖表 / Bilingual explanation and fixes for every finding
- 驗證報告 `docs/validation.md`：模擬故障 70/70，真實論壇案例 Top-1 40%、Top-3 58% / Validation report

### 修正 / Fixed
- 舊版韌體（無時間戳的 EV/ERR 訊息）解析時不再出錯 / Old firmware logs without timestamps on EV/ERR no longer crash the analysis

## [0.2.0] - 2026-12-08

### 新增 / Added
- 飛行指標：解鎖飛行時間、最高高度、離起點最遠距離、飛行距離、最高地速、爬升/下降率、電壓、電流、耗電量、最少衛星數、最大震動、錯誤事件數 / Flight metrics
- 六組時間軸圖表：高度、姿態（實際 vs 期望）、電池、震動（含 30/60 警戒線）、GPS、馬達輸出；拖曳放大、雙擊還原、同步縮放與游標 / Six zoomable, synced timeline charts
- 圖表上標示飛行模式切換、解鎖/上鎖與錯誤事件 / Mode, arm and error markers on charts
- GPS 飛行軌跡地圖（衛星影像 / 街道圖），標示起點、終點與錯誤發生位置，游標與圖表同步 / Flight path map synced with the chart cursor
- 事件與錯誤列表（ERR / EV / STATUSTEXT），點擊時間可跳到圖表該時段 / Event list with click-to-zoom

## [0.1.0] - 2026-12-08

### 新增 / Added
- 純前端網頁骨架，可部署至 GitHub Pages / Front-end only web app deployable to GitHub Pages
- DataFlash `.bin` 解析器（自描述 FMT 格式、損壞資料自動跳過） / DataFlash `.bin` parser (self-describing FMT, skips corrupt data)
- Mission Planner `.tlog` 解析器（MAVLink v1/v2、CRC 驗證、v2 截尾補零） / `.tlog` parser (MAVLink v1/v2, CRC check, v2 zero-truncation)
- 飛行摘要：機型、韌體、紀錄長度、開始時間、飛行模式變化、飛控訊息 / Flight summary: vehicle, firmware, duration, start time, mode changes, autopilot messages
- 繁體中文 / English 介面切換 / zh-TW and English UI
