// Camera types and settings modelled on EA Sports FC 26.
// One source of truth for the live match view, the settings menu, the save
// loader and the headless feature checks. All functions here are pure.

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

export const CAMERA_TYPE_ORDER = ['tele', 'broadcast', 'tactical', 'coop', 'classic', 'dynamic', 'pro', 'endtoend'];

// mode: 'side'  = TV camera on the main stand (team attacks to the right)
//       'pro'   = low, close camera that follows the player you control (side-on, same controls)
//       'end'   = high camera behind your goal, following play end to end (controls turn with the camera)
export const CAMERA_TYPES = {
  tele: {
    id: 'tele', name: 'Tele Broadcast', mode: 'side',
    desc: 'Mid-range TV camera on the main stand. The FC favourite.',
    lens: {
      fov: 44, side: 37, height: 26, lookX: 0.5, lookY: 0.6, lead: 1.2, camLead: -1.6,
      zoomFov: 4.0, zoomSide: 2.2, zoomHeight: 1.8, zoomShiftX: 2.4, zPad: 1.5, panRate: 4.6, latRate: 3.8,
    },
  },
  broadcast: {
    id: 'broadcast', name: 'Broadcast', mode: 'side',
    desc: 'Wide, high TV match camera. Sees most of the pitch.',
    lens: {
      fov: 50, side: 39.5, height: 28.5, lookX: 0.42, lookY: 0.6, lead: 1.2, camLead: -1.6,
      zoomFov: 3.2, zoomSide: 1.8, zoomHeight: 1.5, zoomShiftX: 2.2, zPad: 1.5, panRate: 4.4, latRate: 3.6,
    },
  },
  tactical: {
    id: 'tactical', name: 'Tactical', mode: 'side',
    desc: 'High, calm side view that shows your shape. FC 26 default.',
    lens: {
      fov: 46, side: 39, height: 31.5, lookX: 0.42, lookY: 0.2, lead: 1.0, camLead: -1.4,
      zoomFov: 3.6, zoomSide: 1.8, zoomHeight: 1.8, zoomShiftX: 2.0, zPad: 1.5, panRate: 3.8, latRate: 3.4,
    },
  },
  coop: {
    id: 'coop', name: 'Co-op', mode: 'side',
    desc: 'Widest side view. Best for seeing runners off the ball.',
    lens: {
      fov: 56, side: 43, height: 34, lookX: 0.36, lookY: 0.2, lead: 1.0, camLead: -1.2,
      zoomFov: 1.4, zoomSide: 0.8, zoomHeight: 0.6, zoomShiftX: 1.0, zPad: 1.2, panRate: 3.4, latRate: 3.0,
    },
  },
  classic: {
    id: 'classic', name: 'Classic', mode: 'side',
    desc: 'Low, close camera from the early days.',
    lens: {
      fov: 46, side: 34.5, height: 20, lookX: 0.55, lookY: 0.5, lead: 1.4, camLead: -1.2,
      zoomFov: 5.5, zoomSide: 2.6, zoomHeight: 2.0, zoomShiftX: 2.8, zPad: 1.6, panRate: 5.0, latRate: 4.2,
    },
  },
  dynamic: {
    id: 'dynamic', name: 'Dynamic', mode: 'side',
    desc: 'Low, tight, ball-first camera with big zoom changes.',
    lens: {
      fov: 43, side: 35.5, height: 23, lookX: 0.6, lookY: 0.5, lead: 1.6, camLead: -1.2,
      zoomFov: 7.5, zoomSide: 4.2, zoomHeight: 2.8, zoomShiftX: 3.2, zPad: 1.6, panRate: 6.2, latRate: 4.8,
    },
  },
  pro: {
    id: 'pro', name: 'Pro', mode: 'pro',
    desc: 'Stays close to the player you control, with a swing on the play.',
    lens: {
      fov: 42, side: 30, height: 20, lookX: 0.88, lookY: 1.4, lead: 2.8, zLead: 0.4, swing: 0.5,
      zoomFov: 2.2, zoomSide: 2.2, zoomHeight: 1.6,
    },
  },
  endtoend: {
    id: 'endtoend', name: 'End to End', mode: 'end',
    desc: 'High behind your goal, following play from end to end.',
    lens: {
      fov: 44, behind: 40, height: 34, camX: 0.45, lookX: 0.75, lookY: 0, lead: 8,
      zoomFov: 2.4, zPad: 0, panRate: 3.6, latRate: 3.4,
    },
  },
};

// Sliders follow FC 26 names and ranges (0-20, default 10; Far Side Focus 0-10, default 5).
// modes lists the camera modes the slider applies to (FC hides Height/Zoom for Pro).
export const CAMERA_SLIDERS = [
  { key: 'height', label: 'Height', min: 0, max: 20, def: 10, modes: ['side', 'end'], hint: 'Raise or lower the camera. Higher shows more of the pitch.' },
  { key: 'zoom', label: 'Zoom', min: 0, max: 20, def: 10, modes: ['side', 'end'], hint: 'Higher brings the camera closer. Lower shows more of the pitch.' },
  { key: 'farSide', label: 'Far Side Focus', min: 0, max: 10, def: 5, modes: ['side'], hint: 'How far the camera leans across the pitch to stay with the ball.' },
  { key: 'proZoom', label: 'Pro Camera Zoom', min: 0, max: 20, def: 10, modes: ['pro'], hint: 'Higher zooms in on the player you control.' },
  { key: 'proSpeed', label: 'Pro Camera Speed', min: 0, max: 20, def: 10, modes: ['pro'], hint: 'How quickly the camera keeps up with your player.' },
  { key: 'proSwing', label: 'Pro Camera Swing', min: 0, max: 20, def: 10, modes: ['pro'], hint: 'How far the view swings ahead of the play.' },
];

