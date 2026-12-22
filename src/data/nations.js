// National teams of POLYFC. NATION_ORDER is the 16-team World Cup pool used
// by World Cup mode. Player Career adds more nations so every continent
// (UEFA, CONMEBOL, CAF, AFC, CONCACAF, OFC) has an 8-team continental cup.

export const NATIONS = {
  brazil: {
    id: 'brazil', name: 'Brazil', shortName: 'Brazil', code: 'BRA', continent: 'CONMEBOL', nickname: 'The Samba Kings',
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
    id: 'england', name: 'England', shortName: 'England', code: 'ENG', continent: 'UEFA', nickname: 'The Three Lions',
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
    id: 'france', name: 'France', shortName: 'France', code: 'FRA', continent: 'UEFA', nickname: 'Les Bleus',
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
    id: 'argentina', name: 'Argentina', shortName: 'Argentina', code: 'ARG', continent: 'CONMEBOL', nickname: 'La Albiceleste',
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
    id: 'spain', name: 'Spain', shortName: 'Spain', code: 'ESP', continent: 'UEFA', nickname: 'La Roja',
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
    id: 'portugal', name: 'Portugal', shortName: 'Portugal', code: 'POR', continent: 'UEFA', nickname: 'The Navigators',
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
    id: 'germany', name: 'Germany', shortName: 'Germany', code: 'GER', continent: 'UEFA', nickname: 'The Machine',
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
    id: 'netherlands', name: 'Netherlands', shortName: 'Netherlands', code: 'NED', continent: 'UEFA', nickname: 'The Clockwork Oranje',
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
    id: 'italy', name: 'Italy', shortName: 'Italy', code: 'ITA', continent: 'UEFA', nickname: 'The Azzurri',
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
    id: 'morocco', name: 'Morocco', shortName: 'Morocco', code: 'MAR', continent: 'CAF', nickname: 'The Atlas Lions',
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
    id: 'japan', name: 'Japan', shortName: 'Japan', code: 'JPN', continent: 'AFC', nickname: 'The Samurai Blue',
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
    id: 'mexico', name: 'Mexico', shortName: 'Mexico', code: 'MEX', continent: 'CONCACAF', nickname: 'El Tri',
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
    id: 'nigeria', name: 'Nigeria', shortName: 'Nigeria', code: 'NGA', continent: 'CAF', nickname: 'The Super Eagles',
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
    id: 'ghana', name: 'Ghana', shortName: 'Ghana', code: 'GHA', continent: 'CAF', nickname: 'The Black Stars',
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
    id: 'ireland', name: 'Ireland', shortName: 'Ireland', code: 'IRL', continent: 'UEFA', nickname: 'The Boys in Green',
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
    id: 'jamaica', name: 'Jamaica', shortName: 'Jamaica', code: 'JAM', continent: 'CONCACAF', nickname: 'The Reggae Boyz',
    rating: 78, playstyle: 'counter', pattern: 'sash', crestIcon: 'bolt',
    colors: { primary: '#F7D117', secondary: '#16161D', accent: '#1C8A4B', shorts: '#16161D', socks: '#F7D117', keeper: '#3DDC97', text: '#0A1607' },
    coach: 'Devon Blake', motto: 'Lightning does not ask permission.',
    marqueeIds: ['zeke-navarro'],
    names: {
      first: ['Devon', 'Andre', 'Kemar', 'Leon', 'Dwayne', 'Omar', 'Ricardo', 'Shamar'],
      last: ['Bailey', 'Brown', 'Campbell', 'Grant', 'Morgan', 'Powell', 'Reid', 'Thompson'],
    },
  },

  // ---- CONMEBOL ----------------------------------------------------------
  colombia: {
    id: 'colombia', name: 'Colombia', shortName: 'Colombia', code: 'COL', continent: 'CONMEBOL', nickname: 'Los Cafeteros',
    rating: 82, playstyle: 'wing', pattern: 'stripes', crestIcon: 'sun',
    colors: { primary: '#F7D117', secondary: '#1F3A93', accent: '#C8102E', shorts: '#1F3A93', socks: '#C8102E', keeper: '#35D0BA', text: '#16161D' },
    coach: 'Ramiro Osorio', motto: 'Coffee, rhythm and goals.',
    marqueeIds: [],
    names: {
      first: ['Juan', 'Luis', 'Carlos', 'Andres', 'Mateo', 'Santiago', 'Yerry', 'Duvan'],
      last: ['Arango', 'Bacca', 'Cuadrado', 'Falcao', 'Gomez', 'Muriel', 'Ospina', 'Zapata'],
    },
  },
  uruguay: {
    id: 'uruguay', name: 'Uruguay', shortName: 'Uruguay', code: 'URU', continent: 'CONMEBOL', nickname: 'La Celeste',
    rating: 82, playstyle: 'counter', pattern: 'stripes', crestIcon: 'sun',
    colors: { primary: '#6FB3E0', secondary: '#F4F1E8', accent: '#16161D', shorts: '#16161D', socks: '#F4F1E8', keeper: '#D7FF3F', text: '#0A1607' },
    coach: 'Diego Cardozo', motto: 'Garra: fight to the last ball.',
    marqueeIds: [],
    names: {
      first: ['Federico', 'Nicolas', 'Rodrigo', 'Manuel', 'Facundo', 'Sebastian', 'Diego', 'Giorgian'],
      last: ['Arrascaeta', 'Bentancur', 'Cavani', 'Godin', 'Nunez', 'Suarez', 'Valverde', 'Vecino'],
    },
  },
  chile: {
    id: 'chile', name: 'Chile', shortName: 'Chile', code: 'CHI', continent: 'CONMEBOL', nickname: 'La Roja',
    rating: 78, playstyle: 'press', pattern: 'halves', crestIcon: 'star',
    colors: { primary: '#C8102E', secondary: '#1F3A93', accent: '#F4F1E8', shorts: '#1F3A93', socks: '#C8102E', keeper: '#F7D117', text: '#FFF7EA' },
    coach: 'Matias Rojas', motto: 'Press high, run forever.',
    marqueeIds: [],
    names: {
      first: ['Alexis', 'Arturo', 'Ben', 'Charles', 'Claudio', 'Dario', 'Eduardo', 'Gabriel'],
      last: ['Aranguiz', 'Bravo', 'Maripan', 'Osorio', 'Pulgar', 'Sanchez', 'Valdes', 'Vidal'],
    },
  },
  ecuador: {
    id: 'ecuador', name: 'Ecuador', shortName: 'Ecuador', code: 'ECU', continent: 'CONMEBOL', nickname: 'La Tri',
    rating: 78, playstyle: 'lowblock', pattern: 'hoops', crestIcon: 'shield',
    colors: { primary: '#F7D117', secondary: '#1F3A93', accent: '#C8102E', shorts: '#1F3A93', socks: '#F7D117', keeper: '#3DDC97', text: '#16161D' },
    coach: 'Ivan Cordero', motto: 'Three colours, one wall.',
    marqueeIds: [],
    names: {
      first: ['Moises', 'Enner', 'Piero', 'Gonzalo', 'Pervis', 'Felix', 'Jeremy', 'Willian'],
      last: ['Caicedo', 'Estupinan', 'Hincapie', 'Mena', 'Palacios', 'Plata', 'Preciado', 'Valencia'],
    },
  },
  peru: {
    id: 'peru', name: 'Peru', shortName: 'Peru', code: 'PER', continent: 'CONMEBOL', nickname: 'La Blanquirroja',
    rating: 76, playstyle: 'counter', pattern: 'sash', crestIcon: 'sun',
    colors: { primary: '#F4F1E8', secondary: '#C8102E', accent: '#D7A21C', shorts: '#F4F1E8', socks: '#F4F1E8', keeper: '#35D0BA', text: '#0A1607' },
    coach: 'Oscar Delgado', motto: 'One sash. One heartbeat.',
    marqueeIds: [],
    names: {
      first: ['Paolo', 'Andre', 'Gianluca', 'Renato', 'Sergio', 'Yoshimar', 'Luis', 'Edison'],
      last: ['Advíncula', 'Aquino', 'Carrillo', 'Farfan', 'Flores', 'Gallese', 'Lapadula', 'Tapia'],
    },
  },
  paraguay: {
    id: 'paraguay', name: 'Paraguay', shortName: 'Paraguay', code: 'PAR', continent: 'CONMEBOL', nickname: 'La Albirroja',
    rating: 75, playstyle: 'lowblock', pattern: 'stripes', crestIcon: 'shield',
    colors: { primary: '#C8102E', secondary: '#F4F1E8', accent: '#1F3A93', shorts: '#1F3A93', socks: '#C8102E', keeper: '#FFD166', text: '#FFF7EA' },
    coach: 'Gustavo Ayala', motto: 'Defend as one.',
    marqueeIds: [],
    names: {
      first: ['Miguel', 'Junior', 'Gustavo', 'Angel', 'Derlis', 'Oscar', 'Antonio', 'Braian'],
      last: ['Almiron', 'Balbuena', 'Enciso', 'Gomez', 'Ojeda', 'Romero', 'Sanabria', 'Velazquez'],
    },
  },

  // ---- CAF ---------------------------------------------------------------
  senegal: {
    id: 'senegal', name: 'Senegal', shortName: 'Senegal', code: 'SEN', continent: 'CAF', nickname: 'The Lions of Teranga',
    rating: 81, playstyle: 'counter', pattern: 'stripes', crestIcon: 'star',
    colors: { primary: '#1C8A4B', secondary: '#F7D117', accent: '#C8102E', shorts: '#1C8A4B', socks: '#F7D117', keeper: '#3DDC97', text: '#F4F1E8' },
    coach: 'Aliou Ndiaye', motto: 'Strength with a smile.',
    marqueeIds: [],
    names: {
      first: ['Sadio', 'Kalidou', 'Edouard', 'Ismaila', 'Nicolas', 'Pape', 'Idrissa', 'Cheikh'],
      last: ['Cisse', 'Diallo', 'Gueye', 'Jackson', 'Koulibaly', 'Mendy', 'Sarr', 'Sarr'],
    },
  },
  egypt: {
    id: 'egypt', name: 'Egypt', shortName: 'Egypt', code: 'EGY', continent: 'CAF', nickname: 'The Pharaohs',
    rating: 79, playstyle: 'lowblock', pattern: 'stripes', crestIcon: 'eagle',
    colors: { primary: '#C8102E', secondary: '#F4F1E8', accent: '#16161D', shorts: '#F4F1E8', socks: '#C8102E', keeper: '#3DDC97', text: '#FFF7EA' },
    coach: 'Hossam Farid', motto: 'Seven titles. Still hungry.',
    marqueeIds: [],
    names: {
      first: ['Mohamed', 'Omar', 'Mostafa', 'Trezeguet', 'Ahmed', 'Emam', 'Hamdi', 'Zizo'],
      last: ['Ashour', 'Elneny', 'Fathi', 'Hamed', 'Hegazi', 'Marmoush', 'Salah', 'Trezequet'],
    },
  },
  ivorycoast: {
    id: 'ivorycoast', name: 'Ivory Coast', shortName: 'Ivory Coast', code: 'CIV', continent: 'CAF', nickname: 'The Elephants',
    rating: 80, playstyle: 'wing', pattern: 'halves', crestIcon: 'bolt',
    colors: { primary: '#F36C21', secondary: '#F4F1E8', accent: '#1C8A4B', shorts: '#F4F1E8', socks: '#1C8A4B', keeper: '#F7D117', text: '#16161D' },
    coach: 'Ibrahim Kone', motto: 'Power, pace and pride.',
    marqueeIds: [],
    names: {
      first: ['Sebastien', 'Franck', 'Wilfried', 'Simon', 'Serge', 'Ibrahim', 'Evan', 'Odilon'],
      last: ['Adingra', 'Bailly', 'Fofana', 'Haller', 'Kessie', 'Kossounou', 'Ndicka', 'Sangare'],
    },
  },
  cameroon: {
    id: 'cameroon', name: 'Cameroon', shortName: 'Cameroon', code: 'CMR', continent: 'CAF', nickname: 'The Indomitable Lions',
    rating: 79, playstyle: 'press', pattern: 'stripes', crestIcon: 'shield',
    colors: { primary: '#1C8A4B', secondary: '#C8102E', accent: '#F7D117', shorts: '#C8102E', socks: '#1C8A4B', keeper: '#35D0BA', text: '#F4F1E8' },
    coach: 'Samuel Nkeng', motto: 'Indomitable, always.',
    marqueeIds: [],
    names: {
      first: ['Vincent', 'Andre', 'Karl', 'Bryan', 'Frank', 'Georges', 'Jean', 'Olivier'],
      last: ['Aboubakar', 'Anguissa', 'Castelletto', 'Etoo', 'Mbeumo', 'Nkoudou', 'Ondoua', 'Toko'],
    },
  },
  algeria: {
    id: 'algeria', name: 'Algeria', shortName: 'Algeria', code: 'ALG', continent: 'CAF', nickname: 'The Desert Foxes',
    rating: 78, playstyle: 'tikitaka', pattern: 'halves', crestIcon: 'moon',
    colors: { primary: '#F4F1E8', secondary: '#1C8A4B', accent: '#C8102E', shorts: '#F4F1E8', socks: '#F4F1E8', keeper: '#F7D117', text: '#0A1607' },
    coach: 'Rachid Belkacem', motto: 'Clever feet in the desert heat.',
    marqueeIds: [],
    names: {
      first: ['Riyad', 'Ismail', 'Yacine', 'Amine', 'Said', 'Houssem', 'Ramy', 'Youcef'],
      last: ['Aouar', 'Belaid', 'Benrahma', 'Bennacer', 'Bounedjah', 'Brahimi', 'Chaibi', 'Mahrez'],
    },
  },

  // ---- AFC ---------------------------------------------------------------
  southkorea: {
    id: 'southkorea', name: 'South Korea', shortName: 'South Korea', code: 'KOR', continent: 'AFC', nickname: 'The Taegeuk Warriors',
    rating: 80, playstyle: 'press', pattern: 'halves', crestIcon: 'flame',
    colors: { primary: '#C8102E', secondary: '#1F3A93', accent: '#F4F1E8', shorts: '#1F3A93', socks: '#C8102E', keeper: '#F7D117', text: '#FFF7EA' },
    coach: 'Park Ji-hoon', motto: 'Never stop running.',
    marqueeIds: [],
    names: {
      first: ['Heung-min', 'Min-jae', 'Kang-in', 'Jae-sung', 'Hee-chan', 'Woo-yeong', 'Seung-ho', 'Hyun-jun'],
      last: ['Cho', 'Hwang', 'Kim', 'Lee', 'Park', 'Son', 'Yoon', 'Jung'],
    },
  },
  australia: {
    id: 'australia', name: 'Australia', shortName: 'Australia', code: 'AUS', continent: 'AFC', nickname: 'The Socceroos',
    rating: 78, playstyle: 'counter', pattern: 'halves', crestIcon: 'star',
    colors: { primary: '#F7D117', secondary: '#1C8A4B', accent: '#1F3A93', shorts: '#1C8A4B', socks: '#F7D117', keeper: '#35D0BA', text: '#16161D' },
    coach: 'Graham Walsh', motto: 'Green and gold, heart and soul.',
    marqueeIds: [],
    names: {
      first: ['Mathew', 'Mitchell', 'Jackson', 'Harry', 'Awer', 'Riley', 'Connor', 'Nestory'],
      last: ['Boyle', 'Duke', 'Goodwin', 'Irvine', 'Mabil', 'McGree', 'Metcalfe', 'Souttar'],
    },
  },
  iran: {
    id: 'iran', name: 'Iran', shortName: 'Iran', code: 'IRN', continent: 'AFC', nickname: 'Team Melli',
    rating: 79, playstyle: 'lowblock', pattern: 'stripes', crestIcon: 'shield',
    colors: { primary: '#F4F1E8', secondary: '#1C8A4B', accent: '#C8102E', shorts: '#F4F1E8', socks: '#F4F1E8', keeper: '#FFD166', text: '#0A1607' },
    coach: 'Amir Hosseini', motto: 'A mountain of defence.',
    marqueeIds: [],
    names: {
      first: ['Mehdi', 'Sardar', 'Alireza', 'Saeid', 'Ehsan', 'Majid', 'Saman', 'Reza'],
      last: ['Azmoun', 'Beiranvand', 'Ghoddos', 'Hajsafi', 'Hosseini', 'Jahanbakhsh', 'Pouraliganji', 'Taremi'],
    },
  },
  saudi: {
    id: 'saudi', name: 'Saudi Arabia', shortName: 'Saudi Arabia', code: 'KSA', continent: 'AFC', nickname: 'The Green Falcons',
    rating: 76, playstyle: 'tikitaka', pattern: 'pinstripes', crestIcon: 'leaf',
    colors: { primary: '#F4F1E8', secondary: '#1C8A4B', accent: '#0B6B3A', shorts: '#F4F1E8', socks: '#F4F1E8', keeper: '#F7D117', text: '#0A1607' },
    coach: 'Faisal Al-Otaibi', motto: 'Quick passes, quick counters.',
    marqueeIds: [],
    names: {
      first: ['Salem', 'Firas', 'Saud', 'Mohammed', 'Ali', 'Abdullah', 'Hassan', 'Nasser'],
      last: ['Al-Bulaihi', 'Al-Dawsari', 'Al-Faraj', 'Al-Ghannam', 'Al-Harbi', 'Al-Malki', 'Al-Owais', 'Al-Shehri'],
    },
  },
  qatar: {
    id: 'qatar', name: 'Qatar', shortName: 'Qatar', code: 'QAT', continent: 'AFC', nickname: 'The Maroons',
    rating: 75, playstyle: 'counter', pattern: 'sash', crestIcon: 'flame',
    colors: { primary: '#8A1538', secondary: '#F4F1E8', accent: '#F7D117', shorts: '#F4F1E8', socks: '#8A1538', keeper: '#3DDC97', text: '#FFF7EA' },
    coach: 'Khalid Al-Mansoor', motto: 'Small nation, big dreams.',
    marqueeIds: [],
    names: {
      first: ['Akram', 'Almoez', 'Hassan', 'Karim', 'Boualem', 'Abdulaziz', 'Mostafa', 'Ahmed'],
      last: ['Afif', 'Ali', 'Boudiaf', 'Hatem', 'Khoukhi', 'Madibo', 'Mishaal', 'Salem'],
    },
  },
  uzbekistan: {
    id: 'uzbekistan', name: 'Uzbekistan', shortName: 'Uzbekistan', code: 'UZB', continent: 'AFC', nickname: 'The White Wolves',
    rating: 74, playstyle: 'press', pattern: 'stripes', crestIcon: 'sun',
    colors: { primary: '#1F6FB2', secondary: '#F4F1E8', accent: '#1C8A4B', shorts: '#F4F1E8', socks: '#1C8A4B', keeper: '#F7D117', text: '#F4F1E8' },
    coach: 'Timur Karimov', motto: 'Young legs, no fear.',
    marqueeIds: [],
    names: {
      first: ['Eldor', 'Abbos', 'Jaloliddin', 'Otabek', 'Odil', 'Sardor', 'Hojimat', 'Igor'],
      last: ['Erkinov', 'Fayzullaev', 'Masharipov', 'Rashidov', 'Sergeev', 'Shomurodov', 'Turgunboev', 'Yusupov'],
    },
  },
  iraq: {
    id: 'iraq', name: 'Iraq', shortName: 'Iraq', code: 'IRQ', continent: 'AFC', nickname: 'The Lions of Mesopotamia',
    rating: 73, playstyle: 'lowblock', pattern: 'halves', crestIcon: 'shield',
    colors: { primary: '#1C8A4B', secondary: '#F4F1E8', accent: '#C8102E', shorts: '#F4F1E8', socks: '#1C8A4B', keeper: '#FFD166', text: '#F4F1E8' },
    coach: 'Bassam Kadhim', motto: 'Roar for ninety minutes.',
    marqueeIds: [],
    names: {
      first: ['Aymen', 'Zidane', 'Mohanad', 'Ali', 'Amir', 'Ibrahim', 'Youssef', 'Hussein'],
      last: ['Al-Hamadi', 'Al-Saadi', 'Ali', 'Amyn', 'Hussein', 'Iqbal', 'Resan', 'Tahseen'],
    },
  },

  // ---- CONCACAF ----------------------------------------------------------
  usa: {
    id: 'usa', name: 'United States', shortName: 'USA', code: 'USA', continent: 'CONCACAF', nickname: 'The Stars and Stripes',
    rating: 80, playstyle: 'press', pattern: 'stripes', crestIcon: 'star',
    colors: { primary: '#F4F1E8', secondary: '#1F3A93', accent: '#C8102E', shorts: '#1F3A93', socks: '#F4F1E8', keeper: '#3DDC97', text: '#0A1607' },
    coach: 'Ryan Mercer', motto: 'Fast, fearless and forward.',
    marqueeIds: [],
    names: {
      first: ['Christian', 'Weston', 'Tyler', 'Gio', 'Yunus', 'Antonee', 'Sergino', 'Folarin'],
      last: ['Adams', 'Balogun', 'Dest', 'McKennie', 'Musah', 'Pulisic', 'Reyna', 'Robinson'],
    },
  },
  canada: {
    id: 'canada', name: 'Canada', shortName: 'Canada', code: 'CAN', continent: 'CONCACAF', nickname: 'Les Rouges',
    rating: 77, playstyle: 'counter', pattern: 'halves', crestIcon: 'leaf',
    colors: { primary: '#C8102E', secondary: '#F4F1E8', accent: '#16161D', shorts: '#C8102E', socks: '#C8102E', keeper: '#F7D117', text: '#FFF7EA' },
    coach: 'Marc Tremblay', motto: 'North of the border, nobody quits.',
    marqueeIds: [],
    names: {
      first: ['Alphonso', 'Jonathan', 'Cyle', 'Stephen', 'Ismael', 'Tajon', 'Richie', 'Derek'],
      last: ['Buchanan', 'David', 'Eustaquio', 'Hoilett', 'Kone', 'Laryea', 'Laryea', 'Miller'],
    },
  },
  costa_rica: {
    id: 'costa_rica', name: 'Costa Rica', shortName: 'Costa Rica', code: 'CRC', continent: 'CONCACAF', nickname: 'Los Ticos',
    rating: 74, playstyle: 'lowblock', pattern: 'stripes', crestIcon: 'sun',
    colors: { primary: '#C8102E', secondary: '#1F3A93', accent: '#F4F1E8', shorts: '#1F3A93', socks: '#C8102E', keeper: '#3DDC97', text: '#FFF7EA' },
    coach: 'Luis Vargas', motto: 'Small country, giant heart.',
    marqueeIds: [],
    names: {
      first: ['Keylor', 'Joel', 'Kendall', 'Francisco', 'Bryan', 'Manfred', 'Anthony', 'Alvaro'],
      last: ['Borges', 'Calvo', 'Campbell', 'Contreras', 'Navas', 'Ruiz', 'Tejeda', 'Ugalde'],
    },
  },
  panama: {
    id: 'panama', name: 'Panama', shortName: 'Panama', code: 'PAN', continent: 'CONCACAF', nickname: 'Los Canaleros',
    rating: 73, playstyle: 'wing', pattern: 'halves', crestIcon: 'globe',
    colors: { primary: '#C8102E', secondary: '#1F3A93', accent: '#F4F1E8', shorts: '#1F3A93', socks: '#C8102E', keeper: '#FFD166', text: '#FFF7EA' },
    coach: 'Rolando Ortiz', motto: 'The canal connects, the team unites.',
    marqueeIds: [],
    names: {
      first: ['Adalberto', 'Michael', 'Jose', 'Anibal', 'Edgar', 'Cesar', 'Eric', 'Ismael'],
      last: ['Barcenas', 'Blackburn', 'Carrasquilla', 'Davis', 'Godoy', 'Murillo', 'Quintero', 'Waterman'],
    },
  },
  honduras: {
    id: 'honduras', name: 'Honduras', shortName: 'Honduras', code: 'HON', continent: 'CONCACAF', nickname: 'Los Catrachos',
    rating: 72, playstyle: 'press', pattern: 'stripes', crestIcon: 'sun',
    colors: { primary: '#F4F1E8', secondary: '#1F6FB2', accent: '#1C8A4B', shorts: '#1F6FB2', socks: '#F4F1E8', keeper: '#3DDC97', text: '#0A1607' },
    coach: 'Jorge Amador', motto: 'Run until the whistle.',
    marqueeIds: [],
    names: {
      first: ['Anthony', 'Romell', 'Alberth', 'Alex', 'Deybi', 'Kervin', 'Luis', 'Denil'],
      last: ['Arriaga', 'Elis', 'Flores', 'Lozano', 'Maldonado', 'Quioto', 'Rosales', 'Vega'],
    },
  },
  elsalvador: {
    id: 'elsalvador', name: 'El Salvador', shortName: 'El Salvador', code: 'SLV', continent: 'CONCACAF', nickname: 'La Selecta',
    rating: 70, playstyle: 'counter', pattern: 'stripes', crestIcon: 'star',
    colors: { primary: '#1F6FB2', secondary: '#F4F1E8', accent: '#F7D117', shorts: '#1F6FB2', socks: '#1F6FB2', keeper: '#F7D117', text: '#F4F1E8' },
    coach: 'Mauricio Sol', motto: 'Blue and white, all fight.',
    marqueeIds: [],
    names: {
      first: ['Alex', 'Darwin', 'Enrico', 'Harold', 'Jairo', 'Joshua', 'Nelson', 'Pablo'],
      last: ['Ceren', 'Duenas', 'Henriquez', 'Hernandez', 'Punyed', 'Romero', 'Tamacas', 'Zelaya'],
    },
  },

  // ---- OFC ---------------------------------------------------------------
  newzealand: {
    id: 'newzealand', name: 'New Zealand', shortName: 'New Zealand', code: 'NZL', continent: 'OFC', nickname: 'The All Whites',
    rating: 72, playstyle: 'lowblock', pattern: 'halves', crestIcon: 'leaf',
    colors: { primary: '#F4F1E8', secondary: '#16161D', accent: '#F7D117', shorts: '#16161D', socks: '#F4F1E8', keeper: '#3DDC97', text: '#16161D' },
    coach: 'Grant Sutherland', motto: 'Calm heads, tall timber.',
    marqueeIds: [],
    names: {
      first: ['Chris', 'Michael', 'Liberato', 'Ben', 'Marko', 'Joe', 'Matthew', 'Sarpreet'],
      last: ['Barbarouses', 'Bell', 'Boxall', 'Cacace', 'Garbett', 'Payne', 'Stamenic', 'Wood'],
    },
  },
  fiji: {
    id: 'fiji', name: 'Fiji', shortName: 'Fiji', code: 'FIJ', continent: 'OFC', nickname: 'The Bula Boys',
    rating: 64, playstyle: 'counter', pattern: 'stripes', crestIcon: 'wave',
    colors: { primary: '#4FB3E8', secondary: '#F4F1E8', accent: '#1C8A4B', shorts: '#F4F1E8', socks: '#4FB3E8', keeper: '#F7D117', text: '#0A1607' },
    coach: 'Ratu Vakatawa', motto: 'Bula! Play with joy.',
    marqueeIds: [],
    names: {
      first: ['Roy', 'Iosefo', 'Meli', 'Setareki', 'Ratu', 'Peni', 'Kavaia', 'Tevita'],
      last: ['Bale', 'Bulimaibau', 'Kere', 'Nalaubu', 'Raiwalu', 'Tagi', 'Tuilagi', 'Waroi'],
    },
  },
  papua_new_guinea: {
    id: 'papua_new_guinea', name: 'Papua New Guinea', shortName: 'PNG', code: 'PNG', continent: 'OFC', nickname: 'The Kapuls',
    rating: 62, playstyle: 'press', pattern: 'sash', crestIcon: 'eagle',
    colors: { primary: '#C8102E', secondary: '#16161D', accent: '#F7D117', shorts: '#16161D', socks: '#C8102E', keeper: '#3DDC97', text: '#FFF7EA' },
    coach: 'Peter Wama', motto: 'Fast feet in the highlands.',
    marqueeIds: [],
    names: {
      first: ['David', 'Raymond', 'Tommy', 'Koriak', 'Ati', 'Alwin', 'Emmanuel', 'Stahl'],
      last: ['Gunemba', 'Kepo', 'Komolong', 'Semmy', 'Simon', 'Upaiga', 'Aire', 'Waroi'],
    },
  },
  solomon_islands: {
    id: 'solomon_islands', name: 'Solomon Islands', shortName: 'Solomon Islands', code: 'SOL', continent: 'OFC', nickname: 'The Bonitos',
    rating: 61, playstyle: 'wing', pattern: 'halves', crestIcon: 'wave',
    colors: { primary: '#1F3A93', secondary: '#F7D117', accent: '#1C8A4B', shorts: '#1C8A4B', socks: '#1F3A93', keeper: '#F36C21', text: '#F4F1E8' },
    coach: 'Michael Kwaimani', motto: 'Island speed, island pride.',
    marqueeIds: [],
    names: {
      first: ['Raphael', 'Micah', 'Joshuah', 'Alvin', 'Gagame', 'Joses', 'Kennedy', 'Timothy'],
      last: ['Aengari', 'Feni', 'Hou', 'Kakate', 'Lei', 'Nawo', 'Ramo', 'Waita'],
    },
  },
  tahiti: {
    id: 'tahiti', name: 'Tahiti', shortName: 'Tahiti', code: 'TAH', continent: 'OFC', nickname: 'Toa Aito',
    rating: 62, playstyle: 'tikitaka', pattern: 'stripes', crestIcon: 'sun',
    colors: { primary: '#F4F1E8', secondary: '#C8102E', accent: '#1C8A4B', shorts: '#C8102E', socks: '#F4F1E8', keeper: '#F7D117', text: '#0A1607' },
    coach: 'Teva Rauzy', motto: 'Beach skills under the lights.',
    marqueeIds: [],
    names: {
      first: ['Teaonui', 'Jonathan', 'Steevy', 'Raimana', 'Manuarii', 'Heirauarii', 'Alvin', 'Mauro'],
      last: ['Chong Hue', 'Faatiarau', 'Li Fung Kuee', 'Tehau', 'Teriita', 'Tihoni', 'Vallar', 'Warren'],
    },
  },
  vanuatu: {
    id: 'vanuatu', name: 'Vanuatu', shortName: 'Vanuatu', code: 'VAN', continent: 'OFC', nickname: 'The Sea Warriors',
    rating: 60, playstyle: 'lowblock', pattern: 'halves', crestIcon: 'wave',
    colors: { primary: '#F7D117', secondary: '#1C8A4B', accent: '#C8102E', shorts: '#1C8A4B', socks: '#F7D117', keeper: '#35D0BA', text: '#16161D' },
    coach: 'Jean-Marc Bule', motto: 'Yellow, green and fearless.',
    marqueeIds: [],
    names: {
      first: ['Brian', 'Fenedy', 'Kaltack', 'Jason', 'Tony', 'Jean', 'Bong', 'Alex'],
      last: ['Kaltak', 'Kalo', 'Moli', 'Natonga', 'Nemis', 'Tari', 'Thomas', 'Welwel'],
    },
  },
  newcaledonia: {
    id: 'newcaledonia', name: 'New Caledonia', shortName: 'New Caledonia', code: 'NCL', continent: 'OFC', nickname: 'Les Cagous',
    rating: 63, playstyle: 'counter', pattern: 'stripes', crestIcon: 'star',
    colors: { primary: '#1F6FB2', secondary: '#C8102E', accent: '#F4F1E8', shorts: '#C8102E', socks: '#1F6FB2', keeper: '#3DDC97', text: '#FFF7EA' },
    coach: 'Thierry Wamytan', motto: 'The kagu bird never walks.',
    marqueeIds: [],
    names: {
      first: ['Cesar', 'Bertrand', 'Georges', 'Mickael', 'Jean-Philippe', 'Pierre', 'Joseph', 'Richard'],
      last: ['Bako', 'Beaune', 'Gope-Fenepej', 'Hmae', 'Kayara', 'Lolohea', 'Mathelon', 'Wadra'],
    },
  },
  samoa: {
    id: 'samoa', name: 'Samoa', shortName: 'Samoa', code: 'SAM', continent: 'OFC', nickname: 'Toa Samoa',
    rating: 58, playstyle: 'press', pattern: 'halves', crestIcon: 'shield',
    colors: { primary: '#1F3A93', secondary: '#F4F1E8', accent: '#C8102E', shorts: '#1F3A93', socks: '#C8102E', keeper: '#F7D117', text: '#F4F1E8' },
    coach: 'Tui Lemalu', motto: 'Warriors of the Pacific.',
    marqueeIds: [],
    names: {
      first: ['Silao', 'Andrew', 'Jarvis', 'Kaleopa', 'Luka', 'Samuelu', 'Tama', 'Faafouina'],
      last: ['Faaiu', 'Fatu', 'Maliko', 'Mataafa', 'Palei', 'Setu', 'Tuala', 'Vailoata'],
    },
  },
};

