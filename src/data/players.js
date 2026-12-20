// League players: eight hand-written marquee stars plus a deterministic,
// richly-storied supporting cast for every club.

import { CLUBS, CLUB_IDS, CLUB_LIST } from './clubs.js';

const ROLE_WEIGHTS = {
  GK: { defending: 0.5, physical: 0.15, passing: 0.15, pace: 0.1, dribbling: 0.05, shooting: 0.05 },
  DEF: { defending: 0.4, physical: 0.2, pace: 0.15, passing: 0.1, dribbling: 0.08, shooting: 0.07 },
  MID: { passing: 0.3, dribbling: 0.2, defending: 0.15, shooting: 0.15, physical: 0.1, pace: 0.1 },
  FWD: { shooting: 0.35, pace: 0.2, dribbling: 0.2, physical: 0.12, passing: 0.08, defending: 0.05 },
};

const ROLE_OFFSETS = {
  GK: { pace: -15, shooting: -30, passing: -8, dribbling: -14, defending: 7, physical: 2 },
  DEF: { pace: -2, shooting: -15, passing: -4, dribbling: -8, defending: 9, physical: 5 },
  MID: { pace: 0, shooting: -2, passing: 7, dribbling: 4, defending: -3, physical: -2 },
  FWD: { pace: 5, shooting: 8, passing: -4, dribbling: 5, defending: -17, physical: 0 },
};

export function computeOvr(attrs, role) {
  const weights = ROLE_WEIGHTS[role] ?? ROLE_WEIGHTS.MID;
  let total = 0;
  for (const key of Object.keys(weights)) total += (attrs[key] ?? 50) * weights[key];
  return Math.round(total);
}