export const DEFAULT_CAMERA_SETTINGS = Object.freeze({
  type: 'tele', custom: false, height: 10, zoom: 10, farSide: 5, proZoom: 10, proSpeed: 10, proSwing: 10, powerZoom: false,
});

export function cameraType(id) {
  return CAMERA_TYPES[id] ?? CAMERA_TYPES[DEFAULT_CAMERA_SETTINGS.type];
}

function clampInt(v, min, max, fallback) {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  return Math.round(Math.min(max, Math.max(min, n)));
}

/** Clean, clamped copy of camera settings. Unknown types fall back to Tele Broadcast. */
export function normalizeCameraSettings(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const def = DEFAULT_CAMERA_SETTINGS;
  return {
    type: typeof src.type === 'string' && CAMERA_TYPES[src.type] ? src.type : def.type,
    custom: src.custom === true,
    height: clampInt(src.height, 0, 20, def.height),
    zoom: clampInt(src.zoom, 0, 20, def.zoom),
    farSide: clampInt(src.farSide, 0, 10, def.farSide),
    proZoom: clampInt(src.proZoom, 0, 20, def.proZoom),
    proSpeed: clampInt(src.proSpeed, 0, 20, def.proSpeed),
    proSwing: clampInt(src.proSwing, 0, 20, def.proSwing),
    powerZoom: src.powerZoom === true,
  };
}

/**
 * Camera lens, rig type and follow behaviour for the chosen camera, sliders,
 * screen shape and viewport height. Used every frame by MatchView.
 */
export function cameraLens(rawSettings, aspect = 1.6, viewportH = 900) {
  const s = normalizeCameraSettings(rawSettings);
  const type = cameraType(s.type);
  const L = type.lens;
  const narrow = clamp((1.15 - aspect) / 0.65, 0, 1);
  const wideBonus = aspect > 1.9 ? clamp((aspect - 1.9) / 0.4, 0, 1) : 0;
  const short = clamp((480 - (viewportH || 900)) / 120, 0, 1);
  const hT = s.custom ? (s.height - 10) / 10 : 0;
  const zT = s.custom ? (s.zoom - 10) / 10 : 0;
  const fT = s.custom ? s.farSide / 5 : 1;

  if (type.mode === 'end') {
    return {
      mode: 'end',
      fov: clamp(L.fov - zT * 6 + narrow * 12 - wideBonus * 2 + short * 2, 30, 72),
      height: clamp(L.height * (1 + hT * 0.28) - zT * 3.5 + narrow * 5, 18, 56),
      behind: clamp(L.behind - zT * 8 + narrow * 8 + short * 2, 24, 70),
      camX: L.camX, lookX: L.lookX, lookY: L.lookY, lead: L.lead,
      zoomFov: L.zoomFov, zPad: L.zPad ?? 0,
      panRate: L.panRate - narrow * 0.6 + short * 0.4,
      latRate: L.latRate,
    };
  }

  if (type.mode === 'pro') {
    const pzT = s.custom ? (s.proZoom - 10) / 10 : 0;
    const speed = s.custom ? s.proSpeed : 10;
    const swing = s.custom ? s.proSwing / 20 : 0.5;
    const panRate = 1.8 + (speed / 20) * 5.4 + narrow * 1.2;
    return {
      mode: 'pro',
      fov: clamp(L.fov - pzT * 5 + narrow * 6 - wideBonus * 1 + short * 3, 28, 64),
      side: clamp(L.side - pzT * 3.5 + narrow * 3 + short * 1, 18, 44),
      height: clamp(L.height - pzT * 2 + narrow * 1.5, 9, 30),
      lookX: L.lookX, lookY: L.lookY, lead: L.lead, zLead: L.zLead, swing,
      zoomFov: L.zoomFov, zoomSide: L.zoomSide, zoomHeight: L.zoomHeight,
      panRate, latRate: panRate,
    };
  }

  // Side-on TV cameras. Narrow (portrait) screens widen the lens and pull
  // back; short landscape screens get a little extra height in the frame.
  return {
    mode: 'side',
    fov: clamp(L.fov - zT * 6 + narrow * 4 - wideBonus * 1.5 + short * 2, 28, 74),
    side: clamp(L.side - zT * 4.5 + narrow * 2.5 + short * 0.8, 22, 58),
    height: clamp(L.height * (1 + hT * 0.28) - zT * 1.2 + narrow * 1.0, 14, 52),
    lookX: L.lookX * fT,
    lookY: L.lookY,
    lead: L.lead, camLead: L.camLead,
    zoomFov: L.zoomFov, zoomSide: L.zoomSide, zoomHeight: L.zoomHeight, zoomShiftX: L.zoomShiftX,
    zPad: L.zPad,
    panRate: L.panRate + narrow * 3.0 + short * 0.8,
    latRate: L.latRate + narrow * 1.0,
  };
}
