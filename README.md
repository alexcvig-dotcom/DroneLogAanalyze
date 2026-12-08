# 實踐大學 AI無人機中心｜ArduPilot 飛行 Log 失事分析器

Shih Chien University AI Drone Center · ArduPilot flight log crash analyzer

分析 ArduPilot 無人機的飛行紀錄，協助判定失事原因並提出改善建議。
Analyze ArduPilot flight logs to find the cause of a crash and suggest fixes.

**線上使用 / Use it online:** https://alexcvig-dotcom.github.io/DroneLogAanalyze/

> 所有解析都在瀏覽器內完成，Log 檔案不會上傳到任何伺服器。
> Everything runs in your browser. Log files are never uploaded.

## 功能 / Features

- 解析飛控 SD 卡 `.bin` 與 Mission Planner `.tlog` / Parses `.bin` and `.tlog`
- 自動診斷失事主因：震動、IMU、電源、GPS、羅盤、EKF、氣壓計、動力系統、姿態控制、遙控/失效保護、墜機、飛控硬體，附中英文改善建議 / Automatic root-cause diagnosis with fixes
- 飛行指標、可同步縮放的時間軸圖表、GPS 軌跡地圖 / Metrics, synced charts, flight path map
- 震動 FFT 頻譜：找出共振頻率並建議諧波陷波濾波器設定 / Vibration FFT spectrum with harmonic notch suggestions
- 匯出 PDF 診斷報告 / PDF report export
- 繁體中文 / English

使用方式請見 **[使用說明 User guide](docs/USAGE.md)**。

## 支援格式 / Supported formats

| 格式 Format | 來源 Source |
|---|---|
| `.bin` (DataFlash) | 飛控 SD 卡，或 Mission Planner「下載 DataFlash Log」/ Flight controller SD card or Mission Planner DataFlash download |
| `.tlog` (MAVLink telemetry) | Mission Planner 自動儲存的遙測紀錄 / Telemetry log saved by Mission Planner |

## 開發進度 / Roadmap

- [x] **v0.1** 網頁骨架、`.bin` / `.tlog` 解析、飛行摘要、中英介面 / Web app skeleton, parsers, summary, bilingual UI
- [x] **v0.2** 飛行總覽圖表與軌跡地圖 / Charts and flight path map
- [x] **v0.3** 自動診斷：震動、電源、GPS/羅盤、EKF、馬達飽和、Failsafe / Automatic diagnosis
- [x] **v1.0** PDF 報告匯出與正式發布 / PDF report export and release

診斷準確度請見 [docs/validation.md](docs/validation.md)。 / See [docs/validation.md](docs/validation.md) for diagnosis accuracy.

## 本機開發 / Local development

```bash
npm install
npm run dev      # 開發伺服器 / dev server
npm test         # 單元測試 / unit tests
npm run build    # 產生 dist/ / production build
```

推送到 `main` 後，GitHub Actions 會自動測試並部署到 GitHub Pages。
Pushing to `main` runs the tests and deploys to GitHub Pages via GitHub Actions.

### 更新 MAVLink 訊息定義 / Updating MAVLink definitions

`src/parsers/mavlink-defs.json` 由 ArduPilot MAVLink XML 產生：
`src/parsers/mavlink-defs.json` is generated from the ArduPilot MAVLink XML dialect:

```bash
# 下載 https://github.com/ArduPilot/mavlink/tree/master/message_definitions/v1.0 的 XML 到某資料夾
npm run gen:mavlink -- /path/to/xml > src/parsers/mavlink-defs.json
```

## 版權 / Copyright

© 2026 實踐大學 AI無人機中心 · 設計者：七海哉太

程式碼以 MIT 授權釋出。校徽與校名為實踐大學所有，不在 MIT 授權範圍內。
Code is MIT licensed. The Shih Chien University name and logo belong to the university and are not covered by the MIT license.
