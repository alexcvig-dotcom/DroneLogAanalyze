// ArduPilot-specific lookup tables.
// Mode numbers: https://mavlink.io/en/messages/ardupilotmega.html (COPTER_MODE, PLANE_MODE, ROVER_MODE, SUB_MODE)

export const MODES = {
  copter: {
    0: 'STABILIZE', 1: 'ACRO', 2: 'ALT_HOLD', 3: 'AUTO', 4: 'GUIDED', 5: 'LOITER', 6: 'RTL',
    7: 'CIRCLE', 9: 'LAND', 11: 'DRIFT', 13: 'SPORT', 14: 'FLIP', 15: 'AUTOTUNE', 16: 'POSHOLD',
    17: 'BRAKE', 18: 'THROW', 19: 'AVOID_ADSB', 20: 'GUIDED_NOGPS', 21: 'SMART_RTL', 22: 'FLOWHOLD',
    23: 'FOLLOW', 24: 'ZIGZAG', 25: 'SYSTEMID', 26: 'AUTOROTATE', 27: 'AUTO_RTL', 28: 'TURTLE',
  },
  plane: {
    0: 'MANUAL', 1: 'CIRCLE', 2: 'STABILIZE', 3: 'TRAINING', 4: 'ACRO', 5: 'FBWA', 6: 'FBWB',
    7: 'CRUISE', 8: 'AUTOTUNE', 10: 'AUTO', 11: 'RTL', 12: 'LOITER', 13: 'TAKEOFF', 14: 'AVOID_ADSB',
    15: 'GUIDED', 16: 'INITIALISING', 17: 'QSTABILIZE', 18: 'QHOVER', 19: 'QLOITER', 20: 'QLAND',
    21: 'QRTL', 22: 'QAUTOTUNE', 23: 'QACRO', 24: 'THERMAL', 25: 'LOITER_ALT_QLAND', 26: 'AUTOLAND',
  },
  rover: {
    0: 'MANUAL', 1: 'ACRO', 3: 'STEERING', 4: 'HOLD', 5: 'LOITER', 6: 'FOLLOW', 7: 'SIMPLE',
    8: 'DOCK', 9: 'CIRCLE', 10: 'AUTO', 11: 'RTL', 12: 'SMART_RTL', 15: 'GUIDED', 16: 'INITIALISING',
  },
  sub: {
    0: 'STABILIZE', 1: 'ACRO', 2: 'ALT_HOLD', 3: 'AUTO', 4: 'GUIDED', 7: 'CIRCLE', 9: 'SURFACE',
    16: 'POSHOLD', 19: 'MANUAL', 20: 'MOTOR_DETECT', 21: 'SURFTRAK',
  },
};

export function modeName(vehicle, num) {
  const table = MODES[vehicle];
  return (table && table[num]) || `MODE ${num}`;
}

export function vehicleFromFirmware(text) {
  if (!text) return null;
  if (/^ArduCopter|^APM:Copter|^ArduHeli/i.test(text)) return 'copter';
  if (/^ArduPlane|^APM:Plane/i.test(text)) return 'plane';
  if (/^ArduRover|^APM:Rover/i.test(text)) return 'rover';
  if (/^ArduSub/i.test(text)) return 'sub';
  return null;
}

// MAV_TYPE -> vehicle family
export function vehicleFromMavType(type) {
  if ([2, 3, 4, 13, 14, 15, 29].includes(type)) return 'copter';
  if ([1, 16, 19, 20, 21, 22, 23, 24, 25].includes(type)) return 'plane';
  if ([10, 11].includes(type)) return 'rover';
  if (type === 12) return 'sub';
  return 'unknown';
}
