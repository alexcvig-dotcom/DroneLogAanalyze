// Explanations and fixes for spectrum (FFT) findings, zh-TW + English.
// Merged into TEXT in text.js.

const NOTCH_GUIDE_ZH = '設定方式請參考 ArduPilot「Harmonic Notch」說明：https://ardupilot.org/copter/docs/common-imu-notch-filtering.html';
const NOTCH_GUIDE_EN = 'See the ArduPilot harmonic notch guide: https://ardupilot.org/copter/docs/common-imu-notch-filtering.html';

export const SPECTRUM_TEXT = {
  fft_notch_off: {
    zh: {
      title: '陀螺儀有明顯的馬達噪聲峰，但未啟用諧波陷波濾波器',
      detail: '震動頻譜在 {freq} Hz 有明顯峰值（{axis} 軸，高出背景約 {snr} dB），通常是馬達/螺旋槳轉速造成的噪聲。目前沒有啟用諧波陷波濾波器（INS_HNTCH_ENABLE = 0），噪聲會直接進入姿態控制，造成馬達發燙、控制變差或震盪。',
      fixes: [
        '啟用諧波陷波濾波器：INS_HNTCH_ENABLE = 1（寫入後重新開機，其餘參數才會出現）',
        '以油門追蹤為例：INS_HNTCH_MODE = {mode}、INS_HNTCH_FREQ = {freq}、INS_HNTCH_BW = {bw}、INS_HNTCH_REF = {ref}（MOT_THST_HOVER）',
        '若有 ESC 轉速回傳（BLHeli/DShot telemetry），使用 INS_HNTCH_MODE = 3 追蹤效果更好',
        '設定後再飛一次並開啟 INS_LOG_BAT_MASK = 1，確認峰值已被壓低',
        NOTCH_GUIDE_ZH,
      ],
    },
    en: {
      title: 'Strong motor-noise peak in the gyro, harmonic notch not enabled',
      detail: 'The vibration spectrum has a clear peak at {freq} Hz ({axis} axis, about {snr} dB above the background), typically motor/propeller noise. The harmonic notch filter is not enabled (INS_HNTCH_ENABLE = 0), so this noise reaches the attitude controller and can cause hot motors, poor control or oscillation.',
      fixes: [
        'Enable the harmonic notch: INS_HNTCH_ENABLE = 1 (reboot so the other parameters appear)',
        'Throttle-based example: INS_HNTCH_MODE = {mode}, INS_HNTCH_FREQ = {freq}, INS_HNTCH_BW = {bw}, INS_HNTCH_REF = {ref} (MOT_THST_HOVER)',
        'With ESC RPM telemetry (BLHeli/DShot), INS_HNTCH_MODE = 3 tracks the motors more accurately',
        'Fly again with INS_LOG_BAT_MASK = 1 and check that the peak is gone',
        NOTCH_GUIDE_EN,
      ],
    },
  },
  fft_notch_mismatch: {
    zh: {
      title: '陷波濾波器頻率與實際噪聲峰不符',
      detail: '震動頻譜的主要噪聲峰在 {freq} Hz（{axis} 軸，高出背景約 {snr} dB），但陷波濾波器在懸停時的中心頻率約為 {centre} Hz，沒有涵蓋這個峰值，噪聲仍會進入姿態控制。',
      fixes: [
        '把 {prefix}FREQ 調整為懸停時的噪聲頻率（約 {freq} Hz），{prefix}BW 約 {bw}',
        '油門追蹤模式下確認 {prefix}REF 等於 MOT_THST_HOVER（目前懸停油門 {ref}）',
        '確認 {prefix}HMNCS 包含需要濾除的諧波（例如 2 倍頻）',
        '若有 ESC 轉速回傳，改用 {prefix}MODE = 3 自動追蹤轉速',
        NOTCH_GUIDE_ZH,
      ],
    },
    en: {
      title: 'Notch filter frequency does not match the noise peak',
      detail: 'The main noise peak is at {freq} Hz ({axis} axis, about {snr} dB above the background), but the notch centre at hover is about {centre} Hz and does not cover it, so the noise still reaches the attitude controller.',
      fixes: [
        'Set {prefix}FREQ to the hover noise frequency (about {freq} Hz) and {prefix}BW to about {bw}',
        'In throttle mode make sure {prefix}REF equals MOT_THST_HOVER (hover throttle {ref})',
        'Make sure {prefix}HMNCS includes the harmonics you need (e.g. the 2nd)',
        'With ESC RPM telemetry, use {prefix}MODE = 3 to track motor speed',
        NOTCH_GUIDE_EN,
      ],
    },
  },
  fft_low_osc: {
    zh: {
      title: '低頻姿態振盪',
      detail: '陀螺儀頻譜在 {freq} Hz 有突出的峰值（{axis} 軸，振幅約 {amp} °/s）。這個頻段通常是 PID 增益過高造成的振盪，或機架/手臂剛性不足的共振。',
      fixes: ['檢查姿態圖是否有快速來回擺動', '適度降低 ATC_RAT_RLL_P/D 與 ATC_RAT_PIT_P/D，或重新執行 AutoTune', '檢查手臂、機架與馬達座是否鬆動或過軟'],
    },
    en: {
      title: 'Low-frequency attitude oscillation',
      detail: 'The gyro spectrum has a distinct peak at {freq} Hz ({axis} axis, about {amp} °/s). Peaks in this range usually come from PID gains that are too high, or from a flexible frame or arms.',
      fixes: ['Look for fast back-and-forth wobble in the attitude chart', 'Lower ATC_RAT_RLL_P/D and ATC_RAT_PIT_P/D a little, or redo AutoTune', 'Check arms, frame and motor mounts for looseness or flex'],
    },
  },
  fft_low_osc_imu: {
    zh: {
      title: '可能的低頻姿態振盪',
      detail: '陀螺儀頻譜在 {freq} Hz 有突出的峰值（{axis} 軸，振幅約 {amp} °/s）。可能是 PID 增益過高的振盪或機架共振。此 Log 只有低取樣率的 IMU 資料，峰值也可能是高頻馬達噪聲的混疊，建議開啟批次取樣確認。',
      fixes: ['開啟 INS_LOG_BAT_MASK = 1 再飛一次，取得完整頻譜', '檢查姿態圖是否有快速來回擺動', '適度降低 ATC_RAT_RLL_P/D 與 ATC_RAT_PIT_P/D，或重新執行 AutoTune'],
    },
    en: {
      title: 'Possible low-frequency attitude oscillation',
      detail: 'The gyro spectrum has a distinct peak at {freq} Hz ({axis} axis, about {amp} °/s), possibly PID oscillation or frame resonance. This log only has low-rate IMU data, so the peak may also be aliased motor noise; enable batch sampling to confirm.',
      fixes: ['Fly again with INS_LOG_BAT_MASK = 1 for a full spectrum', 'Look for fast back-and-forth wobble in the attitude chart', 'Lower ATC_RAT_RLL_P/D and ATC_RAT_PIT_P/D a little, or redo AutoTune'],
    },
  },
};