export function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function strSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// ---------------------------------------------------------------------------
// Marquee players — each has a hand-written backstory and a role in a career
// origin's personal rivalry.
// ---------------------------------------------------------------------------
const MARQUEE_RAW = [
  {
    id: 'marcus-kane', clubId: 'northbridge', name: 'Marcus Kane', number: 9, role: 'FWD', pos: 'ST',
    age: 27, nation: 'England', height: 188, foot: 'Right', trait: 'The Hammer',
    attrs: { pace: 86, shooting: 91, passing: 76, dribbling: 84, defending: 45, physical: 92 },
    quote: 'The Foundry does not sing for nearly men.',
    backstory:
      'Marcus Kane grew up in Foundry Row, three doors from the old north gate. His father worked night shifts in the rolling mill and left for every home match with soot still on his coat. Kane scores like a man repaying a debt: shoulders down, eyes up, no apology.',
  },
  {
    id: 'julian-crest', clubId: 'kingsmoor', name: 'Julian Crest', number: 10, role: 'MID', pos: 'CM',
    age: 26, nation: 'England', height: 181, foot: 'Left', trait: 'The Crown Prince',
    attrs: { pace: 80, shooting: 86, passing: 96, dribbling: 92, defending: 68, physical: 74 },
    quote: 'Winning is not pressure. It is a privilege.',
    backstory:
      'Julian Crest entered the Kingsmoor academy at seven and was captain of every team he played in by fourteen. Coaches call him "the Crown Prince": a playmaker with the balance of a dancer and the patience of a chess clock. He has never known a dressing room that did not expect to win.',
  },
  {
    id: 'callum-shore', clubId: 'redhaven', name: 'Callum Shore', number: 9, role: 'FWD', pos: 'ST',
    age: 25, nation: 'Ireland', height: 184, foot: 'Right', trait: 'Harbour Thunder',
    attrs: { pace: 90, shooting: 91, passing: 74, dribbling: 86, defending: 40, physical: 85 },
    quote: 'They said I was too wild. Wild is a compliment on the docks.',
    backstory:
      'Callum Shore was the kid on Harbour Road who could hit a moving bottle cap with a tennis ball from forty yards. Kingsmoor released him at fifteen for being "too wild". Six years later he returned to Port Halcyon with Redhaven and scored a volley from the centre circle. He has not stopped reminding the Royals since.',
  },
  {
    id: 'rafael-vela', clubId: 'solaris', name: 'Rafael Vela', number: 11, role: 'FWD', pos: 'W',
    age: 23, nation: 'Brazil', height: 175, foot: 'Right', trait: 'Sunburst',
    attrs: { pace: 94, shooting: 86, passing: 78, dribbling: 94, defending: 32, physical: 64 },
    quote: 'If they came for a battle, they chose the wrong artist.',
    backstory:
      'Rafael Vela learned every trick he owns on the futsal courts of Solara\'s night market, where the goals were chalk and the crowd stood close enough to touch. He signs autographs after training and backheels passes before it. The Heliodome loves him. Opposing full-backs do not.',
  },
  {
    id: 'danny-ashcroft', clubId: 'ironvale', name: 'Danny Ashcroft', number: 8, role: 'MID', pos: 'CM',
    age: 29, nation: 'England', height: 183, foot: 'Right', trait: 'The Anvil',
    attrs: { pace: 72, shooting: 80, passing: 86, dribbling: 78, defending: 78, physical: 86 },
    quote: 'I have stacked steel for a living. A midfield duel is a holiday.',
    backstory:
      'Danny Ashcroft was stacking steel coils at eighteen and playing Sunday football for the works team. A flu outbreak forced Ironvale\'s reserve coach to call him up for one match. Ten years later he is the heartbeat of the first team, still first to arrive and last to leave.',
  },
  {
    id: 'imani-okafor', clubId: 'verdant', name: 'Imani Okafor', number: 6, role: 'MID', pos: 'CM',
    age: 24, nation: 'Nigeria', height: 178, foot: 'Both', trait: 'The Metronome',
    attrs: { pace: 82, shooting: 78, passing: 88, dribbling: 88, defending: 74, physical: 78 },
    quote: 'Listen to the game. The space opens between the beats.',
    backstory:
      'Imani Okafor\'s father was a jazz drummer, and she says she learned football by listening to him: the pause before the beat is where the space opens. She grew up in Verdant\'s community gardens and can now be found in any of six positions before lunchtime. Coaches stop trying to pin her to one.',
  },
  {
    id: 'kofi-mensah', clubId: 'meridian', name: 'Kofi Mensah', number: 4, role: 'DEF', pos: 'DF',
    age: 28, nation: 'Ghana', height: 190, foot: 'Right', trait: 'The Breakwater',
    attrs: { pace: 80, shooting: 46, passing: 76, dribbling: 64, defending: 90, physical: 88 },
    quote: 'Calm is a decision you make before the ball arrives.',
    backstory:
      'Kofi Mensah is the youngest of five brothers who shared one pair of boots and a courtyard that was never wider than a bus. He learned to defend by protecting the ball from four older boys at once. Calm, clean and almost impossible to rattle, he has never been sent off in senior football.',
  },
  {
    id: 'zeke-navarro', clubId: 'blackwater', name: 'Zeke Navarro', number: 7, role: 'FWD', pos: 'W',
    age: 22, nation: 'Jamaica', height: 176, foot: 'Right', trait: 'Midnight Bolt',
    attrs: { pace: 95, shooting: 82, passing: 72, dribbling: 88, defending: 38, physical: 68 },
    quote: 'The lights come on and I stop thinking. That is when I am dangerous.',
    backstory:
      'Zeke Navarro grew up in the flat above his family\'s laundromat in Blackwater, close enough to The Basin to see its floodlights from the roof. He used to sprint to the ground to watch the last twenty minutes through a gap in the fence. Now the Night Owls\' youngest captain, he still runs like the whistle is about to blow.',
  },
];

export const MARQUEE_PLAYERS = MARQUEE_RAW.map((p) => {
  const club = CLUBS[p.clubId];
  return {
    ...p,
    ovr: computeOvr(p.attrs, p.role),
    potential: Math.min(95, computeOvr(p.attrs, p.role) + 2),
    isMarquee: true,
    isCaptain: true,
    isPro: false,
    wage: Math.round(computeOvr(p.attrs, p.role) * computeOvr(p.attrs, p.role) * 1.7),
    value: Math.round(Math.pow(computeOvr(p.attrs, p.role) - 45, 2) * 3400),
    clubName: club.name,
    clubCode: club.code,
  };
});

export const MARQUEE_BY_ID = Object.fromEntries(MARQUEE_PLAYERS.map((p) => [p.id, p]));

