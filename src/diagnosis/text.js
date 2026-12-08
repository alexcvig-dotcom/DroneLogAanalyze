// Explanations and fixes for every finding id, in Traditional Chinese and English.
// detail strings use {var} placeholders filled from finding.vars.

import { SPECTRUM_TEXT } from './spectrum-text.js';

export const CATEGORY = {
  vibration: { zh: '震動', en: 'Vibration' },
  imu: { zh: 'IMU 感測器', en: 'IMU sensors' },
  power: { zh: '電源', en: 'Power' },
  gps: { zh: 'GPS', en: 'GPS' },
  compass: { zh: '羅盤', en: 'Compass' },
  ekf: { zh: 'EKF 姿態估計', en: 'EKF estimator' },
  baro: { zh: '氣壓計', en: 'Barometer' },
  motors: { zh: '動力系統（馬達/電變/槳）', en: 'Propulsion (motors/ESC/props)' },
  control: { zh: '姿態控制', en: 'Attitude control' },
  rc: { zh: '遙控訊號', en: 'RC link' },
  failsafe: { zh: '失效保護', en: 'Failsafe' },
  crash: { zh: '墜機', en: 'Crash' },
  hardware: { zh: '飛控硬體', en: 'Flight controller' },
  unknown: { zh: '無法判定', en: 'Undetermined' },
};

export const VERDICT = {
  crash: { zh: '偵測到墜機或失控', en: 'Crash or loss of control detected' },
  issues: { zh: '發現嚴重問題，但未偵測到墜機', en: 'Serious problems found, no crash detected' },
  warnings: { zh: '有需要注意的項目', en: 'Some items need attention' },
  healthy: { zh: '未發現明顯異常', en: 'No significant problems found' },
};

export const CONFIDENCE = {
  high: { zh: '高', en: 'High' },
  medium: { zh: '中', en: 'Medium' },
  low: { zh: '低', en: 'Low' },
};

export const SEVERITY = {
  critical: { zh: '嚴重', en: 'Critical' },
  warning: { zh: '注意', en: 'Warning' },
  info: { zh: '資訊', en: 'Info' },
};

const VIBE_FIX = {
  zh: ['檢查螺旋槳是否損傷或不平衡，必要時更換並做動平衡', '飛控使用減震座或減震泡棉，避免與機架硬接觸', '鎖緊機架、馬達座與手臂，檢查是否有鬆動或裂痕', '確認馬達軸承正常、無異音', '設定諧波陷波濾波器（INS_HNTCH_*），並以 FFT 確認噪聲頻率'],
  en: ['Check props for damage or imbalance; replace and balance them', 'Soft-mount the flight controller (dampers or foam)', 'Tighten frame, arms and motor mounts; look for cracks', 'Check motor bearings for roughness or noise', 'Set up the harmonic notch filter (INS_HNTCH_*) and verify noise with FFT'],
};
const GPS_FIX = {
  zh: ['GPS 天線遠離電源線、電變、圖傳與其他天線，最好架高', '起飛前等待衛星數 ≥ 10、HDop < 1.5', '檢查 GPS 接線與接頭是否鬆動', '避免在高樓、樹林或強電磁干擾環境飛行'],
  en: ['Mount the GPS high and away from power wires, ESCs, video TX and antennas', 'Wait for 10+ satellites and HDop < 1.5 before take-off', 'Check GPS cable and connector', 'Avoid flying near tall buildings, trees or strong interference'],
};
const COMPASS_FIX = {
  zh: ['在空曠處重新做羅盤校正', '執行 CompassMot 校正電流干擾', '把 GPS/羅盤模組架高，遠離電源線與馬達', '若內建羅盤受干擾，改用外接羅盤並停用內建（COMPASS_USE2/3）', '確認羅盤方向參數（COMPASS_ORIENT）正確'],
  en: ['Redo compass calibration in an open area', 'Run CompassMot to compensate current interference', 'Raise the GPS/compass mast away from power wires and motors', 'Disable an affected internal compass and use the external one (COMPASS_USE2/3)', 'Check COMPASS_ORIENT matches the mounting'],
};
const POWER_FIX = {
  zh: ['檢查電池健康度（內阻、容量），老化電池在大電流下壓降嚴重', '確認電池 C 數足以應付最大電流', '檢查 XT60/XT90 接頭、焊點與電源線是否鬆脫或過熱', '設定電池失效保護（BATT_LOW_VOLT、BATT_CRT_VOLT、BATT_FS_*）', '縮短飛行時間，留 20–30% 電量'],
  en: ['Check battery health (internal resistance, capacity); worn packs sag under load', 'Make sure the battery C rating covers the peak current', 'Check XT60/XT90 connectors, solder joints and power leads', 'Set battery failsafe (BATT_LOW_VOLT, BATT_CRT_VOLT, BATT_FS_*)', 'Shorten flights and land with 20–30% remaining'],
};
const MOTOR_FIX = {
  zh: ['檢查該馬達與螺旋槳：槳是否鬆脫、破損，馬達是否卡頓或過熱', '檢查電變（ESC）是否過熱、燒毀或失步（desync）', '確認馬達與手臂沒有歪斜或扭轉', '檢查重心是否偏移、載重是否過大', '確認馬達轉向與槳的正反槳安裝正確'],
  en: ['Inspect that motor and prop: loose or broken prop, rough or hot motor', 'Check the ESC for overheating, damage or desync', 'Make sure motors and arms are not bent or twisted', 'Check the centre of gravity and payload weight', 'Confirm motor direction and prop orientation'],
};
const EKF_FIX = {
  zh: ['先排除 GPS、羅盤、IMU 與震動問題，EKF 異常通常是這些感測器造成的', '檢查感測器安裝位置參數（EK3_*、GPS_POS*、INS_POS*）', '必要時重新校正加速度計與羅盤'],
  en: ['Rule out GPS, compass, IMU and vibration first; EKF problems usually come from them', 'Check sensor position parameters (EK3_*, GPS_POS*, INS_POS*)', 'Recalibrate accelerometers and compass if needed'],
};
const RC_FIX = {
  zh: ['檢查接收機天線方向與位置，避免被碳纖維或電池遮擋', '確認遙控器電量與通訊距離', '確認 RC 失效保護設定（FS_THR_ENABLE、FS_THR_VALUE），並在地面測試', '考慮使用長距離或雙接收機系統'],
  en: ['Check receiver antenna placement; keep them clear of carbon and batteries', 'Check transmitter battery and range', 'Verify RC failsafe settings (FS_THR_ENABLE, FS_THR_VALUE) and test on the ground', 'Consider a long-range or diversity receiver'],
};

