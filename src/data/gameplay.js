// FC-style gameplay presets. Authentic favours position-first AI and manual
// defending (used in Manager and Player Career). Competitive is faster and
// more direct for freeplay matches. Tuned to mirror the two FC 26 play styles.

export const TIMED_ZONE = { min: 0.68, max: 0.88 };

// Shot buttons. Normal is the classic shoot button; the other three change the
// flight of the ball. `label` is the charge-bar text, `short` is the touch
// label, `key` is the desktop key and `hint` is the accessibility label.
export const SHOT_TYPES = {
  normal: { id: 'normal', label: 'Shot power', title: 'Normal shot', short: 'SHOOT', key: 'F', desc: 'Balanced shot', hint: 'Hold to shoot, release in the green zone' },
  curve: { id: 'curve', label: 'Curve shot', title: 'Curve shot', short: 'CURVE', key: 'G', desc: 'Bends around the keeper', hint: 'Hold for a curve shot' },
  power: { id: 'power', label: 'Power shot', title: 'Power shot', short: 'POWER', key: 'H', desc: 'Faster shot, less accurate', hint: 'Hold for a power shot' },
  chip: { id: 'chip', label: 'Chip shot', title: 'Chip shot', short: 'CHIP', key: 'T', desc: 'Lofts over a rushing keeper', hint: 'Hold for a chip shot over the keeper' },
};
export const SHOT_TYPE_ORDER = ['normal', 'curve', 'power', 'chip'];

export const GAMEPLAY_PRESETS = {
  authentic: {
    id: 'authentic',
    name: 'Authentic',
    tagline: 'True-to-football',
    desc: 'Position-first AI, fewer automatic tackles and realistic keeper rebounds. Manager and Player Career always use this preset.',
    passSpeed: 0.96,
    aiAutoTackle: 0.68,
    aiPress: 0.96,
    aiIntercept: 0.96,
    manualTackle: 0.05,
    keeperCatch: 0.88,
    shotError: 1.0,
  },
  competitive: {
    id: 'competitive',
    name: 'Competitive',
    tagline: 'Fast and direct',
    desc: 'Faster passing, sharper keeper rebounds and direct control. Pick this for a quick head-to-head freeplay match.',
    passSpeed: 1.08,
    aiAutoTackle: 1.12,
    aiPress: 1.04,
    aiIntercept: 1.04,
    manualTackle: 0.0,
    keeperCatch: 1.06,
    shotError: 0.94,
  },
};

export const PRESET_ORDER = ['authentic', 'competitive'];

export function getPreset(id) {
  return GAMEPLAY_PRESETS[id] ?? GAMEPLAY_PRESETS.authentic;
}