// ---------------------------------------------------------------------------
// Supporting cast generator
// ---------------------------------------------------------------------------
const FIRST_NAMES = [
  'Ade', 'Aiden', 'Alba', 'Alex', 'Amara', 'Andre', 'Anika', 'Ari', 'Ayo', 'Bea',
  'Bruno', 'Caleb', 'Carmen', 'Cass', 'Dario', 'Dev', 'Dilan', 'Eli', 'Emi', 'Enzo',
  'Ezra', 'Felix', 'Finn', 'Gabi', 'Hana', 'Hugo', 'Idris', 'Ines', 'Isaac', 'Ivo',
  'Jae', 'Jamie', 'Jesse', 'Joaquin', 'Jules', 'Kai', 'Kaya', 'Kenji', 'Kit', 'Lara',
  'Leo', 'Lina', 'Luca', 'Maeve', 'Malik', 'Marco', 'Maya', 'Milo', 'Nadia', 'Nate',
  'Nico', 'Noa', 'Ola', 'Omar', 'Pablo', 'Pia', 'Rafa', 'Remy', 'Rio', 'Rory',
  'Sami', 'Sasha', 'Soren', 'Tariq', 'Teo', 'Theo', 'Tobi', 'Val', 'Vik', 'Yara',
  'Yusuf', 'Zane', 'Zara', 'Zuri',
];

const LAST_NAMES = [
  'Abbott', 'Adeyemi', 'Alvarez', 'Andersen', 'Bae', 'Baptiste', 'Barlow', 'Bello', 'Bennett', 'Berg',
  'Boateng', 'Brennan', 'Brooks', 'Caldwell', 'Carrasco', 'Castillo', 'Chambers', 'Clarke', 'Costa', 'Dalton',
  'Davies', 'Diallo', 'Doyle', 'Duarte', 'Ellis', 'Espinoza', 'Faber', 'Farrell', 'Ferreira', 'Fischer',
  'Flores', 'Foster', 'Gallagher', 'Garcia', 'Grant', 'Haddad', 'Hansen', 'Hargreaves', 'Hayes', 'Ibrahim',
  'Ito', 'Jensen', 'Keane', 'Keller', 'Kerr', 'Kovač', 'Laurent', 'Lawson', 'Lombardi', 'Lucas',
  'Maddox', 'Mbeki', 'Mendez', 'Mercer', 'Molina', 'Moretti', 'Morgan', 'Nakamura', 'Ndiaye', 'Novak',
  'Oduya', 'Olsen', 'Ortega', 'Osei', 'Palmer', 'Pereira', 'Quinn', 'Ramos', 'Reid', 'Reyes',
  'Rivas', 'Rossi', 'Salah', 'Santos', 'Schmidt', 'Silva', 'Sorensen', 'Sullivan', 'Tanaka', 'Tavares',
  'Torres', 'Vance', 'Varga', 'Walsh', 'Weber', 'Whitmore', 'Wright', 'Yamada', 'Zielinski', 'Zubiri',
];

const NATIONS = [
  'England', 'Scotland', 'Wales', 'Ireland', 'France', 'Spain', 'Portugal', 'Italy', 'Germany', 'Netherlands',
  'Norway', 'Denmark', 'Brazil', 'Argentina', 'Nigeria', 'Ghana', 'Senegal', 'Jamaica', 'Japan', 'South Korea',
  'Australia', 'Canada', 'Mexico', 'Croatia', 'Serbia', 'Morocco', 'Egypt', 'Colombia',
];

const TRAITS_BY_ROLE = {
  GK: ['The Last Line', 'Penalty Reader', 'Cool Distributor', 'The Shot Stopper'],
  DEF: ['The Enforcer', 'Recovery Pace', 'Aerial Wall', 'Calm Under Fire'],
  MID: ['Engine Room', 'Line Breaker', 'Press Resistant', 'Set-Piece Specialist'],
  FWD: ['Poacher', 'Back-Post Menace', 'Two-Footed Finisher', 'Big-Game Temperament'],
};

const ROLE_LABELS = { GK: 'goalkeeper', DEF: 'defender', MID: 'midfielder', FWD: 'forward' };

