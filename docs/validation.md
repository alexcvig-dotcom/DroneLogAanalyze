# 診斷準確度驗證 / Diagnosis validation

最後更新 / Last updated: 2026-12-08 (v0.3.0)

驗證用的 Log 來自公開資料集 [BeastAyyG/ardupilot-log-diagnosis](https://github.com/BeastAyyG/ardupilot-log-diagnosis)，因授權因素未放入本儲存庫。
Logs come from the public dataset above and are not included in this repository.

- **Top-1**：「最可能主因」與標註相符 / the reported most likely cause matches the label
- **Top-3**：標註出現在前三名可能原因中 / the label is among the top three candidate causes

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

| 標註 Label | 數量 n | Top-1 | Top-3 |
|---|---|---|---|
| 震動過大 vibration_high | 10 | 3 | 7 |
| 羅盤干擾 compass_interference | 11 | 3 | 5 |
| 馬達/動力 motor_imbalance | 7 | 3 | 4 |
| 電源不穩 power_instability | 5 | 3 | 3 |
| EKF 失效 ekf_failure | 4 | 4 | 4 |
| 遙控失效 rc_failsafe | 3 | 1 | 2 |
| PID 調參 pid_tuning_issue | 2 | 0 | 0 |
| GPS 品質 gps_quality_poor | 1 | 0 | 0 |
| **合計 Total** | **43** | **17 (40%)** | **25 (58%)** |

## 已知限制 / Known limitations

- 模擬故障的訊號很明確，真實案例的準確度較低，請把結果當成調查方向而不是定論。
  Simulated faults are clear-cut; real cases are harder. Treat the result as a lead, not a verdict.
- 羅盤干擾與震動在真實 Log 中常與其他問題同時出現，容易被排到第二、三名。
  Compass interference and vibration often co-occur with other problems and end up ranked 2nd or 3rd.
- PID 調參問題目前只用姿態追蹤誤差判斷，尚未分析振盪頻率。
  PID tuning is judged only from attitude tracking error; oscillation frequency is not analysed yet.
- 極舊的韌體（例如 3.2）部分訊息沒有時間戳，事件時間無法判定。
  Very old firmware (e.g. 3.2) lacks timestamps on some messages, so event times are unknown.
