# 使用說明 / User guide

網頁：https://alexcvig-dotcom.github.io/DroneLogAanalyze/

所有解析都在你的瀏覽器內完成，Log 不會上傳。 / Everything runs in your browser; logs are never uploaded.

---

## 1. 取得 Log 檔案 / Getting the log

### 飛控 SD 卡的 `.bin`（建議）/ DataFlash `.bin` from the SD card (recommended)

- **直接讀卡**：關機後取出飛控 SD 卡，檔案在 `APM/LOGS/` 資料夾，檔名像 `00000123.BIN`。失事那次通常是**編號最大**或**修改時間最接近失事時間**的檔案。
  **From the card**: power off, remove the SD card, look in `APM/LOGS/`. The crash is usually the highest-numbered file or the one closest to the crash time.
- **用 Mission Planner 下載**：連上飛控 → 左側「DataFlash Logs」→「Download DataFlash Log Via Mavlink」→ 選擇檔案。
  **With Mission Planner**: connect → DataFlash Logs → Download DataFlash Log Via Mavlink.

`.bin` 包含最完整的感測器資料（震動、IMU、EKF、馬達輸出），診斷最準確。
`.bin` has the most complete sensor data and gives the best diagnosis.

### Mission Planner 的 `.tlog` / Mission Planner `.tlog`

