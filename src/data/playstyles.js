// Playstyles shape both the live match engine and the league simulation.
// Each style has a tactical identity, engine modifiers and a small tactical
// rock-paper-scissors web used by the manager mode "Tactical Edge" panel.

export const PLAYSTYLES = {
  press: {
    id: 'press',
    name: 'High Press',
    title: 'The Hunt',
    icon: 'press',
    color: '#FF6A4A',
    tagline: 'Win it high. Never let them breathe.',
    description:
      'Sprint harder, squeeze the pitch and turn mistakes into instant chances. The press drains legs, so squad fitness matters.',
    dna: ['liverpool', 'bayern'],
    beats: ['tikitaka', 'wing'],
    losesTo: ['counter', 'total'],
    boosts: ['physical', 'pace'],
    masterBadge: 'Pressing Monster',
    engine: {
      tempo: 0.86, passLength: 0.8, passRisk: 0.82, dribble: 0.92,
      press: 1.28, pressLine: 0.6, width: 1.0, shotBias: 1.05, support: 1.0,
      stamina: 1.38, cross: 0.2, direct: 0.5, intercept: 1.06, passProb: 0.68,
      tackleBonus: 0.02, sprint: 1.02,
      formation: {
        attack: { DEF: 0.33, MID: 0.53, FWD: 0.73 },
        defend: { DEF: 0.29, MID: 0.46, FWD: 0.67 },
        width: 1.0, lineShift: 0.72,
      },
    },
  },
  tikitaka: {
    id: 'tikitaka',
    name: 'Tiki-Taka',
    title: 'The Loom',
    icon: 'tikitaka',
    color: '#68D8FF',
    tagline: 'Short passes. Total control.',
    description:
      'Patient build-up and constant support angles. Your players keep the ball, pull opponents out of shape and wait for the perfect opening.',
    dna: ['barcelona', 'arsenal'],
    beats: ['lowblock', 'counter'],
    losesTo: ['press', 'wing'],
    boosts: ['passing', 'dribbling'],
    masterBadge: 'Metronome',
    engine: {
      tempo: 0.96, passLength: 0.6, passRisk: 0.55, dribble: 0.72,
      press: 1.04, pressLine: 0.5, width: 0.97, shotBias: 0.95, support: 1.3,
      stamina: 0.86, cross: 0.14, direct: 0.3, intercept: 1.0, passProb: 0.84,
      tackleBonus: 0.0, sprint: 0.99,
      formation: {
        attack: { DEF: 0.32, MID: 0.55, FWD: 0.76 },
        defend: { DEF: 0.24, MID: 0.42, FWD: 0.58 },
        width: 0.96, lineShift: 0.58,
      },
    },
  },
  counter: {
    id: 'counter',
    name: 'Counter Attack',
    title: 'The Trap',
    icon: 'counter',
    color: '#D7FF3F',
    tagline: 'Sit tight. Strike like lightning.',
    description:
      'Absorb pressure in a compact block, then release fast forwards with direct, vertical passes before the opponent can recover.',
    dna: ['dortmund'],
    beats: ['press', 'total'],
    losesTo: ['tikitaka', 'lowblock'],
    boosts: ['pace', 'shooting'],
    masterBadge: 'Breakaway Artist',
    engine: {
      tempo: 0.82, passLength: 1.02, passRisk: 0.95, dribble: 1.06,
      press: 0.82, pressLine: 0.36, width: 1.02, shotBias: 1.0, support: 0.9,
      stamina: 1.0, cross: 0.25, direct: 0.94, intercept: 1.06, passProb: 0.56,
      tackleBonus: 0.0, sprint: 1.04,
      formation: {
        attack: { DEF: 0.27, MID: 0.49, FWD: 0.76 },
        defend: { DEF: 0.2, MID: 0.37, FWD: 0.61 },
        width: 1.03, lineShift: 0.52,
      },
    },
  },
  wing: {
    id: 'wing',
    name: 'Wing Play',
    title: 'The Touchline',
    icon: 'wing',
    color: '#FFD166',
    tagline: 'Stretch them wide. Whipped in. Headed home.',
    description:
      'Get the ball into wide areas quickly, isolate defenders and flood the box with crosses for your forwards.',
    dna: ['man-utd', 'tottenham'],
    beats: ['tikitaka', 'lowblock'],
    losesTo: ['press', 'total'],
    boosts: ['dribbling', 'pace'],
    masterBadge: 'Crossfire King',
    engine: {
      tempo: 0.93, passLength: 0.9, passRisk: 0.78, dribble: 1.14,
      press: 1.0, pressLine: 0.46, width: 1.26, shotBias: 1.1, support: 1.08,
      stamina: 1.04, cross: 0.96, direct: 0.56, intercept: 1.07, passProb: 0.68,
      tackleBonus: 0.0, sprint: 1.03,
      formation: {
        attack: { DEF: 0.3, MID: 0.52, FWD: 0.74 },
        defend: { DEF: 0.24, MID: 0.42, FWD: 0.64 },
        width: 1.24, lineShift: 0.6,
      },
    },
  },
  total: {
    id: 'total',
    name: 'Total Football',
    title: 'The Flow',
    icon: 'total',
    color: '#7BE495',
    tagline: 'Everyone attacks. Everyone defends. Everyone moves.',
    description:
      'Fluid rotations, packed midfield triangles and fearless pressing. A high-IQ style that asks for fitness and togetherness.',
    dna: ['real-madrid'],
    beats: ['press', 'lowblock'],
    losesTo: ['counter', 'wing'],
    boosts: ['passing', 'physical'],
    masterBadge: 'Total Footballer',
    engine: {
      tempo: 0.92, passLength: 0.76, passRisk: 0.72, dribble: 1.0,
      press: 1.2, pressLine: 0.47, width: 1.12, shotBias: 1.04, support: 1.2,
      stamina: 1.12, cross: 0.36, direct: 0.45, intercept: 1.1, passProb: 0.74,
      tackleBonus: 0.02, sprint: 1.0,
      formation: {
        attack: { DEF: 0.34, MID: 0.55, FWD: 0.73 },
        defend: { DEF: 0.26, MID: 0.43, FWD: 0.62 },
        width: 1.12, lineShift: 0.6,
      },
    },
  },
  lowblock: {
    id: 'lowblock',
    name: 'Low Block',
    title: 'The Fortress',
    icon: 'lowblock',
    color: '#B6A6FF',
    tagline: 'Two banks of steel. Nothing gets through.',
    description:
      'Drop deep, stay compact and defend the box with numbers. Win it back, then break with long, direct balls behind the defence.',
    dna: [],
    beats: ['counter', 'total'],
    losesTo: ['tikitaka', 'wing'],
    boosts: ['defending', 'physical'],
    masterBadge: 'The Wall',
    engine: {
      tempo: 1.08, passLength: 1.22, passRisk: 0.45, dribble: 0.62,
      press: 0.68, pressLine: 0.26, width: 0.92, shotBias: 0.9, support: 0.95,
      stamina: 0.8, cross: 0.14, direct: 0.76, intercept: 1.22, passProb: 0.5,
      tackleBonus: 0.05, sprint: 1.0,
      formation: {
        attack: { DEF: 0.27, MID: 0.48, FWD: 0.7 },
        defend: { DEF: 0.14, MID: 0.31, FWD: 0.56 },
        width: 0.92, lineShift: 0.46,
      },
    },
  },
};

export const STYLE_ORDER = ['press', 'tikitaka', 'counter', 'wing', 'total', 'lowblock'];

export const PLAYSTYLE_LIST = STYLE_ORDER.map((id) => PLAYSTYLES[id]);

/** +1 if styleA has the tactical edge, -1 if styleB does, 0 if even. */
export function styleEdge(styleA, styleB) {
  if (!styleA || !styleB || styleA === styleB) return 0;
  const a = PLAYSTYLES[styleA];
  const b = PLAYSTYLES[styleB];
  if (!a || !b) return 0;
  if (a.beats.includes(styleB)) return 1;
  if (b.beats.includes(styleA)) return -1;
  return 0;
}

export function styleName(id) {
  return PLAYSTYLES[id]?.name ?? 'Balanced';
}

export function getStyleEngine(id) {
  const style = PLAYSTYLES[id] ?? PLAYSTYLES.total;
  return { ...style.engine, id: style.id };
}
