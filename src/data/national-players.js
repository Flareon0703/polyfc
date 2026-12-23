// Real national-team squads for all 48 nations (as of December 2026).
// Each nation lists 10 players: 2 goalkeepers, 3 defenders, 3 midfielders and
// 2 forwards, as [name, role, shirt number]. NATIONAL_STARS names the star
// player of each squad. The squad builder in src/engine/worldcup.js turns
// these into playable players with attributes derived from the nation's
// rating, so every national team keeps its balance.

export const NATIONAL_PLAYERS = {
  // ---- UEFA ---------------------------------------------------------------
  england: [
    ['Jordan Pickford', 'GK', 1], ['Dean Henderson', 'GK', 13],
    ['John Stones', 'DEF', 5], ['Marc Guéhi', 'DEF', 6], ['Ezri Konsa', 'DEF', 2],
    ['Declan Rice', 'MID', 4], ['Jude Bellingham', 'MID', 10], ['Elliot Anderson', 'MID', 8],
    ['Harry Kane', 'FWD', 9], ['Bukayo Saka', 'FWD', 7],
  ],
  france: [
    ['Mike Maignan', 'GK', 16], ['Brice Samba', 'GK', 1],
    ['Jules Koundé', 'DEF', 5], ['William Saliba', 'DEF', 17], ['Dayot Upamecano', 'DEF', 4],
    ['Aurélien Tchouaméni', 'MID', 8], ['Adrien Rabiot', 'MID', 14], ['Manu Koné', 'MID', 6],
    ['Kylian Mbappé', 'FWD', 10], ['Ousmane Dembélé', 'FWD', 7],
  ],
  spain: [
    ['David Raya', 'GK', 1], ['Unai Simón', 'GK', 23],
    ['Pau Cubarsí', 'DEF', 22], ['Marc Cucurella', 'DEF', 24], ['Aymeric Laporte', 'DEF', 14],
    ['Rodri', 'MID', 16], ['Pedri', 'MID', 20], ['Fabián Ruiz', 'MID', 8],
    ['Lamine Yamal', 'FWD', 19], ['Nico Williams', 'FWD', 17],
  ],
  germany: [
    ['Manuel Neuer', 'GK', 1], ['Oliver Baumann', 'GK', 12],
    ['Antonio Rüdiger', 'DEF', 2], ['Jonathan Tah', 'DEF', 4], ['Nico Schlotterbeck', 'DEF', 15],
    ['Joshua Kimmich', 'MID', 6], ['Jamal Musiala', 'MID', 10], ['Florian Wirtz', 'MID', 17],
    ['Kai Havertz', 'FWD', 7], ['Nick Woltemade', 'FWD', 11],
  ],
  portugal: [
    ['Diogo Costa', 'GK', 1], ['José Sá', 'GK', 12],
    ['Rúben Dias', 'DEF', 3], ['Nuno Mendes', 'DEF', 25], ['Diogo Dalot', 'DEF', 5],
    ['Bruno Fernandes', 'MID', 8], ['Bernardo Silva', 'MID', 10], ['Vitinha', 'MID', 23],
    ['Cristiano Ronaldo', 'FWD', 7], ['Rafael Leão', 'FWD', 17],
  ],
  italy: [
    ['Gianluigi Donnarumma', 'GK', 1], ['Guglielmo Vicario', 'GK', 13],
    ['Alessandro Bastoni', 'DEF', 6], ['Riccardo Calafiori', 'DEF', 5], ['Federico Dimarco', 'DEF', 11],
    ['Nicolò Barella', 'MID', 18], ['Sandro Tonali', 'MID', 8], ['Davide Frattesi', 'MID', 16],
    ['Francesco Pio Esposito', 'FWD', 9], ['Gianluca Scamacca', 'FWD', 20],
  ],
  netherlands: [
    ['Bart Verbruggen', 'GK', 1], ['Mark Flekken', 'GK', 23],
    ['Virgil van Dijk', 'DEF', 4], ['Denzel Dumfries', 'DEF', 22], ['Nathan Aké', 'DEF', 5],
    ['Frenkie de Jong', 'MID', 21], ['Ryan Gravenberch', 'MID', 8], ['Tijjani Reijnders', 'MID', 14],
    ['Memphis Depay', 'FWD', 10], ['Cody Gakpo', 'FWD', 11],
  ],
  ireland: [
    ['Caoimhín Kelleher', 'GK', 1], ['Mark Travers', 'GK', 23],
    ['Nathan Collins', 'DEF', 22], ['Dara O’Shea', 'DEF', 4], ['Jake O’Brien', 'DEF', 5],
    ['Jayson Molumby', 'MID', 6], ['Finn Azaz', 'MID', 11], ['Jason Knight', 'MID', 8],
    ['Troy Parrott', 'FWD', 7], ['Adam Idah', 'FWD', 10],
  ],

  // ---- CONMEBOL -----------------------------------------------------------
  brazil: [
    ['Alisson Becker', 'GK', 1], ['Ederson', 'GK', 23],
    ['Marquinhos', 'DEF', 4], ['Gabriel Magalhães', 'DEF', 3], ['Bremer', 'DEF', 14],
    ['Casemiro', 'MID', 5], ['Bruno Guimarães', 'MID', 8], ['Lucas Paquetá', 'MID', 20],
    ['Vinicius Junior', 'FWD', 7], ['Raphinha', 'FWD', 11],
  ],
  argentina: [
    ['Emiliano Martínez', 'GK', 23], ['Gerónimo Rulli', 'GK', 12],
    ['Cristian Romero', 'DEF', 13], ['Nicolás Otamendi', 'DEF', 19], ['Nahuel Molina', 'DEF', 26],
    ['Alexis Mac Allister', 'MID', 20], ['Enzo Fernández', 'MID', 24], ['Rodrigo De Paul', 'MID', 7],
    ['Lionel Messi', 'FWD', 10], ['Julián Álvarez', 'FWD', 9],
  ],
  colombia: [
    ['Camilo Vargas', 'GK', 12], ['Aldair Quintana', 'GK', 1],
    ['Daniel Muñoz', 'DEF', 2], ['Jhon Lucumí', 'DEF', 3], ['Davinson Sánchez', 'DEF', 23],
    ['Jhon Arias', 'MID', 10], ['Jefferson Lerma', 'MID', 16], ['Gustavo Puerta', 'MID', 8],
    ['Luis Suárez', 'FWD', 9], ['Camilo Durán', 'FWD', 11],
  ],
  uruguay: [
    ['Santiago Mele', 'GK', 12], ['Cristopher Fiermarin', 'GK', 23],
    ['José María Giménez', 'DEF', 2], ['Ronald Araújo', 'DEF', 4], ['Mathías Olivera', 'DEF', 16],
    ['Federico Valverde', 'MID', 8], ['Rodrigo Bentancur', 'MID', 6], ['Nicolás de la Cruz', 'MID', 7],
    ['Darwin Núñez', 'FWD', 9], ['Federico Viñas', 'FWD', 21],
  ],
  chile: [
    ['Lawrence Vigouroux', 'GK', 12], ['Brayan Cortés', 'GK', 23],
    ['Guillermo Maripán', 'DEF', 3], ['Paulo Díaz', 'DEF', 5], ['Gabriel Suazo', 'DEF', 17],
    ['Vicente Pizarro', 'MID', 6], ['Darío Osorio', 'MID', 11], ['Williams Alarcón', 'MID', 21],
    ['Lucas Cepeda', 'FWD', 7], ['Ben Brereton Díaz', 'FWD', 22],
  ],
  ecuador: [
    ['Hernán Galíndez', 'GK', 1], ['Moisés Ramírez', 'GK', 12],
    ['Piero Hincapié', 'DEF', 3], ['Willian Pacho', 'DEF', 6], ['Pervis Estupiñán', 'DEF', 7],
    ['Moisés Caicedo', 'MID', 23], ['Kendry Páez', 'MID', 10], ['Alan Franco', 'MID', 21],
    ['Kevin Rodríguez', 'FWD', 11], ['Gonzalo Plata', 'FWD', 19],
  ],
  peru: [
    ['Pedro Gallese', 'GK', 1], ['Matías Córdova', 'GK', 12],
    ['Miguel Araujo', 'DEF', 5], ['Erick Noriega', 'DEF', 8], ['Marcos López', 'DEF', 4],
    ['Wilder Cartagena', 'MID', 16], ['Yoshimar Yotún', 'MID', 19], ['André Carrillo', 'MID', 18],
    ['Gianluca Lapadula', 'FWD', 9], ['Alex Valera', 'FWD', 20],
  ],
  paraguay: [
    ['Orlando Gill', 'GK', 12], ['Gastón Olveira', 'GK', 22],
    ['Omar Alderete', 'DEF', 3], ['Júnior Alonso', 'DEF', 6], ['Gustavo Gómez', 'DEF', 15],
    ['Diego Gómez', 'MID', 8], ['Andrés Cubas', 'MID', 14], ['Julio Enciso', 'MID', 19],
    ['Miguel Almirón', 'FWD', 10], ['Antonio Sanabria', 'FWD', 9],
  ],

  // ---- CAF ----------------------------------------------------------------
  morocco: [
    ['Yassine Bounou', 'GK', 1], ['Munir Mohamedi', 'GK', 12],
    ['Achraf Hakimi', 'DEF', 2], ['Noussair Mazraoui', 'DEF', 3], ['Chadi Riad', 'DEF', 18],
    ['Sofyan Amrabat', 'MID', 4], ['Azzedine Ounahi', 'MID', 8], ['Bilal El Khannouss', 'MID', 23],
    ['Brahim Díaz', 'FWD', 10], ['Ayoub El Kaabi', 'FWD', 20],
  ],
  senegal: [
    ['Yehvann Diouf', 'GK', 1], ['Mory Diaw', 'GK', 23],
    ['Kalidou Koulibaly', 'DEF', 3], ['Moussa Niakhaté', 'DEF', 19], ['El Hadji Malick Diouf', 'DEF', 25],
    ['Lamine Camara', 'MID', 8], ['Pape Matar Sarr', 'MID', 17], ['Pape Gueye', 'MID', 26],
    ['Nicolas Jackson', 'FWD', 11], ['Iliman Ndiaye', 'FWD', 13],
  ],
  ivorycoast: [
    ['Yahia Fofana', 'GK', 1], ['Alban Lafont', 'GK', 23],
    ['Ousmane Diomandé', 'DEF', 2], ['Evan Ndicka', 'DEF', 21], ['Emmanuel Agbadou', 'DEF', 20],
    ['Franck Kessié', 'MID', 8], ['Ibrahim Sangaré', 'MID', 18], ['Christ Inao Oulaï', 'MID', 26],
    ['Amad Diallo', 'FWD', 15], ['Nicolas Pépé', 'FWD', 19],
  ],
  nigeria: [
    ['Francis Uzoho', 'GK', 1], ['Stanley Nwabali', 'GK', 23],
    ['Ola Aina', 'DEF', 2], ['Calvin Bassey', 'DEF', 21], ['Semi Ajayi', 'DEF', 6],
    ['Wilfred Ndidi', 'MID', 4], ['Alex Iwobi', 'MID', 17], ['Fisayo Dele-Bashiru', 'MID', 10],
    ['Ademola Lookman', 'FWD', 7], ['Moses Simon', 'FWD', 15],
  ],
  cameroon: [
    ['Blondy Nna Noukeu', 'GK', 1], ['Simon Ngapandouetnbu', 'GK', 23],
    ['Mahamadou Nagida', 'DEF', 18], ['Darlin Yongwa', 'DEF', 13], ['Kévin Keben', 'DEF', 4],
    ['Arthur Avom', 'MID', 15], ['Ryan Fosso', 'MID', 19], ['David Nyengue', 'MID', 6],
    ['Bryan Mbeumo', 'FWD', 10], ['Danny Namaso', 'FWD', 14],
  ],
  egypt: [
    ['Mohamed El Shenawy', 'GK', 1], ['Mostafa Shobeir', 'GK', 23],
    ['Mohamed Hany', 'DEF', 3], ['Hossam Abdelmaguid', 'DEF', 4], ['Ramy Rabia', 'DEF', 5],
    ['Emam Ashour', 'MID', 8], ['Marwan Attia', 'MID', 19], ['Ahmed Zizo', 'MID', 25],
    ['Mohamed Salah', 'FWD', 10], ['Omar Marmoush', 'FWD', 22],
  ],
  ghana: [
    ['Lawrence Ati-Zigi', 'GK', 1], ['Joseph Anang', 'GK', 12],
    ['Alidu Seidu', 'DEF', 2], ['Jonas Adjetey', 'DEF', 4], ['Abdul Mumin', 'DEF', 6],
    ['Thomas Partey', 'MID', 5], ['Abdul Fatawu', 'MID', 7], ['Antoine Semenyo', 'MID', 11],
    ['Jordan Ayew', 'FWD', 9], ['Iñaki Williams', 'FWD', 19],
  ],
  algeria: [
    ['Melvin Mastil', 'GK', 1], ['Oussama Benbot', 'GK', 16],
    ['Zineddine Belaïd', 'DEF', 5], ['Ramy Bensebaïni', 'DEF', 21], ['Jaouen Hadjam', 'DEF', 13],
    ['Farès Chaïbi', 'MID', 10], ['Ibrahim Maza', 'MID', 22], ['Nabil Bentaleb', 'MID', 19],
    ['Mohamed Amoura', 'FWD', 18], ['Amine Gouiri', 'FWD', 9],
  ],

  // ---- AFC ----------------------------------------------------------------
  japan: [
    ['Zion Suzuki', 'GK', 1], ['Keisuke Osako', 'GK', 12],
    ['Ko Itakura', 'DEF', 4], ['Takehiro Tomiyasu', 'DEF', 22], ['Hiroki Ito', 'DEF', 21],
    ['Takefusa Kubo', 'MID', 8], ['Daichi Kamada', 'MID', 15], ['Ritsu Doan', 'MID', 10],
    ['Ayase Ueda', 'FWD', 18], ['Daizen Maeda', 'FWD', 11],
  ],
  southkorea: [
    ['Kim Seung-gyu', 'GK', 1], ['Jo Hyeon-woo', 'GK', 21],
    ['Kim Min-jae', 'DEF', 4], ['Seol Young-woo', 'DEF', 22], ['Lee Han-beom', 'DEF', 2],
    ['Hwang In-beom', 'MID', 6], ['Lee Kang-in', 'MID', 19], ['Hwang Hee-chan', 'MID', 11],
    ['Son Heung-min', 'FWD', 7], ['Oh Hyeon-gyu', 'FWD', 18],
  ],
  iran: [
    ['Alireza Beiranvand', 'GK', 1], ['Payam Niazmand', 'GK', 12],
    ['Saleh Hardani', 'DEF', 2], ['Hossein Kanaani', 'DEF', 13], ['Milad Mohammadi', 'DEF', 5],
    ['Saeid Ezatolahi', 'MID', 6], ['Saman Ghoddos', 'MID', 14], ['Alireza Jahanbakhsh', 'MID', 7],
    ['Mehdi Taremi', 'FWD', 9], ['Mehdi Ghayedi', 'FWD', 10],
  ],
  australia: [
    ['Mathew Ryan', 'GK', 1], ['Paul Izzo', 'GK', 12],
    ['Harry Souttar', 'DEF', 19], ['Cameron Burgess', 'DEF', 21], ['Alessandro Circati', 'DEF', 3],
    ['Jackson Irvine', 'MID', 22], ['Connor Metcalfe', 'MID', 8], ['Aiden O’Neill', 'MID', 13],
    ['Nestory Irankunda', 'FWD', 17], ['Mohamed Toure', 'FWD', 9],
  ],
  saudi: [
    ['Nawaf Al-Aqidi', 'GK', 1], ['Mohammed Al-Owais', 'GK', 21],
    ['Hassan Al-Tambakti', 'DEF', 5], ['Saud Abdulhamid', 'DEF', 12], ['Ali Lajami', 'DEF', 3],
    ['Nasser Al-Dawsari', 'MID', 6], ['Musab Al-Juwayr', 'MID', 7], ['Mohamed Kanno', 'MID', 23],
    ['Salem Al-Dawsari', 'FWD', 10], ['Firas Al-Buraikan', 'FWD', 9],
  ],
  qatar: [
    ['Meshaal Barsham', 'GK', 22], ['Mahmoud Abunada', 'GK', 1],
    ['Pedro Miguel', 'DEF', 2], ['Lucas Mendes', 'DEF', 3], ['Boualem Khoukhi', 'DEF', 16],
    ['Karim Boudiaf', 'MID', 12], ['Abdulaziz Hatem', 'MID', 6], ['Assim Madibo', 'MID', 23],
    ['Akram Afif', 'FWD', 11], ['Almoez Ali', 'FWD', 19],
  ],
  uzbekistan: [
    ['Utkir Yusupov', 'GK', 1], ['Abduvohid Nematov', 'GK', 12],
    ['Abdukodir Khusanov', 'DEF', 2], ['Rustam Ashurmatov', 'DEF', 5], ['Khojiakbar Alijonov', 'DEF', 3],
    ['Otabek Shukurov', 'MID', 7], ['Odiljon Hamrobekov', 'MID', 9], ['Abbosbek Fayzullaev', 'MID', 22],
    ['Eldor Shomurodov', 'FWD', 14], ['Igor Sergeev', 'FWD', 21],
  ],
  iraq: [
    ['Fahad Talib', 'GK', 1], ['Jalal Hassan', 'GK', 12],
    ['Rebin Sulaka', 'DEF', 2], ['Hussein Ali', 'DEF', 3], ['Zaid Tahseen', 'DEF', 4],
    ['Ibrahim Bayesh', 'MID', 8], ['Zidane Iqbal', 'MID', 14], ['Amir Al-Ammari', 'MID', 16],
    ['Ali Al-Hamadi', 'FWD', 9], ['Aymen Hussein', 'FWD', 18],
  ],

  // ---- CONCACAF -----------------------------------------------------------
  mexico: [
    ['Raúl Rangel', 'GK', 1], ['Guillermo Ochoa', 'GK', 13],
    ['César Montes', 'DEF', 3], ['Johan Vásquez', 'DEF', 5], ['Jesús Gallardo', 'DEF', 23],
    ['Edson Álvarez', 'MID', 4], ['Orbelín Pineda', 'MID', 17], ['Gilberto Mora', 'MID', 19],
    ['Raúl Jiménez', 'FWD', 9], ['Santiago Giménez', 'FWD', 11],
  ],
  usa: [
    ['Matt Turner', 'GK', 1], ['Matt Freese', 'GK', 24],
    ['Sergiño Dest', 'DEF', 2], ['Chris Richards', 'DEF', 3], ['Antonee Robinson', 'DEF', 5],
    ['Tyler Adams', 'MID', 4], ['Weston McKennie', 'MID', 8], ['Giovanni Reyna', 'MID', 7],
    ['Christian Pulisic', 'FWD', 10], ['Folarin Balogun', 'FWD', 20],
  ],
  jamaica: [
    ['Andre Blake', 'GK', 1], ['Jahmali Waite', 'GK', 23],
    ['Damion Lowe', 'DEF', 17], ['Joel Latibeaudiere', 'DEF', 15], ['Ethan Pinnock', 'DEF', 5],
    ['Kasey Palmer', 'MID', 8], ['Karoy Anderson', 'MID', 16], ['Isaac Hayden', 'MID', 14],
    ['Leon Bailey', 'FWD', 7], ['Shamar Nicholson', 'FWD', 11],
  ],
  canada: [
    ['Dayne St. Clair', 'GK', 1], ['Maxime Crépeau', 'GK', 16],
    ['Alphonso Davies', 'DEF', 19], ['Alistair Johnston', 'DEF', 2], ['Moïse Bombito', 'DEF', 15],
    ['Stephen Eustáquio', 'MID', 7], ['Ismaël Koné', 'MID', 8], ['Tajon Buchanan', 'MID', 17],
    ['Jonathan David', 'FWD', 10], ['Cyle Larin', 'FWD', 9],
  ],
  costa_rica: [
    ['Keylor Navas', 'GK', 1], ['Patrick Sequeira', 'GK', 23],
    ['Francisco Calvo', 'DEF', 15], ['Jeyland Mitchell', 'DEF', 3], ['Juan Pablo Vargas', 'DEF', 4],
    ['Celso Borges', 'MID', 5], ['Orlando Galo', 'MID', 14], ['Sebastián Acuña', 'MID', 8],
    ['Josimar Alcocer', 'FWD', 10], ['Anthony Hernández', 'FWD', 11],
  ],
  panama: [
    ['Luis Mejía', 'GK', 1], ['Orlando Mosquera', 'GK', 22],
    ['Fidel Escobar', 'DEF', 4], ['José Córdoba', 'DEF', 3], ['Amir Murillo', 'DEF', 23],
    ['Adalberto Carrasquilla', 'MID', 8], ['José Luis Rodríguez', 'MID', 7], ['Yoel Bárcenas', 'MID', 11],
    ['Ismael Díaz', 'FWD', 10], ['Cecilio Waterman', 'FWD', 18],
  ],
  honduras: [
    ['Edrick Menjívar', 'GK', 1], ['Alex Güity', 'GK', 12],
    ['Denil Maldonado', 'DEF', 2], ['Julián Martínez', 'DEF', 3], ['Joseph Rosales', 'DEF', 8],
    ['David Ruiz', 'MID', 11], ['Edwin Rodríguez', 'MID', 16], ['Deybi Flores', 'MID', 20],
    ['Luis Palma', 'FWD', 10], ['Keyrol Figueroa', 'FWD', 9],
  ],
  elsalvador: [
    ['Mario González', 'GK', 1], ['Benji Villalobos', 'GK', 22],
    ['Julio Sibrián', 'DEF', 2], ['Rudy Clavel', 'DEF', 5], ['Jorge Cruz', 'DEF', 4],
    ['Joshua Pérez', 'MID', 6], ['Amando Moreno', 'MID', 8], ['Harold Osorio', 'MID', 10],
    ['Brayan Gil', 'FWD', 9], ['Styven Vásquez', 'FWD', 7],
  ],

  // ---- OFC ----------------------------------------------------------------
  newzealand: [
    ['Alex Paulsen', 'GK', 1], ['Michael Woud', 'GK', 12],
    ['Callan Elliot', 'DEF', 2], ['Francis de Vries', 'DEF', 3], ['Michael Boxall', 'DEF', 4],
    ['Lachlan Bayliss', 'MID', 6], ['Owen Parker-Price', 'MID', 8], ['Matt Garbett', 'MID', 10],
    ['Chris Wood', 'FWD', 9], ['Jesse Randall', 'FWD', 21],
  ],
  fiji: [
    ['Isikeli Sevanaia', 'GK', 1], ['Joela Biuvanua', 'GK', 20],
    ['Scott Wara', 'DEF', 2], ['Gabriele Matanisiga', 'DEF', 16], ['Sterling Vasconcellos', 'DEF', 17],
    ['Thomas Dunn', 'MID', 6], ['Tevita Waranaivalu', 'MID', 12], ['Nabil Begg', 'MID', 19],
    ['Roy Krishna', 'FWD', 9], ['Zacariah Harang', 'FWD', 11],
  ],
  newcaledonia: [
    ['Mickaël Ulile', 'GK', 1], ['Jean-Gilles Hnamuko', 'GK', 13],
    ['Fabrice Iopue', 'DEF', 3], ['Timotei Zeter', 'DEF', 4], ['Neil Wahiobe', 'DEF', 5],
    ['Brice Dahite', 'MID', 10], ['Cédric Décoiré', 'MID', 14], ['Djibril Tufele', 'MID', 12],
    ['Willy Read', 'FWD', 9], ['Pierre Iékawé', 'FWD', 15],
  ],
  papua_new_guinea: [
    ['Dave Tomare', 'GK', 1], ['Ronald Warisan', 'GK', 20],
    ['Daniel Joe', 'DEF', 2], ['Ezekiel Vela', 'DEF', 3], ['Dallas Namuesh', 'DEF', 17],
    ['Yagi Yasasa', 'MID', 11], ['Solomon Rani', 'MID', 16], ['Abraham Allen', 'MID', 8],
    ['Ati Kepo', 'FWD', 6], ['Tommy Semmy', 'FWD', 13],
  ],
  tahiti: [
    ['Tevaearai Tamatai', 'GK', 1], ['Teave Teamotuaitau', 'GK', 16],
    ['Matatia Paama', 'DEF', 3], ['Kévin Barbe', 'DEF', 7], ['Téva Lossec', 'DEF', 17],
    ['Tauhiti Keck', 'MID', 9], ['Teaonui Tehau', 'MID', 10], ['Alvin Tehau', 'MID', 14],
    ['Roonui Tinirauarii', 'FWD', 11], ['Matéo Degrumelle', 'FWD', 21],
  ],
  solomon_islands: [
    ['Philip Mango', 'GK', 1], ['Michael Laulae', 'GK', 23],
    ['David Supa', 'DEF', 2], ['Javin Wae', 'DEF', 5], ['Calvin Ohasio', 'DEF', 21],
    ['Atkin Kaua', 'MID', 6], ['Rovu Boyers', 'MID', 10], ['William Komasi', 'MID', 15],
    ['Raphael Lea’i', 'FWD', 7], ['Bobby Leslie', 'FWD', 9],
  ],
  vanuatu: [
    ['Zachariah Walu', 'GK', 1], ['Kaloran Firiam', 'GK', 20],
    ['Jacques Wanemut', 'DEF', 2], ['Henry Namatak', 'DEF', 3], ['Ignace Iamak', 'DEF', 14],
    ['Bill Kaltak', 'MID', 6], ['Joe Moses', 'MID', 7], ['John Alick', 'MID', 17],
    ['Tony Kaltak', 'FWD', 10], ['Azariah Soromon', 'FWD', 13],
  ],
  samoa: [
    ['Joel Bartley', 'GK', 1], ['Paul Taupau', 'GK', 23],
    ['Andrew Setefano', 'DEF', 6], ['Luke Salisbury', 'DEF', 3], ['Taine Wilson', 'DEF', 4],
    ['Kaleb De Groot-Green', 'MID', 5], ['Jarvis Vaai', 'MID', 8], ['Dauntae Mariner', 'MID', 14],
    ['Michael Tumua Leo', 'FWD', 18], ['Dilo Tumua', 'FWD', 20],
  ],
};

