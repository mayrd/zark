import type { SupportedLocale } from './room.js';

export type WordAgentsTeam = 'red' | 'blue';
export type WordAgentsCardRole = 'red' | 'blue' | 'neutral' | 'assassin';
export type WordAgentsPlayerRole = 'spymaster' | 'operative';

export interface WordAgentsCardClient {
  id: string;
  word: string;
  revealed: boolean;
  /**
   * Zero-trust guarantee: `role` is ONLY populated when `revealed === true`,
   * the match is finished (`winnerTeam !== null`), OR the viewer socket is a Spymaster.
   */
  role?: WordAgentsCardRole;
}

export interface WordAgentsClue {
  team: WordAgentsTeam;
  word: string;
  count: number;
  byPlayerId: string | null;
  at: number;
}

export interface WordAgentsState {
  locale: SupportedLocale;
  cards: WordAgentsCardClient[];
  startingTeam: WordAgentsTeam;
  activeTeam: WordAgentsTeam;
  teams: Record<string, WordAgentsTeam>;
  roles: Record<string, WordAgentsPlayerRole>;
  currentClue: WordAgentsClue | null;
  guessesRemaining: number | null;
  redRemaining: number;
  blueRemaining: number;
  winnerTeam: WordAgentsTeam | null;
  endReason: 'all_found' | 'assassin' | null;
  history: WordAgentsClue[];
  viewerIsSpymaster: boolean;
}

export interface WordAgentsSetRolePayload {
  team?: WordAgentsTeam;
  role?: WordAgentsPlayerRole;
  playerId?: string;
}

export interface WordAgentsGiveCluePayload {
  word: string;
  count: number;
}

export interface WordAgentsRevealCardPayload {
  cardId: string;
}

/**
 * Family-friendly word banks (>= 125 distinct words per supported locale).
 */
