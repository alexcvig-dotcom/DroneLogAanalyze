# Changelog

本專案遵循 [語意化版本](https://semver.org/lang/zh-TW/)。 / This project follows [Semantic Versioning](https://semver.org/).

## [0.1.0] - Unreleased

### 新增 / Added
- 純前端網頁骨架，可部署至 GitHub Pages / Front-end only web app deployable to GitHub Pages
- DataFlash `.bin` 解析器（自描述 FMT 格式、損壞資料自動跳過） / DataFlash `.bin` parser (self-describing FMT, skips corrupt data)
- Mission Planner `.tlog` 解析器（MAVLink v1/v2、CRC 驗證、v2 截尾補零） / `.tlog` parser (MAVLink v1/v2, CRC check, v2 zero-truncation)
- 飛行摘要：機型、韌體、紀錄長度、開始時間、飛行模式變化、飛控訊息 / Flight summary: vehicle, firmware, duration, start time, mode changes, autopilot messages
- 繁體中文 / English 介面切換 / zh-TW and English UI
