import type { BuiltInGamePackId } from '@zark/shared';
import type { GameRulesCopy } from './en';

export const rulesEs: Record<BuiltInGamePackId, GameRulesCopy> = {
  ludo: {
    summary: 'Lleva tus 4 fichas de madera desde Casa alrededor del tablero hasta tu Meta.',
    steps: [
      'Saca un 6 para salir de Casa hacia tu casilla de salida.',
      'Elige una ficha para avanzar o arrástrala libremente con vuestras reglas caseras.',
      'Si caes sobre una ficha rival, la envías de vuelta a su Casa.',
      '¡Gana quien meta primero sus 4 fichas en la Meta!',
    ],
    controlsPhone: 'Pulsa Lanzar dado y toca cualquier ficha, o cambia a Tablero para arrastrar libremente.',
    controlsTable: 'Toca el dado y cualquier ficha directamente, o arrástralas libremente.',
    controlsTv: 'La TV muestra el tablero en pantalla completa mientras todos tiran desde su móvil.',
  },
  yahtzee: {
    summary: 'Lanza 5 dados y llena las 13 casillas para lograr más puntos.',
    steps: [
      'Pulsa Lanzar dados y toca un dado para guardarlo entre tiradas (3 estándar, tiros extra libres).',
      'Elige cualquier casilla para anotar (los puntos se calculan al confirmar).',
      '¡Llegar a 63 puntos en la sección superior suma un bonus de +35!',
      'Al completar todas las casillas, gana la puntuación total más alta.',
    ],
    controlsPhone: 'Lanza, guarda dados y toca una casilla para anotar (doble toque para sobrescribir).',
    controlsTable: 'Dados grandes y marcador completo para jugar en el mismo dispositivo.',
    controlsTv: 'La TV muestra dados gigantes y las tablas de puntuación en tiempo real.',
  },
  'word-agents': {
    summary: 'Dos equipos buscan sus palabras secretas antes que el rival — ¡sin tocar al Asesino!',
    steps: [
      'Una persona por equipo es el Jefe de Espías (ve el mapa de colores secreto en su móvil).',
      'El Jefe activo da una pista de 1 palabra y un número (ej. OCÉANO · 2).',
      'Los Operativos tocan las cartas en el tablero (hasta número + 1 intentos).',
      'Si tocan al Asesino pierden al instante. Neutrales o rivales terminan el turno.',
    ],
    controlsPhone: 'Elige equipo y rol. Los Jefes usan el escudo de privacidad y envían pistas; los Operativos confirman con 2 toques.',
    controlsTable: 'Cuadrícula pública 5×5 con confirmación de 2 toques; los roles ocultos siguen secretos.',
    controlsTv: 'La TV muestra la cuadrícula gigante 5×5 y la pista actual mientras el mapa queda secreto en móviles.',
  },
  'tile-rummy': {
    summary: 'Forma escaleras y grupos con fichas de colores y vacía tu atril primero.',
    steps: [
      'Un Grupo tiene 3–4 fichas del mismo número y distintos colores; los cuartetos completos se retiran automáticamente.',
      'Una Escalera tiene 3–13 números consecutivos del mismo color (los comodines rellenan huecos) y se ordena automáticamente.',
      'Roba de la Bolsa (sin perder el turno) o del Descarte, toca una jugada directamente para añadir fichas seleccionadas y descarta una ficha si lo deseas.',
      '¿Te arrepentiste? Pulsa Deshacer para restaurar bolsa, descarte, jugadas y cuartetos retirados.',
    ],
    controlsPhone: 'Desliza el carrusel de jugadas y toca para añadir, usa 2 filas, ordena por Color/Número, roba, descarta o deshaz.',
    controlsTable: 'Muestra jugadas ordenadas, bolsa, descarte y cuartetos retirados como en una mesa real.',
    controlsTv: 'La TV muestra jugadas, descarte y cuartetos en grande mientras los atriles siguen secretos.',
  },
  skyjo: {
    summary: 'Voltea, roba y cambia cartas en tu cuadrícula 4×3 (150 cartas, valores −2 a 12) para lograr la menor puntuación.',
    steps: [
      'Cada jugador empieza con 12 cartas boca abajo. Voltea 2 para empezar: la suma más alta abre el turno.',
      'En tu turno toma el descarte superior (cámbialo) o roba del mazo (cámbialo o descártalo y voltea 1 carta boca abajo).',
      '¡Tres cartas iguales boca arriba en una misma columna se descartan de inmediato!',
      'Cuando alguien descubre su última carta, los demás juegan 1 último turno. Si quien cerró no tiene estrictamente la suma positiva más baja, sus puntos se duplican (×2).',
      'Al llegar a 100 puntos termina la partida: ¡gana el total más bajo!',
    ],
    controlsPhone: 'Voltea 2 cartas para iniciar, toca Mazo o Descarte y luego una casilla de tu cuadrícula 4×3.',
    controlsTable: 'Muestra el mazo, descarte y todas las cuadrículas 4×3 en vivo.',
    controlsTv: 'La TV muestra todas las cuadrículas y totales; las cartas ocultas y recién robadas permanecen secretas.',
  },
  'ticket-to-ride': {
    summary: 'Mesa de cartas de ¡Aventureros al Tren! (110 cartas, 8 colores + 14 comodines) con 5 visibles, rebarajado libre y pista perimetral 0–99.',
    steps: [
      'Cada jugador empieza con 4 cartas y elige uno de los 5 colores: Azul, Amarillo, Rojo, Verde o Negro.',
      'En tu turno roba 2 cartas del mazo, de las 5 cartas visibles o combinado (los huecos se rellenan al instante).',
      'Descarta cartas boca arriba — libremente o con puntuación de ruta (1–7 trenes: 1→1, 2→2, 3→4, 4→7, 5→10, 6→15, 7→18 puntos).',
      'En cualquier momento puedes usar «Barajar descarte en mazo» para devolver y mezclar todo el descarte.',
      'Las puntuaciones avanzan en vivo por el borde 0–99 (insignia +100 al pasar de 100); usa ± para billetes o ajustes.',
    ],
    controlsPhone: 'Elige tu color, roba del mazo o de las 5 visibles, descarta o puntúa rutas y rebaraja el descarte cuando quieras.',
    controlsTable: 'Muestra el mazo, las 5 visibles, el descarte, las cartas en mano y la pista perimetral 0–99.',
    controlsTv: 'La TV muestra la pista 0–99, mazo, 5 visibles, descarte y contadores sin revelar las manos privadas.',
  },
  'color-match': {
    summary: 'Sé el primero en quedarte sin cartas coincidiendo en color, número o símbolo.',
    steps: [
      'Empiezan con 7 cartas cada uno y 1 carta inicial boca arriba.',
      'Juega una carta que coincida o roba del mazo.',
      'Usa Salto, Reversa, +2, Comodín y +4 con vuestras reglas caseras.',
    ],
    controlsPhone: 'Desliza hacia arriba para jugar. Usa TV y Mesa para Reversa o siguiente turno.',
    controlsTable: 'Arrastra cartas libremente, roba del mazo y anota rondas.',
    controlsTv: 'Muestra los mazos y el foco de turno mientras cada móvil oculta sus cartas.',
  },
  'texas-holdem': {
    summary: 'Combina tus 2 cartas secretas (sin robar) con las 5 comunitarias para ganar el bote de fichas.',
    steps: [
      'Cada jugador recibe exactamente 2 cartas secretas y 1.000 fichas; no se puede robar.',
      'Elige fichas, quita alguna antes de confirmar y pon la apuesta en la mesa cuando estés listo.',
      'Las apuestas y lo que falta para igualar aparecen en vivo en cada móvil y en la mesa.',
      'Reparte Flop (3), Turn (1) y River (1) y pon tus cartas boca arriba o boca abajo en el centro para el showdown.',
    ],
    controlsPhone: 'Prepara o quita fichas antes de apostar, coloca cartas boca arriba o boca abajo y descúbrelas con un toque.',
    controlsTable: 'Muestra Flop/Turn/River, bote, apuesta máxima, cantidad para igualar y cartas con nombre.',
    controlsTv: 'Mesa de fieltro limpia con cartas comunitarias, apuestas en vivo, bote y showdown.',
  },
  'mau-mau': {
    summary: 'Clásico rápido de 32 cartas: sigue el palo o el valor y quédate sin cartas.',
    steps: [
      'Cada jugador recibe 5 cartas y se voltea una carta inicial.',
      'Juega una carta coincidente o roba del mazo.',
      'Aplica reglas caseras para 7 (+2), 8 (salto) y Jota (cambio de palo).',
    ],
    controlsPhone: 'Desliza arriba para jugar, abajo para robar y doble toque para voltear.',
    controlsTable: 'Arrastra libremente o cambia el turno desde la mesa.',
    controlsTv: 'Vista limpia con la carta de descarte y el turno actual.',
  },
  rummy: {
    summary: 'Crea tríos y escaleras con 110 cartas (2×52 + 6 comodines) en la zona abierta.',
    steps: [
      'Roba del mazo o recoge la carta superior del descarte.',
      'Coloca tríos o escaleras en la zona de Combinaciones.',
      'Descarta una carta para terminar tu turno.',
    ],
    controlsPhone: 'Ordena tus 13 cartas, selecciona varias para bajarlas juntas o activa 2 filas.',
    controlsTable: 'Zona amplia para organizar todas las combinaciones.',
    controlsTv: 'Vista panorámica de las combinaciones mientras las manos siguen secretas.',
  },
  canasta: {
    summary: 'Canasta de mesa libre (108 cartas: 2×52 + 4 comodines) con mano secreta, combinaciones abiertas y equipos libres.',
    steps: [
      'Reparto automático: 15 cartas para 2 jugadores, 13 para 3, 11 para 4+, más 1 carta inicial en descarte.',
      'Elige equipos libremente (Solo o Equipo A–D) en el marcador para ver la suma en vivo.',
      'Baja combinaciones abiertas y recoge todo el mazo de descarte con 1 toque, como en una mesa real.',
    ],
    controlsPhone: 'Selecciona cartas para bajarlas a la zona abierta y usa Pila para recoger todo el descarte.',
    controlsTable: 'Zona abierta para colocar y reorganizar combinaciones libremente junto al mazo y descarte.',
    controlsTv: 'Muestra insignias de equipo, cartas en mano, pila de descarte y todas las combinaciones abiertas.',
  },
  skat: {
    summary: 'Clásico juego alemán de bazas de 32 cartas con 10 en mano y 2 en el Skat.',
    steps: [
      'Se reparten 10 cartas a cada jugador y 2 boca abajo en el Skat.',
      'Juega una carta por turno en la baza central.',
      'Recoge la baza con el botón Asignar baza.',
    ],
    controlsPhone: 'Protege tus cartas, desliza para jugar y sigue puntos en el marcador.',
    controlsTable: 'Muestra el Skat, la baza y el selector rápido de ganador.',
    controlsTv: 'Muestra la baza actual y el conteo de bazas con claridad.',
  },
  doppelkopf: {
    summary: 'Juego de bazas para 4 jugadores con baraja doble de 40 cartas (10–As).',
    steps: [
      'Cada uno de los 4 jugadores recibe 10 cartas.',
      'Juega una carta al centro en cada baza.',
      'Recoge la baza y anota puntos en el marcador.',
    ],
    controlsPhone: 'Juega desde tu mano privada y usa TV y Mesa para recoger bazas.',
    controlsTable: 'Zona de baza central con selector rápido y marcador.',
    controlsTv: 'Vista clara y grande de las cartas de la baza actual.',
  },
  wizard: {
    summary: 'Acierta cuántas bazas ganarás en cada ronda con 4 Magos, 4 Bufones y Triunfo.',
    steps: [
      'Ronda 1 reparte 1 carta, ronda 2 reparte 2, y así sucesivamente.',
      'Anota tu apuesta antes de jugar en la pastilla de tu mano o en el marcador.',
      'Exacto: +20 + 10/baza · Fallo: -10 por cada baza de diferencia.',
    ],
    controlsPhone: 'Ajusta tu apuesta en la barra de mano y sigue tus bazas.',
    controlsTable: 'Muestra el triunfo, la baza y el cálculo automático de puntos.',
    controlsTv: 'Muestra el marcador gigante de solo lectura desde cualquier móvil.',
  },
  sandbox: {
    summary: 'Mesa abierta de cartas (52/32) con arrastre libre, dados y marcador.',
    steps: [
      'Genera un mazo de 52 o 32 cartas desde el menú Mesa.',
      'Reparte, voltea boca arriba/abajo o arrastra libremente.',
      'Usa los dados y el marcador para vuestros juegos familiares.',
    ],
    controlsPhone: 'Juega cartas visibles u ocultas, deshaz jugadas y controla la TV.',
    controlsTable: 'Control total para arrastrar, repartir, barajar y lanzar dados.',
    controlsTv: 'Superficie limpia controlada desde los móviles.',
  },
};