const BACKSTORY_TEMPLATES = [
  (p) => `${p.first} grew up three streets from ${p.stadium} and sold matchday programmes from the age of nine. Released by ${p.rival} as a teenager, ${p.first} rebuilt a career the hard way and now plays every home match like a homecoming.`,
  (p) => `Scouts first noticed ${p.first} at a rain-soaked school final in ${p.city}. The report read: "Not the biggest. Always in the right place." Years later, the line still fits ${p.clubShort}'s number ${p.number}.`,
  (p) => `${p.first} learned the game from an older brother who taped matches and paused every replay to explain the movement off the ball. It turned ${p.first} into a student of space and a ${p.roleLabel} nobody wants to play against.`,
  (p) => `A late call-up to the ${p.clubShort} reserve side changed everything for ${p.first}. One training session became a contract, and the contract became a promise to ${p.city}.`,
  (p) => `Between shifts at a bakery, ${p.first} trained alone under streetlights. The routine built unusual endurance and an unglamorous, effective style that ${p.stadium} has come to love.`,
  (p) => `${p.first} keeps a notebook of every mistake from every match. Teammates joke that it is longer than the club's history. Opponents know the improvement is real.`,
  (p) => `Born in a port town far from ${p.city}, ${p.first} arrived with one bag and a trial invitation. The club gave ${p.first} a locker; ${p.first} earned the rest.`,
  (p) => `As a junior, ${p.first} played every position on the pitch in a single season, including an emergency shift in goal. That range is why ${p.clubShort}'s coaches trust ${p.first} when matches get messy.`,
  (p) => `${p.first} still visits the five-a-side cage in ${p.city} every summer to hand out medals. The kids there call ${p.first} "coach". The first team calls ${p.first} "reliable".`,
];

const GENERATED_COUNTS = { GK: 2, DEF: 3, MID: 3, FWD: 2 };

const NUMBERS_BY_ROLE = {
  GK: [1, 12],
  DEF: [2, 3, 4, 5, 13],
  MID: [6, 8, 10, 14, 15],
  FWD: [7, 9, 11, 17],
};

const usedNames = new Set(MARQUEE_PLAYERS.map((p) => p.name));
const ALL_GENERATED = [];

function pickName(rand) {
  for (let attempt = 0; attempt < 200; attempt++) {
    const first = FIRST_NAMES[Math.floor(rand() * FIRST_NAMES.length)];
    const last = LAST_NAMES[Math.floor(rand() * LAST_NAMES.length)];
    const full = `${first} ${last}`;
    if (!usedNames.has(full)) {
      usedNames.add(full);
      return { first, last, full };
    }
  }
  const first = FIRST_NAMES[Math.floor(rand() * FIRST_NAMES.length)];
  const last = LAST_NAMES[Math.floor(rand() * LAST_NAMES.length)];
  const full = `${first} ${last}-${Math.floor(rand() * 90 + 10)}`;
  usedNames.add(full);
  return { first, last, full };
}

function generateAttrs(targetOvr, role, rand) {
  const offsets = ROLE_OFFSETS[role];
  const attrs = {};
  for (const key of ['pace', 'shooting', 'passing', 'dribbling', 'defending', 'physical']) {
    const jitter = (rand() * 6 - 3);
    attrs[key] = Math.round(clamp(targetOvr + offsets[key] + jitter, 30, 95));
  }
  return attrs;
}

const ROLE_ORDER = ['GK', 'DEF', 'MID', 'FWD'];

