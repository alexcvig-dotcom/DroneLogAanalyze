# Changelog

本專案遵循 [語意化版本](https://semver.org/lang/zh-TW/)。 / This project follows [Semantic Versioning](https://semver.org/).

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
