# 診斷準確度驗證 / Diagnosis validation

最後更新 / Last updated: 2026-12-08（診斷準確度調整 / accuracy tuning）

驗證用的 Log 來自公開資料集 [BeastAyyG/ardupilot-log-diagnosis](https://github.com/BeastAyyG/ardupilot-log-diagnosis)，因授權因素未放入本儲存庫。
Logs come from the public dataset above and are not included in this repository.

- **Top-1**：「最可能主因」與標註相符 / the reported most likely cause matches the label
- **Top-3**：標註出現在前三名可能原因中 / the label is among the top three candidate causes

重跑方式 / How to reproduce（先下載資料集 / download the dataset first）：

```bash
node scripts/eval-real.mjs <dataset>/data/clean_imports/basic_dataset/dataset <dataset>/data/clean_imports/basic_dataset/ground_truth.json --sitl
node scripts/eval-real.mjs <log-dir> <dataset>/data/kaggle_backups/ardupilot-master-log-pool-v2/ground_truth.json --verbose
```

真實 Log 存在 Git LFS，可從 `https://media.githubusercontent.com/media/BeastAyyG/ardupilot-log-diagnosis/main/data/kaggle_backups/ardupilot-master-log-pool-v2/<檔名>` 下載。45 份中有 2 份無法下載，所以是 43 份。
The real logs are stored in Git LFS; 2 of the 45 could not be downloaded, leaving 43.

## 模擬故障（SITL 注入故障）/ Simulated failures (SITL fault injection)

ArduCopter 4.3 SITL，每類 10 份，故障類型已知。 / 10 logs per class with a known injected fault.

| 故障 Fault | 預期分類 Expected | Top-1 | Top-3 |
|---|---|---|---|
| GPS | GPS | 10/10 | 10/10 |
| 羅盤 Compass | Compass | 10/10 | 10/10 |
| 陀螺儀 Gyro | IMU | 10/10 | 10/10 |
| 加速度計 Accelerometer | IMU | 10/10 | 10/10 |
| 氣壓計 Barometer | Barometer | 10/10 | 10/10 |
| 遙控訊號 RC | RC link | 10/10 | 10/10 |
| 無故障 No failure | 無嚴重問題 No critical issue | 10/10 | 10/10 |
| **合計 Total** | | **70/70** | **70/70** |

## 真實飛行（ArduPilot 論壇案例）/ Real flights (ArduPilot forum cases)

標籤來自論壇討論，品質參差，部分 Log 同時有多種問題。 / Labels come from forum threads, vary in quality, and several logs have more than one problem.

| 標註 Label | 數量 n | 調整前 Top-1 Before | 調整後 Top-1 After | 調整前 Top-3 Before | 調整後 Top-3 After |
|---|---|---|---|---|---|
| 羅盤干擾 compass_interference | 11 | 3 | **6** | 5 | **6** |
| 震動過大 vibration_high | 10 | 3 | 3 | 7 | 7 |
| 馬達/動力 motor_imbalance | 7 | 3 | 3 | 4 | 4 |
| 電源不穩 power_instability | 5 | 3 | **4** | 3 | **4** |
| EKF 失效 ekf_failure | 4 | 3 | **4** | 3 | **4** |
| 遙控失效 rc_failsafe | 3 | 1 | **2** | 2 | 2 |
| PID 調參 pid_tuning_issue | 2 | 0 | **1** | 0 | **2** |
| GPS 品質 gps_quality_poor | 1 | 0 | 0 | 0 | 0 |
| **合計 Total** | **43** | **16 (37%)** | **23 (53%)** | **24 (56%)** | **29 (67%)** |

「調整前」是用新的評估腳本重跑 v1.0.0 的結果（16/43）；v0.3.0 文件記載的 17/43 是用當時的臨時腳本算的，差 1 份來自計分方式（沒有結論時算「無」而不是排名第一的類別）。
"Before" is v1.0.0 re-measured with the committed script (16/43). The 17/43 in the v0.3.0 notes came from an ad-hoc script that scored a no-verdict log by its top-ranked category.

### 這次調整了什麼 / What changed

| 調整 Change | 理由 Reason | 影響 Effect |
|---|---|---|
| EKF 羅盤檢驗比值（SM）持續偏高時歸類為羅盤問題（需有其他羅盤證據佐證） / EKF compass test ratio (SM) blamed on the compass when another compass finding agrees | SM 是羅盤與航向估計不一致，不是 EKF 本身故障 / SM measures compass vs heading disagreement | 羅盤 +2 |
| 新增「多顆羅盤方向不一致」：兩顆羅盤磁場向量夾角中位數 ≥ 25°（≥ 45° 為嚴重，與 ArduPilot 起飛前檢查一致） / New two-compass angle check (45° matches ArduPilot pre-arm) | 內外羅盤互相矛盾是論壇最常見的羅盤干擾證據 / A common forum diagnosis | 羅盤 +1 |
| 修正：`POWR.Vcc = 0` 代表沒有量測，不再判為飛控供電異常 / Fix: Vcc = 0 means not measured | 部分飛控與固定翼不量 Vcc，原本誤報嚴重電源問題 / False critical on boards without Vcc sensing | 遙控 +1 |
| 起飛後不久 Log 中斷（已離地、油門仍開）也判為空中斷電/重開機 / Log ending right after take-off counts as an in-air brownout | 原本要求高度 > 3 m，漏掉低空重開機 / Previously required > 3 m altitude | 電源 +1 |
| 墜機時間點優先採用「偵測到墜機/失控/空中中斷」，單一 IMU 衝擊尖峰只在沒有其他證據時使用 / Prefer a detected crash over an earlier impact spike | 早先的重落地會把時間點錯放在別次飛行 / A hard landing earlier in the log misplaced the crash | 電源維持正確 |
| EKF 切換主感測器（lane switch）歸類為 EKF / EKF lane switch counted as EKF | 這是 EKF 事件，IMU 故障另有專門的不一致檢查 / IMU faults have their own consistency check | EKF +1 |
| 新增「姿態來回振盪」：誤差正負交替 ≥ 6 個半週期、先小後大 → PID 增益過高 / New growing-oscillation detector | 原本只看追蹤誤差大小，無法分辨調參問題 / Tracking error alone couldn't spot tuning problems | PID +1 |

模擬故障（SITL）維持 70/70。合併震動頻譜分析後，頻譜的低頻振盪發現讓另一份 PID 案例進入前三名（Top-3 28 → 29）。 / SITL stays at 70/70. With the vibration spectrum merged, its low-frequency oscillation finding puts one more PID case in the top three (top-3 28 → 29).

### 未參與調參的 Log / Logs not used for tuning

同一資料集另有 5 份標為 mechanical_failure 的 Log（`background_expert_01`），調參時沒有看過：調整前後都是 Top-1 1/5。其中 4 份來自同一位使用者的固定翼慣性導航測試，標註本身可疑。樣本太少，只能說明這次調整沒有讓沒看過的 Log 變差，不能證明準確度會一樣提升。
Five more logs labelled mechanical_failure were held out: 1/5 both before and after. Four come from one user's fixed-wing dead-reckoning test and the label is doubtful. The sample is too small to show a gain; it only shows no regression.

**請注意 / Caveat**：上表 43 份 Log 同時用來找問題和驗證，所以 53% 是偏樂觀的數字。每條調整都有 ArduPilot 文件或物理上的理由，而不是針對單一檔案寫死，但真實準確度可能較低。
The 43 logs were used both to find problems and to measure, so 53% is optimistic. Each change is grounded in ArduPilot behaviour rather than tuned to a single file, but real-world accuracy may be lower.

## 已知限制 / Known limitations

- 模擬故障的訊號很明確，真實案例的準確度較低，請把結果當成調查方向而不是定論。
  Simulated faults are clear-cut; real cases are harder. Treat the result as a lead, not a verdict.
- 羅盤干擾與震動在真實 Log 中常與其他問題同時出現，容易被排到第二、三名。
  Compass interference and vibration often co-occur with other problems and end up ranked 2nd or 3rd.
- PID 振盪偵測只用 ATT 訊息（約 10 Hz），高頻振盪（> 5 Hz）要等震動頻譜分析。
  Oscillation detection uses ATT (~10 Hz); faster oscillations (> 5 Hz) need spectral analysis.
- 資料集標註雜訊很大：同一份 Log 在不同版本的標註裡可能是「機械故障」或「羅盤干擾」。
  Labels are noisy: the same log is labelled mechanical failure in one version and compass interference in another.
- 極舊的韌體（例如 3.2）部分訊息沒有時間戳，事件時間無法判定。
  Very old firmware (e.g. 3.2) lacks timestamps on some messages, so event times are unknown.