// ---------------------------------------------------------------------------
// Continents and their continental cups
// ---------------------------------------------------------------------------

export const CONTINENTS = {
  UEFA: { id: 'UEFA', name: 'Europe', adjective: 'European', cup: 'European Championship', cupShort: 'Euros' },
  CONMEBOL: { id: 'CONMEBOL', name: 'South America', adjective: 'South American', cup: 'Copa América', cupShort: 'Copa América' },
  CAF: { id: 'CAF', name: 'Africa', adjective: 'African', cup: 'Africa Cup of Nations', cupShort: 'AFCON' },
  AFC: { id: 'AFC', name: 'Asia', adjective: 'Asian', cup: 'AFC Asian Cup', cupShort: 'Asian Cup' },
  CONCACAF: { id: 'CONCACAF', name: 'North & Central America', adjective: 'North American', cup: 'CONCACAF Gold Cup', cupShort: 'Gold Cup' },
  OFC: { id: 'OFC', name: 'Oceania', adjective: 'Oceanian', cup: 'OFC Nations Cup', cupShort: 'OFC Nations Cup' },
};

export const CONTINENT_ORDER = ['UEFA', 'CONMEBOL', 'CAF', 'AFC', 'CONCACAF', 'OFC'];

export function getNationContinent(nationId) {
  return CONTINENTS[NATIONS[nationId]?.continent] ?? null;
}

/** Every nation of one continent, strongest first (then alphabetical). */
export function nationsByContinent(continentId) {
  return Object.values(NATIONS)
    .filter((n) => n.continent === continentId)
    .sort((a, b) => b.rating - a.rating || a.name.localeCompare(b.name));
}

// The 16-team World Cup pool, from the highest seed to the lowest.
export const NATION_ORDER = [
  'brazil', 'england', 'france', 'argentina',
  'spain', 'portugal', 'germany', 'netherlands',
  'italy', 'morocco', 'japan', 'mexico',
  'nigeria', 'ghana', 'ireland', 'jamaica',
];

export const NATION_IDS = Object.keys(NATIONS);

// The original 16 World Cup nations first, then every extra career nation.
export const ALL_NATION_ORDER = [
  ...NATION_ORDER,
  ...NATION_IDS.filter((id) => !NATION_ORDER.includes(id)),
];

export function getNation(id) {
  return NATIONS[id] ?? null;
}
