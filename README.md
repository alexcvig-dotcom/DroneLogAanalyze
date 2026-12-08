# 無人機飛行 Log 分析器 / Drone Flight Log Analyzer

分析 ArduPilot 無人機的飛行紀錄，協助判定失事原因並提出改善建議。
Analyze ArduPilot flight logs to find the cause of a crash and suggest fixes.

**線上使用 / Use it online:** https://alexcvig-dotcom.github.io/DroneLogAanalyze/

> 所有解析都在瀏覽器內完成，Log 檔案不會上傳到任何伺服器。
> Everything runs in your browser. Log files are never uploaded.

## 支援格式 / Supported formats

| 格式 Format | 來源 Source |
|---|---|
| `.bin` (DataFlash) | 飛控 SD 卡，或 Mission Planner「下載 DataFlash Log」/ Flight controller SD card or Mission Planner DataFlash download |
| `.tlog` (MAVLink telemetry) | Mission Planner 自動儲存的遙測紀錄 / Telemetry log saved by Mission Planner |

## 開發進度 / Roadmap

- [x] **v0.1** 網頁骨架、`.bin` / `.tlog` 解析、飛行摘要、中英介面 / Web app skeleton, parsers, summary, bilingual UI
- [x] **v0.2** 飛行總覽圖表與軌跡地圖 / Charts and flight path map
- [x] **v0.3** 自動診斷：震動、電源、GPS/羅盤、EKF、馬達飽和、Failsafe / Automatic diagnosis
- [ ] **v1.0** PDF 報告匯出與正式發布 / PDF report export and release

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

## 授權 / License

MIT