export const WORD_AGENTS_BANKS: Readonly<Record<SupportedLocale, readonly string[]>> = {
  en: [
    'APPLE', 'ANCHOR', 'ATTIC', 'BALLOON', 'BAMBOO', 'BANANA', 'BARN', 'BASKET', 'BEACH', 'BEAR',
    'BELL', 'BICYCLE', 'BLANKET', 'BOAT', 'BOOK', 'BRIDGE', 'BROOM', 'BUCKET', 'BUTTER', 'BUTTON',
    'CABIN', 'CACTUS', 'CAMERA', 'CANDLE', 'CANYON', 'CARPET', 'CASTLE', 'CHAIR', 'CHEESE', 'CHERRY',
    'CLOCK', 'CLOUD', 'CLOWN', 'COFFEE', 'COMPASS', 'COOKIE', 'CORAL', 'COUCH', 'CRAB', 'CROWN',
    'DAISY', 'DESERT', 'DOLPHIN', 'DONUT', 'DRAGON', 'DRUM', 'EAGLE', 'EARTH', 'ENGINE', 'FEATHER',
    'FENCE', 'FLUTE', 'FOREST', 'FOUNTAIN', 'FOX', 'FROG', 'GARDEN', 'GHOST', 'GIANT', 'GIRAFFE',
    'GLOVE', 'GUITAR', 'HAMMER', 'HARBOR', 'HEART', 'HELMET', 'HONEY', 'HORSE', 'ICEBERG', 'ISLAND',
    'JACKET', 'JUNGLE', 'KETTLE', 'KEY', 'KITE', 'KNIGHT', 'LADDER', 'LAMP', 'LANTERN', 'LEMON',
    'LIBRARY', 'LIGHTHOUSE', 'LION', 'MAGNET', 'MAPLE', 'MARBLE', 'MARKET', 'MASK', 'MEADOW', 'MELON',
    'MIRROR', 'MOON', 'MOUNTAIN', 'MUFFIN', 'MUSIC', 'NEEDLE', 'NEST', 'NOODLE', 'OCEAN', 'ONION',
    'ORANGE', 'ORCHARD', 'OWL', 'PAINT', 'PANCAKE', 'PAPER', 'PARADE', 'PEACH', 'PEBBLE', 'PENGUIN',
    'PEPPER', 'PIANO', 'PICNIC', 'PILLOW', 'PIRATE', 'PLANET', 'POCKET', 'POPCORN', 'PORTAL', 'PUMPKIN',
    'PUZZLE', 'QUILT', 'RABBIT', 'RADIO', 'RAINBOW', 'RIVER', 'ROBOT', 'ROCKET', 'ROSE', 'SADDLE',
    'SAILBOAT', 'SAND', 'SCARF', 'SCHOOL', 'SHADOW', 'SHELL', 'SHIELD', 'SHIP', 'SILVER', 'SNOWMAN',
  ],
  de: [
    'APFEL', 'ANKER', 'BALLON', 'BAMBUS', 'BANANE', 'BAUM', 'BERG', 'BESEN', 'BIENE', 'BIRNE',
    'BLATT', 'BLUME', 'BOOT', 'BRILLE', 'BROT', 'BRÜCKE', 'BUCH', 'BURG', 'BUTTER', 'CAMPING',
    'DECKEL', 'DELFIN', 'DRACHE', 'DUSCHE', 'EIMER', 'EISBERG', 'ELEFANT', 'ENTE', 'ERDBEERE', 'EULE',
    'FAHNE', 'FAHRRAD', 'FEDER', 'FENSTER', 'FEUER', 'FISCH', 'FLÖTE', 'FLUGZEUG', 'FLUSS', 'FROSCH',
    'FUCHS', 'GABEL', 'GARTEN', 'GEIGE', 'GIRAFFE', 'GITARRE', 'GLAS', 'GLOCKE', 'GOLD', 'GURKE',
    'HAFEN', 'HAMMER', 'HAND', 'HASE', 'HERZ', 'HIMMEL', 'HONIG', 'HUND', 'HUT', 'IGEL',
    'INSEL', 'JACKE', 'KAKTUS', 'KAMEL', 'KAMERA', 'KANAL', 'KARTE', 'KATZE', 'KEKS', 'KERZE',
    'KETTE', 'KINO', 'KIRCHE', 'KIRSCHE', 'KISSEN', 'KOFFER', 'KOMPASS', 'KONFETTI', 'KORB', 'KRONE',
    'KUCHEN', 'KUGEL', 'LAMPE', 'LATERNE', 'LEITER', 'LÖFFEL', 'LÖWE', 'LUFT', 'MALER', 'MANTEL',
    'MARKT', 'MAUS', 'MEER', 'MELONE', 'MOND', 'MUSCHEL', 'MUSIK', 'NADEL', 'NEST', 'NUSS',
    'OFEN', 'ORANGE', 'PALME', 'PAPIER', 'PARK', 'PFAD', 'PFERD', 'PILZ', 'PINGUIN', 'PINSEL',
    'PIZZA', 'PLANET', 'POST', 'PUPPE', 'PUZZLE', 'RADIO', 'RAKETE', 'REGEN', 'REISE', 'RING',
    'RITTER', 'ROBOTER', 'ROLLER', 'ROSE', 'SAND', 'SCHAL', 'SCHATZ', 'SCHIFF', 'SCHIRM', 'SCHLOSS',
    'SCHNEE', 'SCHULE', 'SCHWAN', 'SEIFE', 'SILBER', 'SOFA', 'SONNE', 'SPIEGEL', 'STERN', 'STIFT',
  ],
  es: [
    'ABEJA', 'ABRIL', 'AGUA', 'ÁGUILA', 'ÁRBOL', 'ARCO', 'ARENA', 'AVIÓN', 'BALLENA', 'BARCO',
    'BICICLETA', 'BOSQUE', 'BOTA', 'BOTELLA', 'BOTÓN', 'BRÚJULA', 'BUFANDA', 'BÚHO', 'CABALLO', 'CABAÑA',
    'CACTUS', 'CAJA', 'CÁMARA', 'CAMINO', 'CAMPANA', 'CANASTA', 'CANGREJO', 'CARPA', 'CARRETA', 'CARTA',
    'CASA', 'CASTILLO', 'CEBRA', 'CEREZA', 'CHOCOLATE', 'CIELO', 'CLAVE', 'COHETE', 'COMETA', 'CONEJO',
    'CORAL', 'CORONA', 'CUADERNO', 'CUCHARA', 'CUERDA', 'DADO', 'DELFÍN', 'DESIERTO', 'DRAGÓN', 'ESCALERA',
    'ESCOBA', 'ESCUDO', 'ESCUELA', 'ESPEJO', 'ESTRELLA', 'FARO', 'FIESTA', 'FLAUTA', 'FLOR', 'FRESA',
    'FUENTE', 'FUEGO', 'GALLETA', 'GATO', 'GIGANTE', 'GLOBO', 'GUANTE', 'GUITARRA', 'HELADO', 'HIERBA',
    'HOJA', 'HONGO', 'HORNO', 'HUEVO', 'ISLA', 'JARDÍN', 'JIRAFA', 'JUGUETE', 'LÁMPARA', 'LÁPIZ',
    'LEÓN', 'LIBRO', 'LIMÓN', 'LINTERNA', 'LLAVE', 'LLUVIA', 'LUNA', 'MADERA', 'MALETA', 'MAPA',
    'MARIPOSA', 'MARTILLO', 'MELÓN', 'MERCADO', 'MESA', 'MIEL', 'MOLINO', 'MONTAÑA', 'MUÑECA', 'MÚSICA',
    'NARANJA', 'NUBE', 'OCÉANO', 'ORQUESTA', 'OSO', 'OVEJA', 'PÁJARO', 'PALMA', 'PAN', 'PAPEL',
    'PARAGUAS', 'PARQUE', 'PASTEL', 'PATÍN', 'PELOTA', 'PINGÜINO', 'PIANO', 'PLAYA', 'PLUMA', 'PUENTE',
    'PUERTA', 'QUESO', 'RADIO', 'RANA', 'RATÓN', 'RELOJ', 'RÍO', 'ROBOT', 'ROCA', 'ROSA',
    'RUEDA', 'SILLA', 'SILBATO', 'SOL', 'SOMBRERO', 'TAMBOR', 'TAZA', 'TESORO', 'TIGRE', 'TREN',
  ],
  fr: [
    'ABEILLE', 'AIGLE', 'AMOUR', 'ANCRE', 'ARBRE', 'AVION', 'BALEINE', 'BALLON', 'BAMBOU', 'BANANE',
    'BATEAU', 'BEURRE', 'BISCOTTE', 'BOUQUET', 'BONBON', 'BOUGIE', 'BOUSSOLE', 'BOUTON', 'BRIQUE', 'BROSSE',
    'CABANE', 'CACTUS', 'CADEAU', 'CAHIER', 'CAMÉRA', 'CANARD', 'CARNET', 'CAROTTE', 'CARTE', 'CERF',
    'CERISE', 'CHAISE', 'CHAPEAU', 'CHAT', 'CHÂTEAU', 'CHEVAL', 'CHIEN', 'CHOCOLAT', 'CITRON', 'CLÉ',
    'CLOCHE', 'CRISTAL', 'COEUR', 'COFFRE', 'COLLINE', 'COMÈTE', 'COQUILLAGE', 'CORBEAU', 'CORDE', 'COURONNE',
    'COUSSIN', 'CRABE', 'CRAYON', 'CRÊPE', 'CYGNE', 'DAUPHIN', 'DÉSERT', 'DRAGON', 'ÉCHARPE', 'ÉCHELLE',
    'ÉCOLE', 'ÉCUREUIL', 'ÉPÉE', 'ÉTOILE', 'FENÊTRE', 'FEUILLE', 'FLEUR', 'FLÛTE', 'FORÊT', 'FRAISE',
    'FROMAGE', 'FUSÉE', 'GANT', 'GÂTEAU', 'GÉANT', 'GIRAFE', 'GLACE', 'GOURDE', 'GRENOUILLE', 'GUITARE',
    'HAMAC', 'HARPE', 'HERBE', 'HÉRISSON', 'HIBOU', 'HORLOGE', 'ÎLE', 'JARDIN', 'JOUET', 'LAMPE',
    'LANTERNE', 'LAPIN', 'LION', 'LIVRE', 'LUMIÈRE', 'LUNE', 'LUNETTES', 'MAISON', 'MARTEAU', 'MIEL',
    'MIROIR', 'MONTAGNE', 'MOULIN', 'MUSIQUE', 'NEIGE', 'NUAGE', 'OCÉAN', 'OISEAU', 'OMBRE', 'ORANGE',
    'OURS', 'PAIN', 'PALMIER', 'PANIER', 'PAPILLON', 'PARAPLUIE', 'PARC', 'PÊCHE', 'PHARE', 'PIANO',
    'PINGOUIN', 'PIRATE', 'PLAGE', 'PLANTE', 'PLUME', 'POISSON', 'POMME', 'PONT', 'PORTE', 'POUPÉE',
    'RADIO', 'RENARD', 'RIVIÈRE', 'ROBOT', 'ROCHE', 'ROSE', 'SABLE', 'SOURIS', 'SOLEIL', 'TRAIN',
  ],
} as const;