Mission Planner 連線時會自動記錄遙測，預設位置 `文件\Mission Planner\logs\<機型>\`。
`.tlog` 的資料頻率較低、欄位較少，適合在拿不到 SD 卡時使用（例如機體遺失）。
Mission Planner records telemetry automatically (default `Documents\Mission Planner\logs\<vehicle>\`). It has less data than `.bin`, useful when the SD card is not available.

### 建議的記錄參數 / Recommended logging parameters

| 參數 Parameter | 建議值 Value | 用途 Purpose |
|---|---|---|
| `LOG_BITMASK` | 預設值或更多（含 IMU、RCOUT、MOTBATT） / default or more | 震動、馬達、電池分析 / vibration, motors, battery |
| `LOG_DISARMED` | 0 | 避免記錄太多地面資料 / avoid long ground logs |
| `INS_LOG_BAT_MASK` | 1 | 需要 FFT 震動頻率分析時開啟 / enable for FFT vibration analysis |

---

## 2. 分析 / Analysing

1. 把檔案拖到網頁上，或按「選擇檔案」。 / Drop the file on the page or click "Choose file".
2. 47 MB 的 `.bin` 約 2 秒完成。 / A 47 MB `.bin` takes about 2 seconds.
3. 右上角可切換繁體中文 / English。 / Switch language at the top right.
4. 沒有 Log 時，可按首頁下方的展示範例按鈕（正常飛行、震動過大、馬達故障墜機、空中斷電、GPS 訊號遺失、羅盤干擾）。這些是程式模擬的飛行紀錄，用來示範各種診斷結果。 / Without a log, click a demo button on the home page (normal, vibration, motor failure, power loss, GPS loss, compass interference). These are simulated logs that show each kind of diagnosis.

## 3. 解讀結果 / Reading the results

### 自動診斷 / Automatic diagnosis

| 判定 Verdict | 意義 Meaning |
|---|---|
| 偵測到墜機或失控 / Crash or loss of control | 有墜機、失控、大角度傾斜或空中斷電的證據 / evidence of crash, loss of control, extreme tilt or mid-air power loss |
| 發現嚴重問題 / Serious problems | 有嚴重異常但沒有墜機 / critical findings without a crash |
| 有需要注意的項目 / Needs attention | 只有警告等級的發現 / warnings only |
| 未發現明顯異常 / No significant problems | 沒有發現問題 / nothing found |

- **最可能主因**：以失事時間點為基準，綜合嚴重程度與發生時間排序。失事**之前**的異常較可能是原因，**之後**的通常是結果（例如撞擊後電壓崩跌）。
  **Most likely cause** is ranked by severity and timing around the crash. Problems **before** the crash are likelier causes; those **after** are usually consequences.
- **信心程度**：高 = 有明確嚴重證據且遠高於其他因素；低 = 證據不足或多個因素接近。
  **Confidence**: high = clear critical evidence well ahead of other factors; low = weak or competing evidence.
- 標示「推論」的項目是在沒有直接證據時依經驗推測，例如多旋翼失控但感測器都正常時推測為動力系統故障。
  Items marked "Inferred" are educated guesses without direct evidence.
- 點任何時間可以跳到圖表的那一段，對照數據確認。 / Click any time to jump to that part of the charts.

### 常見判讀參考 / Quick reference

| 項目 Item | 正常 Normal | 注意 Caution | 危險 Danger |
|---|---|---|---|
| 震動 Vibration (m/s²) | < 30 | 30–60 | > 60 |
| 削波 Clipping | 0 | 偶發 occasional | 持續增加 increasing |
| 單電芯電壓 Cell voltage (V) | > 3.5 | 3.3–3.5 | < 3.3 |
| 衛星數 Satellites | ≥ 10 | 6–9 | < 6 |
| HDop | < 1.5 | 1.5–2.5 | > 2.5 |
| EKF 檢驗比值 EKF test ratio | < 0.5 | 0.5–1 | > 1 |
| 羅盤磁場變化 Mag field variation | < 25% | 25–35% | > 35% |

### 圖表操作 / Charts

- 拖曳選取範圍放大，雙擊還原，所有圖表同步。 / Drag to zoom, double-click to reset; all charts stay in sync.
- 藍色虛線 = 飛行模式切換，紅線 = 錯誤事件，綠線 = 解鎖/上鎖。 / Blue dashed = mode change, red = error, green = arm/disarm.
- 游標移動時，地圖上的藍點會顯示當時位置。 / The blue dot on the map follows the chart cursor.

### 3D 飛行路線模擬 / 3D flight replay

- 有 GPS 定位的 Log 會在地圖下方顯示 3D 航線。拖曳旋轉、滾輪縮放、右鍵平移。 / Logs with GPS show a 3D flight path below the map. Drag to rotate, scroll to zoom, right-drag to pan.
- 按 ▶ 播放：機體依 Log 的位置與 Roll/Pitch/Yaw 姿態重現飛行，紅色機臂是機頭方向。可調播放速度（1×–200×）。 / Press ▶ to replay the flight with the logged position and attitude; red arms mark the front. Speed 1×–200×.
- 航線可依高度、速度或飛行模式上色；高度差很小的長距離航線可把「高度放大」設為 2× 或 5×。 / Colour the path by altitude, speed or flight mode; use the altitude scale for long, flat flights.
- 勾選「鏡頭跟隨」讓視角跟著機體；按錯誤事件標籤可直接跳到該時間點。 / "Follow vehicle" keeps the camera on the aircraft; click an error chip to jump to it.
- 移動圖表游標時 3D 機體會同步移動；播放時地圖上的藍點也會跟著走。PDF 報告會附上目前的 3D 視角截圖。 / The chart cursor moves the 3D vehicle, playback moves the map dot, and the PDF report includes the current 3D view.
- 高度是相對起飛點的高度，沒有地形資料，因此地面是平的。 / Altitude is relative to home; there is no terrain, so the ground is flat.

### 震動頻譜（FFT）/ Vibration spectrum (FFT)

- 只分析飛行中（離地）的資料。最好的資料來源是 IMU 批次取樣：設定 `INS_LOG_BAT_MASK = 1` 後再飛一次。沒有批次取樣時改用一般 IMU 紀錄，但取樣率通常只有 25–400 Hz，看不到 50–300 Hz 的馬達噪聲。
  Only airborne data is used. Best source is IMU batch sampling (`INS_LOG_BAT_MASK = 1`); otherwise regular IMU messages are used, which are often too slow (25–400 Hz) to show motor noise at 50–300 Hz.
- 陀螺儀頻譜最重要：明顯的峰值通常是馬達/槳的轉速噪聲，2 倍、3 倍頻為諧波。灰色區塊是諧波陷波濾波器在懸停油門時的濾除範圍，峰值應落在灰色區塊內。
  The gyro spectrum matters most: peaks are usually motor/prop noise, with harmonics at 2× and 3×. Grey bands show the harmonic notch stop band at hover; peaks should fall inside them.
- `INS_LOG_BAT_OPT` 含 2 時記錄的是濾波後資料，峰值已被濾波器壓低，殘留的峰才是問題。
  With `INS_LOG_BAT_OPT` bit 2 the data is post-filter, so remaining peaks are what still gets through.
- 20 Hz 以下的突出峰值可能是 PID 振盪或機架剛性不足。
  A distinct peak below 20 Hz may be PID oscillation or a flexible frame.

## 4. 匯出 PDF 報告 / Exporting a PDF report

按頁面上方的「匯出 PDF 報告」，在列印視窗把目的地選為「另存為 PDF」。報告包含診斷結果、飛行摘要、軌跡圖、指標、所有發現與改善建議、時間軸圖表。如果先把圖表放大到某個時段，報告中的圖表也會是那個時段。

Click "Export PDF report" and choose "Save as PDF" in the print dialog. The report includes the diagnosis, summary, track, metrics, every finding with fixes, and the charts (at their current zoom).

## 5. 限制 / Limitations

自動診斷是依據 Log 數據與經驗規則的推論，請搭配圖表與實機檢查確認。準確度見 [validation.md](validation.md)。
The diagnosis is rule-based inference. Confirm with the charts and a physical inspection. See [validation.md](validation.md) for accuracy.