export const TEXT = {
  vibe_high: {
    zh: { title: '震動過大', detail: '飛行中震動超過 60 m/s² 的危險值約 {secs} 秒，峰值約 {peak} m/s²。過大的震動會讓飛控算錯高度與位置，造成忽高忽低或失控。', fixes: VIBE_FIX.zh },
    en: { title: 'Excessive vibration', detail: 'Vibration exceeded the 60 m/s² danger level for about {secs} s (peak about {peak} m/s²). High vibration corrupts altitude and position estimates and can cause loss of control.', fixes: VIBE_FIX.en },
  },
  vibe_elevated: {
    zh: { title: '震動偏高', detail: '飛行中震動超過 30 m/s² 約 {secs} 秒，峰值約 {peak} m/s²。建議在問題惡化前處理。', fixes: VIBE_FIX.zh },
    en: { title: 'Elevated vibration', detail: 'Vibration was above 30 m/s² for about {secs} s (peak about {peak} m/s²). Worth fixing before it gets worse.', fixes: VIBE_FIX.en },
  },
  clipping: {
    zh: { title: '加速度計削波', detail: '飛行中加速度計削波（超出量程）{n} 次。削波代表震動已大到感測器無法量測，會直接影響姿態與高度估計。', fixes: VIBE_FIX.zh },
    en: { title: 'Accelerometer clipping', detail: 'The accelerometer clipped (went out of range) {n} times in flight, meaning vibration was too strong to measure. This directly degrades attitude and altitude estimates.', fixes: VIBE_FIX.en },
  },
  vibe_failsafe: {
    zh: { title: '震動失效保護啟動', detail: '飛控偵測到震動過大，啟動了震動補償（Vibration compensation）。', fixes: VIBE_FIX.zh },
    en: { title: 'Vibration failsafe triggered', detail: 'The autopilot detected excessive vibration and switched on vibration compensation.', fixes: VIBE_FIX.en },
  },
  vibe_failsafe_lowvibe: {
    zh: { title: '震動保護啟動，但實測震動不高', detail: '飛控啟動了震動補償，但記錄到的震動值並不高。這通常代表 IMU 感測器本身異常，而不是真的震動。', fixes: ['比對各 IMU 的加速度與陀螺儀數據是否一致', '重新校正加速度計，若持續異常請更換飛控', '檢查飛控是否受熱或受潮'] },
    en: { title: 'Vibration failsafe with low measured vibration', detail: 'Vibration compensation was triggered although measured vibration stayed low. This usually points to a faulty IMU rather than real vibration.', fixes: ['Compare accel and gyro data between IMUs', 'Recalibrate accelerometers; replace the flight controller if it persists', 'Check the flight controller for heat or moisture'] },
  },
  imu_gyro_mismatch: {
    zh: { title: '陀螺儀數據不一致', detail: '兩個 IMU 的陀螺儀讀值（{axis}）相差達 {peak} rad/s，持續 {secs} 秒。代表其中一個陀螺儀故障或受干擾。', fixes: ['檢查飛控是否受撞擊、過熱', '停用異常的 IMU（INS_USE2/INS_USE3）或更換飛控', '重新做加速度計與陀螺儀校正'] },
    en: { title: 'Gyro disagreement between IMUs', detail: 'Gyro readings ({axis}) of the two IMUs differed by up to {peak} rad/s for {secs} s, so one gyro is faulty or disturbed.', fixes: ['Check the flight controller for impact damage or overheating', 'Disable the bad IMU (INS_USE2/INS_USE3) or replace the flight controller', 'Recalibrate accelerometers and gyros'] },
  },
  imu_accel_mismatch: {
    zh: { title: '加速度計數據不一致', detail: '兩個 IMU 的加速度讀值（{axis}）相差達 {peak} m/s²，持續 {secs} 秒。代表其中一個加速度計故障，或是兩者受到不同程度的震動。', fixes: ['重新校正加速度計', '檢查減震是否平均、飛控是否鬆動', '停用異常的 IMU 或更換飛控'] },
    en: { title: 'Accelerometer disagreement between IMUs', detail: 'Accelerometer readings ({axis}) of the two IMUs differed by up to {peak} m/s² for {secs} s: one sensor is faulty or they see different vibration.', fixes: ['Recalibrate accelerometers', 'Check the flight controller mounting and dampers', 'Disable the bad IMU or replace the flight controller'] },
  },
  imu_gyro_errors: {
    zh: { title: '陀螺儀錯誤計數增加', detail: '飛行中陀螺儀回報讀取錯誤。', fixes: ['檢查飛控是否過熱或受干擾', '持續發生請更換飛控'] },
    en: { title: 'Gyro error count increased', detail: 'A gyro reported read errors during flight.', fixes: ['Check the flight controller for heat or interference', 'Replace the flight controller if it continues'] },
  },
  imu_accel_errors: {
    zh: { title: '加速度計錯誤計數增加', detail: '飛行中加速度計回報讀取錯誤。', fixes: ['檢查飛控是否過熱或受干擾', '持續發生請更換飛控'] },
    en: { title: 'Accelerometer error count increased', detail: 'An accelerometer reported read errors during flight.', fixes: ['Check the flight controller for heat or interference', 'Replace the flight controller if it continues'] },
  },
  ekf_lane_switch: {
    zh: { title: 'EKF 切換主感測器', detail: '飛行中 EKF 切換主要感測器組 {n} 次，代表各 IMU 或感測器之間的數據出現分歧。', fixes: EKF_FIX.zh },
    en: { title: 'EKF lane switch', detail: 'The EKF switched its primary sensor lane {n} time(s), meaning the IMUs or sensors disagreed.', fixes: EKF_FIX.en },
  },
  batt_low: {
    zh: { title: '電池電壓過低', detail: '以 {cells}S 電池計算，飛行中單顆電芯電壓低至約 {v} V。鋰電池低於 3.3 V 已接近耗盡，低於 3.0 V 會無法提供足夠推力。', fixes: POWER_FIX.zh },
    en: { title: 'Battery voltage too low', detail: 'Assuming a {cells}S pack, cell voltage dropped to about {v} V in flight. Below 3.3 V a LiPo is nearly empty; below 3.0 V it can no longer deliver enough thrust.', fixes: POWER_FIX.en },
  },
  volt_collapse: {
    zh: { title: '電壓瞬間崩跌', detail: '電池電壓在 1 秒內從 {from} V 掉到 {to} V。可能是電池接頭鬆脫、電池損壞，或撞擊造成短路。', fixes: POWER_FIX.zh },
    en: { title: 'Sudden voltage collapse', detail: 'Battery voltage fell from {from} V to {to} V within 1 s. Likely a loose connector, a failing pack, or a short caused by impact.', fixes: POWER_FIX.en },
  },
  batt_failsafe: {
    zh: { title: '電池失效保護觸發', detail: '飛控觸發了低電量失效保護。', fixes: POWER_FIX.zh },
    en: { title: 'Battery failsafe triggered', detail: 'The autopilot triggered the low battery failsafe.', fixes: POWER_FIX.en },
  },
  board_power: {
    zh: { title: '飛控供電不穩', detail: '飛控 5V 供電介於 {lo} V 到 {hi} V。過低或波動過大可能造成飛控重開或感測器異常。', fixes: ['檢查電源模組（PM）或 BEC 輸出是否正常', '避免伺服機與飛控共用同一組 5V 電源', '加裝備援電源或更換品質較好的 BEC'] },
    en: { title: 'Unstable flight controller supply', detail: 'Flight controller 5 V supply ranged from {lo} V to {hi} V. Low or noisy supply can cause brownouts and sensor faults.', fixes: ['Check the power module or BEC output', 'Do not share the flight controller 5 V rail with servos', 'Add a backup supply or use a better BEC'] },
  },
  gps_fix_lost: {
    zh: { title: 'GPS 定位遺失', detail: '飛行中 GPS 失去 3D 定位，累計約 {secs} 秒。在需要 GPS 的模式（Loiter、Auto、RTL）下會導致漂移或失控。', fixes: GPS_FIX.zh },
    en: { title: 'GPS fix lost', detail: 'The GPS lost its 3D fix for about {secs} s in flight. In GPS modes (Loiter, Auto, RTL) this causes drifting or loss of control.', fixes: GPS_FIX.en },
  },
  gps_few_sats: {
    zh: { title: 'GPS 衛星數不足', detail: '飛行中衛星數曾低至 {min} 顆（少於 6 顆）。', fixes: GPS_FIX.zh },
    en: { title: 'Too few GPS satellites', detail: 'Satellite count dropped to {min} (fewer than 6) in flight.', fixes: GPS_FIX.en },
  },
  gps_hdop: {
    zh: { title: 'GPS 精度不佳', detail: 'HDop 最高約 {peak}（超過 2.5），定位精度變差。', fixes: GPS_FIX.zh },
    en: { title: 'Poor GPS accuracy', detail: 'HDop reached about {peak} (above 2.5); position accuracy was degraded.', fixes: GPS_FIX.en },
  },
  gps_jump: {
    zh: { title: 'GPS 位置跳動', detail: 'GPS 位置瞬間跳了約 {m} 公尺，可能是多路徑反射或干擾造成的 GPS Glitch。', fixes: GPS_FIX.zh },
    en: { title: 'GPS position jump', detail: 'The GPS position jumped about {m} m at once, a GPS glitch from multipath or interference.', fixes: GPS_FIX.en },
  },
  gps_glitch: {
    zh: { title: 'GPS Glitch', detail: '飛控回報 GPS 異常（Glitch 或訊號遺失）。', fixes: GPS_FIX.zh },
    en: { title: 'GPS glitch', detail: 'The autopilot reported a GPS glitch or lost GPS.', fixes: GPS_FIX.en },
  },
  gps_failsafe: {
    zh: { title: 'GPS 失效保護觸發', detail: '飛控因 GPS 異常觸發失效保護。', fixes: GPS_FIX.zh },
    en: { title: 'GPS failsafe triggered', detail: 'The autopilot triggered a GPS failsafe.', fixes: GPS_FIX.en },
  },
  compass_unhealthy: {
    zh: { title: '羅盤故障', detail: '飛控回報羅盤錯誤（不健康或無資料）。', fixes: COMPASS_FIX.zh },
    en: { title: 'Compass failure', detail: 'The autopilot reported a compass error (unhealthy or no data).', fixes: COMPASS_FIX.en },
  },
  compass_text: {
    zh: { title: '羅盤異常訊息', detail: '飛控訊息：「{text}」', fixes: COMPASS_FIX.zh },
    en: { title: 'Compass warning', detail: 'Autopilot message: "{text}"', fixes: COMPASS_FIX.en },
  },
  compass_interference: {
    zh: { title: '羅盤受干擾', detail: '飛行中磁場強度變化達 {pct}%，正常應小於 25–35%。磁場不穩會讓航向錯誤，常見症狀是繞圈飛（toilet bowl）或飛往錯誤方向。', fixes: COMPASS_FIX.zh },
    en: { title: 'Compass interference', detail: 'Magnetic field strength varied by {pct}% in flight (should stay under 25–35%). A disturbed heading causes toilet-bowling or flying off in the wrong direction.', fixes: COMPASS_FIX.en },
  },
  compass_motor_interference: {
    zh: { title: '羅盤受馬達電流干擾', detail: '磁場強度變化 {pct}%，且與電流的相關係數達 {corr}，表示羅盤受電源線或馬達電流干擾。', fixes: COMPASS_FIX.zh },
    en: { title: 'Compass interference from motor current', detail: 'Magnetic field varied {pct}% and correlates with current (r = {corr}): power wires or motors are disturbing the compass.', fixes: COMPASS_FIX.en },
  },
  oscillation: {
    zh: { title: '姿態來回振盪（PID 參數可能過高）', detail: '姿態誤差連續 {n} 個半週期來回擺動，最大約 {peak} 度，頻率約 {hz} Hz。擺幅越來越大通常代表 PID 增益過高（或機架太軟、槳鬆動），最後失去控制。', fixes: ['降低 ATC_RAT_RLL_P/D 與 ATC_RAT_PIT_P/D 約 25–50% 後重新試飛', '使用 AutoTune 自動調參', '確認機架、手臂與螺旋槳沒有鬆動', '更換馬達或槳後要重新調參'] },
    en: { title: 'Attitude oscillation (PID gains likely too high)', detail: 'The attitude error swung back and forth for {n} half-cycles, peaking about {peak} degrees at roughly {hz} Hz. Growing swings usually mean PID gains are too high (or a flexible frame / loose props), ending in loss of control.', fixes: ['Lower ATC_RAT_RLL_P/D and ATC_RAT_PIT_P/D by 25–50% and test again', 'Run AutoTune', 'Check the frame, arms and props for looseness', 'Re-tune after changing motors or props'] },
  },
  compass_inconsistent: {
    zh: { title: '多顆羅盤方向不一致', detail: '飛行中兩顆羅盤量到的磁場方向相差約 {deg} 度（ArduPilot 起飛前檢查的上限是 45 度）。其中一顆受干擾，或方向（COMPASS_ORIENT）設定錯誤。', fixes: COMPASS_FIX.zh },
    en: { title: 'Compasses disagree', detail: 'In flight the two compasses pointed about {deg} degrees apart (ArduPilot pre-arm rejects more than 45). One is disturbed or has the wrong orientation (COMPASS_ORIENT).', fixes: COMPASS_FIX.en },
  },
  compass_ekf_reject: {
    zh: { title: 'EKF 不信任羅盤資料', detail: 'EKF 的羅盤檢驗比值（SM）在 {pct}% 的飛行時間超過 0.5，最高約 {peak}。代表羅盤量到的磁場和飛控估計的航向不一致，常見原因是電源線或馬達干擾、內外羅盤方向設定錯誤或校準不良。', fixes: COMPASS_FIX.zh },
    en: { title: 'EKF rejecting compass data', detail: 'The EKF compass test ratio (SM) was above 0.5 for {pct}% of the flight (peak about {peak}). The measured magnetic field disagrees with the estimated heading, usually from power-wire or motor interference, a wrong compass orientation or poor calibration.', fixes: COMPASS_FIX.en },
  },
  ekf_innovation: {
    zh: { title: 'EKF 感測器檢驗失敗', detail: 'EKF 檢驗比值（{which}）超過 1，最高約 {peak}。代表感測器數據與預測不符：SV 速度、SP 位置、SH 高度、SM 羅盤。', fixes: EKF_FIX.zh },
    en: { title: 'EKF innovation check failed', detail: 'EKF test ratios ({which}) exceeded 1 (peak about {peak}), so sensor data did not match predictions. SV velocity, SP position, SH height, SM compass.', fixes: EKF_FIX.en },
  },
  ekf_failsafe: {
    zh: { title: 'EKF 失效保護觸發', detail: 'EKF 判定導航資料不可信，飛控觸發失效保護（通常切換到 LAND 模式）。', fixes: EKF_FIX.zh },
    en: { title: 'EKF failsafe triggered', detail: 'The EKF judged its navigation unreliable and the autopilot triggered a failsafe (usually LAND).', fixes: EKF_FIX.en },
  },
  baro_error: {
    zh: { title: '氣壓計錯誤', detail: '飛控回報氣壓計錯誤。', fixes: ['檢查氣壓計是否被陽光直射或受氣流影響（用海綿遮蓋）', '持續發生請更換飛控'] },
    en: { title: 'Barometer error', detail: 'The autopilot reported a barometer error.', fixes: ['Shield the barometer from light and airflow (foam cover)', 'Replace the flight controller if it continues'] },
  },
  baro_unhealthy: {
    zh: { title: '氣壓計不健康', detail: '飛行中氣壓計被標記為不健康，高度資訊不可靠。', fixes: ['檢查氣壓計海綿與飛控外殼，避免螺旋槳氣流直吹', '持續發生請更換飛控'] },
    en: { title: 'Barometer unhealthy', detail: 'The barometer was marked unhealthy in flight; altitude data was unreliable.', fixes: ['Check the baro foam and case; keep prop wash off the sensor', 'Replace the flight controller if it continues'] },
  },
  baro_stuck: {
    zh: { title: '氣壓計數值凍結', detail: '氣壓高度維持不變，但 GPS 高度明顯改變，氣壓計可能已故障。', fixes: ['檢查氣壓計是否故障', '更換飛控或啟用備用氣壓計'] },
    en: { title: 'Barometer reading frozen', detail: 'Baro altitude stayed constant while GPS altitude changed a lot: the barometer has likely failed.', fixes: ['Check the barometer', 'Replace the flight controller or enable a backup baro'] },
  },
  thrust_loss: {
    zh: { title: '推力不足 / 推力流失', detail: '飛控偵測到推力流失（Thrust Loss）：油門已接近最大但仍在下降。常見原因是馬達、電變或螺旋槳故障，或電池電量不足。', fixes: MOTOR_FIX.zh },
    en: { title: 'Thrust loss', detail: 'The autopilot detected thrust loss: throttle near maximum but still descending. Usually a motor, ESC or prop failure, or a depleted battery.', fixes: MOTOR_FIX.en },
  },
  motor_opposed_saturation: {
    zh: { title: '馬達輸出一高一低（疑似動力故障）', detail: '馬達 {motor}（輸出 {out}）輸出頂到最大約 {secs} 秒，同時馬達 {other} 降到接近最小。這是飛控拼命補償某一側推力不足的典型特徵，最可能是該側馬達、電變或槳故障。', fixes: MOTOR_FIX.zh },
    en: { title: 'Motors pinned high and low (likely propulsion failure)', detail: 'Motor {motor} (output {out}) was at maximum for about {secs} s while motor {other} dropped near minimum. This is the autopilot fighting a loss of thrust on one side, most likely a motor, ESC or prop failure.', fixes: MOTOR_FIX.en },
  },
  motor_saturation: {
    zh: { title: '馬達輸出飽和', detail: '馬達 {motor}（輸出 {out}）輸出頂到最大約 {secs} 秒，代表推力餘裕不足，飛控已無法再增加該軸推力。', fixes: MOTOR_FIX.zh },
    en: { title: 'Motor output saturated', detail: 'Motor {motor} (output {out}) was at maximum for about {secs} s: no thrust margin left on that axis.', fixes: MOTOR_FIX.en },
  },
  motor_imbalance: {
    zh: { title: '馬達輸出不平衡', detail: '飛行中各馬達平均輸出差距達 {pct}%，馬達 {motor} 最高。可能是重心偏移、馬達或手臂歪斜，或該馬達/槳效率較差。', fixes: MOTOR_FIX.zh },
    en: { title: 'Motor output imbalance', detail: 'Average motor outputs differed by {pct}%, highest on motor {motor}. Possible causes: off-centre CG, twisted motor or arm, or a weak motor/prop.', fixes: MOTOR_FIX.en },
  },
  underpowered: {
    zh: { title: '動力餘裕不足', detail: '懸停油門約 {pct}%，超過 70%。動力餘裕太小，遇到陣風或機動時容易失控。', fixes: ['減輕重量或更換更大推力的馬達與槳', '使用更高電壓的電池'] },
    en: { title: 'Underpowered', detail: 'Hover throttle is about {pct}% (above 70%). Too little thrust margin for gusts or manoeuvres.', fixes: ['Reduce weight or fit stronger motors and props', 'Use a higher voltage battery'] },
  },
  control_loss: {
    zh: { title: '姿態失控', detail: '實際姿態與飛控期望姿態相差超過 15°（最大約 {peak}°），持續超過 1 秒。飛控已無法維持姿態。', fixes: ['參考同一時間點的其他發現，找出失控原因', '若沒有其他異常，請優先檢查馬達、電變與螺旋槳'] },
    en: { title: 'Loss of attitude control', detail: 'Actual attitude differed from the desired attitude by more than 15° (up to about {peak}°) for over 1 s. The autopilot could no longer hold attitude.', fixes: ['Look at other findings around the same time for the cause', 'With no other findings, check motors, ESCs and props first'] },
  },
  tuning: {
    zh: { title: 'PID 調參可能不佳', detail: '實際姿態與期望姿態經常相差 5° 以上，累計約 {secs} 秒。可能是 PID 參數不佳或有輕微機械問題。', fixes: ['執行 AutoTune 自動調參', '確認濾波器設定（INS_GYRO_FILTER、陷波濾波器）', '先排除震動與機械問題再調參'] },
    en: { title: 'Possible poor PID tuning', detail: 'Attitude often deviated more than 5° from the desired attitude (about {secs} s in total). PID tuning may be off or there is a minor mechanical issue.', fixes: ['Run AutoTune', 'Check filter settings (INS_GYRO_FILTER, notch filters)', 'Fix vibration and mechanical issues before tuning'] },
  },
  extreme_tilt: {
    zh: { title: '機身大角度傾斜', detail: '機身傾斜超過 60°（最大約 {peak}°），多旋翼在非特技模式下通常代表翻覆或墜落。', fixes: ['參考同一時間點的其他發現，找出原因'] },
    en: { title: 'Extreme tilt', detail: 'The airframe tilted beyond 60° (up to about {peak}°). Outside acro modes this usually means flipping over or falling.', fixes: ['Look at other findings around the same time for the cause'] },
  },
  fs_radio: {
    zh: { title: '遙控訊號失效保護', detail: '飛控失去遙控器訊號並觸發 RC 失效保護。', fixes: RC_FIX.zh },
    en: { title: 'Radio failsafe', detail: 'The autopilot lost the RC signal and triggered the radio failsafe.', fixes: RC_FIX.en },
  },
  rc_lost: {
    zh: { title: '遙控油門訊號低於失效值', detail: '解鎖期間油門通道低於失效保護門檻（{v}），代表接收機失去訊號。', fixes: RC_FIX.zh },
    en: { title: 'RC throttle below failsafe value', detail: 'While armed, the throttle channel dropped below the failsafe threshold ({v}): the receiver lost signal.', fixes: RC_FIX.en },
  },
  rc_late: {
    zh: { title: '遙控訊號延遲或中斷', detail: '飛控回報遙控訊號錯誤（訊號延遲或短暫中斷）。', fixes: RC_FIX.zh },
    en: { title: 'RC signal late or interrupted', detail: 'The autopilot reported RC errors (late or briefly lost frames).', fixes: RC_FIX.en },
  },
  fs_gcs: {
    zh: { title: '地面站失效保護', detail: '與地面站的數傳連線中斷並觸發失效保護。', fixes: ['檢查數傳天線與距離', '確認 FS_GCS_ENABLE 設定符合需求'] },
    en: { title: 'GCS failsafe', detail: 'The telemetry link to the ground station was lost and triggered a failsafe.', fixes: ['Check telemetry antennas and range', 'Review FS_GCS_ENABLE'] },
  },
  fs_fence: {
    zh: { title: '電子圍籬觸發', detail: '飛行器超出電子圍籬範圍並觸發失效保護。', fixes: ['確認圍籬範圍與高度設定', '確認任務航點在圍籬內'] },
    en: { title: 'Geofence breach', detail: 'The vehicle left the geofence and triggered a failsafe.', fixes: ['Check fence radius and altitude', 'Keep mission waypoints inside the fence'] },
  },
  fs_terrain: {
    zh: { title: '地形資料失效保護', detail: '地形資料遺失觸發失效保護。', fixes: ['確認地形資料已下載', '檢查測距儀'] },
    en: { title: 'Terrain failsafe', detail: 'Missing terrain data triggered a failsafe.', fixes: ['Make sure terrain data is loaded', 'Check the rangefinder'] },
  },
  fs_sensors: {
    zh: { title: '感測器失效保護', detail: '飛控偵測到感測器失效並觸發保護。', fixes: ['檢查各感測器健康狀態'] },
    en: { title: 'Sensor failsafe', detail: 'A sensor failure triggered a failsafe.', fixes: ['Check sensor health'] },
  },
  fs_deadreckon: {
    zh: { title: '航位推算失效保護', detail: '失去 GPS 後以航位推算飛行過久，觸發保護。', fixes: GPS_FIX.zh },
    en: { title: 'Dead-reckoning failsafe', detail: 'Flew too long on dead reckoning without GPS.', fixes: GPS_FIX.en },
  },
  fs_leak: {
    zh: { title: '漏水偵測', detail: '偵測到漏水。', fixes: ['檢查艙體密封'] },
    en: { title: 'Leak detected', detail: 'A leak was detected.', fixes: ['Check hull sealing'] },
  },
  fs_adsb: {
    zh: { title: 'ADS-B 避讓', detail: '偵測到附近有載人航空器，觸發避讓。', fixes: ['確認空域狀況'] },
    en: { title: 'ADS-B avoidance', detail: 'Nearby manned aircraft triggered avoidance.', fixes: ['Check the airspace'] },
  },
  crash_detected: {
    zh: { title: '飛控偵測到墜機', detail: '飛控的墜機偵測被觸發（或回報撞擊地面）。', fixes: ['參考此時間點之前的其他發現，找出墜機原因'] },
    en: { title: 'Crash detected by autopilot', detail: 'The autopilot crash check triggered (or reported hitting the ground).', fixes: ['Look at findings before this time for the cause'] },
  },
  log_ended_in_air: {
    zh: { title: '紀錄在空中中斷', detail: '紀錄停止時飛行器仍在解鎖狀態，高度約 {alt} m。通常代表飛控突然斷電、電壓過低重開（brownout），或在空中重新開機。', fixes: ['檢查電池接頭、電源模組與飛控供電線', '確認飛控 5V 供電足夠且穩定', '檢查是否有撞擊或線材在飛行中鬆脫'] },
    en: { title: 'Log stopped in the air', detail: 'Logging stopped while still armed at about {alt} m. This usually means sudden power loss, a brownout reboot, or a mid-air reset.', fixes: ['Check battery connectors, power module and FC power leads', 'Make sure the FC 5 V supply is sufficient and stable', 'Look for loose wiring or impact damage'] },
  },
  impact: {
    zh: { title: '偵測到撞擊', detail: '加速度瞬間超過 {g} g，可能是撞擊或重落地。', fixes: ['參考此時間點之前的其他發現'] },
    en: { title: 'Impact detected', detail: 'Acceleration spiked above {g} g: an impact or hard landing.', fixes: ['Look at findings before this time'] },
  },
  internal_error: {
    zh: { title: '飛控內部錯誤', detail: '飛控回報內部錯誤（例如記憶體、看門狗或程式錯誤）。', fixes: ['更新到穩定版韌體', '回報給 ArduPilot 論壇並附上 Log', '持續發生請更換飛控'] },
    en: { title: 'Flight controller internal error', detail: 'The autopilot reported an internal error (memory, watchdog or software fault).', fixes: ['Update to a stable firmware release', 'Report it on the ArduPilot forum with this log', 'Replace the flight controller if it continues'] },
  },
  cpu_overload: {
    zh: { title: '飛控運算負載過高', detail: '最多有 {pct}% 的主迴圈超時，可能影響控制品質。', fixes: ['降低記錄頻率（LOG_BITMASK）或關閉不需要的功能', '換用效能更好的飛控'] },
    en: { title: 'Flight controller overloaded', detail: 'Up to {pct}% of main loops ran late, which can degrade control.', fixes: ['Reduce logging (LOG_BITMASK) or disable unused features', 'Use a faster flight controller'] },
  },
  mech_suspected: {
    zh: { title: '推測為動力系統故障', detail: '失控前沒有發現感測器、電源或訊號異常。多旋翼在這種情況下最常見的原因是馬達、電變或螺旋槳故障（例如槳脫落、電變失步）。這是推論，請實際檢查機體確認。', fixes: MOTOR_FIX.zh },
    en: { title: 'Propulsion failure suspected', detail: 'No sensor, power or link problem was found before the loss of control. For multirotors the usual cause is then a motor, ESC or prop failure (thrown prop, ESC desync). This is an inference: inspect the aircraft to confirm.', fixes: MOTOR_FIX.en },
  },
  ...SPECTRUM_TEXT,
};

/** Localised text for a finding. */
export function findingText(f, lang) {
  const l = lang === 'en' ? 'en' : 'zh';
  const entry = TEXT[f.id]?.[l] || { title: f.id, detail: '', fixes: [] };
  const fill = (s) => s.replace(/\{(\w+)\}/g, (_, k) => (f.vars && k in f.vars ? f.vars[k] : ''));
  return { title: entry.title, detail: fill(entry.detail), fixes: entry.fixes.map(fill) };
}

export const label = (table, key, lang) => table[key]?.[lang === 'en' ? 'en' : 'zh'] ?? key;