for (const clubId of CLUB_IDS) {
  const club = CLUBS[clubId];
  const rand = mulberry32(strSeed(`polyfc-squad-${clubId}`));
  const marquee = MARQUEE_PLAYERS.find((p) => p.clubId === clubId);
  const rivalClub = CLUBS[club.rival];
  const numbers = {};
  for (const role of ROLE_ORDER) {
    numbers[role] = NUMBERS_BY_ROLE[role].filter((n) => !(marquee && marquee.role === role && marquee.number === n));
  }
  // Compress the gap between elite and lower-ranked squads so every club can
  // compete on a seven-a-side pitch, while keeping the prestige hierarchy.
  const p = club.prestige;
  const base = 72 + (p - 67) * 0.72;
  const templates = {
    GK: [base - 1, base - 7],
    DEF: [base - 1, base - 3, base - 6],
    MID: [base, base - 3, base - 6],
    FWD: [base + 1, base - 3],
  };

  let genIndex = 0;
  for (const role of ROLE_ORDER) {
    const totalForRole = GENERATED_COUNTS[role] - (marquee && marquee.role === role ? 1 : 0);
    const tpl = templates[role].slice(templates[role].length - totalForRole);
    for (let i = 0; i < totalForRole; i++) {
      const { first, last, full } = pickName(rand);
      const target = tpl[i] + (rand() * 4 - 2);
      const attrs = generateAttrs(target, role, rand);
      const ovr = computeOvr(attrs, role);
      const age = role === 'GK' ? 22 + Math.floor(rand() * 11) : 19 + Math.floor(rand() * 14);
      const potential = clamp(ovr + (age <= 22 ? 7 + Math.floor(rand() * 4) : age <= 26 ? 4 + Math.floor(rand() * 3) : 1 + Math.floor(rand() * 3)), ovr, 95);
      const number = numbers[role].shift() ?? (20 + genIndex);
      const id = `${clubId}-${role.toLowerCase()}-${genIndex}`;
      const tplIndex = Math.floor(rand() * BACKSTORY_TEMPLATES.length);
      const traits = TRAITS_BY_ROLE[role];
      const ctx = {
        first, last, full, clubShort: club.shortName, city: club.city, stadium: club.stadium,
        rival: rivalClub.shortName, roleLabel: ROLE_LABELS[role], number,
      };
      const player = {
        id, clubId, name: full, number, role, pos: role === 'MID' ? 'CM' : role === 'FWD' ? (number % 2 === 0 ? 'W' : 'ST') : role,
        age, nation: NATIONS[Math.floor(rand() * NATIONS.length)],
        height: 170 + Math.floor(rand() * 24), foot: rand() < 0.24 ? 'Left' : 'Right',
        trait: traits[Math.floor(rand() * traits.length)],
        attrs, ovr, potential, isMarquee: false, isCaptain: false, isPro: false,
        wage: Math.round(Math.pow(ovr, 2) * 1.25),
        value: Math.round(Math.pow(Math.max(1, ovr - 45), 2) * (age <= 23 ? 3800 : 2300)),
        quote: '',
        backstory: BACKSTORY_TEMPLATES[tplIndex](ctx),
        clubName: club.name,
        clubCode: club.code,
      };
      ALL_GENERATED.push(player);
      genIndex++;
    }
  }
}

export const ALL_PLAYERS = [...MARQUEE_PLAYERS, ...ALL_GENERATED];

export const PLAYERS_BY_ID = Object.fromEntries(ALL_PLAYERS.map((p) => [p.id, p]));

export const SQUADS_BY_CLUB = Object.fromEntries(
  CLUB_IDS.map((clubId) => {
    const squad = ALL_PLAYERS.filter((p) => p.clubId === clubId);
    squad.sort((a, b) => {
      const order = { GK: 0, DEF: 1, MID: 2, FWD: 3 };
      return order[a.role] - order[b.role] || b.ovr - a.ovr;
    });
    return [clubId, squad];
  }),
);

export function getSquad(clubId) {
  return SQUADS_BY_CLUB[clubId] ?? [];
}

export function getPlayerById(id) {
  return PLAYERS_BY_ID[id] ?? null;
}

export function getMarqueeForClub(clubId) {
  return MARQUEE_PLAYERS.find((p) => p.clubId === clubId) ?? null;
}

export function clubSquadStrength(clubId, styleId) {
  const squad = getSquad(clubId);
  const starters = pickBestEleven(squad);
  return starters.reduce((sum, p) => sum + p.ovr, 0) / Math.max(1, starters.length);
}

/**
 * Pick a 7-a-side XI: 1 GK, 2 DEF, 2 MID, 2 FWD. If a custom pro is supplied,
 * they enter the XI in their role (replacing the lowest-rated player there).
 */
export function pickBestEleven(squad) {
  const roles = ['GK', 'DEF', 'MID', 'FWD'];
  const counts = { GK: 1, DEF: 2, MID: 2, FWD: 2 };
  const chosen = [];
  for (const role of roles) {
    const list = squad.filter((p) => p.role === role).sort((a, b) => b.ovr - a.ovr);
    chosen.push(...list.slice(0, counts[role]));
  }
  return chosen;
}

export const ATTRIBUTE_LABELS = {
  pace: 'Pace',
  shooting: 'Shooting',
  passing: 'Passing',
  dribbling: 'Dribbling',
  defending: 'Defending',
  physical: 'Physical',
};

export const ATTRIBUTE_KEYS = ['pace', 'shooting', 'passing', 'dribbling', 'defending', 'physical'];