// The star player of each nation: the best-rated player in its squad.
export const NATIONAL_STARS = {
  // UEFA
  england: 'Jude Bellingham', france: 'Kylian Mbappé', spain: 'Lamine Yamal', portugal: 'Vitinha',
  germany: 'Florian Wirtz', italy: 'Gianluigi Donnarumma', netherlands: 'Virgil van Dijk', ireland: 'Caoimhín Kelleher',
  // CONMEBOL
  brazil: 'Vinicius Junior', argentina: 'Lionel Messi', colombia: 'Daniel Muñoz', uruguay: 'Federico Valverde',
  chile: 'Ben Brereton Díaz', ecuador: 'Moisés Caicedo', peru: 'Gianluca Lapadula', paraguay: 'Julio Enciso',
  // CAF
  morocco: 'Achraf Hakimi', senegal: 'Kalidou Koulibaly', ivorycoast: 'Amad Diallo', nigeria: 'Ademola Lookman',
  cameroon: 'Bryan Mbeumo', egypt: 'Mohamed Salah', ghana: 'Antoine Semenyo', algeria: 'Mohamed Amoura',
  // AFC
  japan: 'Takefusa Kubo', southkorea: 'Son Heung-min', iran: 'Mehdi Taremi', australia: 'Harry Souttar',
  saudi: 'Salem Al-Dawsari', qatar: 'Akram Afif', uzbekistan: 'Abdukodir Khusanov', iraq: 'Ali Al-Hamadi',
  // CONCACAF
  mexico: 'Edson Álvarez', usa: 'Christian Pulisic', jamaica: 'Leon Bailey', canada: 'Alphonso Davies',
  costa_rica: 'Keylor Navas', panama: 'Adalberto Carrasquilla', honduras: 'Luis Palma', elsalvador: 'Brayan Gil',
  // OFC
  newzealand: 'Chris Wood', fiji: 'Roy Krishna', newcaledonia: 'Willy Read', papua_new_guinea: 'Tommy Semmy',
  tahiti: 'Teaonui Tehau', solomon_islands: 'Raphael Lea’i', vanuatu: 'John Alick', samoa: 'Michael Tumua Leo',
};
