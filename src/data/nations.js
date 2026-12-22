// The 16 national teams of the POLYFC World Cup. NATION_ORDER runs from the
// highest seed to the lowest; the draw uses four pots of four teams.

export const NATIONS = {
  brazil: {
    id: 'brazil', name: 'Brazil', shortName: 'Brazil', code: 'BRA', nickname: 'The Samba Kings',
    rating: 89, playstyle: 'wing', pattern: 'halves', crestIcon: 'star',
    colors: { primary: '#F7D117', secondary: '#1B7A3E', accent: '#1B3F8F', shorts: '#1B3F8F', socks: '#F4F1E8', keeper: '#35D0BA', text: '#16161D' },
    coach: 'Tiago Barreto', motto: 'Play like the samba never stops.',
    marqueeIds: ['rafael-vela'],
    names: {
      first: ['Caio', 'Luan', 'Rafa', 'Vitor', 'Iago', 'Murilo', 'Tiago', 'Nando'],
      last: ['Almeida', 'Barbosa', 'Costa', 'Ferreira', 'Lima', 'Moraes', 'Nunes', 'Rocha'],
    },
  },
  england: {
    id: 'england', name: 'England', shortName: 'England', code: 'ENG', nickname: 'The Three Lions',
    rating: 88, playstyle: 'press', pattern: 'cross', crestIcon: 'cross',
    colors: { primary: '#F4F1E8', secondary: '#C8102E', accent: '#1C2B4A', shorts: '#1C2B4A', socks: '#F4F1E8', keeper: '#3DDC97', text: '#0A1607' },
    coach: 'Stuart Harlow', motto: 'High tempo. No excuses.',
    marqueeIds: ['marcus-kane', 'julian-crest', 'danny-ashcroft'],
    names: {
      first: ['Ollie', 'Jude', 'Harry', 'Cole', 'Reece', 'Mason', 'Callum', 'Theo'],
      last: ['Barlow', 'Chambers', 'Dawson', 'Fletcher', 'Hargreaves', 'Mercer', 'Palmer', 'Whitmore'],
    },
  },
  france: {
    id: 'france', name: 'France', shortName: 'France', code: 'FRA', nickname: 'Les Bleus',
    rating: 88, playstyle: 'counter', pattern: 'stripes', crestIcon: 'crown',
    colors: { primary: '#1F3A93', secondary: '#F4F1E8', accent: '#E43D30', shorts: '#F4F1E8', socks: '#C8102E', keeper: '#FFD166', text: '#F4F1E8' },
    coach: 'Henri Lacroix', motto: 'One team. One roar.',
    marqueeIds: [],
    names: {
      first: ['Lucas', 'Enzo', 'Mathis', 'Theo', 'Jules', 'Hugo', 'Rayan', 'Noe'],
      last: ['Bernard', 'Dubois', 'Fournier', 'Girard', 'Laurent', 'Marchand', 'Rousseau', 'Thibault'],
    },
  },
  argentina: {
    id: 'argentina', name: 'Argentina', shortName: 'Argentina', code: 'ARG', nickname: 'La Albiceleste',
    rating: 88, playstyle: 'tikitaka', pattern: 'stripes', crestIcon: 'sun',
    colors: { primary: '#75AADB', secondary: '#F4F1E8', accent: '#F7D117', shorts: '#1C2B4A', socks: '#F4F1E8', keeper: '#D7FF3F', text: '#0A1607' },
    coach: 'Mateo Ferreyra', motto: 'Pass it until they break.',
    marqueeIds: [],
    names: {
      first: ['Mateo', 'Lautaro', 'Julian', 'Thiago', 'Nico', 'Santi', 'Pablo', 'Emi'],
      last: ['Acosta', 'Bianchi', 'Caceres', 'Delgado', 'Ferreyra', 'Ibarra', 'Molina', 'Sosa'],
    },
  },
  spain: {
    id: 'spain', name: 'Spain', shortName: 'Spain', code: 'ESP', nickname: 'La Roja',
    rating: 87, playstyle: 'tikitaka', pattern: 'hoops', crestIcon: 'flame',
    colors: { primary: '#C8102E', secondary: '#F7D117', accent: '#F7D117', shorts: '#1C2B4A', socks: '#C8102E', keeper: '#3DDC97', text: '#FFF7EA' },
    coach: 'Javier Solano', motto: 'Control is the best defence.',
    marqueeIds: [],
    names: {
      first: ['Alvaro', 'Dani', 'Marco', 'Pau', 'Sergi', 'Iker', 'Bruno', 'Adrian'],
      last: ['Cabrera', 'Delgado', 'Herrera', 'Iglesias', 'Mendez', 'Navarro', 'Serrano', 'Vidal'],
    },
  },
  portugal: {
    id: 'portugal', name: 'Portugal', shortName: 'Portugal', code: 'POR', nickname: 'The Navigators',
    rating: 86, playstyle: 'wing', pattern: 'sash', crestIcon: 'anchor',
    colors: { primary: '#B01E2C', secondary: '#1C7A4B', accent: '#F7D117', shorts: '#1C7A4B', socks: '#B01E2C', keeper: '#FFD166', text: '#FFF7EA' },
    coach: 'Rui Tavares', motto: 'Wide, fast and fearless.',
    marqueeIds: [],
    names: {
      first: ['Joao', 'Rui', 'Diogo', 'Nuno', 'Goncalo', 'Vasco', 'Andre', 'Pedro'],
      last: ['Carvalho', 'Fonseca', 'Leal', 'Matos', 'Pereira', 'Ramos', 'Soares', 'Teixeira'],
    },
  },
  germany: {
    id: 'germany', name: 'Germany', shortName: 'Germany', code: 'GER', nickname: 'The Machine',
    rating: 86, playstyle: 'press', pattern: 'hoops', crestIcon: 'bolt',
    colors: { primary: '#F4F1E8', secondary: '#16161D', accent: '#D7A21C', shorts: '#16161D', socks: '#F4F1E8', keeper: '#FF8A3D', text: '#0A1607' },
    coach: 'Lukas Brandt', motto: 'Structure wins tournaments.',
    marqueeIds: [],
    names: {
      first: ['Leon', 'Jonas', 'Finn', 'Lukas', 'Max', 'Timo', 'Nico', 'Felix'],
      last: ['Bauer', 'Fischer', 'Hoffmann', 'Keller', 'Kruger', 'Richter', 'Schmidt', 'Vogel'],
    },
  },
  netherlands: {
    id: 'netherlands', name: 'Netherlands', shortName: 'Netherlands', code: 'NED', nickname: 'The Clockwork Oranje',
    rating: 85, playstyle: 'total', pattern: 'stripes', crestIcon: 'globe',
    colors: { primary: '#F36C21', secondary: '#F4F1E8', accent: '#1C2B4A', shorts: '#1C2B4A', socks: '#F36C21', keeper: '#35D0BA', text: '#16161D' },
    coach: 'Bram de Vries', motto: 'Everyone moves. Everyone matters.',
    marqueeIds: [],
    names: {
      first: ['Bram', 'Daan', 'Sven', 'Joep', 'Teun', 'Ruben', 'Mees', 'Joris'],
      last: ['Bakker', 'de Graaf', 'Jansen', 'van Dijk', 'Koster', 'Mulder', 'Visser', 'de Wit'],
    },
  },
  italy: {
    id: 'italy', name: 'Italy', shortName: 'Italy', code: 'ITA', nickname: 'The Azzurri',
    rating: 85, playstyle: 'lowblock', pattern: 'stripes', crestIcon: 'shield',
    colors: { primary: '#1F4FA0', secondary: '#F4F1E8', accent: '#F7D117', shorts: '#F4F1E8', socks: '#1F4FA0', keeper: '#3DDC97', text: '#FFF7EA' },
    coach: 'Marco Bellini', motto: 'Defend first. Then strike.',
    marqueeIds: [],
    names: {
      first: ['Luca', 'Marco', 'Matteo', 'Nico', 'Andrea', 'Simone', 'Elia', 'Gio'],
      last: ['Bianchi', 'Conti', 'Ferrari', 'Gallo', 'Lombardi', 'Moretti', 'Ricci', 'Romano'],
    },
  },
  morocco: {
    id: 'morocco', name: 'Morocco', shortName: 'Morocco', code: 'MAR', nickname: 'The Atlas Lions',
    rating: 83, playstyle: 'lowblock', pattern: 'sash', crestIcon: 'moon',
    colors: { primary: '#B01E2C', secondary: '#1C7A4B', accent: '#F7D117', shorts: '#1C7A4B', socks: '#B01E2C', keeper: '#FFD166', text: '#FFF7EA' },
    coach: 'Yassine El Amrani', motto: 'Mountains do not move.',
    marqueeIds: [],
    names: {
      first: ['Yassine', 'Amine', 'Karim', 'Omar', 'Sofiane', 'Reda', 'Ilias', 'Nabil'],
      last: ['Amrani', 'Bennani', 'Chraibi', 'El Idrissi', 'Fassi', 'Haddad', 'Mansouri', 'Ouahbi'],
    },
  },
  japan: {
    id: 'japan', name: 'Japan', shortName: 'Japan', code: 'JPN', nickname: 'The Samurai Blue',
    rating: 82, playstyle: 'total', pattern: 'pinstripes', crestIcon: 'sun',
    colors: { primary: '#1F3A93', secondary: '#F4F1E8', accent: '#E43D30', shorts: '#1F3A93', socks: '#1F3A93', keeper: '#F7D117', text: '#F4F1E8' },
    coach: 'Kenji Morita', motto: 'Discipline, then magic.',
    marqueeIds: [],
    names: {
      first: ['Ren', 'Haruto', 'Sota', 'Kaito', 'Yuto', 'Riku', 'Takumi', 'Aoi'],
      last: ['Fujita', 'Hasegawa', 'Ito', 'Kobayashi', 'Morita', 'Nakamura', 'Sato', 'Yamada'],
    },
  },
  mexico: {
    id: 'mexico', name: 'Mexico', shortName: 'Mexico', code: 'MEX', nickname: 'El Tri',
    rating: 81, playstyle: 'wing', pattern: 'stripes', crestIcon: 'sun',
    colors: { primary: '#1C7A4B', secondary: '#F4F1E8', accent: '#C8102E', shorts: '#F4F1E8', socks: '#C8102E', keeper: '#FF8A3D', text: '#F4F1E8' },
    coach: 'Rafael Duarte', motto: 'The crowd is our twelfth player.',
    marqueeIds: [],
    names: {
      first: ['Diego', 'Luis', 'Emilio', 'Santiago', 'Raul', 'Ivan', 'Cesar', 'Angel'],
      last: ['Castillo', 'Cruz', 'Fuentes', 'Lozano', 'Mejia', 'Ortiz', 'Salazar', 'Vega'],
    },
  },
  nigeria: {
    id: 'nigeria', name: 'Nigeria', shortName: 'Nigeria', code: 'NGA', nickname: 'The Super Eagles',
    rating: 80, playstyle: 'counter', pattern: 'stripes', crestIcon: 'eagle',
    colors: { primary: '#1C8A4B', secondary: '#F4F1E8', accent: '#D7FF3F', shorts: '#1C8A4B', socks: '#1C8A4B', keeper: '#F7D117', text: '#F4F1E8' },
    coach: 'Emeka Obi', motto: 'Fast feet. Big dreams.',
    marqueeIds: ['imani-okafor'],
    names: {
      first: ['Chidi', 'Tunde', 'Emeka', 'Femi', 'Kelechi', 'Ifeanyi', 'Seyi', 'Uche'],
      last: ['Adeyemi', 'Balogun', 'Eze', 'Ibrahim', 'Nwosu', 'Obi', 'Okoro', 'Umeh'],
    },
  },
  ghana: {
    id: 'ghana', name: 'Ghana', shortName: 'Ghana', code: 'GHA', nickname: 'The Black Stars',
    rating: 79, playstyle: 'press', pattern: 'hoops', crestIcon: 'star',
    colors: { primary: '#F4F1E8', secondary: '#C8102E', accent: '#F7D117', shorts: '#16161D', socks: '#F4F1E8', keeper: '#3DDC97', text: '#0A1607' },
    coach: 'Kwame Asante', motto: 'One star above the crest. One team below it.',
    marqueeIds: ['kofi-mensah'],
    names: {
      first: ['Kwame', 'Kofi', 'Yaw', 'Kojo', 'Abeiku', 'Fiifi', 'Nana', 'Ekow'],
      last: ['Acheampong', 'Asante', 'Boateng', 'Danso', 'Frimpong', 'Gyasi', 'Osei', 'Owusu'],
    },
  },
  ireland: {
    id: 'ireland', name: 'Ireland', shortName: 'Ireland', code: 'IRL', nickname: 'The Boys in Green',
    rating: 79, playstyle: 'lowblock', pattern: 'halves', crestIcon: 'leaf',
    colors: { primary: '#1C8A4B', secondary: '#F4F1E8', accent: '#F36C21', shorts: '#F4F1E8', socks: '#1C8A4B', keeper: '#FFD166', text: '#F4F1E8' },
    coach: 'Declan Moore', motto: 'Heart first, then the ball.',
    marqueeIds: ['callum-shore'],
    names: {
      first: ['Cillian', 'Sean', 'Ronan', 'Darragh', 'Oisin', 'Finn', 'Eoin', 'Cathal'],
      last: ['Byrne', 'Doyle', 'Gallagher', 'Keane', 'Lynch', 'Moore', 'Quinn', 'Walsh'],
    },
  },
  jamaica: {
    id: 'jamaica', name: 'Jamaica', shortName: 'Jamaica', code: 'JAM', nickname: 'The Reggae Boyz',
    rating: 78, playstyle: 'counter', pattern: 'sash', crestIcon: 'bolt',
    colors: { primary: '#F7D117', secondary: '#16161D', accent: '#1C8A4B', shorts: '#16161D', socks: '#F7D117', keeper: '#3DDC97', text: '#0A1607' },
    coach: 'Devon Blake', motto: 'Lightning does not ask permission.',
    marqueeIds: ['zeke-navarro'],
    names: {
      first: ['Devon', 'Andre', 'Kemar', 'Leon', 'Dwayne', 'Omar', 'Ricardo', 'Shamar'],
      last: ['Bailey', 'Brown', 'Campbell', 'Grant', 'Morgan', 'Powell', 'Reid', 'Thompson'],
    },
  },
};

export const NATION_ORDER = [
  'brazil', 'england', 'france', 'argentina',
  'spain', 'portugal', 'germany', 'netherlands',
  'italy', 'morocco', 'japan', 'mexico',
  'nigeria', 'ghana', 'ireland', 'jamaica',
];

export const NATION_IDS = Object.keys(NATIONS);

export function getNation(id) {
  return NATIONS[id] ?? null;
}
